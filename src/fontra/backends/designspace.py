from __future__ import annotations

import asyncio
import logging
import os
import pathlib
import re
import shutil
import uuid
from collections import defaultdict
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from copy import deepcopy
from dataclasses import asdict, dataclass, field, replace
from datetime import datetime
from functools import cached_property, singledispatch
from os import PathLike
from types import SimpleNamespace
from typing import Any, Callable, Protocol, TypeVar

from fontTools.designspaceLib import (
    AxisDescriptor,
    AxisLabelDescriptor,
    DesignSpaceDocument,
    DiscreteAxisDescriptor,
    RuleDescriptor,
    SourceDescriptor,
)
from fontTools.feaLib.error import FeatureLibError
from fontTools.misc.transform import DecomposedTransform, Transform
from fontTools.pens.pointPen import AbstractPointPen
from fontTools.pens.recordingPen import RecordingPointPen
from fontTools.ufoLib import (
    FEATURES_FILENAME,
    FONTINFO_FILENAME,
    GROUPS_FILENAME,
    KERNING_FILENAME,
    LIB_FILENAME,
    UFOLibError,
    UFOReader,
    UFOWriter,
)

from ..core import kernutils
from ..core.async_property import async_property
from ..core.classes import (
    Anchor,
    Axes,
    AxisValueLabel,
    BackgroundImage,
    Component,
    ConditionalSubstitutions,
    CrossAxisMapping,
    DiscreteFontAxis,
    FontAxis,
    FontInfo,
    FontSource,
    GlyphAxis,
    GlyphSource,
    Guideline,
    ImageData,
    ImageType,
    Kerning,
    Layer,
    LineMetric,
    OpenTypeFeatures,
    RGBAColor,
    StaticGlyph,
    SubstitutionCondition,
    SubstitutionConditionSet,
    SubstitutionRule,
    VariableGlyph,
    structure,
    unstructure,
)
from ..core.glyphdependencies import GlyphDependencies
from ..core.path import PackedPath, PackedPathPointPen, PointType
from ..core.protocols import WritableFontBackend
from ..core.security import validateImageIdentifier
from ..core.varutils import locationToTuple, makeDenseLocation, makeSparseLocation
from ..core.workers import runInWorker
from .base import WritableBaseBackend
from .extras import (
    EXTRAS_LIB_KEY,
    applyComponentExtras,
    applyCustomDataByIndex,
    collectComponentExtras,
    collectCustomDataByIndex,
    packExtras,
    splitPlistSafe,
    unpackExtras,
    withoutEmpty,
)
from .filewatcher import Change
from .includedfeaturefiles import extractIncludedFeatureFiles
from .sourceimages import UFO_SOURCE_IMAGES_FOLDER_NAME, SourceImagesMixin
from .ufo_utils import extractGlyphNameAndCodePoints
from .watchable import WatchableBackend

logger = logging.getLogger(__name__)


VARIABLE_COMPONENTS_LIB_KEY = "com.black-foundry.variable-components"
GLYPH_DESIGNSPACE_LIB_KEY = "com.black-foundry.glyph-designspace"
SOURCE_NAME_MAPPING_LIB_KEY = "xyz.fontra.source-names"
LAYER_NAME_MAPPING_LIB_KEY = "xyz.fontra.layer-names"
GLYPH_INFOS_LIB_KEY = "xyz.fontra.glyph-infos"
GLYPH_CUSTOM_DATA_LIB_KEY = "xyz.fontra.customData"
GLYPH_SOURCE_CUSTOM_DATA_LIB_KEY = "xyz.fontra.glyph.source.customData"
CONTOUR_STROKES_LIB_KEY = "xyz.fontra.contour-strokes"
CONTOUR_SHAPES_LIB_KEY = "xyz.fontra.contour-shapes"
STROKE_POINT_ATTR = "fontra.stroke"  # see stroke-expand.js
SHAPE_POINT_ATTR = "fontra.shape"  # see smart-shapes.js
LINE_METRICS_HOR_ZONES_KEY = "xyz.fontra.lineMetricsHorizontalLayout.zones"
GLYPH_NOTE_LIB_KEY = "fontra.glyph.note"
RF_GUIDELINE_LOCK_LIB_PREFIX = "com.typemytype.robofont.guideline.locked."
CROSS_AXIS_MAPPING_INFO_LIB_KEY = "xyz.fontra.cross-axis-mapping-info"
SOURCE_IDENTIFIER_LIB_KEY = "xyz.fontra.source-identifier"
DEFAULT_SOURCE_IDENTIFIER = "default"  # the identifier of the source of a single UFO


defaultUFOInfoAttrs = {
    "unitsPerEm": 1000,
    "ascender": 750,
    "descender": -250,
    "xHeight": 500,
    "capHeight": 750,
}


lineMetricsHorDefaults = {
    "ascender": {"value": 0.75, "zone": 0.016},
    "capHeight": {"value": 0.75, "zone": 0.016},
    "xHeight": {"value": 0.5, "zone": 0.016},
    "descender": {"value": -0.25, "zone": -0.016},
    # TODO: baseline does not exist in UFO -> find a solution
    "baseline": {"value": 0, "zone": -0.016},
}


lineMetricsVerMapping = {
    # Fontra / UFO
    "ascender": "openTypeVheaVertTypoAscender",
    "descender": "openTypeVheaVertTypoDescender",
    "lineGap": "openTypeVheaVertTypoLineGap",  # TODO: this doesn't really belong here
    # ("slopeRise", "openTypeVheaCaretSlopeRise"),
    # ("slopeRun", "openTypeVheaCaretSlopeRun"),
    # ("caretOffset", "openTypeVheaCaretOffset"),
}


fontInfoNameMapping = [
    # (Fontra, UFO)
    ("familyName", "familyName"),
    ("versionMajor", "versionMajor"),
    ("versionMinor", "versionMinor"),
    ("copyright", "copyright"),
    ("trademark", "trademark"),
    ("description", "openTypeNameDescription"),
    ("sampleText", "openTypeNameSampleText"),
    ("designer", "openTypeNameDesigner"),
    ("designerURL", "openTypeNameDesignerURL"),
    ("manufacturer", "openTypeNameManufacturer"),
    ("manufacturerURL", "openTypeNameManufacturerURL"),
    ("licenseDescription", "openTypeNameLicense"),
    ("licenseInfoURL", "openTypeNameLicenseURL"),
    ("vendorID", "openTypeOS2VendorID"),
]


ufoFontInfoAttributes = [infoAttr for _, infoAttr in fontInfoNameMapping] + [
    "unitsPerEm"
]


# CustomData, Font Family Level:
ufoInfoAttributesToRoundTripFamilyLevel = [
    "openTypeNameUniqueID",
    "openTypeHeadCreated",
    "openTypeNameVersion",
    "openTypeNamePreferredFamilyName",
    "openTypeNameWWSFamilyName",
    "openTypeOS2CodePageRanges",
    "openTypeOS2UnicodeRanges",
    "openTypeOS2FamilyClass",
    "openTypeOS2Type",  # embedding bit
    "postscriptWindowsCharacterSet",  # The Windows character set.
    "openTypeOS2Panose",
    "openTypeOS2Selection",
    "openTypeOS2WeightClass",  # Note: The OS/2.usWeightClass, OS/2.usWidthClass and post.italicAngle values are not supported by variation data in the MVAR table. # noqa: E501
    "openTypeOS2WidthClass",
]

# CustomData, Font Source Level:
ufoInfoAttributesToRoundTrip = [
    # "openTypeGaspRangeRecords", # part of MVAR, but commented out for now, as too complex
    "openTypeHheaAscender",
    "openTypeHheaCaretOffset",
    "openTypeHheaCaretSlopeRise",
    "openTypeHheaCaretSlopeRun",
    "openTypeHheaDescender",
    "openTypeHheaLineGap",
    "openTypeOS2StrikeoutPosition",
    "openTypeOS2StrikeoutSize",
    "openTypeOS2SubscriptXOffset",
    "openTypeOS2SubscriptXSize",
    "openTypeOS2SubscriptYOffset",
    "openTypeOS2SubscriptYSize",
    "openTypeOS2SuperscriptXOffset",
    "openTypeOS2SuperscriptXSize",
    "openTypeOS2SuperscriptYOffset",
    "openTypeOS2SuperscriptYSize",
    "openTypeOS2TypoAscender",
    "openTypeOS2TypoDescender",
    "openTypeOS2TypoLineGap",
    "openTypeOS2WinAscent",
    "openTypeOS2WinDescent",
    "openTypeVheaCaretOffset",
    "openTypeVheaCaretSlopeRise",
    "openTypeVheaCaretSlopeRun",
    "openTypeVheaVertTypoLineGap",
    "postscriptUnderlinePosition",
    "postscriptUnderlineThickness",
    "openTypeNameCompatibleFullName",
    "openTypeNamePreferredSubfamilyName",
    "openTypeNameWWSSubfamilyName",
    "postscriptBlueFuzz",
    "postscriptBlueScale",
    "postscriptBlueShift",
    "postscriptBlueValues",
    "postscriptFamilyBlues",
    "postscriptFamilyOtherBlues",
    "postscriptForceBold",
    "postscriptIsFixedPitch",
    "postscriptOtherBlues",
    "postscriptSlantAngle",
    "postscriptStemSnapH",
    "postscriptStemSnapV",
]

# Let's NOT expose (for now):
#     "openTypeHeadFlags",  # too low level?
#     "openTypeHeadLowestRecPPEM", # the smallest readable size might different between fonts (eg. Text vs. Display) # noqa: E501
#     "openTypeNameRecords", # more complex, can be all, family level, source level and instance level + different languages # noqa: E501
#     "postscriptUniqueID",
#     "postscriptWeightName",
#     "postscriptDefaultCharacter", # The name of the glyph that should be used as the default character in PFM files. # noqa: E501
#     "postscriptDefaultWidthX", # Default width for glyphs.
#     "postscriptNominalWidthX", # Nominal width for glyphs.


featuresWarning = """\
#
# FONTRA WARNING! Fontra had to alter the feature code when it was read from the UFO.
#
# If you are editing a .designspace/UFO project that was not originally authored with
# Fontra, please beware of the following.
#
# Fontra is not a general purpose UFO features editor, and has limitations that affect
# how the features are written back to the UFO(s) when edited:
# - 'Included files' are resolved and are inlined
# - The same edited feature data is written to all UFOs
# - Variable GPOS features currently lose their variability, unless they use
#   fonttools variable feature syntax: https://github.com/fontra/fontra/issues/2185
#   In a future version of Fontra, variable GPOS features that are spread out over
#   the source UFOs will likely be converted to single-file variable feature syntax.
#

"""


class UFOGlyphSetReader(Protocol):
    contents: dict

    def __contains__(self, glyphName: str) -> bool:
        pass

    def readGlyph(
        self,
        glyphName: str,
        glyphObject: Any | None = None,
        pointPen=None,
        validate=None,
    ) -> None:
        pass

    def getGLIF(self, glyphName: str) -> bytes:
        pass

    def getGLIFModificationTime(self, glyphName: str) -> float | None:
        pass


class UFOGlyphSetWriter(UFOGlyphSetReader, Protocol):

    def writeGlyph(
        self,
        glyphName: str,
        glyphObject: Any | None = None,
        drawPointsFunc=None,
        formatVersion=None,
        validate=None,
    ) -> None:
        pass

    def deleteGlyph(self, glyphName: str) -> None:
        pass

    def writeContents(self) -> None:
        pass


class DummyUFOGlyphSetReader:
    def __init__(self):
        self.contents = {}

    def __contains__(self, glyphName: str) -> bool:
        return False

    def readGlyph(
        self,
        glyphName: str,
        glyphObject: Any | None = None,
        pointPen=None,
        validate=None,
    ) -> None:
        raise NotImplementedError()

    def getGLIF(self, glyphName: str) -> bytes:
        raise NotImplementedError()

    def getGLIFModificationTime(self, glyphName: str) -> float | None:
        raise NotImplementedError()


