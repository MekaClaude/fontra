"""VARC (Variable Composites / Components) encoding and decoding.

The VARC table is the modern OpenType way to keep composite glyphs as
*components* instead of flattening them: each component can carry its own
designspace location, an arbitrary transform, and variations of both.
It is part of ISO Open Font Format 5 and documented in the harfbuzz
"boring expansion" specification (``VARC.md``).

This module provides two self-contained pieces:

* :func:`convertCompositesToVARC` -- rewrites the composite glyphs of a
  ``TTFont`` as VARC records, moving each component's translation deltas
  from ``gvar`` into the VARC ``MultiItemVariationStore`` and emptying the
  glyph's ``glyf`` entry. Rotation/scale variations are not converted
  (they are reported instead), because ``gvar`` interpolates the raw matrix
  while VARC interpolates decomposed fields -- the two are not equivalent.

* :func:`drawVarCompositeGlyph` -- expands a VARC glyph at a location,
  recursively, for validation and preview.

Only component translations and static transforms are converted, which is
exactly what classic TrueType composites express.
"""

from __future__ import annotations

import logging
from dataclasses import replace

from fontTools.misc.roundTools import otRound
from fontTools.misc.transform import DecomposedTransform
from fontTools.ttLib.tables import otTables as ot
from fontTools.ttLib.tables.otTables import VAR_TRANSFORM_MAPPING, VarComponentFlags
from fontTools.varLib.models import normalizeValue, piecewiseLinearMap
from fontTools.varLib.multiVarStore import OnlineMultiVarStoreBuilder

try:  # fontTools moved this constant around across versions
    from fontTools.ttLib.tables.otBase import NO_VARIATION_INDEX
except ImportError:  # pragma: no cover - newer fontTools
    NO_VARIATION_INDEX = 0xFFFFFFFF

logger = logging.getLogger(__name__)

# The transform fields in the order they are encoded in the binary.
TRANSFORM_FIELDS = tuple(VAR_TRANSFORM_MAPPING)

# Defaults of a DecomposedTransform field.
_FIELD_DEFAULTS = {field: (1 if field in ("scaleX", "scaleY") else 0) for field in TRANSFORM_FIELDS}


def _normalizeLocation(font, location: dict) -> dict:
    """Map a user-space location to normalized (-1..1) coordinates, with avar."""
    fvar = font.get("fvar")
    if fvar is None:
        return {}
    avarSegments = {}
    if "avar" in font and getattr(font["avar"], "segments", None):
        avarSegments = font["avar"].segments
    normalized = {}
    for axis in fvar.axes:
        if axis.axisTag not in location:
            continue
        value = normalizeValue(
            location[axis.axisTag],
            (axis.minValue, axis.defaultValue, axis.maxValue),
        )
        segment = avarSegments.get(axis.axisTag)
        if segment:
            value = piecewiseLinearMap(value, segment)
        normalized[axis.axisTag] = value
    return normalized


def _encode(value: float, mapping) -> int:
    return otRound(value / mapping.scale * (1 << mapping.fractionalBits))


def _decode(value: float, mapping) -> float:
    return value / (1 << mapping.fractionalBits) * mapping.scale


def _componentTransform(component):
    """The full transform of a glyf component (offset + optional 2x2 part)."""
    from fontTools.misc.transform import Transform

    transform = getattr(component, "transform", None)
    if transform is None:
        return Transform(1, 0, 0, 1, component.x, component.y)
    # fontTools may store the matrix as nested rows (2x2), or flat (scale, x/y).
    flat = []
    for value in transform:
        if isinstance(value, (list, tuple)):
            flat.extend(value)
        else:
            flat.append(value)
    if len(flat) == 1:  # WE_HAVE_A_SCALE
        (scale,) = flat
        matrix = (scale, 0, 0, scale)
    elif len(flat) == 2:  # WE_HAVE_AN_X_AND_Y_SCALE
        matrix = (flat[0], 0, 0, flat[1])
    else:  # WE_HAVE_A_TWO_BY_TWO: xscale, scale01, scale10, yscale
        matrix = tuple(flat)
    return Transform(*matrix, component.x, component.y)


