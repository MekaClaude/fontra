// Sidebar panel for the Control Grid plugin: spacing, offset, major lines
// and per-glyph activation.
//
// Plugins load via a native dynamic import, so `@fontra/...` specifiers
// cannot be resolved. `Panel` (a thin `SimpleElement` subclass) is inlined
// here, and the DOM helpers come from the shared _shared/dom.js module,
// mirroring the sketch-layer plugin.

import { controlStyles } from "../_shared/controls.js";
import { el } from "../_shared/dom.js";
import {
  applyPreset,
  BUILT_IN_PRESETS,
  clearGlyphStates,
  deletePreset,
  glyphEnabled,
  resetSettings,
  savePreset,
  setGlyphEnabled,
  state,
  userPresets,
} from "./grid-store.js";
import { translate } from "./texts.js";

class SimpleElement extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._appendStyleLink("/css/shared.css");
    if (this.constructor.styles) {
      this._appendStyle(this.constructor.styles);
    }
  }

  _appendStyle(cssText) {
    const style = document.createElement("style");
    style.textContent = cssText;
    this.shadowRoot.appendChild(style);
  }

  _appendStyleLink(href) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    this.shadowRoot.appendChild(link);
  }
}

class Panel extends SimpleElement {
  constructor(plugin) {
    super();
    this.plugin = plugin;
    this.editorController = plugin.editor;
    this.fontController = plugin.editor.fontController;
    this.contentElement = this.getContentElement();
    this.shadowRoot.appendChild(this.contentElement);
  }

  getContentElement() {}

  async toggle(on, focus) {}
}

const div = (attrs, ...children) => el("div", attrs, children);
const label = (attrs, ...children) => el("label", attrs, children);
const input = (attrs) => el("input", attrs);
const button = (attrs, ...children) => el("button", attrs, children);

export default class ControlGridPanel extends Panel {
  identifier = "control-grid-plugin";
  name = translate("Control Grid");
  iconPath = "/images/panel-control-grid.svg";

  static styles = `
    ${controlStyles}
    #control-grid-panel { padding: 4px 12px 12px; display: flex; flex-direction: column; gap: 10px; }
    .cg-section { display: flex; flex-direction: column; gap: 4px; }
    /* Short settings sit side by side */
    .cg-pairs { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 4px 14px; }
    .cg-pairs > .cg-wide { grid-column: 1 / -1; }
    .cg-section-title {
      font-size: 11px; font-weight: 500; text-transform: uppercase;
      letter-spacing: .05em; color: var(--ui-element-foreground-color);
      opacity: .55; padding-bottom: 2px;
      border-bottom: 0.5px solid var(--ui-border-color);
    }
    .cg-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .cg-label { white-space: nowrap; font-size: 12px; color: var(--ui-element-foreground-color); }
    .cg-hint { font-size: 11px; opacity: .55; line-height: 1.5; }
    .cg-status { font-size: 11px; opacity: .6; }
    .cg-color {
      width: 44px;
      height: 22px;
      padding: 0;
      border: 1px solid var(--ui-border-color);
      border-radius: var(--ui-radius-s);
      background: none;
      cursor: pointer;
    }
    .cg-select { flex: 1; min-width: 0; font: inherit; font-size: 12px; }
    input.cg-number { width: 44px; padding-right: 2px; }
  `;

