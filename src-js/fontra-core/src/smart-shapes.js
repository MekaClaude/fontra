/**
 * smart-shapes — shapes that are made from a few settings, and stay adjustable.
 *
 *   polygon   corners, roundness, star depth: rectangle, circle, squircle, star…
 *   bowl      the o: an outside, a counter, and how thick it is at the sides and top
 *   arch      the n, or turned around the u
 *   stem      the I, with or without serifs
 *
 * A shape is ordinary outlines. Its settings are kept with its first point, as a
 * point attribute, so they move along with the contour, are saved in every format,
 * and harm nobody who doesn't know them. Where and how large it is, is read from the
 * outline itself, so a shape can be moved or stretched with any tool. The size that it
 * was made at is kept, too, to tell how much its stems were stretched.
 *
 * Once someone moves a point by hand, the outline no longer is what the settings say.
 * It is then "not intact", and only changes again if they ask for it.
 */
import { ROUND, polygonArea, getCurveSegments, harmonize } from "./curve-harmonizer.js";
import { VarPackedPath } from "./var-path.js";

export const SHAPE_ATTR = "fontra.shape";
const SHAPE_VERSION = 1;

const number = (min, max, defaultValue, more = {}) => ({
  min,
  max,
  defaultValue,
  step: 1,
  ...more,
});

// Percentages are 0 to 100, lengths are font units
const fullness = number(30, 100, 55, { unit: "%" });
const stem = number(1, 1000, 90, { sliderMax: 300 });

export const SHAPE_KINDS = {
  polygon: {
    corners: number(3, 24, 4),
    radius: number(0, 100, 0, { unit: "%" }),
    depth: number(0, 95, 0, { unit: "%" }),
    tension: fullness,
  },
  bowl: {
    stem,
    thin: number(1, 1000, 70, { sliderMax: 300 }),
    tension: fullness,
  },
  arch: {
    stem,
    thin: number(1, 1000, 70, { sliderMax: 300 }),
    join: number(5, 60, 22, { unit: "%" }),
    tension: number(30, 100, 60, { unit: "%" }),
  },
  stem: {
    stem,
    serif: number(0, 500, 0, { sliderMax: 150 }),
    bracket: number(0, 100, 50, { unit: "%" }),
  },
};

// Yes or no settings
export const SHAPE_FLAGS = { polygon: ["even"], bowl: [], arch: ["turned"], stem: [] };

export const SHAPE_PRESETS = {
  rectangle: { kind: "polygon", corners: 4, radius: 0, depth: 0 },
  circle: { kind: "polygon", corners: 4, radius: 100, depth: 0, tension: 55 },
  squircle: { kind: "polygon", corners: 4, radius: 100, depth: 0, tension: 75 },
  pill: { kind: "polygon", corners: 4, radius: 100, depth: 0, tension: 55, even: true },
  polygon: { kind: "polygon", corners: 6, radius: 0, depth: 0 },
  star: { kind: "polygon", corners: 5, radius: 0, depth: 50 },
  bowl: { kind: "bowl" },
  arch: { kind: "arch" },
  stem: { kind: "stem", serif: 0 },
  serif: { kind: "stem", serif: 40 },
};

export function normalizeShape(shape) {
  const kind = Object.hasOwn(SHAPE_KINDS, shape?.kind ?? "") ? shape.kind : "polygon";
  const result = { kind };
  for (const [key, { min, max, defaultValue }] of Object.entries(SHAPE_KINDS[kind])) {
    const value = Number(shape?.[key] ?? defaultValue);
    result[key] = Number.isFinite(value)
      ? Math.round(Math.min(max, Math.max(min, value)))
      : defaultValue;
  }
  for (const key of SHAPE_FLAGS[kind]) {
    if (shape?.[key]) {
      result[key] = true;
    }
  }
  return result;
}

// ----------------------------------------------------------------- generating

