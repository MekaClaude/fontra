// panel.js — the Sketch to Release panel. It draws what path.js and
// checks.js decide, and it never changes the font.

import { el as domEl } from "../_shared/dom.js";
import { FontItem } from "../_shared/font-item.js";
import { showText } from "../_shared/panel.js";
import { charsForStage, runChecks } from "./checks.js";
import { renderParts } from "./parts-view.js";
import { PART_CHARS, analyseParts } from "./parts.js";
import {
  BRIEF_FIELDS,
  filterResources,
  cleanRecord,
  isEmptyRecord,
  loadRecord,
  saveRecord,
  selfCheckId,
  stageStatus,
  validatePath,
} from "./path.js";
import { sketchSheetSVG } from "./sheet.js";
import { readOutlines, takeSnapshot } from "./snapshot.js";
import { translate, translateDocument } from "./texts.js";

export const PANEL_ID = "sketch-to-release";
const SCHOOL_PANEL_ID = "type-design-course";

// The other courses this one links to. Each is a plug-in that may be off. Its
// panel element is named after its id, and has an openLesson(lessonId) method.
const COURSES = {
  opentype: { id: "opentype-course", title: translate("OpenType Features") },
  components: { id: "variable-components", title: translate("Variable Components") },
};
const REFRESH_DELAY = 600;

const el = (tag, attributes, ...children) => domEl(tag, attributes, children);
const btn = (label, onclick, attributes = {}) =>
  el("button", { type: "button", onclick, ...attributes }, label);

const STYLE = `
:host { display: block; height: 100%; overflow: auto; box-sizing: border-box;
  font-family: fontra-ui-regular, -apple-system, sans-serif; line-height: 1.4;
  color: var(--ui-element-foreground-color, inherit); }
.wrap { padding: 1em; }
h2 { font-size: 1.1em; margin: 0 0 .3em; }
h3 { font-size: .95em; margin: 1.3em 0 .4em; }
p { margin: 0 0 .6em; }
.soft { opacity: .72; font-size: .9em; }
.tabs, .row { display: flex; flex-wrap: wrap; gap: .4em; }
.tabs { margin-bottom: 1em; }
.row { margin: .5em 0; }
button, select, input[type="search"], textarea { font: inherit; font-size: .88em;
  color: inherit; border-radius: var(--ui-radius-m); border: 1px solid var(--ui-border-color);
  background: var(--ui-element-background-color, transparent); padding: .3em .6em; }
button { cursor: pointer; }
button:hover { border-color: currentColor; }
button:focus-visible, a:focus-visible, input:focus-visible, textarea:focus-visible,
select:focus-visible { outline: 2px solid var(--accent-color); outline-offset: 1px; }
button[aria-pressed="true"], button.primary { background: var(--accent-color); border-color: transparent;
  color: var(--accent-foreground-color); font-weight: 600; }
.stage { display: flex; gap: .7em; width: 100%; text-align: left; padding: .55em .4em;
  border: 0; border-radius: var(--ui-radius-m); background: none; font-size: 1em; }
.stage:hover { background: var(--ui-hover-color); }
.stage .n { flex: 0 0 1.6em; text-align: center; opacity: .7; }
.stage .t { flex: 1; }
.stage small { display: block; opacity: .72; }
.bar { height: 5px; border-radius: 3px; background: var(--ui-field-color); overflow: hidden; margin: .4em 0; }
.bar i { display: block; height: 100%; background: var(--accent-color); }
ol { margin: 0; padding-left: 1.3em; }
li { margin-bottom: .6em; }
li .row { margin: .3em 0 0; }
.check { display: flex; gap: .5em; margin: 0 0 .5em; font-size: .92em; }
.check .m { flex: 0 0 4.2em; font-weight: 600; }
.check .m::before { content: ""; display: inline-block; width: .6em; height: .6em;
  margin-right: .4em; border-radius: 50%; border: 1.5px solid var(--accent-color); box-sizing: border-box; }
.check.alone .m::before { border-color: currentColor; }
.check.pass .m::before { background: var(--ui-ok-color); border-color: var(--ui-ok-color); }
.check.look .m::before { background: var(--ui-warning-color); border-color: var(--ui-warning-color); }
.check small, .field span { display: block; opacity: .75; }
label.check { cursor: pointer; }
.drill { border-left: 3px solid var(--accent-color); padding: .1em 0 .1em .8em; margin: 1.2em 0; }
.drill p { margin: 0; }
.field { display: block; margin-bottom: .6em; font-size: .92em; }
textarea { width: 100%; box-sizing: border-box; resize: vertical; }
.item { margin-bottom: .9em; font-size: .92em; }
.item a { color: inherit; font-weight: 600; }
.item small { opacity: .75; }
.part { display: flex; gap: .8em; margin-bottom: 1.2em; font-size: .92em; }
.part .t { flex: 1; min-width: 0; }
.part p { margin: 0 0 .4em; }
.picture { flex: 0 0 4.5em; }
.picture svg { width: 100%; max-height: 6em; }
.scroll { overflow-x: auto; }
table { border-collapse: collapse; font-size: .85em; }
th, td { text-align: right; padding: .25em .5em; font-variant-numeric: tabular-nums;
  border-bottom: 1px solid var(--ui-border-color); }
th { font-weight: 600; }
tr > :first-child { text-align: left; }
.notice { position: sticky; top: .5em; background: var(--ui-element-background-color, #fff);
  border: 1px solid var(--accent-color); border-radius: var(--ui-radius-m); padding: .5em .7em; font-size: .9em; }
`;

