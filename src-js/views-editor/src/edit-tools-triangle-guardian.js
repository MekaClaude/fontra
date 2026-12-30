import { parseSelection } from "@fontra/core/utils.js";
import { BaseTool } from "./edit-tools-base.js";
import {
  computeApex,
  isDegenerate,
  pointInTriangle,
} from "./triangle-guardian-geometry.js";
import {
  glyphSelector,
  registerVisualizationLayerDefinition,
} from "./visualization-layer-definitions.js";

const TRIANGLE_GUARDIAN_IDENTIFIER = "fontra.triangle.guardian";

let activeToolInstance = null;
let theTriangleGuardianTool = null; // singleton for external access

// The editor keeps the active tool on SceneController (`selectedTool`), and the
// selected identifier on EditorController (`selectedToolIdentifier`, which holds
// the *parent* multi-tool identifier when a sub-tool is active). The tool also
// tracks its own state via activate()/deactivate(), which is the most reliable
// source, so check that first.
function toolIsActive(editor, identifier) {
  if (!editor) {
    return false;
  }
  const instance = theTriangleGuardianTool;
  if (instance && identifier === instance.identifier) {
    return !!instance._isActive;
  }
  if (editor.sceneController?.selectedTool?.identifier === identifier) {
    return true;
  }
  return editor.selectedToolIdentifier === identifier;
}

try {
  registerVisualizationLayerDefinition({
    identifier: TRIANGLE_GUARDIAN_IDENTIFIER,
    name: "sidebar.user-settings.glyph.triangleguardian",
  selectionFunc: glyphSelector("editing"),
  userSwitchable: true,
  defaultOn: false,
  zIndex: 200,
  screenParameters: {
    strokeWidth: 1,
    triangleOpacity: 0.18,
    apexRadius: 3,
    dashLength: 5,
    dashGap: 4,
  },
  colors: {
    okColor: "#1D9E75",
    violationColor: "#E24B4A",
    sCurveColor: "#185FA5",
  },
  colorsDarkMode: {
    okColor: "#3ECF9E",
    violationColor: "#FF6B6B",
    sCurveColor: "#5BA3E6",
  },
  draw: ({ context, positionedGlyph, parameters, model, controller }) =>
    activeToolInstance?.draw(context, positionedGlyph, parameters, model, controller),
});
} catch (e) {
  console.warn("Triangle Guardian visualization layer already registered:", e);
}

export class TriangleGuardianTool extends BaseTool {
  iconPath = "/images/tool-triangle-guardian.svg";
  identifier = "triangle-guardian";
  titleSuffixKey = "shortcuts.kind.tool";

  constructor(editor) {
    super(editor);
    activeToolInstance = this;
    theTriangleGuardianTool = this;
    this.fontController = editor.fontController;
    this._layerEnabled = editor.visualizationLayersSettings.model[TRIANGLE_GUARDIAN_IDENTIFIER];
    this._isActive = false;

    this.educationalMode = false;
    this.showAllSegments = false;
    this.highlightViolations = true;
    this.showSCurveLabels = true;

    editor.visualizationLayersSettings.addKeyListener(
      TRIANGLE_GUARDIAN_IDENTIFIER,
      (event) => {
        this._layerEnabled = event.newValue;
        this.canvasController.requestUpdate();
      }
    );

    this.sceneController.addCurrentGlyphChangeListener(() => {
      this.canvasController.requestUpdate();
    });

    this.fontController.addEditListener(async (...args) => {
      this.canvasController.requestUpdate();
    });

    import("./panel-triangle-guardian.js").then((mod) => {
      const TriangleGuardianPanel = mod.default;
      if (
        document.querySelector(
          '.sidebar-content[data-sidebar-name="triangle-guardian-panel"]'
        )
      ) {
        return;
      }
      const panel = new TriangleGuardianPanel(editor);
      panel.tool = this;
      editor.addSidebarPanel(panel, "right");
    });
  }

  activate() {
    super.activate();
    this._isActive = true;
    // Ensure visualization layer is on when tool is selected
    if (!this._layerEnabled) {
      this._layerEnabled = true;
      this.editor.visualizationLayersSettings.model[TRIANGLE_GUARDIAN_IDENTIFIER] = true;
    }
    this.canvasController.requestUpdate();
  }

  deactivate() {
    super.deactivate();
    this._isActive = false;
    // Don't turn off the visualization layer — let it stay enabled for overlay mode.
    // The layer's draw() method checks whether this tool is the active tool to decide
    // whether to draw all segments (tool mode) or only selected ones (overlay mode).
    this.canvasController.requestUpdate();
  }

  setCursor() {
    this.canvasController.canvas.style.cursor = "crosshair";
  }

  handleHover(event) {
    this.setCursor();
  }

  handleKeyDown(event) {
    if (event.key === "Escape") {
      // Switch back to pointer tool
      this.editor.setSelectedTool("pointer-tool");
      return;
    }
    if (event.key === "e" || event.key === "E") {
      this.educationalMode = !this.educationalMode;
      this.canvasController.requestUpdate();
    } else if (event.key === "a" || event.key === "A") {
      this.showAllSegments = !this.showAllSegments;
      this.canvasController.requestUpdate();
    } else if (event.key === "Backspace" || event.key === "Delete") {
      this.educationalMode = false;
      this.showAllSegments = false;
      this.canvasController.requestUpdate();
    }
  }

