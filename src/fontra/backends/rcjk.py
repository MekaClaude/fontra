"""RoboCJK projects that keep all font data.

The RoboCJK format has no place for some of the data Fontra has, and the backend of
fontra-rcjk drops that data, or refuses to write it. This backend stores it in places
that other RoboCJK software ignores:

- Kerning, conditional substitutions and glyph infos go into `designspace.json`, where
  fontra-rcjk already keeps the axes, the font sources and the font info in Fontra's
  own notation.
- What a glyph has more than RoboCJK can describe goes into the custom data of the
  glyph, see `_collectGlyphExtras()`.
- Background images and source images each go into a folder of their own.
"""

import pathlib
from copy import deepcopy
from dataclasses import replace
from os import PathLike
from typing import Any

from fontra_rcjk.backend_fs import RCJKBackend as _RCJKBackend
from fontra_rcjk.base import FONTRA_STATUS_KEY

from ..core.classes import (
    Anchor,
    BackgroundImage,
    ConditionalSubstitutions,
    GlyphSource,
    Guideline,
    ImageData,
    ImageType,
    Kerning,
    Layer,
    VariableGlyph,
    structure,
    unstructure,
)
from ..core.security import validateImageIdentifier
from .designspace import (
    packContourShapes,
    packContourStrokes,
    unpackContourShapes,
    unpackContourStrokes,
)
from .extras import isPlistSafe, packExtras, splitPlistSafe, unpackExtras
from .sourceimages import SOURCE_IMAGES_FOLDER_NAME, SourceImagesMixin

GLYPH_EXTRAS_KEY = "fontra.rcjk.extras"
DEFAULT_LAYER_NAME = "foreground"
UNNAMED_SOURCE = "<default>"  # the name fontra-rcjk gives to the default source
BACKGROUND_IMAGES_FOLDER_NAME = "background-images"

LAYER_EXTRAS_DESCRIPTIONS = {
    "yAdvance": "vertical metrics",
    "verticalOrigin": "vertical metrics",
    "guidelines": "glyph guidelines",
    "strokes": "stroke weights",
    "backgroundImage": "background images",
    "components": "slanted components",
}


