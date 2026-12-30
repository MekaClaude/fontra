// commonform-layer.js
//
// The canvas layer of the Commonform plugin.
//
// It highlights the *common forms* that the last search found: for every
// glyph on the canvas that matched the query shape, the matching contour is
// drawn in a colour that says how well it matched.
//
//   identical  — the same drawing, node for node
//   same       — the same shape, within the tolerance
//   near       — close enough to be worth a look
//
// Plugins are loaded by the editor with a *native* dynamic import, so bare
// specifiers such as `@fontra/editor/...` cannot be resolved here (the editor's
// import map only maps `fontra/`). Everything this plugin needs is therefore
// either inlined below or reached through the editor instance handed to
// `registerPlugin()`.

import { installLayer } from "../_shared/layer.js";
import { state, tierEnabled } from "./commonform-state.js";
import { translate } from "./texts.js";

export const LAYER_IDENTIFIER = "com.fontra.plugins.commonform.highlight";

const layerDef = {
  identifier: LAYER_IDENTIFIER,
  name: "Commonform",
  selectionFunc: glyphSelector("all"),
  userSwitchable: true,
  defaultOn: true,
  zIndex: 205,
  // screenParameters are multiplied by the canvas scale factor, so they may
  // only contain numbers (see visualization-layers.js:56-77).
  screenParameters: {
    strokeWidth: 1.5,
    dashLength: 5,
    dashGap: 4,
    markerSize: 5,
    glowWidth: 6,
  },
  colors: {
    identicalColor: "#1D9E75",
    sameColor: "#185FA5",
    nearColor: "#B8860B",
    mirroredColor: "#E24B4A",
  },
  colorsDarkMode: {
    identicalColor: "#3ECF9E",
    sameColor: "#8FC7FF",
    nearColor: "#E0B155",
    mirroredColor: "#FF6B6B",
  },

  draw({ context, positionedGlyph, parameters, model, controller }) {
    const glyphName = positionedGlyph.glyphName;
    const matches = state.matchesByGlyph.get(glyphName);
    if (!matches?.length) {
      return;
    }

    const glyph = positionedGlyph.glyph;
    const path = glyph?.path;
    if (!path) {
      return;
    }

    context.save();
    context.lineWidth = parameters.strokeWidth;

    for (const match of matches) {
      if (!tierEnabled(match)) {
        continue;
      }
      const color = colorFor(match, parameters);
      context.strokeStyle = color;
      context.setLineDash(
        match.tier.startsWith("identical")
          ? []
          : [parameters.dashLength, parameters.dashGap]
      );

      // The matched contour, drawn in the glyph's own space.
      strokeContour(context, glyph, match.contourIndex);
    }

    context.setLineDash([]);
    context.restore();
  },
};

function colorFor(match, parameters) {
  if (match.mirrored) {
    return parameters.mirroredColor;
  }
  if (match.tier.startsWith("identical")) {
    return parameters.identicalColor;
  }
  if (match.tier.startsWith("same")) {
    return parameters.sameColor;
  }
  return parameters.nearColor;
}

// A glyph instance is replaced when the glyph changes, so the outline of a
// matched contour is built once instead of on every frame.
const contourPaths = new WeakMap(); // glyph instance -> Map(contourIndex -> Path2D)

function strokeContour(context, glyph, contourIndex) {
  if (!globalThis.Path2D) {
    context.beginPath();
    traceContour(context, glyph.path, contourIndex);
    context.stroke();
    return;
  }
  let paths = contourPaths.get(glyph);
  if (!paths) {
    paths = new Map();
    contourPaths.set(glyph, paths);
  }
  let path = paths.get(contourIndex);
  if (!path) {
    path = new Path2D();
    traceContour(path, glyph.path, contourIndex);
    paths.set(contourIndex, path);
  }
  context.stroke(path);
}

function traceContour(target, path, contourIndex) {
  segmentsOfContour(path, contourIndex).forEach(({ type, points }, index) => {
    if (!index) {
      target.moveTo(points[0].x, points[0].y);
    }
    const rest = points.slice(1).flatMap((point) => [point.x, point.y]);
    if (type === "line") {
      target.lineTo(...rest);
    } else if (type === "quad") {
      target.quadraticCurveTo(...rest);
    } else if (type === "cubic") {
      target.bezierCurveTo(...rest);
    }
  });
}

function segmentsOfContour(path, contourIndex) {
  if (!path?.iterContourDecomposedSegments) {
    return [];
  }
  // Guard against a stale contour index (contour deleted after the search,
  // empty/dummy glyph, out-of-range index): the underlying iterator throws.
  if (!Number.isInteger(contourIndex) || contourIndex < 0) {
    return [];
  }
  if (typeof path.numContours === "number" && contourIndex >= path.numContours) {
    return [];
  }
  const segments = [];
  try {
    for (const segment of path.iterContourDecomposedSegments(contourIndex)) {
      segments.push({ type: segment.type, points: segment.points });
    }
  } catch (e) {
    return [];
  }
  return segments;
}

// `glyphSelector` selects the glyphs that are in a given selection mode. It is
// tiny, so it is inlined rather than imported from the editor bundle
// (visualization-layer-definitions.js:40-45).
function glyphSelector(selectionMode) {
  return (visContext, layer) => {
    const glyphs = visContext.glyphsBySelectionMode[selectionMode] || [];
    return layer.selectionFilter ? glyphs.filter(layer.selectionFilter) : glyphs;
  };
}

/** Register the highlight layer with the running editor. */
export function registerLayer(editor) {
  installLayer(editor, layerDef, "Commonform");
}
