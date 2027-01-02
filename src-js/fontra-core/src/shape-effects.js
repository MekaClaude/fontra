/**
 * shape-effects — thicken, pucker and bloat, repeat, and symmetry.
 *
 * Every function takes a VarPackedPath and a list of contour indices, and returns a
 * new path. None of them reorders points. thicken(), makeSymmetric() and the live
 * symmetry keep the exact number of points too, so masters stay compatible.
 */
import { getOutsideTurn } from "./curve-harmonizer.js";
import { releaseSmartShape } from "./smart-shapes.js";
import { Transform } from "./transform.js";
import { VarPackedPath } from "./var-path.js";

const EPSILON = 1e-6;
const MITER_LIMIT = 3;

export function getContoursBounds(path, contourIndices) {
  return VarPackedPath.fromUnpackedContours(
    contourIndices.map((i) => path.getUnpackedContour(i))
  ).getBounds();
}

// Goes through delete and insert, as those are what the change recorder knows
function mapContours(path, contourIndices, func) {
  const newPath = path.copy();
  for (const i of contourIndices) {
    const contour = path.getUnpackedContour(i);
    contour.points = func(contour, i).map((point) => ({
      ...point,
      x: Math.round(point.x),
      y: Math.round(point.y),
    }));
    newPath.deleteContour(i);
    newPath.insertUnpackedContour(i, contour);
  }
  return newPath;
}

// ------------------------------------------------------------------- thicken

/**
 * Make strokes thicker or thinner: `stems` units for the vertical ones, `bars` units
 * for the horizontal ones. Each edge of the outline and of its handles moves outward,
 * and the points go where the moved edges meet. So the curves keep their character.
 *
 * With `keepHeight`, the result gets the old height again: an x-height stays one.
 */
export function thicken(
  path,
  contourIndices,
  { stems = 0, bars = 0, keepHeight = true } = {}
) {
  const closed = contourIndices.filter((i) => path.contourInfo[i].isClosed);
  if (!closed.length || (!stems && !bars)) {
    return path.copy();
  }
  const outward = getOutsideTurn(path); // 1: the outside is at the right hand
  const before = getContoursBounds(path, closed);
  const moved = new Map(
    closed.map((i) => [
      i,
      offsetPoints(
        path.getUnpackedContour(i).points,
        (stems / 2) * outward,
        (bars / 2) * outward
      ),
    ])
  );
  let fixY = (y) => y;
  if (keepHeight) {
    const after = VarPackedPath.fromUnpackedContours(
      closed.map((i) => ({ points: moved.get(i), isClosed: true }))
    ).getBounds();
    const scale = (before.yMax - before.yMin) / Math.max(1, after.yMax - after.yMin);
    fixY = (y) => before.yMin + (y - after.yMin) * scale;
  }
  return mapContours(path, closed, (contour, i) =>
    moved.get(i).map((point) => ({ ...point, y: fixY(point.y) }))
  );
}

function offsetPoints(points, dx, dy) {
  const count = points.length;
  const getEdge = (from, to) => {
    const x = to.x - from.x;
    const y = to.y - from.y;
    const length = Math.hypot(x, y);
    return length < EPSILON ? undefined : { x: x / length, y: y / length };
  };
  const findEdge = (index, step) => {
    for (let i = 1; i < count; i++) {
      const other = points[(index + step * i + count * count) % count];
      const edge =
        step > 0 ? getEdge(points[index], other) : getEdge(other, points[index]);
      if (edge) {
        return edge;
      }
    }
    return undefined;
  };
  // The right hand normal, and how far an edge moves along it
  const getNormal = ({ x, y }) => ({ x: y, y: -x });
  const getDistance = (normal) => normal.x ** 2 * dx + normal.y ** 2 * dy;

  return points.map((point, i) => {
    const before = findEdge(i, -1);
    const after = findEdge(i, 1);
    if (!before || !after) {
      return point;
    }
    const [n1, n2] = [getNormal(before), getNormal(after)];
    const [d1, d2] = [getDistance(n1), getDistance(n2)];
    const det = n1.x * n2.y - n1.y * n2.x;
    let offset;
    if (Math.abs(det) > 0.05) {
      offset = { x: (d1 * n2.y - d2 * n1.y) / det, y: (d2 * n1.x - d1 * n2.x) / det };
      const limit = MITER_LIMIT * Math.max(Math.abs(d1), Math.abs(d2), EPSILON);
      const length = Math.hypot(offset.x, offset.y);
      if (length > limit) {
        offset = { x: (offset.x / length) * limit, y: (offset.y / length) * limit };
      }
    } else {
      const normal = { x: n1.x + n2.x, y: n1.y + n2.y };
      const length = Math.hypot(normal.x, normal.y);
      if (length < 0.1) {
        offset = { x: 0, y: 0 }; // the outline turns back on itself
      } else {
        const d = (d1 + d2) / 2 / length;
        offset = { x: normal.x * d, y: normal.y * d };
      }
    }
    return { ...point, x: point.x + offset.x, y: point.y + offset.y };
  });
}

