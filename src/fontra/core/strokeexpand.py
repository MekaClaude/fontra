"""Turn drawn lines that have a stroke weight into outlines.

This is a port of the geometry in src-js/fontra-core/src/stroke-expand.js, so that
exporting a font gives the same outlines as "Convert Stroke to Shape" in the editor.
If you change one, change the other: test-common/stroke-expand-test-data.json has
results of the JavaScript version, and both are tested against it.

`expandContours()` takes the same contour from several layers (masters) at once, and
takes every structural decision (curve subdivision, join type, corner trimming) for all
of them together. The results therefore have the same point structure, and keep
interpolating.
"""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass, field, replace
from typing import Any, NamedTuple

from .classes import VariableGlyph
from .path import PackedPath, PointType

STROKE_ATTR = "fontra.stroke"
STROKE_CAPS = ["butt", "round", "square"]
STROKE_JOINS = ["miter", "round", "bevel"]
STROKE_WEIGHT_MIN = 1
STROKE_WEIGHT_MAX = 1000
DEFAULT_CAP = "butt"
DEFAULT_JOIN = "miter"

MITER_LIMIT = 4
FIT_TOLERANCE = 0.5  # font units
MAX_SUBDIVISIONS = 4
FIT_SAMPLES = 12
FLATTEN_STEPS = 24
SMOOTH_COS = math.cos((4 * math.pi) / 180)
EPSILON = 1e-6


class Vector(NamedTuple):
    x: float
    y: float


class RingPoint(NamedTuple):
    x: float
    y: float
    type: str | None = None


Piece = list[Vector]  # A line (2 points) or a cubic curve (4 points)
Ring = list[RingPoint]


@dataclass
class Master:
    segments: list[Piece]
    halfWeight: float
    tangents: list[tuple[Vector, Vector]] = field(default_factory=list)


@dataclass
class Join:
    points: list[Ring]  # per master
    replacesStart: bool = False
    replacesEnd: bool = False


# ------------------------------------------------------------------ glyphs


def convertGlyphStrokesToShapes(glyph: VariableGlyph) -> tuple[VariableGlyph, int]:
    """Return the glyph with an outline for each line that has a stroke weight, and
    the number of lines that were converted. Layers that no source uses, such as
    background layers, stay as they are. The input glyph is not modified: without
    any strokes it is returned as is.
    """
    # Layers of sources that interpolate with each other must be done together
    layerGroups = defaultdict(list)
    seenLayerNames = set()
    for source in sorted(glyph.sources, key=lambda source: source.inactive):
        layerName = source.layerName
        if layerName in seenLayerNames or layerName not in glyph.layers:
            continue
        seenLayerNames.add(layerName)
        path = glyph.layers[layerName].glyph.path.asPackedPath()
        # An inactive source doesn't take part in interpolation
        key = (layerName if source.inactive else None, _getPathStructure(path))
        layerGroups[key].append((layerName, path))

    newLayers = {}
    numConverted = 0
    for group in layerGroups.values():
        newPaths, numConvertedInGroup = convertStrokesToShapes(
            [path for _, path in group]
        )
        if numConvertedInGroup:
            numConverted = max(numConverted, numConvertedInGroup)
            for (layerName, _), path in zip(group, newPaths, strict=True):
                layer = glyph.layers[layerName]
                newLayers[layerName] = replace(
                    layer, glyph=replace(layer.glyph, path=path)
                )

    if not newLayers:
        return glyph, 0

    return replace(glyph, layers=glyph.layers | newLayers), numConverted


def _getPathStructure(path: PackedPath) -> tuple:
    return (
        tuple((info.endPoint, info.isClosed) for info in path.contourInfo),
        tuple(
            (
                PointType.ON_CURVE
                if pointType == PointType.ON_CURVE_SMOOTH
                else PointType(pointType)
            )
            for pointType in path.pointTypes
        ),
    )