class DesignspaceBackend(SourceImagesMixin, WatchableBackend, WritableBaseBackend):
    @classmethod
    def fromPath(cls, path: PathLike) -> WritableFontBackend:
        return cls(DesignSpaceDocument.fromfile(path))

    @classmethod
    def createFromPath(cls, path: PathLike) -> WritableFontBackend:
        dsDoc = DesignSpaceDocument()
        dsDoc.write(path)
        return cls(dsDoc)

    def __init__(self, dsDoc: DesignSpaceDocument) -> None:
        super().__init__()
        self._glyphDependenciesTask: asyncio.Task[GlyphDependencies] | None = None
        self._glyphDependencies: GlyphDependencies | None = None
        self._pendingGlyphSets: dict[int, UFOGlyphSetWriter] | None = None
        self._backgroundTasksTask: asyncio.Task | None = None
        self._imageMapping = DoubleDict()
        # image identifier -> UFO path -> image file name
        self._imageLocations: dict[str, dict[str, str]] = defaultdict(dict)
        self._imageDataToWrite: dict[str, ImageData] = {}
        # Set this to true to set "public.truetype.overlap" in each writte .glif's lib:
        self.setOverlapSimpleFlag = False
        self._familyName: str | None = None
        self._defaultFontInfo: UFOFontInfo | None = None
        self._includedFeaturePaths: list[pathlib.Path] = []
        self._initialize(dsDoc)
        self._implicitDefaultLocationBase: str | None = None
        # Descriptions of the written data that only Fontra can read back
        self.nonStandardData: set[str] = set()

    @property
    def path(self) -> str:
        return self.dsDoc.path

    def _initialize(self, dsDoc: DesignSpaceDocument) -> None:
        self.dsDoc = ensureDSSourceNamesAreUnique(dsDoc)

        self.ufoManager = UFOManager()
        self.updateAxisInfo()
        self.loadUFOLayers()
        self.buildGlyphFileNameMapping()
        self.glyphMap = (
            {}
            if self.defaultDSSource is None
            else getGlyphMapFromGlyphSet(self.defaultDSSource.layer.glyphSetReader)
        )
        self.savedGlyphModificationTimes: dict[str, set] = {}
        self.zombieDSSources: dict[str, DSSource] = {}
        self._ltrGlyphs: set | None = None
        self._rtlGlyphs: set | None = None

    def resetGlyphDirections(self):
        self._ltrGlyphs = None
        self._rtlGlyphs = None

    # Font data that has no place in the format, see extras.py

    def _getFontExtras(self) -> dict[str, Any]:
        return unpackExtras(self.dsDoc.lib.get(EXTRAS_LIB_KEY))

    def _putFontExtras(self, extras: dict[str, Any]) -> None:
        storeInDict(self.dsDoc.lib, EXTRAS_LIB_KEY, packExtras(extras))
        self._writeDesignSpaceDocument()

    def _updateFontExtras(self, name: str, value: dict[str, Any]) -> None:
        extras = self._getFontExtras()
        if extras.get(name, {}) != value:
            self._putFontExtras(withoutEmpty(extras | {name: value}))

    def startOptionalBackgroundTasks(self) -> None:
        self._backgroundTasksTask = asyncio.create_task(self.glyphDependencies)

    @property
    def familyName(self) -> str:
        return self._familyName if self._familyName is not None else "Untitled"

    @async_property[GlyphDependencies]
    async def glyphDependencies(self) -> GlyphDependencies:
        if self._glyphDependencies is not None:
            return self._glyphDependencies

        if self.defaultDSSource is None:
            self._glyphDependencies = GlyphDependencies()
            return self._glyphDependencies

        if self._glyphDependenciesTask is None:
            self._glyphDependenciesTask = asyncio.create_task(
                extractGlyphDependenciesFromUFO(
                    self.defaultDSSource.layer.path, self.defaultDSSource.layer.name
                )
            )

            def setResult(task):
                if not task.cancelled() and task.exception() is None:
                    self._glyphDependencies = task.result()

            self._glyphDependenciesTask.add_done_callback(setResult)

        return await self._glyphDependenciesTask

    async def findGlyphsThatUseGlyph(self, glyphName):
        return sorted((await self.glyphDependencies).usedBy.get(glyphName, []))

    def _reloadEverything(self) -> None:
        self._initialize(DesignSpaceDocument.fromfile(self.dsDoc.path))

    def updateAxisInfo(self):
        self.dsDoc.findDefault()
        axes = []
        axisPolePositions = {}
        defaultLocation = {}
        for dsAxis in self.dsDoc.axes:
            axis, poles = unpackDSAxis(dsAxis)
            axes.append(axis)
            axisPolePositions[dsAxis.name] = {dsAxis.map_forward(p) for p in poles}
            defaultLocation[dsAxis.name] = dsAxis.map_forward(dsAxis.default)
        self.axes = axes

        crossAxisMappingInactive = {
            info["index"]: info.get("inactive", False)
            for info in self.dsDoc.lib.get(CROSS_AXIS_MAPPING_INFO_LIB_KEY, [])
        }

        self.axisMappings = [
            CrossAxisMapping(
                description=mapping.description,
                groupDescription=mapping.groupDescription,
                inputLocation=dict(mapping.inputLocation),
                outputLocation=dict(mapping.outputLocation),
                inactive=crossAxisMappingInactive.get(index, False),
            )
            for index, mapping in enumerate(self.dsDoc.axisMappings)
        ]

        self.axisNames = set(defaultLocation)
        self.axisPolePositions = axisPolePositions
        self.defaultLocation = defaultLocation

    async def aclose(self) -> None:
        await self.fileWatcherClose()
        if self._glyphDependenciesTask is not None:
            self._glyphDependenciesTask.cancel()
        if self._backgroundTasksTask is not None:
            self._backgroundTasksTask.cancel()

    @property
    def defaultDSSource(self) -> DSSource | None:
        return self.dsSources.findItem(isDefault=True)

    @property
    def defaultUFOLayer(self) -> UFOLayer:
        assert self.defaultDSSource is not None
        return self.defaultDSSource.layer

    @property
    def defaultReader(self) -> UFOReader:
        return self.defaultUFOLayer.reader

    @property
    def defaultWriter(self) -> UFOWriter:
        return self.defaultUFOLayer.writer

    @property
    def ufoDir(self) -> pathlib.Path:
        return pathlib.Path(
            self.dsDoc.path
            if self.defaultDSSource is None
            else self.defaultUFOLayer.path
        ).parent

    @property
    def defaultFontInfo(self):
        if self._defaultFontInfo is None:
            fontInfo = UFOFontInfo()
            if self.defaultDSSource is not None:
                self.defaultReader.readInfo(fontInfo)
            self._defaultFontInfo = fontInfo
        return self._defaultFontInfo

    @property
    def ltrGlyphs(self):
        if self._ltrGlyphs is None:
            self._classifyGlyphsByDirection()
        return self._ltrGlyphs

    @property
    def rtlGlyphs(self):
        if self._rtlGlyphs is None:
            self._classifyGlyphsByDirection()
        return self._rtlGlyphs

    def _classifyGlyphsByDirection(self):
        features = self._getFeaturesSync()
        self._ltrGlyphs, self._rtlGlyphs = kernutils.classifyGlyphsByDirection(
            self.glyphMap, features.text, self.axes
        )

    def loadUFOLayers(self) -> None:
        manager = self.ufoManager
        self.dsSources: ItemList[DSSource] = ItemList()
        self.ufoLayers: ItemList[UFOLayer] = ItemList()

        makeUniqueSourceName = uniqueNameMaker()
        for source in self.dsDoc.sources:
            if self._familyName is None and source.familyName:
                self._familyName = source.familyName
            ufoPath = os.path.normpath(source.path)
            reader = manager.getReader(ufoPath)
            defaultLayerName = reader.getDefaultLayerName()
            ufoLayerName = source.layerName or defaultLayerName

            sourceLayer = self.ufoLayers.findItem(path=ufoPath, name=ufoLayerName)
            if sourceLayer is None:
                sourceLayer = UFOLayer(
                    manager=manager,
                    path=ufoPath,
                    name=ufoLayerName,
                    fontraLayerName=source.name,
                )
                self.ufoLayers.append(sourceLayer)

            sourceName = source.styleName or (
                sourceLayer.fileName
                if ufoLayerName == defaultLayerName
                else source.layerName
            )
            sourceName = makeUniqueSourceName(sourceName)

            self.dsSources.append(
                DSSource(
                    identifier=source.name,
                    name=sourceName,
                    layer=sourceLayer,
                    location=makeDenseLocation(source.location, self.defaultLocation),
                    isDefault=source == self.dsDoc.default,
                    isSparse=source.layerName is not None,
                )
            )

        self._addNonSourceLayers()
        self._updatePathsToWatch()

    def _addNonSourceLayers(self) -> None:
        # Add remaining layers (background layers, variable glyph layers)
        manager = self.ufoManager
        for source in self.dsDoc.sources:
            ufoPath = os.path.normpath(source.path)
            reader = manager.getReader(ufoPath)
            for ufoLayerName in reader.getLayerNames():
                layer = self.ufoLayers.findItem(path=ufoPath, name=ufoLayerName)
                if layer is None:
                    fontraLayerName = self._getFontraLayerNameFromUFOLayerName(
                        source.name, ufoLayerName
                    )
                    self.ufoLayers.append(
                        UFOLayer(
                            manager=manager,
                            path=ufoPath,
                            name=ufoLayerName,
                            fontraLayerName=fontraLayerName,
                        )
                    )

    def _getNonSourceLayerName(self, ufoPath: str, ufoLayerName: str) -> str:
        # The name that _addNonSourceLayers() will give this layer upon reading
        for source in self.dsDoc.sources:
            if os.path.normpath(source.path) == os.path.normpath(ufoPath):
                return self._getFontraLayerNameFromUFOLayerName(
                    source.name, ufoLayerName
                )
        return ufoLayerName

    def _getFontraLayerNameFromUFOLayerName(self, sourceIdentifier, ufoLayerName):
        fontraLayerName = f"{sourceIdentifier}^{ufoLayerName}"
        if "^" in ufoLayerName:
            # This is possibly a background layer for a sparse master, if the
            # UFO layer name is prefixed with an existing source identifier
            sourceIdentifier, _ = ufoLayerName.split("^", 1)
            if self.dsSources.findItem(identifier=sourceIdentifier) is not None:
                fontraLayerName = ufoLayerName
        return fontraLayerName

    def buildGlyphFileNameMapping(self):
        glifFileNames = {}
        for glyphSet in self.ufoLayers.iterAttrs("glyphSetReader"):
            for glyphName, fileName in glyphSet.contents.items():
                glifFileNames[fileName] = glyphName
        self.glifFileNames = glifFileNames

    # Set this to False to write contents.plist after each glyph, as before
    canBatchGlyphWrites = True
    canStoreCustomData = True  # of the font and of glyphs

    @contextmanager
    def batchGlyphWrites(self):
        """Write each layer's contents.plist once at the end, instead of once for
        every glyph that is written while this context is active.
        """
        if self._pendingGlyphSets is not None or not self.canBatchGlyphWrites:
            # If we are already batching, the outermost context writes
            yield
            return
        self._pendingGlyphSets = {}
        try:
            yield
        finally:
            pending = self._pendingGlyphSets
            self._pendingGlyphSets = None
            for glyphSet in pending.values():
                self.updateGlyphSetContents(glyphSet)

    def updateGlyphSetContents(self, glyphSet: UFOGlyphSetWriter):
        if self._pendingGlyphSets is not None:
            self._pendingGlyphSets[id(glyphSet)] = glyphSet
            return
        glyphSet.writeContents()
        glifFileNames = self.glifFileNames
        for glyphName, fileName in glyphSet.contents.items():
            glifFileNames[fileName] = glyphName

    def ensureGlyphInGlyphOrder(self, layer, glyphName):
        writer = layer.writer
        originalGlyphOrderMapping = layer.originalGlyphOrderMapping
        lib = writer.readLib()
        glyphOrder = lib.get("public.glyphOrder")
        if glyphOrder is not None and glyphName not in glyphOrder:
            glyphOrder.append(glyphName)
            glyphOrder.sort(
                key=lambda gn: originalGlyphOrderMapping.get(gn, 0xFFFFFFFF)
            )
            writer.writeLib(lib)
            self.fileWatcherIgnoreNextChange(os.path.join(layer.path, LIB_FILENAME))

    def ensureGlyphNotInGlyphOrder(self, layer: UFOLayer, glyphName: str) -> None:
        writer = layer.writer
        lib = writer.readLib()
        glyphOrder = lib.get("public.glyphOrder")
        if not layer.originalGlyphOrderMapping and glyphOrder is not None:
            layer.originalGlyphOrderMapping.update(
                {gn: i for i, gn in enumerate(glyphOrder)}
            )

        if glyphOrder is not None and glyphName in glyphOrder:
            glyphOrder.remove(glyphName)
            writer.writeLib(lib)
            self.fileWatcherIgnoreNextChange(os.path.join(layer.path, LIB_FILENAME))

    async def getGlyphMap(self) -> dict[str, list[int]]:
        return dict(self.glyphMap)

    async def putGlyphMap(self, value: dict[str, list[int]]) -> None:
        pass

    async def getGlyph(self, glyphName: str) -> VariableGlyph | None:
        if glyphName not in self.glyphMap:
            return None

        axes = []
        sources = []
        localSources = []
        layers = {}

        defaultStaticGlyph, defaultUFOGlyph = ufoLayerToStaticGlyph(
            self.defaultUFOLayer.glyphSetReader, glyphName
        )

        localDS = defaultUFOGlyph.lib.get(GLYPH_DESIGNSPACE_LIB_KEY)
        if localDS is not None:
            axes, localSources = self._unpackLocalDesignSpace(
                localDS, self.defaultUFOLayer.name
            )
        sourceNameMapping = defaultUFOGlyph.lib.get(SOURCE_NAME_MAPPING_LIB_KEY, {})
        layerNameMapping = defaultUFOGlyph.lib.get(LAYER_NAME_MAPPING_LIB_KEY, {})

        # global per glyph custom data, eg. glyph locking
        customData = defaultUFOGlyph.lib.get(GLYPH_CUSTOM_DATA_LIB_KEY, {})
        glyphExtras = getUFOGlyphExtras(defaultUFOGlyph).get("glyph", {})
        customData |= glyphExtras.get("customData", {})
        for axis in axes:
            axis.customData = glyphExtras.get("axes", {}).get(axis.name, {})

        if defaultUFOGlyph.note:
            customData[GLYPH_NOTE_LIB_KEY] = defaultUFOGlyph.note

        # per glyph source custom data, eg. status color code
        sourcesCustomData = {}

        for ufoLayer in self.ufoLayers:
            if glyphName not in ufoLayer.glyphSetReader:
                continue

            staticGlyph, ufoGlyph = (
                (defaultStaticGlyph, defaultUFOGlyph)
                if ufoLayer == self.defaultUFOLayer
                else ufoLayerToStaticGlyph(ufoLayer.glyphSetReader, glyphName)
            )

            layerName = layerNameMapping.get(
                ufoLayer.fontraLayerName, ufoLayer.fontraLayerName
            )
            sourcesCustomData[layerName] = ufoGlyph.lib.get(
                GLYPH_SOURCE_CUSTOM_DATA_LIB_KEY, {}
            )

            if staticGlyph.backgroundImage is not None:
                staticGlyph.backgroundImage.identifier = self._getImageIdentifier(
                    ufoLayer.path, staticGlyph.backgroundImage.identifier
                )

            layers[ufoLayer.fontraLayerName] = Layer(
                glyph=staticGlyph,
                customData=getUFOGlyphExtras(ufoGlyph).get("customData", {}),
            )

        # When a glyph has axes with names that also exist as global axes, we need
        # to make sure our source locations use the *local* default values. We do
        # that with a location dict that only contains local values for such "shadow"
        # axes.
        localDefaultOverride = {
            axis.name: axis.defaultValue
            for axis in axes
            if axis.name in self.defaultLocation
        }

        for dsSource in self.dsSources:
            glyphSet = dsSource.layer.glyphSetReader
            if glyphName not in glyphSet:
                continue
            sources.append(dsSource.asFontraGlyphSource(localDefaultOverride))

        sources.extend(localSources)

        if layerNameMapping:
            for source in sources:
                source.layerName = layerNameMapping.get(
                    source.layerName, source.layerName
                )
            layers = {
                layerNameMapping.get(layerName, layerName): layer
                for layerName, layer in layers.items()
            }

        for source in sources:
            source.name = sourceNameMapping.get(source.name, source.name)
        numFontSources = len(sources) - len(localSources)
        for index, source in enumerate(sources):
            sourceExtras = (
                glyphExtras.get("sources", {}).get(source.locationBase, {})
                if index < numFontSources
                else glyphExtras.get("localSources", {}).get(
                    str(index - numFontSources), {}
                )
            )
            source.name = sourceExtras.get("name", source.name)
            source.inactive = sourceExtras.get("inactive", False)
            source.customData = sourcesCustomData.get(source.layerName, {})

        return VariableGlyph(
            name=glyphName,
            axes=axes,
            sources=sources,
            layers=layers,
            customData=customData,
        )

    def _unpackLocalDesignSpace(self, dsDict, defaultLayerName):
        axes = [
            GlyphAxis(
                name=axis["name"],
                minValue=axis["minimum"],
                defaultValue=axis["default"],
                maxValue=axis["maximum"],
            )
            for axis in dsDict["axes"]
        ]
        localAxisNames = {axis.name for axis in axes}

        sources = []
        for source in dsDict.get("sources", ()):
            ufoLayerName = source.get("layername", defaultLayerName)
            sourceName = source.get(
                "name",
                ufoLayerName if ufoLayerName != defaultLayerName else "default",
            )

            sourceLocation = {**self.defaultLocation, **source["location"]}
            globalLocation = self._getGlobalPortionOfLocation(
                sourceLocation, localAxisNames
            )
            dsSource = self.dsSources.findItem(
                locationTuple=locationToTuple(globalLocation)
            )
            assert dsSource is not None
            ufoPath = dsSource.layer.path

            ufoLayer = self.ufoLayers.findItem(path=ufoPath, name=ufoLayerName)
            assert ufoLayer is not None
            # Calc the location to be added to the base location
            location = {
                k: v
                for k, v in source["location"].items()
                if dsSource.location.get(k) != v
            }
            sources.append(
                GlyphSource(
                    name=sourceName,
                    locationBase=dsSource.identifier,
                    location=location,
                    layerName=ufoLayer.fontraLayerName,
                )
            )
        return axes, sources

    async def putGlyph(
        self, glyphName: str, glyph: VariableGlyph, codePoints: list[int]
    ) -> None:
        assert isinstance(codePoints, list)
        assert all(isinstance(cp, int) for cp in codePoints)
        if self.glyphMap.get(glyphName) != codePoints:
            self.glyphMap[glyphName] = codePoints
            self.resetGlyphDirections()

        if self._glyphDependencies is not None:
            self._glyphDependencies.update(glyphName, componentNamesFromGlyph(glyph))

        if self.defaultDSSource is None:
            # This is the first glyph ever to be written, and font sources were not set up
            # explicitly, so we need to create the default UFO
            sourceName = getDefaultSourceName(glyph, self.defaultLocation, "Regular")
            self._createDefaultSourceAndUFO(sourceName)

        defaultLayerGlyph = readGlyphOrCreate(
            self.defaultUFOLayer.glyphSetWriter, glyphName, codePoints
        )
        revLayerNameMapping = reverseSparseDict(
            defaultLayerGlyph.lib.get(LAYER_NAME_MAPPING_LIB_KEY, {})
        )

        localAxes = packLocalAxes(glyph.axes)
        localDefaultLocation = {axis.name: axis.defaultValue for axis in glyph.axes}

        # Prepare UFO source layers and local sources
        sourceNameMapping = {}
        layerNameMapping = {}
        localSources: list[dict] = []
        sourcesCustomData = {}
        sourcesExtras = {}
        localSourcesExtras = {}
        for source in glyph.sources:
            sourceInfo = self._prepareUFOSourceLayer(
                glyphName, source, localDefaultLocation, revLayerNameMapping
            )
            if sourceInfo.sourceName != source.name and not (
                source.locationBase and not source.name
            ):
                sourceNameMapping[sourceInfo.sourceName] = source.name
            if sourceInfo.layerName != source.layerName:
                layerNameMapping[sourceInfo.layerName] = source.layerName
            sourceExtras: dict[str, Any] = {}
            if source.inactive:
                sourceExtras["inactive"] = True
                self.nonStandardData.add("the off switch of glyph sources")
            if sourceInfo.localSourceDict is not None:
                if sourceExtras:
                    localSourcesExtras[str(len(localSources))] = sourceExtras
                localSources.append(sourceInfo.localSourceDict)
            else:
                if (
                    source.name
                    and source.name != sourceInfo.dsSource.name
                    and localDefaultLocation.keys().isdisjoint(self.defaultLocation)
                ):
                    # Else the name is in the source name mapping
                    sourceExtras["name"] = source.name
                if sourceExtras:
                    sourcesExtras[sourceInfo.dsSource.identifier] = sourceExtras

            sourcesCustomData[sourceInfo.layerName] = source.customData

        # Prepare local design space
        localDS = {}
        if localAxes:
            localDS["axes"] = localAxes
        if localSources:
            localDS["sources"] = localSources

        storedRevLayerNameMapping = revLayerNameMapping
        revLayerNameMapping = reverseSparseDict(layerNameMapping)
        assert len(revLayerNameMapping) == len(layerNameMapping)

        # Gather all UFO layers
        sourceLayerNames = {source.layerName for source in glyph.sources}
        fontSourceLayerNames = {
            dsSource.layer.fontraLayerName for dsSource in self.dsSources
        }
        # Sources must get the UFO layer that was prepared for them, so do them first
        usedLayers: set[str] = set()
        layers: list[tuple[Layer, UFOLayer]] = []
        for originalLayerName, layer in sorted(
            glyph.layers.items(), key=lambda item: item[0] not in sourceLayerNames
        ):
            isSourceLayer = originalLayerName in sourceLayerNames
            layerName = revLayerNameMapping.get(originalLayerName)
            if layerName is None and not isSourceLayer:
                layerName = storedRevLayerNameMapping.get(originalLayerName)
            if layerName is None:
                layerName = originalLayerName
                mainLayerName, *rest = layerName.split("^", 1)
                mainLayerName = revLayerNameMapping.get(mainLayerName, "^")
                if rest and "^" not in mainLayerName:
                    # A background layer, that belongs in the UFO of its main layer
                    layerName = f"{mainLayerName}^{rest[0]}"

            ufoLayer = self.ufoLayers.findItem(fontraLayerName=layerName)

            if ufoLayer is None:
                ufoPath = self.defaultUFOLayer.path
                if "^" in layerName:
                    ufoPath, layerName = self._findUFOForLayerName(layerName, ufoPath)
                ufoLayer = self.ufoLayers.findItem(path=ufoPath, name=layerName)
            else:
                ufoPath = ufoLayer.path
                layerName = ufoLayer.name

            baseLayerName = layerName
            count = 0
            while (
                ufoLayer is not None
                and not isSourceLayer
                and (
                    ufoLayer.fontraLayerName in usedLayers
                    or ufoLayer.fontraLayerName in fontSourceLayerNames
                )
            ):
                # Another layer goes there, or it is the layer of a font source, that
                # would turn this layer into a glyph source.
                count += 1
                layerName = f"{baseLayerName}#{count}"
                ufoLayer = self.ufoLayers.findItem(path=ufoPath, name=layerName)

            if ufoLayer is None:
                # This layer is not used by any source and we haven't seen it
                # before. Let's create a new layer in the appropriate UFO.
                ufoLayer = self._createUFOLayer(glyphName, ufoPath, layerName, None)

            if ufoLayer.fontraLayerName != originalLayerName:
                layerNameMapping[ufoLayer.fontraLayerName] = originalLayerName

            layers.append((layer, ufoLayer))
            usedLayers.add(ufoLayer.fontraLayerName)

        glyphCustomData = dict(glyph.customData)
        glyphNote = glyphCustomData.pop(GLYPH_NOTE_LIB_KEY, None)
        glyphCustomData, unsafeCustomData = splitPlistSafe(glyphCustomData)
        glyphExtras = withoutEmpty(
            {
                "customData": unsafeCustomData,
                "axes": {
                    axis.name: axis.customData for axis in glyph.axes if axis.customData
                },
                "sources": sourcesExtras,
                "localSources": localSourcesExtras,
            }
        )
        if glyph.axes:
            self.nonStandardData.add("glyph axes")

        # Write all UFO layers
        hasVariableComponents = glyphHasVariableComponents(glyph)
        if hasVariableComponents:
            self.nonStandardData.add("variable components")
        modTimes = set()
        for layer, ufoLayer in layers:
            glyphSet = ufoLayer.glyphSetWriter
            writeGlyphSetContents = glyphName not in glyphSet

            isDefaultLayer = glyphSet == self.defaultUFOLayer.glyphSetWriter
            if isDefaultLayer:
                layerGlyph = defaultLayerGlyph
                storeInLib(layerGlyph, GLYPH_DESIGNSPACE_LIB_KEY, localDS)
                storeInLib(layerGlyph, SOURCE_NAME_MAPPING_LIB_KEY, sourceNameMapping)
                storeInLib(layerGlyph, LAYER_NAME_MAPPING_LIB_KEY, layerNameMapping)
                layerGlyph.note = glyphNote
                storeInLib(layerGlyph, GLYPH_CUSTOM_DATA_LIB_KEY, glyphCustomData)
            else:
                layerGlyph = readGlyphOrCreate(glyphSet, glyphName, codePoints)

            storeInLib(
                layerGlyph,
                GLYPH_SOURCE_CUSTOM_DATA_LIB_KEY,
                sourcesCustomData.get(ufoLayer.fontraLayerName),
            )
            if self.setOverlapSimpleFlag:
                layerGlyph.lib["public.truetype.overlap"] = True

            imageFileName = None
            if layer.glyph.backgroundImage is not None:
                imageFileName = await self._prepareUFOImage(
                    ufoLayer.path, layer.glyph.backgroundImage.identifier
                )

            drawPointsFunc = populateUFOLayerGlyph(
                layerGlyph,
                layer.glyph,
                hasVariableComponents,
                imageFileName=imageFileName,
            )
            if CONTOUR_STROKES_LIB_KEY in layerGlyph.lib:
                self.nonStandardData.add("stroke weights")
            layerExtras = collectStaticGlyphExtras(layer.glyph, hasVariableComponents)
            layerExtras["customData"] = layer.customData
            if isDefaultLayer:
                layerExtras["glyph"] = glyphExtras
            storeInLib(
                layerGlyph, EXTRAS_LIB_KEY, packExtras(withoutEmpty(layerExtras))
            )
            glyphSet.writeGlyph(glyphName, layerGlyph, drawPointsFunc=drawPointsFunc)
            if writeGlyphSetContents:
                # FIXME: this is inefficient if we write many glyphs
                self.updateGlyphSetContents(glyphSet)
                self.ensureGlyphInGlyphOrder(ufoLayer, glyphName)

            modTimes.add(glyphSet.getGLIFModificationTime(glyphName))

        # Prune unused UFO layers
        relevantLayerNames = set(
            layer.fontraLayerName
            for layer in self.ufoLayers
            if glyphName in layer.glyphSetReader
        )

        layersToDelete = relevantLayerNames - usedLayers

        for layerName in sorted(layersToDelete):
            ufoLayer = self.ufoLayers.findItem(fontraLayerName=layerName)
            assert ufoLayer is not None
            glyphSet = ufoLayer.glyphSetWriter
            glyphSet.deleteGlyph(glyphName)
            # FIXME: this is inefficient if we write many glyphs
            self.updateGlyphSetContents(glyphSet)
            if ufoLayer.isDefaultLayer:
                self.ensureGlyphNotInGlyphOrder(ufoLayer, glyphName)
            modTimes.add(None)

        self.savedGlyphModificationTimes[glyphName] = modTimes

    async def _prepareUFOImage(self, ufoPath: str, imageIdentifier: str) -> str:
        """Return the file name of the image in the UFO. More than one UFO can use the
        same image, and each needs a file of its own.
        """
        imageFileName = self._imageLocations[imageIdentifier].get(ufoPath)
        if imageFileName is not None:
            return imageFileName

        imageData = self._imageDataToWrite.pop(imageIdentifier, None)
        otherLocation = self._imageMapping.reverse.get(imageIdentifier)
        if (
            imageData is None
            and otherLocation is not None
            and os.path.isfile(
                os.path.join(otherLocation[0], "images", otherLocation[1])
            )
        ):
            imageData = await self.getBackgroundImage(imageIdentifier)

        imageFileName = f"{imageIdentifier}.png"
        self._addImageLocation(ufoPath, imageFileName, imageIdentifier)
        if imageData is not None:
            await self.putBackgroundImage(imageIdentifier, imageData)
        return imageFileName

    def _addImageLocation(self, ufoPath, imageFileName, imageIdentifier):
        self._imageLocations[imageIdentifier][ufoPath] = imageFileName
        self._imageMapping[ufoPath, imageFileName] = imageIdentifier

    def _findUFOForLayerName(self, layerName, ufoPath):
        if "^" in layerName:
            sourceIdentifier, bgLayerName = layerName.split("^", 1)
            if not bgLayerName:
                bgLayerName = "empty-background-layer-name"
            dsSource = self.dsSources.findItem(identifier=sourceIdentifier)
            if dsSource is not None and not dsSource.isSparse:
                ufoPath = dsSource.layer.path
                layerName = bgLayerName
            # else:
            #     print([s for s in self.dsSources])
            #     assert 0, ("===", sourceIdentifier, layerName)

        return ufoPath, layerName

    def _createDefaultSourceAndUFO(self, sourceName):
        assert not self.dsSources
        assert not self.dsDoc.sources
        sourceIdentifier = makeDSSourceIdentifier(self.dsDoc, 0, None)
        ufoLayer = self._createUFO(sourceName, sourceIdentifier)

        assert os.path.isdir(ufoLayer.path)

        if self._familyName is None:
            self._familyName = pathlib.Path(self.dsDoc.path).stem

        dsSource = DSSource(
            identifier=sourceIdentifier,
            name=sourceName,
            layer=ufoLayer,
            location=self.defaultLocation,
            isDefault=True,
            isSparse=False,
        )
        self.dsSources.append(dsSource)
        self.dsDoc.sources.append(dsSource.asDSSourceDescriptor(self.familyName))
        self._writeDesignSpaceDocument()

    def _prepareUFOSourceLayer(
        self,
        glyphName: str,
        source: GlyphSource,
        localDefaultLocation: dict[str, float],
        revLayerNameMapping: dict[str, str],
    ):
        baseLocation = {}
        if source.locationBase:
            dsSource = self.dsSources.findItem(identifier=source.locationBase)
            if dsSource is not None:
                baseLocation = dsSource.location
            elif self._implicitDefaultLocationBase is None:
                # We allow for ONE non-existing locationBase, as this may have come
                # from a single-file UFO
                self._implicitDefaultLocationBase = source.locationBase
            elif self._implicitDefaultLocationBase != source.locationBase:
                raise ValueError(
                    f"Unknown font source identifier: {source.locationBase}"
                )

        sourceLocation = baseLocation | localDefaultLocation | source.location
        sparseLocalLocation = {
            name: sourceLocation[name]
            for name, value in localDefaultLocation.items()
            if sourceLocation.get(name, value) != value
        }
        sourceLocation = {**self.defaultLocation, **sourceLocation}
        globalLocation = self._getGlobalPortionOfLocation(
            sourceLocation, localDefaultLocation
        )

        dsSource = self.dsSources.findItem(
            locationTuple=locationToTuple(globalLocation)
        )
        if dsSource is None:
            dsSource = self._createDSSourceForGlyph(
                glyphName,
                source.name,
                source.layerName,
                globalLocation,
            )
            self.dsSources.append(dsSource)
            self.dsDoc.sources.append(dsSource.asDSSourceDescriptor(self.familyName))
            self._writeDesignSpaceDocument()

        if sparseLocalLocation:
            layerName = revLayerNameMapping.get(source.layerName, source.layerName)
            ufoPath, layerName = self._findUFOForLayerName(
                layerName, dsSource.layer.path
            )
            assert dsSource.layer.path == ufoPath

            ufoLayer = self.ufoLayers.findItem(path=ufoPath, name=layerName)

            if ufoLayer is None:
                ufoLayer = self._createUFOLayer(glyphName, ufoPath, layerName, None)
            ufoLayerName = ufoLayer.name
            normalizedSourceName = source.name
            normalizedLayerName = ufoLayer.fontraLayerName
            defaultUFOLayerName = ufoLayer.reader.getDefaultLayerName()

            localSourceDict = {"name": source.name}
            if ufoLayerName != defaultUFOLayerName:
                localSourceDict["layername"] = ufoLayerName
            localSourceDict["location"] = makeSparseLocation(
                sourceLocation, {**self.defaultLocation, **localDefaultLocation}
            )
        else:
            normalizedSourceName = dsSource.name
            normalizedLayerName = dsSource.layer.fontraLayerName
            localSourceDict = None

        return SimpleNamespace(
            sourceName=normalizedSourceName,
            layerName=normalizedLayerName,
            localSourceDict=localSourceDict,
            dsSource=dsSource,
        )

    def _createDSSourceForGlyph(
        self,
        glyphName: str | None,
        sourceName: str,
        layerName: str,
        location: dict,
    ) -> DSSource:
        sourceIdentifier = makeDSSourceIdentifier(self.dsDoc, len(self.dsSources), None)

        _, notAtPole = splitLocationByPolePosition(location, self.axisPolePositions)

        if notAtPole:
            # Assume sparse source, add new layer to existing UFO
            poleDSSource = self._findDSSourceForSparseSource(location)
            ufoLayer = self._createUFOLayer(
                glyphName,
                poleDSSource.layer.path,
                layerName,
                sourceIdentifier,
                mustCreateNewLayer=True,
            )
        else:
            # New UFO
            ufoLayer = self._createUFO(sourceName, sourceIdentifier)

        return DSSource(
            identifier=sourceIdentifier,
            name=sourceName,
            layer=ufoLayer,
            location=location,
            isSparse=notAtPole,
        )

    def _findDSSourceForSparseSource(self, location, dsSources=None):
        if dsSources is None:
            dsSources = self.dsSources
        atPole, _ = splitLocationByPolePosition(location, self.axisPolePositions)
        atPole = {**self.defaultLocation, **atPole}
        poleDSSource = dsSources.findItem(locationTuple=locationToTuple(atPole))
        if poleDSSource is None:
            poleDSSource = dsSources.findItem(isDefault=True)
            assert poleDSSource is not None

        return poleDSSource

    def _createUFO(self, sourceName: str, sourceIdentifier: str) -> UFOLayer:
        dsFileName = pathlib.Path(self.dsDoc.path).stem
        # Replace the characters that Windows doesn't allow in file names
        sourceName = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "-", sourceName)
        suggestedUFOFileName = f"{dsFileName}_{sourceName}"

        ufoPath = os.fspath(makeUniqueUFOPath(self.ufoDir, suggestedUFOFileName))

        writer = self.ufoManager.getWriter(ufoPath)  # this creates the UFO
        info = UFOFontInfo()
        for infoAttr in ufoFontInfoAttributes:
            value = getattr(self.defaultFontInfo, infoAttr, None)
            if value is not None:
                setattr(info, infoAttr, value)
        writer.writeInfo(info)
        glyphSet = writer.getGlyphSet()  # this creates the default layer
        glyphSet.writeContents()
        writer.writeLayerContents()
        ufoLayerName = writer.getDefaultLayerName()
        assert os.path.isdir(ufoPath)

        ufoLayer = UFOLayer(
            manager=self.ufoManager,
            path=ufoPath,
            name=ufoLayerName,
            fontraLayerName=sourceIdentifier,
        )
        self.ufoLayers.append(ufoLayer)
        self._updatePathsToWatch()
        return ufoLayer

    def _createUFOLayer(
        self,
        glyphName: str | None,
        ufoPath: str,
        suggestedLayerName: str,
        fontraLayerName: str | None,
        mustCreateNewLayer: bool = False,
    ) -> UFOLayer:
        writer = self.ufoManager.getWriter(ufoPath)
        existingLayerNames = set(writer.getLayerNames())
        ufoLayerName = suggestedLayerName
        count = 0

        if mustCreateNewLayer:
            while ufoLayerName in existingLayerNames:
                count += 1
                ufoLayerName = f"{suggestedLayerName}#{count}"
            # This creates the layer
            self.ufoManager.getGlyphSetWriter(ufoPath, ufoLayerName)
        elif glyphName is not None:
            # getGlyphSetWriter() will create the layer if it doesn't already exist
            while glyphName in self.ufoManager.getGlyphSetWriter(ufoPath, ufoLayerName):
                # TODO: THIS IS NOT COVERED BY TESTS
                # The glyph already exists in the layer, which means there is
                # a conflict. Let's make up a layer name in which the glyph
                # does not exist.
                count += 1
                ufoLayerName = f"{suggestedLayerName}#{count}"

        if ufoLayerName not in existingLayerNames:
            glyphSet = self.ufoManager.getGlyphSetWriter(ufoPath, ufoLayerName)
            glyphSet.writeContents()
            writer.writeLayerContents()

        assert ufoLayerName, repr(ufoLayerName)

        if fontraLayerName is None:
            fontraLayerName = self._getNonSourceLayerName(ufoPath, ufoLayerName)

        ufoLayer = UFOLayer(
            manager=self.ufoManager,
            path=ufoPath,
            name=ufoLayerName,
            fontraLayerName=fontraLayerName,
        )
        self.ufoLayers.append(ufoLayer)

        return ufoLayer

    def _getGlobalPortionOfLocation(self, location, localAxisNames):
        fontAxisNames = self.axisNames
        globalLocation = {
            name: value
            for name, value in location.items()
            if name in fontAxisNames and name not in localAxisNames
        }
        return {**self.defaultLocation, **globalLocation}

    async def deleteGlyph(self, glyphName: str) -> None:
        if glyphName not in self.glyphMap:
            logger.debug(f"Can't delete unknown glyph '{glyphName}'")
            return

        for ufoLayer in self.ufoLayers:
            glyphSet = ufoLayer.glyphSetWriter
            if glyphName in glyphSet:
                glyphSet.deleteGlyph(glyphName)
                # FIXME: this is inefficient if we write many glyphs
                glyphSet.writeContents()
                if ufoLayer.isDefaultLayer:
                    self.ensureGlyphNotInGlyphOrder(ufoLayer, glyphName)
        del self.glyphMap[glyphName]
        self.savedGlyphModificationTimes[glyphName] = {None}
        if self._glyphDependencies is not None:
            self._glyphDependencies.update(glyphName, ())

        self.resetGlyphDirections()

    async def getFontInfo(self) -> FontInfo:
        ufoInfo = self.defaultFontInfo
        info = {}
        for fontraName, ufoName in fontInfoNameMapping:
            value = getattr(ufoInfo, ufoName, None)
            if value is not None:
                info[fontraName] = value

        customData = {}
        for infoAttr in ufoInfoAttributesToRoundTripFamilyLevel:
            value = getattr(ufoInfo, infoAttr, None)
            if value is not None:
                customData[infoAttr] = value

        customData |= self._getFontExtras().get("fontInfo", {}).get("customData", {})
        if customData:
            info["customData"] = customData

        return FontInfo(**info)

    async def putFontInfo(self, fontInfo: FontInfo):
        infoDict: dict[str, Any] = {}
        for fontraName, ufoName in fontInfoNameMapping:
            infoDict[ufoName] = getattr(fontInfo, fontraName, None)

        if fontInfo.familyName:
            self._familyName = fontInfo.familyName

        for infoAttr in ufoInfoAttributesToRoundTripFamilyLevel:
            infoDict[infoAttr] = fontInfo.customData.get(infoAttr)

        self._updateGlobalFontInfo(infoDict)
        customData = {
            k: v
            for k, v in fontInfo.customData.items()
            if k not in ufoInfoAttributesToRoundTripFamilyLevel
        }
        self._updateFontExtras("fontInfo", withoutEmpty({"customData": customData}))

    async def getAxes(self) -> Axes:
        extras = self._getFontExtras().get("axes", {})
        axes = Axes(
            axes=deepcopy(self.axes),
            mappings=deepcopy(self.axisMappings),
            elidedFallBackname=self.dsDoc.elidedFallbackName
            or extras.get("elidedFallBackname"),
            customData=extras.get("customData", {}),
        )
        for axis in axes.axes:
            axis.customData = extras.get("axes", {}).get(axis.name, {})
        return axes

    def _putAxesExtras(self, axes: Axes, extras: dict[str, Any]) -> None:
        axesCustomData = {
            axis.name: axis.customData for axis in axes.axes if axis.customData
        }
        self._updateFontExtras(
            "axes",
            withoutEmpty(
                extras | {"customData": axes.customData, "axes": axesCustomData}
            ),
        )

    async def putAxes(self, axes: Axes) -> None:
        previousLabelNames = {axis.name: axis.labelNames for axis in self.dsDoc.axes}
        self.dsDoc.axes = []
        self.dsDoc.axisMappings = []
        self.dsDoc.elidedFallbackName = axes.elidedFallBackname

        for axis in axes.axes:
            labelNames = dict(previousLabelNames.get(axis.name, {}))
            labelNames.pop("en", None)
            if axis.label and axis.label != axis.name:
                labelNames["en"] = axis.label
            axisParameters = dict(
                name=axis.name,
                tag=axis.tag,
                default=axis.defaultValue,
                map=deepcopy(axis.mapping) if axis.mapping else None,
                axisLabels=packAxisLabels(axis.valueLabels),
                hidden=axis.hidden,
                labelNames=labelNames,
            )

            if isinstance(axis, FontAxis):
                axisParameters["minimum"] = axis.minValue
                axisParameters["maximum"] = axis.maxValue
            else:
                assert isinstance(axis, DiscreteFontAxis)
                axisParameters["values"] = axis.values

            self.dsDoc.addAxisDescriptor(**axisParameters)

        crossAxisMappingInfo = []

        for index, mapping in enumerate(axes.mappings):
            self.dsDoc.addAxisMappingDescriptor(
                description=mapping.description,
                groupDescription=mapping.groupDescription,
                inputLocation=mapping.inputLocation,
                outputLocation=mapping.outputLocation,
            )
            if mapping.inactive:
                crossAxisMappingInfo.append({"index": index, "inactive": True})

        storeInDict(
            self.dsDoc.lib, CROSS_AXIS_MAPPING_INFO_LIB_KEY, crossAxisMappingInfo
        )

        self.updateAxisInfo()
        self._writeDesignSpaceDocument()
        self._putAxesExtras(axes, {})
        self.loadUFOLayers()

    async def getSources(self) -> dict[str, FontSource]:
        unitsPerEm = await self.getUnitsPerEm()
        sources = {
            dsSource.identifier: dsSource.asFontraFontSource(unitsPerEm)
            for dsSource in self.dsSources
        }
        extras = self._getFontExtras().get("sources", {})
        return {
            identifier: applyFontSourceExtras(source, extras.get(identifier, {}))
            for identifier, source in sources.items()
        }

    async def putSources(self, sources: dict[str, FontSource]) -> None:
        newDSSources: ItemList[DSSource] = ItemList()
        for sourceIdentifier, fontSource in sorted(
            sources.items(), key=lambda item: item[1].isSparse
        ):
            denseSourceLocation = makeDenseLocation(
                fontSource.location, self.defaultLocation
            )
            dsSource = self.dsSources.findItem(identifier=sourceIdentifier)

            if dsSource is None:
                # Revive previously deleted DSSource
                dsSource = self.zombieDSSources.pop(sourceIdentifier, None)

            if dsSource is None:
                # Fall back to search by location
                dsSource = self.dsSources.findItem(
                    locationTuple=locationToTuple(denseSourceLocation)
                )

            if dsSource is not None:
                if dsSource.isDefault and dsSource.isSparse:
                    raise ValueError("The default source cannot be sparse")
                if not fontSource.isSparse and dsSource.mustBeSparse:
                    raise ValueError(
                        "A source using a non-default UFO layer cannot be made not sparse"
                    )
                dsSource = replace(
                    dsSource,
                    identifier=sourceIdentifier,
                    name=fontSource.name,
                    location=denseSourceLocation,
                    isSparse=fontSource.isSparse,
                )
                if dsSource.layer.fontraLayerName != sourceIdentifier:
                    # The same as upon reading
                    dsSource = replace(
                        dsSource,
                        layer=replace(dsSource.layer, fontraLayerName=sourceIdentifier),
                    )
            else:
                if not fontSource.isSparse:
                    # Create a whole new UFO
                    ufoLayer = self._createUFO(fontSource.name, sourceIdentifier)
                else:
                    # Create a new layer in the appropriate existing UFO
                    poleDSSource = self._findDSSourceForSparseSource(
                        denseSourceLocation, newDSSources
                    )
                    ufoLayer = self._createUFOLayer(
                        None, poleDSSource.layer.path, fontSource.name, sourceIdentifier
                    )

                dsSource = DSSource(
                    identifier=sourceIdentifier,
                    name=fontSource.name,
                    layer=ufoLayer,
                    location=denseSourceLocation,
                    isDefault=denseSourceLocation == self.defaultLocation,
                    isSparse=fontSource.isSparse,
                )

            if not dsSource.isSparse:
                updateFontInfoFromFontSource(dsSource.layer.writer, fontSource)
                self.fileWatcherIgnoreNextChange(
                    os.path.join(dsSource.layer.path, FONTINFO_FILENAME)
                )
                self.fileWatcherIgnoreNextChange(
                    os.path.join(dsSource.layer.path, LIB_FILENAME)
                )

            newDSSources.append(dsSource)

        if not newDSSources:
            fallbackDefaultSource = self.dsSources.findItem(isDefault=True)
            if fallbackDefaultSource is not None:
                newDSSources.append(fallbackDefaultSource)

        self.zombieDSSources.update(
            {s.identifier: s for s in self.dsSources if s.identifier not in sources}
        )

        self.dsSources = newDSSources

        # Prune layers
        newLayers: ItemList[UFOLayer] = ItemList()
        for dsSource in newDSSources:
            newLayers.append(dsSource.layer)
        self.ufoLayers = newLayers

        axisOrder = [axis.name for axis in self.dsDoc.axes]
        newSourceDescriptors = [
            source.asDSSourceDescriptor(self.familyName) for source in newDSSources
        ]
        self.dsDoc.sources = sortedSourceDescriptors(
            newSourceDescriptors, self.dsDoc.sources, axisOrder
        )

        self._addNonSourceLayers()

        self._writeDesignSpaceDocument()

        sourcesExtras = {
            identifier: collectFontSourceExtras(source)
            for identifier, source in sources.items()
        }
        self._updateFontExtras("sources", withoutEmpty(sourcesExtras))

        await self.fileWatcherNotifyCallbacks({"glyphs": None})

    async def getUnitsPerEm(self) -> int:
        return self.defaultFontInfo.unitsPerEm

    async def putUnitsPerEm(self, value: int) -> None:
        self._updateGlobalFontInfo({"unitsPerEm": value})

    def _updateGlobalFontInfo(self, infoDict: dict) -> None:
        _updateFontInfoFromDict(self.defaultFontInfo, infoDict)
        ufoPaths = sorted(set(self.ufoLayers.iterAttrs("path")))
        for ufoPath in ufoPaths:
            writer = self.ufoManager.getWriter(ufoPath)
            info = UFOFontInfo()
            writer.readInfo(info)
            _updateFontInfoFromDict(info, infoDict)
            writer.writeInfo(info)
            self.fileWatcherIgnoreNextChange(os.path.join(ufoPath, FONTINFO_FILENAME))

    async def getKerning(self) -> dict[str, Kerning]:
        groups: dict[str, list[str]] = {}
        dsSources = [dsSource for dsSource in self.dsSources if not dsSource.isSparse]
        sourceIdentifiers = [dsSource.identifier for dsSource in dsSources]
        valueDicts: dict[str, dict[str, dict]] = defaultdict(lambda: defaultdict(dict))

        for dsSource in dsSources:
            groups = mergeKernGroups(groups, dsSource.layer.reader.readGroups())
            sourceKerning = dsSource.layer.reader.readKerning()

            for (leftKey, rightKey), value in sourceKerning.items():
                valueDicts[leftKey][rightKey][dsSource.identifier] = value

        values = {
            adjustGroupPrefix(left): {
                adjustGroupPrefix(right): [
                    valueDict.get(key) for key in sourceIdentifiers
                ]
                for right, valueDict in rightDict.items()
            }
            for left, rightDict in valueDicts.items()
        }

        groupsSide1, groupsSide2 = splitGroups(groups)

        kerning = Kerning(
            groupsSide1=groupsSide1,
            groupsSide2=groupsSide2,
            sourceIdentifiers=sourceIdentifiers,
            values=values,
        )

        kerning = self._flipRTLKerning(kerning)

        extraKerning = {
            kernType: structure(table, Kerning)
            for kernType, table in self._getFontExtras().get("kerning", {}).items()
        }
        if "kern" in extraKerning:
            kerning = mergeSparseKerning(
                kerning,
                extraKerning["kern"],
                set(self.dsSources.iterAttrs("identifier")),
            )

        return extraKerning | {"kern": kerning}

    async def putKerning(self, kerning: dict[str, Kerning]) -> None:
        extraKerning = {}
        for kernType, kerningTable in kerning.items():
            if kernType != "kern":
                # UFO only has horizontal kerning
                extraKerning[kernType] = unstructure(kerningTable)
                if kerningTable.values:
                    self.nonStandardData.add(
                        "vertical kerning"
                        if kernType == "vkrn"
                        else f"{kernType} kerning"
                    )
                continue

            dsSources = [
                self.dsSources.findRequiredItem(identifier=sourceIdentifier)
                for sourceIdentifier in kerningTable.sourceIdentifiers
            ]
            sparseIdentifiers = {
                dsSource.identifier for dsSource in dsSources if dsSource.isSparse
            }
            if sparseIdentifiers:
                # A sparse source is a layer, and only whole UFOs have kerning
                kerningTable, sparseTable = splitSparseKerning(
                    kerningTable, sparseIdentifiers
                )
                if sparseTable.values:
                    extraKerning[kernType] = unstructure(sparseTable)
                    self.nonStandardData.add("kerning of sparse sources")

            kerningTable = self._flipRTLKerning(kerningTable)
            sourceIdentifiers = kerningTable.sourceIdentifiers

            kerningPerSource: dict = defaultdict(dict)

            for left, rightDict in kerningTable.values.items():
                left = "public.kern1." + left[1:] if left.startswith("@") else left
                for right, values in rightDict.items():
                    right = (
                        "public.kern2." + right[1:] if right.startswith("@") else right
                    )
                    for sourceIdentifier, value in zip(sourceIdentifiers, values):
                        if value is not None:
                            kerningPerSource[sourceIdentifier][left, right] = value

            for dsSource in self.dsSources:
                if dsSource.isSparse:
                    continue
                groups = prefixGroups(
                    kerningTable.groupsSide1, "public.kern1."
                ) | prefixGroups(kerningTable.groupsSide2, "public.kern2.")
                otherGroups = {
                    name: glyphNames
                    for name, glyphNames in dsSource.layer.reader.readGroups().items()
                    if not name.startswith("public.kern")
                }
                dsSource.layer.writer.writeGroups(otherGroups | groups)
                ufoKerning = kerningPerSource.get(dsSource.identifier, {})
                dsSource.layer.writer.writeKerning(ufoKerning)
                self.fileWatcherIgnoreNextChange(
                    os.path.join(dsSource.layer.path, GROUPS_FILENAME)
                )
                self.fileWatcherIgnoreNextChange(
                    os.path.join(dsSource.layer.path, KERNING_FILENAME)
                )

        self._updateFontExtras("kerning", extraKerning)

    def _flipRTLKerning(self, kerning: Kerning) -> Kerning:
        ufoVersionMajor, _ = self.defaultReader.formatVersionTuple

        if ufoVersionMajor != 3 or not self.rtlGlyphs:
            return kerning

        # UFO3's kerning direction is "writing direction", but kerning in Fontra
        # is "visual left to right", so let's flip any right-to-left kerning.
        # We do this on read *and* on write
        ltrKerning, rtlKerning = kernutils.splitKerningByDirection(
            kerning, self.ltrGlyphs, self.rtlGlyphs
        )
        rtlKerning = kernutils.flipKerningDirection(rtlKerning)
        return kernutils.mergeKerning(ltrKerning, rtlKerning)

    async def getFeatures(self) -> OpenTypeFeatures:
        return self._getFeaturesSync()

    def _getFeaturesSync(self) -> OpenTypeFeatures:
        featureText = self.defaultReader.readFeatures()

        self._updateIncludedFeaturePaths(featureText)

        try:
            resolvedFeatureText = resolveFeatureIncludes(
                featureText, self.ufoDir, set(self.glyphMap)
            )
        except FeatureLibError as e:
            logger.info(f"can't resolve included feature files: {e}")
        else:
            if resolvedFeatureText != featureText:
                featureText = featuresWarning + resolvedFeatureText

        extras = self._getFontExtras().get("features", {})
        if extras.get("language") and not featureText.strip():
            return structure(extras, OpenTypeFeatures)

        return OpenTypeFeatures(
            language="fea", text=featureText, customData=extras.get("customData", {})
        )

    def updateIncludedFeaturePaths(self) -> None:
        self._updateIncludedFeaturePaths(self.defaultReader.readFeatures())

    def _updateIncludedFeaturePaths(self, featureText: str) -> None:
        self._includedFeaturePaths = extractIncludedFeatureFiles(
            featureText, pathlib.Path(self.defaultUFOLayer.path).parent
        )
        self._updatePathsToWatch()

    async def putFeatures(self, features: OpenTypeFeatures) -> None:
        if features.language != "fea":
            self._updateFontExtras(
                "features", unstructure(features) if features.text else {}
            )
            if features.text:
                self.nonStandardData.add(f"features written in {features.language}")
            return

        paths = sorted(set(self.ufoLayers.iterAttrs("path")))
        for path in paths:
            writer = self.ufoManager.getWriter(path)
            writer.writeFeatures(features.text)
            self.fileWatcherIgnoreNextChange(os.path.join(path, FEATURES_FILENAME))

        self._updateFontExtras(
            "features", withoutEmpty({"customData": features.customData})
        )
        self.resetGlyphDirections()

    async def getConditionalSubstitutions(self) -> ConditionalSubstitutions:
        return ConditionalSubstitutions(
            featureTags=self.dsDoc.lib.get(
                "com.github.fonttools.varLib.featureVarsFeatureTag",
                ["rclt"] if self.dsDoc.rulesProcessingLast else ["rvrn"],
            ),
            rules=unpackRules(self.dsDoc.rules),
        )

    async def putConditionalSubstitutions(
        self, substitutions: ConditionalSubstitutions
    ) -> None:
        self.dsDoc.rulesProcessingLast = substitutions.featureTags != ["rvrn"]
        featureTags = (
            None
            if substitutions.featureTags == ["rvrn"]
            or substitutions.featureTags == ["rclt"]
            else substitutions.featureTags
        )
        storeInDict(
            self.dsDoc.lib,
            "com.github.fonttools.varLib.featureVarsFeatureTag",
            featureTags,
        )

        self.dsDoc.rules = packRules(substitutions.rules)

        self._writeDesignSpaceDocument()

    async def getBackgroundImage(self, imageIdentifier: str) -> ImageData | None:
        validateImageIdentifier(imageIdentifier)
        imageInfo = self._imageMapping.reverse.get(imageIdentifier)
        if imageInfo is None:
            # Perhaps it is waiting for a glyph, see putBackgroundImage()
            return self._imageDataToWrite.get(imageIdentifier)

        ufoPath, imageFileName = imageInfo
        writer = self.ufoManager.getWriter(ufoPath)

        try:
            data = writer.readImage(imageFileName, validate=True)
        except UFOLibError as e:
            logger.warning(str(e))
            return None

        return ImageData(type=ImageType.PNG, data=data)

    async def putBackgroundImage(self, imageIdentifier: str, data: ImageData) -> None:
        validateImageIdentifier(imageIdentifier)
        if data.type != ImageType.PNG:
            data = convertImageData(data, ImageType.PNG)

        imageInfo = self._imageMapping.reverse.get(imageIdentifier)
        if imageInfo is None:
            # We don't yet know in which layer to write this image, let's postpone
            # until putGlyph() comes across it.
            self._imageDataToWrite[imageIdentifier] = data
        else:
            for ufoPath, imageFileName in self._imageLocations[imageIdentifier].items():
                writer = self.ufoManager.getWriter(ufoPath)
                writer.writeImage(imageFileName, data.data, validate=True)

    def _getSourceImageFolders(self) -> list[pathlib.Path]:
        # The "images" folder of a UFO is for images that are used by a glyph, and the
        # "data" folder is for things like this. The default UFO comes first, but
        # another one could have been the default before.
        paths = [self.defaultUFOLayer.path, *self.ufoLayers.iterAttrs("path")]
        return [
            pathlib.Path(path) / "data" / UFO_SOURCE_IMAGES_FOLDER_NAME
            for path in dict.fromkeys(paths)
        ]

    def _getImageIdentifier(self, ufoPath: str, imageFileName: str) -> str:
        key = (ufoPath, imageFileName)
        imageIdentifier = self._imageMapping.get(key)

        if imageIdentifier is None:
            ufoFileName = os.path.basename(ufoPath)
            imageIdentifier = str(
                uuid.uuid5(
                    uuid.NAMESPACE_URL,
                    f"https://fontra.xyz/image-ids/{ufoFileName}/{imageFileName}",
                )
            )
            self._addImageLocation(ufoPath, imageFileName, imageIdentifier)

        return imageIdentifier

    async def getCustomData(self) -> dict[str, Any]:
        return self._unpackCustomData(self.dsDoc.lib)

    async def putCustomData(self, lib) -> None:
        self.dsDoc.lib = self._packCustomData(lib, self.dsDoc.lib)
        self._writeDesignSpaceDocument()

    # Not custom data: other methods write these
    managedLibKeys = {CROSS_AXIS_MAPPING_INFO_LIB_KEY, EXTRAS_LIB_KEY}

    def _isManagedLibKey(self, key: str) -> bool:
        return key in self.managedLibKeys

    def _unpackCustomData(self, lib: dict[str, Any]) -> dict[str, Any]:
        customData = {
            k: deepcopy(v) for k, v in lib.items() if not self._isManagedLibKey(k)
        }
        return customData | self._getFontExtras().get("customData", {})

    def _packCustomData(
        self, customData: dict[str, Any], currentLib: dict[str, Any]
    ) -> dict[str, Any]:
        lib, unsafeCustomData = splitPlistSafe(
            {k: v for k, v in customData.items() if not self._isManagedLibKey(k)}
        )
        lib |= {k: v for k, v in currentLib.items() if self._isManagedLibKey(k)}
        extras = unpackExtras(lib.pop(EXTRAS_LIB_KEY, None))
        extras["customData"] = unsafeCustomData
        storeInDict(lib, EXTRAS_LIB_KEY, packExtras(withoutEmpty(extras)))
        return deepcopy(lib)

    async def getGlyphInfos(self) -> dict[str, Any]:
        lib = self.defaultReader.readLib()
        glyphInfos = unpackExtras(lib.get(GLYPH_INFOS_LIB_KEY))
        categories = lib.get("public.openTypeCategories", {})

        for glyphName, category in categories.items():
            infos = glyphInfos.get(glyphName, {})
            if category == "mark":
                infos["category"] = "Mark"
                infos["subcategory"] = "Nonspacing"
            elif category == "ligature":
                infos["subcategory"] = "Ligature"
            glyphInfos[glyphName] = infos

        return glyphInfos

    async def putGlyphInfos(self, glyphInfos: dict[str, Any]) -> None:
        newGlyphInfos = {}
        categories = {}

        for glyphName, infos in glyphInfos.items():
            infos = deepcopy(infos)
            if infos.get("subcategory") == "Ligature":
                categories[glyphName] = "ligature"
                del infos["subcategory"]
            elif (
                infos.get("category") == "Mark"
                and infos.get("subcategory") == "Nonspacing"
            ):
                categories[glyphName] = "mark"
                del infos["category"]
                del infos["subcategory"]
            if infos:
                newGlyphInfos[glyphName] = infos

        paths = sorted(set(self.ufoLayers.iterAttrs("path")))
        for path in paths:
            writer = self.ufoManager.getWriter(path)
            lib = writer.readLib()

            # Keep the categories that getGlyphInfos() has no equivalent for
            otherCategories = {
                glyphName: category
                for glyphName, category in lib.get(
                    "public.openTypeCategories", {}
                ).items()
                if category not in {"mark", "ligature"}
            }
            storeInDict(lib, GLYPH_INFOS_LIB_KEY, packExtras(newGlyphInfos))
            storeInDict(lib, "public.openTypeCategories", otherCategories | categories)
            writer.writeLib(lib)

    def copyUnmodeledData(self, other: DesignspaceBackend) -> None:
        """Copy what Fontra has no notion of, but `other` has: instances, the names of
        axes in other languages, the order of the glyphs, etc. The sources must have
        been copied before.
        """
        dsDoc, otherDoc = self.dsDoc, other.dsDoc
        if dsDoc.axes:
            dsDoc.instances = deepcopy(otherDoc.instances)
            dsDoc.variableFonts = deepcopy(otherDoc.variableFonts)
            dsDoc.locationLabels = deepcopy(otherDoc.locationLabels)
            otherAxes = {axis.name: axis for axis in otherDoc.axes}
            for axis in dsDoc.axes:
                if axis.name in otherAxes:
                    axis.labelNames = otherAxes[axis.name].labelNames | axis.labelNames
                    axis.axisOrdering = otherAxes[axis.name].axisOrdering
            for instance in dsDoc.instances:
                # Relative to the old location
                instance.path = None
            self._writeDesignSpaceDocument()

        for dsSource in self.dsSources:
            otherSource = other.dsSources.findItem(identifier=dsSource.identifier)
            if dsSource.isSparse or otherSource is None or otherSource.isSparse:
                continue
            reader, writer = otherSource.layer.reader, dsSource.layer.writer

            lib = writer.readLib()
            otherLib = {
                k: v
                for k, v in reader.readLib().items()
                if not k.startswith(
                    ("xyz.fontra.", RF_GUIDELINE_LOCK_LIB_PREFIX, "public.openType")
                )
            }
            if otherLib.keys() - lib.keys():
                writer.writeLib(otherLib | lib)

            groups = writer.readGroups()
            otherGroups = {
                k: v
                for k, v in reader.readGroups().items()
                if not k.startswith("public.kern")
            }
            if otherGroups.keys() - groups.keys():
                writer.writeGroups(otherGroups | groups)

    def _writeDesignSpaceDocument(self):
        for source in self.dsDoc.sources:
            source.location = {**self.defaultLocation, **source.location}
        self.dsDoc.write(self.dsDoc.path)
        self.fileWatcherIgnoreNextChange(self.dsDoc.path)

    def fileWatcherWasInstalled(self):
        self._updatePathsToWatch()

    def _updatePathsToWatch(self):
        paths = sorted(set(self.ufoLayers.iterAttrs("path")))
        if self.dsDoc.path:
            paths.append(self.dsDoc.path)

        self.fileWatcherSetPaths(paths + self._includedFeaturePaths)

    async def fileWatcherProcessChanges(
        self, changes: set[tuple[Change, str]]
    ) -> dict[str, Any] | None:
        changedItems = await self._analyzeExternalChanges(changes)
        if changedItems is None:
            # The .designspace file changed, or a .ufo was replaced: reload all the things
            self._reloadEverything()
            return None

        glyphMapUpdates: dict[str, list[int] | None] = {}

        # TODO: update glyphMap for changed non-new glyphs

        for glyphName in changedItems.newGlyphs | changedItems.changedGlyphs:
            assert self.defaultDSSource is not None
            try:
                glifData = self.defaultDSSource.layer.glyphSetReader.getGLIF(glyphName)
            except KeyError:
                logger.info(f"new glyph '{glyphName}' not found in default source")
                continue
            gn, codePoints = extractGlyphNameAndCodePoints(glifData)
            if self.glyphMap.get(glyphName) != codePoints:
                glyphMapUpdates[glyphName] = codePoints

        for glyphName in changedItems.deletedGlyphs:
            if glyphName in self.glyphMap:
                glyphMapUpdates[glyphName] = None

        reloadPattern = changedItems.reloadPattern
        if changedItems.changedGlyphs:
            reloadPattern["glyphs"] = dict.fromkeys(changedItems.changedGlyphs)

        if glyphMapUpdates:
            reloadPattern["glyphMap"] = None
            for glyphName, updatedCodePoints in glyphMapUpdates.items():
                if updatedCodePoints is None:
                    del self.glyphMap[glyphName]
                else:
                    self.glyphMap[glyphName] = updatedCodePoints
            self.resetGlyphDirections()

        return reloadPattern

    async def _analyzeExternalChanges(self, changes) -> SimpleNamespace | None:
        if any(
            os.path.splitext(path)[1] in {".designspace", ".ufo"} for _, path in changes
        ):
            # .designspace or whole .ufo changed externally, reload all the things
            return None

        changedItems = SimpleNamespace(
            reloadPattern={},
            changedGlyphs=set(),
            newGlyphs=set(),
            deletedGlyphs=set(),
            rebuildGlyphSetContents=False,
        )

        for change, path in sorted(changes):
            fileName = os.path.basename(path)
            _, fileSuffix = os.path.splitext(fileName)

            if fileSuffix == ".glif":
                self._analyzeExternalGlyphChanges(change, path, changedItems)

            if fileName == FONTINFO_FILENAME:
                changedItems.reloadPattern["fontInfo"] = None
                changedItems.reloadPattern["sources"] = None
                self._defaultFontInfo = None

            if fileName in {KERNING_FILENAME, GROUPS_FILENAME}:
                changedItems.reloadPattern["kerning"] = None

            if fileSuffix == ".fea":
                changedItems.reloadPattern["features"] = None
                self.resetGlyphDirections()
                self.updateIncludedFeaturePaths()

        if changedItems.rebuildGlyphSetContents:
            #
            # In some cases we're responding to a changed glyph while the
            # contents.plist hasn't finished writing yet. Let's pause a little
            # bit and hope for the best.
            #
            # This is obviously not a solid solution, and I'm not sure there is
            # one, given we don't know whether new .glif files written before or
            # after the corresponding contents.plist file. And even if we do know,
            # the amount of time between the two events can be arbitrarily long,
            # at least in theory, when many new glyphs are written at once.
            #
            # TODO: come up with a better solution.
            #
            await asyncio.sleep(0.15)
            for glyphSet in self.ufoLayers.iterAttrs("glyphSetReader"):
                glyphSet.rebuildContents()

        return changedItems

    def _analyzeExternalGlyphChanges(self, change, path, changedItems):
        fileName = os.path.basename(path)
        glyphName = self.glifFileNames.get(fileName)
        glyphWasDeleted = False
        glyphIsNew = False
        rebuildGlyphSetContents = False

        if change == Change.deleted:
            # Deleted glyph
            rebuildGlyphSetContents = True
            if path.startswith(os.path.join(self.dsDoc.default.path, "glyphs/")):
                # The glyph was deleted from the default source,
                # do a full delete
                glyphWasDeleted = True
            # else:
            # The glyph was deleted from a non-default source,
            # just reload.
        elif change == Change.added:
            # New glyph
            rebuildGlyphSetContents = True
            if glyphName is None:
                with open(path, "rb") as f:
                    glyphName, _ = extractGlyphNameAndCodePoints(f.read())

                glyphIsNew = True
        else:
            # Changed glyph
            assert change == Change.modified

        if glyphName is None:
            return

        if os.path.exists(path):
            mtime = os.stat(path).st_mtime
            # Round-trip through datetime, as that's effectively what is happening
            # in getGLIFModificationTime, deep down in the fs package. It makes sure
            # we're comparing timestamps that are actually comparable, as they're
            # rounded somewhat, compared to the raw st_mtime timestamp.
            mtime = datetime.fromtimestamp(mtime).timestamp()
        else:
            mtime = None

        savedMTimes = self.savedGlyphModificationTimes.get(glyphName, ())
        if savedMTimes is None or mtime not in savedMTimes:
            logger.info(f"external change '{glyphName}'")
            if glyphWasDeleted:
                del self.glifFileNames[fileName]
                changedItems.deletedGlyphs.add(glyphName)
            elif glyphIsNew:
                self.glifFileNames[fileName] = glyphName
                changedItems.newGlyphs.add(glyphName)
            if rebuildGlyphSetContents:
                changedItems.rebuildGlyphSetContents = True
            changedItems.changedGlyphs.add(glyphName)


