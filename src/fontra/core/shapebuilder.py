"""Geometry for the Shape Builder edit tool.

The closed contours of a glyph are first grouped into "shapes": an outer contour
together with its counters. Overlapping shapes divide the glyph into "regions":
the smallest pieces the user can point at. A region is either filled (ink) or a
hole (white that is fully enclosed by ink).

`getRegions()` computes the regions, `applyShapeBuilder()` merges or erases a set
of them. Shapes that aren't touched by an operation are kept point for point, and
open contours are always left alone.
"""

from __future__ import annotations

import math
from bisect import bisect_left
from dataclasses import dataclass, field

import pathops

from .path import PackedPath
from .pathops import fontraPathToSkiaPath, skiaPathToFontraPath

MERGE = "merge"
ERASE = "erase"

# Pieces that are (on average) thinner than this many font units are numerical
# noise from boolean operations on coinciding outlines, not something one can see
# or point at.
MIN_THICKNESS = 0.1

# The relative error in the amount of ink that we allow when combining outlines
TOLERANCE = 0.005


class ShapeBuilderError(ValueError):
    pass


@dataclass(kw_only=True)
class Shape:
    contourIndices: list[int]
    path: pathops.Path  # normalized: no overlaps, non-zero and even-odd agree
    bounds: tuple[float, float, float, float]
    sign: int  # the direction of the outer contour


@dataclass(kw_only=True)
class Region:
    path: pathops.Path
    # The indices of the shapes that cover this region; empty for a hole that is
    # not covered by any shape
    shapeIndices: tuple[int, ...]
    filled: bool
    # The contours of the shapes that cover this region. This identifies "the same"
    # region across the layers of a variable glyph.
    signature: tuple[int, ...] = field(default=())


# Public functions


def getRegions(path: PackedPath) -> list[dict]:
    _, regions = _analyze(path)
    return [
        {"path": skiaPathToFontraPath(region.path), "filled": region.filled}
        for region in regions
    ]


def applyShapeBuilder(
    paths: dict[str, PackedPath],
    referenceLayer: str,
    regionIndices: list[int],
    operation: str,
) -> dict[str, PackedPath]:
    """Merge or erase regions, for one or more layers of a glyph.

    `regionIndices` are indices into the `getRegions()` result for the path of the
    reference layer. The matching regions are looked up in the other layers. If this
    is not possible for a layer, `ShapeBuilderError` is raised, so either all layers
    change or none.
    """
    if operation not in (MERGE, ERASE):
        raise ShapeBuilderError(f"unknown operation: {operation!r}")

    refAnalysis = _analyze(paths[referenceLayer])
    refRegions = refAnalysis[1]
    if any(not 0 <= i < len(refRegions) for i in regionIndices):
        raise ShapeBuilderError("region index out of range")

    result = {}
    for layerName, path in paths.items():
        if layerName == referenceLayer:
            shapes, regions = refAnalysis
            selected = set(regionIndices)
        else:
            shapes, regions = _analyze(path)
            mapping = _matchRegions(refRegions, regions)
            if mapping is None:
                raise ShapeBuilderError(
                    f"the shapes overlap differently in layer {layerName!r}"
                )
            selected = {mapping[i] for i in regionIndices}
        result[layerName] = _apply(path, shapes, regions, selected, operation)
    return result


# Analysis


def _analyze(path):
    shapes = _getShapes(path)
    # Boolean operations on curves are not always exact. If the regions don't add up
    # to the shapes, combining the shapes in a different order usually helps.
    scanLines = _getScanLines([path])
    ink = _inkProfile(fontraPathToSkiaPath(_closedContours(path)), scanLines)
    indices = list(range(len(shapes)))
    bySize = sorted(indices, key=lambda i: -abs(_signedArea(shapes[i].path)))
    bestRegions = []
    bestError = math.inf
    for order in (indices, bySize, indices[::-1], bySize[::-1]):
        try:
            regions = _getRegions(shapes, order)
        except pathops.PathOpsError:
            continue
        profiles = [_inkProfile(r.path, scanLines) for r in regions if r.filled]
        error = _profileError(ink, [sum(row) for row in zip(*profiles)])
        if error < bestError:
            bestRegions, bestError = regions, error
        if error < TOLERANCE:
            break
    return shapes, bestRegions + _getHoles(shapes)


