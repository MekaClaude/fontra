import { translate } from "./texts.js";
// parts.js — find the key parts of a typeface, and see how well its letters
// share them.
//
// A typeface holds together because a few parts come back everywhere: the stem
// of the n, the round stroke of the o, the arch, the white inside. This module
// measures those parts in the outlines themselves, so it works on any Latin
// font, however its points or components are organised.
//
// Input: { upm, xHeight, capHeight, italicAngle, chars: { n: { contours,
// xAdvance } } }, where a contour is a list of [x, y] on the flattened outline.
// No DOM and no Fontra here.

// --- measuring ------------------------------------------------------------

/**
 * The stretches of ink along a straight line: [start, end] pairs.
 * axis 0 cuts horizontally (at a given y), axis 1 vertically (at a given x).
 * Overlapping contours count as one piece of ink.
 */
export function inkSpans(contours, position, axis = 0) {
  const at = position + 0.0137; // stay clear of points that sit on the line
  const [along, across] = axis ? [1, 0] : [0, 1];
  const crossings = [];
  for (const contour of contours) {
    for (let i = 0; i < contour.length; i++) {
      const a = contour[i];
      const b = contour[(i + 1) % contour.length];
      if (a[across] <= at === b[across] <= at) continue;
      const t = (at - a[across]) / (b[across] - a[across]);
      crossings.push([
        a[along] + t * (b[along] - a[along]),
        b[across] > a[across] ? 1 : -1,
      ]);
    }
  }
  crossings.sort((a, b) => a[0] - b[0]);
  const spans = [];
  let winding = 0;
  let start = 0;
  for (const [value, direction] of crossings) {
    if (winding === 0) start = value;
    winding += direction;
    if (winding === 0 && value - start > 0.5) spans.push([start, value]);
  }
  return spans;
}

const width = ([start, end]) => end - start;
const steps = (from, to, count) =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

function extent(contours) {
  const box = { xMin: Infinity, yMin: Infinity, xMax: -Infinity, yMax: -Infinity };
  for (const [x, y] of contours.flat()) {
    box.xMin = Math.min(box.xMin, x);
    box.xMax = Math.max(box.xMax, x);
    box.yMin = Math.min(box.yMin, y);
    box.yMax = Math.max(box.yMax, y);
  }
  return box;
}

// A measurement is a value and the line it was taken along, for the picture.
const horizontal = (y, [x1, x2]) => ({ value: x2 - x1, line: [x1, y, x2, y] });
const vertical = (x, [y1, y2]) => ({ value: y2 - y1, line: [x, y1, x, y2] });

// A straight stem is the stretch of ink that keeps its width, and keeps to the
// slant of the font, over the greatest number of cuts.
const slant = (font) => Math.tan((-(font.italicAngle || 0) * Math.PI) / 180);

// Letters with two stems, such as n, can be asked for the first one.
function straightStem(glyph, font, height, first = false) {
  const slope = slant(font);
  const cuts = steps(0.18, 0.82, 11).flatMap((part) =>
    inkSpans(glyph.contours, height * part).map((span) => ({ y: height * part, span }))
  );
  const slack = font.upm * 0.004;
  const found = cuts
    .map((cut) => ({
      ...cut,
      same: cuts.filter(
        (other) =>
          Math.abs(width(other.span) - width(cut.span)) <= slack &&
          Math.abs(other.span[0] - cut.span[0] - slope * (other.y - cut.y)) <= 2 * slack
      ).length,
    }))
    .filter((cut) => cut.same >= 4);
  const most = Math.max(...found.map((cut) => cut.same));
  const upright = (cut) => cut.span[0] - slope * cut.y;
  const best = first
    ? found
        .filter((cut) => cut.same >= most * 0.6)
        .sort((p, q) => upright(p) - upright(q))[0]
    : found.find((cut) => cut.same === most);
  return best ? horizontal(best.y, best.span) : null;
}

// The thickest place in the side of a round letter.
function roundSide(side, needed) {
  return (glyph, font, height) => {
    let best = null;
    for (const part of steps(0.35, 0.65, 13)) {
      const spans = inkSpans(glyph.contours, height * part);
      if (spans.length < needed) continue;
      const span = side === "left" ? spans[0] : spans.at(-1);
      if (!best || width(span) > best.value) best = horizontal(height * part, span);
    }
    return best;
  };
}