@singledispatch
def unpackDSAxis(dsAxis: AxisDescriptor):
    axis = FontAxis(
        minValue=dsAxis.minimum,
        defaultValue=dsAxis.default,
        maxValue=dsAxis.maximum,
        label=dsAxis.labelNames.get("en", dsAxis.name),
        name=dsAxis.name,
        tag=dsAxis.tag,
        hidden=dsAxis.hidden,
        valueLabels=unpackAxisLabels(dsAxis.axisLabels),
    )
    if dsAxis.map:
        axis.mapping = [[a, b] for a, b in dsAxis.map]
    poles = (dsAxis.minimum, dsAxis.default, dsAxis.maximum)
    return axis, poles


@unpackDSAxis.register
def _(dsAxis: DiscreteAxisDescriptor):
    axis = DiscreteFontAxis(
        values=dsAxis.values,
        defaultValue=dsAxis.default,
        label=dsAxis.labelNames.get("en", dsAxis.name),
        name=dsAxis.name,
        tag=dsAxis.tag,
        hidden=dsAxis.hidden,
        valueLabels=unpackAxisLabels(dsAxis.axisLabels),
    )
    if dsAxis.map:
        axis.mapping = [[a, b] for a, b in dsAxis.map]
    return axis, dsAxis.values


_fontraToDSAxisLabelFields = {
    "name": "name",
    "value": "userValue",
    "minValue": "userMinimum",
    "maxValue": "userMaximum",
    "linkedValue": "linkedUserValue",
    "elidable": "elidable",
    "olderSibling": "olderSibling",
}

