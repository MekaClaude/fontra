// The Shape Coach panel: snapping settings, what is good and what can be
// better in the current glyph, and a short tutorial for each finding.

import { applicationSettingsController } from "@fontra/core/application-settings.js";
import * as html from "@fontra/core/html-utils.js";
import { parseSelection, throttleCalls } from "@fontra/core/utils.ts";
import Panel from "./panel.js";
import { canFix, describeShort, fixFinding } from "./shape-coach.js";
import { SHAPE_COACH_LAYER, getFindings } from "./shape-coach-layer.js";
import { TUTORIALS } from "./shape-coach-tutorials.js";
import { getSnapping } from "./snapping.js";
import { translateDocument, translateText } from "@fontra/core/translate-text.js";

const SCHOOL_PANEL_ID = "type-design-course";

export default class ShapeCoachPanel extends Panel {
  identifier = "shape-coach";
  iconPath = "/images/panel-shape-coach.svg";

  static styles = `
    .coach { display: grid; gap: 1em; line-height: 1.45; }
    .coach h2, .coach h3, .coach p, .coach ol { margin: 0; }
    .coach h2 { font-size: 1.1em; }
    .coach h3 { font-size: 1em; }
    .coach label { display: flex; gap: 0.5em; align-items: center; cursor: pointer; }
    .coach summary { cursor: pointer; padding: 0.2em 0; }
    .options { display: grid; gap: 0.4em; padding: 0.4em 0 0 1.6em; }
    .switches { display: grid; gap: 0.4em; }
    .quiet { opacity: 0.75; font-size: 0.92em; }
    .findings { display: grid; gap: 2px; list-style: none; margin: 0; padding: 0; }
    .finding {
      display: flex; gap: 0.6em; align-items: baseline; width: 100%;
      padding: 0.4em 0.5em; border: none; border-radius: 6px; background: none;
      color: inherit; font: inherit; text-align: left; cursor: pointer;
    }
    .finding:hover, .finding[aria-pressed="true"] {
      background: var(--ui-element-background-color, #8883);
    }
    .dot { flex: none; width: 0.6em; height: 0.6em; border-radius: 50%; }
    .dot.fix { background: #d9660f; }
    .dot.hint { background: #2f80de; }
    .dot.good { background: #17a06b; }
    .card {
      display: grid; gap: 0.7em; padding: 0.9em; border-radius: 8px;
      border: 1px solid var(--horizontal-rule-color, #8885);
    }
    .card ol { padding-left: 1.3em; display: grid; gap: 0.3em; }
    .drawings { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5em; }
    .drawings figure { margin: 0; }
    .drawings figcaption { font-size: 0.85em; opacity: 0.75; text-align: center; }
    .drawings svg {
      width: 100%; height: auto; border-radius: 6px;
      background: var(--ui-element-background-color, #8882);
    }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5em; }
    .actions button {
      padding: 0.4em 0.8em; border-radius: 6px; font: inherit; cursor: pointer;
      color: inherit; border: 1px solid var(--horizontal-rule-color, #8888);
      background: var(--ui-element-background-color, #8882);
    }
    .actions button.primary { background: #1668c7; border-color: #1668c7; color: #fff; }
    .coach button:focus-visible, .coach summary:focus-visible {
      outline: 2px solid #2f80de; outline-offset: 1px;
    }
  `;

