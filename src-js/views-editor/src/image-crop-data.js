import { decomposedToTransform, Transform } from "@fontra/core/transform.js";
import { round } from "@fontra/core/utils.ts";

// Source images and their crops: the data, and the geometry. No DOM here, so that it
// can be tested.
//
// Source images are the scans and sketches that letters are drawn from. The pictures
// themselves are stored next to the font and are never changed. Everything that is done
// with them is in the custom data of the font:
//
//   "fontra.sourceImages": {
//     version: 1,
//     images: [
//       {
//         id,             the identifier of the picture
//         name, width, height,
//         adjustments: { turns, straighten, brightness, contrast, blackAndWhite,
//                        threshold, invert },
//         crops: [{ id, name, shape, glyphs }],
//       },
//     ],
//   }
//
// `name` of a crop is the letter or the glyph that it is for, `glyphs` lists the glyphs
// that it was put into. Values that are not set are left out: null can't be stored.
//
// A shape is in pixels of the original picture, with y going down:
//
//   { type: "rectangle" | "ellipse", x, y, width, height, angle }
//       x and y are the center, angle is in degrees, clockwise
//   { type: "path", points: [{ x, y, inX, inY, outX, outY }] }
//       a closed path, with the handles relative to their point
//
// There are three spaces:
//   image    pixels of the original
//   page     the same size, but turned upright, with the center of the image at 0, 0
//   picture  pixels of a finished crop, with 0, 0 at its top left

export const SOURCE_IMAGES_KEY = "fontra.sourceImages";
export const CROP_LINK_KEY = "fontra.imageCrop";
export const DATA_VERSION = 1;

export const DEFAULT_ADJUSTMENTS = {
  turns: 0, // quarter turns, clockwise
  straighten: 0, // degrees, clockwise
  brightness: 100, // percent
  contrast: 100, // percent
  blackAndWhite: false,
  threshold: 50, // percent: lighter than this becomes white
  invert: false,
};

const MAX_PICTURE_SIZE = 4096;

const KAPPA = 0.5522847498307936;

export function getSourceImages(customData) {
  return customData?.[SOURCE_IMAGES_KEY]?.images ?? [];
}

export function getAdjustments(image) {
  return { ...DEFAULT_ADJUSTMENTS, ...image?.adjustments };
}

// Only keep what differs from the defaults
export function packAdjustments(adjustments) {
  return Object.fromEntries(
    Object.entries(adjustments).filter(
      ([key, value]) => key in DEFAULT_ADJUSTMENTS && value !== DEFAULT_ADJUSTMENTS[key]
    )
  );
}

// The same description works for an element on the page and for a canvas, so that the
// crop looks exactly like what was on screen
export function getFilter(adjustments) {
  const { brightness, contrast, blackAndWhite, threshold, invert } = adjustments;
  const filters = [];
  if (brightness !== 100) {
    filters.push(`brightness(${brightness}%)`);
  }
  if (contrast !== 100) {
    filters.push(`contrast(${contrast}%)`);
  }
  if (blackAndWhite) {
    // Bring the threshold to the middle, then push everything away from the middle
    const factor = round(50 / Math.max(threshold, 1), 4);
    filters.push("grayscale(1)", `brightness(${factor})`, "contrast(40)");
  }
  if (invert) {
    filters.push("invert(1)");
  }
  return filters.join(" ") || "none";
}

export function getAngle({ turns, straighten }) {
  return turns * 90 + straighten;
}

export function getPageTransform(image, adjustments = getAdjustments(image)) {
  return new Transform()
    .rotate((getAngle(adjustments) * Math.PI) / 180)
    .translate(-image.width / 2, -image.height / 2);
}

// The angle for `straighten` that makes the line from p1 to p2 (in page space, so the
// current angle counts) exactly horizontal or vertical, whichever is closest
export function getStraightenAngle(p1, p2, currentStraighten) {
  let angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
  angle -= Math.round(angle / 90) * 90;
  return round(Math.max(-45, Math.min(45, currentStraighten - angle)), 2);
}

// === Shapes ===

export function getShapeTransform({ x, y, angle = 0 }) {
  return new Transform().translate(x, y).rotate((angle * Math.PI) / 180);
}

