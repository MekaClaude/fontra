"""Generate OpenType feature code from glyph-name suffixes.

The conventions follow Glyphs-style suffixes: a glyph named `a.sc` becomes
the small-cap substitution `sub a by a.sc;` in the `smcp` feature (or
`c2sc` when the base glyph is an uppercase letter), `one.osf` goes into
`onum`, `f_i` becomes a `liga` ligature, and `a.ss01` goes into `ss01`.

Everything above the `# Automatic Features` marker is user-owned and is
never touched; everything from the marker down is regenerated.

The marker must not be confused with the `# Automatic Code` insertion markers
that Fontra's kerning feature generator places *inside* `feature kern` and
`feature curs` blocks: only a marker at the top level of the file (brace depth
0) marks the generated section.
"""

from __future__ import annotations

import re
from collections import defaultdict

from .featurewriter import FeatureWriter

__all__ = [
    "AUTO_FEATURE_MARKER",
    "generateAutoFeatures",
    "applyAutoFeatures",
    "extractAutoFeatures",
]

AUTO_FEATURE_MARKER = "# Automatic Features"

# Marker used by earlier versions of this generator. Still recognized, but
# only at the top level, so it cannot clash with in-block kerning markers.
_LEGACY_AUTO_FEATURE_MARKERS = ("# Automatic Code",)

# Characters that can appear in a glyph name that is interpolated into
# feature code unquoted. feaLib rejects names that start with a digit or
# contain whitespace, ; # { } ( ) , quotes or non-ASCII characters.
_FEA_GLYPH_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_.:+-]*$")

_SUFFIX_ALIASES = {
    "sc": "smcp",
    "smcp": "smcp",
    "c2sc": "c2sc",
    "onum": "onum",
    "osf": "onum",
    "lnum": "lnum",
    "lf": "lnum",
    "tnum": "tnum",
    "tf": "tnum",
    "pnum": "pnum",
    "prop": "pnum",
    "frac": "frac",
    "numr": "numr",
    "dnom": "dnom",
    "sups": "sups",
    "subs": "subs",
    "ordn": "ordn",
    "case": "case",
    "zero": "zero",
    "salt": "salt",
    "dlig": "dlig",
    "liga": "liga",
}

_CANONICAL_ORDER = [
    "liga",
    "dlig",
    "smcp",
    "c2sc",
    "onum",
    "lnum",
    "tnum",
    "pnum",
    "frac",
    "numr",
    "dnom",
    "sups",
    "subs",
    "ordn",
    "case",
    "zero",
    "salt",
]

_SS_RE = re.compile(r"^ss(\d{2})$")
_CV_RE = re.compile(r"^cv(\d{2})$")


def _featureOrder(featureTag: str):
    if featureTag in _CANONICAL_ORDER:
        return (0, _CANONICAL_ORDER.index(featureTag), featureTag)
    if _SS_RE.match(featureTag):
        return (1, int(featureTag[2:]), featureTag)
    if _CV_RE.match(featureTag):
        return (2, int(featureTag[2:]), featureTag)
    return (3, 0, featureTag)


def _isValidGlyphName(glyphName: str) -> bool:
    return (
        bool(glyphName)
        and not glyphName.startswith((".", "_"))
        and bool(_FEA_GLYPH_NAME_RE.match(glyphName))
    )


def _findAutoFeatureMarkerIndex(lines: list[str]) -> int | None:
    """Return the index of the top-level auto-features marker, or None.

    Markers inside a feature block, such as the `# Automatic Code` insertion
    points Fontra uses in `feature kern` and `feature curs`, are ignored: they
    mark where generated kerning code goes, not the end of the user's code.
    """
    depth = 0
    legacyMarkerIndex = None
    for index, line in enumerate(lines):
        if depth == 0:
            stripped = line.strip()
            if stripped == AUTO_FEATURE_MARKER:
                return index
            if legacyMarkerIndex is None and stripped in _LEGACY_AUTO_FEATURE_MARKERS:
                legacyMarkerIndex = index
        code = line.split("#", 1)[0]
        depth += code.count("{") - code.count("}")
        if depth < 0:
            depth = 0
    return legacyMarkerIndex


def _splitSuffix(glyphName: str) -> tuple[str, str | None]:
    """Return (baseName, suffix), where suffix is the part after the last dot."""
    if "." not in glyphName:
        return glyphName, None
    base, _, suffix = glyphName.rpartition(".")
    return base, suffix


def _isUpperCodePoint(codePoint: int) -> bool:
    return 0x41 <= codePoint <= 0x5A


