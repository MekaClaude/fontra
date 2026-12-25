/**
 * edit-tools-stroke — give a drawn line a weight, then turn it into a shape.
 *
 *   drag from a line        → set its weight (Shift: steps of 10)
 *   click an open line      → select it, and give it the current weight
 *   Up / Down               → weight ±1 (Shift: ±10)
 *   Enter                   → convert to shape
 *   Backspace               → remove the weight, keep the line
 *
 * The line stays editable with the pen and pointer tools until it is
 * converted; the preview follows. While dragging only the preview changes, the
 * glyph gets edited once, on release: one undo step, and nothing that could
 * slow down the drag. The geometry lives in @fontra/core/stroke-expand.js.
 */
import { registerAction } from "@fontra/core/actions.js";
import { translate } from "@fontra/core/localization.js";
import { ObservableController } from "@fontra/core/observable-object.ts";
import { getSelectionByContour } from "@fontra/core/path-functions.js";
import {
  DEFAULT_STROKE,
  STROKE_CAPS,
  STROKE_JOINS,
  STROKE_WEIGHT_MAX,
  STROKE_WEIGHT_MIN,
  convertStrokesToShapes,
  getContourStroke,
  getStrokedContourIndices,
  normalizeStroke,
  setContourStroke,
  strokeOutlinePath,
} from "@fontra/core/stroke-expand.js";
import { parseSelection } from "@fontra/core/utils.ts";
import { Bezier } from "bezier-js";
import { BaseTool, shouldInitiateDrag } from "./edit-tools-base.js";
import {
  glyphSelector,
  registerVisualizationLayerDefinition,
} from "./visualization-layer-definitions.js";

const STROKE_LAYER_IDENTIFIER = "fontra.stroke.weight";
export const STROKE_TOOL_IDENTIFIER = "stroke-weight-tool";

registerVisualizationLayerDefinition({
  identifier: STROKE_LAYER_IDENTIFIER,
  name: "sidebar.user-settings.glyph.stroke-weight",
  selectionFunc: glyphSelector("editing"),
  userSwitchable: true,
  defaultOn: true,
  zIndex: 480,
  screenParameters: { strokeWidth: 1, fontSize: 12, labelOffset: 22 },
  colors: {
    fillColor: "#0003",
    strokeColor: "#0006",
    labelColor: "#000C",
    labelTextColor: "#FFF",
  },
  colorsDarkMode: {
    fillColor: "#FFF5",
    strokeColor: "#FFF8",
    labelColor: "#FFFC",
    labelTextColor: "#000",
  },
  draw: ({ context, positionedGlyph, parameters, model }) => {
    const preview = model.strokePreview;
    const path2d = getStrokePreviewPath2d(positionedGlyph.glyph, preview);
    if (path2d) {
      context.fillStyle = parameters.fillColor;
      context.fill(path2d);
      context.lineWidth = parameters.strokeWidth;
      context.strokeStyle = parameters.strokeColor;
      context.stroke(path2d);
    }
    if (preview?.label) {
      drawLabel(context, preview.label, parameters);
    }
  },
});

// The outlines per glyph instance. An edit makes a new glyph controller, so
// panning, zooming and hovering never recompute anything.
const outlineCache = new WeakMap();

function getStrokePreviewPath2d(glyphController, preview) {
  const path = glyphController.instance.path;
  let cache = outlineCache.get(glyphController);
  if (!cache) {
    cache = {
      strokes: getStrokedContourIndices(path).map((i) => [
        i,
        getContourStroke(path, i),
      ]),
      outlines: new Map(),
    };
    outlineCache.set(glyphController, cache);
  }

  const strokes = new Map(cache.strokes);
  for (const [contourIndex, stroke] of preview?.strokes ?? []) {
    strokes.set(contourIndex, stroke);
  }
  if (!strokes.size) {
    return undefined;
  }

  const path2d = new Path2D();
  for (const [contourIndex, stroke] of strokes) {
    if (contourIndex >= path.numContours) {
      continue;
    }
    const key = `${stroke.weight}/${stroke.cap}/${stroke.join}`;
    let outline = cache.outlines.get(contourIndex);
    if (outline?.key !== key) {
      const contourPath2d = new Path2D();
      strokeOutlinePath(path, contourIndex, stroke).drawToPath2d(contourPath2d);
      outline = { key, path2d: contourPath2d };
      cache.outlines.set(contourIndex, outline);
    }
    path2d.addPath(outline.path2d);
  }
  return path2d;
}

