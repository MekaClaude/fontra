"""Pictures of glyphs, so that an agent can look at what it draws.

Uses only what Fontra already needs: skia-pathops merges the overlapping
contours the way an exported font fills them, Pillow paints them.
"""

from __future__ import annotations

import io

import pathops
from fontTools.pens.basePen import BasePen
from fontTools.pens.pointPen import PointToSegmentPen
from fontra.core.path import PackedPath
from fontra.core.strokeexpand import convertStrokesToShapes
from PIL import Image, ImageDraw, ImageFont

SUPERSAMPLE = 3
CURVE_STEPS = 14
MARGIN = 24
LABEL_HEIGHT = 18
MAX_WIDTH = 1600
MAX_HEIGHT = 2000
INK = 0
PAPER = 255


class _FlattenPen(BasePen):
    """Collect the contours as polygons."""

    def __init__(self):
        super().__init__(None)
        self.contours: list[list[tuple[float, float]]] = []

    def _moveTo(self, pt):
        self.contours.append([pt])

    def _lineTo(self, pt):
        self.contours[-1].append(pt)

    def _curveToOne(self, pt1, pt2, pt3):
        x0, y0 = self._getCurrentPoint()
        for i in range(1, CURVE_STEPS + 1):
            t = i / CURVE_STEPS
            u = 1 - t
            a, b, c, d = u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t
            self.contours[-1].append(
                (
                    a * x0 + b * pt1[0] + c * pt2[0] + d * pt3[0],
                    a * y0 + b * pt1[1] + c * pt2[1] + d * pt3[1],
                )
            )

    def _closePath(self):
        pass

    def _endPath(self):
        pass


def splitPath(path: PackedPath) -> tuple[list[dict], list[dict]]:
    """Return the (closed, open) contours. Lines that have a stroke weight become
    the shapes that an export makes of them, so they count as closed."""
    [path], _ = convertStrokesToShapes([path.asPackedPath()])
    contours = path.unpackedContours()
    return (
        [c for c in contours if c["isClosed"]],
        [c for c in contours if not c["isClosed"]],
    )


def filledPath(path: PackedPath) -> pathops.Path:
    """The filled area as one path without overlaps (non-zero winding, as in fonts)"""
    closed, _ = splitPath(path)
    result = pathops.Path()
    PackedPath.fromUnpackedContours(closed).drawPoints(
        PointToSegmentPen(result.getPen(glyphSet=None))
    )
    try:
        result.simplify(fix_winding=True)
    except pathops.PathOpsError:
        pass
    return result


def polygons(path: pathops.Path) -> list[list[tuple[float, float]]]:
    pen = _FlattenPen()
    path.draw(pen)
    return [c for c in pen.contours if len(c) > 2]


def inkBounds(path: PackedPath) -> tuple[float, float, float, float] | None:
    """(xMin, yMin, xMax, yMax) of what is really drawn, not of the handles"""
    closed, _ = splitPath(path)
    points = [pt for contour in polygons(_drawn(closed)) for pt in contour]
    if not points:
        return None
    xs, ys = zip(*points)
    return (min(xs), min(ys), max(xs), max(ys))


def _drawn(contours: list[dict]) -> pathops.Path:
    result = pathops.Path()
    PackedPath.fromUnpackedContours(contours).drawPoints(
        PointToSegmentPen(result.getPen(glyphSet=None))
    )
    return result


def cuts(path: PackedPath, at: float, horizontal: bool) -> list[list[float]]:
    """Where a straight line crosses ink: [[start, end], ...]"""
    crossings = []
    for contour in polygons(filledPath(path)):
        for (x0, y0), (x1, y1) in zip(contour, contour[1:] + contour[:1]):
            if not horizontal:
                x0, y0, x1, y1 = y0, x0, y1, x1
            if (y0 <= at) != (y1 <= at):
                crossings.append(x0 + (at - y0) * (x1 - x0) / (y1 - y0))
    crossings.sort()
    return [[round(a, 1), round(b, 1)] for a, b in zip(crossings[::2], crossings[1::2])]