// The white between the first two strokes, a little above and below the middle.
function counter(glyph, font, height) {
  const gaps = steps(0.35, 0.6, 7)
    .map((part) => [height * part, inkSpans(glyph.contours, height * part)])
    .filter(([, spans]) => spans.length >= 2)
    .map(([y, spans]) => horizontal(y, [spans[0][1], spans[1][0]]));
  if (!gaps.length) return null;
  const middle = median(gaps.map((gap) => gap.value));
  return gaps.find((gap) => gap.value === middle);
}

// The stroke at the very top (or bottom) of a curve, between two x positions.
function curveEnd(glyph, from, to, end) {
  let best = null;
  for (const x of steps(from, to, 15)) {
    const spans = inkSpans(glyph.contours, x, 1);
    if (!spans.length) continue;
    const span = end === "top" ? spans.at(-1) : spans[0];
    const reach = end === "top" ? span[1] : -span[0];
    if (!best || reach > best.reach) best = { ...vertical(x, span), reach };
  }
  return best && { value: best.value, line: best.line };
}

function arch(end) {
  return (glyph, font, height) => {
    const white = counter(glyph, font, height);
    if (!white) return null;
    // In an italic the white leans: follow it up to the arch.
    const lean = slant(font) * ((end === "top" ? height : 0) - white.line[1]);
    const [x1, x2] = [white.line[0] + lean, white.line[2] + lean];
    const inset = (x2 - x1) * 0.2;
    return curveEnd(glyph, x1 + inset, x2 - inset, end);
  };
}

function curveTop(glyph) {
  const { xMin, xMax } = extent(glyph.contours);
  const inset = (xMax - xMin) * 0.3;
  return curveEnd(glyph, xMin + inset, xMax - inset, "top");
}

function crossbar(glyph, font, height) {
  const spans = inkSpans(glyph.contours, height * 0.25);
  if (spans.length < 2) return null;
  const x = (spans[0][1] + spans[1][0]) / 2;
  const bar = inkSpans(glyph.contours, x, 1);
  return bar.length === 1 ? vertical(x, bar[0]) : null;
}

function arm(end) {
  return (glyph, font, height) => {
    const stem = straightStem(glyph, font, height);
    if (!stem) return null;
    const { xMax } = extent(glyph.contours);
    const x = stem.line[2] + (xMax - stem.line[2]) * 0.4;
    const spans = inkSpans(glyph.contours, x, 1);
    return spans.length ? vertical(x, end === "top" ? spans.at(-1) : spans[0]) : null;
  };
}

const edge = (side) => (glyph) => {
  const box = extent(glyph.contours);
  const y = box[side];
  return { value: y, line: [box.xMin, y, box.xMax, y] };
};

// The space beside a stroke is measured from the stroke, not from its serifs,
// and an italic is measured as if it stood upright.
const spaceBeside = (stroke) => (glyph, font, height) => {
  const found = stroke(glyph, font, height, true);
  if (!found) return null;
  const [x, y] = found.line;
  const lean = slant(font) * y;
  return { value: x - lean, line: [lean, y, x, y] };
};

// --- the key parts ----------------------------------------------------------
//
// The first letter of each part leads: it is the one to draw first, and the
// others are compared with it. `slack` is how far a letter may be from the
// leader before it is worth a look, as a share of the leader's value (or of the
// em, for heights and side spaces).

const forLetters = (letters, measure) =>
  [...letters].map((letter) => [letter, measure]);