def _varComponentFromGlyf(component, componentIndex, variations, builder):
    """Build one VARC component from a glyf component + its gvar deltas.

    Returns ``(varComponent, skippedReason)``.
    """
    transform = _componentTransform(component).toDecomposed()
    values = {field: getattr(transform, field) for field in TRANSFORM_FIELDS}

    # Translation deltas per region for this component, from gvar. The gvar
    # point list for a composite is one point per component (offset +
    # optional transform values) followed by 4 phantom points (metrics,
    # handled by hmtx/HVAR).
    regionDeltas: list[tuple[dict, tuple]] = []
    for variation in variations:
        coordinates = variation.coordinates
        if coordinates is None or componentIndex >= len(coordinates):
            continue
        delta = coordinates[componentIndex]
        if delta is None:
            continue
        dx = delta[0] if len(delta) > 0 else 0
        dy = delta[1] if len(delta) > 1 else 0
        if len(delta) > 2 and any(v for v in delta[2:]):
            return None, (
                f"component {component.glyphName!r} has rotation/scale "
                "variations; not convertible exactly"
            )
        if dx or dy:
            regionDeltas.append((dict(variation.axes), (dx, dy)))

    varComponent = ot.VarComponent()
    varComponent.glyphName = component.glyphName
    varComponent.transform = DecomposedTransform(
        **{field: values[field] for field in TRANSFORM_FIELDS}
    )

    flags = 0
    for field, mapping in VAR_TRANSFORM_MAPPING.items():
        if getattr(varComponent.transform, field) != mapping.defaultValue:
            flags |= mapping.flag
    for _support, (dx, dy) in regionDeltas:
        if dx:
            flags |= VAR_TRANSFORM_MAPPING["translateX"].flag
        if dy:
            flags |= VAR_TRANSFORM_MAPPING["translateY"].flag
    varComponent.flags = flags

    if regionDeltas:
        enabled = [
            field
            for field in TRANSFORM_FIELDS
            if flags & VAR_TRANSFORM_MAPPING[field].flag
        ]
        supports = [{}] + [support for support, _deltas in regionDeltas]
        builder.setSupports(supports)
        regionTuples = [
            tuple(
                otRound({"translateX": dx, "translateY": dy}.get(field, 0))
                for field in enabled
            )
            for _support, (dx, dy) in regionDeltas
        ]
        if any(any(regionTuple) for regionTuple in regionTuples):
            varIdx = builder.storeDeltas(regionTuples, round=lambda v: v)
            if varIdx != NO_VARIATION_INDEX:
                varComponent.transformVarIndex = varIdx

    return varComponent, None


def convertCompositesToVARC(font, glyphNames=None) -> dict:
    """Rewrite composite glyphs of ``font`` as VARC records (in place).

    Returns a report: ``converted`` (glyph names), ``skipped`` (name ->
    reason) and ``hasVariations``. The caller decides whether to save the
    font. Glyphs that cannot be converted exactly keep their glyf entry.
    """
    from fontTools.ttLib import newTable
    from fontTools.ttLib.tables._g_l_y_f import Glyph

    glyf = font.get("glyf")
    if glyf is None:
        raise ValueError("VARC conversion needs a TrueType (glyf) font")
    gvar = font.get("gvar")
    axisTags = [axis.axisTag for axis in font["fvar"].axes] if "fvar" in font else []
    builder = OnlineMultiVarStoreBuilder(axisTags)

    if glyphNames is None:
        glyphNames = sorted(glyf.keys())

    converted: list[str] = []
    skipped: dict[str, str] = {}
    records: list[ot.VarCompositeGlyph] = []
    coverage: list[str] = []
    hasVariations = False

    for glyphName in glyphNames:
        glyph = glyf[glyphName]
        if not glyph.isComposite():
            continue
        variations = list(gvar.variations.get(glyphName, [])) if gvar is not None else []
        components = []
        reason = None
        for componentIndex, component in enumerate(glyph.components):
            varComponent, reason = _varComponentFromGlyf(
                component, componentIndex, variations, builder
            )
            if reason is not None:
                reason = f"{glyphName}: {reason}"
                break
            if varComponent.transformVarIndex != NO_VARIATION_INDEX:
                hasVariations = True
            components.append(varComponent)
        if reason is not None:
            skipped[glyphName] = reason
            continue
        records.append(ot.VarCompositeGlyph(components=components))
        coverage.append(glyphName)
        converted.append(glyphName)

    if not converted:
        return {"converted": [], "skipped": skipped, "hasVariations": False}

    varcTable = ot.VARC()
    varcTable.Version = 0x00010000
    coverageTable = ot.Coverage()
    coverageTable.glyphs = coverage
    varcTable.Coverage = coverageTable
    varcTable.MultiVarStore = builder.finish() if hasVariations else None
    varcTable.ConditionList = None
    varcTable.AxisIndicesList = None
    varCompositeGlyphs = ot.VarCompositeGlyphs()
    varCompositeGlyphs.VarCompositeGlyph = records
    varcTable.VarCompositeGlyphs = varCompositeGlyphs

    table = newTable("VARC")
    table.table = varcTable
    font["VARC"] = table

    # Empty the converted glyphs and drop their gvar data: their outlines now
    # live in VARC.
    for glyphName in converted:
        glyf[glyphName] = Glyph()
        if gvar is not None:
            gvar.variations.pop(glyphName, None)

    return {
        "converted": converted,
        "skipped": skipped,
        "hasVariations": hasVariations,
    }


