// What can be on the test page besides the running text: loose texts, glyphs and
// shapes. This module has their data and geometry, and nothing about the font or the
// screen. Everything is in points, with y going down from the top of the page.
import { makeShapeContours, SHAPE_PRESETS } from "@fontra/core/smart-shapes.js";
import { VarPackedPath } from "@fontra/core/var-path.js";

// Outlines are in whole hundredths of a point, and y goes up in them, as in glyphs
export const OUTLINE_UNITS = 100;
export const MIN_SIZE = 2;

const ARROW_HEAD = 4; // Times the weight of the line

const PLACED = { x: 0, y: 0, rotation: 0 };

// `color` and, for a text, `height` are left out for an automatic one
export const OBJECT_DEFAULTS = {
  // `x` and `y` are the top left corner
  text: {
    ...PLACED,
    text: "",
    width: 200,
    size: 18,
    lineHeight: 1.3,
    tracking: 0,
    align: "left",
    columns: 1,
    location: {},
  },
  // `x` and `y` are the origin of the glyph, so that it stays in place when it changes
  glyph: { ...PLACED, glyph: "", size: 200, location: {} },
  // `shape` has the settings for makeShapeContours()
  shape: { ...PLACED, shape: {}, width: 100, height: 100, outline: 0 },
  // `x` and `y` are the left end, before it was rotated
  line: { ...PLACED, width: 100, weight: 1, arrow: false },
  // A shape or glyph with points that someone moved
  path: { ...PLACED, contours: [], width: 100, height: 100, outline: 0 },
};

// What people can add, apart from a text and a glyph
export const NEW_SHAPES = {
  rectangle: { type: "shape", shape: SHAPE_PRESETS.rectangle },
  ellipse: { type: "shape", shape: SHAPE_PRESETS.circle },
  polygon: { type: "shape", shape: { ...SHAPE_PRESETS.polygon, corners: 3 } },
  star: { type: "shape", shape: SHAPE_PRESETS.star },
  line: { type: "line" },
  arrow: { type: "line", arrow: true, weight: 3 },
};

const isObject = (value) => !!value && typeof value === "object";
const isSame = (a, b) =>
  a === b || (isObject(a) && isObject(b) && JSON.stringify(a) === JSON.stringify(b));

// Objects of a type that we don't know are kept, but not shown
export function completeObjects(objects) {
  return Object.fromEntries(
    Object.entries(isObject(objects) ? objects : {})
      .filter(([, object]) => Object.hasOwn(OBJECT_DEFAULTS, object?.type ?? ""))
      .map(([id, object]) => [id, { ...OBJECT_DEFAULTS[object.type], ...object }])
  );
}

export function packObjects(objects) {
  return Object.fromEntries(
    Object.entries(objects ?? {})
      .filter(([, object]) => isObject(object))
      .map(([id, object]) => [
        id,
        Object.fromEntries(
          Object.entries(object).filter(
            ([key, value]) =>
              value != null && !isSame(value, OBJECT_DEFAULTS[object.type]?.[key])
          )
        ),
      ])
  );
}

// From back to front. Everything that `order` doesn't have is in front.
export function completeOrder(order, ids) {
  const known = (Array.isArray(order) ? order : []).filter((id) => ids.includes(id));
  return [...new Set([...known, ...ids])];
}

export function makeId(taken) {
  for (;;) {
    const id = Math.random().toString(36).slice(2, 8);
    if (id.length === 6 && !(id in taken)) {
      return id;
    }
  }
}

export const round = (value) => Math.round(value * 100) / 100;

// === Frames ===