  constructor(editorController) {
    super(editorController);
    this.sceneController = editorController.sceneController;
    this.sceneModel = this.sceneController.sceneModel;
    this.snapping = getSnapping(this.sceneController);
    this.activeKey = null;
    this.isOpen = false;
    this.notice = null;

    this._scheduleUpdate = throttleCalls(() => this.update(), 120);
    this.sceneController.addCurrentGlyphChangeListener(() => {
      // An undo or another edit makes the "Fixed" note untrue
      this.notice = null;
      this._scheduleUpdate();
    });
    this.sceneController.sceneSettingsController.addKeyListener(
      ["selectedGlyph", "positionedLines", "fontLocationSourceMapped"],
      () => this._scheduleUpdate()
    );
    this.sceneController.sceneSettingsController.addKeyListener("selection", () => {
      this._followSelection = true;
      this._scheduleUpdate();
    });
    applicationSettingsController.addKeyListener("shapeCoachHiddenKinds", () => {
      editorController.canvasController.requestUpdate();
      this._scheduleUpdate();
    });
    editorController.visualizationLayersSettings.addKeyListener(SHAPE_COACH_LAYER, () =>
      this._renderSwitches()
    );
    applicationSettingsController.addKeyListener(
      ["snapping", "snapToMetrics", "snapToPoints", "snapToGuides"],
      () => this._renderSwitches()
    );
    this._renderSwitches();
  }

  getContentElement() {
    this._switches = html.div({ class: "switches" });
    this._report = html.div({ class: "coach" });
    this._report.setAttribute("aria-live", "polite");
    return html.div({ class: "panel" }, [
      html.div(
        { class: "panel-section panel-section--flex panel-section--scrollable" },
        [html.div({ class: "coach" }, [this._switches, this._report])]
      ),
    ]);
  }

  async toggle(on, focus) {
    this.isOpen = on;
    if (on) {
      this._followSelection = true;
      this.update();
    } else {
      this._setActive(null);
    }
  }

  // The editor does not tell a panel that another tab took its place.
  get _isShown() {
    return this.isOpen && (this.parentElement?.classList.contains("selected") ?? true);
  }

  update() {
    if (!this._isShown) {
      this._setActive(null);
      return;
    }
    const glyph = this._editedGlyph;
    this.findings = glyph ? getFindings(this.sceneModel, glyph) : [];

    // Show the tip for the point the user just picked up
    if (this._followSelection) {
      this._followSelection = false;
      const selected = new Set(
        parseSelection(this.sceneController.selection || new Set()).point
      );
      const current = this.findings.find(({ key }) => key === this.activeKey);
      if (selected.size && !current?.points.some((index) => selected.has(index))) {
        const match = this.findings.find(({ points }) =>
          points.some((index) => selected.has(index))
        );
        this.activeKey = match?.key ?? null;
      }
      this.notice = null;
    }
    if (!this.findings.some(({ key }) => key === this.activeKey)) {
      this.activeKey = null;
    }
    this._setActive(this.activeKey);
    this._renderReport(glyph);
  }

  get _editedGlyph() {
    return this.sceneModel.selectedGlyph?.isEditing
      ? this.sceneModel.getSelectedPositionedGlyph()?.glyph
      : undefined;
  }

  _setActive(key) {
    if (this.sceneModel.shapeCoachActiveKey !== (key ?? undefined)) {
      this.sceneModel.shapeCoachActiveKey = key ?? undefined;
      this.editorController.canvasController.requestUpdate();
    }
  }

  // --- drawing ---------------------------------------------------------------

  _renderSwitches() {
    const settings = applicationSettingsController.model;
    const layers = this.editorController.visualizationLayersSettings.model;
    const option = (key, text) =>
      this._checkbox(text, settings[key], (checked) => (settings[key] = checked), {
        disabled: key !== "snapping" && !settings.snapping,
      });
    const wasOpen = this._switches.querySelector("details")?.open;
    const details = html.createDomElement("details", {}, [
      html.createDomElement("summary", { class: "quiet" }, [
        translateText("Snapping options"),
      ]),
      html.div({ class: "options" }, [
        option("snapToMetrics", translateText("Baseline, x-height and other lines")),
        option("snapToPoints", translateText("Other points")),
        option("snapToGuides", translateText("Guidelines")),
        html.div({ class: "quiet" }, [
          translateText("Hold Ctrl (Cmd on a Mac) while you drag to move freely."),
        ]),
      ]),
    ]);
    details.open = !!wasOpen;
    this._switches.replaceChildren(
      this._checkbox(
        translateText("Show marks on the letter"),
        layers[SHAPE_COACH_LAYER],
        (checked) => (layers[SHAPE_COACH_LAYER] = checked)
      ),
      option("snapping", translateText("Snap while drawing and dragging")),
      details
    );
  }

