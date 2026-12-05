"""Part Foundry helpers — the component-first layer for building typefaces.

A *part* is a non-exporting glyph reused as a component across a font. This
module holds the pure, side-effect-free pieces of the Part Foundry:

* the Glyphs-compatible naming convention (`_part.`, `_corner.`, `_smart.`);
* contour subsetting, so "Component from Selection" can lift a set of contours
  out of a glyph into a part glyph and leave a component behind.

The stateful operations (reading the part library, writing a new part) live on
`FontService` so the MCP server and the CLI share them; they use the helpers
here.

Naming follows Glyphs so `.glyphs`/`.designspace` round-trips keep parts out of
the exported font: a leading underscore marks a glyph non-exporting, and the
`part`/`corner`/`smart` prefix selects the behaviour.
"""

from __future__ import annotations

import re

from fontra.core.path import PackedPath

# Glyphs-compatible part prefixes. Order matters only for `partKind`, which
# returns the first match.
PART_PREFIXES = ("_part.", "_corner.", "_smart.")

# A leading underscore marks a glyph non-exporting (Glyphs convention).
NON_EXPORTING_PREFIX = "_"

_KIND_BY_PREFIX = {
    "_part.": "part",
    "_corner.": "corner",
    "_smart.": "smart",
}


def isNonExporting(glyphName: str) -> bool:
    """True if the glyph name is non-exporting by convention (leading `_`)."""
    return bool(glyphName) and glyphName.startswith(NON_EXPORTING_PREFIX)


def partKind(glyphName: str) -> str | None:
    """Return 'part' | 'corner' | 'smart' for a part glyph, else None."""
    if not glyphName:
        return None
    for prefix in PART_PREFIXES:
        if glyphName.startswith(prefix):
            return _KIND_BY_PREFIX[prefix]
    return None


def isPartGlyph(glyphName: str) -> bool:
    """True if the glyph name follows the part naming convention."""
    return partKind(glyphName) is not None


def _sanitizeLabel(label: str) -> str:
    """Make a label safe for a glyph name: no spaces, no leading dot/underscore."""
    cleaned = re.sub(r"\s+", ".", label.strip())
    cleaned = cleaned.lstrip("._")
    return cleaned or "part"


def makePartName(kind: str, label: str) -> str:
    """Build a part glyph name, e.g. ('part', 'A') -> '_part.A'.

    `kind` must be one of 'part' | 'corner' | 'smart'. The result is always
    non-exporting (leading underscore) and Glyphs-compatible.
    """
    prefix = f"_{kind}."
    if kind not in _KIND_BY_PREFIX.values():
        raise ValueError(f"Unknown part kind: {kind!r} (use part|corner|smart)")
    return prefix + _sanitizeLabel(label)


def subsetContours(packedPath: PackedPath, contourIndices) -> PackedPath:
    """Return a new PackedPath holding only the selected contours, in order.

    Contour indices are 0-based. Out-of-range indices are ignored. The selected
    contours keep their original coordinates, point types and point attributes,
    so a part extracted this way renders identically to the source region.
    """
    contours = packedPath.unpackedContours()
    wanted = sorted({i for i in contourIndices if 0 <= i < len(contours)})
    selected = [contours[i] for i in wanted]
    return PackedPath.fromUnpackedContours(selected)


def withoutContours(packedPath: PackedPath, contourIndices) -> PackedPath:
    """Return a new PackedPath with the selected contours removed."""
    contours = packedPath.unpackedContours()
    drop = {i for i in contourIndices if 0 <= i < len(contours)}
    kept = [c for i, c in enumerate(contours) if i not in drop]
    return PackedPath.fromUnpackedContours(kept)


def contoursBounds(packedPath: PackedPath, contourIndices) -> tuple | None:
    """Control-point bounds of the selected contours, or None if empty."""
    return subsetContours(packedPath, contourIndices).getControlBounds()