export function makeBoxShape(type, xMin, yMin, xMax, yMax, transform, angle) {
  // The box is in page space, `transform` goes from there to the image
  const center = transform.transformPointObject({
    x: (xMin + xMax) / 2,
    y: (yMin + yMax) / 2,
  });
  return cleanShape({
    type,
    ...center,
    width: Math.abs(xMax - xMin),
    height: Math.abs(yMax - yMin),
    angle,
  });
}

// Every shape as a list of points with absolute handles: [{ x, y, in, out }]
export function getShapePoints(shape) {
  if (shape.type === "path") {
    return shape.points.map(({ x, y, inX, inY, outX, outY }) => ({
      x,
      y,
      in: inX === undefined ? null : { x: x + inX, y: y + inY },
      out: outX === undefined ? null : { x: x + outX, y: y + outY },
    }));
  }
  const transform = getShapeTransform(shape);
  const map = (x, y) => transform.transformPointObject({ x, y });
  const w = shape.width / 2;
  const h = shape.height / 2;
  if (shape.type === "rectangle") {
    return [map(-w, -h), map(w, -h), map(w, h), map(-w, h)].map((point) => ({
      ...point,
      in: null,
      out: null,
    }));
  }
  const kw = w * KAPPA;
  const kh = h * KAPPA;
  return [
    { ...map(0, -h), in: map(-kw, -h), out: map(kw, -h) },
    { ...map(w, 0), in: map(w, -kh), out: map(w, kh) },
    { ...map(0, h), in: map(kw, h), out: map(-kw, h) },
    { ...map(-w, 0), in: map(-w, kh), out: map(-w, -kh) },
  ];
}

export function convertToPath(shape) {
  if (shape.type === "path") {
    return shape;
  }
  return cleanShape({
    type: "path",
    points: getShapePoints(shape).map(makeRelativePoint),
  });
}

function makeRelativePoint(point) {
  const { x, y } = point;
  return {
    x,
    y,
    ...(point.in ? { inX: point.in.x - x, inY: point.in.y - y } : {}),
    ...(point.out ? { outX: point.out.x - x, outY: point.out.y - y } : {}),
  };
}

// Short numbers, and nothing undefined
export function cleanShape(shape) {
  const clean = (object) =>
    Object.fromEntries(
      Object.entries(object)
        .filter(([, value]) => value !== undefined && value !== null)
        .map(([key, value]) => [
          key,
          typeof value === "number" ? round(value, 2) : value,
        ])
    );
  return shape.type === "path"
    ? { type: "path", points: shape.points.map(clean) }
    : clean(shape);
}

// `target` is a Path2D or a canvas context
export function drawShape(target, shape, transform = new Transform()) {
  drawPoints(target, transformPoints(getShapePoints(shape), transform));
  target.closePath();
}

export function drawPoints(target, points) {
  points.forEach((point, index) => {
    if (!index) {
      target.moveTo(point.x, point.y);
    } else {
      drawSegment(target, points[index - 1], point);
    }
  });
  if (points.length > 1 && (points.at(-1).out || points[0].in)) {
    drawSegment(target, points.at(-1), points[0]);
  }
}

function drawSegment(target, from, to) {
  if (from.out || to.in) {
    const c1 = from.out ?? from;
    const c2 = to.in ?? to;
    target.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, to.x, to.y);
  } else {
    target.lineTo(to.x, to.y);
  }
}

export function transformPoints(points, transform) {
  const map = (point) => point && transform.transformPointObject(point);
  return points.map((point) => ({
    ...map(point),
    in: map(point.in),
    out: map(point.out),
  }));
}

export function getSegments(points) {
  return points.map((from, index) => [from, points[(index + 1) % points.length]]);
}

export function pointOnSegment([from, to], t) {
  const c1 = from.out ?? from;
  const c2 = to.in ?? to;
  if (!from.out && !to.in) {
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  }
  const s = 1 - t;
  const at = (a, b, c, d) =>
    s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
  return { x: at(from.x, c1.x, c2.x, to.x), y: at(from.y, c1.y, c2.y, to.y) };
}