  getContentElement() {
    this._inputs = {};

    this._status = div({ class: "cg-status" });

    this._glyphCheckbox = input({ type: "checkbox" });
    this._glyphCheckbox.addEventListener("change", () => {
      const glyphName = this.selectedGlyphName;
      if (!glyphName) {
        return;
      }
      setGlyphEnabled(glyphName, this._glyphCheckbox.checked);
      this.plugin.changed();
    });

    const showAllButton = button(
      { class: "cg-button", type: "button" },
      translate("Show on all glyphs")
    );
    showAllButton.addEventListener("click", () => {
      clearGlyphStates();
      this.plugin.changed();
    });

    const resetButton = button(
      { class: "cg-button", type: "button" },
      translate("Reset settings")
    );
    resetButton.addEventListener("click", () => {
      resetSettings();
      this.refreshInputs();
      this.plugin.changed();
    });

    this.editorController.sceneController?.sceneSettingsController?.addKeyListener(
      "selectedGlyphName",
      () => this.refreshStatus()
    );

    const letterBoxCheckbox = this._checkbox("letterBox");
    letterBoxCheckbox.addEventListener("change", () => this._updateModeVisibility());

    // Canvas-mode spacing, hidden while the letter box is on.
    this._spacingRows = [
      this._row(
        translate("Column spacing"),
        this._numberInput("columnSpacing", { min: 1 })
      ),
      this._row(translate("Row spacing"), this._numberInput("rowSpacing", { min: 1 })),
    ];
    this._updateModeVisibility();

    this.refreshStatus();

    return div({ id: "control-grid-panel" }, [
      this._buildPresetSection(),
      this._pairs(translate("Grid"), [
        this._row(translate("Columns"), this._checkbox("showColumns")),
        this._row(
          translate("Column lines"),
          this._numberInput("columnLines", { min: 2 })
        ),
        this._row(translate("Rows"), this._checkbox("showRows")),
        this._row(translate("Row lines"), this._numberInput("rowLines", { min: 2 })),
        this._row(translate("Letter box"), letterBoxCheckbox),
        this._row(translate("Padding"), this._numberInput("padding", { min: 0 })),
        this._row(translate("Snap to metrics"), this._checkbox("snap")),
        this._wideRow(
          translate("Major line every"),
          this._numberInput("majorEvery", { min: 0 })
        ),
        this._wideRow(
          translate("Snap points to the grid"),
          this._checkbox("snapPoints")
        ),
        ...this._spacingRows,
      ]),
      this._pairs(translate("Colors"), [
        this._row(translate("Grid box"), this._colorInput("boxColor")),
        this._row(translate("Columns"), this._colorInput("columnColor")),
        this._row(translate("Rows"), this._colorInput("rowColor")),
        this._row(translate("Major lines"), this._colorInput("majorColor")),
        this._row(
          translate("Opacity (%)"),
          this._numberInput("opacity", { min: 5, max: 100 })
        ),
      ]),
      this._pairs(translate("Origin offset"), [
        this._row("X", this._numberInput("offsetX", { min: -1000000 })),
        this._row("Y", this._numberInput("offsetY", { min: -1000000 })),
      ]),
      this._section(translate("This glyph"), [
        this._status,
        this._row(translate("Show grid"), this._glyphCheckbox),
        showAllButton,
      ]),
      this._section(translate("Reset"), [resetButton]),
      div(
        { class: "cg-hint" },
        translate("Ctrl+Shift+G toggles the grid on the selected glyph.")
      ),
    ]);
  }

  _buildPresetSection() {
    this._presetSelect = el("select", { class: "cg-select" });
    this._presetSelect.addEventListener("change", () => {
      if (applyPreset(this._presetSelect.value)) {
        this.refreshInputs();
        this.plugin.changed();
      }
      this._updateDeleteButton();
    });

    this._presetName = input({
      class: "cg-select",
      type: "text",
      placeholder: translate("Name for a new preset"),
    });
    const saveButton = button(
      { class: "cg-button", type: "button" },
      translate("Save")
    );
    saveButton.addEventListener("click", () => {
      const name = this._presetName.value.trim();
      if (!savePreset(name)) {
        this._presetHint.textContent = name
          ? translate(
              "That name is taken by a built-in preset, or the preset could not be stored."
            )
          : translate("Type a name first.");
        return;
      }
      this._presetHint.textContent = translate("Saved “%0”.", name);
      this._presetName.value = "";
      this._refreshPresets(name);
    });

    this._deleteButton = button(
      { class: "cg-button", type: "button" },
      translate("Delete")
    );
    this._deleteButton.addEventListener("click", () => {
      const name = this._presetSelect.value;
      if (deletePreset(name)) {
        this._presetHint.textContent = translate("Deleted “%0”.", name);
        this._refreshPresets();
      }
    });
    this._presetHint = div({ class: "cg-hint" });
    this._refreshPresets();

    return this._section(translate("Presets"), [
      div({ class: "cg-row" }, [this._presetSelect, this._deleteButton]),
      div({ class: "cg-row" }, [this._presetName, saveButton]),
      this._presetHint,
    ]);
  }