/** The contours of a shape that exactly fills `box` ({ xMin, yMin, xMax, yMax }) */
export function makeShapeContours(shape, box) {
  shape = normalizeShape(shape);
  const contours = GENERATORS[shape.kind](shape, box);
  contours.forEach((points, part) => {
    for (const point of points) {
      point.x = Math.round(point.x);
      point.y = Math.round(point.y);
    }
    // The size tells later whether the shape was stretched
    const size = [box.xMax - box.xMin, box.yMax - box.yMin].map(Math.round);
    const data = { version: SHAPE_VERSION, ...shape, size };
    points[0].attrs = { [SHAPE_ATTR]: part ? { ...data, part } : data };
  });
  return contours.map((points) => ({ points, isClosed: true }));
}

const GENERATORS = {
  polygon: makePolygon,
  bowl: makeBowl,
  arch: makeArch,
  stem: makeStem,
};

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** From `a` to `b`, with handles towards `corner`. Without the two ends. */
const curve = (a, corner, b, tension, endTension = tension) => [
  { ...lerp(a, corner, tension), type: "cubic" },
  { ...lerp(b, corner, endTension), type: "cubic" },
];

// Exactly a circle at 55, which is what the slider can show
const getTension = (percent) => (percent === 55 ? ROUND : percent / 100);

function makePolygon({ corners, radius, depth, tension, even }, box) {
  const vertices = [];
  if (corners === 4 && !depth) {
    vertices.push({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 });
  } else {
    const count = depth ? corners * 2 : corners;
    for (let i = 0; i < count; i++) {
      const angle = Math.PI / 2 + (2 * Math.PI * i) / count;
      const size = depth && i % 2 ? 1 - depth / 100 : 1;
      vertices.push({ x: size * Math.cos(angle), y: size * Math.sin(angle) });
    }
  }
  // Round corners make a shape smaller. Make up for that, so that it fills its box.
  let frame = box;
  let points;
  for (let i = 0; i < 8; i++) {
    points = roundCorners(fitToBox(vertices, frame), radius / 100, tension, even);
    const bounds = getBounds(points);
    if (!radius || isSameBox(bounds, box, 0.01)) {
      break;
    }
    frame = {
      xMin: frame.xMin + box.xMin - bounds.xMin,
      yMin: frame.yMin + box.yMin - bounds.yMin,
      xMax: frame.xMax + box.xMax - bounds.xMax,
      yMax: frame.yMax + box.yMax - bounds.yMax,
    };
  }
  return [points];
}

function fitToBox(points, box) {
  const from = {
    xMin: Math.min(...points.map(({ x }) => x)),
    yMin: Math.min(...points.map(({ y }) => y)),
    xMax: Math.max(...points.map(({ x }) => x)),
    yMax: Math.max(...points.map(({ y }) => y)),
  };
  const scaleX = (box.xMax - box.xMin) / (from.xMax - from.xMin);
  const scaleY = (box.yMax - box.yMin) / (from.yMax - from.yMin);
  return points.map(({ x, y }) => ({
    x: box.xMin + (x - from.xMin) * scaleX,
    y: box.yMin + (y - from.yMin) * scaleY,
  }));
}

function roundCorners(vertices, radius, tensionPercent, even) {
  if (!radius) {
    return vertices.map(({ x, y }) => ({ x, y }));
  }
  const tension = getTension(tensionPercent);
  const count = vertices.length;
  const edges = vertices.map((vertex, i) => {
    const next = vertices[(i + 1) % count];
    return Math.hypot(next.x - vertex.x, next.y - vertex.y);
  });
  const points = [];
  vertices.forEach((corner, i) => {
    const before = vertices[(i + count - 1) % count];
    const after = vertices[(i + 1) % count];
    // Half an edge at most, so that two corners meet in the middle
    const edgeIn = edges[(i + count - 1) % count];
    const edgeOut = edges[i];
    const shortest = Math.min(edgeIn, edgeOut);
    const cutIn = (radius / 2) * (even ? shortest / edgeIn : 1);
    const cutOut = (radius / 2) * (even ? shortest / edgeOut : 1);
    const start = lerp(corner, before, cutIn);
    const end = lerp(corner, after, cutOut);
    const last = points.at(-1);
    if (!last || Math.hypot(last.x - start.x, last.y - start.y) > 0.75) {
      points.push({ ...start, smooth: true });
    }
    points.push(...curve(start, corner, end, tension), { ...end, smooth: true });
  });
  const [first, last] = [points[0], points.at(-1)];
  if (Math.hypot(last.x - first.x, last.y - first.y) <= 0.75) {
    points.pop();
  }
  return points;
}

