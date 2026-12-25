// stroke.js — the practice stroke, and the six letters built from it.
//
// The stroke is the lower half of a slanted oval, drawn for this course. It
// has eight axes of its own: a weight, a height, a stem and a width for each
// end. Every axis is counted in font units, so a number means something:
// weight_left 70 is a stroke 70 units thick, stem_left 250 is 250 units long.
//
// Everything here is plain data. lab.js lets Fontra's own code interpolate it.

// The slant: 30 degrees, a hair less so that the ends of the strokes (250 units
// up) and the turned strokes (500 up) land on whole units. Rounding would leave
// a step of one unit where two strokes meet.
const TAN = 0.576;
const ROUND = 0.5523; // how long the handles of a round quarter are

export const X_HEIGHT = 500;

export const AXES = Object.freeze(
  [
    ["weight_left", 10, 10, 100],
    ["weight_right", 10, 10, 100],
    ["height_left", 60, 250, 250],
    ["height_right", 60, 250, 250],
    ["stem_left", 0, 0, 800],
    ["stem_right", 0, 0, 800],
    ["width_left", 60, 140, 140],
    ["width_right", 60, 140, 140],
  ].map(([name, minValue, defaultValue, maxValue]) =>
    Object.freeze({ name, minValue, defaultValue, maxValue })
  )
);

export const AXIS_NAMES = AXES.map((axis) => axis.name);
export const DEFAULTS = Object.freeze(
  Object.fromEntries(AXES.map((axis) => [axis.name, axis.defaultValue]))
);

/** Draw the stroke with these settings, as one closed contour. */
function drawStroke(settings, scale) {
  const v = { ...DEFAULTS, ...settings };
  const bottom = 10; // the thickness underneath is always a hairline
  const points = [];
  const add = (x, y, type) =>
    points.push({
      x: Math.round((x + y * TAN) * scale),
      y: Math.round(y * scale),
      ...(type === "handle" ? { type: "cubic" } : {}),
      ...(type === "smooth" ? { smooth: true } : {}),
    });
  // One end: side is -1 for left and 1 for right.
  const end = (side, name) => {
    const outer = side * v[`width_${name}`];
    const inner = outer - side * v[`weight_${name}`];
    const height = v[`height_${name}`];
    return { outer, inner, height, top: height + v[`stem_${name}`] };
  };
  const [left, right] = [end(-1, "left"), end(1, "right")];

  // The stem points lie on top of the end points until a stem is asked for.
  add(left.outer, left.height);
  add(left.outer, left.height * (1 - ROUND), "handle");
  add(left.outer * ROUND, 0, "handle");
  add(0, 0, "smooth");
  add(right.outer * ROUND, 0, "handle");
  add(right.outer, right.height * (1 - ROUND), "handle");
  add(right.outer, right.height);
  add(right.outer, right.top);
  add(right.inner, right.top);
  add(right.inner, right.height);
  add(right.inner, bottom + (right.height - bottom) * (1 - ROUND), "handle");
  add(right.inner * ROUND, bottom, "handle");
  add(0, bottom, "smooth");
  add(left.inner * ROUND, bottom, "handle");
  add(left.inner, bottom + (left.height - bottom) * (1 - ROUND), "handle");
  add(left.inner, left.height);
  add(left.inner, left.top);
  add(left.outer, left.top);
  return { contours: [{ points, isClosed: true }] };
}

/**
 * The stroke as a Fontra glyph: a default source, and one source at the far
 * end of each axis. `scale` fits it to fonts that do not have 1000 units.
 */
export function strokeGlyph(name, { scale = 1, sourceIdentifier = null } = {}) {
  const sources = [{ name: "default", settings: {} }].concat(
    AXES.map((axis) => ({
      name: axis.name,
      settings: {
        [axis.name]:
          axis.defaultValue === axis.maxValue ? axis.minValue : axis.maxValue,
      },
    }))
  );
  const base = sourceIdentifier ? { locationBase: sourceIdentifier } : {};
  return {
    name,
    axes: AXES.map((axis) => ({
      name: axis.name,
      minValue: axis.minValue * scale,
      defaultValue: axis.defaultValue * scale,
      maxValue: axis.maxValue * scale,
    })),
    sources: sources.map(({ name: layerName, settings }) => ({
      name: layerName,
      layerName,
      location: scaled(settings, scale),
      ...base,
    })),
    layers: Object.fromEntries(
      sources.map(({ name: layerName, settings }) => [
        layerName,
        {
          glyph: {
            xAdvance: Math.round(600 * scale),
            path: drawStroke(settings, scale),
          },
        },
      ])
    ),
  };
}

const scaled = (settings, scale) =>
  Object.fromEntries(
    Object.entries(settings).map(([axis, value]) => [axis, value * scale])
  );

// --- letters ---------------------------------------------------------------
//
// A placed stroke is { x, top, set, bold }. `x` is its middle, measured on the
// baseline. With `top` it is turned upside down and hangs from that height.
// `set` holds the axis values. `bold` holds what changes in the heavy style, and
// `boldX` how far the stroke has to move to stay joined there.
// A bar is a plain rectangle: { bar: [xMin, yMin, xMax, yMax] }.