// A frame is a box with a rotation in degrees, clockwise, around its center. A text
// turns around its top left corner instead, because its height changes with its words.
// `info` has the height of a text, or the bounds of a glyph in ems, with y going up.
export function getFrame(item, info) {
  const { x, y, rotation } = item;
  switch (item.type) {
    case "glyph": {
      const { xMin, yMin, xMax, yMax } = info.bounds;
      return {
        x: x + xMin * item.size,
        y: y - yMax * item.size,
        width: (xMax - xMin) * item.size,
        height: (yMax - yMin) * item.size,
        rotation,
      };
    }
    case "line": {
      const height = item.weight * (item.arrow ? ARROW_HEAD : 1);
      return { x, y: y - height / 2, width: item.width, height, rotation };
    }
    case "text": {
      const height = item.height ?? info.height;
      return { x, y, width: item.width, height, rotation, isText: true };
    }
  }
  return { x, y, width: item.width, height: item.height, rotation };
}

export const getCenter = ({ x, y, width, height }) => ({
  x: x + width / 2,
  y: y + height / 2,
});

const getPivot = (frame) =>
  frame.isText ? { x: frame.x, y: frame.y } : getCenter(frame);

export function rotatePoint({ x, y }, degrees, center = { x: 0, y: 0 }) {
  const angle = (degrees * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const [dx, dy] = [x - center.x, y - center.y];
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

// From the page to the frame, as if it isn't rotated, and back
export const toFrame = (frame, point) =>
  rotatePoint(point, -(frame.rotation ?? 0), getPivot(frame));
export const fromFrame = (frame, point) =>
  rotatePoint(point, frame.rotation ?? 0, getPivot(frame));

// The frame with another size or rotation, and its center at this point of the page
export function placeFrame(frame, center, changes) {
  const placed = { ...frame, ...changes };
  const half = { x: -placed.width / 2, y: -placed.height / 2 };
  const { x, y } = frame.isText ? rotatePoint(half, placed.rotation) : half;
  return { ...placed, x: center.x + x, y: center.y + y };
}

export function getCorners(frame) {
  const { x, y, width, height } = frame;
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ].map((point) => fromFrame(frame, point));
}

// The upright box around frames
export function getBox(frames) {
  const corners = frames.flatMap(getCorners);
  const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function isInFrame(frame, point, margin = 0) {
  const { x, y } = toFrame(frame, point);
  return (
    x >= frame.x - margin &&
    y >= frame.y - margin &&
    x <= frame.x + frame.width + margin &&
    y <= frame.y + frame.height + margin
  );
}

// === Resize ===

// Which sides can be dragged: -1, 0 or 1 for left to right, and for top to bottom
export function getHandles(item) {
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const sides = [
    [-1, 0],
    [1, 0],
  ];
  switch (item.type) {
    case "glyph":
      return corners;
    case "line":
      return sides;
    case "text":
      return [...corners, ...sides, [0, 1]];
  }
  return [...corners, ...sides, [0, -1], [0, 1]];
}

// The frame after a handle was dragged to this point of the page. The other side
// stays where it is, or the center with `fromCenter`.
export function resizeFrame(frame, [hx, hy], point, { keepRatio, fromCenter } = {}) {
  const local = toFrame(frame, point);
  const center = getCenter(frame);
  const factor = fromCenter ? 2 : 1;
  const anchor = fromCenter
    ? center
    : { x: center.x - (hx * frame.width) / 2, y: center.y - (hy * frame.height) / 2 };
  let width = hx ? Math.max(MIN_SIZE, hx * (local.x - anchor.x) * factor) : frame.width;
  let height = hy
    ? Math.max(MIN_SIZE, hy * (local.y - anchor.y) * factor)
    : frame.height;
  if (keepRatio && frame.width && frame.height) {
    const scales = [hx && width / frame.width, hy && height / frame.height];
    const scale = Math.max(...scales);
    [width, height] = [frame.width * scale, frame.height * scale];
  }
  // The anchor and its rotation don't change, the center does
  const fixed = fromFrame(frame, anchor);
  const offset = fromCenter
    ? { x: 0, y: 0 }
    : rotatePoint({ x: (hx * width) / 2, y: (hy * height) / 2 }, frame.rotation);
  const newCenter = { x: fixed.x + offset.x, y: fixed.y + offset.y };
  return placeFrame(frame, newCenter, { width, height });
}

// What changes in an item when its frame does. `handle` is the one that was dragged.
export function fitToFrame(item, oldFrame, frame, handle = [1, 1]) {
  const place = { x: round(frame.x), y: round(frame.y) };
  const size = { width: round(frame.width), height: round(frame.height) };
  switch (item.type) {
    case "glyph": {
      const scale = frame.height / oldFrame.height || 1;
      return {
        size: round(item.size * scale),
        x: round(frame.x + (item.x - oldFrame.x) * scale),
        y: round(frame.y + (item.y - oldFrame.y) * scale),
      };
    }
    case "line":
      return { x: place.x, y: round(frame.y + frame.height / 2), width: size.width };
    case "text": {
      const [hx, hy] = handle;
      if (hx && hy) {
        const scale = frame.width / oldFrame.width || 1;
        return {
          ...place,
          width: size.width,
          size: round(Math.max(1, item.size * scale)),
          ...(item.height ? { height: round(item.height * scale) } : {}),
        };
      }
      return hy ? { ...place, height: size.height } : { ...place, width: size.width };
    }
    case "path": {
      const [scaleX, scaleY] = [
        frame.width / oldFrame.width,
        frame.height / oldFrame.height,
      ].map((scale) => (Number.isFinite(scale) ? scale : 1));
      return {
        ...place,
        ...size,
        contours: mapPoints(item.contours, ({ x, y }) => ({
          x: x * scaleX,
          y: y * scaleY,
        })),
      };
    }
  }
  return { ...place, ...size };
}

export function rotateItem(item, frame, degrees) {
  const rotation = normalizeAngle(degrees);
  const center = fromFrame(frame, getCenter(frame));
  const { x, y } = fitToFrame(
    item,
    frame,
    placeFrame(frame, center, { rotation }),
    [1, 0]
  );
  return { x, y, rotation };
}

// An end of a line goes to this point, the other end stays
export function moveLineEnd(item, isEnd, point, snapAngle) {
  const frame = getFrame(item);
  const middle = frame.y + frame.height / 2;
  const fixed = fromFrame(frame, {
    x: isEnd ? frame.x : frame.x + frame.width,
    y: middle,
  });
  const [from, to] = isEnd ? [fixed, point] : [point, fixed];
  let width = Math.max(MIN_SIZE, Math.hypot(to.x - from.x, to.y - from.y));
  let rotation = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  if (snapAngle) {
    rotation = Math.round(rotation / 15) * 15;
  }
  const half = rotatePoint({ x: width / 2, y: 0 }, rotation);
  const sign = isEnd ? 1 : -1;
  const center = { x: fixed.x + sign * half.x, y: fixed.y + sign * half.y };
  return {
    x: round(center.x - width / 2),
    y: round(center.y),
    width: round(width),
    rotation: normalizeAngle(rotation),
  };
}

// From -180 to 180, without the last one
export function normalizeAngle(degrees) {
  const angle = (((degrees + 180) % 360) + 360) % 360;
  return Math.round((angle - 180) * 10) / 10;
}

// === Snapping ===

// Lines that `box` can snap to, from the page, its margins and other boxes
export function getSnapLines({ width, height }, margin, boxes) {
  const lines = { x: [0, margin, width / 2, width - margin, width] };
  lines.y = [0, margin, height / 2, height - margin, height];
  for (const box of boxes) {
    lines.x.push(box.x, box.x + box.width / 2, box.x + box.width);
    lines.y.push(box.y, box.y + box.height / 2, box.y + box.height);
  }
  return lines;
}

// How far the nearest of `values` is from a line. Returns { delta, line }
export function snapValues(values, lines, tolerance) {
  let best = { delta: 0, line: undefined, distance: tolerance };
  for (const value of values) {
    for (const line of lines) {
      const distance = Math.abs(line - value);
      if (distance < best.distance) {
        best = { delta: line - value, line, distance };
      }
    }
  }
  return best;
}

export function snapBox({ x, y, width, height }, lines, tolerance) {
  const horizontal = snapValues([x, x + width / 2, x + width], lines.x, tolerance);
  const vertical = snapValues([y, y + height / 2, y + height], lines.y, tolerance);
  return {
    dx: horizontal.delta,
    dy: vertical.delta,
    guides: { x: horizontal.line, y: vertical.line },
  };
}

// === Arrange ===

// How far each box has to move. One box goes to an edge of `area`, more go to each other.
export function alignBoxes(boxes, side, area) {
  const all = boxes.length > 1 ? getBox(boxes) : area;
  return boxes.map((box) => {
    switch (side) {
      case "left":
        return { dx: all.x - box.x, dy: 0 };
      case "center":
        return { dx: all.x + all.width / 2 - box.x - box.width / 2, dy: 0 };
      case "right":
        return { dx: all.x + all.width - box.x - box.width, dy: 0 };
      case "top":
        return { dx: 0, dy: all.y - box.y };
      case "middle":
        return { dx: 0, dy: all.y + all.height / 2 - box.y - box.height / 2 };
    }
    return { dx: 0, dy: all.y + all.height - box.y - box.height };
  });
}

// The same space between all of them. The first and last stay. `axis` is "x" or "y".
export function distributeBoxes(boxes, axis) {
  const size = axis === "x" ? "width" : "height";
  const sorted = [...boxes.keys()].sort(
    (a, b) => boxes[a][axis] + boxes[a][size] / 2 - boxes[b][axis] - boxes[b][size] / 2
  );
  const [first, last] = [boxes[sorted[0]], boxes[sorted.at(-1)]];
  const total = boxes.reduce((sum, box) => sum + box[size], 0);
  const gap =
    (last[axis] + last[size] - first[axis] - total) / Math.max(1, boxes.length - 1);
  const moves = [];
  let position = first[axis];
  for (const i of sorted) {
    const delta = position - boxes[i][axis];
    moves[i] = axis === "x" ? { dx: delta, dy: 0 } : { dx: 0, dy: delta };
    position += boxes[i][size] + gap;
  }
  return moves;
}

// `step` is 1 for one forward, -1 for one back, Infinity and -Infinity for all the way
export function reorder(order, ids, step) {
  const moving = order.filter((id) => ids.has(id));
  const rest = order.filter((id) => !ids.has(id));
  if (!Number.isFinite(step)) {
    return step > 0 ? [...rest, ...moving] : [...moving, ...rest];
  }
  const edge =
    step > 0
      ? order.findLastIndex((id) => ids.has(id)) + 1
      : order.findIndex((id) => ids.has(id)) - 1;
  // How many of the others come before them
  const before = order.slice(0, Math.max(0, edge)).filter((id) => !ids.has(id)).length;
  const index = step > 0 ? Math.min(rest.length, before + 1) : before;
  return [...rest.slice(0, index), ...moving, ...rest.slice(index)];
}

// Another size of the page: everything keeps its place, and its size in proportion.
// That is the same after going back.
export function scaleItem(item, frame, from, to) {
  const scale = Math.sqrt((to.width * to.height) / (from.width * from.height));
  const center = fromFrame(frame, getCenter(frame));
  const placed = placeFrame(
    frame,
    { x: (center.x / from.width) * to.width, y: (center.y / from.height) * to.height },
    { width: frame.width * scale, height: frame.height * scale }
  );
  const changes = fitToFrame(item, frame, placed);
  for (const key of ["outline", "weight"]) {
    if (item[key]) {
      changes[key] = round(item[key] * scale);
    }
  }
  return changes;
}

// === Outlines ===

const mapPoints = (contours, func) =>
  contours.map(({ points, isClosed }) => ({
    points: points.map((point) => {
      const { x, y } = func(point);
      // Nothing else: no attributes, and never a null
      const result = { x: Math.round(x), y: Math.round(y) };
      if (point.type) {
        result.type = point.type;
      }
      if (point.smooth) {
        result.smooth = true;
      }
      return result;
    }),
    isClosed: !!isClosed,
  }));

// The contours of a shape, line or path. Its origin is the bottom left of its frame.
export function getContours(item) {
  const frame = getFrame(item);
  const width = Math.round(frame.width * OUTLINE_UNITS);
  const height = Math.round(frame.height * OUTLINE_UNITS);
  if (item.type === "path") {
    return item.contours;
  }
  const makePolygon = (points) => ({
    points: points.map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) })),
    isClosed: true,
  });
  if (item.type === "line") {
    const middle = height / 2;
    const half = (item.weight * OUTLINE_UNITS) / 2;
    const head = item.arrow ? Math.min(height, width) : 0;
    const neck = width - head;
    return item.arrow
      ? [
          makePolygon([
            [0, middle - half],
            [neck, middle - half],
            [neck, 0],
            [width, middle],
            [neck, height],
            [neck, middle + half],
            [0, middle + half],
          ]),
        ]
      : [
          makePolygon([
            [0, 0],
            [width, 0],
            [width, height],
            [0, height],
          ]),
        ];
  }
  const contours = makeShapeContours(item.shape, {
    xMin: 0,
    yMin: 0,
    xMax: Math.max(1, width),
    yMax: Math.max(1, height),
  });
  return mapPoints(contours, (point) => point);
}

