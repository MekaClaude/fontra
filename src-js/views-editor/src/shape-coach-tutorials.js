// The short tutorials of Shape Coach, one for each kind of finding.
//
// `before` and `after` are small drawings in a 120 × 80 box, y down:
//   guide   y of the line the shape should sit on
//   shape   SVG path of the outline
//   handles [[x1, y1, x2, y2], ...] from the point to the handle
//   mark    [x, y] of the spot to look at
// `lesson` is a lesson of the Type Design School plug-in.

const ROUND = "M20 34 C20 10 100 10 100 34";
const ARCH = "M20 66 C20 34 42 16 70 16";

export const TUTORIALS = {
  "line-on-line": {
    title: "This line sits on the line",
    why: "Flat edges that sit exactly on the baseline, x-height or cap height make a word stand straight.",
    steps: ["Nothing to do. Keep flat edges exactly on the line."],
    lesson: "seeing.metrics",
    after: { guide: 60, shape: "M35 60 V18 H60 V60 Z" },
  },
  "line-off-line": {
    title: "This line misses the line",
    why: "A flat edge a few units off looks like a mistake next to other letters: the letter seems to float or sink, and it can blur at small sizes.",
    steps: [
      "Select both ends of the edge.",
      "Drag them towards the line until the pink line shows its name.",
      "Let go: the edge turns green.",
    ],
    lesson: "seeing.metrics",
    before: { guide: 64, shape: "M35 56 V18 H60 V56 Z", mark: [47, 60] },
    after: { guide: 64, shape: "M35 64 V18 H60 V64 Z" },
  },
  "line-tilted": {
    title: "This line is slightly tilted",
    why: "A line that is one or two units off level or upright usually comes from a small slip of the hand. On screen it shows as a small step.",
    steps: [
      "Select one end of the line.",
      "Drag it until it is in line with the other end. A dashed pink line shows when it is.",
      "Keep the tilt if you want a tapered stem, but then make it clearly visible.",
    ],
    lesson: "vectorising.points",
    before: { shape: "M20 34 L100 42 V62 H20 Z", mark: [60, 38] },
    after: { shape: "M20 38 H100 V62 H20 Z" },
  },
  "round-overshoot": {
    title: "Good overshoot",
    why: "Round shapes look smaller than flat ones. Going a little past the line makes them look the same height.",
    steps: ["Nothing to do. Use about the same overshoot for all round letters."],
    lesson: "seeing.metrics",
    after: { guide: 58, shape: "M20 34 C20 72 100 72 100 34" },
  },
  "round-flat": {
    title: "This curve has no overshoot",
    why: "A curve touches the line in only one spot, so an o that is exactly as tall as an x looks smaller. Most typefaces let curves pass the line by 1 to 2% of the letter height.",
    steps: [
      "Select the point at the top or bottom of the curve.",
      "Move it just past the line, 10 to 15 units in a 1000 unit font.",
      "Use the same amount on every round letter.",
    ],
    lesson: "seeing.metrics",
    before: { guide: 62, shape: "M20 34 C20 71.3 100 71.3 100 34", mark: [60, 62] },
    after: { guide: 56, shape: "M20 34 C20 71.3 100 71.3 100 34" },
  },
  "round-short": {
    title: "This curve stops before the line",
    why: "Curves already look smaller than flat shapes. One that doesn't reach the line looks clearly too short.",
    steps: [
      "Select the point at the top or bottom of the curve.",
      "Move it to the line, then 10 to 15 units past it.",
    ],
    lesson: "seeing.metrics",
    before: { guide: 70, shape: "M20 34 C20 71.3 100 71.3 100 34", mark: [60, 66] },
    after: { guide: 56, shape: "M20 34 C20 71.3 100 71.3 100 34" },
  },
  "round-far": {
    title: "This curve goes far past the line",
    why: "Too much overshoot makes the letter look bigger than its neighbours. More than 3% is rare, except in very bold or very large type.",
    steps: [
      "Compare it with your other round letters.",
      "Bring the point back to 10 to 15 units past the line.",
    ],
    lesson: "seeing.metrics",
    before: { guide: 46, shape: "M20 34 C20 71.3 100 71.3 100 34", mark: [60, 54] },
    after: { guide: 58, shape: "M20 34 C20 71.3 100 71.3 100 34" },
  },
  "kink": {
    title: "There is a small kink here",
    why: "The two sides of this point almost share one direction. The eye notices the small corner, most of all in large sizes.",
    steps: [
      "Double-click the point to make it smooth.",
      "Both handles, or the handle and the straight line, now lie on one line.",
      "If you want a corner, make it a clear one.",
    ],
    lesson: "vectorising.points",
    before: {
      shape: "M15 62 C20 40 38 30 60 30 C82 38 100 44 106 64",
      handles: [
        [60, 30, 38, 30],
        [60, 30, 82, 38],
      ],
      mark: [60, 30],
    },
    after: {
      shape: "M15 62 C20 40 38 30 60 30 C82 30 100 40 106 64",
      handles: [
        [60, 30, 38, 30],
        [60, 30, 82, 30],
      ],
    },
  },
  "handle-tilted": {
    title: "This handle is almost straight",
    why: "At the top, bottom and sides of a curve, handles should be exactly horizontal or vertical. A small tilt makes the curve lean, and moves its highest spot away from the point.",
    steps: [
      "Drag the handle until the pink line says it is horizontal or vertical.",
      "Or hold Shift while you drag to keep it straight.",
    ],
    lesson: "vectorising.points",
    before: {
      shape: "M20 66 C20 34 40 24 70 18",
      handles: [
        [70, 18, 40, 24],
        [20, 66, 20, 34],
      ],
      mark: [40, 24],
    },
    after: {
      shape: "M20 66 C20 34 40 18 70 18",
      handles: [
        [70, 18, 40, 18],
        [20, 66, 20, 34],
      ],
    },
  },
  "handle-long": {
    title: "This handle is too long",
    why: "Imagine both handles growing until they cross. A handle that passes the crossing pulls the curve out and back in, which makes a bump.",
    steps: [
      "Shorten the handle until it ends before the crossing.",
      "For a round curve, stop a little past halfway to the crossing.",
      "Triangle Guardian draws the crossing for you.",
    ],
    lesson: "vectorising.points",
    before: {
      shape: "M20 66 C20 2 50 18 90 18",
      handles: [
        [20, 66, 20, 2],
        [90, 18, 50, 18],
      ],
      mark: [20, 4],
    },
    after: {
      shape: "M20 66 C20 40 51 18 90 18",
      handles: [
        [20, 66, 20, 40],
        [90, 18, 51, 18],
      ],
    },
  },
  "handles-uneven": {
    title: "One handle does all the work",
    why: "With one long and one short handle, the curve bends sharply at one end and is nearly flat at the other. That can be right in a shoulder, but in a bowl it looks lumpy.",
    steps: [
      "Shorten the long handle and lengthen the short one.",
      "Aim for handles that go equally far towards the spot where they would cross.",
      "Turn on Speed Punk to see the bend even out.",
    ],
    lesson: "vectorising.points",
    before: {
      shape: "M20 66 C20 22 60 16 70 16",
      handles: [
        [20, 66, 20, 22],
        [70, 16, 60, 16],
      ],
      mark: [31, 30],
    },
    after: {
      shape: ARCH,
      handles: [
        [20, 66, 20, 38],
        [70, 16, 42, 16],
      ],
    },
  },
  "handles-short": {
    title: "Both handles are very short",
    why: "Short handles give an almost straight line with a quick turn at both ends, so the curve looks like a cut corner.",
    steps: [
      "Pull both handles out to a little over half the way to where they would cross.",
      "Use the same share on both sides for an even curve.",
    ],
    lesson: "vectorising.points",
    before: {
      shape: "M20 66 C20 58 62 16 70 16",
      handles: [
        [20, 66, 20, 58],
        [70, 16, 62, 16],
      ],
      mark: [43, 39],
    },
    after: {
      shape: ARCH,
      handles: [
        [20, 66, 20, 38],
        [70, 16, 42, 16],
      ],
    },
  },
  "extreme-missing": {
    title: "A point is missing at the edge",
    why: "The curve reaches its furthest spot here, but there is no point. With points at the top, bottom, left and right you control the height and width exactly, and the font renders better.",
    steps: [
      "Use the pen tool to click on the curve at the mark.",
      "Make its handles exactly horizontal or vertical.",
      "Then remove points nearby that you no longer need.",
    ],
    lesson: "vectorising.points",
    before: { shape: ROUND, mark: [60, 16] },
    after: {
      shape: ROUND,
      handles: [
        [60, 16, 40, 16],
        [60, 16, 80, 16],
      ],
    },
  },
};
