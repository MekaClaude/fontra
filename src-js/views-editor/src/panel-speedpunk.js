import Panel from "./panel.js";
import { div, span, label, input } from "@fontra/core/html-utils.js";
import { ObservableController } from "@fontra/core/observable-object.ts";
import { speedpunkState } from "./visualization-layer-definitions.js";
import { translateText } from "@fontra/core/translate-text.js";

const SPEEDPUNK_IDENTIFIER = "fontra.speedpunk";

export default class SpeedPunkPanel extends Panel {
  identifier = "speedpunk-panel";
  iconPath = "/images/panel-speedpunk.svg";

  static styles = `
    .sp-section { margin: 0 0 8px; padding: 0 1em; }
    .sp-row { display: flex; align-items: center; gap: 8px; margin: 2px 0; }
    .sp-label { flex: 0 1 85px; min-width: 60px; color: var(--ui-element-foreground-color); }
    .sp-slider { flex: 1; min-width: 0; margin: 0; }
    .sp-value { flex: none; width: 26px; text-align: right; }
    .sp-btn {
      width: 100%; padding: 3px 0; font-size: 12px; font-weight: 600;
      cursor: pointer; border: 1px solid var(--ui-border-color);
      border-radius: var(--ui-radius-m);
      color: var(--ui-foreground-color);
    }
    .sp-btn-on {
      color: var(--accent-foreground-color);
      background: var(--accent-color);
    }
    .sp-btn-off { background: var(--ui-field-color); }
    .sp-legend {
      margin: 0;
    }
    .sp-gradient {
      width: 100%; height: 10px; border-radius: 4px;
      background: linear-gradient(to right, hsl(280, 90%, 60%), hsl(210, 90%, 60%), hsl(140, 90%, 60%), hsl(70, 90%, 60%), hsl(0, 90%, 60%));
    }
    .sp-legend-labels { display: flex; justify-content: space-between; font-size: 10px; margin-top: 2px; color: var(--ui-element-foreground-color); opacity: .6; }
    .sp-info { font-size: 10px; color: var(--ui-element-foreground-color); opacity: .5; line-height: 1.4; margin-top: 4px; }
  `;

  getContentElement() {
    this.controller = new ObservableController({
      enabled: false,
      combLengthScale: 1.0,
      combDensity: 20,
    });

    this.controller.synchronizeWithLocalStorage("speedpunk.");

    const settingsModel = this.editorController.visualizationLayersSettings.model;
    this.controller.model.enabled = !!settingsModel[SPEEDPUNK_IDENTIFIER];

    this.editorController.visualizationLayersSettings.addKeyListener(
      SPEEDPUNK_IDENTIFIER,
      (event) => {
        if (this.controller.model.enabled !== event.newValue) {
          this.controller.model.enabled = event.newValue;
          speedpunkState.enabled = event.newValue;
          this._updateEnableBtn();
          this.editorController.canvasController.requestUpdate();
        }
      }
    );

    this._syncState();

    this.controller.addKeyListener("enabled", (event) => {
      settingsModel[SPEEDPUNK_IDENTIFIER] = event.newValue;
      speedpunkState.enabled = event.newValue;
      this._updateEnableBtn();
      this.editorController.canvasController.requestUpdate();
    });

    this.controller.addKeyListener("combLengthScale", (event) => {
      speedpunkState.combLengthScale = event.newValue;
      this.editorController.canvasController.requestUpdate();
    });

    this.controller.addKeyListener("combDensity", (event) => {
      speedpunkState.combDensity = event.newValue;
      this.editorController.canvasController.requestUpdate();
    });

    this.editorController.sceneController.addCurrentGlyphChangeListener(() => {
      this.editorController.canvasController.requestUpdate();
    });

    this.editorController.sceneSettingsController.addKeyListener(
      "selectedGlyphName",
      () => this.editorController.canvasController.requestUpdate()
    );

    return div({}, [
      this._buildEnableSection(),
      this._buildControlsSection(),
      this._buildLegendSection(),
    ]);
  }

  _buildEnableSection() {
    this._enableBtn = input({
      type: "button",
      class: `sp-btn ${this.controller.model.enabled ? "sp-btn-on" : "sp-btn-off"}`,
      value: this.controller.model.enabled ? translateText("ON") : translateText("OFF"),
    });
    this._enableBtn.addEventListener("click", () => {
      this.controller.model.enabled = !this.controller.model.enabled;
    });
    return div({ class: "sp-section" }, [this._enableBtn]);
  }

  _updateEnableBtn() {
    if (!this._enableBtn) return;
    const enabled = this.controller.model.enabled;
    this._enableBtn.value = enabled ? translateText("ON") : translateText("OFF");
    this._enableBtn.className = `sp-btn ${enabled ? "sp-btn-on" : "sp-btn-off"}`;
  }

  _buildControlsSection() {
    const controls = [
      {
        key: "combLengthScale",
        label: translateText("Comb length"),
        min: 0.1,
        max: 5.0,
        step: 0.1,
      },
      {
        key: "combDensity",
        label: translateText("Comb density"),
        min: 5,
        max: 50,
        step: 1,
      },
    ];

    const rows = controls.map(({ key, label, min, max, step }) => {
      const valueSpan = span({ class: "sp-value" }, [
        String(this.controller.model[key]),
      ]);
      const slider = input({
        type: "range",
        class: "sp-slider",
        min,
        max,
        step,
        value: this.controller.model[key],
        oninput: (e) => {
          const v = parseFloat(e.target.value);
          this.controller.model[key] = v;
          valueSpan.textContent = step < 1 ? v.toFixed(1) : String(v);
        },
      });

      this.controller.addKeyListener(key, (event) => {
        slider.value = event.newValue;
        valueSpan.textContent =
          step < 1 ? String(Number(event.newValue).toFixed(1)) : String(event.newValue);
      });

      return div({ class: "sp-row" }, [
        span({ class: "sp-label" }, [label]),
        slider,
        valueSpan,
      ]);
    });

    return div({ class: "sp-section" }, rows);
  }

  _buildLegendSection() {
    return div({ class: "sp-section" }, [
      div({ class: "sp-legend" }, [
        div({ class: "sp-gradient" }),
        div({ class: "sp-legend-labels" }, [
          span({}, translateText("Low")),
          span({}, translateText("Curvature")),
          span({}, translateText("High")),
        ]),
        div({ class: "sp-info" }, [
          translateText("Purple/blue = gentle curve, red/orange = sharp turn."),
          translateText(
            " Longer lines mean a stronger bend. A step in the outline shows an uneven curve."
          ),
        ]),
      ]),
    ]);
  }

  _syncState() {
    speedpunkState.enabled = this.controller.model.enabled;
    speedpunkState.combLengthScale = this.controller.model.combLengthScale;
    speedpunkState.combDensity = this.controller.model.combDensity;
  }
}

customElements.define("panel-speedpunk", SpeedPunkPanel);
