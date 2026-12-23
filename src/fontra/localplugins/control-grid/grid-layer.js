// Control Grid visualization layer.
//
// Plug-ins load after the editor was constructed, so the layer is pushed
// into the live definitions array by hand (mirroring the sketch-layer
// plug-in) instead of going through the editor's registerVisualizationLayer
// API.

import { axisLines, evenlySpacedLines, snapLinesToMetrics } from "./grid-math.js";
import { glyphEnabled, state } from "./grid-store.js";

export const LAYER_IDENTIFIER = "com.fontra.plugins.control-grid.overlay";

export const layerDef = {
  identifier: LAYER_IDENTIFIER,
  name: "Control grid",
  selectionFunc: (visContext) =>
    visContext.glyphsBySelectionMode?.editing || [],
  userSwitchable: true,
  defaultOn: true,
  zIndex: 120,
  draw: drawControlGrid,
};

// The draw callback is a module function, so the font controller (needed for
// unitsPerEm and the em-space metrics of the letter box) is kept here when
// the layer is registered.
let fontController = null;

export function registerLayer(editor) {
  fontController = editor.fontController || null;

  const visualizationLayers = editor.visualizationLayers;
  if (!visualizationLayers) {
    console.warn("[Control Grid] editor.visualizationLayers not available");
    return;
  }

  const definitions = visualizationLayers.definitions;
  const existing = definitions.findIndex(
    (def) => def.identifier === LAYER_IDENTIFIER
  );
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

function strokeLine(context, x1, y1, x2, y2) {
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();
}

function drawLines(context, lines, { from, to, horizontal, color, majorColor, unit }) {
  for (const line of lines) {
    context.lineWidth = line.major ? 1.5 * unit : unit;
    context.strokeStyle = line.major ? majorColor : color;
    if (horizontal) {
      strokeLine(context, from, line.position, to, line.position);
    } else {
      strokeLine(context, line.position, from, line.position, to);
    }
  }
}

// The space the letter is designed in: the line-metrics box (advance width by
// ascender..descender), padded on every side, shifted by the origin offset.
function getLetterBox(positionedGlyph, settings) {
  const metaInfo = fontController?.metaInfo || {};
  const unitsPerEm = fontController?.unitsPerEm || metaInfo.unitsPerEm || 1000;

  let ascender = metaInfo.ascender ?? unitsPerEm;
  let descender = metaInfo.descender ?? 0;
  if (!(ascender > descender)) {
    ascender = unitsPerEm;
    descender = 0;
  }

  const advanceWidth = positionedGlyph.glyph?.xAdvance || 0;
  const padding = settings.padding || 0;

  return {
    xMin: -padding + settings.offsetX,
    xMax: advanceWidth + padding + settings.offsetX,
    yMin: descender - padding + settings.offsetY,
    yMax: ascender + padding + settings.offsetY,
  };
}

// The font's horizontal metric lines, the ones the Line metrics layer shows.
function getMetricLines() {
  const metaInfo = fontController?.metaInfo || {};
  const values = [
    0,
    metaInfo.xHeight,
    metaInfo.capHeight,
    metaInfo.ascender,
    metaInfo.descender,
  ].filter((value) => Number.isFinite(value));
  return [...new Set(values)];
}

// Snap only the interior lines: the box edges must keep their rectangle.
function snapInteriorLines(lines, metrics, threshold) {
  if (lines.length < 3) {
    return lines;
  }
  const interior = snapLinesToMetrics(lines.slice(1, -1), metrics, threshold);
  return [lines[0], ...interior, lines[lines.length - 1]];
}

function drawControlGrid({ context, positionedGlyph, controller }) {
  const glyphName = positionedGlyph.glyphName;
  if (!glyphName || !glyphEnabled(glyphName)) {
    return;
  }

  const settings = state.settings;
  const viewBox = controller.getViewBox();

  // The context is already translated to the glyph origin: bring the view
  // box into glyph coordinates.
  const xMin = viewBox.xMin - positionedGlyph.x;
  const xMax = viewBox.xMax - positionedGlyph.x;
  const yMin = viewBox.yMin - positionedGlyph.y;
  const yMax = viewBox.yMax - positionedGlyph.y;

  // One screen pixel, expressed in glyph units: the canvas context is
  // scaled by the magnification, so lines stay hairlines at any zoom.
  const unit = 1 / (controller.magnification || 1);

  const letterBox = settings.letterBox
    ? getLetterBox(positionedGlyph, settings)
    : null;

  if (letterBox) {
    // Larger than the line-metrics box by the padding, so it is easy to tell
    // apart.
    context.lineWidth = 1.5 * unit;
    context.strokeStyle = settings.boxColor;
    context.strokeRect(
      letterBox.xMin,
      letterBox.yMin,
      letterBox.xMax - letterBox.xMin,
      letterBox.yMax - letterBox.yMin
    );
  }

  const metrics = letterBox && settings.snap ? getMetricLines() : [];

  if (settings.showColumns) {
    let lines = letterBox
      ? evenlySpacedLines({
          min: letterBox.xMin,
          max: letterBox.xMax,
          count: settings.columnLines,
          majorEvery: settings.majorEvery,
        })
      : axisLines({
          min: xMin,
          max: xMax,
          spacing: settings.columnSpacing,
          offset: settings.offsetX,
          majorEvery: settings.majorEvery,
        });
    if (metrics.length) {
      const step = (letterBox.xMax - letterBox.xMin) / Math.max(settings.columnLines - 1, 1);
      lines = snapInteriorLines(lines, metrics, step / 3);
    }
    drawLines(context, lines, {
      from: letterBox ? letterBox.yMin : yMin,
      to: letterBox ? letterBox.yMax : yMax,
      horizontal: false,
      color: settings.columnColor,
      majorColor: settings.majorColor,
      unit,
    });
  }

  if (settings.showRows) {
    let lines = letterBox
      ? evenlySpacedLines({
          min: letterBox.yMin,
          max: letterBox.yMax,
          count: settings.rowLines,
          majorEvery: settings.majorEvery,
        })
      : axisLines({
          min: yMin,
          max: yMax,
          spacing: settings.rowSpacing,
          offset: settings.offsetY,
          majorEvery: settings.majorEvery,
        });
    if (metrics.length) {
      const step = (letterBox.yMax - letterBox.yMin) / Math.max(settings.rowLines - 1, 1);
      lines = snapInteriorLines(lines, metrics, step / 3);
    }
    drawLines(context, lines, {
      from: letterBox ? letterBox.xMin : xMin,
      to: letterBox ? letterBox.xMax : xMax,
      horizontal: true,
      color: settings.rowColor,
      majorColor: settings.majorColor,
      unit,
    });
  }
}