_dsToFontraAxisLabelFields = {v: k for k, v in _fontraToDSAxisLabelFields.items()}


def unpackAxisLabels(dsLabels):
    # designspace -> fontra
    return [
        AxisValueLabel(
            **{
                fName: getattr(dsAxisLabel, dsName)
                for fName, dsName in _fontraToDSAxisLabelFields.items()
            }
        )
        for dsAxisLabel in dsLabels
    ]


def packAxisLabels(valueLabels):
    # fontra -> designspace
    return [
        AxisLabelDescriptor(
            **{
                dsName: getattr(label, fName)
                for dsName, fName in _dsToFontraAxisLabelFields.items()
            }
        )
        for label in valueLabels
    ]


def unpackRules(dsRules: list[RuleDescriptor]) -> list[SubstitutionRule]:
    return [unpackRule(dsRule) for dsRule in dsRules]


def unpackRule(dsRule: RuleDescriptor) -> SubstitutionRule:
    return SubstitutionRule(
        name=dsRule.name,
        conditionSets=[
            SubstitutionConditionSet(
                conditions=[
                    unpackCondition(dsCondition) for dsCondition in dsConditionSet
                ]
            )
            for dsConditionSet in dsRule.conditionSets
        ],
        substitutions=dict(dsRule.subs),
    )


