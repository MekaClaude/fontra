// Control Grid visualization layer.

import { installLayer } from "../_shared/layer.js";
import { axisLines, evenlySpacedLines, snapLinesToMetrics } from "./grid-math.js";
import { glyphEnabled, state } from "./grid-store.js";
import { translate } from "./texts.js";

export const LAYER_IDENTIFIER = "com.fontra.plugins.control-grid.overlay";

export const layerDef = {
  identifier: LAYER_IDENTIFIER,
  name: translate("Control grid"),
  selectionFunc: (visContext) => visContext.glyphsBySelectionMode?.editing || [],
  userSwitchable: true,
  defaultOn: true,
  zIndex: 120,
  draw: drawControlGrid,
};

// The draw callback is a module function, so the font controller (needed for
// unitsPerEm) is kept here when the layer is registered.
let fontController = null;

export function registerLayer(editor) {
  fontController = editor.fontController || null;
  installLayer(editor, layerDef, translate("Control Grid"));
}

// One path per color: a stroke call per line is the expensive part of a
// dense grid.
function drawLines(context, lines, { from, to, horizontal, color, majorColor, unit }) {
  for (const major of [false, true]) {
    const group = lines.filter((line) => !!line.major === major);
    if (!group.length) {
      continue;
    }
    context.lineWidth = major ? 1.5 * unit : unit;
    context.strokeStyle = major ? majorColor : color;
    context.beginPath();
    for (const { position } of group) {
      if (horizontal) {
        context.moveTo(from, position);
        context.lineTo(to, position);
      } else {
        context.moveTo(position, from);
        context.lineTo(position, to);
      }
    }
    context.stroke();
  }
}

// The line metrics of the font source at the current location: the same
// values the Line metrics layer shows. (`fontController.metaInfo` is the
// font's names and version; it has no vertical metrics.)
function getLineMetrics(model) {
  const metrics = model?.fontSourceInstance?.lineMetricsHorizontalLayout || {};
  const values = {};
  for (const [name, metric] of Object.entries(metrics)) {
    if (Number.isFinite(metric?.value)) {
      values[name] = metric.value;
    }
  }
  return values;
}