def _getShapes(path) -> list[Shape]:
    contours = {
        i: fontraPathToSkiaPath(_pathFromContours([contour]))
        for i, contour in enumerate(path.unpackedContours())
        if contour["isClosed"] and len(contour["points"]) > 1
    }
    contours = {i: p for i, p in contours.items() if not _isSliver(p)}

    shapes = []
    for outer, holes in _groupContours(contours):
        shapePath = pathops.Path()
        for i in [outer, *holes]:
            shapePath.addPath(contours[i])
        sign = _sign(contours[outer])
        shapePath = pathops.simplify(
            shapePath, clockwise=sign < 0, keep_starting_points=True
        )
        if _isSliver(shapePath):
            continue
        shapes.append(
            Shape(
                contourIndices=sorted([outer, *holes]),
                path=shapePath,
                bounds=shapePath.bounds,
                sign=sign,
            )
        )
    shapes.sort(key=lambda shape: shape.contourIndices[0])
    return shapes


def _groupContours(contours):
    """Return a list of (outerIndex, [holeIndex, ...])

    A contour is a hole if it sits inside a contour with the opposite direction.
    """
    # Go from large to small, so a container is always seen before its contents
    order = sorted(contours, key=lambda i: -abs(_signedArea(contours[i])))
    groups = {}
    parents = {}
    for position, i in enumerate(order):
        for j in reversed(order[:position]):
            if _contains(contours[j], contours[i]):
                parents[i] = j
                break
        parent = parents.get(i)
        if parent in groups and _sign(contours[parent]) != _sign(contours[i]):
            groups[parent].append(i)
        else:
            groups[i] = []
    return list(groups.items())


def _getRegions(shapes, order) -> list[Region]:
    atoms: list[tuple[tuple[int, ...], pathops.Path]] = []

    for position, shapeIndex in enumerate(order):
        shape = shapes[shapeIndex]
        newAtoms = []
        for indices, atom in atoms:
            if not _boundsOverlap(atom.bounds, shape.bounds):
                newAtoms.append((indices, atom))
                continue
            inside = _op(atom, shape.path, pathops.PathOp.INTERSECTION)
            if _isSliver(inside):
                newAtoms.append((indices, atom))
                continue
            newAtoms.append(((*indices, shapeIndex), inside))
            outside = _op(atom, shape.path, pathops.PathOp.DIFFERENCE)
            if not _isSliver(outside):
                newAtoms.append((indices, outside))

        rest = shape.path
        for other in (shapes[i] for i in order[:position]):
            if _boundsOverlap(rest.bounds, other.bounds):
                rest = _op(rest, other.path, pathops.PathOp.DIFFERENCE)
                if _isSliver(rest):
                    break
        if not _isSliver(rest):
            newAtoms.append(((shapeIndex,), rest))
        atoms = newAtoms

    regions = []
    for indices, atom in atoms:
        filled = sum(shapes[i].sign for i in indices) != 0
        signature = tuple(sorted(c for i in indices for c in shapes[i].contourIndices))
        for component in _splitComponents(atom):
            regions.append(
                Region(
                    path=component,
                    shapeIndices=tuple(sorted(indices)),
                    filled=filled,
                    signature=signature,
                )
            )

    return regions


def _getHoles(shapes):
    if not shapes:
        return []
    ink = _union([shape.path for shape in shapes])
    contours = dict(enumerate(_splitContours(ink)))
    holes = []
    for outer, holeIndices in _groupContours(contours):
        for i in holeIndices:
            hole = _op(contours[i], ink, pathops.PathOp.DIFFERENCE)
            for component in _splitComponents(hole):
                holes.append(Region(path=component, shapeIndices=(), filled=False))
    return holes