def _signedArea(points) -> float:
    return sum(
        x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1])
    )


def drawRows(
    rows: list[dict], size: float | None = None, points: bool = False
) -> bytes:
    """Draw rows of glyphs and return a PNG.

    Each row is `{"label": str, "lines": {name: y}, "ascender": y, "descender": y,
    "glyphs": [...]}` and each glyph `{"name", "path", "x", "advance"}`, where
    `path` is None for a glyph that does not exist and `x` includes the kerning.
    Sizes are in thousandths of the em.
    """
    widest = max((_rowWidth(row["glyphs"]) for row in rows), default=0) or 1000
    if size is None:
        size = min(700 if points else 320, 1000 * (MAX_WIDTH - 2 * MARGIN) / widest)
        size = max(size, 90)
    scale = size / 1000
    rows = [
        {**row, "glyphs": line}
        for row in rows
        for line in _wrap(row["glyphs"], (MAX_WIDTH - 2 * MARGIN) / scale)
    ]
    heights = [(row["ascender"] - row["descender"]) for row in rows]
    total = sum(h * scale + LABEL_HEIGHT for h in heights) + 2 * MARGIN
    if total > MAX_HEIGHT:
        scale *= max(0.1, (MAX_HEIGHT - 2 * MARGIN - len(rows) * LABEL_HEIGHT)) / (
            total - 2 * MARGIN - len(rows) * LABEL_HEIGHT
        )
    width = int(max(_rowWidth(row["glyphs"]) for row in rows) * scale + 2 * MARGIN)
    width = min(MAX_WIDTH + 2 * MARGIN, max(width, 260))
    height = int(sum(h * scale + LABEL_HEIGHT for h in heights) + 2 * MARGIN)

    s = SUPERSAMPLE
    big = Image.new("L", (width * s, height * s), PAPER)
    overlay: list = []  # labels and points: drawn on the final size, so they stay sharp
    y = float(MARGIN)
    for row, rowHeight in zip(rows, heights):
        overlay.append(("label", MARGIN, y, row["label"]))
        baseline = y + LABEL_HEIGHT + row["ascender"] * scale
        glyphs = row["glyphs"]
        if glyphs:
            x0 = MARGIN - glyphs[0]["x"] * scale
            for name, value in row["lines"].items():
                overlay.append(("line", baseline - value * scale, name))
            for glyph in glyphs:
                gx = x0 + glyph["x"] * scale
                overlay.append(
                    ("side", gx, gx + glyph["advance"] * scale, baseline, scale, row)
                )
                if glyph["path"] is None:
                    overlay.append(("missing", gx, baseline, glyph, scale))
                    continue
                _paint(big, glyph["path"], gx * s, baseline * s, scale * s)
                overlay.append(("open", gx, baseline, scale, glyph["path"]))
                if points:
                    overlay.append(("points", gx, baseline, scale, glyph["path"]))
        y += rowHeight * scale + LABEL_HEIGHT

    image = big.resize((width, height), Image.Resampling.LANCZOS).convert("RGB")
    if points:
        # Lighter shapes, so that the points stand out
        image = Image.blend(image, Image.new("RGB", image.size, "white"), 0.72)
    _drawOverlay(image, overlay)
    out = io.BytesIO()
    image.save(out, "PNG", compress_level=6)
    return out.getvalue()


def _rowWidth(glyphs) -> float:
    if not glyphs:
        return 0
    return glyphs[-1]["x"] + max(glyphs[-1]["advance"], 0) - glyphs[0]["x"]


def _wrap(glyphs, maxWidth):
    lines: list[list] = [[]]
    for glyph in glyphs:
        line = lines[-1]
        if line and glyph["x"] + glyph["advance"] - line[0]["x"] > maxWidth + 1:
            line = []
            lines.append(line)
        line.append(glyph)
    return lines