function segmentExtremes([from, to]) {
  if (!from.out && !to.in) {
    return [from, to];
  }
  const c1 = from.out ?? from;
  const c2 = to.in ?? to;
  const ts = [];
  for (const axis of ["x", "y"]) {
    const [p0, p1, p2, p3] = [from[axis], c1[axis], c2[axis], to[axis]];
    const a = -p0 + 3 * p1 - 3 * p2 + p3;
    const b = 2 * (p0 - 2 * p1 + p2);
    const c = p1 - p0;
    if (Math.abs(a) < 1e-9) {
      if (Math.abs(b) > 1e-9) {
        ts.push(-c / b);
      }
    } else {
      const d = b * b - 4 * a * c;
      if (d >= 0) {
        ts.push((-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a));
      }
    }
  }
  return [
    from,
    to,
    ...ts.filter((t) => t > 0 && t < 1).map((t) => pointOnSegment([from, to], t)),
  ];
}

export function getShapeBounds(shape, transform = new Transform()) {
  const points = transformPoints(getShapePoints(shape), transform);
  const extremes = getSegments(points).flatMap(segmentExtremes);
  const xs = extremes.map(({ x }) => x);
  const ys = extremes.map(({ y }) => y);
  return {
    xMin: Math.min(...xs),
    yMin: Math.min(...ys),
    xMax: Math.max(...xs),
    yMax: Math.max(...ys),
  };
}

export function moveShape(shape, dx, dy) {
  return cleanShape(
    shape.type === "path"
      ? {
          ...shape,
          points: shape.points.map((point) => ({
            ...point,
            x: point.x + dx,
            y: point.y + dy,
          })),
        }
      : { ...shape, x: shape.x + dx, y: shape.y + dy }
  );
}

// Turn the shape around a point in image space
export function rotateShape(shape, degrees, center) {
  const transform = new Transform()
    .translate(center.x, center.y)
    .rotate((degrees * Math.PI) / 180)
    .translate(-center.x, -center.y);
  if (shape.type === "path") {
    return cleanShape({
      ...shape,
      points: transformPoints(getShapePoints(shape), transform).map(makeRelativePoint),
    });
  }
  return cleanShape({
    ...shape,
    ...transform.transformPointObject({ x: shape.x, y: shape.y }),
    angle: normalizeAngle((shape.angle ?? 0) + degrees),
  });
}

function normalizeAngle(angle) {
  angle = ((angle % 360) + 360) % 360;
  return angle > 180 ? angle - 360 : angle;
}

// The handles around a box: -1, 0 or 1 for x and y
export const BOX_HANDLES = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
];

export function getBoxHandlePosition(shape, [hx, hy]) {
  return getShapeTransform(shape).transformPointObject({
    x: (hx * shape.width) / 2,
    y: (hy * shape.height) / 2,
  });
}

// Drag a handle of a rectangle or an ellipse to a point in image space
export function resizeBox(
  shape,
  [hx, hy],
  point,
  { keepProportions = false, fromCenter = false, minSize = 1 } = {}
) {
  const transform = getShapeTransform(shape);
  const local = transform.inverse().transformPointObject(point);
  // What stays where it is, and the distance to it in the direction of the handle
  const anchor = fromCenter
    ? { x: 0, y: 0 }
    : { x: (-hx * shape.width) / 2, y: (-hy * shape.height) / 2 };
  const factor = fromCenter ? 2 : 1;
  let width = hx ? Math.max(minSize, (local.x - anchor.x) * hx * factor) : shape.width;
  let height = hy
    ? Math.max(minSize, (local.y - anchor.y) * hy * factor)
    : shape.height;
  if (keepProportions) {
    const scale = Math.max(
      hx ? width / shape.width : 0,
      hy ? height / shape.height : 0
    );
    width = shape.width * scale;
    height = shape.height * scale;
  }
  const center = transform.transformPointObject({
    x: fromCenter ? 0 : anchor.x + (hx * width) / 2,
    y: fromCenter ? 0 : anchor.y + (hy * height) / 2,
  });
  return cleanShape({ ...shape, ...center, width, height });
}

// === The finished crop ===

