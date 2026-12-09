// Sidebar panel for Puppet Stroke: mode toggle, default width, cap style,
// selected-dot width, stroke housekeeping, and Bake.
//
// Plugins load via a native dynamic import, so `@fontra/...` specifiers
// cannot be resolved; the tiny Panel base is inlined (as in sketch-layer)
// and `el` comes from the shared _shared/dom.js helper.

import { el } from "../_shared/dom.js";
import { clampWidth } from "./puppet-geometry.js";
import { bakeStrokes } from "./puppet-bake.js";
import {
  clearGlyph,
  getPersistError,
  removeLastDot,
  selectedStrokeDot,
  setDotWidth,
  state,
  strokesFor,
} from "./puppet-store.js";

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
}

const div = (attrs, ...children) => el("div", attrs, children);
const span = (attrs, ...children) => el("span", attrs, children);
const label = (attrs, ...children) => el("label", attrs, children);
const input = (attrs) => el("input", attrs);
const button = (attrs, ...children) => el("button", attrs, children);
const selectEl = (attrs, children) => el("select", attrs, children);
const option = (attrs, ...children) => el("option", attrs, children);

export default class PuppetStrokePanel extends Panel {
  identifier = "puppet-stroke-plugin";
  inlineSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none" stroke="currentColor" stroke-width="14"><path d="M36 220 C96 150 120 110 220 36" stroke-dasharray="18 14"/><circle cx="74" cy="176" r="22"/><circle cx="138" cy="118" r="22"/><circle cx="196" cy="62" r="22"/></svg>`;

  static styles = `
    #puppet-panel { padding: 12px; display: flex; flex-direction: column; gap: 12px; }
    .pp-section { display: flex; flex-direction: column; gap: 6px; }
    .pp-section-title {
      font-size: 11px; font-weight: 500; text-transform: uppercase;
      letter-spacing: .05em; color: var(--ui-element-foreground-color);
      opacity: .55; padding-bottom: 2px;
      border-bottom: 0.5px solid var(--ui-element-background-color);
    }
    .pp-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .pp-label { font-size: 12px; color: var(--ui-element-foreground-color); }
    .pp-hint { font-size: 11px; opacity: .55; line-height: 1.5; }
    .pp-buttons { display: flex; flex-wrap: wrap; gap: 6px; }
    .pp-button {
      background-color: var(--ui-element-background-color);
      color: var(--ui-element-foreground-color);
      border: 1px solid var(--border-color, #8888);
      border-radius: 6px; padding: 3px 10px; font-size: 12px;
      cursor: pointer; font-family: inherit;
    }
    .pp-button:hover { border-color: var(--ui-element-foreground-color); }
    .pp-button.pp-primary { background-color: #0099FF; border-color: #0099FF; color: #fff; }
    .pp-button:disabled { opacity: .45; cursor: default; }
    .pp-status { font-size: 11px; opacity: .65; white-space: pre-line; }
    .pp-status.pp-error { opacity: 1; color: var(--fontra-red-color, #e22); font-weight: 600; }
    input[type="range"] { flex: 1; }
    .pp-value { font-size: 11px; min-width: 3.2em; text-align: right; font-variant-numeric: tabular-nums; }
  `;

  constructor(plugin) {
    super(plugin);
    const sceneController = this.editorController.sceneController;
    sceneController?.addCurrentGlyphChangeListener?.(() => this.refreshStatus());
    sceneController?.sceneSettingsController?.addKeyListener?.("selectedGlyphName", () =>
      this.refreshStatus()
    );
  }

  _glyphName() {
    return this.editorController.sceneController?.sceneSettings?.selectedGlyphName ?? null;
  }