  _checkbox(text, checked, onChange, { disabled = false } = {}) {
    const box = html.input({ type: "checkbox" });
    box.checked = !!checked;
    box.disabled = disabled;
    box.addEventListener("change", () => onChange(box.checked));
    return html.label({}, [box, text]);
  }

  _renderReport(glyph) {
    const children = [];
    if (!glyph) {
      children.push(
        html.createDomElement("p", { class: "quiet" }, [
          translateText(
            "Double-click a letter to edit it. Tips about its lines and curves show up here."
          ),
        ])
      );
    } else {
      const toImprove = this.findings.filter(({ level }) => level !== "good");
      const good = this.findings.filter(({ level }) => level === "good");
      children.push(
        html.createDomElement("h2", {}, [getHeading(toImprove.length, glyph.path)])
      );
      if (this.notice) {
        children.push(html.createDomElement("p", { class: "quiet" }, [this.notice]));
      }
      const active = this.findings.find(({ key }) => key === this.activeKey);
      if (active) {
        children.push(this._renderCard(active, toImprove));
      }
      if (toImprove.length) {
        children.push(this._renderList(toImprove));
      }
      if (good.length) {
        const details = html.createDomElement("details", {}, [
          html.createDomElement("summary", {}, [translateText("%0 good", good.length)]),
          this._renderList(good),
        ]);
        details.open = this._goodIsOpen || active?.level === "good";
        details.addEventListener("toggle", () => (this._goodIsOpen = details.open));
        children.push(details);
      }
    }
    const hidden = applicationSettingsController.model.shapeCoachHiddenKinds;
    if (hidden?.length) {
      children.push(
        html.div({ class: "actions" }, [
          this._button(
            hidden.length > 1
              ? translateText("Show %0 hidden tips", hidden.length)
              : translateText("Show 1 hidden tip"),
            () => {
              applicationSettingsController.model.shapeCoachHiddenKinds = [];
            }
          ),
        ])
      );
    }
    this._report.replaceChildren(...children);
  }

  _renderList(findings) {
    return html.createDomElement(
      "ul",
      { class: "findings" },
      findings.map((finding) => {
        const isActive = finding.key === this.activeKey;
        const button = html.createDomElement("button", { class: "finding" }, [
          html.span({ class: `dot ${finding.level}` }),
          html.span({}, [capitalize(describeShort(finding))]),
        ]);
        button.type = "button";
        button.setAttribute("aria-pressed", String(isActive));
        button.addEventListener("click", () => this._pick(finding));
        return html.createDomElement("li", {}, [button]);
      })
    );
  }

  _renderCard(finding, toImprove) {
    const tutorial = translateDocument(TUTORIALS[finding.kind]);
    const actions = [];
    if (canFix(finding) && this._editedGlyph?.canEdit) {
      const fix = this._button(translateText("Fix it for me"), () =>
        this._fix(finding)
      );
      fix.classList.add("primary");
      actions.push(fix);
    }
    const others = toImprove.filter(({ key }) => key !== finding.key);
    if (others.length) {
      const next =
        toImprove[(toImprove.indexOf(finding) + 1) % toImprove.length] ?? others[0];
      actions.push(this._button(translateText("Next"), () => this._pick(next)));
    }
    if (tutorial.lesson && this._schoolPanel) {
      actions.push(
        this._button(translateText("Open the lesson"), () =>
          this._openLesson(tutorial.lesson)
        )
      );
    }
    if (finding.level !== "good") {
      actions.push(
        this._button(translateText("Hide this tip"), () => {
          const settings = applicationSettingsController.model;
          settings.shapeCoachHiddenKinds = [
            ...(settings.shapeCoachHiddenKinds || []),
            finding.kind,
          ];
        })
      );
    }
    return html.createDomElement("section", { class: "card" }, [
      html.createDomElement("h3", {}, [tutorial.title]),
      html.div({ class: "drawings" }, [
        ...(tutorial.before
          ? [drawing(tutorial.before, translateText("Now"), "fix")]
          : []),
        drawing(
          tutorial.after,
          tutorial.before ? translateText("Better") : translateText("Good"),
          "good"
        ),
      ]),
      html.createDomElement("p", {}, [tutorial.why]),
      html.createDomElement(
        "ol",
        {},
        tutorial.steps.map((step) => html.createDomElement("li", {}, [step]))
      ),
      html.div({ class: "actions" }, actions),
    ]);
  }

