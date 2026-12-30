/**
 * panel-brush — right-sidebar Brush Settings panel.
 *
 * Owns mode selection (Calligraphic / Straight / Sculpt / Eraser) and every
 * brush parameter. The panel stays in sync with the currently selected brush
 * tool; if a non-brush tool is active, slider changes are still persisted for
 * the next brush use.
 *
 * v3 changes vs. the original implementation:
 *   - Single source of truth: defaults + bounds + presets come from
 *     brush-settings.js, not from this file.
 *   - Element references are cached in _render() so the slider handlers
 *     don't query the DOM on every input event.
 *   - The old monkey-patch of `sceneController.setSelectedTool` is replaced
 *     by an explicit tool-change listener registered via the editor.
 *   - Settings flow through BrushSettingsStore. The panel subscribes to
 *     the active tool's store (change events re-render from clamped values);
 *     with no brush tool active, writes go to the shared store for the next
 *     activation. No more unclamped shadow copies.
 */
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import Panel from "./panel.js";
import {
  BRUSH_BOUNDS,
  BRUSH_PRESETS,
  DEFAULT_BRUSH_SETTINGS,
  BrushSettingsStore,
  reloadBrushSettingsStores,
} from "@fontra/core/brush-settings.js";
import {
  BRUSH_TOOL_BOUNDS,
  BRUSH_MODES,
  BRUSH_MODE_TO_TOOL_ID,
} from "./brush-tool-base.js";
import { drawBrushPreview } from "@fontra/core/brush-preview.js";

const DEFAULT_MODE = BRUSH_MODES.CALLIGRAPHIC;

const MODE_LABELS = [
  { id: BRUSH_MODES.CALLIGRAPHIC, key: "sidebar.brush-settings.mode.calligraphic" },
  { id: BRUSH_MODES.STRAIGHT, key: "sidebar.brush-settings.mode.straight" },
  { id: BRUSH_MODES.SCULPT, key: "sidebar.brush-settings.mode.sculpt" },
  { id: BRUSH_MODES.ERASER, key: "sidebar.brush-settings.mode.eraser" },
  { id: BRUSH_MODES.PUPPET, key: "sidebar.brush-settings.mode.puppet" },
];

const FLOAT_KEYS = new Set([
  "contrast",
  "smoothness",
  "taper",
  "simplify",
  "sculptStrength",
]);

function formatValue(key, value) {
  return FLOAT_KEYS.has(key) ? Number(value).toFixed(2) : String(Math.round(value));
}

// Color the part of the track at the left of the thumb
function showFilled(slider) {
  const [min, max] = [parseFloat(slider.min), parseFloat(slider.max)];
  const filled = (100 * (slider.valueAsNumber - min)) / (max - min);
  slider.style.setProperty("--filled", `${filled}%`);
}