def convertStrokesToShapes(paths: list[PackedPath]) -> tuple[list[PackedPath], int]:
    """Replace the contours that have a stroke weight with their outlines, in `paths`,
    which must have the same structure. If a contour has a weight in some of the paths
    only, the others use the first one that is found, so that the paths keep
    interpolating.

    Return new paths, and the number of converted contours.
    """
    if not any(
        attrs and attrs.get(STROKE_ATTR)
        for path in paths
        for attrs in path.pointAttributes or ()
    ):
        return paths, 0

    unpackedPaths = [path.unpackedContours() for path in paths]
    newPaths: list[list[dict]] = [[] for _ in paths]
    numConverted = 0

    for contours in zip(*unpackedPaths, strict=True):
        strokes = [getContourStroke(contour) for contour in contours]
        fallbackStroke = next((stroke for stroke in strokes if stroke), None)
        if fallbackStroke is not None:
            results = expandContours(
                contours, [stroke or fallbackStroke for stroke in strokes]
            )
            if results[0]:
                numConverted += 1
                for newPath, result in zip(newPaths, results, strict=True):
                    newPath.extend(result)
                continue
            # Nothing to show for it (a lone point): leave the line alone
        for newPath, contour in zip(newPaths, contours, strict=True):
            newPath.append(contour)

    return [PackedPath.fromUnpackedContours(p) for p in newPaths], numConverted


def normalizeStroke(stroke: Any) -> dict | None:
    try:
        weight = float(stroke["weight"])
    except (KeyError, TypeError, ValueError):
        return None
    if not math.isfinite(weight):
        return None
    cap = stroke.get("cap")
    join = stroke.get("join")
    return dict(
        weight=_clamp(weight, STROKE_WEIGHT_MIN, STROKE_WEIGHT_MAX),
        cap=cap if cap in STROKE_CAPS else DEFAULT_CAP,
        join=join if join in STROKE_JOINS else DEFAULT_JOIN,
    )


def getContourStroke(contour: dict) -> dict | None:
    for point in contour["points"]:
        stroke = point.get("attrs", {}).get(STROKE_ATTR)
        if stroke:
            return normalizeStroke(stroke)
    return None


# --------------------------------------------------------------- expansion


def expandContours(contours, strokes: list[dict]) -> list[list[dict]]:
    """Return a list of closed, unpacked contours for each of `contours`"""
    masters = [
        Master(segments=_getSegments(contour), halfWeight=stroke["weight"] / 2)
        for contour, stroke in zip(contours, strokes, strict=True)
    ]
    isClosed = contours[0]["isClosed"]
    structures = {
        (contour["isClosed"], tuple(len(segment) for segment in master.segments))
        for contour, master in zip(contours, masters, strict=True)
    }
    if len(structures) > 1:
        # These don't interpolate to begin with; do each on its own
        return [
            expandContours([contour], [stroke])[0]
            for contour, stroke in zip(contours, strokes, strict=True)
        ]
    cap, join = strokes[0]["cap"], strokes[0]["join"]

    _dropZeroLengthSegments(masters)

    if not masters[0].segments:
        return [
            (
                [_makeCircle(contour["points"][0], master.halfWeight)]
                if cap == "round" and len(contour["points"]) == 1
                else []
            )
            for contour, master in zip(contours, masters, strict=True)
        ]

    for master in masters:
        master.tangents = [_getEndTangents(segment) for segment in master.segments]

    left = _buildSide(masters, 1, join, isClosed)
    right = _buildSide(masters, -1, join, isClosed)

    if not isClosed:
        rings = []
        for i, master in enumerate(masters):
            start = master.segments[0][0]
            end = master.segments[-1][-1]
            startDirection = _scale(master.tangents[0][0], -1)
            endDirection = master.tangents[-1][1]
            rings.append(
                left[i]
                + _makeCap(end, endDirection, master.halfWeight, cap)
                + right[i][::-1]
                + _makeCap(start, startDirection, master.halfWeight, cap)
            )
        return _finishRings([rings])

    # Closed: the side enclosing the largest area is the outside
    leftIsOuter = abs(_ringArea(left[0])) >= abs(_ringArea(right[0]))
    outer, inner = (left, right) if leftIsOuter else (right, left)
    # If the weight fills up the counter, the inner ring turns inside out
    collapsed = all(
        _ringArea(innerRing) * _ringArea(outerRing) <= 0
        for innerRing, outerRing in zip(inner, outer, strict=True)
    )
    return _finishRings([outer] if collapsed else [outer, inner])