const STATUS_WORDS = {
  pass: translate("Done"),
  todo: translate("To do"),
  look: translate("Look"),
};
const KINDS = [
  "course",
  "book",
  "tutorial",
  "practice",
  "tool",
  "reference",
  "community",
];

async function fetchDocument(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(translate("%0: HTTP %1", url, response.status));
  return response.json();
}

export class SketchToReleasePanel extends HTMLElement {
  constructor(editorController, pluginPath) {
    super();
    this.identifier = PANEL_ID;
    this.iconPath = `${pluginPath}/icon.svg`;
    this.editorController = editorController;
    this.pluginPath = pluginPath;
    this.projectId = editorController.projectIdentifier || "font";
    try {
      this.storage = globalThis.localStorage || null;
    } catch {
      this.storage = null;
    }
    // The progress is in the font. If the font can't hold it, it is on this computer.
    this.fontItem = new FontItem(
      editorController.fontController,
      "fontra.sketchToRelease",
      (stored) => {
        this.record = cleanRecord(stored);
        this.render();
      }
    );
    const inFont = this.fontItem.get();
    this.record = inFont
      ? cleanRecord(structuredClone(inFont))
      : loadRecord(this.storage, this.projectId);
    if (!inFont && this.fontItem.canSave && !isEmptyRecord(this.record)) {
      this._save();
    }
    this.view = this.record.stageId ? "stage" : "path";
    this.stageId = this.record.stageId;
    this.filter = { kind: "", cost: "", query: "" };
    this.results = {};
    this.snapshot = null;
    this.notice = null;
    this.visible = false;

    this.attachShadow({ mode: "open" });
    this.shadowRoot.append(
      el("style", {}, STYLE),
      (this.wrap = el("div", { class: "wrap" }))
    );
    this.render();
    this.ready = this._load();

    // Look again a moment after an edit, and only while somebody can see it.
    editorController.fontController?.addEditListener?.((method) => {
      if (this.visible && method === "editFinal") {
        clearTimeout(this._timer);
        this._timer = setTimeout(() => {
          // Fontra does not say so when another panel takes this one's place.
          this.visible = this.checkVisibility?.() ?? true;
          if (this.visible) this.refresh();
        }, REFRESH_DELAY);
      }
    });
  }

  async _load() {
    try {
      const [path, library] = await Promise.all([
        fetchDocument(`${this.pluginPath}/data/path.json`),
        fetchDocument(`${this.pluginPath}/data/library.json`),
      ]);
      const errors = validatePath(path, library);
      if (errors.length) throw new Error(errors.join(" "));
      this.path = translateDocument(path);
      // The titles stay as they are, and the filters use the ids
      this.library = library.resources.map((resource) => ({
        ...resource,
        why: translate(resource.why),
      }));
      this.libraryNote = translate(library.note);
      if (!this.stage) this.view = "path";
    } catch (error) {
      console.error("Sketch to Release: could not load the path.", error);
      this.error = error.message || String(error);
    }
    this.render();
    if (this.visible) await this.refresh();
  }

