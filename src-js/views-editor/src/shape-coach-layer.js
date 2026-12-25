// The marks Shape Coach draws on the canvas.

import { applicationSettings } from "@fontra/core/application-settings.js";
import { parseSelection } from "@fontra/core/utils.ts";
import { analyzeShape, describeShort } from "./shape-coach.js";
import { drawCanvasLabel } from "./snapping.js";
import {
  glyphSelector,
  registerVisualizationLayerDefinition,
} from "./visualization-layer-definitions.js";

export const SHAPE_COACH_LAYER = "fontra.shape.coach";

// The analysis of a glyph is kept until the glyph changes (every edit makes a
// new glyph controller), so panning and zooming cost nothing.
const analyzed = new WeakMap();

/** All findings for a positioned glyph, without the kinds the user hid. */
export function getFindings(model, glyph) {
  if (!glyph?.path) {
    return [];
  }
  const lineMetrics = model.fontSourceInstance?.lineMetricsHorizontalLayout;
  const hiddenKinds = applicationSettings.shapeCoachHiddenKinds;
  let entry = analyzed.get(glyph);
  if (
    !entry ||
    entry.path !== glyph.path ||
    entry.lineMetrics !== lineMetrics ||
    entry.hiddenKinds !== hiddenKinds
  ) {
    const findings = analyzeShape(glyph.path, {
      lineMetrics,
      unitsPerEm: model.fontController?.unitsPerEm || 1000,
    }).filter(({ kind }) => !hiddenKinds?.includes(kind));
    entry = { path: glyph.path, lineMetrics, hiddenKinds, findings };
    analyzed.set(glyph, entry);
  }
  return entry.findings;
}

registerVisualizationLayerDefinition({
  identifier: SHAPE_COACH_LAYER,
  name: "sidebar.user-settings.glyph.shape-coach",
  selectionFunc: glyphSelector("editing"),
  userSwitchable: true,
  defaultOn: true,
  zIndex: 690,
  screenParameters: {
    strokeWidth: 3,
    thinWidth: 1.5,
    radius: 8,
    dotRadius: 3,
    fontSize: 11,
    offset: 12,
  },
  colors: {
    goodColor: "#12875A",
    hintColor: "#1668C7",
    fixColor: "#C2570C",
    labelColor: "#FFF",
  },
  colorsDarkMode: {
    goodColor: "#3ECF9E",
    hintColor: "#6CB2FF",
    fixColor: "#FFA24D",
    labelColor: "#000",
  },
  draw: ({ context, positionedGlyph, parameters, model }) => {
    const findings = getFindings(model, positionedGlyph.glyph);
    if (!findings.length) {
      return;
    }
    const selected = new Set(parseSelection(model.selection).point);
    const hovered = new Set(parseSelection(model.hoverSelection).point);
    const labels = [];

    // The good ones first, so that a problem is never drawn underneath
    for (let i = findings.length - 1; i >= 0; i--) {
      const finding = findings[i];
      const color = parameters[`${finding.level}Color`];
      const isActive = finding.key === model.shapeCoachActiveKey;
      const isTouched = finding.points.some(
        (index) => selected.has(index) || hovered.has(index)
      );
      drawMark(context, finding, color, isActive, parameters);
      // Labels stay readable by showing only what matters: problems with the
      // line metrics always, the rest for the points in hand.
      if (isActive || isTouched || finding.kind === "line-off-line") {
        labels.push([finding, color]);
      }
    }
    for (const [finding, color] of labels) {
      drawCanvasLabel(context, describeShort(finding), {
        x: finding.x + parameters.offset,
        y: finding.y + parameters.offset,
        fontSize: parameters.fontSize,
        background: color,
        color: parameters.labelColor,
      });
    }
  },
});

function drawMark(context, finding, color, isActive, parameters) {
  const { x, y, line, metric, level } = finding;
  context.strokeStyle = color;
  context.fillStyle = color;

  if (line) {
    context.lineWidth = parameters.strokeWidth;
    context.beginPath();
    context.moveTo(line[0].x, line[0].y);
    context.lineTo(line[1].x, line[1].y);
    context.stroke();
  }

  if (finding.kind === "line-off-line" || finding.kind === "round-short") {
    // The gap between the shape and the line it nearly reaches
    context.lineWidth = parameters.thinWidth;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x, metric.value);
    context.moveTo(x - parameters.radius, metric.value);
    context.lineTo(x + parameters.radius, metric.value);
    context.stroke();
  }

  if (level === "good") {
    if (!line) {
      context.beginPath();
      context.arc(x, y, parameters.dotRadius, 0, 2 * Math.PI);
      context.fill();
    }
  } else if (!line || isActive) {
    context.lineWidth = parameters.thinWidth;
    context.beginPath();
    context.arc(x, y, parameters.radius, 0, 2 * Math.PI);
    context.stroke();
  }

  if (isActive) {
    context.globalAlpha = 0.25;
    context.beginPath();
    context.arc(x, y, parameters.radius * 2, 0, 2 * Math.PI);
    context.fill();
    context.globalAlpha = 1;
  }
}