def _finishRings(rings: list[list[Ring]]) -> list[list[dict]]:
    """Round, orient and mark smooth points. `rings`: per ring, per master. The first
    ring will be counter-clockwise, the second one clockwise.
    """
    result: list[list[dict]] = [[] for _ in rings[0]]
    for ringIndex, masterRings in enumerate(rings):
        reverse = (_ringArea(masterRings[0]) > 0) != (ringIndex == 0)
        masterRings = [
            [
                RingPoint(_round(x), _round(y), pointType)
                for x, y, pointType in (reversed(ring) if reverse else ring)
            ]
            for ring in masterRings
        ]

        # Leave out points that landed on their neighbor, if they did in all masters
        numPoints = len(masterRings[0])
        keepIndices = [
            i
            for i in range(numPoints)
            if not all(
                ring[i].type is None and ring[i] == ring[(i + 1) % numPoints]
                for ring in masterRings
            )
        ]
        masterRings = [[ring[i] for i in keepIndices] for ring in masterRings]

        isSmooth = [
            all(_isSmoothPoint(ring, i) for ring in masterRings)
            for i in range(len(keepIndices))
        ]
        for masterIndex, ring in enumerate(masterRings):
            points = []
            for (x, y, pointType), smooth in zip(ring, isSmooth, strict=True):
                point: dict = dict(x=x, y=y)
                if pointType:
                    point["type"] = pointType
                elif smooth:
                    point["smooth"] = True
                points.append(point)
            # Start on an on-curve point
            startIndex = next(
                (i for i, point in enumerate(points) if "type" not in point), 0
            )
            points = points[startIndex:] + points[:startIndex]
            result[masterIndex].append(dict(points=points, isClosed=True))
    return result


def _isSmoothPoint(ring: Ring, index: int) -> bool:
    point = ring[index]
    prev = ring[index - 1]
    next = ring[(index + 1) % len(ring)]
    if point.type or (not prev.type and not next.type):
        return False
    a = _normalize(_sub(point, prev))
    b = _normalize(_sub(next, point))
    return a is not None and b is not None and _dot(a, b) > SMOOTH_COS


# ---------------------------------------------------------------- segments


def _getSegments(contour: dict) -> list[Piece]:
    """Contour -> list of lines (2 points) and cubics (4 points)"""
    isClosed = contour["isClosed"]
    points = contour["points"]
    if not isClosed:
        points = _trimDanglingHandles(points)
    if len(points) < 2:
        return []

    onCurveIndices = [i for i, point in enumerate(points) if not point.get("type")]
    vectors = [Vector(point["x"], point["y"]) for point in points]
    segments: list[Piece] = []

    if not onCurveIndices:
        # A closed curve with quadratic off-curve points only
        return _quadSegments(
            _lerp(vectors[-1], vectors[0], 0.5),
            vectors,
            _lerp(vectors[-1], vectors[0], 0.5),
        )

    numPoints = len(points)
    first = onCurveIndices[0]
    if isClosed:
        order = [(first + i) % numPoints for i in range(numPoints + 1)]
    else:
        order = list(range(numPoints))

    start = vectors[order[0]]
    handles: list[int] = []
    for i in order[1:]:
        if points[i].get("type"):
            handles.append(i)
            continue
        end = vectors[i]
        handleVectors = [vectors[j] for j in handles]
        if not handles:
            segments.append([start, end])
        elif len(handles) == 1 or points[handles[-1]]["type"] == "quad":
            segments.extend(_quadSegments(start, handleVectors, end))
        else:
            # Only the outermost handles count, like in VarPackedPath
            segments.append([start, handleVectors[0], handleVectors[-1], end])
        start = end
        handles = []
    return segments


def _quadSegments(start: Vector, handles: list[Vector], end: Vector) -> list[Piece]:
    segments = []
    for i, handle in enumerate(handles):
        isLast = i == len(handles) - 1
        segmentEnd = end if isLast else _lerp(handle, handles[i + 1], 0.5)
        segments.append(
            [
                start,
                _lerp(start, handle, 2 / 3),
                _lerp(segmentEnd, handle, 2 / 3),
                segmentEnd,
            ]
        )
        start = segmentEnd
    return segments