def _paint(image, path, x, y, scale) -> None:
    shapes = polygons(filledPath(path))
    if not shapes:
        return
    shapes = [
        [(x + px * scale, y - py * scale) for px, py in shape] for shape in shapes
    ]
    left = int(min(px for shape in shapes for px, _ in shape)) - 1
    top = int(min(py for shape in shapes for _, py in shape)) - 1
    right = int(max(px for shape in shapes for px, _ in shape)) + 2
    bottom = int(max(py for shape in shapes for _, py in shape)) + 2
    left, top = max(left, -image.width), max(top, -image.height)
    right, bottom = min(right, 2 * image.width), min(bottom, 2 * image.height)
    if right <= left or bottom <= top:
        return
    mask = Image.new("1", (right - left, bottom - top), 0)
    draw = ImageDraw.Draw(mask)
    # Large to small, so that a counter is cut out before what is inside it
    outerSign = None
    for shape in sorted(shapes, key=lambda shape: -abs(_signedArea(shape))):
        area = _signedArea(shape)
        if not area:
            continue
        if outerSign is None:
            outerSign = area > 0
        fill = 1 if (area > 0) == outerSign else 0
        draw.polygon([(px - left, py - top) for px, py in shape], fill=fill)
    image.paste(INK, (left, top), mask)


def _drawOverlay(image, overlay) -> None:
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(13)
    small = ImageFont.load_default(11)
    guide = "#7db4e6"
    for kind, *args in overlay:
        if kind == "label":
            x, y, text = args
            draw.text((x, y), text, fill="#c0392b", font=font)
        elif kind == "line":
            y, name = args
            for x in range(0, image.width, 8):
                draw.line([(x, y), (x + 2, y)], fill=guide)
        elif kind == "side":
            left, right, baseline, scale, row = args
            for x in (left, right):
                draw.line([(x, baseline + 3), (x, baseline + 10)], fill=guide)
        elif kind == "missing":
            x, baseline, glyph, scale = args
            draw.rectangle(
                [
                    x + 2,
                    baseline - 600 * scale,
                    x + glyph["advance"] * scale - 2,
                    baseline,
                ],
                outline="#c0392b",
            )
            draw.text((x + 5, baseline - 16), glyph["name"], fill="#c0392b", font=small)
        elif kind == "open":
            x, baseline, scale, path = args
            _, openContours = splitPath(path)
            for contour in polygonsOfOpen(openContours):
                draw.line(
                    [(x + px * scale, baseline - py * scale) for px, py in contour],
                    fill="#e67e22",
                    width=2,
                )
        elif kind == "points":
            _drawPoints(draw, small, *args)


def polygonsOfOpen(contours: list[dict]):
    pen = _FlattenPen()
    PackedPath.fromUnpackedContours(contours).drawPoints(PointToSegmentPen(pen))
    return [c for c in pen.contours if len(c) > 1]


def _drawPoints(draw, font, x, baseline, scale, path) -> None:
    for contour in path.asPackedPath().unpackedContours():
        points = contour["points"]
        where = [(x + p["x"] * scale, baseline - p["y"] * scale) for p in points]
        for i, point in enumerate(points):
            if point.get("type") and (contour["isClosed"] or 0 < i < len(points) - 1):
                # a handle: connect it to the on-curve point next to it
                for j in (i - 1, (i + 1) % len(points)):
                    if not points[j].get("type"):
                        draw.line([where[i], where[j]], fill="#9b59b6")
        for point, (px, py) in zip(points, where):
            if point.get("type"):
                draw.ellipse([px - 3, py - 3, px + 3, py + 3], outline="#9b59b6")
            else:
                draw.rectangle([px - 3, py - 3, px + 3, py + 3], fill="#2471a3")
                text = f"{point['x']:g},{point['y']:g}"
                draw.text((px + 5, py - 13), text, fill="#1b2631", font=font)