  getContentElement() {
    const root = div({ id: "puppet-panel" });

    // Mode
    const modeSection = div({ className: "pp-section" });
    modeSection.append(el("div", { className: "pp-section-title" }, ["Puppet Stroke"]));
    this._modeButton = button({ className: "pp-button pp-primary" }, ["Start puppet mode (P)"]);
    this._modeButton.addEventListener("click", () => this.plugin.toggleMode());
    modeSection.append(this._modeButton);
    modeSection.append(
      div(
        { className: "pp-hint" },
        [
          "Click the canvas to place spine dots, drag a dot to move it, Alt+drag (or wheel) a dot to change its width. Bake writes the rebuilt outline into the glyph as one undo step."
        ]
      )
    );
    root.append(modeSection);

    // Settings
    const settings = div({ className: "pp-section" });
    settings.append(el("div", { className: "pp-section-title" }, ["Stroke"]));

    this._defaultWidth = input({ type: "range", min: "4", max: "400", step: "1", value: String(state.defaultWidth) });
    this._defaultWidthValue = span({ className: "pp-value" }, [`${state.defaultWidth}u`]);
    this._defaultWidth.addEventListener("input", () => {
      state.defaultWidth = clampWidth(Number(this._defaultWidth.value));
      this._defaultWidthValue.textContent = `${Math.round(state.defaultWidth)}u`;
    });
    settings.append(
      div({ className: "pp-row" }, [
        label({ className: "pp-label" }, ["New dot width"]),
        this._defaultWidth,
        this._defaultWidthValue,
      ])
    );

    this._capSelect = selectEl({}, [
      option({ value: "round" }, ["Round caps"]),
      option({ value: "butt" }, ["Butt caps"]),
    ]);
    this._capSelect.addEventListener("change", () => {
      state.defaultCap = this._capSelect.value === "butt" ? "butt" : "round";
    });
    settings.append(
      div({ className: "pp-row" }, [
        label({ className: "pp-label" }, ["Caps (new strokes)"]),
        this._capSelect,
      ])
    );

    this._dotWidth = input({ type: "range", min: "2", max: "600", step: "1", value: "80" });
    this._dotWidthValue = span({ className: "pp-value" }, ["—"]);
    this._dotWidth.addEventListener("input", () => {
      const sel = selectedStrokeDot();
      if (!sel) return;
      setDotWidth(
        state.projectId,
        sel.glyphName,
        sel.strokeIndex,
        sel.pointIndex,
        Number(this._dotWidth.value)
      );
      this._dotWidthValue.textContent = `${Math.round(Number(this._dotWidth.value))}u`;
      this.editorController.canvasController?.requestUpdate?.();
    });
    settings.append(
      div({ className: "pp-row" }, [
        label({ className: "pp-label" }, ["Selected dot width"]),
        this._dotWidth,
        this._dotWidthValue,
      ])
    );
    root.append(settings);

    // Actions
    const actions = div({ className: "pp-section" });
    actions.append(el("div", { className: "pp-section-title" }, ["Strokes"]));
    const buttonsRow = div({ className: "pp-buttons" });
    const mkButton = (text, onClick) => {
      const b = button({ className: "pp-button" }, [text]);
      b.addEventListener("click", onClick);
      return b;
    };
    buttonsRow.append(
      mkButton("New stroke", () => {
        this.plugin.newStroke(this._glyphName());
        this.refreshStatus();
      }),
      mkButton("Undo dot", () => {
        const name = this._glyphName();
        if (name) removeLastDot(state.projectId, name);
        this.editorController.canvasController?.requestUpdate?.();
        this.refreshStatus();
      }),
      mkButton("Clear glyph", () => {
        const name = this._glyphName();
        if (name) clearGlyph(state.projectId, name);
        this.editorController.canvasController?.requestUpdate?.();
        this.refreshStatus();
      })
    );
    actions.append(buttonsRow);

    this._bakeButton = button({ className: "pp-button pp-primary" }, ["Bake into glyph"]);
    this._bakeButton.addEventListener("click", async () => {
      const name = this._glyphName();
      if (!name) {
        this._setStatus("Open a glyph first, place its spine dots, then bake.", true);
        return;
      }
      const strokes = strokesFor(state.projectId, name);
      const result = await bakeStrokes(this.editorController, name, strokes);
      this._setStatus(result.message, !result.ok);
      this.editorController.canvasController?.requestUpdate?.();
    });
    actions.append(this._bakeButton);
    root.append(actions);

    const statusSection = div({ className: "pp-section" });
    this._status = div({ className: "pp-status" }, [""]);
    statusSection.append(this._status);
    root.append(statusSection);

    return root;
  }

  _setStatus(text, isError = false) {
    if (!this._status) return;
    this._status.textContent = text;
    this._status.className = isError ? "pp-status pp-error" : "pp-status";
  }

  refreshStatus() {
    if (this._modeButton) {
      this._modeButton.textContent = state.mode
        ? "Stop puppet mode (P)"
        : "Start puppet mode (P)";
    }
    const name = this._glyphName();
    const sel = selectedStrokeDot();
    if (this._dotWidth) {
      this._dotWidth.disabled = !sel;
      if (sel) {
        this._dotWidth.value = String(Math.round(sel.dot.w));
        this._dotWidthValue.textContent = `${Math.round(sel.dot.w)}u`;
      } else {
        this._dotWidthValue.textContent = "—";
      }
    }
    const persistError = getPersistError();
    if (persistError) {
      this._setStatus(persistError, true);
      return;
    }
    if (!name) {
      this._setStatus("No glyph selected.");
      return;
    }
    const strokes = strokesFor(state.projectId, name);
    const dotCount = strokes.reduce((sum, s) => sum + s.points.length, 0);
    const selText = sel
      ? `Selected dot #${sel.pointIndex + 1} of stroke ${sel.strokeIndex + 1} — width ${Math.round(sel.dot.w)}u at (${sel.dot.x}, ${sel.dot.y}).`
      : "No dot selected.";
    this._setStatus(
      `${name}: ${strokes.length} stroke${strokes.length === 1 ? "" : "s"}, ${dotCount} dots.\n${selText}`
    );
  }
}

// A registered custom-element subclass is the only kind browsers let you
// `new` directly (all localplugins use this pattern). Guarded so the
// module still imports in plain Node tests without a customElements stub.
if (typeof customElements !== "undefined" && !customElements.get("panel-puppet-stroke-plugin")) {
  customElements.define("panel-puppet-stroke-plugin", PuppetStrokePanel);
}