def _trimDanglingHandles(points: list[dict]) -> list[dict]:
    # While drawing with the pen, an open contour can end in a handle
    start = 0
    end = len(points)
    while start < end and points[start].get("type"):
        start += 1
    while end > start and points[end - 1].get("type"):
        end -= 1
    return points[start:end]


def _dropZeroLengthSegments(masters: list[Master]) -> None:
    keep = [
        any(
            _distance(point, segment[0]) >= EPSILON
            for segment in masterSegments
            for point in segment
        )
        for masterSegments in zip(*(master.segments for master in masters), strict=True)
    ]
    for master in masters:
        master.segments = [s for s, k in zip(master.segments, keep, strict=True) if k]


def _getEndTangents(points: Piece) -> tuple[Vector, Vector]:
    start = _firstDirection(points) or Vector(1, 0)
    end = _firstDirection(points[::-1])
    return start, _scale(end, -1) if end is not None else start


def _firstDirection(points: Piece) -> Vector | None:
    for point in points[1:]:
        direction = _normalize(_sub(point, points[0]))
        if direction is not None:
            return direction
    return None


# ------------------------------------------------------------------- sides


def _buildSide(
    masters: list[Master], side: int, join: str, isClosed: bool
) -> list[Ring]:
    """Offset the whole contour to one side. Returns a list of points per master,
    in the direction of the original contour.
    """
    numSegments = len(masters[0].segments)

    # chains[masterIndex][segmentIndex]: list of pieces
    chains: list[list[list[Piece]]] = [[] for _ in masters]
    for i in range(numSegments):
        for chain, pieces in zip(
            chains, _offsetSegments(masters, i, side), strict=True
        ):
            chain.append(pieces)

    joins: list[Join | None] = [
        (
            None
            if i == numSegments - 1 and not isClosed
            else _makeJoin(masters, chains, i, (i + 1) % numSegments, side, join)
        )
        for i in range(numSegments)
    ]

    result = []
    for m, chain in enumerate(chains):
        points: Ring = []
        for i, pieces in enumerate(chain):
            joinBefore = joins[i - 1]
            joinAfter = joins[i]
            skipStart = joinBefore is not None and joinBefore.replacesStart
            skipEnd = joinAfter is not None and joinAfter.replacesEnd
            for j, piece in enumerate(pieces):
                if j == 0 and not skipStart:
                    points.append(RingPoint(*piece[0]))
                points.extend(RingPoint(*handle, "cubic") for handle in piece[1:-1])
                if j < len(pieces) - 1 or not skipEnd:
                    points.append(RingPoint(*piece[-1]))
            if joinAfter is not None:
                points.extend(joinAfter.points[m])
        result.append(points)
    return result


@dataclass
class _Corner:
    pivot: Vector
    a: Vector
    b: Vector
    d: float
    isSmooth: bool
    isOuter: bool

    def miterPoint(self) -> RingPoint:
        bisector = _add(_leftNormal(self.a), _leftNormal(self.b))
        offset = _scale(bisector, self.d / (1 + _dot(self.a, self.b)))
        return RingPoint(*_add(self.pivot, offset))


