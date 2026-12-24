import { state } from "./triangle-guardian-state.js";
import { installLayer } from "../_shared/layer.js";
import { analyzeSegment, drawLine } from "./triangle-guardian-geometry.js";

export const LAYER_IDENTIFIER = "com.fontra.plugins.triangle-guardian.overlay";

// Plugins are loaded by the editor with a *native* dynamic import, so bare
// specifiers such as `@fontra/editor/...` cannot be resolved here (the editor's
// import map only maps `fontra/`). Everything this plugin needs is therefore
// either inlined below or reached through the editor instance handed to
// `registerPlugin()`.
const layerDef = {
  identifier: LAYER_IDENTIFIER,
  name: "Triangle Guardian",
  selectionFunc: glyphSelector("editing"),
  userSwitchable: true,
  defaultOn: true,
  zIndex: 200,
  screenParameters: {
    strokeWidth: 1,
    apexRadius: 3,
    fontSize: 11,
    dashLength: 5,
    dashGap: 4,
  },
  colors: {
    violationColor: "#E24B4A",
    okColor: "#1D9E75",
    sCurveColor: "#185FA5",
  },
  colorsDarkMode: {
    violationColor: "#FF6B6B",
    okColor: "#3ECF9E",
    sCurveColor: "#5BA3E6",
  },
  draw({ context, positionedGlyph, parameters, model, controller }) {
    if (!state.enabled) return;
    // The editor has a built-in Triangle Guardian too. While its layer is on
    // it does the drawing, so segments are never drawn twice.
    if (visibilitySettings?.["fontra.triangle.guardian"]) return;

    const glyph = positionedGlyph.glyph;
    if (!glyph || !glyph.path) return;

    const path = glyph.path;
    const educMode = state.educationalMode;
    const showAll = state.showAllSegments;
    // Honor the user's opacity setting instead of the layer's static default.
    const params = { ...parameters, triangleOpacity: state.triangleOpacity };

    // Parse selection to get point indices
    const { point: selectedPointIndices } = parseSelection(model.selection);
    const { point: hoveredPointIndices } = parseSelection(model.hoverSelection);
    const selectedSet = new Set(selectedPointIndices);
    const hoveredSet = new Set(hoveredPointIndices);

    if (!educMode && !showAll && !selectedSet.size && !hoveredSet.size) {
      return;
    }

    for (let ci = 0; ci < path.numContours; ci++) {
      for (const segment of path.iterContourDecomposedSegments(ci)) {
        if (segment.type !== "cubic" || segment.points.length !== 4) continue;
        if (
          !educMode &&
          !showAll &&
          !isSegmentSelected(segment.parentPointIndices, selectedSet, hoveredSet)
        ) {
          continue;
        }

        const result = analyzeSegment(segment.points);
        if (!result) continue;

        const [P0, P1, P2, P3] = segment.points;
        const { apex, p1Outside, p2Outside } = result;
        context.save();
        if (result.isSCurve) {
          drawSCurveTriangles(context, P0, P1, P2, P3, params);
        } else {
          drawSimpleTriangle(context, P0, P1, P2, P3, apex, p1Outside, p2Outside, params);
        }
        context.restore();
      }
    }
  },
};

let visibilitySettings = null;

// `glyphSelector` selects the glyphs that are in a given selection mode. It is
// tiny, so it is inlined rather than imported from the editor bundle.
function glyphSelector(selectionMode) {
  return (visContext, layer) => {
    const glyphs = visContext.glyphsBySelectionMode[selectionMode] || [];
    return layer.selectionFilter ? glyphs.filter(layer.selectionFilter) : glyphs;
  };
}

// `parseSelection` turns a selection of `"point/3"` style items into
// `{ point: [3], ... }`. Inlined to match @fontra/core/utils.ts.
function parseSelection(selection) {
  const result = {};
  for (const item of selection || []) {
    const [tp, index] = item.split("/");
    if (result[tp] === undefined) {
      result[tp] = [];
    }
    result[tp].push(parseInt(index, 10));
  }
  for (const indices of Object.values(result)) {
    indices.sort((a, b) => a - b);
  }
  return result;
}

