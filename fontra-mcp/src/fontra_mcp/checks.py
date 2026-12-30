"""Problems in a glyph that an agent can't see in the numbers it sends."""

from __future__ import annotations

import math

from .picture import _drawn, _signedArea, polygons

# Without the "smooth" flag, which does not matter for interpolation
POINT_TYPE_MASK = 0x07


def activeLayers(glyph) -> list[str]:
    names = [
        s.layerName
        for s in glyph.sources or []
        if not s.inactive and s.layerName in glyph.layers
    ]
    return list(dict.fromkeys(names)) or list(glyph.layers)


def checkGlyph(glyph, glyphMap, codepoints=(), interpolating=None) -> list[str]:
    """Return the problems of one glyph as sentences, most serious first.

    `interpolating` is a list of lists of layer names that must be compatible with
    each other, by default all masters. An upright and an italic on an on/off axis
    don't have to be.
    """
    problems: list[str] = []
    names = activeLayers(glyph)
    layers = {name: glyph.layers[name].glyph for name in names}
    paths = {name: layer.path.asPackedPath() for name, layer in layers.items()}

    pairs = [
        (group[0], name)
        for group in (interpolating if interpolating is not None else [names])
        for name in group[1:]
    ]
    for first, name in pairs:
        for what, a, b in (
            ("contours", len(paths[first].contourInfo), len(paths[name].contourInfo)),
            ("points", len(paths[first].pointTypes), len(paths[name].pointTypes)),
            (
                "components",
                [c.name for c in layers[first].components or []],
                [c.name for c in layers[name].components or []],
            ),
        ):
            if a != b:
                problems.append(
                    f"Masters don't interpolate: {first!r} has {what} {a}, {name!r} has {b}."
                )
                break
        else:
            curveA = [t & POINT_TYPE_MASK for t in paths[first].pointTypes]
            curveB = [t & POINT_TYPE_MASK for t in paths[name].pointTypes]
            ends = [(c.endPoint, c.isClosed) for c in paths[first].contourInfo]
            if curveA != curveB or ends != [
                (c.endPoint, c.isClosed) for c in paths[name].contourInfo
            ]:
                problems.append(
                    f"Masters don't interpolate: the points of {first!r} and {name!r} "
                    "are of different kinds or in a different order."
                )

    missing = {
        c.name
        for layer in glyph.layers.values()
        for c in layer.glyph.components or []
        if c.name not in glyphMap
    }
    for name in sorted(missing):
        problems.append(f"Uses component {name!r}, which is not in the font.")

    for name in names:
        layer = layers[name]
        if layer.xAdvance is None:
            problems.append(f"Master {name!r} has no advance width.")
        contours = paths[name].unpackedContours()
        numOpen = sum(not c["isClosed"] for c in contours)
        if numOpen and not any(
            "attrs" in p for c in contours if not c["isClosed"] for p in c["points"]
        ):
            problems.append(f"Master {name!r} has {numOpen} open contour(s).")
        if _hasMixedDirections(contours):
            problems.append(
                f"Master {name!r}: outer contours run in different directions, so "
                "overlaps become holes. Outer contours must run counter-clockwise."
            )

    for codepoint in codepoints or ():
        others = [
            n for n, cps in glyphMap.items() if codepoint in cps and n != glyph.name
        ]
        if others:
            problems.append(
                f"U+{codepoint:04X} is also assigned to {', '.join(sorted(others))}."
            )
    return problems


def _hasMixedDirections(contours) -> bool:
    shapes = polygons(_drawn([c for c in contours if c["isClosed"]]))
    boxes = []
    for shape in shapes:
        xs, ys = zip(*shape)
        boxes.append((min(xs), min(ys), max(xs), max(ys), _signedArea(shape)))
    directions = set()
    for i, (x0, y0, x1, y1, area) in enumerate(boxes):
        inside = any(
            j != i and a <= x0 and b <= y0 and c >= x1 and d >= y1
            for j, (a, b, c, d, _) in enumerate(boxes)
        )
        if not inside and area:
            directions.add(area > 0)
    return len(directions) > 1


def findBadNumber(data) -> bool:
    """True if there is a NaN or an infinite number in the data"""
    if isinstance(data, float):
        return not math.isfinite(data)
    if isinstance(data, dict):
        return any(findBadNumber(v) for v in data.values())
    if isinstance(data, (list, tuple)):
        return any(findBadNumber(v) for v in data)
    return False