def _makeJoin(
    masters: list[Master],
    chains: list[list[list[Piece]]],
    i: int,
    next: int,
    side: int,
    join: str,
) -> Join:
    corners = []
    for master in masters:
        a = master.tangents[i][1]
        b = master.tangents[next][0]
        corners.append(
            _Corner(
                pivot=master.segments[next][0],
                a=a,
                b=b,
                d=master.halfWeight * side,
                isSmooth=_dot(a, b) > SMOOTH_COS,
                isOuter=_cross(a, b) * side < 0,
            )
        )

    def isLine(index):
        return len(masters[0].segments[index]) == 2

    if all(corner.isSmooth for corner in corners):
        return Join(
            points=[[corner.miterPoint()] for corner in corners],
            replacesStart=True,
            replacesEnd=True,
        )

    if all(corner.isOuter for corner in corners):
        # miter length / weight = 1 / sin(angle / 2)
        if join == "miter" and all(
            math.sqrt(2 / max(EPSILON, 1 + _dot(corner.a, corner.b))) <= MITER_LIMIT
            for corner in corners
        ):
            return Join(
                points=[[corner.miterPoint()] for corner in corners],
                replacesEnd=isLine(i),
                replacesStart=isLine(next),
            )
        if join == "round":
            wide = any(_dot(corner.a, corner.b) < -EPSILON for corner in corners)
            return Join(
                points=[
                    _arcPoints(
                        corner.pivot,
                        _scale(_leftNormal(corner.a), corner.d),
                        _scale(_leftNormal(corner.b), corner.d),
                        corner.a,
                        wide,
                    )
                    for corner in corners
                ]
            )
        return Join(points=[[] for _ in corners])

    if not any(corner.isOuter for corner in corners):
        # Trim both pieces to where they meet
        trim = None if i == next else _findTrim(chains, i, next)
        if trim is not None:
            hits, skipBefore, skipAfter = trim
            for chain, (t1, t2, point) in zip(chains, hits, strict=True):
                # What lies between the intersection and the corner goes
                if skipBefore:
                    del chain[i][-skipBefore:]
                del chain[next][:skipAfter]
                before = _splitPiece(chain[i][-1], t1)[0]
                after = _splitPiece(chain[next][0], t2)[1]
                before[-1] = point
                after[0] = point
                chain[i][-1] = before
                chain[next][0] = after
            return Join(points=[[] for _ in corners], replacesStart=True)
        # They don't meet (a segment is shorter than the stroke is wide). Going
        # through the pivot keeps the loop inside the filled area.
        return Join(points=[[RingPoint(*corner.pivot)] for corner in corners])

    # The masters disagree about which way the corner goes
    return Join(
        points=[
            [RingPoint(*_add(corner.pivot, _scale(_leftNormal(corner.a), corner.d)))]
            for corner in corners
        ]
    )


# ----------------------------------------------------------- curve offsets


def _offsetSegments(masters: list[Master], index: int, side: int) -> list[list[Piece]]:
    """Offset segment `index` of all masters; same number of pieces for each"""
    if len(masters[0].segments[index]) == 2:
        result = []
        for master in masters:
            offset = _scale(
                _leftNormal(master.tangents[index][0]), master.halfWeight * side
            )
            result.append([[_add(point, offset) for point in master.segments[index]]])
        return result

    allPieces: list[list[Piece]] = []
    for n in range(1, MAX_SUBDIVISIONS + 1):
        worst = 0.0
        allPieces = []
        for master in masters:
            pieces, error = _offsetCubic(
                master.segments[index],
                master.tangents[index],
                master.halfWeight * side,
                n,
            )
            allPieces.append(pieces)
            worst = max(worst, error)
        if worst <= FIT_TOLERANCE:
            break
    return allPieces


def _offsetCubic(
    points: Piece, tangents: tuple[Vector, Vector], d: float, n: int
) -> tuple[list[Piece], float]:
    startTangent, endTangent = tangents

    def tangentAt(t):
        if t <= 0:
            return startTangent
        elif t >= 1:
            return endTangent
        return _normalize(_cubicDerivative(points, t)) or startTangent

    def offsetAt(t):
        return _add(_cubicPoint(points, t), _scale(_leftNormal(tangentAt(t)), d))

    pieces = []
    maxError = 0.0
    for i in range(n):
        t0 = i / n
        t1 = (i + 1) / n
        samples = [
            offsetAt(t0 + ((t1 - t0) * j) / FIT_SAMPLES) for j in range(FIT_SAMPLES + 1)
        ]
        piece, error = _fitHandles(samples, tangentAt(t0), tangentAt(t1))
        pieces.append(piece)
        maxError = max(maxError, error)
    return pieces, maxError


