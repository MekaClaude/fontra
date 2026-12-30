// Sidebar panel for the Sketch Layer plugin: drawing-mode toggle, pen
// and eraser settings, undo, clearing, and export/import of the sketches.

import { el } from "../_shared/dom.js";
import { Panel } from "../_shared/panel.js";
import { getPersistError, getStoreUsage, savePenSettings } from "./sketch-store.js";
import { translate } from "./texts.js";

const div = (attrs, ...children) => el("div", attrs, children);
const span = (attrs, ...children) => el("span", attrs, children);
const label = (attrs, ...children) => el("label", attrs, children);
const input = (attrs) => el("input", attrs);
const button = (attrs, ...children) => el("button", attrs, children);

export const PEN_COLORS = [
  "#FF5470",
  "#2563EB",
  "#1D9E75",
  "#F5A623",
  "#8B5CF6",
  "#18181B",
];

export default class SketchLayerPanel extends Panel {
  identifier = "sketch-layer-plugin";
  iconPath = "/images/panel-sketch.svg";

  static styles = `
    #sketch-panel { padding: 12px; display: flex; flex-direction: column; gap: 12px; }
    .sk-section { display: flex; flex-direction: column; gap: 6px; }
    .sk-section-title {
      font-size: 11px; font-weight: 500; text-transform: uppercase;
      letter-spacing: .05em; color: var(--ui-element-foreground-color);
      opacity: .55; padding-bottom: 2px;
      border-bottom: 0.5px solid var(--ui-border-color);
    }
    .sk-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .sk-label { font-size: 12px; color: var(--ui-element-foreground-color); }
    .sk-hint { font-size: 11px; opacity: .55; line-height: 1.5; }
    .sk-swatches { display: flex; gap: 6px; }
    .sk-swatch {
      width: 18px; height: 18px; border-radius: 9px;
      border: 2px solid transparent; cursor: pointer; padding: 0;
      outline: 1px solid rgba(128, 128, 128, 0.35);
    }
    .sk-swatch.selected { border-color: var(--ui-element-foreground-color); }
    .sk-button {
      background-color: var(--ui-field-color);
      color: var(--ui-element-foreground-color);
      border: 1px solid var(--ui-border-color);
      border-radius: var(--ui-radius-m);
      padding: 3px 10px;
      font-size: 12px;
      cursor: pointer;
      font-family: inherit;
    }
    .sk-button:hover { border-color: var(--ui-element-foreground-color); }
    .sk-status { font-size: 11px; opacity: .6; }
    .sk-status.sk-status-error {
      opacity: 1;
      color: var(--ui-error-color);
      font-weight: 600;
    }
    .sk-tool {
      flex: 1;
      background-color: var(--ui-field-color);
      color: var(--ui-element-foreground-color);
      border: 1px solid var(--ui-border-color);
      border-radius: var(--ui-radius-m);
      padding: 3px 8px;
      font-size: 12px;
      cursor: pointer;
      font-family: inherit;
    }
    .sk-tool:hover { border-color: var(--ui-strong-border-color); }
    .sk-tool.selected {
      color: var(--accent-foreground-color);
      background-color: var(--accent-color);
      border-color: var(--accent-color);
      font-weight: 600;
    }
    .sk-tool:disabled { opacity: .4; cursor: default; }
    input[type="range"] { flex: 1; min-width: 0; }
  `;

  // Set by start.js before the panel is made.
  get plugin() {
    return this.editorController.__sketchLayer;
  }

