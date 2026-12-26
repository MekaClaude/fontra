import { Backend } from "@fontra/core/backend-api.js";
import { translate } from "@fontra/core/localization.js";
import { pointInRect } from "@fontra/core/rectangle.ts";
import { isEqualSet } from "@fontra/core/set-ops.js";
import { mapObjectValues } from "@fontra/core/utils.ts";
import { message } from "@fontra/web-components/modal-dialog.js";
import { BaseTool, shouldInitiateDrag } from "./edit-tools-base.js";
import {
  glyphSelector,
  registerVisualizationLayerDefinition,
} from "./visualization-layer-definitions.js";

// The Shape Builder tool: point at the pieces that are formed by overlapping
// contours, and drag across them to merge them into one shape. With the alt key
// down, the pieces are erased instead.
//
// The server divides the glyph into pieces ("regions") once, whenever the outline
// changes. Everything that happens while the pointer moves is local, so it is
// independent of the server.

const DISPLAYED_LAYER = "displayed"; // Key for the path the regions belong to
const DRAG_SAMPLE_DISTANCE = 3; // In screen pixels

export class ShapeBuilderTool extends BaseTool {
  iconPath = "/images/tool-shape-builder.svg";
  identifier = "shape-builder-tool";
  defaultShortCut = { baseKey: "m", shiftKey: true };

  constructor(editor) {
    super(editor);
    this._hitTestContext = new OffscreenCanvas(1, 1).getContext("2d");
    this._resetInteraction();
  }

  _resetInteraction() {
    this.isErasing = false;
    this.highlighted = new Set(); // Region indices
    this.trail = [];
  }

  get isEditing() {
    return !!this.sceneModel.selectedGlyph?.isEditing;
  }

  get displayedPath() {
    return this.sceneModel.getSelectedPositionedGlyph()?.glyph.path;
  }

  // The regions, but only if they belong to what's currently on the canvas
  get regions() {
    return this._regionsPath && this._regionsPath === this.displayedPath
      ? this._regions
      : [];
  }

  setCursor() {
    if (this.isEditing) {
      this.canvasController.canvas.style.cursor = this.isErasing
        ? eraseCursor
        : mergeCursor;
    }
  }

  activate() {
    super.activate();
    this.sceneModel.shapeBuilderTool = this;
  }

  deactivate() {
    super.deactivate();
    this._isCancelled = true;
    this._resetInteraction();
    delete this.sceneModel.shapeBuilderTool;
    this.canvasController.requestUpdate();
  }

  handleHover(event) {
    if (!this.isEditing) {
      this.editor.tools["pointer-tool"].handleHover(event);
      return;
    }
    if (this._isBusy) {
      return;
    }
    preventMenuFocus(event);
    this._updateModifiers(event);

    if (this._regionsPath !== this.displayedPath) {
      this._updateRegions().then(() => {
        if (this.isActive && !this._isBusy) {
          this._updateHoverHighlight();
        }
      }, console.error);
    }
    this._updateHoverHighlight(event);
  }

  handleKeyDown(event) {
    if (event.key === "Escape") {
      this._isCancelled = true;
      this._resetInteraction();
      this.canvasController.requestUpdate();
    }
  }

  async handleDrag(eventStream, initialEvent) {
    if (!this.isEditing) {
      await this.editor.tools["pointer-tool"].handleDrag(eventStream, initialEvent);
      return;
    }
    if (this._isBusy) {
      return;
    }

    this._isBusy = true;
    this._isCancelled = false;
    try {
      await this._handleDrag(eventStream, initialEvent);
    } catch (error) {
      console.error(error);
      const key = error.message.includes("overlap differently")
        ? "incompatible-layers"
        : "failed";
      message(
        translate("edit-tools-shape-builder.error.title"),
        translate(`edit-tools-shape-builder.error.${key}`)
      );
    } finally {
      this._isBusy = false;
      this._resetInteraction();
      this.canvasController.requestUpdate();
    }
    if (this.isActive) {
      this.handleHover({ altKey: this._altKey });
    }
  }