// ---------------------------------------------------------- pucker and bloat

/** amount: -100 (points go out, sides go in) to 100 (the other way around) */
export function puckerBloat(path, contourIndices, amount) {
  if (!amount) {
    return path.copy();
  }
  const factor = amount / 100;
  return mapContours(path, contourIndices, (contour, i) => {
    const bounds = getContoursBounds(path, [i]);
    const center = {
      x: (bounds.xMin + bounds.xMax) / 2,
      y: (bounds.yMin + bounds.yMax) / 2,
    };
    return addLineHandles(contour).map((point) => {
      const scale = 1 + (point.type ? factor : -factor) * 0.5;
      const { smooth, ...newPoint } = point; // the points become corners
      return {
        ...newPoint,
        x: center.x + (point.x - center.x) * scale,
        y: center.y + (point.y - center.y) * scale,
      };
    });
  });
}

function addLineHandles({ points, isClosed }) {
  return points.flatMap((point, i) => {
    const next = isClosed ? points[(i + 1) % points.length] : points[i + 1];
    return !next || point.type || next.type
      ? [point]
      : [
          point,
          ...[1 / 3, 2 / 3].map((t) => ({
            x: point.x + (next.x - point.x) * t,
            y: point.y + (next.y - point.y) * t,
            type: "cubic",
          })),
        ];
  });
}

// -------------------------------------------------------------------- repeat

/** `copies` more of these contours, each one moved, turned and scaled further */
export function repeat(
  path,
  contourIndices,
  { copies = 1, dx = 0, dy = 0, angle = 0, scale = 100 } = {}
) {
  const newPath = path.copy();
  const bounds = getContoursBounds(path, contourIndices);
  const center = {
    x: (bounds.xMin + bounds.xMax) / 2,
    y: (bounds.yMin + bounds.yMax) / 2,
  };
  const source = VarPackedPath.fromUnpackedContours(
    contourIndices.map((i) => path.getUnpackedContour(i))
  );
  for (let i = 1; i <= copies; i++) {
    const factor = (scale / 100) ** i;
    const transform = new Transform()
      .translate(center.x + dx * i, center.y + dy * i)
      .rotate((angle * i * Math.PI) / 180)
      .scale(factor, factor)
      .translate(-center.x, -center.y);
    const copy = source.transformed(transform).roundCoordinates();
    if (angle || factor !== 1) {
      // It no longer is what the settings of a smart shape describe
      for (let j = 0; j < copy.numContours; j++) {
        releaseSmartShape(copy, { contourIndex: j, numContours: 1 });
      }
    }
    newPath.appendPath(copy);
  }
  return newPath;
}

// ------------------------------------------------------------------ symmetry

const MIRRORS = {
  x: ({ x, y }, center) => ({ x: 2 * center.x - x, y }),
  y: ({ x, y }, center) => ({ x, y: 2 * center.y - y }),
};

/**
 * Which point is the mirror image of which one? A mirrored outline runs the other way
 * around, so that is a matter of finding the best starting point. Returns
 * { partners: index -> index, distance: of the worst pair }, or undefined if the two
 * sides are not built alike.
 */
export function findMirrorPartners(points, axis, center) {
  const count = points.length;
  const mirrored = points.map((point) => MIRRORS[axis](point, center));
  let best;
  for (let shift = 0; shift < count; shift++) {
    let worst = 0;
    let sum = 0;
    let fits = true;
    for (let i = 0; i < count && fits; i++) {
      const j = (shift - i + count) % count;
      fits = (points[i].type ?? null) === (points[j].type ?? null);
      const d = Math.hypot(mirrored[i].x - points[j].x, mirrored[i].y - points[j].y);
      worst = Math.max(worst, d);
      sum += d;
    }
    if (fits && (!best || sum < best.sum)) {
      best = { shift, sum, distance: worst };
    }
  }
  return (
    best && {
      partners: points.map((_, i) => (best.shift - i + count) % count),
      distance: best.distance,
    }
  );
}

const getCenter = (bounds) => ({
  x: (bounds.xMin + bounds.xMax) / 2,
  y: (bounds.yMin + bounds.yMax) / 2,
});

