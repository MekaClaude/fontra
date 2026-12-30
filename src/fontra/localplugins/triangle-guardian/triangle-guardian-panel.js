import { controlStyles } from "../_shared/controls.js";
import { el } from "../_shared/dom.js";
import { isPanelShown, Panel } from "../_shared/panel.js";
import { openGlyph, visitGlyphs } from "../_shared/scene.js";
import { findIssues, fixPath } from "./triangle-guardian-geometry.js";
import { state } from "./triangle-guardian-state.js";
import { translate } from "./texts.js";

const div = (attrs, ...children) => el("div", attrs, children);
const span = (attrs, ...children) => el("span", attrs, children);
const label = (attrs, ...children) => el("label", attrs, children);
const input = (attrs) => el("input", attrs);
const button = (attrs, ...children) => el("button", attrs, children);

class ObservableController {
  constructor(model) {
    this.model = model;
    this._listeners = { all: [], byKey: new Map() };
  }

  addListener(listener) {
    this._listeners.all.push(listener);
  }

  addKeyListener(keyOrKeys, listener) {
    const keys = Array.isArray(keyOrKeys) ? keyOrKeys : [keyOrKeys];
    for (const key of keys) {
      if (!this._listeners.byKey.has(key)) {
        this._listeners.byKey.set(key, []);
      }
      this._listeners.byKey.get(key).push(listener);
    }
  }

  removeKeyListener(keyOrKeys, listener) {
    const keys = Array.isArray(keyOrKeys) ? keyOrKeys : [keyOrKeys];
    for (const key of keys) {
      const listeners = this._listeners.byKey.get(key);
      if (!listeners) {
        continue;
      }
      const index = listeners.indexOf(listener);
      if (index >= 0) {
        listeners.splice(index, 1);
      }
    }
  }

  setItem(key, value) {
    const oldValue = this.model[key];
    if (oldValue === value) {
      return;
    }
    this.model[key] = value;
    const event = {
      key,
      oldValue,
      newValue: value,
      senderInfo: { senderID: this },
    };
    for (const listener of this._listeners.byKey.get(key) || []) {
      listener(event);
    }
    for (const listener of this._listeners.all) {
      listener(event);
    }
  }
}

export default class TriangleGuardianPanel extends Panel {
  identifier = "triangle-guardian-panel-plugin";
  iconPath = "/images/tool-triangle-guardian.svg";

  static styles = `
    ${controlStyles}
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
    .tg-violation-list { min-height: 1.5em; max-height: 320px; overflow: auto; }
    .tg-item {
      display: flex; gap: 8px; width: 100%; text-align: left; height: auto; padding: 3px 4px;
      background: none; border: none; border-radius: var(--ui-radius-s); cursor: pointer;
      font: inherit; font-size: 12px; color: var(--ui-element-foreground-color);
    }
    .tg-item:hover, .tg-item:focus-visible { background: var(--ui-hover-color); }
    .tg-item > :last-child { margin-left: auto; }
    .tg-issue { color: var(--ui-error-color); }
    .tg-info { opacity: .7; }
    .tg-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .tg-hint { font-size: 11px; opacity: .6; line-height: 1.4; }
    .tg-empty { font-size: 11px; opacity: .5; padding: 2px 0; }
  `;