const STYLES = `
  .brush-panel { display: flex; flex-direction: column; gap: 0.5rem; }
  .brush-panel-header { font-weight: 600; }
  .brush-panel-section { display: grid; gap: 0.15rem; }
  .brush-panel-section[hidden] { display: none; }

  /* One line for each setting: name, slider, number */
  .brush-row {
    display: grid;
    grid-template-columns: minmax(4.5rem, 32%) minmax(0, 1fr) 3.2rem;
    align-items: center;
    gap: 0.5rem;
    min-height: 1.6rem;
  }
  .brush-row > :nth-child(2):last-child { grid-column: 2 / -1; }
  .brush-row--presets { grid-template-columns: max-content minmax(0, 1fr); }
  .brush-panel-label { line-height: 1.15; user-select: none; }

  .brush-row input[type="range"] {
    width: 100%; min-width: 0; height: 4px; margin: 0; border-radius: 2px; outline: none;
    -webkit-appearance: none; appearance: none; cursor: pointer;
    background: linear-gradient(
      to right,
      var(--accent-color) var(--filled, 0%),
      color-mix(in srgb, currentColor 25%, transparent) var(--filled, 0%)
    );
  }
  .brush-row input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none; appearance: none; width: 13px; height: 13px; border-radius: 50%;
    background: var(--ui-element-background-color); border: 2px solid var(--accent-color);
    cursor: grab;
  }
  .brush-row input[type="range"]::-webkit-slider-thumb:active { cursor: grabbing; }
  .brush-row input[type="range"]:focus-visible { outline: 2px solid var(--accent-color); outline-offset: 5px; }

  .brush-panel-value {
    width: 100%; box-sizing: border-box; padding: 0.15em 0.4em; border: none; border-radius: 0.25em; outline: none;
    font: inherit; font-feature-settings: "tnum"; text-align: right;
    color: var(--text-input-foreground-color); background-color: var(--text-input-background-color);
    appearance: textfield; -moz-appearance: textfield;
  }
  .brush-panel-value::-webkit-inner-spin-button { appearance: none; margin: 0; }
  .brush-panel-value:focus { box-shadow: 0 0 0 1.5px var(--accent-color); }

  .brush-mode-selector {
    display: flex; flex-wrap: wrap; gap: 1px; padding: 2px; border-radius: 0.45em;
    background-color: var(--text-input-background-color);
  }
  .brush-mode-btn {
    flex: 1 0 auto; padding: 0.25em 0.3em; border: none; border-radius: 0.35em; outline: none;
    font: inherit; font-size: 0.92em; color: inherit; background: none; cursor: pointer;
  }
  .brush-mode-btn:hover { background-color: color-mix(in srgb, currentColor 10%, transparent); }
  .brush-mode-btn:focus-visible { box-shadow: 0 0 0 1.5px var(--accent-color); }
  .brush-mode-btn.is-active {
    font-weight: 700; background-color: var(--ui-element-background-color); box-shadow: 0 1px 3px #0004;
  }

  .brush-toggles { display: flex; flex-wrap: wrap; gap: 0.1rem 1.2rem; padding-top: 0.2rem; }
  .brush-toggles > label { display: flex; align-items: center; gap: 0.4em; cursor: pointer; }
  .brush-toggles input { margin: 0; accent-color: var(--accent-color); }

  .brush-preview {
    display: block; width: 100%; height: 44px; border-radius: 0.35em;
    background-color: var(--text-input-background-color);
  }
  .brush-panel-hint { font-size: 0.9em; line-height: 1.35; opacity: 0.65; }
`;

export default class BrushPanel extends Panel {
  identifier = "brush-settings";
  iconPath = "/images/brush-calligraphic.svg";
  static styles = STYLES;

  constructor(editorController) {
    super(editorController);
    this.sceneController = this.editorController.sceneController;
    this._currentMode = DEFAULT_MODE;
    this._brushSettings = { ...this._defaults() };
    // Shared-prefix store (same object sculpt + eraser use). Subscribed as
    // long as the panel is in the page; the active tool's own store is
    // subscribed on top while that tool is selected (see _syncFromTool).
    this._sharedStore = BrushSettingsStore.for("fontra.brush-v2.");
    this._toolStore = null;
    this._onStoreChange = (e) => {
      // With no brush tool active the panel copy is the UI truth: fold the
      // clamped write into it (with a tool active _syncFromTool pulls
      // tool.settings instead).
      if (!this._activeBrushTool() && e?.detail?.values) {
        this._brushSettings = { ...this._brushSettings, ...e.detail.values };
      }
      this._syncFromTool();
    };
  }

  _defaults() {
    // Single source of truth lives in brush-settings.js; no literals here.
    return { ...DEFAULT_BRUSH_SETTINGS };
  }

  // ── Sync plumbing ──────────────────────────────────────────────────────────

  // The panel gets moved around in the page (tabs, floating, layouts), which
  // disconnects and connects it again each time, so listen from here.
  connectedCallback() {
    super.connectedCallback?.();
    this._toolChangeListener = this.editorController.registerToolChangeListener(() =>
      this._syncFromTool()
    );
    this._sharedStore.addEventListener("change", this._onStoreChange);
    this._installStorageListener();
    // Settings may have changed while the panel was out of the page. Deferred,
    // so that the panel's own initialization runs first.
    queueMicrotask(() => this.isConnected && this._syncFromTool());
  }

