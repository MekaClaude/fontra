/**
 * Rebuild test-common/stroke-expand-test-data.json, which keeps the JavaScript and
 * Python versions of the Stroke Weight geometry the same.
 *
 *   node scripts/rebuild-stroke-expand-test-data.mjs [path] [number of random cases]
 *   npx prettier --write test-common/stroke-expand-test-data.json
 */
import {
  STROKE_CAPS,
  STROKE_JOINS,
  expandContours,
} from "@fontra/core/stroke-expand.js";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const defaultPath = fileURLToPath(
  new URL("../test-common/stroke-expand-test-data.json", import.meta.url)
);
const [path = defaultPath, numRandom = "36"] = process.argv.slice(2);

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const randomInt = (max) => Math.floor(random() * max);

const on = (x, y) => ({ x, y });
const cubic = (x, y) => ({ x, y, type: "cubic" });
const quad = (x, y) => ({ x, y, type: "quad" });

const shapes = [
  { points: [on(0, 0), on(0, 700)], isClosed: false },
  { points: [on(0, 700), on(0, 0), on(400, 0)], isClosed: false },
  { points: [on(0, 0), on(400, 20), on(0, 40)], isClosed: false },
  { points: [on(0, 0), on(400, 0), on(400, 400), on(0, 400)], isClosed: true },
  { points: [on(0, 0), on(40, 0), on(40, 40), on(0, 40)], isClosed: true },
  { points: [on(5, 5)], isClosed: false },
  { points: [on(0, 0), on(0, 0), on(100, 0), on(100, 0)], isClosed: false },
  { points: [cubic(-50, 0), on(0, 0), on(100, 0), cubic(150, 0)], isClosed: false },
  // An arch
  {
    points: [
      on(0, 0),
      on(0, 300),
      cubic(0, 410),
      cubic(90, 500),
      on(200, 500),
      cubic(310, 500),
      cubic(400, 410),
      on(400, 300),
      on(400, 0),
    ],
    isClosed: false,
  },
  // Quadratic curves, with and without on-curve points
  { points: [on(0, 0), quad(0, 200), quad(200, 200), on(200, 0)], isClosed: false },
  { points: [quad(0, 0), quad(300, 0), quad(300, 300), quad(0, 300)], isClosed: true },
  // One and three handles
  { points: [on(0, 0), cubic(100, 200), on(200, 0)], isClosed: false },
  {
    points: [on(0, 0), cubic(0, 100), cubic(100, 200), cubic(200, 100), on(200, 0)],
    isClosed: false,
  },
];

const cases = [];

function addCase(contours, weights, cap, join) {
  const strokes = weights.map((weight) => ({ weight, cap, join }));
  cases.push({ contours, strokes, expected: expandContours(contours, strokes) });
}

for (const shape of shapes) {
  addCase([shape], [80], "butt", "miter");
  addCase([shape], [61], "round", "round");
}

for (let i = 0; i < Number(numRandom); i++) {
  const points = [];
  const handle = random() < 0.8 ? cubic : quad;
  const numSegments = 1 + randomInt(4);
  for (let j = 0; j <= numSegments; j++) {
    points.push(on(randomInt(600), randomInt(700)));
    if (random() < 0.5) {
      points.push(handle(randomInt(600), randomInt(700)));
      points.push(handle(randomInt(600), randomInt(700)));
    }
  }
  const isClosed = random() < 0.4;
  if (!isClosed && random() < 0.9) {
    points.push(on(randomInt(600), randomInt(700)));
  }
  // The other masters: sometimes much alike, sometimes not
  const contours = [{ points, isClosed }];
  const variation = random() < 0.7 ? 60 : 500;
  for (let j = randomInt(3); j > 0; j--) {
    contours.push({
      points: points.map((point) => ({
        ...point,
        x: point.x + randomInt(variation),
        y: point.y + randomInt(variation),
      })),
      isClosed,
    });
  }
  const weights = contours.map(() => 1 + randomInt(200) + (random() < 0.2 ? 0.5 : 0));
  addCase(contours, weights, STROKE_CAPS[i % 3], STROKE_JOINS[randomInt(3)]);
}

fs.writeFileSync(path, JSON.stringify(cases) + "\n");