export function registerLayer(editor) {
  visibilitySettings = editor.visualizationLayersSettings?.model || null;
  installLayer(editor, layerDef, "Triangle Guardian");
}

function isSegmentSelected(indices, selectedSet, hoveredSet) {
  // A segment is selected if any of its four points is in the selection or hover set
  for (const idx of indices) {
    if (selectedSet.has(idx) || hoveredSet.has(idx)) return true;
  }
  return false;
}

function drawSimpleTriangle(ctx, P0, P1, P2, P3, apex, p1Outside, p2Outside, p) {
  const anyViolation = p1Outside || p2Outside;
  const fillColor = anyViolation ? p.violationColor : p.okColor;

  // Triangle fill
  ctx.beginPath();
  ctx.moveTo(P0.x, P0.y);
  ctx.lineTo(apex.x, apex.y);
  ctx.lineTo(P3.x, P3.y);
  ctx.closePath();
  ctx.globalAlpha = p.triangleOpacity;
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Dashed triangle stroke
  ctx.setLineDash([p.dashLength, p.dashGap]);
  ctx.strokeStyle = fillColor;
  ctx.lineWidth = p.strokeWidth;
  ctx.stroke();
  ctx.setLineDash([]);

  // Apex dot
  ctx.beginPath();
  ctx.arc(apex.x, apex.y, p.apexRadius, 0, Math.PI * 2);
  ctx.fillStyle = fillColor;
  ctx.fill();

  // Handle extension lines (dotted)
  ctx.setLineDash([p.dashGap / 2, p.dashGap]);
  ctx.strokeStyle = fillColor;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = p.strokeWidth * 0.7;
  ctx.beginPath();
  drawLine(ctx, P0, apex);
  ctx.stroke();
  ctx.beginPath();
  drawLine(ctx, P3, apex);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // Violation markers
  if (state.highlightViolations) {
    if (p1Outside) drawViolationMarker(ctx, P1, p);
    if (p2Outside) drawViolationMarker(ctx, P2, p);
  }
}

function drawViolationMarker(ctx, pt, p) {
  const r = p.apexRadius * 1.8;
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = p.violationColor;
  ctx.lineWidth = p.strokeWidth * 1.5;
  ctx.stroke();

  // Cross
  ctx.beginPath();
  ctx.moveTo(pt.x - r * 0.6, pt.y - r * 0.6);
  ctx.lineTo(pt.x + r * 0.6, pt.y + r * 0.6);
  ctx.moveTo(pt.x + r * 0.6, pt.y - r * 0.6);
  ctx.lineTo(pt.x - r * 0.6, pt.y + r * 0.6);
  ctx.strokeStyle = p.violationColor;
  ctx.stroke();
}

function drawSCurveTriangles(ctx, P0, P1, P2, P3, p) {
  const M = { x: (P0.x + P3.x) / 2, y: (P0.y + P3.y) / 2 };

  // Triangle A: P0 — M — P1
  drawHalfTriangle(ctx, P0, M, P1, p.sCurveColor, p);
  // Triangle B: P3 — M — P2
  drawHalfTriangle(ctx, P3, M, P2, p.sCurveColor, p);

  // S-curve label
  if (state.showSCurveLabels) {
    ctx.save();
    ctx.translate(M.x, M.y);
    // The glyph space has y pointing up: flip it, or the text is mirrored.
    ctx.scale(1, -1);
    ctx.font = `${p.fontSize}px sans-serif`;
    ctx.fillStyle = p.sCurveColor;
    ctx.globalAlpha = 0.7;
    ctx.textAlign = "center";
    ctx.fillText("S", 0, -p.fontSize / 2);
    ctx.restore();
  }
}

function drawHalfTriangle(ctx, A, B, C, color, p) {
  ctx.beginPath();
  ctx.moveTo(A.x, A.y);
  ctx.lineTo(B.x, B.y);
  ctx.lineTo(C.x, C.y);
  ctx.closePath();
  ctx.globalAlpha = p.triangleOpacity * 0.7;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.setLineDash([p.dashLength, p.dashGap]);
  ctx.strokeStyle = color;
  ctx.lineWidth = p.strokeWidth;
  ctx.stroke();
  ctx.setLineDash([]);
}