def unpackCondition(dsCondition: dict) -> SubstitutionCondition:
    return SubstitutionCondition(
        name=dsCondition["name"],
        minValue=dsCondition["minimum"],
        maxValue=dsCondition["maximum"],
    )


def packRules(rules: list[SubstitutionRule]) -> list[RuleDescriptor]:
    return [packRule(rule) for rule in rules]


def packRule(rule: SubstitutionRule) -> RuleDescriptor:
    return RuleDescriptor(
        name=rule.name,
        conditionSets=[
            [packCondition(condition) for condition in conditionSet.conditions]
            for conditionSet in rule.conditionSets
        ],
        subs=rule.substitutions.items(),
    )


def packCondition(condition: SubstitutionCondition) -> dict:
    return dict(
        name=condition.name, minimum=condition.minValue, maximum=condition.maxValue
    )


# def getPostscriptBlueValues(fontInfo):
#     blueValues = getattr(fontInfo, "postscriptBlueValues", [])
#     otherBluesValue = getattr(fontInfo, "postscriptOtherBlues", [])
#     values = blueValues + otherBluesValue
#     return sorted(values)


# def getZone(value, blueValues):
#     if len(blueValues) % 2:
#         # ensure the list has an even number of items
#         blueValues = blueValues[:-1]

#     for i in range(0, len(blueValues), 2):
#         blueValue = blueValues[i]
#         nextBlueValue = blueValues[i + 1]
#         if value == blueValue:
#             return nextBlueValue - blueValue
#         elif value == nextBlueValue:
#             return blueValue - nextBlueValue
#     return 0


