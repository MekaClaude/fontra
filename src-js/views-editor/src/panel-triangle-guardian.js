import Panel from "./panel.js";
import { div, label, input, span } from "@fontra/core/html-utils.js";
import { ObservableController } from "@fontra/core/observable-object.js";
import { parseSelection } from "@fontra/core/utils.js";

import {
  computeApex,
  pointInTriangle,
  isDegenerate,
} from "./edit-tools-triangle-guardian.js";
import { translateText } from "@fontra/core/translate-text.js";

const TRIANGLE_GUARDIAN_IDENTIFIER = "fontra.triangle.guardian";

export default class TriangleGuardianPanel extends Panel {
  identifier = "triangle-guardian-panel";
  // The plug-in with the same name has a panel, too
  titleSuffixKey = "shortcuts.kind.built-in-panel";
  iconPath = "/images/tool-triangle-guardian.svg";

  static styles = `
    #tg-panel { padding: 4px 12px 12px; display: flex; flex-direction: column; gap: 8px; }
    .tg-section { display: flex; flex-direction: column; gap: 4px; }
    .tg-section-title {
      font-size: 11px; font-weight: 500; text-transform: uppercase;
      letter-spacing: .05em; color: var(--ui-element-foreground-color);
      opacity: .55; padding-bottom: 2px;
      border-bottom: 0.5px solid var(--ui-border-color);
    }
    .tg-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .tg-row > input[type="range"] { flex: 1; min-width: 0; margin: 0; }
    .tg-row > input[type="checkbox"] { flex: none; margin: 1px 0; }
    .tg-label { font-size: 12px; color: var(--ui-element-foreground-color); }
    .tg-violation-list { min-height: 1.5em; }
    .tg-empty { font-size: 11px; opacity: .5; padding: 2px 0; }
    .tg-violation-item {
      display: flex; align-items: center; gap: 4px; padding: 3px 0;
      cursor: pointer; font-size: 11px;
      color: var(--ui-element-foreground-color);
    }
    .tg-violation-item:hover { background: var(--ui-hover-color); }
    .tg-violation-issue { color: var(--fontra-red); }
  `;

  constructor(editorController) {
    super(editorController);
    this.tool = null;
  }

  getContentElement() {
    this._controller = new ObservableController({
      enabled: false,
      educationalMode: false,
      showAllSegments: false,
      highlightViolations: true,
      showSCurveLabels: true,
      triangleOpacity: 18,
    });

    // Sync enabled state with the visualization layer setting
    const settingsModel = this.editorController.visualizationLayersSettings.model;
    this._controller.model.enabled = !!settingsModel[TRIANGLE_GUARDIAN_IDENTIFIER];
    settingsModel[TRIANGLE_GUARDIAN_IDENTIFIER] = this._controller.model.enabled;

    // Listen for external changes to the setting (e.g., tool deactivation)
    this.editorController.visualizationLayersSettings.addKeyListener(
      TRIANGLE_GUARDIAN_IDENTIFIER,
      (event) => {
        if (this._controller.model.enabled !== event.newValue) {
          this._controller.setItem("enabled", event.newValue, { senderID: "external" });
        }
      }
    );

    this._controller.addKeyListener("enabled", (event) => {
      const val = this._controller.model.enabled;
      settingsModel[TRIANGLE_GUARDIAN_IDENTIFIER] = val;
      if (this.tool) {
        this.tool._layerEnabled = val;
      }
      this.editorController.canvasController.requestUpdate();
      // When user clicks ON, activate the tool; when OFF, switch to pointer
      if (event.senderID === "panel") {
        if (val) {
          this.editorController.setSelectedTool("triangle-guardian");
        } else {
          this.editorController.setSelectedTool("pointer-tool");
        }
      }
      this._updateEnableButton();
    });

    this._controller.addListener((event) => {
      if (this.tool) {
        const key = event.key;
        const val = event.newValue;
        if (key === "triangleOpacity") {
          this.tool[key] = val / 100;
        } else if (key === "enabled") {
          // handled above
        } else {
          this.tool[key] = val;
        }
        if (key !== "triangleOpacity" && key !== "enabled")
          this._scheduleViolationScan();
      }
    });

    this.editorController.sceneController.addCurrentGlyphChangeListener(() =>
      this._scheduleViolationScan()
    );

    this.editorController.sceneSettingsController.addKeyListener(
      "selectedGlyphName",
      () => this._scheduleViolationScan()
    );

    this._violationList = div({ class: "tg-violation-list" });

    this._scheduleViolationScan();

    return div({ id: "tg-panel" }, [
      this._buildEnableSection(),
      this._buildModeSection(),
      this._buildAppearanceSection(),
      this._buildViolationsSection(),
    ]);
  }

  _buildEnableSection() {
    this._enableBtn = input({
      type: "button",
      value: this._controller.model.enabled
        ? translateText("ON")
        : translateText("OFF"),
      style: `width: 100%; padding: 3px 0; font-size: 12px; font-weight: 600; cursor: pointer;
        border: 1px solid var(--ui-border-color); border-radius: var(--ui-radius-m);
        ${this._getEnableButtonColors()}`,
    });
    this._enableBtn.addEventListener("click", () => {
      this._controller.setItem("enabled", !this._controller.model.enabled, {
        senderID: "panel",
      });
    });
    return div({ class: "tg-section" }, [this._enableBtn]);
  }