  getContentElement() {
    const state = this.plugin.state;

    this._modeCheckbox = input({
      type: "checkbox",
      checked: state.mode,
    });
    this._modeCheckbox.addEventListener("change", () => {
      this.plugin.setMode(this._modeCheckbox.checked);
    });

    this._widthSlider = input({
      type: "range",
      min: "2",
      max: "80",
      step: "1",
      value: String(state.width),
    });
    this._widthValue = span({ class: "sk-label" }, String(state.width));
    this._widthSlider.addEventListener("input", () => {
      state.width = parseInt(this._widthSlider.value, 10) || 24;
      this._widthValue.textContent = String(state.width);
      savePenSettings();
    });

    this._opacitySlider = input({
      type: "range",
      min: "10",
      max: "100",
      step: "5",
      value: String(state.opacity),
    });
    this._opacityValue = span({ class: "sk-label" }, `${state.opacity}%`);
    this._opacitySlider.addEventListener("input", () => {
      state.opacity = parseInt(this._opacitySlider.value, 10) || 100;
      this._opacityValue.textContent = `${state.opacity}%`;
      savePenSettings();
      this.editorController.canvasController.requestUpdate();
    });

    const toolButton = (text, title, onClick) => {
      const element = button({ class: "sk-tool", type: "button", title }, text);
      element.addEventListener("click", onClick);
      return element;
    };
    this._toolButtons = {
      pen: toolButton(translate("Pen"), translate("Draw (E)"), () =>
        this.plugin.setTool("pen")
      ),
      eraser: toolButton(
        translate("Eraser"),
        translate("Remove whole strokes (E)"),
        () => this.plugin.setTool("eraser")
      ),
    };
    this._undoButton = toolButton(
      translate("Undo"),
      translate("Undo the last sketch change"),
      () => this.plugin.undoRedo(false)
    );
    this._redoButton = toolButton(
      translate("Redo"),
      translate("Redo the last sketch change"),
      () => this.plugin.undoRedo(true)
    );
    this._exportButton = toolButton(
      translate("Export…"),
      translate("Save all sketches to a file"),
      () => this.plugin.exportSketches()
    );
    this._importButton = toolButton(
      translate("Import…"),
      translate("Add the sketches of an exported file"),
      () => this.plugin.importSketches()
    );
    this.updateTool();

    this._swatches = PEN_COLORS.map((color) => {
      const swatch = button({
        class: "sk-swatch",
        type: "button",
        title: color,
        style: `background-color: ${color};`,
      });
      swatch.addEventListener("click", () => {
        state.color = color;
        this._updateSwatchSelection();
        savePenSettings();
        this.plugin.setTool("pen");
      });
      return swatch;
    });

    const clearGlyphButton = button(
      { class: "sk-button", type: "button" },
      translate("Clear glyph")
    );
    clearGlyphButton.addEventListener("click", () => {
      this.plugin.clearGlyph();
      this.refreshStatus();
    });

    const clearAllButton = button(
      { class: "sk-button", type: "button" },
      translate("Clear all (project)")
    );
    clearAllButton.addEventListener("click", () => {
      // "Clear all" can be undone, but only until the page is reloaded: ask
      // first.
      if (
        !window.confirm(
          translate(
            "Clear every sketch in this project?\n\nYou can undo this until you reload the page."
          )
        )
      ) {
        return;
      }
      this.plugin.clearAll();
      this.refreshStatus();
    });

    this._status = div({ class: "sk-status" });

    this.editorController.sceneController.sceneSettingsController.addKeyListener(
      "selectedGlyphName",
      () => this.refreshStatus()
    );

    // The save happens on a timer, so a failed save can only be reported
    // through an event.
    window.addEventListener("fontra-sketch-layer-persist-error", () =>
      this.refreshStatus()
    );

    this._updateSwatchSelection();
    this.refreshStatus();

    const content = div({ id: "sketch-panel" }, [
      this._buildModeSection(),
      this._buildPenSection(clearGlyphButton, clearAllButton),
      this._buildStatusSection(),
      div(
        { class: "sk-hint" },
        translate(
          "Draw on the canvas while drawing mode is on. Toggle it with the S key, exit with Esc. E switches between pen and eraser, Ctrl/Cmd+Z undoes."
        )
      ),
      (this._place = div({ class: "sk-hint" })),
      (this._others = el("details", { class: "sk-section", hidden: true })),
    ]);
    this._refreshPlace();
    return content;
  }

  _buildModeSection() {
    return div({ class: "sk-section" }, [
      div({ class: "sk-section-title" }, translate("Sketch")),
      div({ class: "sk-row" }, [
        label({ class: "sk-label" }, translate("Drawing mode")),
        this._modeCheckbox,
      ]),
      div({ class: "sk-row" }, [this._toolButtons.pen, this._toolButtons.eraser]),
      div({ class: "sk-row" }, [this._undoButton, this._redoButton]),
    ]);
  }