class RCJKBackend(SourceImagesMixin, _RCJKBackend):
    canStoreCustomData = True  # of the font and of glyphs

    def __init__(self, path: PathLike, *, create: bool = False):
        super().__init__(path, create=create)
        # Descriptions of the written data that only Fontra can read back
        self.nonStandardData: set[str] = set()

    async def getKerning(self) -> dict[str, Kerning]:
        return deepcopy(self.designspace.kerning)

    async def putKerning(self, kerning: dict[str, Kerning]) -> None:
        self.designspace.kerning = deepcopy(kerning)
        if any(table.values for table in kerning.values()):
            self.nonStandardData.add("kerning")
        self._writeDesignspace()

    async def getConditionalSubstitutions(self) -> ConditionalSubstitutions:
        return deepcopy(self.designspace.conditionalSubstitutions)

    async def putConditionalSubstitutions(
        self, substitutions: ConditionalSubstitutions
    ) -> None:
        self.designspace.conditionalSubstitutions = deepcopy(substitutions)
        if substitutions.rules:
            self.nonStandardData.add("glyph swaps along an axis")
        self._writeDesignspace()

    async def getGlyphInfos(self) -> dict[str, Any]:
        return deepcopy(self.designspace.glyphInfos)

    async def putGlyphInfos(self, glyphInfos: dict[str, Any]) -> None:
        self.designspace.glyphInfos = deepcopy(glyphInfos)
        self._writeDesignspace()

    async def getGlyph(self, glyphName: str) -> VariableGlyph | None:
        glyph = await super().getGlyph(glyphName)
        if glyph is None or GLYPH_EXTRAS_KEY not in glyph.customData:
            return glyph
        customData = dict(glyph.customData)
        extras = unpackExtras(customData.pop(GLYPH_EXTRAS_KEY))
        customData |= extras.get("customData", {})
        glyph = replace(glyph, customData=customData)
        _applyGlyphExtras(glyph, extras)
        return glyph

    async def putGlyph(
        self, glyphName: str, glyph: VariableGlyph, codePoints: list[int]
    ) -> None:
        # fontra-rcjk takes the first source without a location of its own as the
        # default, so make sure that is the real one.
        defaultSource = self._findDefaultSource(glyph)
        if defaultSource is not None:
            glyph = replace(
                glyph,
                sources=[defaultSource]
                + [source for source in glyph.sources if source is not defaultSource],
            )

        extras = _collectGlyphExtras(glyph, defaultSource)
        customData, unsafeCustomData = splitPlistSafe(
            {k: v for k, v in glyph.customData.items() if k != GLYPH_EXTRAS_KEY}
        )
        if unsafeCustomData:
            extras["customData"] = unsafeCustomData
        for layerExtras in extras.get("layers", {}).values():
            self.nonStandardData.update(
                description
                for key, description in LAYER_EXTRAS_DESCRIPTIONS.items()
                if key in layerExtras
            )
        if extras:
            customData[GLYPH_EXTRAS_KEY] = packExtras(extras)
        glyph = replace(
            glyph,
            axes=[
                (
                    replace(axis, customData={})
                    if axis.name in extras.get("axes", {})
                    else axis
                )
                for axis in glyph.axes
            ],
            customData=customData,
            layers=_withoutSkew(glyph.layers),
        )
        await super().putGlyph(glyphName, glyph, codePoints)

    def _findDefaultSource(self, glyph: VariableGlyph) -> GlyphSource | None:
        defaultLocation = self._defaultLocation | {
            axis.name: axis.defaultValue for axis in glyph.axes
        }
        for source in glyph.sources:
            fontSource = self.designspace.sources.get(source.locationBase or "")
            baseLocation = fontSource.location if fontSource is not None else {}
            if defaultLocation | baseLocation | source.location == defaultLocation:
                return source
        return None

    async def getBackgroundImage(self, imageIdentifier: str) -> ImageData | None:
        for imageType in ImageType:
            path = self._getBackgroundImagePath(imageIdentifier, imageType)
            if path.is_file():
                return ImageData(type=imageType, data=path.read_bytes())
        return None

    async def putBackgroundImage(self, imageIdentifier: str, data: ImageData) -> None:
        path = self._getBackgroundImagePath(imageIdentifier, data.type)
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(data.data)

    def _getSourceImageFolders(self) -> list[pathlib.Path]:
        return [self.path / SOURCE_IMAGES_FOLDER_NAME]

    def _getBackgroundImagePath(
        self, imageIdentifier: str, imageType: ImageType
    ) -> pathlib.Path:
        validateImageIdentifier(imageIdentifier)
        folder = self.path / BACKGROUND_IMAGES_FOLDER_NAME
        return folder / f"{imageIdentifier}.{imageType.lower()}"


def _renameDefaultLayer(glyph: VariableGlyph, layerName: str) -> None:
    # Background layers belong to a layer by name, so the name of the default layer
    # matters
    if DEFAULT_LAYER_NAME not in glyph.layers or layerName in glyph.layers:
        return
    glyph.layers = {
        layerName if name == DEFAULT_LAYER_NAME else name: layer
        for name, layer in glyph.layers.items()
    }
    for source in glyph.sources:
        if source.layerName == DEFAULT_LAYER_NAME:
            source.layerName = layerName


def _collectGlyphExtras(
    glyph: VariableGlyph, defaultSource: GlyphSource | None
) -> dict[str, Any]:
    """Return the data that would get lost when writing `glyph` as RoboCJK."""
    defaultLayerName = defaultSource.layerName if defaultSource is not None else None

    layers = {}
    for layerName, layer in glyph.layers.items():
        layerExtras = _collectLayerExtras(layer)
        if layerExtras:
            if layerName == defaultLayerName:
                layerName = DEFAULT_LAYER_NAME
            layers[layerName] = layerExtras

    sources = {}
    for index, source in enumerate(glyph.sources):
        sourceExtras: dict[str, Any] = {}
        customData = {
            k: v for k, v in source.customData.items() if k != FONTRA_STATUS_KEY
        }
        if customData:
            sourceExtras["customData"] = customData
        # RoboCJK doesn't store the name of the default source, and can't have
        # sources without a name
        nameAfterReading = UNNAMED_SOURCE if source is defaultSource else source.name
        if not source.name or source.name != nameAfterReading:
            sourceExtras["name"] = source.name
        if sourceExtras:
            sources[str(index)] = {"layerName": source.layerName} | sourceExtras

    extras: dict[str, Any] = {}
    if layers:
        extras["layers"] = layers
    if sources:
        extras["sources"] = sources
    axes = {
        axis.name: deepcopy(axis.customData)
        for axis in glyph.axes
        if not isPlistSafe(axis.customData)
    }
    if axes:
        extras["axes"] = axes
    if defaultLayerName is not None and defaultLayerName != DEFAULT_LAYER_NAME:
        extras["defaultLayerName"] = defaultLayerName
    return extras