  _updateEnableButton() {
    if (!this._enableBtn) return;
    this._enableBtn.value = this._controller.model.enabled
      ? translateText("ON")
      : translateText("OFF");
    this._enableBtn.style.cssText += this._getEnableButtonColors();
  }

  _getEnableButtonColors() {
    return this._controller.model.enabled
      ? "background: var(--accent-color); color: var(--accent-foreground-color);"
      : "background: var(--ui-field-color); color: var(--ui-foreground-color);";
  }

  _buildModeSection() {
    const title = div({ class: "tg-section-title" }, translateText("Mode"));
    const rows = [];

    const toggles = [
      { key: "showAllSegments", label: translateText("Show all segments") },
      { key: "educationalMode", label: translateText("Educational mode") },
      { key: "highlightViolations", label: translateText("Highlight violations") },
      { key: "showSCurveLabels", label: translateText("S-curve labels") },
    ];

    for (const { key, label: lbl } of toggles) {
      const chk = input({ type: "checkbox", checked: this._controller.model[key] });
      chk.addEventListener("change", () => {
        this._controller.setItem(key, chk.checked, { senderID: this });
      });
      rows.push(div({ class: "tg-row" }, [label({ class: "tg-label" }, lbl), chk]));
    }

    return div({ class: "tg-section" }, [title, ...rows]);
  }

  _buildAppearanceSection() {
    const title = div({ class: "tg-section-title" }, translateText("Appearance"));
    const slider = input({
      type: "range",
      min: 0,
      max: 100,
      value: this._controller.model.triangleOpacity,
    });
    slider.addEventListener("input", () => {
      this._controller.setItem("triangleOpacity", parseInt(slider.value), {
        senderID: this,
      });
    });

    const valLabel = span(
      { class: "tg-label" },
      `${this._controller.model.triangleOpacity}%`
    );

    this._controller.addKeyListener("triangleOpacity", () => {
      slider.value = this._controller.model.triangleOpacity;
      valLabel.textContent = `${this._controller.model.triangleOpacity}%`;
    });

    return div({ class: "tg-section" }, [
      title,
      div({ class: "tg-row" }, [
        label({ class: "tg-label" }, translateText("Triangle opacity")),
        slider,
        valLabel,
      ]),
    ]);
  }

  _buildViolationsSection() {
    const title = div({ class: "tg-section-title" }, translateText("Violations"));
    return div({ class: "tg-section" }, [title, this._violationList]);
  }

  async _scheduleViolationScan() {
    if (this._pending) return;
    this._pending = this._runViolationScan();
    await this._pending;
    delete this._pending;
  }

  async _runViolationScan() {
    const sceneController = this.editorController.sceneController;
    const glyphName = sceneController.sceneSettings.selectedGlyphName;
    if (!glyphName) {
      this._violationList.innerHTML = '<div class="tg-empty">No glyph selected</div>';
      return;
    }

    const instance = await sceneController.sceneModel.getGlyphInstance(glyphName);
    if (!instance || !instance.path) {
      this._violationList.innerHTML = '<div class="tg-empty">No path data</div>';
      return;
    }

    const path = instance.path;
    const violations = [];

    for (let ci = 0; ci < path.numContours; ci++) {
      for (const segment of path.iterContourDecomposedSegments(ci)) {
        if (segment.type !== "cubic" || segment.points.length !== 4) continue;

        const [P0, P1, P2, P3] = segment.points;
        if (isDegenerate(P0, P1, P2, P3)) continue;

        const { apex, isSCurve } = computeApex(P0, P1, P2, P3);
        if (isSCurve) {
          violations.push({
            contour: ci,
            segment: segment.segmentIndex || ci,
            issue: translateText("S-curve"),
          });
          continue;
        }
        if (!apex) continue;

        const p1Out = !pointInTriangle(P1, P0, P3, apex);
        const p2Out = !pointInTriangle(P2, P0, P3, apex);
        if (p1Out || p2Out) {
          const parts = [];
          if (p1Out) parts.push(translateText("handle A"));
          if (p2Out) parts.push(translateText("handle B"));
          violations.push({
            contour: ci,
            segment: segment.segmentIndex || ci,
            issue: parts.join(", "),
          });
        }
      }
    }

    if (violations.length === 0) {
      this._violationList.innerHTML = '<div class="tg-empty">No violations</div>';
    } else {
      const items = violations.map((v) =>
        div({ class: "tg-violation-item" }, [
          span({ style: "width: 48px;" }, `c${v.contour}`),
          span({ style: "width: 36px;" }, `s${v.segment}`),
          span({ class: "tg-violation-issue" }, v.issue),
        ])
      );
      this._violationList.replaceChildren(...items);
    }
  }
}

customElements.define("panel-triangle-guardian", TriangleGuardianPanel);
