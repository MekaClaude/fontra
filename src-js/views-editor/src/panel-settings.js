import { applicationSettingsController } from "@fontra/core/application-settings.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import "@fontra/web-components/appearance-settings.js";
import Panel from "./panel.js";
import { isStudioEnabled, setStudioEnabled } from "./studio.js";

export default class SettingsPanel extends Panel {
  identifier = "settings";
  iconPath = "/images/gear.svg";

  _visible = false;

  constructor(editorController) {
    super(editorController);
  }

  getContentElement() {
    this._container = html.div({
      class: "panel-section panel-section--scrollable",
      style: "height: 100%; box-sizing: border-box;",
    });
    return html.div({ class: "panel" }, [this._container]);
  }

  async toggle(on, focus) {
    this._visible = on;
    if (on) {
      this._render();
    }
  }

  _render() {
    this._container.innerHTML = "";

    const t = (key, fallback) => {
      const res = translate(key);
      return res === key ? translate(fallback) : res;
    };

    // ── Section: Appearance ─────────────────────────────────────────────
    this._container.appendChild(html.createDomElement("appearance-settings"));

    // ── Section: Layout ─────────────────────────────────────────────────
    this._container.appendChild(
      this._makeHeader(t("sidebar.settings.layout", "Layout"))
    );
    this._container.appendChild(
      this._makeCheckbox(
        "setting-classic-layout",
        t("sidebar.settings.classic-layout", "Classic Fontra Layout"),
        !isStudioEnabled(),
        (checked) => setStudioEnabled(!checked)
      )
    );

    // ── Section: Toolbar ────────────────────────────────────────────────
    this._container.appendChild(
      this._makeHeader(t("sidebar.settings.toolbar", "Toolbar"))
    );
    this._container.appendChild(
      this._makeCheckbox(
        "setting-toolbar-bottom",
        t("sidebar.settings.toolbar-bottom", "Toolbar at Bottom"),
        applicationSettingsController.model.toolsMenuPosition === "bottom",
        (checked) => {
          applicationSettingsController.model.toolsMenuPosition = checked
            ? "bottom"
            : "top";
        }
      )
    );
    this._container.appendChild(
      this._makeCheckbox(
        "setting-toolbar-show-all-tools",
        t("sidebar.settings.toolbar-show-all-tools", "Show All Tools"),
        !!applicationSettingsController.model.showAllTools,
        (checked) => {
          applicationSettingsController.model.showAllTools = checked;
        }
      )
    );

    // ── Section: Editor Appearance (Visualization Layers) ───────────────
    this._container.appendChild(
      this._makeHeader(t("action-topics.glyph-editor-appearance", "Editor Appearance"))
    );
    const layerDefs = this.editorController.visualizationLayers.definitions.filter(
      (layer) => layer.userSwitchable
    );
    for (const layerDef of layerDefs) {
      this._container.appendChild(
        this._makeCheckbox(
          `setting-layer-${layerDef.identifier}`,
          t(layerDef.name, layerDef.name),
          !!this.editorController.visualizationLayersSettings.model[
            layerDef.identifier
          ],
          (checked) => {
            this.editorController.visualizationLayersSettings.model[
              layerDef.identifier
            ] = checked;
          }
        )
      );
    }

    // ── Section: Application Settings ───────────────────────────────────
    this._container.appendChild(
      this._makeHeader(t("sidebar.settings.application", "Application Settings"))
    );

    const boolSettings = [
      {
        key: "rectSelectLiveModifierKeys",
        label: t(
          "sidebar.settings.rectSelectLiveModifierKeys",
          "Live Modifier Keys for Rect Select"
        ),
      },
      {
        key: "alwaysShowGlobalAxesInComponentLocation",
        label: t(
          "sidebar.settings.alwaysShowGlobalAxesInComponentLocation",
          "Always Show Global Axes in Component Location"
        ),
      },
      {
        key: "sortComponentLocationGlyphAxes",
        label: t(
          "sidebar.settings.sortComponentLocationGlyphAxes",
          "Sort Component Location Glyph Axes"
        ),
      },
      {
        key: "disableAdHocMarks",
        label: t("sidebar.settings.disableAdHocMarks", "Disable Ad-Hoc Marks"),
      },
      {
        key: "shapingDebuggerShowIneffectiveItems",
        label: t(
          "sidebar.settings.shapingDebuggerShowIneffectiveItems",
          "Show Ineffective Items in Shaping Debugger"
        ),
      },
    ];

    for (const { key, label } of boolSettings) {
      this._container.appendChild(
        this._makeCheckbox(
          `setting-app-${key}`,
          label,
          !!applicationSettingsController.model[key],
          (checked) => {
            applicationSettingsController.model[key] = checked;
          }
        )
      );
    }
  }

  // ── Helpers ─────────────────────────────────────────────────────────────

  _makeHeader(title) {
    return html.div(
      {
        style: "font-weight: 600; margin-top: 1.4em; margin-bottom: 0.5em;",
      },
      [title]
    );
  }

  _makeCheckbox(id, label, checked, onChange) {
    const checkbox = html.input({
      type: "checkbox",
      id,
      onchange: (e) => onChange(e.target.checked),
    });
    checkbox.checked = checked;

    const lbl = html.label({ for: id, style: "cursor: pointer;" }, [label]);

    return html.div(
      { class: "panel-section--checkbox", style: "margin-bottom: 0.35em;" },
      [checkbox, lbl]
    );
  }
}

customElements.define("panel-settings", SettingsPanel);