def _collectLayerExtras(layer: Layer) -> dict[str, Any]:
    glyph = layer.glyph
    extras: dict[str, Any] = {
        "yAdvance": glyph.yAdvance,
        "verticalOrigin": glyph.verticalOrigin,
        "guidelines": unstructure(glyph.guidelines),
        "strokes": packContourStrokes(glyph.path),
        "shapes": packContourShapes(glyph.path),
        "customData": layer.customData,
    }
    if glyph.backgroundImage is not None:
        extras["backgroundImage"] = unstructure(glyph.backgroundImage)
    if any(anchor.customData for anchor in glyph.anchors):
        extras["anchors"] = unstructure(glyph.anchors)

    components = {}
    for index, compo in enumerate(glyph.components):
        t = compo.transformation
        if t.skewX or t.skewY or compo.customData:
            components[str(index)] = {
                "name": compo.name,
                "skewX": t.skewX,
                "skewY": t.skewY,
                "customData": compo.customData,
            }
    extras["components"] = components

    return {
        k: deepcopy(v) for k, v in extras.items() if v is not None and v not in ({}, [])
    }


def _applyGlyphExtras(glyph: VariableGlyph, extras: dict[str, Any]) -> None:
    # Other software may have changed the glyph, so skip anything that doesn't match
    for layerName, layerExtras in extras.get("layers", {}).items():
        if layerName in glyph.layers:
            _applyLayerExtras(glyph.layers[layerName], layerExtras)

    for index, sourceExtras in extras.get("sources", {}).items():
        if int(index) < len(glyph.sources):
            source = glyph.sources[int(index)]
            if int(index) == 0 or source.layerName == sourceExtras["layerName"]:
                source.customData |= sourceExtras.get("customData", {})
                source.name = sourceExtras.get("name", source.name)

    for axis in glyph.axes:
        axis.customData = extras.get("axes", {}).get(axis.name, axis.customData)

    if "defaultLayerName" in extras:
        _renameDefaultLayer(glyph, extras["defaultLayerName"])


def _applyLayerExtras(layer: Layer, extras: dict[str, Any]) -> None:
    glyph = layer.glyph
    glyph.yAdvance = extras.get("yAdvance")
    glyph.verticalOrigin = extras.get("verticalOrigin")
    glyph.guidelines = structure(extras.get("guidelines", []), list[Guideline])
    layer.customData = extras.get("customData", {})
    unpackContourStrokes(glyph.path, extras.get("strokes"))
    unpackContourShapes(glyph.path, extras.get("shapes"))
    if "backgroundImage" in extras:
        glyph.backgroundImage = structure(extras["backgroundImage"], BackgroundImage)

    anchors = structure(extras.get("anchors", []), list[Anchor])
    if [a.name for a in anchors] == [a.name for a in glyph.anchors]:
        for anchor, extraAnchor in zip(glyph.anchors, anchors):
            anchor.customData = extraAnchor.customData

    for index, compoExtras in extras.get("components", {}).items():
        if int(index) < len(glyph.components):
            compo = glyph.components[int(index)]
            if compo.name == compoExtras["name"]:
                compo.customData = compoExtras["customData"]
                compo.transformation = replace(
                    compo.transformation,
                    skewX=compoExtras["skewX"],
                    skewY=compoExtras["skewY"],
                )


def _withoutSkew(layers: dict[str, Layer]) -> dict[str, Layer]:
    return {
        layerName: replace(
            layer,
            glyph=replace(
                layer.glyph,
                components=[
                    replace(
                        compo,
                        transformation=replace(compo.transformation, skewX=0, skewY=0),
                    )
                    for compo in layer.glyph.components
                ],
            ),
        )
        for layerName, layer in layers.items()
    }