function drawLabel(context, { x, y, text }, { fontSize, labelOffset, ...colors }) {
  context.save();
  context.scale(1, -1);
  context.font = `bold ${fontSize}px fontra-ui-regular, sans-serif`;
  context.textAlign = "center";
  const width = context.measureText(text).width + fontSize;
  const height = fontSize * 1.5;
  const centerY = -y - labelOffset;
  context.fillStyle = colors.labelColor;
  context.beginPath();
  context.roundRect(x - width / 2, centerY - height / 2, width, height, height / 2);
  context.fill();
  context.fillStyle = colors.labelTextColor;
  context.fillText(text, x, centerY + fontSize * 0.35);
  context.restore();
}

export class StrokeWeightTool extends BaseTool {
  // A line, and the outline around it
  inlineSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"><path d="M40,184C40,96,96,40,184,40a32,32,0,0,1,0,64c-56,0-80,24-80,80a32,32,0,0,1-64,0Z"/><path d="M72,184C72,112,112,72,184,72" stroke-dasharray="1 30"/><path d="M152,200h64M192,176l24,24-24,24"/></svg>`;
  identifier = STROKE_TOOL_IDENTIFIER;
  defaultShortCut = { baseKey: "w", shiftKey: true };

  constructor(editor) {
    super(editor);
    this.settingsController = new ObservableController({ ...DEFAULT_STROKE });
    this.settingsController.synchronizeWithLocalStorage("fontra-stroke-weight-");

    registerAction(
      "action.convert-stroke-to-shape",
      {
        topic: "0030-action-topics.menu.edit",
        sortIndex: 101,
        defaultShortCuts: [{ baseKey: "o", commandKey: true, shiftKey: true }],
      },
      () => this.convertToShape(),
      () => this.getConvertibleContours().length > 0
    );
  }

  /** What a line gets that doesn't have a weight yet */
  get defaultStroke() {
    return normalizeStroke(this.settingsController.model) ?? { ...DEFAULT_STROKE };
  }

  // ---------------------------------------------------------------- queries

  /** The path being edited, or undefined if there is none */
  get path() {
    return this._glyphController?.instance?.path;
  }

  get _glyphController() {
    return this.sceneModel.selectedGlyph?.isEditing
      ? this.sceneModel.getSelectedPositionedGlyph()?.glyph
      : undefined;
  }

  getSelectedContours() {
    const path = this.path;
    const { point: pointIndices } = parseSelection(this.sceneController.selection);
    return path && pointIndices?.length
      ? [...getSelectionByContour(path, pointIndices).keys()].sort((a, b) => a - b)
      : [];
  }

  /** The selected strokes, or all of them if no contour is selected */
  getConvertibleContours() {
    const path = this.path;
    if (!path) {
      return [];
    }
    const stroked = getStrokedContourIndices(path);
    const selected = this.getSelectedContours();
    return selected.length ? stroked.filter((i) => selected.includes(i)) : stroked;
  }

  /** The stroke to show in the panel */
  getCurrentStroke() {
    const path = this.path;
    const contourIndex = this.getSelectedContours().find((i) =>
      getContourStroke(path, i)
    );
    return contourIndex === undefined
      ? this.defaultStroke
      : getContourStroke(path, contourIndex);
  }

  _strokesWith(contourIndices, properties) {
    const path = this.path;
    return contourIndices.map((i) => [
      i,
      normalizeStroke({
        ...(getContourStroke(path, i) ?? this.defaultStroke),
        ...properties,
      }),
    ]);
  }

  // ---------------------------------------------------------------- actions

  /** Show `properties` on these contours, without editing the glyph */
  previewStroke(contourIndices, properties, labelPosition = undefined) {
    if (!this.path || !contourIndices.length) {
      return;
    }
    const strokes = this._strokesWith(contourIndices, properties);
    const label = labelPosition && {
      ...labelPosition,
      text: String(strokes[0][1].weight),
    };
    this.sceneModel.strokePreview = { strokes, label };
    this.canvasController.requestUpdate();
  }

  clearPreview() {
    if (this.sceneModel.strokePreview) {
      delete this.sceneModel.strokePreview;
      this.canvasController.requestUpdate();
    }
  }