  // Called by Fontra when the panel is shown or hidden.
  toggle(on) {
    this.visible = !!on;
    if (on) return this.refresh();
  }

  get stage() {
    return this.path?.stages.find((stage) => stage.id === this.stageId);
  }

  get requiredStages() {
    return this.path.stages.filter((stage) => !stage.optional);
  }

  /** Run the live checks of the stages on screen. */
  async refresh() {
    if (!this.path) return;
    const run = (this._run = (this._run || 0) + 1);
    if (this.view === "parts") return this._refreshParts(run);
    const stages = this.view === "stage" ? [this.stage] : this.path.stages;
    const characters = [...new Set(stages.flatMap(charsForStage))];
    try {
      const snapshot = await takeSnapshot(
        this.editorController.fontController,
        characters
      );
      if (run !== this._run) return; // a newer look is on its way
      this.snapshot = snapshot;
      for (const stage of stages) {
        this.results[stage.id] = runChecks(stage, snapshot);
      }
      this.checkError = null;
    } catch (error) {
      if (run !== this._run) return;
      console.error("Sketch to Release: could not read the font.", error);
      this.checkError = error.message || String(error);
    }
    // Do not redraw under someone who is typing in the brief or the search.
    if (
      !["TEXTAREA", "INPUT", "SELECT"].includes(this.shadowRoot.activeElement?.tagName)
    ) {
      this.render();
    } else {
      this._drawChecks();
    }
  }

  async _refreshParts(run) {
    try {
      const sources = await readOutlines(
        this.editorController.fontController,
        PART_CHARS
      );
      if (run !== this._run) return;
      this.analyses = sources.map((source) => ({
        source,
        parts: analyseParts(source),
      }));
      this.checkError = null;
    } catch (error) {
      if (run !== this._run) return;
      console.error("Sketch to Release: could not measure the font.", error);
      this.checkError = error.message || String(error);
    }
    this.render();
  }

  _save() {
    if (this.fontItem.canSave) {
      const { stageId, self, brief } = this.record;
      // Never null in the font: not all formats can hold that
      this.fontItem.set({ version: 1, ...(stageId ? { stageId } : {}), self, brief });
      return;
    }
    if (!saveRecord(this.storage, this.projectId, this.record)) {
      this.notice = translate("Your ticks could not be saved in this browser.");
    }
  }

  open(view, stageId = this.stageId) {
    this.view = view;
    this.stageId = stageId;
    this.notice = null;
    if (view === "stage") {
      this.record.stageId = stageId;
      this._save();
    }
    this.render();
    this.scrollTop = 0;
    return this.refresh();
  }

  // --- actions: "kind:argument", as written in path.json -------------------

  actionLabel(action) {
    const [kind] = action.split(":");
    return {
      text: translate("Show in the editor"),
      fontinfo: translate("Open font info"),
      export: translate("Export"),
      sheet: translate("Print a sketch sheet"),
      parts: translate("Find the key parts"),
      opentype: translate("Open the feature lesson"),
    }[kind];
  }

  perform(action) {
    const split = action.indexOf(":");
    const kind = split < 0 ? action : action.slice(0, split);
    const argument = split < 0 ? "" : action.slice(split + 1);
    this.notice = null;
    if (kind === "text") {
      showText(this.editorController, argument);
    } else if (kind === "fontinfo") {
      const url = new URL(globalThis.location);
      url.pathname = url.pathname.replace(/\/[^/]+\.html$/, "/fontinfo.html");
      url.hash = `#${argument}`;
      globalThis.open(url.toString(), `fontra.fontinfo.${this.projectId}`);
    } else if (kind === "export") {
      this._export();
    } else if (kind === "sheet") {
      this._openSheet();
    } else if (kind === "parts") {
      this.open("parts");
    } else if (COURSES[kind]) {
      this._openCourseLesson(COURSES[kind], argument);
    }
    if (this.notice) this.render();
  }