// Where the crop is on the page, and the size of its picture
export function getCropPlacement(image, crop, maxSize = MAX_PICTURE_SIZE) {
  const adjustments = getAdjustments(image);
  const { xMin, yMin, xMax, yMax } = getShapeBounds(
    crop.shape,
    getPageTransform(image, adjustments)
  );
  const scale = Math.min(1, maxSize / Math.max(xMax - xMin, yMax - yMin, 1));
  return {
    left: round(xMin, 3),
    top: round(yMin, 3),
    width: Math.max(1, Math.ceil((xMax - xMin) * scale)),
    height: Math.max(1, Math.ceil((yMax - yMin) * scale)),
    scale: Math.round(scale * 1e6) / 1e6,
    angle: round(getAngle(adjustments), 3),
  };
}

// Draw the crop at 0, 0. Outside its shape, the picture is transparent.
export function drawCrop(context, picture, image, crop, placement) {
  const adjustments = getAdjustments(image);
  const { left, top, scale } = placement;
  const transform = new Transform()
    .scale(scale)
    .translate(-left, -top)
    .transform(getPageTransform(image, adjustments));
  context.save();
  context.imageSmoothingQuality = "high";
  context.transform(...transform.toArray());
  context.beginPath();
  drawShape(context, crop.shape);
  context.clip();
  context.filter = getFilter(adjustments);
  context.drawImage(picture, 0, 0, image.width, image.height);
  context.restore();
}

// What a background image needs to remember, to be able to change its crop later
export function makeCropLink(image, crop, placement) {
  const { left, top, height, scale, angle } = placement;
  return {
    version: DATA_VERSION,
    image: image.id,
    crop: crop.id,
    signature: getCropSignature(image, crop),
    left,
    top,
    height,
    scale,
    angle,
  };
}

// From the picture of a crop as a background image (with y going up) to the page
function pictureToPage({ left, top, height, scale }) {
  return new Transform(1 / scale, 0, 0, -1 / scale, left, top + height / scale);
}

// The new transformation of a background image after its crop was changed: the ink that
// was in the crop must not move, however it was scaled or turned in the glyph. If the
// image was turned in the meantime, the crop turns around its center.
export function updateCropTransformation(
  transformation,
  oldLink,
  newLink,
  image,
  crop
) {
  const imageToPage = (angle) =>
    new Transform()
      .rotate((angle * Math.PI) / 180)
      .translate(-image.width / 2, -image.height / 2);
  const { xMin, yMin, xMax, yMax } = getShapeBounds(crop.shape);
  const center = { x: (xMin + xMax) / 2, y: (yMin + yMax) / 2 };
  const oldCenter = imageToPage(oldLink.angle).transformPointObject(center);
  const newCenter = imageToPage(newLink.angle).transformPointObject(center);

  return decomposedToTransform(transformation)
    .transform(pictureToPage(oldLink).inverse())
    .translate(oldCenter.x - newCenter.x, oldCenter.y - newCenter.y)
    .transform(pictureToPage(newLink))
    .toDecomposed();
}