def requiredBaseAnchors(partAnchorNames) -> set[str]:
    """Base anchors a part expects, from its underscore-prefixed anchors.

    A part that exposes `_connect` expects the base glyph to expose
    `connect`; `_top` expects `top`. Non-underscore anchors are ignored
    (they are the part's own attachment points, not requests).
    """
    return {
        name[1:]
        for name in partAnchorNames
        if name and name.startswith("_") and len(name) > 1
    }


def componentDepths(
    madeOf: dict[str, set[str]],
) -> tuple[dict[str, int], list[list[str]]]:
    """Max component nesting depth per glyph, plus any dependency cycles.

    `madeOf` maps a glyph to the component glyphs it references. Depth 1 is a
    plain composite (its components are simple glyphs); depth 2 is a component
    that itself has components (a nested composite). Missing component glyphs
    count as leaves. Glyphs involved in a cycle are omitted from the depths
    (they are reported in `cycles` instead), so the two results never overlap.
    """
    depths: dict[str, int] = {}
    cycles: list[list[str]] = []
    visiting: list[str] = []

    def visit(name: str) -> int:
        if name in depths:
            return depths[name]
        if name in visiting:
            start = visiting.index(name)
            cycle = visiting[start:] + [name]
            if cycle not in cycles:
                cycles.append(cycle)
            return 0
        visiting.append(name)
        depth = 0
        for child in sorted(madeOf.get(name, ())):
            depth = max(depth, 1 + visit(child))
        visiting.pop()
        depths[name] = depth
        return depth

    for name in sorted(madeOf):
        visit(name)

    for cycle in cycles:
        for name in cycle[:-1]:
            depths.pop(name, None)
    return depths, cycles


def _normalizeToken(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (value or "").lower())


def partLabel(partName: str) -> str:
    """The label after the part prefix: '_part.shoulder' -> 'shoulder'."""
    kind = partKind(partName)
    if kind is None:
        return ""
    return partName[len(f"_{kind}."):]


def matchPartToken(token: str, partNames) -> str | None:
    """Best part glyph for a DNA `parts_used` token, or None.

    Matching is lenient on purpose (the DNA uses conceptual names like
    'arch' or 'right_stem' while parts are named by the designer): an exact
    label match wins, then a prefix, then a containment match.
    """
    wanted = _normalizeToken(token)
    if not wanted:
        return None
    best: str | None = None
    bestScore = 0
    for name in sorted(partNames):
        label = _normalizeToken(partLabel(name))
        if not label:
            continue
        if label == wanted:
            score = 3
        elif label.startswith(wanted) or wanted.startswith(label):
            score = 2
        elif wanted in label or label in wanted:
            score = 1
        else:
            continue
        if score > bestScore:
            best, bestScore = name, score
    return best


def suggestedTransform(partAnchor, baseAnchor) -> dict:
    """Translation that snaps a part anchor onto a base anchor (identity scale)."""
    return {
        "translateX": baseAnchor[0] - partAnchor[0],
        "translateY": baseAnchor[1] - partAnchor[1],
    }


def snapTranslate(transform, partAnchor, baseAnchor) -> dict:
    """translateX/Y delta that snaps `partAnchor` onto `baseAnchor`.

    Works for any DecomposedTransform (rotation/scale/skew included): the
    component's translation is applied last in point space, so shifting it
    by the difference of the transformed part anchor and the base anchor
    aligns the two exactly.
    """
    current = transform.toTransform().transformPoint(partAnchor)
    return {
        "translateX": baseAnchor[0] - current[0],
        "translateY": baseAnchor[1] - current[1],
    }


def componentDiff(current, proposed) -> dict:
    """Compare a glyph's current components with a proposed part list."""
    currentSet = set(current)
    proposedSet = set(proposed)
    return {
        "alreadyPresent": sorted(currentSet & proposedSet),
        "missing": sorted(proposedSet - currentSet),
        "extra": sorted(currentSet - proposedSet),
    }