  _export() {
    const actions = this.editorController.actionExecutor;
    const available = ["ttf", "otf"]
      .map((format) => `action.export-as.${format}`)
      .find((name) => {
        try {
          return actions?.canPerformAction(name);
        } catch {
          return false;
        }
      });
    if (available) {
      actions.doPerformAction(available);
    } else {
      this.notice = translate(
        "Export is not available here. Open the font in the desktop app and use File, Export as. You can also use the Guided Studio in the Type Design School."
      );
    }
  }

  _openSheet() {
    const svg = sketchSheetSVG({
      metrics: this.snapshot?.metrics,
      title: this.record.brief.name || "",
    });
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    // Without a second window (a blocked pop-up, or the desktop app), the
    // sheet is saved as a file instead.
    if (!globalThis.open(url)) {
      el("a", { href: url, download: "sketch-sheet.svg" }).click();
      this.notice = translate(
        "The sheet was saved as sketch-sheet.svg. Print it at 100%."
      );
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  /** Open a lesson of the Type Design School, when that plug-in is on. */
  openLesson(lessonId) {
    const school = document.querySelector("type-design-course-panel");
    if (!school) {
      this.notice = translate(
        "Turn on the Type Design School plug-in to open this lesson."
      );
      this.render();
      return;
    }
    // The School may not have loaded its course yet: it keeps the view and
    // draws the lesson when it has. A lesson id starts with its phase id.
    const [phaseId] = lessonId.split(".");
    school._setView?.({ kind: "lesson", phaseId, lessonId });
    this._showPanel(SCHOOL_PANEL_ID);
  }

  /** Open a lesson of another course, if its plug-in is there. */
  _openCourseLesson({ id, title }, lessonId) {
    const course = document.querySelector(`${id}-panel`);
    if (!course) {
      this.notice = translate("Turn on the %0 plug-in to open this lesson.", title);
    } else if (!course.openLesson?.(lessonId)) {
      this.notice = translate("The %0 plug-in does not have this lesson.", title);
    } else {
      this._showPanel(id);
    }
  }

  _showPanel(id) {
    // toggleSidebar() closes a panel that is already open.
    const tab = document.querySelector(`.sidebar-tab[data-sidebar-name="${id}"]`);
    if (!tab?.classList.contains("selected")) {
      this.editorController.toggleSidebar(id, true);
    }
  }

  // --- drawing -------------------------------------------------------------

  render() {
    if (this.error || !this.path) {
      this.wrap.replaceChildren(
        el("h2", {}, translate("Sketch to Release")),
        el(
          "p",
          {},
          this.error
            ? translate("The path could not be loaded. %0", this.error)
            : translate("Loading…")
        )
      );
      return;
    }
    const tab = (view, label) =>
      btn(label, () => this.open(view), {
        ariaPressed: String(
          this.view === view || (view === "path" && this.view === "stage")
        ),
      });
    const body = {
      path: () => this._renderPath(),
      stage: () => this._renderStage(this.stage),
      library: () => this._renderLibrary(),
      parts: () => this._renderParts(),
    }[this.view]();
    this.wrap.replaceChildren(
      el(
        "div",
        { class: "tabs" },
        tab("path", translate("Path")),
        tab("parts", translate("Key parts")),
        tab("library", translate("Library"))
      ),
      ...(this.notice
        ? [el("p", { class: "notice", role: "status" }, this.notice)]
        : []),
      ...body.filter(Boolean)
    );
  }

  _renderPath() {
    const status = (stage) => stageStatus(stage, this.record, this.results[stage.id]);
    const finished = this.requiredStages.filter(
      (stage) => status(stage).complete
    ).length;
    const total = this.requiredStages.length;
    const next =
      this.stage && !status(this.stage).complete
        ? this.stage
        : this.requiredStages.find((stage) => !status(stage).complete);
    return [
      el("h2", {}, this.path.title),
      el("p", { class: "soft" }, this.path.intro),
      el(
        "div",
        { class: "bar" },
        el("i", { style: `width:${(finished / total) * 100}%` })
      ),
      el(
        "p",
        { class: "soft" },
        translate("%0 of %1 stages done for this font", finished, total)
      ),
      next
        ? btn(
            translate(
              "%0: %1",
              this.record.stageId ? translate("Continue") : translate("Start"),
              next.title
            ),
            () => this.open("stage", next.id),
            { class: "primary" }
          )
        : el(
            "p",
            {},
            translate("Every stage is done. Congratulations on your release!")
          ),
      el("h3", {}, translate("All stages")),
      ...this.path.stages.map((stage, index) => {
        const { done, total: parts, complete } = status(stage);
        return el(
          "button",
          {
            type: "button",
            class: "stage",
            onclick: () => this.open("stage", stage.id),
          },
          el("span", { class: "n" }, complete ? "✓" : String(index + 1)),
          el(
            "span",
            { class: "t" },
            stage.title + (stage.optional ? " (optional)" : ""),
            el("small", {}, `${translate("%0 of %1", done, parts)} · ${stage.goal}`)
          )
        );
      }),
    ];
  }

  _checkRows(stage) {
    if (this.checkError) {
      return [
        el(
          "p",
          { class: "notice" },
          translate("The font could not be read: %0", this.checkError)
        ),
      ];
    }
    const results = this.results[stage.id];
    if (!results) return [el("p", { class: "soft" }, translate("Reading the font…"))];
    return results.map((result) =>
      el(
        "div",
        { class: `check ${result.status}` },
        el("span", { class: "m" }, STATUS_WORDS[result.status]),
        el("span", {}, result.label, el("small", {}, result.message))
      )
    );
  }

  _drawChecks() {
    if (this.view === "stage" && this.checkBox) {
      this.checkBox.replaceChildren(...this._checkRows(this.stage));
    }
  }

  _renderStage(stage) {
    const index = this.path.stages.indexOf(stage);
    const previous = this.path.stages[index - 1];
    const next = this.path.stages[index + 1];
    this.checkBox = el("div", {}, ...this._checkRows(stage));

    const steps = stage.steps.map((step) =>
      el(
        "li",
        {},
        step.text,
        step.action
          ? el(
              "div",
              { class: "row" },
              btn(this.actionLabel(step.action), () => this.perform(step.action), {
                title: step.action.startsWith("text:") ? step.action.slice(5) : "",
              })
            )
          : null
      )
    );

    const selfChecks = stage.selfChecks.map((text, position) => {
      const id = selfCheckId(stage, position);
      const box = el("input", { type: "checkbox", checked: !!this.record.self[id] });
      box.addEventListener("change", () => {
        if (box.checked) this.record.self[id] = true;
        else delete this.record.self[id];
        this._save();
      });
      return el("label", { class: "check" }, box, el("span", {}, text));
    });

    const resources = stage.library.map((id) =>
      this.library.find((item) => item.id === id)
    );

    return [
      el(
        "p",
        { class: "soft" },
        translate(
          "Stage %0 of %1%2",
          index + 1,
          this.path.stages.length,
          stage.optional ? translate(", optional") : ""
        )
      ),
      el("h2", {}, stage.title),
      el("p", {}, stage.goal),
      el("p", { class: "soft" }, translate("You will have: %0", stage.result)),
      el("h3", {}, translate("What to know")),
      ...stage.ideas.map((text) => el("p", {}, text)),
      stage.id === "brief" ? this._renderBrief() : null,
      el("h3", {}, translate("Do this")),
      el("ol", {}, ...steps),
      el(
        "div",
        { class: "drill" },
        el("b", {}, translate("%0-minute drill", stage.drill.minutes)),
        el("p", {}, stage.drill.text)
      ),
      stage.checks.length ? el("h3", {}, translate("What your font shows")) : null,
      stage.checks.length ? this.checkBox : null,
      stage.checks.length ? btn(translate("Check again"), () => this.refresh()) : null,
      el("h3", {}, translate("Before you move on")),
      ...selfChecks,
      el("h3", {}, translate("Common mistakes")),
      el("ul", {}, ...stage.mistakes.map((text) => el("li", {}, text))),
      el("h3", {}, translate("Go deeper in the Type Design School")),
      el(
        "div",
        { class: "row" },
        ...stage.school.map((id) =>
          btn(this.path.schoolLessons[id], () => this.openLesson(id))
        )
      ),
      el("h3", {}, translate("Books, courses and tutorials")),
      ...resources.map((item) => this._renderResource(item)),
      el(
        "div",
        { class: "row" },
        previous ? btn("← Previous", () => this.open("stage", previous.id)) : null,
        btn(translate("All stages"), () => this.open("path")),
        next
          ? btn(translate("Next stage →"), () => this.open("stage", next.id), {
              class: "primary",
            })
          : null
      ),
    ];
  }

  _renderParts() {
    if (this.checkError) {
      return [
        el(
          "p",
          { class: "notice" },
          translate("The font could not be read: %0", this.checkError)
        ),
      ];
    }
    if (!this.analyses)
      return [el("p", { class: "soft" }, translate("Measuring the font…"))];
    const current =
      this.analyses.find(({ source }) => source.id === this.partsSourceId) ||
      this.analyses.find(({ source }) => source.isDefault) ||
      this.analyses[0];
    return renderParts(this.analyses, current, {
      el,
      btn,
      showText: (text) => this.perform(`text:${text}`),
      openLesson: () => this.perform("components:idea.stroke"),
      choose: (index) => {
        this.partsSourceId = this.analyses[index].source.id;
        this.render();
      },
    });
  }

  _renderBrief() {
    return el(
      "div",
      {},
      el("h3", {}, translate("Your brief")),
      ...BRIEF_FIELDS.map(([key, label]) => {
        const area = el("textarea", { rows: 2, value: this.record.brief[key] || "" });
        area.addEventListener("input", () => {
          this.record.brief[key] = area.value;
          this._save();
        });
        return el("label", { class: "field" }, el("span", {}, label), area);
      })
    );
  }

  _renderResource(item) {
    const cost = {
      free: translate("Free"),
      paid: translate("Paid"),
      mixed: translate("Some free"),
    }[item.cost];
    return el(
      "div",
      { class: "item" },
      el(
        "a",
        { href: item.url, target: "_blank", rel: "noopener noreferrer" },
        item.title
      ),
      el("br"),
      el("small", {}, `${item.by} · ${translate(item.kind)} · ${cost}`),
      el("div", {}, item.why)
    );
  }

  _renderLibrary() {
    const results = el("div", {});
    const draw = () => {
      const found = filterResources(this.library, this.filter);
      results.replaceChildren(
        el(
          "p",
          { class: "soft" },
          translate("%0 of %1", found.length, this.library.length)
        ),
        ...found.map((item) => this._renderResource(item))
      );
    };
    const search = el("input", {
      type: "search",
      placeholder: translate("Search"),
      ariaLabel: translate("Search the library"),
      value: this.filter.query,
    });
    search.addEventListener("input", () => {
      this.filter.query = search.value;
      draw();
    });
    const kinds = el(
      "select",
      { ariaLabel: translate("Kind") },
      el("option", { value: "" }, translate("Everything")),
      ...KINDS.map((kind) => el("option", { value: kind }, translate(kind)))
    );
    kinds.value = this.filter.kind;
    kinds.addEventListener("change", () => {
      this.filter.kind = kinds.value;
      draw();
    });
    const free = el("input", {
      type: "checkbox",
      checked: this.filter.cost === "free",
    });
    free.addEventListener("change", () => {
      this.filter.cost = free.checked ? "free" : "";
      draw();
    });
    draw();
    return [
      el("h2", {}, translate("Library")),
      el("p", { class: "soft" }, this.libraryNote),
      el(
        "div",
        { class: "row" },
        search,
        kinds,
        el("label", {}, free, translate(" Free only"))
      ),
      results,
    ];
  }
}

export function registerPanelClass() {
  if (!customElements.get("sketch-to-release-panel")) {
    customElements.define("sketch-to-release-panel", SketchToReleasePanel);
  }
}
