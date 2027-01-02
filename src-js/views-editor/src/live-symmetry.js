// Live symmetry: what you do at one side of a shape happens at the other side, too.
// The geometry is in @fontra/core/shape-effects.js, the switches are in the Shape
// Effects panel, and the pointer tool calls startSymmetricDrag().

import { ObservableController } from "@fontra/core/observable-object.ts";
import {
  LiveSymmetry,
  findMirrorPartners,
  getContoursBounds,
} from "@fontra/core/shape-effects.js";
import { parseSelection } from "@fontra/core/utils.ts";
import { getTargetContours } from "./live-edit.js";
import {
  glyphSelector,
  registerVisualizationLayerDefinition,
} from "./visualization-layer-definitions.js";

export const symmetrySettings = new ObservableController({
  leftRight: false,
  topBottom: false,
});

let isStored = false;

export function storeSymmetrySettings() {
  if (!isStored) {
    isStored = true;
    symmetrySettings.synchronizeWithLocalStorage("fontra-live-symmetry-", true);
  }
}

const getAxes = () => ({
  x: symmetrySettings.model.leftRight,
  y: symmetrySettings.model.topBottom,
});

/**
 * For one drag of one layer. Returns undefined if there is nothing to mirror, or
 *   constrainDelta(delta)   keeps points on the axis that are on it
 *   getChange(path)         the change for the other side, after the drag's own change
 *   rollbackChange          the change that puts the other side back
 */
export function startSymmetricDrag(path, selection) {
  const axes = getAxes();
  const { point: pointIndices } = parseSelection(selection);
  if (!(axes.x || axes.y) || !pointIndices?.length) {
    return undefined;
  }
  const symmetry = new LiveSymmetry(path, pointIndices, axes);
  if (!symmetry.isActive) {
    return undefined;
  }
  const { original } = symmetry;
  const touched = new Set();
  const makeChange = (getPosition) => ({
    p: ["path"],
    c: [...touched].map((i) => {
      const { x, y } = getPosition(i);
      return { f: "=xy", a: [i, x, y] };
    }),
  });
  return {
    constrainDelta: (delta) => symmetry.constrainDelta(delta),
    getChange(path) {
      const positions = symmetry.getMirroredPositions(path, touched);
      for (const i of positions.keys()) {
        touched.add(i);
      }
      // What was mirrored earlier in this drag, but isn't now, goes back
      return makeChange((i) => positions.get(i) ?? original[i]);
    },
    get rollbackChange() {
      return makeChange((i) => original[i]);
    },
  };
}

// The axes of the shape that is being edited, as thin lines
const axisCache = new WeakMap();

function getVisibleAxes(path, contourIndices, axes) {
  const key = JSON.stringify([contourIndices, axes]);
  const cached = axisCache.get(path);
  if (cached?.key === key) {
    return cached.lines;
  }
  const lines = [];
  for (const contourIndex of contourIndices) {
    const { points, isClosed } = path.getUnpackedContour(contourIndex);
    if (!isClosed || points.length > 200) {
      continue;
    }
    const bounds = getContoursBounds(path, [contourIndex]);
    const center = {
      x: (bounds.xMin + bounds.xMax) / 2,
      y: (bounds.yMin + bounds.yMax) / 2,
    };
    for (const axis of ["x", "y"].filter((axis) => axes[axis])) {
      const match = findMirrorPartners(points, axis, center);
      if (match && match.distance <= LiveSymmetry.MARGIN) {
        lines.push({ axis, center, bounds });
      }
    }
  }
  axisCache.set(path, { key, lines });
  return lines;
}

registerVisualizationLayerDefinition({
  identifier: "fontra.live-symmetry",
  name: "Live symmetry",
  selectionFunc: glyphSelector("editing"),
  zIndex: 520,
  screenParameters: { strokeWidth: 1, margin: 14, dash: 5 },
  colors: { strokeColor: "#8a3ffcCC" },
  colorsDarkMode: { strokeColor: "#c3a1ffCC" },
  draw: ({ context, positionedGlyph, parameters, model }) => {
    const axes = getAxes();
    if (!axes.x && !axes.y) {
      return;
    }
    const path = positionedGlyph.glyph.instance?.path;
    if (!path?.numContours) {
      return;
    }
    const contours = getTargetContours(model, path);
    context.strokeStyle = parameters.strokeColor;
    context.lineWidth = parameters.strokeWidth;
    context.setLineDash([parameters.dash, parameters.dash]);
    context.beginPath();
    for (const { axis, center, bounds } of getVisibleAxes(path, contours, axes)) {
      const { margin } = parameters;
      if (axis === "x") {
        context.moveTo(center.x, bounds.yMin - margin);
        context.lineTo(center.x, bounds.yMax + margin);
      } else {
        context.moveTo(bounds.xMin - margin, center.y);
        context.lineTo(bounds.xMax + margin, center.y);
      }
    }
    context.stroke();
    context.setLineDash([]);
  },
});