def _fitHandles(
    samples: list[Vector], startTangent: Vector, endTangent: Vector
) -> tuple[Piece, float]:
    """Least squares fit of a cubic with fixed end points and end tangents, which
    leaves two unknowns: the handle lengths.
    """
    p0 = samples[0]
    p3 = samples[-1]
    u = [0.0]
    for i in range(1, len(samples)):
        u.append(u[-1] + _distance(samples[i], samples[i - 1]))
    length = u[-1]
    if length < EPSILON:
        return [p0, p0, p3, p3], 0
    params = [v / length for v in u]
    best: tuple[Piece, float] | None = None
    tangentDot = -_dot(startTangent, endTangent)
    for _ in range(5):
        aa = ab = bb = ax = bx = 0.0
        for t, sample in zip(params, samples, strict=True):
            s = 1 - t
            b1 = 3 * s * s * t
            b2 = 3 * s * t * t
            base = _add(_scale(p0, s * s * s + b1), _scale(p3, t * t * t + b2))
            rest = _sub(sample, base)
            aa += b1 * b1
            bb += b2 * b2
            ab += b1 * b2 * tangentDot
            ax += b1 * _dot(startTangent, rest)
            bx -= b2 * _dot(endTangent, rest)
        det = aa * bb - ab * ab
        alpha = (ax * bb - bx * ab) / det if det > EPSILON else length / 3
        beta = (aa * bx - ab * ax) / det if det > EPSILON else length / 3
        # Never let a handle flip or run away: that is where the inside of a tight
        # bend folds over itself
        alpha = _clamp(alpha, 0, length)
        beta = _clamp(beta, 0, length)
        points = [
            p0,
            _add(p0, _scale(startTangent, alpha)),
            _add(p3, _scale(endTangent, -beta)),
            p3,
        ]
        # Project the samples on the curve, for the error and the next round
        params = [
            _projectOnCubic(points, sample, t)
            for t, sample in zip(params, samples, strict=True)
        ]
        error = max(
            _distance(_cubicPoint(points, t), sample)
            for t, sample in zip(params, samples, strict=True)
        )
        if best is None or error < best[1]:
            best = points, error
        if error < FIT_TOLERANCE / 10:
            break
    assert best is not None
    return best


def _projectOnCubic(points: Piece, target: Vector, t: float) -> float:
    if t <= 0 or t >= 1:
        return t
    for _ in range(2):
        delta = _sub(_cubicPoint(points, t), target)
        derivative = _cubicDerivative(points, t)
        denominator = _dot(derivative, derivative)
        if denominator < EPSILON:
            break
        t = _clamp(t - _dot(delta, derivative) / denominator, 0, 1)
    return t


# ----------------------------------------------------------- intersections


class _Hit(NamedTuple):
    t1: float
    t2: float
    point: Vector


def _findTrim(
    chains: list[list[list[Piece]]], i: int, next: int
) -> tuple[list[_Hit], int, int] | None:
    """Find where the offsets of two segments meet, starting at the corner. It has
    to be on the same pieces in all masters, to keep them compatible.
    """
    numBefore = len(chains[0][i])
    numAfter = len(chains[0][next])
    for skip in range(numBefore + numAfter - 1):
        for skipBefore in range(skip + 1):
            skipAfter = skip - skipBefore
            if skipBefore >= numBefore or skipAfter >= numAfter:
                continue
            hits = []
            for chain in chains:
                hit = _intersectPieces(
                    chain[i][numBefore - 1 - skipBefore], chain[next][skipAfter]
                )
                if hit is None:
                    break
                hits.append(hit)
            else:
                return hits, skipBefore, skipAfter
    return None


def _intersectPieces(piece1: Piece, piece2: Piece) -> _Hit | None:
    if len(piece1) == 2 and len(piece2) == 2:
        d1 = _sub(piece1[1], piece1[0])
        d2 = _sub(piece2[1], piece2[0])
        denominator = _cross(d1, d2)
        if abs(denominator) < EPSILON:
            return None
        delta = _sub(piece2[0], piece1[0])
        t1 = _cross(delta, d2) / denominator
        t2 = _cross(delta, d1) / denominator
        if not (0 <= t1 <= 1 and 0 <= t2 <= 1):
            return None
        return _Hit(t1, t2, _add(piece1[0], _scale(d1, t1)))

    curve1 = _toCubic(piece1)
    curve2 = _toCubic(piece2)
    candidates = [
        hit
        for t1, t2 in _roughIntersections(curve1, curve2)
        if (hit := _refineIntersection(curve1, curve2, t1, t2)) is not None
    ]
    # The one closest to the corner
    return min(candidates, key=lambda hit: 1 - hit.t1 + hit.t2, default=None)