def _getVARCGlyphMap(font) -> dict:
    if "VARC" not in font:
        return {}
    table = font["VARC"].table
    if table.VarCompositeGlyphs is None:
        return {}
    records = table.VarCompositeGlyphs.VarCompositeGlyph
    return dict(zip(table.Coverage.glyphs, records))


def _instantiateTransform(component, instancer) -> DecomposedTransform:
    transform = replace(component.transform)
    if component.transformVarIndex != NO_VARIATION_INDEX:
        deltas = instancer[component.transformVarIndex]
        enabled = [
            field
            for field in TRANSFORM_FIELDS
            if component.flags & VAR_TRANSFORM_MAPPING[field].flag
        ]
        for field, delta in zip(enabled, deltas):
            mapping = VAR_TRANSFORM_MAPPING[field]
            current = _encode(getattr(transform, field), mapping)
            setattr(transform, field, _decode(current + otRound(delta), mapping))
    return transform


def drawVarCompositeGlyph(font, glyphName: str, pen, location: dict | None = None) -> None:
    """Expand a VARC glyph at ``location`` into ``pen`` (for validation/preview).

    Recurses through nested VARC glyphs; ordinary glyphs are drawn through
    fontTools' glyph set so ``gvar`` is applied. A component that would
    recurse into itself is drawn as a plain glyph, as the spec requires.
    """
    from fontTools.pens.transformPen import TransformPen

    if location is None:
        location = {}
    normalized = _normalizeLocation(font, location)
    glyphMap = _getVARCGlyphMap(font)
    axisTags = [axis.axisTag for axis in font["fvar"].axes] if "fvar" in font else []
    instancer = None
    if "VARC" in font and font["VARC"].table.MultiVarStore is not None:
        from fontTools.varLib.multiVarStore import MultiVarStoreInstancer

        instancer = MultiVarStoreInstancer(
            font["VARC"].table.MultiVarStore, font["fvar"].axes, normalized
        )
    glyphSets: dict[tuple, object] = {}

    def glyphSetFor(loc: dict):
        key = tuple(sorted(loc.items()))
        if key not in glyphSets:
            glyphSets[key] = font.getGlyphSet(location=loc, normalized=True)
        return glyphSets[key]

    def draw(name: str, pen, loc: dict, stack: tuple):
        record = glyphMap.get(name)
        if record is None or name in stack:
            glyphSetFor(loc)[name].draw(pen)
            return
        for component in record.components:
            componentLocation = dict(loc)
            axisIndices = (
                font["VARC"].table.AxisIndicesList.Item[component.axisIndicesIndex]
                if component.axisIndicesIndex is not None
                else []
            )
            axisValues = list(component.axisValues)
            if component.axisValuesVarIndex != NO_VARIATION_INDEX:
                deltas = instancer[component.axisValuesVarIndex]
                axisValues = [
                    _decode(_encode(value, _AXIS_MAPPING) + otRound(delta), _AXIS_MAPPING)
                    for value, delta in zip(axisValues, deltas)
                ]
            for axisIndex, axisValue in zip(axisIndices, axisValues):
                componentLocation[axisTags[axisIndex]] = axisValue
            if component.flags & VarComponentFlags.RESET_UNSPECIFIED_AXES:
                for tag in axisTags:
                    componentLocation.setdefault(tag, normalized.get(tag, 0))
            transform = (
                _instantiateTransform(component, instancer)
                if instancer is not None
                else component.transform
            )
            draw(
                component.glyphName,
                TransformPen(pen, transform.toTransform()),
                componentLocation,
                stack + (name,),
            )

    draw(glyphName, pen, normalized, ())


# axis values are F2DOT14
from fontTools.ttLib.tables.otTables import VarTransformMappingValues

_AXIS_MAPPING = VarTransformMappingValues(0, 14, 1, 0)