const HAIR = 10;
const THICK = 70;

const stroke = (x, set, bold = {}, boldX = 0) => ({ x, set, bold, boldX });
const turned = (x, set, bold = {}, top = X_HEIGHT) => ({ x, top, set, bold });
const thickLeft = { weight_left: THICK, weight_right: HAIR };
const thickRight = { weight_left: HAIR, weight_right: THICK };
const boldLeft = { weight_left: 100 };
const boldRight = { weight_right: 100 };

export const LETTERS = Object.freeze({
  // Turning a stroke swaps its ends: the left end of the lower half meets the
  // right end of the upper half.
  o: {
    width: 320,
    strokes: [stroke(160, thickLeft, boldLeft), turned(160, thickRight, boldRight)],
  },
  a: {
    width: 440,
    strokes: [
      stroke(160, thickLeft, boldLeft),
      turned(160, thickRight, boldRight),
      stroke(
        370,
        { ...thickLeft, stem_left: 250, height_right: 150, width_right: 100 },
        boldLeft
      ),
    ],
  },
  n: {
    width: 510,
    strokes: [
      turned(
        20,
        { ...thickLeft, stem_left: 250, height_right: 150, width_right: 80 },
        boldLeft
      ),
      turned(250, { ...thickLeft, width_right: 140 }, boldLeft),
      stroke(460, { ...thickLeft, height_right: 150, width_right: 100 }, boldLeft, -30),
    ],
  },
  r: {
    width: 350,
    strokes: [
      turned(
        20,
        { ...thickLeft, stem_left: 250, height_right: 150, width_right: 80 },
        boldLeft
      ),
      turned(250, { ...thickLeft, height_left: 90, width_left: 100 }, boldLeft),
    ],
  },
  t: {
    width: 270,
    strokes: [
      stroke(
        190,
        { ...thickLeft, stem_left: 420, height_right: 150, width_right: 100 },
        boldLeft
      ),
      { bar: [-20, 491, 230, 500] },
    ],
  },
  f: {
    width: 260,
    strokes: [
      turned(
        150,
        { ...thickRight, stem_right: 750, height_left: 120, width_left: 100 },
        boldRight,
        800
      ),
      { bar: [-60, 491, 200, 500] },
    ],
  },
});

/** The stroke alone, for the lessons about the part itself. */
export const SINGLE = Object.freeze({ width: 320, strokes: [stroke(160, {})] });

export const WORD = "fontra";

/** All eight values of a placed stroke. `heavy` goes from 0 to 1. */
export function settingsOf(placed, heavy = 0) {
  const light = { ...DEFAULTS, ...placed.set };
  return Object.fromEntries(
    AXIS_NAMES.map((axis) => [
      axis,
      light[axis] + heavy * ((placed.bold?.[axis] ?? light[axis]) - light[axis]),
    ])
  );
}

/** Where a placed stroke goes, the way Fontra writes it down. */
export function transformationOf(placed, scale = 1, heavy = 0) {
  const isTurned = placed.top !== undefined;
  const x = placed.x + heavy * (placed.boldX || 0);
  return {
    translateX: Math.round((x + (isTurned ? placed.top * TAN : 0)) * scale),
    translateY: isTurned ? Math.round(placed.top * scale) : 0,
    rotation: isTurned ? 180 : 0,
    scaleX: 1,
    scaleY: 1,
    skewX: 0,
    skewY: 0,
    tCenterX: 0,
    tCenterY: 0,
  };
}

/** A bar as a slanted contour. */
export function barContour([xMin, yMin, xMax, yMax], scale = 1) {
  const point = (x, y) => ({
    x: Math.round((x + y * TAN) * scale),
    y: Math.round(y * scale),
  });
  return {
    points: [
      point(xMin, yMin),
      point(xMax, yMin),
      point(xMax, yMax),
      point(xMin, yMax),
    ],
    isClosed: true,
  };
}

/** A letter as a Fontra glyph that uses the stroke as a component. */
export function letterGlyph(
  name,
  letter,
  strokeName,
  { scale = 1, sourceIdentifier = null } = {}
) {
  const layerName = sourceIdentifier || "default";
  return {
    name,
    axes: [],
    sources: [
      {
        name: sourceIdentifier ? "" : "default",
        layerName,
        location: {},
        ...(sourceIdentifier ? { locationBase: sourceIdentifier } : {}),
      },
    ],
    layers: {
      [layerName]: {
        glyph: {
          xAdvance: Math.round(letter.width * scale),
          path: {
            contours: letter.strokes
              .filter((placed) => placed.bar)
              .map((placed) => barContour(placed.bar, scale)),
          },
          components: letter.strokes
            .filter((placed) => !placed.bar)
            .map((placed) => ({
              name: strokeName,
              transformation: transformationOf(placed, scale),
              location: scaled(settingsOf(placed), scale),
            })),
        },
      },
    },
  };
}

export const copyLetter = (letter) => JSON.parse(JSON.stringify(letter));