def _roughIntersections(curve1: Piece, curve2: Piece) -> list[tuple[float, float]]:
    """Intersect the curves as polylines; returns pairs of approximate t values"""
    points1 = [_cubicPoint(curve1, i / FLATTEN_STEPS) for i in range(FLATTEN_STEPS + 1)]
    points2 = [_cubicPoint(curve2, i / FLATTEN_STEPS) for i in range(FLATTEN_STEPS + 1)]
    hits = []
    for i in range(FLATTEN_STEPS):
        p = points1[i]
        dp = _sub(points1[i + 1], p)
        for j in range(FLATTEN_STEPS):
            q = points2[j]
            dq = _sub(points2[j + 1], q)
            denominator = _cross(dp, dq)
            if abs(denominator) < EPSILON:
                continue
            delta = _sub(q, p)
            t1 = _cross(delta, dq) / denominator
            t2 = _cross(delta, dp) / denominator
            if 0 <= t1 <= 1 and 0 <= t2 <= 1:
                hits.append(((i + t1) / FLATTEN_STEPS, (j + t2) / FLATTEN_STEPS))
    return hits


def _refineIntersection(
    curve1: Piece, curve2: Piece, t1: float, t2: float
) -> _Hit | None:
    # A few rounds of Newton turn the approximation into the exact intersection
    for _ in range(8):
        delta = _sub(_cubicPoint(curve2, t2), _cubicPoint(curve1, t1))
        d1 = _cubicDerivative(curve1, t1)
        d2 = _cubicDerivative(curve2, t2)
        denominator = _cross(d1, d2)
        if abs(denominator) < EPSILON:
            return None
        t1 += _cross(delta, d2) / denominator
        t2 += _cross(delta, d1) / denominator
    if not (0 <= t1 <= 1 and 0 <= t2 <= 1):
        return None
    point = _cubicPoint(curve1, t1)
    if _distance(point, _cubicPoint(curve2, t2)) >= 0.01:
        return None
    return _Hit(t1, t2, point)


def _splitPiece(piece: Piece, t: float) -> tuple[Piece, Piece]:
    if len(piece) == 2:
        point = _lerp(piece[0], piece[1], t)
        return [piece[0], point], [point, piece[1]]
    a, b, c, d = piece
    ab = _lerp(a, b, t)
    bc = _lerp(b, c, t)
    cd = _lerp(c, d, t)
    abc = _lerp(ab, bc, t)
    bcd = _lerp(bc, cd, t)
    middle = _lerp(abc, bcd, t)
    return [a, ab, abc, middle], [middle, bcd, cd, d]


def _toCubic(piece: Piece) -> Piece:
    if len(piece) == 4:
        return piece
    a, b = piece
    return [a, _lerp(a, b, 1 / 3), _lerp(a, b, 2 / 3), b]


# ------------------------------------------------------------- caps, joins


def _makeCap(point: Vector, direction: Vector, halfWeight: float, cap: str) -> Ring:
    """The points between the end of the left side and the start of the right"""
    side = _scale(_leftNormal(direction), halfWeight)
    forward = _scale(direction, halfWeight)
    if cap == "square":
        return [
            RingPoint(*_add(point, _add(side, forward))),
            RingPoint(*_add(point, _sub(forward, side))),
        ]
    elif cap == "round":
        opposite = _scale(side, -1)
        return [
            *_arcPoints(point, side, forward, direction, False),
            RingPoint(*_add(point, forward)),
            *_arcPoints(point, forward, opposite, opposite, False),
        ]
    return []