class UFOBackend(DesignspaceBackend):
    @classmethod
    def fromPath(cls, path):
        reader = UFOReader(path)
        info = UFOFontInfo()
        reader.readInfo(info)
        styleName = getattr(info, "styleName", "Regular")

        dsDoc = DesignSpaceDocument()
        dsDoc.addSourceDescriptor(
            name=reader.readLib().get(
                SOURCE_IDENTIFIER_LIB_KEY, DEFAULT_SOURCE_IDENTIFIER
            ),
            path=os.fspath(path),
            styleName=styleName,
        )
        return cls(dsDoc)

    @classmethod
    def createFromPath(cls, path):
        path = pathlib.Path(path).resolve()
        if path.is_dir():
            shutil.rmtree(path)
        elif path.exists():
            path.unlink()
        dsDoc = createDSDocFromUFOPath(path, "Regular")
        return cls(dsDoc)

    @property
    def path(self) -> str:
        assert len(self.dsDoc.sources) == 1
        return self.dsDoc.sources[0].path

    def _reloadEverything(self) -> None:
        self._initialize(self.dsDoc)

    def _getFontExtras(self) -> dict[str, Any]:
        return unpackExtras(self.defaultReader.readLib().get(EXTRAS_LIB_KEY))

    def _putFontExtras(self, extras: dict[str, Any]) -> None:
        self._putLibItem(EXTRAS_LIB_KEY, packExtras(extras))

    def _putLibItem(self, key: str, value: Any) -> None:
        lib = self.defaultReader.readLib()
        if lib.get(key) != (value or None):
            storeInDict(lib, key, value)
            self._writeLib(lib)

    def _writeLib(self, lib: dict[str, Any]) -> None:
        self.defaultWriter.writeLib(lib)
        self.fileWatcherIgnoreNextChange(
            os.path.join(self.defaultUFOLayer.path, LIB_FILENAME)
        )

    managedLibKeys = {
        EXTRAS_LIB_KEY,
        GLYPH_INFOS_LIB_KEY,
        LINE_METRICS_HOR_ZONES_KEY,
        SOURCE_IDENTIFIER_LIB_KEY,
    }

    def _isManagedLibKey(self, key: str) -> bool:
        return super()._isManagedLibKey(key) or key.startswith(
            RF_GUIDELINE_LOCK_LIB_PREFIX
        )

    async def getCustomData(self) -> dict[str, Any]:
        return self._unpackCustomData(self.defaultReader.readLib())

    async def putCustomData(self, lib) -> None:
        self._writeLib(self._packCustomData(lib, self.defaultReader.readLib()))

    async def putAxes(self, axes):
        if axes.axes or axes.mappings:
            raise ValueError("The single-UFO backend does not support variation axes")
        self._putAxesExtras(axes, {"elidedFallBackname": axes.elidedFallBackname})

    async def getConditionalSubstitutions(self) -> ConditionalSubstitutions:
        extras = self._getFontExtras().get("conditionalSubstitutions")
        if extras:
            return structure(extras, ConditionalSubstitutions)
        return await super().getConditionalSubstitutions()

    async def putConditionalSubstitutions(
        self, substitutions: ConditionalSubstitutions
    ) -> None:
        # These are part of a .designspace file
        await super().putConditionalSubstitutions(substitutions)
        self._updateFontExtras(
            "conditionalSubstitutions",
            (
                unstructure(substitutions)
                if substitutions.rules
                or substitutions.featureTags not in (["rvrn"], ["rclt"])
                else {}
            ),
        )

    async def putSources(self, sources: dict[str, FontSource]) -> None:
        if len(sources) > 1:
            logger.warning("The single-UFO backend does not support multiple sources")
        else:
            await super().putSources(sources)
            for identifier in sources:
                self._putLibItem(
                    SOURCE_IDENTIFIER_LIB_KEY,
                    identifier if identifier != DEFAULT_SOURCE_IDENTIFIER else None,
                )

    def _writeDesignSpaceDocument(self):
        pass


def createDSDocFromUFOPath(ufoPath, styleName):
    ufoPath = os.fspath(ufoPath)
    assert not os.path.exists(ufoPath)
    writer = UFOWriter(ufoPath)  # this creates the UFO
    info = UFOFontInfo()
    _updateFontInfoFromDict(info, defaultUFOInfoAttrs)
    writer.writeInfo(info)
    glyphSet = writer.getGlyphSet()  # this creates the default layer
    glyphSet.writeContents()
    writer.writeLayerContents()
    assert os.path.isdir(ufoPath)

    dsDoc = DesignSpaceDocument()
    dsDoc.addSourceDescriptor(
        name=DEFAULT_SOURCE_IDENTIFIER, styleName=styleName, path=ufoPath, location={}
    )
    return dsDoc


def _updateFontInfoFromDict(fontInfo: UFOFontInfo, infoDict: dict):
    # set attribute
    for infoAttr, value in infoDict.items():
        if value is None or value == "":
            if hasattr(fontInfo, infoAttr):
                delattr(fontInfo, infoAttr)
        else:
            setattr(fontInfo, infoAttr, value)


@dataclass(kw_only=True)
class UFOGlyph:
    unicodes: list = field(default_factory=list)
    width: float | None = 0
    height: float | None = None
    anchors: list = field(default_factory=list)
    guidelines: list = field(default_factory=list)
    image: dict | None = None
    note: str | None = None
    lib: dict = field(default_factory=dict)


class UFOFontInfo:
    unitsPerEm = 1000
    guidelines: list = []
    styleName: str
    italicAngle: float


class UFOManager:
    def __init__(self) -> None:
        self._readerWriters: dict[str, UFOReader | UFOWriter] = {}
        self._glyphSetReaders: dict[str, dict[str, UFOGlyphSetReader]] = defaultdict(
            dict
        )
        self._glyphSetWriters: dict[str, dict[str, UFOGlyphSetWriter]] = defaultdict(
            dict
        )

    def getReader(self, path: str) -> UFOReader:
        reader = self._readerWriters.get(path)
        if reader is None:
            if not os.path.exists(path):
                raise FileNotFoundError(path)
            reader = UFOReader(path)
            self._readerWriters[path] = reader
        return reader

    def getWriter(self, path: str) -> UFOWriter:
        writer = self._readerWriters.get(path)
        if writer is None or not isinstance(writer, UFOWriter):
            writer = UFOWriter(path)
            self._readerWriters[path] = writer
        return writer

    def getGlyphSetReader(self, path: str, layerName: str) -> UFOGlyphSetReader:
        glyphSet: UFOGlyphSetReader | None = self._glyphSetReaders[path].get(layerName)

        if glyphSet is None:
            reader = self.getReader(path)
            if isinstance(reader, UFOWriter):
                glyphSet = reader.getGlyphSet(layerName, defaultLayer=False)
            else:
                try:
                    glyphSet = reader.getGlyphSet(layerName)
                except UFOLibError:
                    # The layer doesn't exist, return an empty dummy glyph set
                    glyphSet = DummyUFOGlyphSetReader()
            self._glyphSetReaders[path][layerName] = glyphSet

        return glyphSet

    def getGlyphSetWriter(self, path: str, layerName: str) -> UFOGlyphSetWriter:
        glyphSet = self._glyphSetWriters[path].get(layerName)

        if glyphSet is None:
            glyphSet = self.getWriter(path).getGlyphSet(layerName, defaultLayer=False)
            self._glyphSetWriters[path][layerName] = glyphSet
            # Also set the glyph set reader, the actual glyph set can both read
            # and write, and we must have exactly one for this path/layerName
            self._glyphSetReaders[path][layerName] = glyphSet

        return glyphSet