// Is the picture in the glyph still what the crop looks like now? Needs to change
// whenever the picture would.
export function getCropSignature(image, crop) {
  const text = JSON.stringify([packAdjustmentsSorted(image), crop.shape]);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 33 + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

function packAdjustmentsSorted(image) {
  return Object.entries(packAdjustments(getAdjustments(image))).sort(([a], [b]) =>
    a < b ? -1 : 1
  );
}

// === Size and place in a glyph ===

const DESCENDING = new Set("gjpqyþ");
const ASCENDING = new Set("bdfhkltßiþ");
// Round and pointed letters go a little beyond the lines, to look as large as others
const OVERSHOOT_BOTTOM = new Set("abcdeotuvwßCGJOQSUVW035689&s");
const OVERSHOOT_TOP = new Set("acefgmnopqrsßACGOQS023689&");

// Between which lines does the ink of this character stand? `isFlat` tells that it
// stands exactly on the baseline.
export function getZone(character, lineMetrics) {
  const { ascender, capHeight, xHeight, descender, overshoot = {} } = lineMetrics;
  if (!character) {
    return { bottom: 0, top: capHeight };
  }
  const base = character.normalize("NFD")[0];
  const isLowercase = base !== base.toUpperCase() && base === base.toLowerCase();
  let top = isLowercase ? xHeight : capHeight;
  if (ASCENDING.has(base)) {
    top = base === "t" || base === "i" ? (xHeight + ascender) / 2 : ascender;
  }
  if (OVERSHOOT_TOP.has(base)) {
    const line = !isLowercase
      ? "capHeight"
      : ASCENDING.has(base)
        ? "ascender"
        : "xHeight";
    top += overshoot[line] ?? 0;
  }
  if (DESCENDING.has(base)) {
    return { bottom: descender, top, isDescending: true };
  }
  if (OVERSHOOT_BOTTOM.has(base)) {
    return { bottom: -(overshoot.baseline ?? 0), top };
  }
  return { bottom: 0, top, isFlat: /[\p{L}\p{N}]/u.test(base) };
}

const MAX_BASELINE_SHIFT = 12; // As a part of the height: 1/12

// Where the baseline of a glyph is on the page, according to its background image. Or
// undefined, if that was turned.
export function getPageBaseline(transformation, link) {
  const transform = decomposedToTransform(transformation);
  const { xx, xy, yx, yy } = transform;
  if (Math.abs(xy) + Math.abs(yx) > 0.01 * Math.abs(xx) || yy <= 0) {
    return undefined;
  }
  return pictureToPage(link).transform(transform.inverse()).transformPoint(0, 0)[1];
}

// `ink` is the box around the drawing in the picture, in pixels, with y going down.
// `unitsPerPixel` is set if another crop of the same image was placed already: letters
// from one page should keep their proportions. `baselines` has the places in the picture
// where such letters have their baseline.
export function getInitialTransform({
  ink,
  height,
  zone,
  xAdvance,
  unitsPerPixel,
  baselines = [],
}) {
  const inkHeight = Math.max(1, ink.yMax - ink.yMin);
  const scale = unitsPerPixel || (zone.top - zone.bottom) / inkHeight;
  const inkWidth = (ink.xMax - ink.xMin) * scale;
  // With a given scale only one line can fit. Letters with a descender hang from the
  // x-height, because the length of descenders varies more.
  let dy = zone.isDescending
    ? zone.top - (height - ink.yMin) * scale
    : zone.bottom - (height - ink.yMax) * scale;
  if (!zone.isFlat) {
    // The baseline of the letters next to it tells it exactly. Those of other lines of
    // text are further away.
    const nearest = baselines
      .map((y) => -(height - y) * scale)
      .filter((value) => Math.abs(value - dy) * MAX_BASELINE_SHIFT < inkHeight * scale)
      .sort((a, b) => Math.abs(a - dy) - Math.abs(b - dy))[0];
    dy = nearest ?? dy;
  }
  const dx = (xAdvance - inkWidth) / 2 - ink.xMin * scale;
  return new Transform(scale, 0, 0, scale, round(dx, 1), round(dy, 1));
}

// The box around everything that is clearly different from the paper. The paper is the
// lightest or the darkest part, whichever there is more of.
export function findInk({ data, width, height }) {
  const all = { xMin: 0, yMin: 0, xMax: width, yMax: height };
  const values = new Int16Array(width * height).fill(-1);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    if (data[i * 4 + 3] > 200) {
      const value = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
      values[i] = value;
      sum += values[i];
      count++;
    }
  }
  if (!count) {
    return all;
  }
  let min = 255;
  let max = 0;
  for (const value of values) {
    if (value >= 0) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  if (max - min < 40) {
    return all; // Nothing but paper
  }
  const middle = (min + max) / 2;
  const paperIsLight = sum / count > middle;
  const rows = new Uint32Array(height);
  const columns = new Uint32Array(width);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      if (values[i] >= 0 && values[i] < middle === paperIsLight) {
        rows[y]++;
        columns[x]++;
      }
    }
  }
  // Skip specks of dust
  const isInk = (n) => n > Math.max(1, Math.min(width, height) / 100);
  const yMin = rows.findIndex(isInk);
  const xMin = columns.findIndex(isInk);
  if (yMin < 0 || xMin < 0) {
    return all;
  }
  return {
    xMin,
    yMin,
    xMax: columns.findLastIndex(isInk) + 1,
    yMax: rows.findLastIndex(isInk) + 1,
  };
}