  getContentElement() {
    this._controller = new ObservableController({
      enabled: state.enabled,
      educationalMode: state.educationalMode,
      showAllSegments: state.showAllSegments,
      highlightViolations: state.highlightViolations,
      showSCurveLabels: state.showSCurveLabels,
      triangleOpacity: Math.round(state.triangleOpacity * 100),
    });

    // Sync controller → shared state → canvas update
    const keys = Object.keys(state);
    keys.forEach((key) => {
      this._controller.addKeyListener(key, () => {
        const val = this._controller.model[key];
        if (key === "triangleOpacity") {
          state[key] = val / 100;
        } else {
          state[key] = val;
        }
        this.editorController.canvasController.requestUpdate();
        if (key !== "triangleOpacity") this._scheduleViolationScan();
      });
    });

    // Listen to glyph changes
    this.editorController.sceneController.addCurrentGlyphChangeListener(() =>
      this._scheduleViolationScan()
    );

    this.editorController.sceneController.sceneSettingsController.addKeyListener(
      "selectedGlyphName",
      () => this._scheduleViolationScan()
    );

    this._violationList = document.createElement("div");
    this._violationList.className = "tg-violation-list";

    // The editor calls toggle() when the panel is shown.
    this._scanNeeded = true;

    return div({ id: "tg-panel" }, [
      this._buildViolationsSection(),
      this._buildFontSection(),
      this._buildModeSection(),
      this._buildAppearanceSection(),
    ]);
  }

  async toggle(on, focus) {
    if (on && this._scanNeeded) {
      this._scheduleViolationScan();
    }
  }