export const PARTS = Object.freeze([
  {
    id: "stem",
    title: translate("Lowercase stem"),
    group: "lowercase",
    slack: 0.08,
    words: ["thicker", "thinner"],
    why: translate(
      "The upright stroke. It sets the colour of the text, so it should feel the same in every letter."
    ),
    letters: forLetters("nhmrudbpqikl", straightStem),
  },
  {
    id: "round",
    title: translate("Lowercase round stroke"),
    group: "lowercase",
    slack: 0.1,
    words: ["thicker", "thinner"],
    why: translate(
      "The thickest part of a curve. It is usually a little heavier than the stem, to look the same."
    ),
    letters: [
      ...forLetters("o", roundSide("left", 2)),
      ...forLetters("edq", roundSide("left", 2)),
      ...forLetters("c", roundSide("left", 1)),
      ...forLetters("bp", roundSide("right", 2)),
    ],
  },
  {
    id: "arch",
    title: translate("Arch"),
    group: "lowercase",
    slack: 0.15,
    words: ["thicker", "thinner"],
    why: translate(
      "The curve that leaves the stem. Copy its shape from the n, and turn it over for the u."
    ),
    letters: [...forLetters("nhm", arch("top")), ...forLetters("u", arch("bottom"))],
  },
  {
    id: "curve-top",
    title: translate("Top of the curve"),
    group: "lowercase",
    slack: 0.15,
    words: ["thicker", "thinner"],
    why: translate(
      "Where a round stroke is thin. With the round stroke, it sets the contrast of the design."
    ),
    letters: forLetters("oce", curveTop),
  },
  {
    id: "straight-white",
    title: translate("White inside the n"),
    group: "lowercase",
    slack: 0.08,
    words: ["wider", "narrower"],
    why: translate(
      "The white between two stems. It sets the rhythm that the spacing has to follow."
    ),
    letters: forLetters("nhu", counter),
  },
  {
    id: "round-white",
    title: translate("White inside the bowls"),
    group: "lowercase",
    slack: 0.12,
    words: ["wider", "narrower"],
    why: translate(
      "The white inside a bowl. When these agree, the letters look equally wide."
    ),
    letters: forLetters("obdpq", counter),
  },
  {
    id: "overshoot",
    title: translate("Tops of the round letters"),
    group: "lowercase",
    em: true,
    slack: 0.006,
    words: ["higher", "lower"],
    why: translate(
      "Round letters rise slightly above the flat ones. They should all rise by the same amount."
    ),
    letters: forLetters("oce", edge("yMax")),
  },
  {
    id: "ascender",
    title: translate("Ascenders"),
    group: "lowercase",
    em: true,
    slack: 0.012,
    words: ["higher", "lower"],
    why: translate(
      "The tall letters should reach the same height, or differ on purpose."
    ),
    letters: forLetters("hbdkl", edge("yMax")),
  },
  {
    id: "descender",
    title: translate("Descenders"),
    group: "lowercase",
    em: true,
    slack: 0.012,
    words: ["higher", "lower"],
    why: translate("The straight tails should hang equally low."),
    letters: forLetters("pq", edge("yMin")),
  },
  {
    id: "straight-space",
    title: translate("Space beside a stem"),
    group: "lowercase",
    em: true,
    slack: 0.026,
    words: ["looser", "tighter"],
    why: translate("Letters that begin with the same stem begin with the same space."),
    letters: forLetters("nhmrpikl", spaceBeside(straightStem)),
  },
  {
    id: "round-space",
    title: translate("Space beside a curve"),
    group: "lowercase",
    em: true,
    slack: 0.015,
    words: ["looser", "tighter"],
    why: translate("Letters that begin with the same curve begin with the same space."),
    letters: [
      ...forLetters("oedq", spaceBeside(roundSide("left", 2))),
      ...forLetters("c", spaceBeside(roundSide("left", 1))),
    ],
  },
  {
    id: "cap-stem",
    title: translate("Capital stem"),
    group: "capitals",
    slack: 0.08,
    words: ["thicker", "thinner"],
    why: translate(
      "Usually a little heavier than the lowercase stem, because capitals hold more white."
    ),
    letters: forLetters("HIELFTDPBRK", straightStem),
  },
  {
    id: "cap-round",
    title: translate("Capital round stroke"),
    group: "capitals",
    slack: 0.1,
    words: ["thicker", "thinner"],
    why: translate("The O leads the round capitals, as the o leads the lowercase."),
    letters: [
      ...forLetters("O", roundSide("left", 2)),
      ...forLetters("QCG", roundSide("left", 1)),
      ...forLetters("D", roundSide("right", 2)),
    ],
  },
  {
    id: "cap-bar",
    title: translate("Capital bars and arms"),
    group: "capitals",
    slack: 0.15,
    words: ["thicker", "thinner"],
    why: translate(
      "Horizontal strokes, usually thinner than the stems. One thickness serves them all."
    ),
    letters: [
      ...forLetters("H", crossbar),
      ...forLetters("EFT", arm("top")),
      ...forLetters("L", arm("bottom")),
    ],
  },
  {
    id: "cap-height",
    title: translate("Tops of the flat capitals"),
    group: "capitals",
    em: true,
    slack: 0.006,
    words: ["higher", "lower"],
    why: translate("Flat capitals share one height."),
    letters: forLetters("HIEFTDPBRK", edge("yMax")),
  },
]);