  async applyStroke(contourIndices, properties) {
    Object.assign(
      this.settingsController.model,
      normalizeStroke({ ...this.defaultStroke, ...properties })
    );
    if (this.path && contourIndices.length) {
      await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
        for (const { path } of Object.values(layerGlyphs)) {
          for (const contourIndex of contourIndices) {
            if (contourIndex < path.numContours) {
              setContourStroke(path, contourIndex, {
                ...(getContourStroke(path, contourIndex) ?? this.defaultStroke),
                ...properties,
              });
            }
          }
        }
        return translate("edit-tools-stroke.undo.set-weight");
      });
    }
    this.clearPreview();
  }

  async removeStroke(contourIndices) {
    const path = this.path;
    contourIndices = contourIndices.filter((i) => getContourStroke(path, i));
    if (!contourIndices.length) {
      return;
    }
    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      for (const { path } of Object.values(layerGlyphs)) {
        for (const contourIndex of contourIndices) {
          if (contourIndex < path.numContours) {
            setContourStroke(path, contourIndex, undefined);
          }
        }
      }
      return translate("edit-tools-stroke.undo.remove-weight");
    });
  }

  async convertToShape() {
    const contourIndices = this.getConvertibleContours();
    if (!contourIndices.length) {
      return;
    }
    this.clearPreview();
    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      const paths = Object.values(layerGlyphs).map((layerGlyph) => layerGlyph.path);
      const newContours = convertStrokesToShapes(paths, contourIndices);
      const selection = new Set();
      for (const contourIndex of newContours) {
        const numPoints = paths[0].getNumPointsOfContour(contourIndex);
        for (let i = 0; i < numPoints; i++) {
          const pointIndex = paths[0].getAbsolutePointIndex(contourIndex, i);
          if (!paths[0].getPoint(pointIndex).type) {
            selection.add(`point/${pointIndex}`);
          }
        }
      }
      this.sceneController.selection = selection;
      return translate("action.convert-stroke-to-shape");
    });
  }

  // ---------------------------------------------------------------- options

  /** For the tool options bar, see tool-options.js */
  getToolOptions() {
    const stroke = this.getCurrentStroke();
    const apply = (properties) =>
      this.applyStroke(this.getSelectedContours(), properties);
    const choice = (property, values) => ({
      type: "choice",
      title: translate(`sidebar.stroke-weight.${property}`),
      value: stroke[property],
      choices: values.map((value) => ({
        value,
        title: translate(`sidebar.stroke-weight.${property}.${value}`),
      })),
      onChange: (value) => apply({ [property]: value }),
    });
    return [
      {
        type: "number",
        title: translate("sidebar.stroke-weight.weight"),
        value: stroke.weight,
        min: STROKE_WEIGHT_MIN,
        max: STROKE_WEIGHT_MAX,
        onChange: (weight) => apply({ weight }),
      },
      choice("cap", STROKE_CAPS),
      choice("join", STROKE_JOINS),
      { type: "action", action: "action.convert-stroke-to-shape" },
    ];
  }

  // ---------------------------------------------------------------- pointer

  _glyphPoint(event) {
    return this.sceneController.selectedGlyphPoint(event);
  }

  /** The nearest contour that is under the pointer, by its line or its weight */
  _contourAtPoint(point) {
    const path = this.path;
    if (!path || !point) {
      return undefined;
    }
    let nearest;
    for (let i = 0; i < path.numContours; i++) {
      const distance = distanceToContour(this._glyphController, i, point);
      const reach = Math.max(
        this.sceneController.mouseClickMargin,
        (getContourStroke(path, i)?.weight ?? 0) / 2
      );
      if (distance <= reach && (!nearest || distance < nearest.distance)) {
        nearest = { contourIndex: i, distance };
      }
    }
    return nearest?.contourIndex;
  }

  setCursor() {
    if (!this.sceneModel.selectedGlyph?.isEditing) {
      this.editor.tools["pointer-tool"].setCursor();
    } else {
      this.canvasController.canvas.style.cursor = "default";
    }
  }

  handleHover(event) {
    if (!this.sceneModel.selectedGlyph?.isEditing) {
      this.editor.tools["pointer-tool"].handleHover(event);
      return;
    }
    if (event.x === undefined) {
      return;
    }
    const point = this._glyphPoint(event);
    const contourIndex = this._contourAtPoint(point);
    this.canvasController.canvas.style.cursor =
      contourIndex === undefined ? "default" : "ew-resize";
    const stroke =
      contourIndex !== undefined && getContourStroke(this.path, contourIndex);
    if (stroke) {
      this.previewStroke([contourIndex], {}, point);
    } else {
      this.clearPreview();
    }
  }

  async handleDrag(eventStream, initialEvent) {
    if (!this.sceneModel.selectedGlyph?.isEditing) {
      await this.editor.tools["pointer-tool"].handleDrag(eventStream, initialEvent);
      return;
    }
    const contourIndex = this._contourAtPoint(this._glyphPoint(initialEvent));
    if (contourIndex === undefined) {
      if (!initialEvent.shiftKey) {
        this.sceneController.selection = new Set();
      }
      return;
    }

    const glyphController = this._glyphController;
    const path = this.path;
    let contourIndices = this.getSelectedContours();
    if (!contourIndices.includes(contourIndex)) {
      contourIndices = initialEvent.shiftKey
        ? [...contourIndices, contourIndex]
        : [contourIndex];
      this.sceneController.selection = selectContours(path, contourIndices);
    }

    if (!(await shouldInitiateDrag(eventStream, initialEvent))) {
      if (
        !path.contourInfo[contourIndex].isClosed &&
        !getContourStroke(path, contourIndex)
      ) {
        await this.applyStroke([contourIndex], {});
      }
      return;
    }

    let weight;
    for await (const event of eventStream) {
      if (event.x === undefined) {
        continue; // modifier key event
      }
      const point = this._glyphPoint(event);
      weight = 2 * distanceToContour(glyphController, contourIndex, point);
      weight = event.shiftKey ? Math.round(weight / 10) * 10 : Math.round(weight);
      ({ weight } = normalizeStroke({ weight }));
      this.previewStroke(contourIndices, { weight }, point);
    }
    if (weight !== undefined) {
      await this.applyStroke(contourIndices, { weight });
    }
    this.clearPreview();
  }

  deactivate() {
    super.deactivate();
    this.clearPreview();
  }

  // --------------------------------------------------------------- keyboard

  handleArrowKeys(event) {
    const direction = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    const contourIndices = this.getSelectedContours();
    if (!direction || !contourIndices.length) {
      this.sceneController.handleArrowKeys(event);
      return;
    }
    const { weight } = this.getCurrentStroke();
    this.applyStroke(contourIndices, {
      weight: Math.round(weight) + direction * (event.shiftKey ? 10 : 1),
    });
  }

  handleKeyDown(event) {
    if (!this.sceneModel.selectedGlyph?.isEditing) {
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.convertToShape();
    } else if (event.key === "Backspace") {
      const contourIndices = this.getSelectedContours();
      if (contourIndices.some((i) => getContourStroke(this.path, i))) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.removeStroke(contourIndices);
      }
    }
  }
}