function makeEllipse({ xMin, yMin, xMax, yMax }, tension) {
  const [x, y] = [(xMin + xMax) / 2, (yMin + yMax) / 2];
  const nodes = [
    { x, y: yMin },
    { x: xMax, y },
    { x, y: yMax },
    { x: xMin, y },
  ];
  const corners = [
    { x: xMax, y: yMin },
    { x: xMax, y: yMax },
    { x: xMin, y: yMax },
    { x: xMin, y: yMin },
  ];
  return nodes.flatMap((node, i) => [
    { ...node, smooth: true },
    ...curve(node, corners[i], nodes[(i + 1) % 4], tension),
  ]);
}

function makeBowl({ stem, thin, tension }, box) {
  const [width, height] = [box.xMax - box.xMin, box.yMax - box.yMin];
  const outside = makeEllipse(box, getTension(tension));
  // Without room for a counter, leave a small one: the number of contours is fixed,
  // or the masters of a variable font would not match
  const dx = Math.min(stem, width / 2 - 2);
  const dy = Math.min(thin, height / 2 - 2);
  const counter = {
    xMin: box.xMin + dx,
    yMin: box.yMin + dy,
    xMax: box.xMax - dx,
    yMax: box.yMax - dy,
  };
  // The thicker, the fuller the counter has to be to look like the outside
  const extra = Math.min(0.08, (0.22 * dx) / Math.max(1, width));
  const inside = makeEllipse(counter, Math.min(1, getTension(tension) + extra));
  return [outside, reverse(inside)];
}

/** The other way around, from the same first point */
function reverse(points) {
  return [points[0], ...points.slice(1).reverse()];
}

function makeArch({ stem, thin, join, tension, turned }, box) {
  const { xMin, yMin, xMax, yMax } = box;
  const [width, height] = [xMax - xMin, yMax - yMin];
  const s = Math.min(stem, width / 2 - 2);
  const t = Math.min(thin, height / 2);
  const fullness = getTension(tension);
  const left = xMin + s;
  const right = xMax - s;
  const top = yMax - t;
  const counter = right - left;
  const middle = left + counter * 0.56;
  const outerJoin = yMax - Math.max(4, (height * join) / 100);
  const innerJoin = Math.max(yMin + 1, Math.min(outerJoin - t * 0.85, top - 1));
  const outerSpring = Math.max(
    yMin + 1,
    yMax - Math.min(height * 0.6, (xMax - middle) * 1.15)
  );
  const innerSpring = Math.max(
    yMin + 1,
    top - Math.min(height * 0.55, (right - middle) * 1.35)
  );

  const bottomRight = { x: left, y: yMin };
  const innerStart = { x: left, y: innerJoin };
  const innerTop = { x: middle, y: top, smooth: true };
  const innerEnd = { x: right, y: innerSpring, smooth: true };
  const outerStart = { x: xMax, y: outerSpring, smooth: true };
  const outerTop = { x: middle, y: yMax, smooth: true };
  const outerEnd = { x: left, y: outerJoin };
  const points = [
    { x: xMin, y: yMin },
    bottomRight,
    innerStart,
    ...curve(innerStart, { x: left + counter * 0.08, y: top }, innerTop, fullness),
    innerTop,
    ...curve(innerTop, { x: right, y: top }, innerEnd, Math.min(1, fullness + 0.03)),
    innerEnd,
    { x: right, y: yMin },
    { x: xMax, y: yMin },
    outerStart,
    ...curve(outerStart, { x: xMax, y: yMax }, outerTop, fullness),
    outerTop,
    ...curve(outerTop, { x: left + counter * 0.14, y: yMax }, outerEnd, fullness),
    outerEnd,
    { x: left, y: yMax },
    { x: xMin, y: yMax },
  ];
  smoothCurves(points);
  if (turned) {
    for (const point of points) {
      point.x = xMin + xMax - point.x;
      point.y = yMin + yMax - point.y;
    }
  }
  return [points];
}