export const PART_CHARS = [
  ...new Set(
    PARTS.flatMap((part) => part.letters.map(([letter]) => letter)).concat("x")
  ),
];

const heightOf = (part, font) =>
  part.group === "capitals" ? font.capHeight : font.xHeight;

export function measurePart(part, letter, font) {
  const glyph = font.chars[letter];
  const measure = part.letters.find(([name]) => name === letter)?.[1];
  if (!measure || !glyph?.contours.length) return null;
  const result = measure(glyph, font, heightOf(part, font));
  return result && Number.isFinite(result.value) ? result : null;
}

/** The size of the flat letters says more than the numbers typed in the font. */
export function withHeights(font) {
  const top = (letter) =>
    font.chars[letter]?.contours.length
      ? extent(font.chars[letter].contours).yMax
      : undefined;
  return {
    ...font,
    xHeight: top("x") ?? (font.xHeight || font.upm / 2),
    capHeight: top("H") ?? (font.capHeight || font.upm * 0.7),
  };
}

/**
 * Every key part of a font: its leading letter, its value, the letters that
 * share it and the letters that drift away from it.
 */
export function analyseParts(rawFont) {
  const font = withHeights(rawFont);
  return PARTS.map((part) => {
    const measured = part.letters
      .map(([letter]) => ({ letter, ...measurePart(part, letter, font) }))
      .filter((entry) => entry.line);
    // Without the usual leader, the first letter that is drawn leads.
    const leader = measured[0];
    if (!leader) return { part, status: "missing", members: [], drifting: [] };
    const allowed = part.em
      ? part.slack * font.upm
      : Math.max(part.slack * Math.abs(leader.value), font.upm * 0.002);
    const members = measured.map((entry) => ({
      ...entry,
      difference: entry.value - leader.value,
      drifts: Math.abs(entry.value - leader.value) > allowed,
    }));
    const drifting = members.filter((member) => member.drifts);
    return {
      part,
      leader,
      value: leader.value,
      members,
      drifting,
      status: members.length < 2 ? "alone" : drifting.length ? "look" : "pass",
    };
  });
}

/** How the parts relate to each other: the harmony of the whole design. */
export function analyseHarmony(parts) {
  const value = Object.fromEntries(parts.map((entry) => [entry.part.id, entry.value]));
  return RELATIONS.map((relation) => {
    const [a, b] = [value[relation.a], value[relation.b]];
    if (!a || !b) return null;
    const ratio = a / b;
    return {
      ...relation,
      ratio,
      status:
        ratio >= relation.usual[0] && ratio <= relation.usual[1] ? "pass" : "look",
    };
  }).filter(Boolean);
}

// `usual` is wide on purpose: outside it, the relation is a strong choice.
export const RELATIONS = Object.freeze([
  {
    id: "round-stem",
    a: "round",
    b: "stem",
    label: translate("Round stroke against stem"),
    usual: [0.98, 1.3],
    advice: translate("Curves are usually as heavy as the stem, or a little heavier."),
  },
  {
    id: "cap-stem",
    a: "cap-stem",
    b: "stem",
    label: translate("Capital stem against lowercase stem"),
    usual: [1, 1.35],
    advice: translate(
      "Capitals are usually as heavy as the lowercase, or a little heavier."
    ),
  },
  {
    id: "cap-round",
    a: "cap-round",
    b: "cap-stem",
    label: translate("Capital curve against capital stem"),
    usual: [0.98, 1.2],
    advice: translate(
      "The same step as in the lowercase keeps both alphabets related."
    ),
  },
  {
    id: "white",
    a: "round-white",
    b: "straight-white",
    label: translate("White of the o against white of the n"),
    usual: [0.95, 1.4],
    advice: translate(
      "The o is usually a little wider inside, because its corners are cut off."
    ),
  },
  {
    id: "contrast",
    a: "curve-top",
    b: "round",
    label: translate("Thin against thick, in the o"),
    usual: [0, 1.02],
    advice: translate("The top of a curve is rarely heavier than its side."),
  },
]);