function selectContours(path, contourIndices) {
  const selection = new Set();
  for (const contourIndex of contourIndices) {
    for (let i = 0; i < path.getNumPointsOfContour(contourIndex); i++) {
      const pointIndex = path.getAbsolutePointIndex(contourIndex, i);
      if (!path.getPoint(pointIndex).type) {
        selection.add(`point/${pointIndex}`);
      }
    }
  }
  return selection;
}

// Per glyph controller, like the outlines: paths get edited in place
const segmentCache = new WeakMap();

function distanceToContour(glyphController, contourIndex, point) {
  const path = glyphController.instance.path;
  let contours = segmentCache.get(glyphController);
  if (!contours) {
    contours = [];
    segmentCache.set(glyphController, contours);
  }
  contours[contourIndex] ??= [...path.iterContourDecomposedSegments(contourIndex)].map(
    ({ points }) => (points.length > 2 ? new Bezier(points) : points)
  );
  return Math.min(
    ...contours[contourIndex].map((segment) =>
      Array.isArray(segment)
        ? distanceToLine(segment[0], segment.at(-1), point)
        : segment.project(point).d
    )
  );
}

function distanceToLine(p1, p2, point) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared
    ? Math.min(
        1,
        Math.max(0, ((point.x - p1.x) * dx + (point.y - p1.y) * dy) / lengthSquared)
      )
    : 0;
  return Math.hypot(point.x - p1.x - t * dx, point.y - p1.y - t * dy);
}
