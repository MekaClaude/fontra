// Snapping while drawing and dragging. The geometry is in snap-engine.js; this
// is the part that knows about the scene, the settings and the canvas.
//
// Hold Ctrl (Cmd on the Mac) while dragging to switch snapping off for a
// moment.

import { commandKeyProperty, parseSelection } from "@fontra/core/utils.ts";
import {
  buildSnapTargets,
  getHandleAnchorIndex,
  getMovingPoints,
  hasCurvePoint,
  isSlidingHandle,
  snapDelta,
} from "./snap-engine.js";
import {
  glyphSelector,
  registerVisualizationLayerDefinition,
} from "./visualization-layer-definitions.js";

const SNAP_DISTANCE = 8; // screen pixels
const NO_DELTA = Object.freeze({ x: 0, y: 0 });

/** The one Snapping object of an editor, made when it is first needed. */
export function getSnapping(sceneController) {
  sceneController.snapping ??= new Snapping(sceneController);
  return sceneController.snapping;
}

export class Snapping {
  constructor(sceneController) {
    this.sceneController = sceneController;
    this.sceneModel = sceneController.sceneModel;
    this.settings = sceneController.applicationSettings;
    this._providers = new Set();
    sceneController.applicationSettingsController?.addKeyListener(
      ["snapping", "snapToMetrics", "snapToPoints", "snapToGuides"],
      () => this.invalidate()
    );
  }

  /**
   * Let a plug-in add lines to snap to. `provider({ positionedGlyph, model })`
   * returns { x: [...], y: [...], label } in glyph units, or nothing. Returns
   * a function that removes the provider.
   */
  addProvider(provider) {
    this._providers.add(provider);
    this.invalidate();
    return () => {
      this._providers.delete(provider);
      this.invalidate();
    };
  }

  /** Forget the cached targets, after something they depend on changed. */
  invalidate() {
    this._cache = null;
  }

  isActive(event) {
    return this.settings.snapping && !event?.[commandKeyProperty];
  }

  _buildTargets(options) {
    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
    const glyph = positionedGlyph?.glyph;
    if (!glyph) {
      return null;
    }
    const fontSource = this.sceneModel.fontSourceInstance;
    const extraLines = [];
    for (const provider of this._providers) {
      try {
        extraLines.push(provider({ positionedGlyph, model: this.sceneModel }));
      } catch (error) {
        console.error("A snapping provider failed and was removed.", error);
        this._providers.delete(provider);
      }
    }
    return buildSnapTargets({
      path: glyph.path,
      componentsPath: glyph.componentsPath,
      lineMetrics: fontSource?.lineMetricsHorizontalLayout,
      xAdvance: glyph.xAdvance,
      guidelines: [...(glyph.guidelines || []), ...(fontSource?.guidelines || [])],
      extraLines,
      options: {
        metrics: this.settings.snapToMetrics,
        points: this.settings.snapToPoints,
        guides: this.settings.snapToGuides,
      },
      ...options,
    });
  }

  /** Start dragging the selection. Call before the glyph is changed. */
  startDrag({ path, selection, clickedPointIndex }) {
    const glyph = this.sceneModel.getSelectedPositionedGlyph()?.glyph;
    const { point, component, anchor, guideline } = parseSelection(selection);
    const pointIndices = (point || []).filter((index) => index < path.numPoints);
    let sources = [];
    let anchorPoint;
    let isHandle = false;

    const pointIndex =
      clickedPointIndex ?? (pointIndices.length === 1 ? pointIndices[0] : undefined);
    if (pointIndex !== undefined && pointIndex < path.numPoints) {
      sources = isSlidingHandle(path, pointIndex) ? [] : [path.getPoint(pointIndex)];
      const anchorIndex = getHandleAnchorIndex(path, pointIndex);
      isHandle = anchorIndex !== undefined;
      if (anchorIndex !== undefined && !pointIndices.includes(anchorIndex)) {
        anchorPoint = path.getPoint(anchorIndex);
      }
    } else if (guideline?.length && !pointIndices.length) {
      const guide = glyph?.guidelines?.[guideline[0]];
      sources = guide ? [{ x: guide.x, y: guide.y }] : [];
    } else {
      // Nothing specific was grabbed: any side of the selection may snap.
      const bounds = glyph?.getSelectionBounds(selection);
      if (bounds) {
        sources = [
          { x: bounds.xMin, y: bounds.yMin },
          { x: bounds.xMax, y: bounds.yMax },
        ];
      }
    }

    const targets = sources.length
      ? this._buildTargets({
          path,
          excludedPoints: getMovingPoints(path, pointIndices),
          anchorPoint,
          isHandle,
          allowOvershoot:
            !pointIndices.length ||
            hasCurvePoint(path, pointIndex !== undefined ? [pointIndex] : pointIndices),
          ...(component?.length ? { componentsPath: null } : {}),
          ...(guideline?.length ? { guidelines: [] } : {}),
        })
      : null;
    return new SnapDrag(this, targets, sources);
  }