  /** Check if the triangle guardian tool is currently the active tool. */
  static isToolActive(editor) {
    return toolIsActive(editor, TRIANGLE_GUARDIAN_IDENTIFIER);
  }

  /** Get the singleton tool instance. */
  static getInstance() {
    return theTriangleGuardianTool;
  }

  draw(context, positionedGlyph, parameters, model, controller) {
    if (!this._layerEnabled) return;

    const glyph = positionedGlyph.glyph;
    if (!glyph || !glyph.path) return;

    const path = glyph.path;
    // When this tool is the active tool → show ALL segments (tool mode)
    // When another tool (pointer) is active → show only selected/hovered segments (overlay mode)
    const isToolActive = toolIsActive(this.editor, this.identifier);
    const educMode = this.educationalMode;
    const showAll = this.showAllSegments;

    const { point: selectedPointIndices } = parseSelection(model.selection);
    const { point: hoveredPointIndices } = parseSelection(model.hoverSelection);
    const selectedSet = new Set(selectedPointIndices);
    const hoveredSet = new Set(hoveredPointIndices);

    for (let ci = 0; ci < path.numContours; ci++) {
      for (const segment of path.iterContourDecomposedSegments(ci)) {
        if (segment.type !== "cubic" || segment.points.length !== 4) continue;

        const [P0, P1, P2, P3] = segment.points;
        const indices = segment.parentPointIndices;

        // Tool mode: show everything. Overlay mode: show only selected/hovered.
        const isSelected =
          isToolActive || educMode || showAll || this._isSegmentSelected(indices, selectedSet, hoveredSet);
        if (!isSelected) continue;

        if (isDegenerate(P0, P1, P2, P3)) continue;

        const { apex, isSCurve } = computeApex(P0, P1, P2, P3);
        if (!apex && !isSCurve) continue;

        const p1Outside = apex && !pointInTriangle(P1, P0, P3, apex);
        const p2Outside = apex && !pointInTriangle(P2, P0, P3, apex);

        context.save();

        if (isSCurve) {
          this._drawSCurveTriangles(context, P0, P1, P2, P3, parameters);
        } else {
          this._drawSimpleTriangle(
            context,
            P0,
            P1,
            P2,
            P3,
            apex,
            p1Outside,
            p2Outside,
            parameters
          );
        }

        context.restore();
      }
    }
  }

  _isSegmentSelected(indices, selectedSet, hoveredSet) {
    for (const idx of indices) {
      if (selectedSet.has(idx) || hoveredSet.has(idx)) return true;
    }
    return false;
  }



  _drawSimpleTriangle(ctx, P0, P1, P2, P3, apex, p1Outside, p2Outside, p) {
    const anyViolation = p1Outside || p2Outside;
    const fillColor = anyViolation ? p.violationColor : p.okColor;

    ctx.beginPath();
    ctx.moveTo(P0.x, P0.y);
    ctx.lineTo(apex.x, apex.y);
    ctx.lineTo(P3.x, P3.y);
    ctx.closePath();
    ctx.globalAlpha = p.triangleOpacity;
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.setLineDash([p.dashLength, p.dashGap]);
    ctx.strokeStyle = fillColor;
    ctx.lineWidth = p.strokeWidth;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(apex.x, apex.y, p.apexRadius, 0, Math.PI * 2);
    ctx.fillStyle = fillColor;
    ctx.fill();

    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = fillColor;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = p.strokeWidth * 0.7;
    ctx.beginPath();
    ctx.moveTo(P0.x, P0.y);
    ctx.lineTo(apex.x, apex.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(P3.x, P3.y);
    ctx.lineTo(apex.x, apex.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    if (this.highlightViolations) {
      if (p1Outside) this._drawViolationMarker(ctx, P1, p);
      if (p2Outside) this._drawViolationMarker(ctx, P2, p);
    }
  }

  _drawViolationMarker(ctx, pt, p) {
    const r = p.apexRadius * 1.8;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = p.violationColor;
    ctx.lineWidth = p.strokeWidth * 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pt.x - r * 0.6, pt.y - r * 0.6);
    ctx.lineTo(pt.x + r * 0.6, pt.y + r * 0.6);
    ctx.moveTo(pt.x + r * 0.6, pt.y - r * 0.6);
    ctx.lineTo(pt.x - r * 0.6, pt.y + r * 0.6);
    ctx.strokeStyle = p.violationColor;
    ctx.stroke();
  }

  _drawSCurveTriangles(ctx, P0, P1, P2, P3, p) {
    const M = { x: (P0.x + P3.x) / 2, y: (P0.y + P3.y) / 2 };

    this._drawHalfTriangle(ctx, P0, M, P1, p.sCurveColor, p);
    this._drawHalfTriangle(ctx, P3, M, P2, p.sCurveColor, p);

    if (this.showSCurveLabels) {
      const screenPx = Math.round(9 / ctx.getTransform().a);
      ctx.font = `${screenPx}px sans-serif`;
      ctx.fillStyle = p.sCurveColor;
      ctx.globalAlpha = 0.7;
      ctx.textAlign = "center";
      ctx.fillText("S", M.x, M.y - 6);
      ctx.globalAlpha = 1;
    }
  }

  _drawHalfTriangle(ctx, A, B, C, color, p) {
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
}