@dataclass(kw_only=True, frozen=True)
class DSSource:
    identifier: str
    name: str
    layer: UFOLayer
    location: dict[str, float]
    isDefault: bool = False
    isSparse: bool = False

    @cached_property
    def locationTuple(self):
        return locationToTuple(self.location)

    def asFontraFontSource(self, unitsPerEm: int) -> FontSource:
        customData = {}
        if self.isSparse:
            lineMetricsHorizontalLayout: dict[str, LineMetric] = {}
            lineMetricsVerticalLayout: dict[str, LineMetric] = {}
            guidelines = []
            italicAngle = 0
        else:
            fontInfo = UFOFontInfo()
            self.layer.reader.readInfo(fontInfo)
            lib = self.layer.reader.readLib()
            zones = lib.get(LINE_METRICS_HOR_ZONES_KEY, {})

            lineMetricsHorizontalLayout = {}
            for name, defaultFactor in lineMetricsHorDefaults.items():
                value = 0 if name == "baseline" else getattr(fontInfo, name, None)
                if value is None:
                    value = round(defaultFactor["value"] * unitsPerEm)
                zone = zones.get(name)
                if zone is None:
                    zone = round(defaultFactor["zone"] * unitsPerEm)
                lineMetricsHorizontalLayout[name] = LineMetric(value=value, zone=zone)

            lineMetricsVerticalLayout = {}
            for fontraName, ufoName in lineMetricsVerMapping.items():
                value = getattr(fontInfo, ufoName, None)
                if value is not None:
                    lineMetricsVerticalLayout[fontraName] = LineMetric(value=value)

            guidelines = unpackGuidelines(fontInfo.guidelines, lib)
            italicAngle = getattr(fontInfo, "italicAngle", 0)

            for infoAttr in ufoInfoAttributesToRoundTrip:
                value = getattr(fontInfo, infoAttr, None)
                if value is not None:
                    customData[infoAttr] = value

        return FontSource(
            name=self.name,
            location=self.location,
            italicAngle=italicAngle,
            lineMetricsHorizontalLayout=lineMetricsHorizontalLayout,
            lineMetricsVerticalLayout=lineMetricsVerticalLayout,
            guidelines=guidelines,
            isSparse=self.isSparse,
            customData=customData,
        )

    def asFontraGlyphSource(self, localDefaultOverride=None):
        if localDefaultOverride is None:
            localDefaultOverride = {}
        return GlyphSource(
            name=self.name if localDefaultOverride else "",
            locationBase=self.identifier,
            location={**localDefaultOverride},
            layerName=self.layer.fontraLayerName,
        )

    def asDSSourceDescriptor(self, familyName) -> SourceDescriptor:
        defaultLayerName = self.layer.reader.getDefaultLayerName()
        ufoLayerName = (
            self.layer.name
            if (
                self.layer.name != defaultLayerName
                or (self.isSparse and not self.isDefault)
            )
            else None
        )
        return SourceDescriptor(
            name=self.identifier,
            styleName=self.name,
            familyName=familyName,
            location=self.location,
            path=self.layer.path,
            layerName=ufoLayerName,
        )

    @property
    def mustBeSparse(self):
        return not self.layer.isDefaultLayer


@dataclass(kw_only=True, frozen=True)
class UFOLayer:
    manager: UFOManager
    path: str
    name: str
    fontraLayerName: str
    originalGlyphOrderMapping: dict[str, int] = field(default_factory=dict)

    def __post_init__(self):
        assert self.name, repr(self.name)

    @cached_property
    def fileName(self) -> str:
        return os.path.splitext(os.path.basename(self.path))[0]

    @property
    def reader(self) -> UFOReader:
        return self.manager.getReader(self.path)

    @property
    def writer(self) -> UFOWriter:
        return self.manager.getWriter(self.path)

    @property
    def glyphSetReader(self) -> UFOGlyphSetReader:
        return self.manager.getGlyphSetReader(self.path, self.name)

    @property
    def glyphSetWriter(self) -> UFOGlyphSetWriter:
        return self.manager.getGlyphSetWriter(self.path, self.name)

    @cached_property
    def isDefaultLayer(self) -> bool:
        return self.name == self.reader.getDefaultLayerName()


T = TypeVar("T")


class ItemList(Iterable[T]):
    def __init__(self):
        self.items = []
        self.invalidateCache()

    def __iter__(self) -> Iterator[T]:
        return iter(self.items)

    def __len__(self):
        return len(self.items)

    def append(self, item):
        self.items.append(item)
        self.invalidateCache()

    def invalidateCache(self):
        self._mappings = {}

    def findItem(self, **kwargs) -> T | None:
        items = self.findItems(**kwargs)
        return items[0] if items else None

    def findRequiredItem(self, **kwargs) -> T:
        items = self.findItems(**kwargs)
        if not items:
            raise KeyError(kwargs)
        return items[0]

    def findItems(self, **kwargs) -> list[T]:
        attrTuple = tuple(kwargs.keys())
        valueTuple = tuple(kwargs.values())
        keyMapping = self._mappings.get(attrTuple)
        if keyMapping is None:
            keyMapping = defaultdict(list)
            for item in self.items:
                itemValueTuple = tuple(
                    getattr(item, attrName) for attrName in attrTuple
                )
                keyMapping[itemValueTuple].append(item)
            self._mappings[attrTuple] = dict(keyMapping)
        return keyMapping.get(valueTuple)

    def iterAttrs(self, attrName):
        for item in self:
            yield getattr(item, attrName)


class DoubleDict(dict):
    def __init__(self):
        self.reverse = {}

    def __setitem__(self, key, value):
        super().__setitem__(key, value)
        self.reverse[value] = key

    def __delitem__(self, key):
        raise NotImplementedError()

    def pop(self, *args, **kwargs):
        raise NotImplementedError()

    def setdefault(self, *args, **kwargs):
        raise NotImplementedError()


def ufoLayerToStaticGlyph(glyphSet, glyphName, penClass=PackedPathPointPen):
    glyph = UFOGlyph()
    pen = penClass()
    glyphSet.readGlyph(glyphName, glyph, pen, validate=False)
    components = [*pen.components] + unpackVariableComponents(glyph.lib)
    verticalOrigin = glyph.lib.get("public.verticalOrigin")
    path = pen.getPath()
    unpackContourStrokes(path, glyph.lib.get(CONTOUR_STROKES_LIB_KEY))
    unpackContourShapes(path, glyph.lib.get(CONTOUR_SHAPES_LIB_KEY))
    staticGlyph = StaticGlyph(
        path=path,
        components=components,
        xAdvance=glyph.width,
        yAdvance=(
            glyph.height if glyph.height else None
        ),  # Default height in UFO is 0 :-(
        verticalOrigin=verticalOrigin,
        anchors=unpackAnchors(glyph.anchors),
        guidelines=unpackGuidelines(glyph.guidelines, glyph.lib),
        backgroundImage=unpackBackgroundImage(glyph.image),
    )
    applyStaticGlyphExtras(staticGlyph, getUFOGlyphExtras(glyph))

    return staticGlyph, glyph


def getUFOGlyphExtras(ufoGlyph: UFOGlyph) -> dict[str, Any]:
    return unpackExtras(ufoGlyph.lib.get(EXTRAS_LIB_KEY))


def collectStaticGlyphExtras(
    glyph: StaticGlyph, hasVariableComponents: bool
) -> dict[str, Any]:
    return {
        # UFO can't tell the difference between "zero" and "not set"
        "yAdvance": 0 if glyph.yAdvance == 0 else None,
        "anchors": collectCustomDataByIndex(glyph.anchors),
        "guidelines": collectCustomDataByIndex(glyph.guidelines),
        "components": (
            collectCustomDataByIndex(glyph.components)
            if hasVariableComponents
            else collectComponentExtras(glyph.components)
        ),
        "backgroundImage": (
            glyph.backgroundImage.customData if glyph.backgroundImage else None
        ),
    }


def applyStaticGlyphExtras(glyph: StaticGlyph, extras: dict[str, Any]) -> None:
    if not extras:
        return
    if glyph.yAdvance is None:
        glyph.yAdvance = extras.get("yAdvance")
    applyCustomDataByIndex(glyph.anchors, extras.get("anchors", {}))
    applyCustomDataByIndex(glyph.guidelines, extras.get("guidelines", {}))
    applyComponentExtras(glyph.components, extras.get("components", {}))
    if glyph.backgroundImage is not None:
        glyph.backgroundImage.customData = extras.get("backgroundImage", {})


def collectFontSourceExtras(source: FontSource) -> dict[str, Any]:
    if source.isSparse:
        # A sparse source is a layer, and only whole UFOs have font info
        sourceDict = unstructure(source)
        return {
            k: v
            for k, v in sourceDict.items()
            if k not in {"name", "location", "isSparse"}
        }

    return withoutEmpty(
        {
            "lineMetricsHorizontalLayout": {
                name: unstructure(metric)
                for name, metric in source.lineMetricsHorizontalLayout.items()
                if name not in lineMetricsHorDefaults
                or metric.customData
                or (name == "baseline" and metric.value)
            },
            "lineMetricsVerticalLayout": {
                name: unstructure(metric)
                for name, metric in source.lineMetricsVerticalLayout.items()
                if name not in lineMetricsVerMapping
                or metric.customData
                or metric.zone
                or metric.value != round(metric.value)
            },
            "guidelines": collectCustomDataByIndex(source.guidelines),
            "customData": {
                k: v
                for k, v in source.customData.items()
                if k not in ufoInfoAttributesToRoundTrip
            },
        }
    )


def applyFontSourceExtras(source: FontSource, extras: dict[str, Any]) -> FontSource:
    if not extras:
        return source

    if source.isSparse:
        return structure(extras | unstructure(source), FontSource)

    horMetrics = dict(source.lineMetricsHorizontalLayout)
    for name, metricDict in extras.get("lineMetricsHorizontalLayout", {}).items():
        metric = structure(metricDict, LineMetric)
        if name in horMetrics and name != "baseline":
            metric = replace(horMetrics[name], customData=metric.customData)
        horMetrics[name] = metric

    verMetrics = dict(source.lineMetricsVerticalLayout)
    for name, metricDict in extras.get("lineMetricsVerticalLayout", {}).items():
        metric = structure(metricDict, LineMetric)
        current = verMetrics.get(name)
        if name in lineMetricsVerMapping and (
            current is None or current.value != round(metric.value)
        ):
            continue  # This was changed by other software
        verMetrics[name] = metric

    applyCustomDataByIndex(source.guidelines, extras.get("guidelines", {}))
    return replace(
        source,
        lineMetricsHorizontalLayout=horMetrics,
        lineMetricsVerticalLayout=verMetrics,
        customData=source.customData | extras.get("customData", {}),
    )


def splitSparseKerning(
    kerning: Kerning, sparseIdentifiers: set[str]
) -> tuple[Kerning, Kerning]:
    """Return the kerning without the sparse sources, and that of the sparse sources"""
    tables = []
    for isSparse in [False, True]:
        indices = [
            index
            for index, identifier in enumerate(kerning.sourceIdentifiers)
            if (identifier in sparseIdentifiers) == isSparse
        ]
        values: dict[str, dict[str, list[float | None]]] = {}
        for left, rightDict in kerning.values.items():
            for right, pairValues in rightDict.items():
                newValues = [pairValues[index] for index in indices]
                if any(value is not None for value in newValues):
                    values.setdefault(left, {})[right] = newValues
        tables.append(
            Kerning(
                groupsSide1={} if isSparse else kerning.groupsSide1,
                groupsSide2={} if isSparse else kerning.groupsSide2,
                sourceIdentifiers=[
                    kerning.sourceIdentifiers[index] for index in indices
                ],
                values=values,
            )
        )
    return tables[0], tables[1]


def mergeSparseKerning(
    kerning: Kerning, sparseKerning: Kerning, sourceIdentifiers: set[str]
) -> Kerning:
    indices = [
        index
        for index, identifier in enumerate(sparseKerning.sourceIdentifiers)
        if identifier in sourceIdentifiers
        and identifier not in kerning.sourceIdentifiers
    ]
    noValues: list[float | None] = [None] * len(indices)
    values = {
        left: {right: pairValues + noValues for right, pairValues in rightDict.items()}
        for left, rightDict in kerning.values.items()
    }
    numSources = len(kerning.sourceIdentifiers)
    for left, rightDict in sparseKerning.values.items():
        for right, pairValues in rightDict.items():
            current = values.setdefault(left, {}).get(right, [None] * numSources)
            values[left][right] = current[:numSources] + [
                pairValues[index] for index in indices
            ]
    return replace(
        kerning,
        sourceIdentifiers=kerning.sourceIdentifiers
        + [sparseKerning.sourceIdentifiers[index] for index in indices],
        values=values,
    )


def packContourStrokes(path):
    # All points of a contour have the same stroke weight
    return packContourAttribute(path, STROKE_POINT_ATTR)


def packContourShapes(path):
    # Only the first point of a smart shape has its settings
    return packContourAttribute(path, SHAPE_POINT_ATTR)


def packContourAttribute(path, attributeName):
    # .glif has no place for point attributes, so store them once per contour
    if not isinstance(path, PackedPath) or not path.pointAttributes:
        return {}
    values = {}
    contourIndex = 0
    startPoint = 0
    for contourInfo in path.contourInfo:
        endPoint = contourInfo.endPoint + 1
        points = range(startPoint, endPoint)
        startPoint = endPoint
        if not any(
            contourInfo.isClosed
            or path.pointTypes[i] in (PointType.ON_CURVE, PointType.ON_CURVE_SMOOTH)
            for i in points
        ):
            continue  # PackedPath.drawPoints() doesn't write this one
        for i in points:
            value = (path.pointAttributes[i] or {}).get(attributeName)
            if value:
                values[str(contourIndex)] = dict(value)
                break
        contourIndex += 1
    return values


def unpackContourStrokes(path, strokes):
    unpackContourAttribute(path, strokes, STROKE_POINT_ATTR, allPoints=True)


def unpackContourShapes(path, shapes):
    unpackContourAttribute(path, shapes, SHAPE_POINT_ATTR, allPoints=False)


def unpackContourAttribute(path, values, attributeName, allPoints):
    if not isinstance(values, dict) or not isinstance(path, PackedPath):
        return
    attributes = path.pointAttributes or [None] * len(path.pointTypes)
    startPoint = 0
    for contourIndex, contourInfo in enumerate(path.contourInfo):
        endPoint = contourInfo.endPoint + 1
        value = values.get(str(contourIndex))
        if value and isinstance(value, dict):
            for i in range(startPoint, endPoint if allPoints else startPoint + 1):
                attributes[i] = (attributes[i] or {}) | {attributeName: dict(value)}
        startPoint = endPoint
    path.pointAttributes = attributes if any(attributes) else None


def unpackVariableComponents(lib):
    components = []
    for componentDict in lib.get(VARIABLE_COMPONENTS_LIB_KEY, ()):
        glyphName = componentDict["base"]
        transformationDict = componentDict.get("transformation", {})
        transformation = DecomposedTransform(**transformationDict)
        location = componentDict.get("location", {})
        components.append(
            Component(name=glyphName, transformation=transformation, location=location)
        )
    return components


def unpackAnchors(anchors):
    return [Anchor(name=a.get("name"), x=a["x"], y=a["y"]) for a in anchors]


def unpackGuidelines(guidelines, lib):
    return [
        Guideline(
            name=g.get("name"),
            x=g.get("x", 0),
            y=g.get("y", 0),
            angle=g.get("angle", 0),
            locked=(
                lib.get(RF_GUIDELINE_LOCK_LIB_PREFIX + g["identifier"], False)
                if "identifier" in g
                else False
            ),
            # TODO: Guidelines, how do we handle customData like:
            # color=g.get("color"),
            # identifier=g.get("identifier"),
        )
        for g in guidelines
    ]


imageTransformFields = [
    ("xScale", 1),
    ("xyScale", 0),
    ("yxScale", 0),
    ("yScale", 1),
    ("xOffset", 0),
    ("yOffset", 0),
]