  /** Start resizing: only the dragged sides of the selection snap. */
  startResize({ path, selection, source, axes }) {
    const { point, component } = parseSelection(selection);
    const pointIndices = (point || []).filter((index) => index < path.numPoints);
    const targets = this._buildTargets({
      path,
      excludedPoints: getMovingPoints(path, pointIndices),
      ...(component?.length ? { componentsPath: null } : {}),
    });
    return new SnapDrag(this, targets, [source], axes);
  }

  /** Snap a loose point, for tools that draw something new. */
  snapPoint(point, event) {
    if (!point || !this.isActive(event) || event?.shiftKey) {
      this.clear();
      return point;
    }
    const glyph = this.sceneModel.getSelectedPositionedGlyph()?.glyph;
    const metrics = this.sceneModel.fontSourceInstance;
    if (this._cache?.glyph !== glyph || this._cache?.metrics !== metrics) {
      this._cache = { glyph, metrics, targets: this._buildTargets() };
    }
    return this._snap(this._cache.targets, [point], NO_DELTA, point);
  }

  /** Snap a handle that is being pulled out of `anchorPoint`. */
  snapHandle(point, anchorPoint, event) {
    if (!point || !anchorPoint || !this.isActive(event) || event?.shiftKey) {
      this.clear();
      return point;
    }
    const targets = buildSnapTargets({
      anchorPoint,
      isHandle: true,
      options: { points: false, guides: false },
    });
    return this._snap(targets, [point], NO_DELTA, point);
  }

  _snap(targets, sources, delta, point) {
    if (!targets) {
      return point;
    }
    const snapped = snapDelta(targets, sources, delta, this.tolerance);
    this.show(snapped);
    return { ...point, x: point.x + snapped.delta.x, y: point.y + snapped.delta.y };
  }

  get tolerance() {
    return SNAP_DISTANCE * this.sceneController.onePixelUnit;
  }

  show(snapped) {
    const lines = [];
    for (const axis of ["x", "y"]) {
      const snap = snapped[axis];
      if (snap) {
        lines.push({
          axis,
          target: snap.target,
          point: {
            x: snap.source.x + snapped.delta.x,
            y: snap.source.y + snapped.delta.y,
          },
        });
      }
    }
    if (lines.length || this.sceneModel.snapLines) {
      this.sceneModel.snapLines = lines.length ? lines : undefined;
      this.sceneController.canvasController.requestUpdate();
    }
  }

  clear() {
    if (this.sceneModel.snapLines) {
      delete this.sceneModel.snapLines;
      this.sceneController.canvasController.requestUpdate();
    }
  }
}

class SnapDrag {
  constructor(snapping, targets, sources, axes = ["x", "y"]) {
    this.snapping = snapping;
    this.targets = targets;
    this.sources = sources;
    this.axes = axes;
  }