/** Let the two halves of the arch run into each other at the top */
function smoothCurves(points) {
  const path = VarPackedPath.fromUnpackedContours([{ points, isClosed: true }]);
  const smooth = harmonize(path, getCurveSegments(path));
  points.forEach((point, i) => {
    const { x, y } = smooth.getPoint(i);
    Object.assign(point, { x, y });
  });
}

function makeStem({ stem, serif, bracket }, box) {
  const { xMin, yMin, xMax, yMax } = box;
  const [width, height] = [xMax - xMin, yMax - yMin];
  if (!serif) {
    return [
      [
        { x: xMin, y: yMin },
        { x: xMax, y: yMin },
        { x: xMax, y: yMax },
        { x: xMin, y: yMax },
      ],
    ];
  }
  const s = Math.min(stem, Math.max(1, width - 4));
  const left = (xMin + xMax - s) / 2;
  const right = left + s;
  const h = Math.min(serif, height / 3);
  const reach = ((right < xMax ? xMax - right : 0) * bracket) / 100;
  const rise = Math.min(reach * 1.2, height / 2 - h - 1);

  // One corner, from the serif to the stem. The other three are mirror images.
  const getCorner = (side, end) => {
    const stemX = side > 0 ? right : left;
    const serifY = end > 0 ? yMax - h : yMin + h;
    const corner = { x: stemX, y: serifY };
    if (!bracket) {
      return [corner];
    }
    const onSerif = { x: stemX + side * reach, y: serifY, smooth: true };
    const onStem = { x: stemX, y: serifY - end * rise, smooth: true };
    return [onSerif, ...curve(onSerif, corner, onStem, 0.6), onStem];
  };
  return [
    [
      { x: xMin, y: yMin },
      { x: xMax, y: yMin },
      { x: xMax, y: yMin + h },
      ...getCorner(1, -1),
      ...getCorner(1, 1).reverse(),
      { x: xMax, y: yMax - h },
      { x: xMax, y: yMax },
      { x: xMin, y: yMax },
      { x: xMin, y: yMax - h },
      ...getCorner(-1, 1),
      ...getCorner(-1, -1).reverse(),
      { x: xMin, y: yMin + h },
    ],
  ];
}

// ------------------------------------------------------------ in an outline

const getBounds = (points) =>
  VarPackedPath.fromUnpackedContours([{ points, isClosed: true }]).getBounds();

const isSameBox = (a, b, margin) =>
  ["xMin", "yMin", "xMax", "yMax"].every((key) => Math.abs(a[key] - b[key]) <= margin);

/**
 * The smart shapes of a path, as { contourIndex, numContours, shape, box, isIntact }.
 * `contourIndices` limits them to the shapes that these contours are part of.
 */
export function getSmartShapes(path, contourIndices = undefined) {
  if (!path.pointAttributes) {
    return [];
  }
  const shapes = [];
  for (let i = 0; i < path.numContours; i++) {
    const contour = path.getUnpackedContour(i);
    const data = getShapeData(contour);
    if (!data || data.part || !contour.isClosed) {
      continue;
    }
    const box = getBounds(contour.points);
    if (!(box.xMax - box.xMin > 1 && box.yMax - box.yMin > 1)) {
      continue;
    }
    const { shape, expected, tolerance } = getExpected(data, box);
    let numContours = 1;
    while (numContours < expected.length && i + numContours < path.numContours) {
      const part = getShapeData(path.getUnpackedContour(i + numContours));
      if (part?.part !== numContours || part.kind !== shape.kind) {
        break;
      }
      numContours++;
    }
    const isIntact =
      numContours === expected.length &&
      expected.every((contour, part) =>
        isSameContour(
          contour.points,
          path.getUnpackedContour(i + part).points,
          tolerance
        )
      );
    shapes.push({ contourIndex: i, numContours, shape, box, isIntact });
  }
  return contourIndices
    ? shapes.filter(({ contourIndex, numContours }) =>
        contourIndices.some((i) => i >= contourIndex && i < contourIndex + numContours)
      )
    : shapes;
}