  async _handleDrag(eventStream, initialEvent) {
    const initialPoint = this.sceneController.selectedGlyphPoint(initialEvent);
    this._updateModifiers(initialEvent);
    await this._updateRegions();

    this.highlighted = new Set(this._regionsAlongLine(initialPoint, initialPoint));
    this.trail = [initialPoint];
    this.canvasController.requestUpdate();

    if (await shouldInitiateDrag(eventStream, initialEvent)) {
      for await (const event of eventStream) {
        if (this._isCancelled) {
          continue; // Drain the event stream
        }
        preventMenuFocus(event);
        this._updateModifiers(event);
        const point = this.sceneController.selectedGlyphPoint(event);
        for (const index of this._regionsAlongLine(this.trail.at(-1), point)) {
          this.highlighted.add(index);
        }
        this.trail.push(point);
        this.canvasController.requestUpdate();
      }
    }

    const regionIndices = [...this.highlighted].filter(
      // There is nothing to erase where there is no ink
      (index) => !this.isErasing || this._regions[index].filled
    );
    if (!this._isCancelled && regionIndices.length) {
      this.trail = [];
      await this._applyToGlyph(regionIndices, this.isErasing ? "erase" : "merge");
    }
  }

  _updateModifiers(event) {
    if (event.altKey === undefined) {
      return;
    }
    this._altKey = event.altKey;
    if (this.isErasing !== event.altKey) {
      this.isErasing = event.altKey;
      this.canvasController.requestUpdate();
    }
    this.setCursor();
  }

  _updateHoverHighlight(event = {}) {
    const point = this.sceneController.selectedGlyphPoint(event);
    const highlighted = new Set(point ? this._regionsAlongLine(point, point) : []);
    if (!isEqualSet(highlighted, this.highlighted)) {
      this.highlighted = highlighted;
      this.canvasController.requestUpdate();
    }
  }

  _regionsAlongLine(pointA, pointB) {
    // Pointer events can be far apart if the pointer moves fast: look in between
    const distance = Math.hypot(pointB.x - pointA.x, pointB.y - pointA.y);
    const sampleDistance = DRAG_SAMPLE_DISTANCE * this.sceneController.onePixelUnit;
    const numSteps = Math.min(Math.ceil(distance / sampleDistance), 1000) || 1;
    const found = new Set();
    for (let i = 1; i <= numSteps; i++) {
      const t = i / numSteps;
      const x = pointA.x + (pointB.x - pointA.x) * t;
      const y = pointA.y + (pointB.y - pointA.y) * t;
      const index = this.regions.findIndex(
        ({ path2d, bounds }) =>
          pointInRect(x, y, bounds) && this._hitTestContext.isPointInPath(path2d, x, y)
      );
      if (index >= 0) {
        found.add(index);
      }
    }
    return found;
  }

  async _updateRegions() {
    // Make sure this._regions belongs to the displayed path. The path can change
    // again while we are waiting for the server, hence the loop.
    while (this._regionsPath !== this.displayedPath) {
      if (!this._regionsPromise) {
        this._regionsPromise = this._fetchRegions(this.displayedPath).finally(() => {
          delete this._regionsPromise;
        });
      }
      await this._regionsPromise;
    }
  }

  async _fetchRegions(path) {
    let regions = [];
    try {
      if (path?.numContours) {
        regions = await Backend.getShapeBuilderRegions(path);
      }
    } finally {
      // Also in case of an error, or else we would keep trying the same path
      this._regions = regions.map(({ path, filled }) => {
        const path2d = new Path2D();
        path.drawToPath2d(path2d);
        return { path2d, filled, bounds: path.getControlBounds() };
      });
      this._regionsPath = path;
      this.highlighted = new Set();
      this.canvasController.requestUpdate();
    }
  }