  _installStorageListener() {
    this._onStorage = (e) => {
      if (!e.key?.startsWith("fontra.brush")) return;
      // Cross-tab write: pull into the singleton stores first so tool
      // snapshots (and the change events below) see the new values.
      reloadBrushSettingsStores();
      this._syncFromTool();
    };
    window.addEventListener("storage", this._onStorage);
  }

  disconnectedCallback() {
    this._toolChangeListener?.();
    this._toolChangeListener = null;
    this._sharedStore?.removeEventListener("change", this._onStoreChange);
    this._toolStore?.removeEventListener("change", this._onStoreChange);
    this._toolStore = null;
    window.removeEventListener("storage", this._onStorage);
    super.disconnectedCallback?.();
  }

  /** Duck-typed "is this a brush tool with editable settings?" */
  _activeBrushTool() {
    const t = this.sceneController.selectedTool;
    return t?.brushMode && t.updateSettings ? t : null;
  }

  _syncFromTool() {
    const tool = this._activeBrushTool();
    // Follow the active tool's store so slider moves (which write through
    // the store) re-render the panel from clamped values. The shared store
    // is permanently subscribed (sculpt/eraser use it), so only track
    // non-shared stores here — sharing one registration would break
    // unsubscribe on tool switch (EventTarget dedupes identical listeners).
    const store =
      tool?._store && tool._store !== this._sharedStore ? tool._store : null;
    if (store !== this._toolStore) {
      this._toolStore?.removeEventListener("change", this._onStoreChange);
      this._toolStore = store;
      this._toolStore?.addEventListener("change", this._onStoreChange);
    }
    if (tool) {
      this._brushSettings = { ...this._brushSettings, ...tool.settings };
      this._currentMode = tool.brushMode || DEFAULT_MODE;
    } else if (this.sceneController.selectedTool?.brushMode) {
      this._currentMode = this.sceneController.selectedTool.brushMode;
    }
    this._render();
  }

  // ── DOM ────────────────────────────────────────────────────────────────────

  getContentElement() {
    // Panel's constructor calls this *before* our own constructor body runs, so
    // the class fields below do not exist yet. Seed them from the same defaults
    // the constructor would use; the constructor then re-assigns identical
    // values, so this is idempotent. Without this the builders below read
    // undefined and the panel renders empty.
    if (!this._currentMode) {
      this._currentMode = DEFAULT_MODE;
    }
    if (!this._brushSettings) {
      this._brushSettings = { ...this._defaults() };
    }
    return html.div({ class: "panel" }, [
      html.div({ class: "panel-section panel-section--flex" }, [
        html.div({ class: "brush-panel" }, [
          html.div({ class: "brush-panel-header panel-title" }, [
            translate("sidebar.brush-settings.title"),
          ]),
          this._createModeSelector(),
          html.createDomElement("canvas", {
            class: "brush-preview",
            id: "brush-preview-canvas",
            width: 200,
            height: 44,
            role: "img",
            ariaLabel: translate("sidebar.brush-settings.preview"),
          }),
          this._createDrawSection(),
          this._createEraserSection(),
          this._createSculptSection(),
          this._createPuppetSection(),
        ]),
      ]),
    ]);
  }

  _createModeSelector() {
    const cur = this._currentMode;
    const buttons = MODE_LABELS.map((m) =>
      html.button(
        {
          "class": `brush-mode-btn ${m.id === cur ? "is-active" : ""}`,
          "data-mode": m.id,
          "onclick": () => this._setMode(m.id),
        },
        [translate(m.key)]
      )
    );
    this._modeContainer = html.div({ class: "brush-mode-selector" }, buttons);
    return this._modeContainer;
  }