def _isLowerCodePoint(codePoint: int) -> bool:
    return 0x61 <= codePoint <= 0x7A


def generateAutoFeatures(
    glyphMap: dict[str, list[int]],
) -> str:
    """Return feature code generated from glyph-name suffixes.

    `glyphMap` maps glyph names to their code points (Fontra's glyph map).
    The returned text does not include the `# Automatic Code` marker.
    """
    singleSubs: dict[str, list[tuple[str, str]]] = defaultdict(list)
    ligatures: dict[str, list[tuple[tuple[str, ...], str]]] = defaultdict(list)
    seenSingleSubs: set[tuple[str, str]] = set()
    seenLigatures: set[tuple[str, tuple[str, ...]]] = set()

    # Sort the glyph names so that when two names describe the same
    # substitution (e.g. "a.sc" and "a.smcp"), a deterministic one wins.
    for glyphName in sorted(glyphMap):
        if not _isValidGlyphName(glyphName):
            continue

        baseName, suffix = _splitSuffix(glyphName)

        if suffix is None or suffix in ("liga", "dlig"):
            # Glyphs-style ligature: f_i, f_f_i, ...
            ligatureBase = baseName if suffix is not None else glyphName
            if "_" in ligatureBase:
                parts = tuple(ligatureBase.split("_"))
                if (
                    len(parts) >= 2
                    and all(part in glyphMap for part in parts)
                    and all(_isValidGlyphName(part) for part in parts)
                ):
                    ligatureFeatureTag = suffix or "liga"
                    ligatureKey = (ligatureFeatureTag, parts)
                    if ligatureKey not in seenLigatures:
                        seenLigatures.add(ligatureKey)
                        ligatures[ligatureFeatureTag].append((parts, glyphName))
                    continue
            if suffix is None:
                continue

        featureTag = _SUFFIX_ALIASES.get(suffix)
        if featureTag is None:
            if _SS_RE.match(suffix):
                featureTag = suffix
            elif _CV_RE.match(suffix):
                featureTag = suffix
            else:
                continue

        if not _isValidGlyphName(baseName) or baseName not in glyphMap:
            continue
        if baseName == glyphName:
            continue

        if suffix == "sc":
            codePoints = glyphMap.get(baseName, [])
            if codePoints:
                isUpper = any(_isUpperCodePoint(cp) for cp in codePoints)
                isLower = any(_isLowerCodePoint(cp) for cp in codePoints)
                if isUpper and not isLower:
                    featureTag = "c2sc"
                else:
                    featureTag = "smcp"
            else:
                featureTag = "c2sc" if baseName[0].isupper() else "smcp"

        singleSubKey = (featureTag, baseName)
        if singleSubKey not in seenSingleSubs:
            seenSingleSubs.add(singleSubKey)
            singleSubs[featureTag].append((baseName, glyphName))

    featureTags = sorted(set(singleSubs) | set(ligatures), key=_featureOrder)
    if not featureTags:
        return ""

    writer = FeatureWriter()
    for featureTag in featureTags:
        block = writer.addFeature(featureTag)
        for parts, glyphName in sorted(ligatures.get(featureTag, [])):
            block.addLine(f"sub {' '.join(parts)} by {glyphName}")
        for baseName, glyphName in sorted(singleSubs.get(featureTag, [])):
            block.addLine(f"sub {baseName} by {glyphName}")

    return writer.asFea()


def applyAutoFeatures(existingText: str, generatedText: str) -> str:
    """Splice `generatedText` into `existingText` below the marker.

    Text above the `# Automatic Features` marker is preserved verbatim. If
    there is no marker, the automatic block is appended at the end. When there
    is nothing to generate, the existing text is returned unchanged: the
    generator never deletes a section it does not own.
    """
    generatedText = generatedText.strip()
    if not generatedText:
        return existingText

    lines = existingText.splitlines()
    markerIndex = _findAutoFeatureMarkerIndex(lines)

    if markerIndex is None:
        prefix = existingText.rstrip()
    else:
        prefix = "\n".join(lines[:markerIndex]).rstrip()

    parts = []
    if prefix:
        parts.append(prefix)
    parts.append(AUTO_FEATURE_MARKER)
    parts.append(generatedText)
    return "\n\n".join(parts) + "\n"


def extractAutoFeatures(text: str) -> str:
    """Return the automatic block (without marker), or "" if there is none."""
    lines = text.splitlines()
    markerIndex = _findAutoFeatureMarkerIndex(lines)
    if markerIndex is None:
        return ""
    return "\n".join(lines[markerIndex + 1 :]).strip()