  async _applyToGlyph(regionIndices, operation) {
    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
    const path = positionedGlyph.glyph.path;
    if (path !== this._regionsPath) {
      return;
    }

    const layerPaths = mapObjectValues(
      this.sceneController.getEditingLayerFromGlyphLayers(
        positionedGlyph.varGlyph.glyph.layers
      ),
      (layerGlyph) => layerGlyph.path
    );
    if (!positionedGlyph.glyph.layerName) {
      // At a font source for which the glyph has no source yet: editing the glyph
      // will add it.
      const newLayerName =
        this.editor.fontController.fontSourcesInstancer.getSourceIdentifierForLocation(
          this.sceneSettings.fontLocationSourceMapped
        );
      if (newLayerName) {
        layerPaths[newLayerName] = path;
      }
    }

    const paths = Object.fromEntries(
      Object.entries(layerPaths).map(([name, path]) => [`layer/${name}`, path])
    );
    paths[DISPLAYED_LAYER] = path;
    const newPaths = await Backend.applyShapeBuilder(
      paths,
      DISPLAYED_LAYER,
      regionIndices,
      operation
    );
    if (this.displayedPath !== path) {
      // The glyph was changed by someone else in the meantime
      return;
    }
    if (
      Object.entries(paths).every(([name, path]) => isSamePath(path, newPaths[name]))
    ) {
      return; // Don't litter the undo history
    }

    this.sceneController.selection = new Set(); // Point indices will change

    await this.sceneController.editGlyphAndRecordChanges(
      (glyph) => {
        for (const layerName of Object.keys(layerPaths)) {
          glyph.layers[layerName].glyph.path = newPaths[`layer/${layerName}`];
        }
        return translate(`edit-tools-shape-builder.undo.${operation}`);
      },
      undefined,
      true
    );
  }
}

function isSamePath(pathA, pathB) {
  return (
    pathA.contourInfo.length === pathB.contourInfo.length &&
    pathA.coordinates.length === pathB.coordinates.length &&
    pathA.coordinates.every((value, i) => value === pathB.coordinates[i])
  );
}

function preventMenuFocus(event) {
  // On Windows, pressing alt moves the keyboard focus to the browser menu
  if (event.key === "Alt") {
    event.preventDefault?.();
  }
}

function makeCursor(sign) {
  const lines = `M10 3V17M3 10H17M${sign}`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" fill="none">` +
    `<path d="${lines}" stroke="white" stroke-width="4"/>` +
    `<path d="${lines}" stroke="black" stroke-width="1.5"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 10 10, crosshair`;
}

// A crosshair with a small plus or minus sign
const mergeCursor = makeCursor("20 22H28M24 18V26");
const eraseCursor = makeCursor("20 22H28");

registerVisualizationLayerDefinition({
  identifier: "fontra.shapebuildertool.regions",
  name: "Shape builder tool regions",
  selectionFunc: glyphSelector("editing"),
  zIndex: 500,
  screenParameters: { strokeWidth: 1.5, trailWidth: 2 },
  colors: { mergeColor: "#3080FF", eraseColor: "#F03050" },
  colorsDarkMode: { mergeColor: "#50A0FF", eraseColor: "#FF5570" },
  draw: ({ context, positionedGlyph, parameters, model, controller }) => {
    const tool = model.shapeBuilderTool;
    if (!tool) {
      return;
    }
    const color = tool.isErasing ? parameters.eraseColor : parameters.mergeColor;
    const { regions, trail } = tool;

    context.fillStyle = color;
    context.strokeStyle = color;
    context.lineWidth = parameters.strokeWidth;
    context.lineJoin = "round";
    context.lineCap = "round";

    for (const index of tool.highlighted) {
      const region = regions[index];
      if (!region || (tool.isErasing && !region.filled)) {
        continue;
      }
      context.globalAlpha = 0.4;
      context.fill(region.path2d);
      context.globalAlpha = 1;
      context.stroke(region.path2d);
    }

    if (trail.length > 1) {
      context.lineWidth = parameters.trailWidth;
      context.beginPath();
      context.moveTo(trail[0].x, trail[0].y);
      for (const { x, y } of trail) {
        context.lineTo(x, y);
      }
      context.stroke();
    }
  },
});