// Make a path of an outline: of a glyph, or of another path after points were moved.
// `scale` is in points for each unit of the outline. `origin` is where the zero point
// of the outline is in the frame, as if the frame isn't rotated. `others` are more
// properties of the item.
export function makePathItem(outline, { scale, origin, frame, ...others }) {
  const bounds = outline.getBounds();
  if (!bounds) {
    return undefined;
  }
  const box = {
    x: origin.x + bounds.xMin * scale,
    y: origin.y - bounds.yMax * scale,
    width: Math.max((bounds.xMax - bounds.xMin) * scale, 0.01),
    height: Math.max((bounds.yMax - bounds.yMin) * scale, 0.01),
  };
  // It turns around its own center from now on
  const center = fromFrame(frame, getCenter(box));
  const units = scale * OUTLINE_UNITS;
  return {
    ...others,
    type: "path",
    x: round(center.x - box.width / 2),
    y: round(center.y - box.height / 2),
    width: round(box.width),
    height: round(box.height),
    rotation: frame.rotation,
    contours: mapPoints(outline.unpackedContours(), ({ x, y }) => ({
      x: (x - bounds.xMin) * units,
      y: (y - bounds.yMin) * units,
    })),
  };
}

export const makeOutline = (item) =>
  VarPackedPath.fromUnpackedContours(getContours(item));

// === Matrices: [a, b, c, d, e, f], as for a canvas ===

// For something at `x` and `y` in the frame, with y going up in it
export function makeMatrix(frame, x, y, scale) {
  const angle = (frame.rotation * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const place = frame.rotation ? fromFrame(frame, { x, y }) : { x, y };
  return [scale * cos, scale * sin, scale * sin, -scale * cos, place.x, place.y];
}

// From the page to what was drawn with this matrix
export function invertPoint([a, b, c, d, e, f], { x, y }) {
  const det = a * d - b * c;
  const [dx, dy] = [x - e, y - f];
  return { x: (d * dx - c * dy) / det, y: (a * dy - b * dx) / det };
}

export const applyMatrix = ([a, b, c, d, e, f], { x, y }) => ({
  x: a * x + c * y + e,
  y: b * x + d * y + f,
});