  _buildModeSection() {
    const title = div({ class: "tg-section-title" }, translate("Mode"));
    const rows = [];

    const toggles = [
      { key: "showAllSegments", label: translate("Show all segments") },
      { key: "educationalMode", label: translate("Educational mode") },
      { key: "highlightViolations", label: translate("Highlight violations") },
      { key: "showSCurveLabels", label: translate("S-curve labels") },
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
    const title = div({ class: "tg-section-title" }, translate("Appearance"));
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
        label({ class: "tg-label" }, translate("Triangle opacity")),
        slider,
        valLabel,
      ]),
    ]);
  }

  _buildViolationsSection() {
    this._fixButton = button({ type: "button" }, translate("Fix all handles"));
    this._fixButton.disabled = true;
    this._fixButton.title = translate(
      "Shorten every handle that reaches past its triangle. One undo step."
    );
    this._fixButton.addEventListener("click", () => this._fix());
    return div({ class: "tg-section" }, [
      div({ class: "tg-section-title" }, translate("This glyph")),
      this._violationList,
      div({ class: "tg-actions" }, [this._fixButton]),
      div(
        { class: "tg-hint" },
        translate(
          "Click a row to select the curve. S-curves are for your information: they need an extra point, not a shorter handle."
        )
      ),
    ]);
  }

  async _scheduleViolationScan() {
    if (!isPanelShown(this)) {
      // Nobody is looking: scan when the panel opens.
      this._scanNeeded = true;
      return;
    }
    if (this._pending) {
      // Don't drop the trigger: remember that a re-scan is owed once the
      // in-flight scan finishes, so edits made mid-scan aren't lost.
      this._rescanPending = true;
      return;
    }
    this._scanNeeded = false;
    this._pending = this._runViolationScan();
    try {
      await this._pending;
    } catch (e) {
      console.error("[Triangle Guardian] could not check the glyph", e);
    } finally {
      delete this._pending;
    }
    if (this._rescanPending) {
      this._rescanPending = false;
      this._scheduleViolationScan();
    }
  }

  async _runViolationScan() {
    const { sceneModel, sceneSettings } = this.editorController.sceneController;
    const glyphName = sceneSettings.selectedGlyphName;
    // getGlyphInstance applies the current source location.
    const instance = glyphName && (await sceneModel.getGlyphInstance(glyphName));
    const issues = instance?.path ? findIssues(instance.path) : [];
    this._fixButton.disabled = !issues.some((issue) => !issue.isSCurve);
    if (!issues.length) {
      this._violationList.replaceChildren(
        div(
          { class: "tg-empty" },
          !glyphName
            ? translate("No glyph selected")
            : instance?.path
              ? translate("No violations")
              : translate("No path data")
        )
      );
      return;
    }
    this._violationList.replaceChildren(
      ...issues.map((issue) => {
        const row = button({ class: "tg-item", type: "button" }, [
          span(
            {},
            translate("Contour %0, curve %1", issue.contour + 1, issue.segment + 1)
          ),
          span({ class: issue.isSCurve ? "tg-info" : "tg-issue" }, describe(issue)),
        ]);
        row.addEventListener("click", () => this._select(issue));
        return row;
      })
    );
  }

  _select(issue) {
    const { sceneController } = this.editorController;
    const { selectedGlyph } = sceneController.sceneSettings;
    if (selectedGlyph && !selectedGlyph.isEditing) {
      sceneController.sceneSettings.selectedGlyph = {
        ...selectedGlyph,
        isEditing: true,
      };
    }
    sceneController.selection = new Set(
      issue.pointIndices.map((index) => `point/${index}`)
    );
  }

  // Goes through the editor's own edit call: it respects locks and read-only
  // fonts, edits every layer being edited, and makes one undo step.
  async _fix() {
    this._fixButton.disabled = true;
    try {
      await this.editorController.sceneController.editLayersAndRecordChanges(
        (layerGlyphs) => {
          for (const layerGlyph of Object.values(layerGlyphs)) {
            fixPath(layerGlyph.path);
          }
          return translate("Fix handles (Triangle Guardian)");
        },
        this
      );
    } catch (e) {
      console.error("[Triangle Guardian] could not fix the handles", e);
    }
    this._scheduleViolationScan();
  }

  _buildFontSection() {
    this._fontButton = button({ type: "button" }, translate("Check all glyphs"));
    this._fontButton.addEventListener("click", () => this._checkFont());
    this._fontStatus = div({ class: "tg-hint" });
    this._fontList = div({ class: "tg-violation-list", style: "min-height: 0;" });
    return div({ class: "tg-section" }, [
      div({ class: "tg-section-title" }, translate("Whole font")),
      div({ class: "tg-actions" }, [this._fontButton]),
      this._fontStatus,
      this._fontList,
    ]);
  }

  async _checkFont() {
    if (this._checking) {
      this._checking.cancelled = true;
      return;
    }
    const run = (this._checking = { cancelled: false });
    this._fontButton.textContent = translate("Cancel");
    const found = [];
    try {
      const glyphNames = Object.keys(this.fontController.glyphMap || {});
      const finished = await visitGlyphs(
        this.editorController,
        glyphNames,
        (glyphName, instance) => {
          const count = instance?.path
            ? findIssues(instance.path).filter((issue) => !issue.isSCurve).length
            : 0;
          if (count) {
            found.push({ glyphName, count });
          }
        },
        {
          isCancelled: () => run.cancelled,
          onProgress: (done, total) => {
            if (done % 20 === 0) {
              this._fontStatus.textContent = translate(
                "Checked %0 of %1 glyphs…",
                done,
                total
              );
            }
          },
        }
      );
      found.sort((a, b) => b.count - a.count);
      this._fontStatus.textContent = translate(
        "%0%1 of %2 glyphs have handles past the triangle.",
        finished ? "" : translate("Cancelled. "),
        found.length,
        glyphNames.length
      );
      this._fontList.replaceChildren(
        ...found.map(({ glyphName, count }) => {
          const row = button({ class: "tg-item", type: "button" }, [
            span({}, glyphName),
            span({ class: "tg-issue" }, String(count)),
          ]);
          row.addEventListener("click", () =>
            openGlyph(this.editorController, glyphName)
          );
          return row;
        })
      );
    } catch (e) {
      this._fontStatus.textContent = translate(
        "Could not check the font: %0",
        e.message
      );
    } finally {
      this._checking = null;
      this._fontButton.textContent = translate("Check all glyphs");
    }
  }
}

function describe({ isSCurve, p1Outside, p2Outside }) {
  if (isSCurve) {
    return "S-curve";
  }
  return p1Outside && p2Outside
    ? translate("both handles")
    : p1Outside
      ? translate("first handle")
      : translate("second handle");
}

if (!customElements.get("panel-triangle-guardian-plugin")) {
  customElements.define("panel-triangle-guardian-plugin", TriangleGuardianPanel);
}