  _button(text, onClick) {
    const button = html.createDomElement("button", {}, [text]);
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
  }

  // --- actions ---------------------------------------------------------------

  _pick(finding) {
    this.activeKey = finding.key;
    this.sceneController.selection = new Set(
      finding.points.map((index) => `point/${index}`)
    );
    this.update();
  }

  async _fix(finding) {
    const numPoints = this._editedGlyph?.path.numPoints;
    let isFixed = false;
    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      for (const { path } of Object.values(layerGlyphs)) {
        // Another source may be drawn differently: leave that one alone
        if (path.numPoints === numPoints) {
          isFixed = fixFinding(path, finding) || isFixed;
        }
      }
      return translateText("Shape Coach fix");
    });
    this.activeKey = null;
    this._followSelection = false;
    if (finding.kind === "extreme-missing") {
      // The point numbers changed
      this.sceneController.selection = new Set();
    }
    this.notice = isFixed
      ? translateText("Fixed. Undo brings the old shape back.")
      : null;
    this.update();
  }

  get _schoolPanel() {
    return document.querySelector("type-design-course-panel");
  }

  _openLesson(lessonId) {
    // A lesson id starts with the id of its phase
    const [phaseId] = lessonId.split(".");
    this._schoolPanel?._setView?.({ kind: "lesson", phaseId, lessonId });
    const tab = document.querySelector(
      `.sidebar-tab[data-sidebar-name="${SCHOOL_PANEL_ID}"]`
    );
    if (tab && !tab.classList.contains("selected")) {
      this.editorController.toggleSidebar(SCHOOL_PANEL_ID, true);
    }
  }
}

function getHeading(count, path) {
  if (!path.numPoints) {
    return translateText("Nothing drawn yet");
  }
  if (!count) {
    return translateText("Looking good");
  }
  return count === 1
    ? translateText("1 thing to look at")
    : translateText("%0 things to look at", count);
}

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);

function drawing({ guide, shape, handles = [], mark }, caption, level) {
  const color = level === "good" ? "#17a06b" : "#d9660f";
  const parts = [];
  if (guide !== undefined) {
    parts.push(
      `<path d="M4 ${guide}H116" stroke="#2f80de" stroke-width="1" stroke-dasharray="3 3"/>`
    );
  }
  parts.push(
    `<path d="${shape}" fill="none" stroke="currentColor" stroke-width="2.5"/>`
  );
  for (const [x1, y1, x2, y2] of handles) {
    parts.push(
      `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${color}" stroke-width="1.2"/>`,
      `<circle cx="${x2}" cy="${y2}" r="2.6" fill="${color}"/>`,
      `<rect x="${x1 - 2.6}" y="${y1 - 2.6}" width="5.2" height="5.2" fill="currentColor"/>`
    );
  }
  if (mark) {
    parts.push(
      `<circle cx="${mark[0]}" cy="${mark[1]}" r="8" fill="none" stroke="${color}" stroke-width="1.5"/>`
    );
  }
  const figure = html.createDomElement("figure", {});
  figure.innerHTML = `<svg viewBox="0 0 120 80" aria-hidden="true">${parts.join("")}</svg>`;
  figure.append(html.createDomElement("figcaption", {}, [caption]));
  return figure;
}

customElements.define("panel-shape-coach", ShapeCoachPanel);