def _matchRegions(refRegions, regions):
    """Return a dict mapping reference region indices to region indices, or None"""
    if len(refRegions) != len(regions):
        return None

    refGroups = _groupBySignature(refRegions)
    groups = _groupBySignature(regions)
    if {k: len(v) for k, v in refGroups.items()} != {
        k: len(v) for k, v in groups.items()
    }:
        return None

    refCenters = _relativeCenters(refRegions)
    centers = _relativeCenters(regions)
    mapping = {}
    for signature, refIndices in refGroups.items():
        pairs = sorted(
            (math.dist(refCenters[i], centers[j]), i, j)
            for i in refIndices
            for j in groups[signature]
        )
        used = set()
        for _, i, j in pairs:
            if i not in mapping and j not in used:
                mapping[i] = j
                used.add(j)
    return mapping


def _groupBySignature(regions):
    groups = {}
    for i, region in enumerate(regions):
        groups.setdefault((region.signature, region.filled), []).append(i)
    return groups


def _relativeCenters(regions):
    # Region centers, relative to the bounding box of all regions, so they can be
    # compared between, say, a light condensed and a bold extended master
    boxes = [region.path.bounds for region in regions]
    xMin = min(box[0] for box in boxes)
    yMin = min(box[1] for box in boxes)
    width = max(box[2] for box in boxes) - xMin or 1
    height = max(box[3] for box in boxes) - yMin or 1
    return [
        (((box[0] + box[2]) / 2 - xMin) / width, ((box[1] + box[3]) / 2 - yMin) / height)
        for box in boxes
    ]


# Editing


def _apply(path, shapes, regions, selected, operation):
    if operation == ERASE:
        # Erasing white is a no-op
        selected = {i for i in selected if regions[i].filled}
    if not selected:
        return path

    selection, wholeShape = _selectionPath(shapes, regions, selected)

    affected = {
        shapeIndex for i in selected for shapeIndex in regions[i].shapeIndices
    }
    if operation == MERGE and wholeShape is not None and affected == {wholeShape}:
        # A shape on its own: there is nothing to merge
        return path

    contours = path.unpackedContours()
    replacements = {}  # contour index -> list of contours
    leftovers = []  # pairs of (contour index, path)
    for shapeIndex in affected:
        shape = shapes[shapeIndex]
        first, *rest = shape.contourIndices
        for i in rest:
            replacements[i] = []
        replacements[first] = []

        own = {i for i, r in enumerate(regions) if shapeIndex in r.shapeIndices}
        if own <= selected:
            continue
        # Every shape loses the selection, so all other regions stay covered by the
        # same shapes, and hence stay ink or white, whatever the contour directions
        remaining = _op(
            shape.path, selection, pathops.PathOp.DIFFERENCE, clockwise=shape.sign < 0
        )
        leftovers.extend((first, part) for part in _splitComponents(remaining))

    if len({shape.sign for shape in shapes}) == 1:
        untouched = [shapes[i].path for i in range(len(shapes)) if i not in affected]
        leftovers = _dropCovered(leftovers, untouched)
    for i, part in leftovers:
        replacements[i].extend(_cleanContours(part))

    if operation == MERGE:
        if wholeShape is not None:
            merged = [contours[i] for i in shapes[wholeShape].contourIndices]
        else:
            merged = _cleanContours(selection)
        if affected:
            target = min(shapes[i].contourIndices[0] for i in affected)
            replacements[target] = merged + replacements[target]
        else:
            contours.append(None)
            replacements[len(contours) - 1] = merged

    newContours = []
    for i, contour in enumerate(contours):
        newContours.extend(replacements.get(i, [contour]))
    newPath = _pathFromContours(newContours)

    # Never write a damaged outline: check that the result has the expected ink
    scanLines = _getScanLines([path, newPath])
    before = _inkProfile(fontraPathToSkiaPath(_closedContours(path)), scanLines)
    expected = before
    for i in selected:
        if regions[i].filled == (operation == MERGE):
            continue
        sign = 1 if operation == MERGE else -1
        profile = _inkProfile(regions[i].path, scanLines)
        expected = [a + sign * b for a, b in zip(expected, profile)]
    actual = _inkProfile(fontraPathToSkiaPath(_closedContours(newPath)), scanLines)
    if _profileError(expected, actual, sum(before)) > TOLERANCE:
        raise ShapeBuilderError("the shapes could not be combined accurately")

    return newPath