def unpackBackgroundImage(imageDict: dict | None) -> BackgroundImage | None:
    if imageDict is None:
        return None

    t = Transform(*(imageDict.get(k, dv) for k, dv in imageTransformFields))
    colorChannels = (
        [float(ch.strip()) for ch in imageDict["color"].split(",")]
        if "color" in imageDict
        else None
    )

    opacity = 1.0

    if colorChannels:
        if len(colorChannels) == 4:
            opacity = colorChannels[3]
            if colorChannels[:3] != [0, 0, 0]:
                colorChannels[3] = 1.0
            else:
                colorChannels = None
        else:
            colorChannels = None

    return BackgroundImage(
        identifier=imageDict["fileName"],
        transformation=DecomposedTransform.fromTransform(t),
        opacity=opacity,
        color=RGBAColor(*colorChannels) if colorChannels else None,
    )


def packBackgroundImage(backgroundImage, imageFileName) -> dict:
    imageDict = {"fileName": imageFileName}

    t = backgroundImage.transformation.toTransform()
    for (fieldName, default), value in zip(imageTransformFields, t):
        if value != default:
            imageDict[fieldName] = value

    if backgroundImage.color is not None:
        c = backgroundImage.color
        imageDict["color"] = ",".join(
            _formatChannelValue(ch)
            for ch in [c.red, c.green, c.blue, backgroundImage.opacity]
        )
    elif backgroundImage.opacity != 1.0:
        imageDict["color"] = f"0,0,0,{_formatChannelValue(backgroundImage.opacity)}"

    return imageDict


def _formatChannelValue(ch):
    s = f"{ch:0.5f}"
    s = s.rstrip("0")
    s = s.rstrip(".")
    return s


def packGuidelines(guidelines, lib):
    for key in list(lib):
        if key.startswith(RF_GUIDELINE_LOCK_LIB_PREFIX):
            del lib[key]
    packedGuidelines = []
    for index, g in enumerate(guidelines):
        identifier = f"fontra-guideline-{index}"
        pg = {}
        if g.name is not None:
            pg["name"] = g.name
        pg["x"] = g.x
        pg["y"] = g.y
        pg["angle"] = g.angle % 360
        if g.locked:
            lib[RF_GUIDELINE_LOCK_LIB_PREFIX + identifier] = True
            pg["identifier"] = identifier
        packedGuidelines.append(pg)
    return packedGuidelines


def readGlyphOrCreate(
    glyphSet: UFOGlyphSetReader | None,
    glyphName: str,
    codePoints: list[int],
) -> UFOGlyph:
    layerGlyph = UFOGlyph()
    if glyphSet is not None and glyphName in glyphSet:
        # We read the existing glyph so we don't lose any data that
        # Fontra doesn't understand
        glyphSet.readGlyph(glyphName, layerGlyph, validate=False)
    layerGlyph.unicodes = codePoints
    return layerGlyph


def populateUFOLayerGlyph(
    layerGlyph: UFOGlyph,
    staticGlyph: StaticGlyph,
    forceVariableComponents: bool = False,
    imageFileName: str | None = None,
) -> Callable[[AbstractPointPen], None]:
    pen = RecordingPointPen()

    layerGlyph.width = staticGlyph.xAdvance
    if staticGlyph.yAdvance is not None or layerGlyph.height:
        layerGlyph.height = staticGlyph.yAdvance
    if staticGlyph.verticalOrigin is not None:
        layerGlyph.lib["public.verticalOrigin"] = staticGlyph.verticalOrigin
    else:
        layerGlyph.lib.pop("public.verticalOrigin", None)

    staticGlyph.path.drawPoints(pen)
    variableComponents = []
    layerGlyph.anchors = [
        {"name": a.name, "x": a.x, "y": a.y} for a in staticGlyph.anchors
    ]
    layerGlyph.guidelines = packGuidelines(staticGlyph.guidelines, layerGlyph.lib)

    if staticGlyph.backgroundImage is not None and imageFileName is not None:
        layerGlyph.image = packBackgroundImage(
            staticGlyph.backgroundImage, imageFileName
        )
    else:
        layerGlyph.image = None

    for component in staticGlyph.components:
        if component.location or forceVariableComponents:
            # Store as a variable component
            varCoDict = {"base": component.name, "location": component.location}
            if component.transformation != DecomposedTransform():
                varCoDict["transformation"] = asdict(component.transformation)
            variableComponents.append(varCoDict)
        else:
            # Store as a regular component
            pen.addComponent(
                component.name,
                cleanupTransform(component.transformation.toTransform()),
            )

    storeInLib(layerGlyph, VARIABLE_COMPONENTS_LIB_KEY, variableComponents)
    storeInLib(
        layerGlyph, CONTOUR_STROKES_LIB_KEY, packContourStrokes(staticGlyph.path)
    )
    storeInLib(layerGlyph, CONTOUR_SHAPES_LIB_KEY, packContourShapes(staticGlyph.path))

    return pen.replay


def getGlyphMapFromGlyphSet(glyphSet):
    glyphMap = {}
    for glyphName in glyphSet.keys():
        glifData = glyphSet.getGLIF(glyphName)
        gn, codePoints = extractGlyphNameAndCodePoints(glifData)
        glyphMap[glyphName] = codePoints
    return glyphMap


def uniqueNameMaker(existingNames=(), joiner="#"):
    usedNames = set(existingNames)

    def makeUniqueName(name):
        count = 0
        uniqueName = name
        while uniqueName in usedNames:
            count += 1
            uniqueName = f"{name}{joiner}{count}"
        usedNames.add(uniqueName)
        return uniqueName

    return makeUniqueName


def makeUniqueUFOPath(ufoDir, suggestedUFOFileName):
    # Most file systems of Windows and macOS don't see the case of file names
    usedFileNames = {p.stem.casefold() for p in ufoDir.glob("*.ufo")}
    ufoFileName = suggestedUFOFileName
    count = 0
    while ufoFileName.casefold() in usedFileNames:
        count += 1
        ufoFileName = f"{suggestedUFOFileName}#{count}"
    ufoPath = ufoDir / f"{ufoFileName}.ufo"
    assert not ufoPath.exists()
    return ufoPath


def cleanupTransform(t):
    """Convert any integer float values into ints. This is to prevent glifLib
    from writing float values that can be integers."""
    return tuple(int(v) if int(v) == v else v for v in t)


def splitLocationByPolePosition(location, poles):
    atPole = {}
    notAtPole = {}
    for name, value in location.items():
        if value in poles.get(name, ()):
            atPole[name] = value
        else:
            notAtPole[name] = value
    return atPole, notAtPole


def packLocalAxes(axes):
    return [
        dict(
            name=axis.name,
            minimum=axis.minValue,
            default=axis.defaultValue,
            maximum=axis.maxValue,
        )
        for axis in axes
    ]


def reverseSparseDict(d):
    return {v: k for k, v in d.items() if k != v}


def storeInLib(layerGlyph, key, value):
    storeInDict(layerGlyph.lib, key, value)


def storeInDict(dictionary, key, value):
    if value:
        dictionary[key] = value
    else:
        dictionary.pop(key, None)


def glyphHasVariableComponents(glyph):
    return any(
        compo.location or compo.transformation.tCenterX or compo.transformation.tCenterY
        for layer in glyph.layers.values()
        for compo in layer.glyph.components
    )


class ComponentsOnlyPointPen(PackedPathPointPen):
    def beginPath(self, **kwargs) -> None:
        pass

    def addPoint(self, pt, segmentType=None, smooth=False, *args, **kwargs) -> None:
        pass

    def endPath(self) -> None:
        pass


async def extractGlyphDependenciesFromUFO(
    ufoPath: str, layerName: str
) -> GlyphDependencies:
    componentInfo = await runInWorker(_extractComponentInfoFromUFO, ufoPath, layerName)
    dependencies = GlyphDependencies()
    for glyphName, componentNames in componentInfo.items():
        dependencies.update(glyphName, componentNames)
    return dependencies


def _extractComponentInfoFromUFO(ufoPath: str, layerName: str) -> dict[str, set[str]]:
    reader = UFOReader(ufoPath)
    glyphSet = reader.getGlyphSet(layerName=layerName)
    componentInfo = {}
    for glyphName in glyphSet.keys():
        glyph, _ = ufoLayerToStaticGlyph(
            glyphSet, glyphName, penClass=ComponentsOnlyPointPen
        )
        if glyph.components:
            componentInfo[glyphName] = {compo.name for compo in glyph.components}
    return componentInfo


def componentNamesFromGlyph(glyph):
    return {
        compo.name
        for layer in glyph.layers.values()
        for compo in layer.glyph.components
    }


def resolveFeatureIncludes(featureText, includeDir, glyphNames):
    if "include" in featureText:
        from io import StringIO

        from fontTools.feaLib.parser import Parser

        f = StringIO(featureText)
        p = Parser(f, includeDir=includeDir, glyphNames=glyphNames)
        ff = p.parse()
        featureText = ff.asFea()

    return featureText


def ensureDSSourceNamesAreUnique(dsDoc):
    sourceNames = {
        source.name
        for source in dsDoc.sources
        if source.name and not source.name.startswith("temp_master.")
    }

    if len(sourceNames) == len(dsDoc.sources):
        return dsDoc

    dsDoc = deepcopy(dsDoc)

    usedSourceNames = set()
    for i, source in enumerate(dsDoc.sources):
        if source.name and source.name.startswith("temp_master."):
            source.name = None

        source.name = makeDSSourceIdentifier(
            dsDoc,
            i,
            source.name,
            usedSourceNames,
        )
        usedSourceNames.add(source.name)

    return dsDoc


def makeDSSourceIdentifier(
    dsDoc, sourceIndex, originalSourceName, usedSourceNames=None
):
    usedSourceNames = (
        {source.name for source in dsDoc.sources if source.name}
        if usedSourceNames is None
        else usedSourceNames
    )

    if originalSourceName is None:
        originalSourceName = ""

    sourceName = originalSourceName
    counter = 0

    while not sourceName or sourceName in usedSourceNames:
        counterString = f"#{counter}" if counter else ""
        sourceName = originalSourceName + f"::fontra{sourceIndex:03}{counterString}"
        counter += 1

    return sourceName


def getDefaultSourceName(
    glyph: VariableGlyph, defaultLocation: dict[str, float], sourceName: str
) -> str:
    sourceName
    for glyphSource in glyph.sources:
        if (
            not glyphSource.inactive
            and makeDenseLocation(glyphSource.location, defaultLocation)
            == defaultLocation
        ):
            sourceName = glyphSource.name
            break
    return sourceName


def updateFontInfoFromFontSource(writer: UFOWriter, fontSource) -> None:
    fontInfo = UFOFontInfo()
    writer.readInfo(fontInfo)

    fontInfo.styleName = fontSource.name

    zones = {}
    for name, metric in fontSource.lineMetricsHorizontalLayout.items():
        if name in lineMetricsHorDefaults:
            if name != "baseline":
                setattr(fontInfo, name, metric.value)
            # Zero, too, as no zone at all means the default zone
            zones[name] = metric.zone
        else:
            # TODO: store in lib
            pass

    for name, metric in fontSource.lineMetricsVerticalLayout.items():
        ufoName = lineMetricsVerMapping.get(name)
        if ufoName is not None:
            setattr(fontInfo, ufoName, round(metric.value))

    fontInfo.italicAngle = fontSource.italicAngle

    lib = writer.readLib()

    fontInfo.guidelines = packGuidelines(fontSource.guidelines, lib)

    # set custom data
    for infoAttr, value in fontSource.customData.items():
        setattr(fontInfo, infoAttr, value)

    # delete custom data
    for infoAttr in ufoInfoAttributesToRoundTrip:
        if infoAttr not in fontSource.customData.keys():
            if hasattr(fontInfo, infoAttr):
                delattr(fontInfo, infoAttr)

    writer.writeInfo(fontInfo)

    if zones:
        lib[LINE_METRICS_HOR_ZONES_KEY] = zones
    else:
        lib.pop(LINE_METRICS_HOR_ZONES_KEY, None)
    writer.writeLib(lib)


def sortedSourceDescriptors(newSourceDescriptors, oldSourceDescriptors, axisOrder):
    """Sort `newSourceDescriptors` as much as possible like `oldSourceDescriptors`,
    sort non-matching by location.
    """
    newSourceDescriptors = sorted(
        newSourceDescriptors,
        key=lambda source: [source.location[axisName] for axisName in axisOrder],
    )

    sourceOrderBuckets = {None: []}
    sourceOrderBuckets.update(
        {oldSource.name: [] for oldSource in oldSourceDescriptors}
    )

    currentBucket = sourceOrderBuckets[None]
    for source in newSourceDescriptors:
        nextBucket = sourceOrderBuckets.get(source.name)
        if nextBucket is not None:
            currentBucket = nextBucket
        currentBucket.append(source)

    sortedSourceDescriptors = []
    for bucket in sourceOrderBuckets.values():
        sortedSourceDescriptors.extend(bucket)
    assert len(sortedSourceDescriptors) == len(newSourceDescriptors)
    assert {s.name for s in sortedSourceDescriptors} == {
        s.name for s in newSourceDescriptors
    }
    return sortedSourceDescriptors


def mergeKernGroups(
    groupsA: dict[str, list[str]], groupsB: dict[str, list[str]]
) -> dict[str, list[str]]:
    mergedGroups = {}

    for groupName in sorted(set(groupsA) | set(groupsB)):
        gA = groupsA.get(groupName)
        gB = groupsB.get(groupName)
        if gA is None:
            assert gB is not None
            mergedGroups[groupName] = gB
        elif gB is None:
            mergedGroups[groupName] = gA
        else:
            if gA == gB:
                mergedGroups[groupName] = gA
            else:
                gASet = set(gA)
                mergedGroups[groupName] = gA + [n for n in gB if n not in gASet]

    return mergedGroups


def convertImageData(data, type):
    import io

    from PIL import Image

    image = Image.open(io.BytesIO(data.data))
    if image.mode == "RGBA" and type == ImageType.JPEG:
        # from https://stackoverflow.com/questions/9166400/convert-rgba-png-to-rgb-with-pil
        image.load()  # required for image.split()
        imageJPEG = Image.new("RGB", image.size, (255, 255, 255))
        imageJPEG.paste(image, mask=image.split()[3])  # 3 is the alpha channel
        image = imageJPEG

    outFile = io.BytesIO()
    image.save(outFile, type)
    return ImageData(type=type, data=outFile.getvalue())


def adjustGroupPrefix(kernPairName: str) -> str:
    if kernPairName.startswith(("public.kern1.", "public.kern2.")):
        return "@" + kernPairName[13:]
    return kernPairName


def addLeftPrefix(kernPairName: str) -> str:
    return replacePrefix(kernPairName, "@", "public.kern1.")


def addRightPrefix(kernPairName: str) -> str:
    return replacePrefix(kernPairName, "@", "public.kern2.")


def replacePrefix(s: str, oldPrefix: str, newPrefix: str) -> str:
    return newPrefix + s[len(oldPrefix) :] if s.startswith(oldPrefix) else s


def prefixGroups(groups, prefix):
    return {prefix + groupName: glyphNames for groupName, glyphNames in groups.items()}


def splitGroups(
    groups: dict[str, list[str]],
) -> tuple[dict[str, list[str]], dict[str, list[str]]]:
    groupsSide1 = {}
    groupsSide2 = {}

    for groupName, glyphNames in groups.items():
        if groupName.startswith("public.kern1."):
            groupsSide1[groupName[13:]] = glyphNames
        elif groupName.startswith("public.kern2."):
            groupsSide2[groupName[13:]] = glyphNames
        else:
            # not a kerning group -- drop
            pass

    return groupsSide1, groupsSide2