  _refreshPresets(selected = "") {
    const names = [...Object.keys(BUILT_IN_PRESETS), ...Object.keys(userPresets())];
    this._presetSelect.replaceChildren(
      el("option", { value: "" }, translate("Choose a preset…")),
      ...names.map((name) =>
        el(
          "option",
          { value: name },
          Object.hasOwn(BUILT_IN_PRESETS, name) ? translate(name) : name
        )
      )
    );
    this._presetSelect.value = selected;
    this._updateDeleteButton();
  }

  _updateDeleteButton() {
    this._deleteButton.disabled = !Object.hasOwn(
      userPresets(),
      this._presetSelect.value
    );
  }

  get selectedGlyphName() {
    return this.editorController.sceneController?.sceneSettings?.selectedGlyphName;
  }

  refreshStatus() {
    const glyphName = this.selectedGlyphName;
    const enabled = glyphName ? glyphEnabled(glyphName) : false;
    this._status.textContent = glyphName
      ? translate(
          "%0: grid %1",
          glyphName,
          enabled ? translate("shown") : translate("hidden")
        )
      : translate("No glyph selected");
    this._glyphCheckbox.disabled = !glyphName;
    this._glyphCheckbox.checked = enabled;
  }

  refreshInputs() {
    for (const [key, element] of Object.entries(this._inputs)) {
      if (element.type === "checkbox") {
        element.checked = state.settings[key];
      } else {
        element.value = String(state.settings[key]);
      }
    }
    this._updateModeVisibility();
    this.refreshStatus();
  }

  // The canvas-mode spacing rows only make sense when the letter box is off.
  _updateModeVisibility() {
    if (!this._spacingRows) {
      return;
    }
    const display = state.settings.letterBox ? "none" : "";
    for (const row of this._spacingRows) {
      row.style.display = display;
    }
  }

  async toggle(on, focus) {
    if (on) {
      this.refreshInputs();
    }
  }

  _numberInput(key, { min = 0, max = Infinity, step = 1 } = {}) {
    const numberInput = input({
      class: "cg-number",
      type: "number",
      min: String(min),
      step: String(step),
      value: String(state.settings[key]),
    });
    numberInput.addEventListener("change", () => {
      const value = parseFloat(numberInput.value);
      if (!Number.isFinite(value) || value < min || value > max) {
        numberInput.value = String(state.settings[key]);
        return;
      }
      state.settings[key] = value;
      this.plugin.changed();
    });
    this._inputs[key] = numberInput;
    return numberInput;
  }

  _colorInput(key) {
    const colorInput = input({
      class: "cg-color",
      type: "color",
      value: state.settings[key],
    });
    colorInput.addEventListener("input", () => {
      state.settings[key] = colorInput.value;
      this.plugin.changed();
    });
    this._inputs[key] = colorInput;
    return colorInput;
  }

  _checkbox(key) {
    const checkbox = input({ type: "checkbox", checked: state.settings[key] });
    checkbox.addEventListener("change", () => {
      state.settings[key] = checkbox.checked;
      this.plugin.changed();
    });
    this._inputs[key] = checkbox;
    return checkbox;
  }

  _row(labelText, control) {
    return div({ class: "cg-row" }, [label({ class: "cg-label" }, labelText), control]);
  }

  // Two settings to a line when there is room for it
  _pairs(title, rows) {
    return this._section(title, [div({ class: "cg-pairs" }, rows)]);
  }

  // A setting whose name is too long for half a line
  _wideRow(labelText, control) {
    const row = this._row(labelText, control);
    row.classList.add("cg-wide");
    return row;
  }

  _section(title, children) {
    return div({ class: "cg-section" }, [
      div({ class: "cg-section-title" }, title),
      ...children,
    ]);
  }
}

customElements.define("panel-control-grid-plugin", ControlGridPanel);