  /**
   * Snap a drag distance. `constrain` is the function that keeps a Shift-drag
   * on one axis: only the axis that still moves may snap.
   */
  snap(delta, event, constrain) {
    if (!this.targets || !this.snapping.isActive(event)) {
      this.snapping.clear();
      return delta;
    }
    let axes = this.axes;
    if (constrain) {
      delta = constrain(delta);
      if (delta.x && delta.y) {
        // Snapping one axis of a diagonal would bend it.
        this.snapping.clear();
        return delta;
      }
      axes = delta.x ? ["x"] : ["y"];
    }
    const snapped = snapDelta(
      this.targets,
      this.sources,
      delta,
      this.snapping.tolerance,
      axes
    );
    this.snapping.show(snapped);
    return snapped.delta;
  }

  end() {
    this.snapping.clear();
  }
}

registerVisualizationLayerDefinition({
  identifier: "fontra.snap.lines",
  name: "Snapping lines",
  selectionFunc: glyphSelector("editing"),
  userSwitchable: false,
  zIndex: 720,
  screenParameters: { strokeWidth: 1, dash: 4, cross: 4, fontSize: 11, offset: 8 },
  colors: { lineColor: "#E0218A", labelBackground: "#E0218A", labelColor: "#FFF" },
  colorsDarkMode: {
    lineColor: "#FF6BB5",
    labelBackground: "#FF6BB5",
    labelColor: "#000",
  },
  draw: ({ context, parameters, model, controller, positionedGlyph }) => {
    if (!model.snapLines) {
      return;
    }
    const viewBox = controller.getViewBox();
    context.strokeStyle = parameters.lineColor;
    context.lineWidth = parameters.strokeWidth;

    for (const { axis, target, point } of model.snapLines) {
      const isRow = axis === "y";
      const along = isRow ? point.x : point.y;
      let from, to;
      if (target.crosses.length) {
        // In line with other points: connect the outermost ones.
        from = Math.min(along, ...target.crosses);
        to = Math.max(along, ...target.crosses);
      } else {
        from = isRow
          ? viewBox.xMin - positionedGlyph.x
          : viewBox.yMin - positionedGlyph.y;
        to = isRow
          ? viewBox.xMax - positionedGlyph.x
          : viewBox.yMax - positionedGlyph.y;
      }
      context.beginPath();
      context.setLineDash(target.crosses.length ? [parameters.dash] : []);
      if (isRow) {
        context.moveTo(from, target.value);
        context.lineTo(to, target.value);
      } else {
        context.moveTo(target.value, from);
        context.lineTo(target.value, to);
      }
      context.stroke();
      context.setLineDash([]);

      const size = parameters.cross;
      context.beginPath();
      for (const cross of target.crosses) {
        const x = isRow ? cross : target.value;
        const y = isRow ? target.value : cross;
        context.moveTo(x - size, y - size);
        context.lineTo(x + size, y + size);
        context.moveTo(x - size, y + size);
        context.lineTo(x + size, y - size);
      }
      context.stroke();

      drawCanvasLabel(context, target.label, {
        x: (isRow ? point.x : target.value) + parameters.offset,
        y: isRow
          ? target.value + parameters.offset
          : point.y - parameters.offset - parameters.fontSize * 1.5,
        fontSize: parameters.fontSize,
        background: parameters.labelBackground,
        color: parameters.labelColor,
      });
    }
  },
});

/** Draw a small label with its bottom left corner at x, y (glyph units). */
export function drawCanvasLabel(context, text, { x, y, fontSize, background, color }) {
  context.save();
  context.translate(x, y);
  // The glyph space has y pointing up: flip it, or the text is mirrored.
  context.scale(1, -1);
  context.font = `${fontSize}px fontra-ui-regular, sans-serif`;
  const padding = fontSize * 0.4;
  const width = context.measureText(text).width + 2 * padding;
  const height = fontSize + padding;
  context.fillStyle = background;
  context.beginPath();
  if (context.roundRect) {
    context.roundRect(0, -height, width, height, padding);
  } else {
    context.rect(0, -height, width, height);
  }
  context.fill();
  context.fillStyle = color;
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  context.fillText(text, padding, -padding);
  context.restore();
}