  _buildPenSection(clearGlyphButton, clearAllButton) {
    return div({ class: "sk-section" }, [
      div({ class: "sk-section-title" }, translate("Pen")),
      div({ class: "sk-row" }, [
        label({ class: "sk-label" }, translate("Color")),
        div({ class: "sk-swatches" }, this._swatches),
      ]),
      div({ class: "sk-row" }, [
        label({ class: "sk-label" }, translate("Width")),
        this._widthSlider,
        this._widthValue,
      ]),
      div({ class: "sk-row" }, [
        label({ class: "sk-label" }, translate("Opacity")),
        this._opacitySlider,
        this._opacityValue,
      ]),
      div({ class: "sk-row" }, [clearGlyphButton, clearAllButton]),
    ]);
  }

  _buildStatusSection() {
    return div({ class: "sk-section" }, [
      this._status,
      div({ class: "sk-row" }, [this._exportButton, this._importButton]),
    ]);
  }

  // Where the sketches are saved, and those that are not in a font yet
  _refreshPlace() {
    if (!this._place) {
      return;
    }
    this._place.textContent = this.plugin.isInFont
      ? translate("Sketches are saved in the font.")
      : translate(
          "This font can't hold sketches, or it is read-only: they are saved on this computer. Export them to keep a copy."
        );

    const others = this.plugin.otherSketches();
    this._others.hidden = !others.length;
    if (!others.length) {
      return;
    }
    this._others.replaceChildren(
      el("summary", { class: "sk-label" }, [
        translate("Sketches from other fonts (%0)", others.length),
      ]),
      div(
        { class: "sk-hint" },
        translate(
          "Older sketches on this computer. If you renamed or moved this font, its own sketches may be here."
        )
      ),
      ...others.map(({ projectId, glyphCount }) => {
        const add = button(
          { class: "sk-button", type: "button" },
          translate("Add to this font")
        );
        add.addEventListener("click", async () => {
          add.disabled = true;
          const count = await this.plugin.addSketchesFrom(projectId);
          add.textContent = translate("Added (%0)", count);
        });
        return div({ class: "sk-row" }, [
          span(
            { class: "sk-label", title: projectId },
            `${projectId.split(/[\\/]/).pop()} (${glyphCount})`
          ),
          add,
        ]);
      })
    );
  }

  _updateSwatchSelection() {
    const color = this.plugin.state.color;
    for (const swatch of this._swatches) {
      swatch.classList.toggle(
        "selected",
        (swatch.title || "").toLowerCase() === color.toLowerCase()
      );
    }
  }

  /** Called by the plugin when the mode changes from elsewhere (action/shortcut). */
  setModeIndicator(onOff) {
    this._modeCheckbox.checked = !!onOff;
  }

  updateTool() {
    for (const [tool, element] of Object.entries(this._toolButtons)) {
      element.classList.toggle("selected", tool === this.plugin.state.tool);
    }
  }

  refreshStatus() {
    if (!this._status) {
      return;
    }
    this._undoButton.disabled = !this.plugin.canUndo(false);
    this._redoButton.disabled = !this.plugin.canUndo(true);
    // A failed save comes first: it is the one thing the designer has to
    // know about — the strokes they see are not on disk.
    const persistError = getPersistError();
    if (persistError) {
      this._status.textContent = persistError;
      this._status.classList.add("sk-status-error");
      return;
    }
    this._status.classList.remove("sk-status-error");
    const projectId = this.plugin.state.projectId;
    const glyphName =
      this.editorController.sceneController.sceneSettings.selectedGlyphName;
    let text;
    if (!projectId) {
      text = "";
    } else if (!glyphName) {
      text = translate("No glyph selected");
    } else {
      const count = this.plugin.strokeCount(projectId, glyphName);
      text =
        count === 1
          ? translate("1 stroke on %0", glyphName)
          : translate("%0 strokes on %1", count, glyphName);
    }
    const usage = getStoreUsage();
    if (usage > 0.8) {
      text += translate(
        " · storage %0% full, export a copy soon",
        Math.round(usage * 100)
      );
    }
    this._status.textContent = text;
  }
}

if (!customElements.get("panel-sketch-layer-plugin")) {
  customElements.define("panel-sketch-layer-plugin", SketchLayerPanel);
}