def _arcPoints(
    center: Vector, start: Vector, end: Vector, tangent: Vector, wide: bool
) -> Ring:
    """The points strictly between `start` and `end` on the arc around `center`,
    leaving `start` in the direction of `tangent`. `wide` uses two curves.
    """
    radius = math.hypot(*start)
    direction = _normalize(tangent)
    assert direction is not None
    angle = math.acos(_clamp(_dot(start, end) / (radius * radius), -1, 1))
    if wide:
        sinHalf = math.sin(angle / 2)
        cosHalf = math.cos(angle / 2)
        middle = _add(_scale(start, cosHalf), _scale(direction, radius * sinHalf))
        middleTangent = _add(
            _scale(start, -sinHalf / radius), _scale(direction, cosHalf)
        )
        return [
            *_arcPoints(center, start, middle, direction, False),
            RingPoint(*_add(center, middle)),
            *_arcPoints(center, middle, end, middleTangent, False),
        ]
    handle = (4 / 3) * math.tan(angle / 4) * radius
    endTangent = _add(
        _scale(start, -math.sin(angle) / radius), _scale(direction, math.cos(angle))
    )
    return [
        RingPoint(*_add(center, _add(start, _scale(direction, handle))), "cubic"),
        RingPoint(*_add(center, _sub(end, _scale(endTangent, handle))), "cubic"),
    ]


def _makeCircle(centerPoint: dict, radius: float) -> dict:
    center = Vector(centerPoint["x"], centerPoint["y"])
    directions = [Vector(1, 0), Vector(0, 1), Vector(-1, 0), Vector(0, -1)]
    points: list[dict] = []
    for i, direction in enumerate(directions):
        nextDirection = directions[(i + 1) % 4]
        start = _scale(direction, radius)
        end = _scale(nextDirection, radius)
        x, y = _add(center, start)
        points.append(dict(x=_round(x), y=_round(y), smooth=True))
        for x, y, pointType in _arcPoints(center, start, end, nextDirection, False):
            points.append(dict(x=_round(x), y=_round(y), type=pointType))
    return dict(points=points, isClosed=True)


# -------------------------------------------------------------------- math


def _add(a, b) -> Vector:
    return Vector(a[0] + b[0], a[1] + b[1])


def _sub(a, b) -> Vector:
    return Vector(a[0] - b[0], a[1] - b[1])


def _scale(a, s: float) -> Vector:
    return Vector(a[0] * s, a[1] * s)


def _dot(a, b) -> float:
    return a[0] * b[0] + a[1] * b[1]


def _cross(a, b) -> float:
    return a[0] * b[1] - a[1] * b[0]


def _distance(a, b) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def _lerp(a, b, t: float) -> Vector:
    return Vector(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def _leftNormal(a) -> Vector:
    return Vector(-a[1], a[0])


def _normalize(a) -> Vector | None:
    length = math.hypot(a[0], a[1])
    return None if length < EPSILON else Vector(a[0] / length, a[1] / length)


def _clamp(v, minimum, maximum):
    return min(maximum, max(minimum, v))


def _round(v: float) -> int:
    # The same as Math.round() in JavaScript
    return math.floor(v + 0.5)


def _cubicPoint(points: Piece, t: float) -> Vector:
    a, b, c, d = points
    s = 1 - t
    wa = s * s * s
    wb = 3 * s * s * t
    wc = 3 * s * t * t
    wd = t * t * t
    return Vector(
        wa * a[0] + wb * b[0] + wc * c[0] + wd * d[0],
        wa * a[1] + wb * b[1] + wc * c[1] + wd * d[1],
    )


def _cubicDerivative(points: Piece, t: float) -> Vector:
    a, b, c, d = points
    s = 1 - t
    wa = 3 * s * s
    wb = 6 * s * t
    wc = 3 * t * t
    return Vector(
        wa * (b[0] - a[0]) + wb * (c[0] - b[0]) + wc * (d[0] - c[0]),
        wa * (b[1] - a[1]) + wb * (c[1] - b[1]) + wc * (d[1] - c[1]),
    )


def _ringArea(points: Ring) -> float:
    # Including the handles is good enough to tell direction and size
    area = 0.0
    for i, point in enumerate(points):
        area += _cross(point, points[(i + 1) % len(points)])
    return area / 2