def _dropCovered(leftovers, untouched):
    """Drop the leftovers that are hidden behind something else

    Where two shapes overlap, both can leave the same piece behind. Two identical
    contours on top of each other would be hard to notice, and harder to get rid of.
    """
    # Go from small to large, so of two equal pieces the last one stays
    kept = sorted(leftovers, key=lambda item: abs(_signedArea(item[1])))
    for item in list(kept):
        others = [path for other in kept if other is not item for path in other[1:]]
        if any(_contains(path, item[1]) for path in [*others, *untouched]):
            kept.remove(item)
    return [item for item in leftovers if any(item is other for other in kept)]


def _selectionPath(shapes, regions, selected):
    """Return the outline of the selected regions, plus the index of the shape it is
    identical to, if any.

    Wherever possible this combines complete shapes instead of gluing the regions back
    together, as the latter leaves superfluous points where outlines used to cross.
    """
    todo = set(selected)
    parts = []
    whole = []
    regionsByShape = [
        {i for i, region in enumerate(regions) if shapeIndex in region.shapeIndices}
        for shapeIndex in range(len(shapes))
    ]

    bySize = sorted(range(len(shapes)), key=lambda i: -len(regionsByShape[i]))
    for shapeIndex in bySize:
        own = regionsByShape[shapeIndex]
        if own and own <= selected and own & todo:
            whole.append(shapeIndex)
            parts.append(shapes[shapeIndex].path)
            todo -= own

    for shapeIndex in bySize:
        own = regionsByShape[shapeIndex]
        wanted = own & todo
        unwanted = own - selected
        if len(wanted) > len(unwanted):
            part = shapes[shapeIndex].path
            for i in sorted(unwanted):
                part = _op(part, regions[i].path, pathops.PathOp.DIFFERENCE)
            parts.append(part)
            todo -= own

    parts.extend(regions[i].path for i in sorted(todo))

    touched = {i for r in selected for i in regions[r].shapeIndices}
    if touched:
        sign = shapes[
            max(touched, key=lambda i: abs(_signedArea(shapes[i].path)))
        ].sign
    else:
        sign = shapes[0].sign

    wholeShape = whole[0] if len(whole) == 1 and len(parts) == 1 else None
    return _union(parts, clockwise=sign < 0), wholeShape


# Helpers


def _pathFromContours(contours):
    return PackedPath.fromUnpackedContours(contours)


def _cleanContours(skiaPath):
    hasCubics = any(verb == pathops.PathVerb.CUBIC for verb in skiaPath.verbs)
    cleaned = pathops.Path()
    for contour in skiaPath.contours:
        if not _isSliver(contour):
            cleaned.addPath(_quadsToCubics(contour) if hasCubics else contour)
    contours = skiaPathToFontraPath(cleaned).unpackedContours()
    for contour in contours:
        for point in contour["points"]:
            # Skia uses 32-bit floats: drop the noise
            point["x"] = round(point["x"], 3)
            point["y"] = round(point["y"], 3)
    return contours


def _quadsToCubics(skiaPath):
    # Skia may write a nearly degenerate cubic segment as a quadratic one. Don't mix
    # the two in what was a cubic outline.
    result = pathops.Path()
    current = (0, 0)
    for verb, points in skiaPath:
        if verb == pathops.PathVerb.QUAD:
            (cx, cy), (x, y) = points
            x0, y0 = current
            result.cubicTo(
                x0 + (cx - x0) * 2 / 3,
                y0 + (cy - y0) * 2 / 3,
                x + (cx - x) * 2 / 3,
                y + (cy - y) * 2 / 3,
                x,
                y,
            )
        else:
            result.add(verb, *points)
        if points:
            current = points[-1]
    return result


def _op(pathA, pathB, operator, clockwise=False):
    return pathops.op(
        pathA,
        pathB,
        operator,
        fix_winding=True,
        keep_starting_points=True,
        clockwise=clockwise,
    )