// The space the letter is designed in: the line-metrics box (advance width by
// ascender..descender), padded on every side, shifted by the origin offset.
function getLetterBox(positionedGlyph, settings, lineMetrics) {
  const unitsPerEm = fontController?.unitsPerEm || 1000;

  let ascender = lineMetrics.ascender ?? unitsPerEm * 0.8;
  let descender = lineMetrics.descender ?? unitsPerEm * -0.2;
  if (!(ascender > descender)) {
    ascender = unitsPerEm * 0.8;
    descender = unitsPerEm * -0.2;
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

// Where vertical lines can snap: the origin, the advance width, and the left
// and right edges of the outline.
function getColumnTargets(positionedGlyph) {
  const glyph = positionedGlyph.glyph;
  return [0, glyph?.xAdvance, glyph?.bounds?.xMin, glyph?.bounds?.xMax].filter(
    Number.isFinite
  );
}

// Snap only the interior lines: the box edges must keep their rectangle.
function snapInteriorLines(lines, metrics, threshold) {
  if (lines.length < 3) {
    return lines;
  }
  const interior = snapLinesToMetrics(lines.slice(1, -1), metrics, threshold);
  return [lines[0], ...interior, lines[lines.length - 1]];
}

/**
 * The lines of the grid, in glyph units. `view` is the area to cover when the
 * grid is not confined to the letter box.
 */
function getGridLines(positionedGlyph, settings, lineMetrics, view) {
  const letterBox = settings.letterBox
    ? getLetterBox(positionedGlyph, settings, lineMetrics)
    : null;
  const snap = letterBox && settings.snap;
  let columns = [];
  let rows = [];

  if (settings.showColumns) {
    columns = letterBox
      ? evenlySpacedLines({
          min: letterBox.xMin,
          max: letterBox.xMax,
          count: settings.columnLines,
          majorEvery: settings.majorEvery,
        })
      : axisLines({
          min: view.xMin,
          max: view.xMax,
          spacing: settings.columnSpacing,
          offset: settings.offsetX,
          majorEvery: settings.majorEvery,
        });
    if (snap) {
      const step =
        (letterBox.xMax - letterBox.xMin) / Math.max(settings.columnLines - 1, 1);
      columns = snapInteriorLines(columns, getColumnTargets(positionedGlyph), step / 3);
    }
  }

  if (settings.showRows) {
    rows = letterBox
      ? evenlySpacedLines({
          min: letterBox.yMin,
          max: letterBox.yMax,
          count: settings.rowLines,
          majorEvery: settings.majorEvery,
        })
      : axisLines({
          min: view.yMin,
          max: view.yMax,
          spacing: settings.rowSpacing,
          offset: settings.offsetY,
          majorEvery: settings.majorEvery,
        });
    if (snap) {
      const step =
        (letterBox.yMax - letterBox.yMin) / Math.max(settings.rowLines - 1, 1);
      rows = snapInteriorLines(
        rows,
        [...new Set([0, ...Object.values(lineMetrics)])],
        step / 3
      );
    }
  }

  return { letterBox, columns, rows };
}

/**
 * The grid lines for the editor's snapping, or null when the grid is not on
 * this glyph or the user did not ask for it.
 */
export function getSnapLines({ positionedGlyph, model }) {
  const settings = state.settings;
  if (!settings.snapPoints || !glyphEnabled(positionedGlyph.glyphName)) {
    return null;
  }
  // Without a letter box the grid has no end: cover the space a letter needs.
  const unitsPerEm = fontController?.unitsPerEm || 1000;
  const view = {
    xMin: -unitsPerEm,
    xMax: (positionedGlyph.glyph?.xAdvance || 0) + unitsPerEm,
    yMin: -unitsPerEm,
    yMax: 2 * unitsPerEm,
  };
  const { columns, rows } = getGridLines(
    positionedGlyph,
    settings,
    getLineMetrics(model),
    view
  );
  return {
    label: "grid",
    x: columns.map(({ position }) => position),
    y: rows.map(({ position }) => position),
  };
}

function drawControlGrid({ context, positionedGlyph, model, controller }) {
  const glyphName = positionedGlyph.glyphName;
  if (!glyphName || !glyphEnabled(glyphName)) {
    return;
  }

  const settings = state.settings;
  if (!settings.showColumns && !settings.showRows && !settings.letterBox) {
    return;
  }
  const viewBox = controller.getViewBox();
  const lineMetrics = getLineMetrics(model);
  context.globalAlpha = settings.opacity / 100;

  // The context is already translated to the glyph origin: bring the view
  // box into glyph coordinates.
  const xMin = viewBox.xMin - positionedGlyph.x;
  const xMax = viewBox.xMax - positionedGlyph.x;
  const yMin = viewBox.yMin - positionedGlyph.y;
  const yMax = viewBox.yMax - positionedGlyph.y;

  // One screen pixel, expressed in glyph units: the canvas context is
  // scaled by the magnification, so lines stay hairlines at any zoom.
  const unit = 1 / (controller.magnification || 1);

  const { letterBox, columns, rows } = getGridLines(
    positionedGlyph,
    settings,
    lineMetrics,
    { xMin, xMax, yMin, yMax }
  );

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

  drawLines(context, columns, {
    from: letterBox ? letterBox.yMin : yMin,
    to: letterBox ? letterBox.yMax : yMax,
    horizontal: false,
    color: settings.columnColor,
    majorColor: settings.majorColor,
    unit,
  });
  drawLines(context, rows, {
    from: letterBox ? letterBox.xMin : xMin,
    to: letterBox ? letterBox.xMax : xMax,
    horizontal: true,
    color: settings.rowColor,
    majorColor: settings.majorColor,
    unit,
  });
}