  // Everything for the brushes that draw. Every setting has a line of its own that
  // says what it is, so there are no headings in between.
  _createDrawSection() {
    return html.div({ class: "brush-panel-section", id: "brush-draw-section" }, [
      this._createSlider("maxWidth", "max-width", BRUSH_BOUNDS.maxWidth),
      this._createSlider("minWidth", "min-width", BRUSH_BOUNDS.minWidth),
      html.div({ class: "brush-row brush-row--presets" }, [
        html.div({ class: "brush-panel-label" }, [
          translate("sidebar.brush-settings.presets"),
        ]),
        this._createPresets(),
      ]),
      this._createSlider("brushAngle", "brush-angle", BRUSH_BOUNDS.brushAngle),
      this._createSlider("contrast", "contrast", BRUSH_BOUNDS.contrast),
      this._createSlider(
        "smoothness",
        "smoothness",
        BRUSH_BOUNDS.smoothness,
        translate("sidebar.brush-settings.smoothness.hint")
      ),
      this._createSlider("taper", "taper", BRUSH_BOUNDS.taper),
      this._createSlider("simplify", "simplify", BRUSH_TOOL_BOUNDS.simplify),
      html.div({ class: "brush-toggles" }, [
        this._createToggle("brush-pressure-toggle", "pressure", "usePressure"),
        this._createToggle("brush-union-toggle", "union", "autoUnion"),
      ]),
    ]);
  }

  _createPresets() {
    const buttons = BRUSH_PRESETS.map((preset) =>
      html.button(
        {
          class: "brush-mode-btn",
          onclick: () => {
            this._applySetting("maxWidth", preset.maxWidth);
            this._applySetting("minWidth", preset.minWidth);
            this._render();
          },
        },
        [translate(preset.label)]
      )
    );
    return html.div({ class: "brush-mode-selector" }, buttons);
  }

  _createEraserSection() {
    return html.div({ class: "brush-panel-section", id: "eraser-section" }, [
      this._createSlider("eraserWidth", "eraser-width", BRUSH_TOOL_BOUNDS.eraserWidth),
    ]);
  }

  _createSculptSection() {
    return html.div({ class: "brush-panel-section", id: "sculpt-section" }, [
      this._createSlider(
        "sculptRadius",
        "sculpt-radius",
        BRUSH_TOOL_BOUNDS.sculptRadius
      ),
      this._createSlider(
        "sculptStrength",
        "sculpt-strength",
        BRUSH_TOOL_BOUNDS.sculptStrength
      ),
    ]);
  }

  _createPuppetSection() {
    const actionButton = (key, method) =>
      html.button(
        {
          class: "brush-mode-btn",
          onclick: async () => {
            const tool = this._activeBrushTool();
            if (tool?.[method]) await tool[method]();
            this._syncFromTool();
          },
        },
        [translate(key)]
      );
    return html.div({ class: "brush-panel-section", id: "puppet-section" }, [
      this._createSlider("puppetWidth", "puppet-width", BRUSH_TOOL_BOUNDS.puppetWidth),
      html.div({ class: "brush-mode-selector" }, [
        actionButton("sidebar.brush-settings.puppet.skeletonize", "skeletonizeGlyph"),
        actionButton(
          "sidebar.brush-settings.puppet.variants",
          "generateVariantsAndCalt"
        ),
      ]),
      html.div({ class: "brush-panel-hint" }, [
        translate("sidebar.brush-settings.puppet.hint"),
      ]),
    ]);
  }

  // ── Slider / toggle factory ────────────────────────────────────────────────

  _createSlider(key, labelKey, [min, max], hint = "") {
    const label = translate(`sidebar.brush-settings.${labelKey}`);
    const value = this._brushSettings[key] ?? DEFAULT_BRUSH_SETTINGS[key] ?? 90;
    const attributes = {
      min: String(min),
      max: String(max),
      step: FLOAT_KEYS.has(key) ? "0.01" : "1",
      value: formatValue(key, value),
      ariaLabel: label,
    };
    const slider = html.createDomElement("input", {
      ...attributes,
      type: "range",
      id: `brush-slider-${key}`,
    });
    const number = html.createDomElement("input", {
      ...attributes,
      type: "number",
      class: "brush-panel-value",
      id: `brush-slider-${key}-value`,
    });
    showFilled(slider);
    slider.addEventListener("input", () => {
      // The number follows the slider immediately; the canonical value (and the
      // rest of the panel) refreshes via the store's change event below.
      number.value = formatValue(key, slider.value);
      showFilled(slider);
      this._applySetting(key, slider.valueAsNumber);
    });
    number.addEventListener("change", () => {
      if (Number.isFinite(number.valueAsNumber)) {
        this._applySetting(key, number.valueAsNumber);
      }
      // Show what it became: the store keeps the value within its limits
      this._syncFromTool();
      number.value = formatValue(key, this._brushSettings[key]);
    });
    return html.div({ class: "brush-row", title: hint }, [
      html.div({ class: "brush-panel-label" }, [label]),
      slider,
      number,
    ]);
  }

