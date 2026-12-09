// The Puppet Stroke visualization layer: draws each glyph's spine as a
// dotted chain with ringed bone-dots (the myscript artwork's visual
// language), a width tick through every dot, and — while puppet mode is
// on — the live rebuilt outline the spine currently implies.

import { buildOutline, interpolateStroke } from "./puppet-geometry.js";
import { state, strokesFor } from "./puppet-store.js";

export const LAYER_IDENTIFIER = "com.fontra.plugins.puppet-stroke.overlay";

export const layerDef = {
  identifier: LAYER_IDENTIFIER,
  name: "Puppet stroke",
  selectionFunc: (visContext) => visContext.glyphsBySelectionMode?.all || [],
  userSwitchable: true,
  defaultOn: true,
  zIndex: 530,
  draw: drawPuppets,
};

/**
 * Register the layer with the running editor (same approach as the
 * sketch-layer plugin: splice into the live definitions, sorted by
 * zIndex, and make sure the visibility setting exists and is on).
 */
export function registerLayer(editor) {
  const visualizationLayers = editor.visualizationLayers;
  if (!visualizationLayers) {
    console.warn("[Puppet Stroke] editor.visualizationLayers not available");
    return;
  }
  const definitions = visualizationLayers.definitions;
  const existing = definitions.findIndex((def) => def.identifier === LAYER_IDENTIFIER);
  if (existing >= 0) {
    definitions.splice(existing, 1, layerDef);
  } else {
    let index = definitions.length;
    for (let i = 0; i < definitions.length; i++) {
      if (definitions[i].zIndex > layerDef.zIndex) {
        index = i;
        break;
      }
    }
    definitions.splice(index, 0, layerDef);
  }
  const settings = editor.visualizationLayersSettings;
  if (settings && settings.model[LAYER_IDENTIFIER] === undefined) {
    settings.model[LAYER_IDENTIFIER] = true;
  }
  const enabled = settings?.model?.[LAYER_IDENTIFIER] !== false;
  visualizationLayers.toggle(LAYER_IDENTIFIER, enabled);
}

export function drawPuppets({ context, positionedGlyph, controller }) {
  const projectId = state.projectId;
  if (!projectId) return;
  const glyphName = positionedGlyph.glyphName;
  const strokes = strokesFor(projectId, glyphName);
  if (!strokes.length) return;
  const magnification = controller?.magnification || 1;
  const showOutline = state.mode;

  strokes.forEach((stroke, strokeIndex) => {
    if (showOutline && stroke.points.length >= 2) {
      drawOutline(context, stroke, magnification);
    }
    drawSpine(context, stroke, glyphName, strokeIndex, magnification);
  });
}

function drawOutline(context, stroke, magnification) {
  const samples = interpolateStroke(stroke.points);
  const ring = buildOutline(samples, { capStart: stroke.capStart, capEnd: stroke.capEnd });
  if (ring.length < 3) return;
  context.beginPath();
  context.moveTo(ring[0].x, ring[0].y);
  for (let i = 1; i < ring.length; i++) context.lineTo(ring[i].x, ring[i].y);
  context.closePath();
  context.fillStyle = "rgba(0,180,255,0.18)";
  context.fill();
  context.strokeStyle = "#0099FF";
  context.lineWidth = Math.max(1, 1 / magnification);
  context.stroke();
}

function drawSpine(context, stroke, glyphName, strokeIndex, magnification) {
  const points = stroke.points;
  if (!points.length) return;
  const invMag = 1 / magnification;

  if (points.length >= 2) {
    const samples = interpolateStroke(points);
    context.beginPath();
    context.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i < samples.length; i++) context.lineTo(samples[i].x, samples[i].y);
    context.strokeStyle = "rgba(255,105,180,0.85)";
    context.lineWidth = Math.max(1, 1 * invMag);
    context.setLineDash([4 * invMag, 3 * invMag]);
    context.stroke();
    context.setLineDash([]);
  }

  points.forEach((dot, pointIndex) => {
    // Width tick: a short bar through the dot, ⟂ to the spine, length = w.
    const prev = points[Math.max(0, pointIndex - 1)];
    const next = points[Math.min(points.length - 1, pointIndex + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (dot.w / 2);
    const ny = (dx / len) * (dot.w / 2);
    context.beginPath();
    context.moveTo(dot.x - nx, dot.y - ny);
    context.lineTo(dot.x + nx, dot.y + ny);
    context.strokeStyle = "rgba(0,200,255,0.7)";
    context.lineWidth = Math.max(1, 1 * invMag);
    context.stroke();

    // Bone dot: ring + centre, screen-constant size (like the artwork).
    const selected =
      state.selectedDot?.glyphName === glyphName &&
      state.selectedDot?.strokeIndex === strokeIndex &&
      state.selectedDot?.pointIndex === pointIndex;
    const r = 7 * invMag;
    context.beginPath();
    context.arc(dot.x, dot.y, r, 0, Math.PI * 2);
    context.fillStyle = selected ? "#FF69B4" : "rgba(255,255,255,0.85)";
    context.fill();
    context.strokeStyle = selected ? "#C2187A" : "rgba(20,20,30,0.75)";
    context.lineWidth = Math.max(1.2, 1.4 * invMag);
    context.stroke();
    context.beginPath();
    context.arc(dot.x, dot.y, Math.max(1.2, 2 * invMag), 0, Math.PI * 2);
    context.fillStyle = "rgba(20,20,30,0.85)";
    context.fill();
  });
}