/**
 * Make the two halves of each contour mirror images, by meeting in the middle.
 * `axis` is "x" for left and right, "y" for top and bottom. Returns the new path and
 * how many contours could not be done because their halves are built differently.
 */
export function makeSymmetric(path, contourIndices, axis) {
  // The contours of an o are symmetric around the same line
  const center = getCenter(getContoursBounds(path, contourIndices));
  let skipped = 0;
  const newPath = mapContours(path, contourIndices, ({ points, isClosed }) => {
    const match = isClosed ? findMirrorPartners(points, axis, center) : undefined;
    if (!match) {
      skipped++;
      return points;
    }
    return points.map((point, i) => {
      const other = points[match.partners[i]];
      const image = MIRRORS[axis](other, center);
      const result = {
        ...point,
        x: (point.x + image.x) / 2,
        y: (point.y + image.y) / 2,
      };
      if (i > match.partners[i]) {
        // Round like the partner, or 0.5 makes the halves differ
        const mate = {
          x: Math.round((other.x + MIRRORS[axis](point, center).x) / 2),
          y: Math.round((other.y + MIRRORS[axis](point, center).y) / 2),
        };
        Object.assign(result, MIRRORS[axis](mate, center));
      }
      return result;
    });
  });
  return { path: newPath, skipped };
}

/**
 * Live symmetry, for one drag. Made from the outline as it was before the drag.
 * `axes`: { x: true, y: true }.
 */
export class LiveSymmetry {
  static MARGIN = 2; // font units that the two sides may differ

  constructor(path, selectedPointIndices, axes) {
    this.selected = new Set(selectedPointIndices);
    this.original = [...path.iterPoints()].map(({ x, y }) => ({ x, y }));
    this.groups = []; // { mirror, center, partners: Map }
    const contourIndices = new Set(
      selectedPointIndices.map((i) => path.getContourIndex(i))
    );
    for (const contourIndex of contourIndices) {
      const contour = path.getUnpackedContour(contourIndex);
      const count = contour.points.length;
      const first = path.getAbsolutePointIndex(contourIndex, 0);
      const isWhole = contour.points.every(
        (point, i) => point.type || this.selected.has(first + i)
      );
      if (!contour.isClosed || isWhole) {
        continue; // moving all of it is just moving
      }
      const center = getCenter(getContoursBounds(path, [contourIndex]));
      const names = ["x", "y"].filter((axis) => axes[axis]);
      const found = names
        .map((axis) => ({ axis, ...findMirrorPartners(contour.points, axis, center) }))
        .filter(
          ({ partners, distance }) => partners && distance <= LiveSymmetry.MARGIN
        );
      const maps = found.map(({ axis, partners }) => ({
        axes: [axis],
        partner: (i) => partners[i],
      }));
      if (found.length === 2) {
        const [a, b] = found;
        maps.push({ axes: ["x", "y"], partner: (i) => a.partners[b.partners[i]] });
      }
      if (maps.length) {
        this.groups.push({ first, count, center, maps });
      }
    }
  }

  get isActive() {
    return this.groups.length > 0;
  }

  /**
   * A drag of points that are on an axis must stay on it. Returns the new delta.
   */
  constrainDelta(delta) {
    const result = { ...delta };
    for (const { first, count, maps } of this.groups) {
      const selected = [...this.selected].filter(
        (i) => i >= first && i < first + count
      );
      for (const { axes, partner } of maps) {
        if (
          axes.length === 1 &&
          selected.every((i) => first + partner(i - first) === i)
        ) {
          result[axes[0]] = 0;
        }
      }
    }
    return result;
  }

  /**
   * The positions that other points must get, given the path as the drag left it.
   * `mirrored` are the points that got their position from here earlier.
   */
  getMirroredPositions(path, mirrored = new Set()) {
    const positions = new Map();
    for (const { first, count, center, maps } of this.groups) {
      const isMoved = [];
      for (let i = 0; i < count; i++) {
        const { x, y } = path.getPoint(first + i);
        const old = this.original[first + i];
        isMoved.push(!mirrored.has(first + i) && (x !== old.x || y !== old.y));
      }
      for (let i = 0; i < count; i++) {
        if (!isMoved[i]) {
          continue;
        }
        for (const { axes, partner } of maps) {
          const j = partner(i);
          if (j === i || isMoved[j] || positions.has(first + j)) {
            continue;
          }
          let position = path.getPoint(first + i);
          for (const axis of axes) {
            position = MIRRORS[axis](position, center);
          }
          positions.set(first + j, {
            x: Math.round(position.x),
            y: Math.round(position.y),
          });
        }
      }
    }
    return positions;
  }
}