  _createToggle(id, labelKey, settingKey) {
    const checkbox = html.createDomElement("input", { type: "checkbox", id });
    checkbox.checked = this._brushSettings[settingKey] === 1;
    checkbox.addEventListener("change", () => {
      this._applySetting(settingKey, checkbox.checked ? 1 : 0);
      this._render();
    });
    return html.label({}, [checkbox, translate(`sidebar.brush-settings.${labelKey}`)]);
  }

  // ── Mode + apply ───────────────────────────────────────────────────────────

  _setMode(mode) {
    this._currentMode = mode;
    for (const btn of this._modeContainer?.querySelectorAll(".brush-mode-btn") || []) {
      btn.classList.toggle("is-active", btn.dataset.mode === mode);
    }
    const targetId = BRUSH_MODE_TO_TOOL_ID[mode];
    if (targetId) this.editorController.setSelectedTool(targetId);
    this._render(); // Every mode has settings of its own
  }

  _applySetting(key, value) {
    // Apply to the currently active brush tool if any; otherwise persist to
    // the shared store for the next activation. Either way the write goes
    // through a BrushSettingsStore whose change event re-renders this panel
    // from the clamped values — no shadow copies.
    const tool = this._activeBrushTool();
    if (tool?.updateSettings) {
      tool.updateSettings({ [key]: value });
      return;
    }
    this._sharedStore.set({ [key]: value });
  }

  // ── Render + preview ──────────────────────────────────────────────────────

  _render() {
    if (!this.contentElement) return;
    // Mode buttons
    for (const btn of this._modeContainer?.querySelectorAll(".brush-mode-btn") || []) {
      btn.classList.toggle("is-active", btn.dataset.mode === this._currentMode);
    }
    // Sliders + value displays
    for (const [key, value] of Object.entries(this._brushSettings)) {
      const slider = this.contentElement.querySelector(`#brush-slider-${key}`);
      const valueDisplay = this.contentElement.querySelector(
        `#brush-slider-${key}-value`
      );
      if (slider) {
        slider.value = String(value);
        showFilled(slider);
      }
      // Don't get in the way of someone who is typing a number
      if (valueDisplay && valueDisplay !== this.shadowRoot.activeElement) {
        valueDisplay.value = formatValue(key, value);
      }
    }
    // Toggles
    this._syncToggle("brush-pressure-toggle", "usePressure");
    this._syncToggle("brush-union-toggle", "autoUnion");
    // Section visibility
    const isDraw =
      this._currentMode === BRUSH_MODES.CALLIGRAPHIC ||
      this._currentMode === BRUSH_MODES.STRAIGHT;
    this._setSectionVisible("brush-draw-section", isDraw);
    this._setSectionVisible("eraser-section", this._currentMode === BRUSH_MODES.ERASER);
    this._setSectionVisible("sculpt-section", this._currentMode === BRUSH_MODES.SCULPT);
    this._setSectionVisible("puppet-section", this._currentMode === BRUSH_MODES.PUPPET);
    this._updatePreview();
  }

  _syncToggle(id, key) {
    const checkbox = this.contentElement?.querySelector(`#${id}`);
    if (checkbox) checkbox.checked = this._brushSettings[key] === 1;
  }

  _setSectionVisible(id, visible) {
    const el = this.contentElement?.querySelector(`#${id}`);
    if (el) el.hidden = !visible;
  }

  _updatePreview() {
    const canvas = this.contentElement?.querySelector("#brush-preview-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.clearRect(0, 0, rect.width, rect.height);
    drawBrushPreview(ctx, rect.width, rect.height, this._brushSettings);
  }

  async toggle(on, _focus) {
    if (!on) return;
    this._syncFromTool();
    requestAnimationFrame(() => this._updatePreview());
  }
}

customElements.define("panel-brush-settings", BrushPanel);