def _union(paths, clockwise=False):
    result = paths[0]
    for path in paths[1:]:
        result = _op(result, path, pathops.PathOp.UNION)
    return pathops.simplify(result, clockwise=clockwise, keep_starting_points=True)


def _closedContours(path):
    return _pathFromContours([c for c in path.unpackedContours() if c["isClosed"]])


# An "ink profile" is the amount of ink on each of a number of horizontal lines. It is
# a cheap way to compare outlines that doesn't depend on boolean operations.


def _getScanLines(paths, count=64):
    ys = [y for path in paths for y in path.coordinates[1::2]]
    if not ys:
        return []
    yMin = min(ys)
    step = (max(ys) - yMin) / count
    # The odd offset is to stay clear of horizontal lines and extremes
    return [yMin + (i + 0.4871) * step for i in range(count)]


def _inkProfile(skiaPath, scanLines):
    rows = [[] for _ in scanLines]
    for (x0, y0), (x1, y1) in _iterLines(skiaPath):
        if y0 == y1:
            continue
        low, high, direction = (y0, y1, 1) if y0 < y1 else (y1, y0, -1)
        for i in range(bisect_left(scanLines, low), bisect_left(scanLines, high)):
            x = x0 + (scanLines[i] - y0) * (x1 - x0) / (y1 - y0)
            rows[i].append((x, direction))

    profile = []
    for row in rows:
        row.sort()
        ink = 0.0
        winding = 0
        for (x, direction), (nextX, _) in zip(row, row[1:]):
            winding += direction
            if winding:
                ink += nextX - x
        profile.append(ink)
    return profile


def _iterLines(skiaPath, steps=16):
    for contour in skiaPath.contours:
        start = current = None
        for verb, points in contour:
            if verb == pathops.PathVerb.MOVE:
                start = current = points[0]
            elif verb == pathops.PathVerb.CLOSE:
                pass
            elif len(points) == 1:
                yield current, points[0]
                current = points[0]
            else:
                controls = [current, *points]
                for i in range(1, steps + 1):
                    point = _pointOnCurve(controls, i / steps)
                    yield current, point
                    current = point
        if current != start:
            yield current, start


def _pointOnCurve(controls, t):
    while len(controls) > 1:
        controls = [
            (ax + (bx - ax) * t, ay + (by - ay) * t)
            for (ax, ay), (bx, by) in zip(controls, controls[1:])
        ]
    return controls[0]


def _profileError(profileA, profileB, minimumTotal=0):
    total = max(sum(profileA), sum(profileB), minimumTotal)
    if not total:
        return 0
    if not profileA or not profileB:
        return 1
    return sum(abs(a - b) for a, b in zip(profileA, profileB)) / total


def _splitContours(path):
    return [contour for contour in path.contours if not _isSliver(contour)]


def _splitComponents(path):
    contours = dict(enumerate(_splitContours(path)))
    components = []
    for outer, holes in _groupContours(contours):
        component = pathops.Path()
        for i in [outer, *holes]:
            component.addPath(contours[i])
        components.append(component)
    return components


def _signedArea(path):
    # Path.area is the sum of the absolute contour areas
    return sum(
        -abs(contour.area) if contour.clockwise else abs(contour.area)
        for contour in path.contours
    )


def _sign(path):
    return -1 if _signedArea(path) < 0 else 1


def _isSliver(path):
    area = abs(_signedArea(path))
    if area == 0:
        return True
    xMin, yMin, xMax, yMax = path.bounds
    return area < MIN_THICKNESS * math.hypot(xMax - xMin, yMax - yMin)


def _boundsOverlap(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def _contains(outer, inner):
    a = outer.bounds
    b = inner.bounds
    tolerance = MIN_THICKNESS
    if (
        b[0] < a[0] - tolerance
        or b[1] < a[1] - tolerance
        or b[2] > a[2] + tolerance
        or b[3] > a[3] + tolerance
    ):
        return False
    return _isSliver(_op(inner, outer, pathops.PathOp.DIFFERENCE))
