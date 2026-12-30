// The Sketch Layer visualization layer: draws the stored sketch strokes on
// top of every positioned glyph, in glyph coordinates. Because the layer
// system translates the context to each glyph's position before calling
// draw(), strokes follow the glyph when it is edited, moved, or reflowed in
// a text line.

import { installLayer } from "../_shared/layer.js";
import { state, strokesFor } from "./sketch-store.js";
import { translate } from "./texts.js";

let fontStorage = null;

/** Where to look for the sketch of a glyph, before it is drawn. */
export function setFontStorage(storage) {
  fontStorage = storage;
}

export const LAYER_IDENTIFIER = "com.fontra.plugins.sketch-layer.overlay";

export const layerDef = {
  identifier: LAYER_IDENTIFIER,
  name: translate("Sketch layer"),
  selectionFunc: (visContext) => visContext.glyphsBySelectionMode?.all || [],
  userSwitchable: true,
  defaultOn: true,
  zIndex: 150,
  draw: drawSketches,
};

export function registerLayer(editor) {
  installLayer(editor, layerDef, translate("Sketch Layer"));
}

export function drawSketches({ context, positionedGlyph }) {
  const projectId = state.projectId;
  if (!projectId) {
    return;
  }
  const glyphName = positionedGlyph.glyphName;
  fontStorage?.resolve(glyphName, positionedGlyph.varGlyph?.glyph?.customData);
  const strokes = strokesFor(projectId, glyphName);
  const activeStroke = state.activeStroke;
  const isActive = activeStroke && activeStroke.glyphName === glyphName;
  if (!strokes.length && !isActive) {
    return;
  }
  context.globalAlpha = state.opacity / 100;
  for (const stroke of strokes) {
    drawStroke(context, stroke, true);
  }
  if (isActive) {
    drawStroke(context, activeStroke);
  }
}

// Finished strokes do not change, so their outline is built once instead of on
// every frame.
const strokePaths = new WeakMap();

/**
 * Draw one stroke: a smooth polyline through the midpoints (quadratic
 * segments), scaled with the glyph since widths are in glyph units.
 */
export function drawStroke(context, stroke, isFinished = false) {
  const points = stroke.points;
  const count = points.length;
  if (!count) {
    return;
  }
  context.strokeStyle = stroke.color;
  context.fillStyle = stroke.color;
  context.lineWidth = Math.max(stroke.width, 0.5);
  context.lineCap = "round";
  context.lineJoin = "round";

  if (count === 1) {
    // A single point is a dot.
    const [x, y] = points[0];
    context.beginPath();
    context.arc(x, y, Math.max(stroke.width / 2.2, 0.5), 0, Math.PI * 2);
    context.fill();
    return;
  }

  if (isFinished && globalThis.Path2D) {
    let path = strokePaths.get(stroke);
    if (!path) {
      path = new Path2D();
      tracePoints(path, points);
      strokePaths.set(stroke, path);
    }
    context.stroke(path);
    return;
  }

  context.beginPath();
  tracePoints(context, points);
  context.stroke();
}

function tracePoints(context, points) {
  const count = points.length;
  context.moveTo(points[0][0], points[0][1]);
  if (count === 2) {
    context.lineTo(points[1][0], points[1][1]);
  } else {
    for (let index = 1; index < count - 1; index++) {
      const [cx, cy] = points[index];
      const [nx, ny] = points[index + 1];
      context.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
    }
    const [lx, ly] = points[count - 1];
    context.lineTo(lx, ly);
  }
}