/**
 * What the shape looks like in `box` if nobody moved its points. Stretching it
 * stretches its stems, too, so those settings change along.
 */
function getExpected(data, box) {
  const shape = normalizeShape(data);
  const size = [box.xMax - box.xMin, box.yMax - box.yMin];
  const oldSize = size.map((length, i) => {
    const old = Number(data.size?.[i]);
    return old > 1 && Math.abs(old - length) > 1 ? old : length;
  });
  const [scaleX, scaleY] = size.map((length, i) => length / oldSize[i]);
  const expected = makeShapeContours(shape, {
    xMin: 0,
    yMin: 0,
    xMax: oldSize[0],
    yMax: oldSize[1],
  });
  for (const point of expected.flatMap(({ points }) => points)) {
    point.x = box.xMin + point.x * scaleX;
    point.y = box.yMin + point.y * scaleY;
  }
  const stretched = { ...shape };
  for (const [name, scale] of Object.entries({
    stem: scaleX,
    thin: scaleY,
    serif: scaleY,
  })) {
    if (shape[name]) {
      stretched[name] = Math.max(1, shape[name] * scale);
    }
  }
  return {
    shape: normalizeShape(stretched),
    expected,
    tolerance: 2 * Math.max(1, scaleX, scaleY),
  };
}

function getShapeData(contour) {
  for (const { attrs } of contour.points) {
    if (attrs?.[SHAPE_ATTR]) {
      return attrs[SHAPE_ATTR];
    }
  }
  return undefined;
}

/** Same points, whatever the starting point and the direction */
function isSameContour(expected, points, tolerance) {
  const count = expected.length;
  if (points.length !== count) {
    return false;
  }
  const isNear = (a, b) =>
    (a.type ?? null) === (b.type ?? null) &&
    Math.abs(a.x - b.x) <= tolerance &&
    Math.abs(a.y - b.y) <= tolerance;
  for (let start = 0; start < count; start++) {
    if (!isNear(expected[0], points[start])) {
      continue;
    }
    for (const direction of [1, -1]) {
      if (
        expected.every((point, i) =>
          isNear(point, points[(start + direction * i + count * 2) % count])
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Change settings of a shape that getSmartShapes() found, in place. Returns the
 * number of contours that it has now.
 */
export function changeSmartShape(
  path,
  { contourIndex, numContours, shape, box },
  changes
) {
  const contours = makeShapeContours({ ...shape, ...changes }, box);
  const oldArea = polygonArea(path.getUnpackedContour(contourIndex).points);
  const isReversed = oldArea < 0 !== polygonArea(contours[0].points) < 0;
  for (let i = 0; i < numContours; i++) {
    path.deleteContour(contourIndex);
  }
  contours.forEach(({ points, isClosed }, i) =>
    path.insertUnpackedContour(contourIndex + i, {
      points: isReversed ? reverse(points) : points,
      isClosed,
    })
  );
  return contours.length;
}

/** Forget the settings: from now on it is an ordinary outline */
export function releaseSmartShape(path, { contourIndex, numContours }) {
  for (let i = contourIndex; i < contourIndex + numContours; i++) {
    const contour = path.getUnpackedContour(i);
    contour.points = contour.points.map(({ attrs, ...point }) => {
      const { [SHAPE_ATTR]: _, ...others } = attrs ?? {};
      return Object.keys(others).length ? { ...point, attrs: others } : point;
    });
    path.deleteContour(i);
    path.insertUnpackedContour(i, contour);
  }
}

/** Settings that do nothing with the current values of the others */
export const isUnusedSetting = (name, shape) =>
  (shape.kind === "polygon" && !shape.radius && ["tension", "even"].includes(name)) ||
  (shape.kind === "stem" && !shape.serif && ["stem", "bracket"].includes(name));
