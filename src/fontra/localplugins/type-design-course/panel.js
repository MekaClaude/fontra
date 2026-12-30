// panel.js — the "Type Design School" panel, in the editor's right sidebar.
//
// A course, not a reference: the panel shows one thing at a time (a lesson),
// remembers where the learner got to, and ticks off the checklist items that
// make a lesson finished. The teaching material lives in data/course.json;
// this file only draws it.
//
// The panel also borrows from the type design knowledge base that already
// ships with Fontra (/data/type-design-knowledge.json), so a lesson can point
// at the glyph the learner is working on and show what the Glyph Advisor
// says about it.

import { el as domEl, div, span, button } from "../_shared/dom.js";
import { isPanelShown } from "../_shared/panel.js";
import { addGlyphsToText } from "../_shared/scene.js";
import { loadLearningProgress, updateLearningProgress } from "../_shared/progress.js";
import {
  LATIN_TEXT_PRESET,
  lessonIdsForStep,
  markStudioStep,
  studioProgress,
  workflowCommand,
  workflowConfigText,
} from "./studio.js";
import {
  PANEL_ID,
  checkProgress,
  courseProgress,
  emptyProgress,
  findLesson,
  glossaryEntries,
  isCheckDone,
  isLessonDone,
  loadProgress,
  loadView,
  nextLesson,
  phaseProgress,
  previousLesson,
  resumeLesson,
  saveProgress,
  saveView,
  searchLessons,
  validateCourse,
  withCheck,
  withLessonDone,
} from "./course.js";
import { getLanguage, makeTranslator } from "../_shared/translate.js";
import { translate, translateDocument } from "./texts.js";

const STYLE = `
:host {
  display: block; height: 100%; overflow: auto; box-sizing: border-box;
  font-family: fontra-ui-regular, -apple-system, sans-serif;
  color: var(--ui-element-foreground-color, inherit);
}
.wrap { padding: 1em; }
h2 { font-size: 1.05em; margin: 0 0 .3em; }
h3 { font-size: .95em; margin: 1em 0 .35em; }
p { margin: 0 0 .6em; line-height: 1.4; }
p.intro { opacity: .75; font-size: .9em; }
.eyebrow { font-size: .78em; text-transform: uppercase; letter-spacing: .08em;
  opacity: .6; margin: 0 0 .2em; }
.bar { height: 5px; border-radius: 3px; background: var(--ui-border-color);
  overflow: hidden; margin: .3em 0 .2em; }
.bar > i { display: block; height: 100%; background: var(--accent-color); }
.progress-line { font-size: .82em; opacity: .7; }
.row { display: flex; flex-wrap: wrap; gap: .5em 1em; align-items: center;
  font-size: .88em; }
.row button { background: none; border: 0; padding: 0; color: inherit; font: inherit;
  cursor: pointer; opacity: .85; text-decoration: none; }
.row button:hover { opacity: 1; text-decoration: underline; }
button.item { display: flex; gap: .55em; align-items: flex-start; width: 100%;
  text-align: left; padding: .5em .55em; margin: 0 0 .3em;
  border: 1px solid var(--ui-border-color); border-radius: var(--ui-radius-m);
  background: transparent; color: inherit; font: inherit; cursor: pointer; }
button.item:hover, button.item:focus-visible { border-color: var(--accent-color); outline: none; }
.item .mark { width: 1.1em; flex: none; text-align: center; color: var(--accent-color); font-weight: bold; }
.item .text { flex: 1; min-width: 0; line-height: 1.3; }
.item .text b { display: block; font-weight: 600; }
.item .text small { display: block; opacity: .7; font-size: .86em; }
hr { border: none; border-top: 1px solid var(--ui-border-color); margin: .9em 0; }
.principle { margin: 0 0 .7em; }
.principle b { display: block; margin-bottom: .12em; }
.principle p { margin: 0; opacity: .92; }
ul { margin: .2em 0 .7em; padding-left: 1.1em; }
li { margin: .15em 0; line-height: 1.35; }
.check { display: flex; gap: .5em; align-items: flex-start; margin: .25em 0;
  line-height: 1.35; cursor: pointer; }
.check input { margin-top: .25em; flex: none; }
.check.checked span { opacity: .55; text-decoration: line-through; }
.pitfall { margin: .25em 0; padding-left: .9em; position: relative; line-height: 1.35; }
.pitfall::before { content: "\\26A0"; position: absolute; left: 0; font-size: .85em; }
.coach { background: var(--ui-element-background-color, #f5f5f5);
  border-radius: var(--ui-radius-m); padding: .55em .65em; margin: .2em 0 .7em; font-size: .88em; }
.coach b { display: block; margin-bottom: .15em; }
.coach p { margin: 0 0 .3em; line-height: 1.35; }
.coach .meta { opacity: .65; font-size: .84em; }
.empty { opacity: .6; font-style: italic; }
.search { width: 100%; box-sizing: border-box; padding: .35em .45em; margin: .3em 0 .6em;
  font: inherit; font-size: .9em; }
.glossary dt { font-weight: 600; margin-top: .5em; }
.glossary dd { margin: 0 0 .1em; opacity: .9; line-height: 1.35; }
.glossary .also { opacity: .6; font-size: .85em; }
.step { border: 1px solid var(--ui-border-color); border-radius: var(--ui-radius-m);
  padding: .5em .6em; margin: 0 0 .45em; }
.step.done { opacity: .7; }
.step .check { margin: 0 0 .2em; font-weight: 600; }
.step p { font-size: .88em; margin: 0 0 .35em; opacity: .85; }
.step .row { font-size: .84em; }
.studio-source { display: flex; gap: .5em; align-items: center; font-size: .86em;
  margin: .4em 0 .7em; }
.studio-source input { flex: 1; min-width: 0; font: inherit; padding: .25em .4em; }
.copied { opacity: .6; font-size: .82em; }
`;

// The knowledge base that already ships with Fontra. It is fetched lazily:
// the course must work even if it is not there.
// The app itself has the translations of the knowledge base
async function translateKnowledgeBase(document) {
  const language = getLanguage();
  if (language === "en") {
    return document;
  }
  try {
    const { texts } = await import(`/lang/texts-${language}-advice.js`);
    return makeTranslator(texts).translateDocument(document);
  } catch {
    // No translation in this language
    return document;
  }
}

let knowledgeBase = null;
let knowledgeBasePromise = null;

async function loadKnowledgeBase() {
  if (knowledgeBasePromise) {
    return knowledgeBasePromise;
  }
  knowledgeBasePromise = (async () => {
    try {
      const response = await fetch("/data/type-design-knowledge.json");
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      knowledgeBase = await translateKnowledgeBase(await response.json());
    } catch (e) {
      console.warn(
        "Type Design School: could not load the type design knowledge base.",
        e
      );
      knowledgeBase = null;
    }
    return knowledgeBase;
  })();
  return knowledgeBasePromise;
}

// A render method returns a list of nodes, and a conditional child is
// written as `cond ? el(...) : null`. replaceChildren() would turn a null
// into the *text* "null", so they are dropped here.
const nodes = (list) => list.filter((node) => node !== null && node !== undefined);

// The shared el() takes a single children argument; the panel writes the
// variadic form, el(tag, attributes, ...children), so it is wrapped here.
function el(tagName, attributes, ...children) {
  return domEl(tagName, attributes, children);
}

export class TypeDesignCoursePanel extends HTMLElement {
  constructor(editorController, pluginPath) {
    super();
    this.identifier = PANEL_ID;
    this.iconPath = `${pluginPath}/icon.svg`;
    this.editorController = editorController;
    this.pluginPath = pluginPath;
    this.attachShadow({ mode: "open" });
    this.shadowRoot.append(
      el("style", {}, STYLE),
      (this.wrap = el("div", { class: "wrap" }))
    );

    this.course = null;
    this.courseError = null;
    this.progress = emptyProgress();
    // The open font: the studio's command and config are ready to use.
    this.studioSource = editorController?.projectIdentifier || "MyFont.fontra";
    // A line about the last button that was pressed in this view.
    this.notice = null;

    this.storage = this._storage();
    this.progress = loadProgress(this.storage);
    this.view = loadView(this.storage);

    // Nothing is fetched or drawn until the panel is shown: most sessions of
    // the editor never open it. Fontra calls toggle() for that; the check here
    // is for a panel that is already open when it is put in the sidebar.
    setTimeout(() => {
      if (isPanelShown(this)) {
        this._open();
      }
    }, 0);

    const sceneController = editorController?.sceneController;
    sceneController?.sceneSettingsController?.addKeyListener?.(
      "selectedGlyphName",
      () => {
        if (this.view.kind === "lesson" && isPanelShown(this)) {
          this.render();
        }
      }
    );
  }

  _storage() {
    try {
      return globalThis.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  _open() {
    this.render();
    if (this.course || this._isLoading) {
      return;
    }
    this._loadCourse();
    // The knowledge base that ships with Fontra, for the per-glyph cards.
    // It is optional: the course works without it.
    loadKnowledgeBase().then(() => {
      if (this.view.kind === "lesson") {
        this.render();
      }
    });
  }

  async _loadCourse() {
    this._isLoading = true;
    this.courseError = null;
    try {
      const response = await fetch(`${this.pluginPath}/data/course.json`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      this.course = translateDocument(await response.json());
      const { ok, errors } = validateCourse(this.course);
      if (!ok) {
        this.courseError = errors.join(" ");
        console.error("Type Design School: the course document is not usable.", errors);
        this.course = null;
      }
    } catch (e) {
      this.courseError = e.message || String(e);
      console.error("Type Design School: could not load the course document.", e);
    }
    this._isLoading = false;
    this.render();
  }

  // Called by Fontra when the panel is shown or hidden.
  toggle(on) {
    if (on) {
      this._open();
    }
  }

  _save() {
    saveProgress(this.storage, this.progress);
  }

  _setView(view) {
    this.view = view;
    this.notice = null;
    saveView(this.storage, view);
    this.render();
    // The panel itself scrolls, not its content.
    this.scrollTop = 0;
  }

  // --- rendering ---------------------------------------------------------

  render() {
    if (this.courseError) {
      this.wrap.replaceChildren(
        el("h2", {}, translate("Type Design School")),
        el("p", { class: "intro" }, translate("The course could not be loaded.")),
        el("p", { class: "empty" }, this.courseError)
      );
      return;
    }
    if (!this.course) {
      this.wrap.replaceChildren(
        el("h2", {}, translate("Type Design School")),
        el("p", { class: "intro" }, translate("Loading the course…"))
      );
      return;
    }

    switch (this.view.kind) {
      case "phase":
        this.wrap.replaceChildren(...nodes(this._renderPhase()));
        break;
      case "lesson":
        this.wrap.replaceChildren(...nodes(this._renderLesson()));
        break;
      case "glossary":
        this.wrap.replaceChildren(...nodes(this._renderGlossary()));
        break;
      case "letters":
        this.wrap.replaceChildren(...nodes(this._renderLetterAudit()));
        break;
      case "studio":
        this.wrap.replaceChildren(...nodes(this._renderStudio()));
        break;
      default:
        this.wrap.replaceChildren(...nodes(this._renderOverview()));
    }
  }

  _renderOverview() {
    const meta = this.course.meta || {};
    const progress = courseProgress(this.progress, this.course);
    const resume = resumeLesson(this.progress, this.course);

    const phaseRows = (this.course.phases || []).map((phase) => {
      const { done, total } = phaseProgress(this.progress, phase);
      const mark = done === total && total ? "✓" : done ? "●" : "";
      return el(
        "button",
        {
          type: "button",
          class: "item",
          onclick: () => this._setView({ kind: "phase", phaseId: phase.id }),
        },
        el("span", { class: "mark" }, mark),
        el(
          "span",
          { class: "text" },
          el("b", {}, `${phase.number}. ${phase.title}`),
          el("small", {}, phase.goal)
        ),
        el("span", { class: "length" }, `${done}/${total}`)
      );
    });

    const search = el("input", {
      class: "search",
      type: "search",
      placeholder: translate("search the lessons"),
    });
    const list = el("div", {}, ...phaseRows);
    search.addEventListener("input", () => {
      if (!search.value.trim()) {
        list.replaceChildren(...phaseRows);
        return;
      }
      const found = searchLessons(this.course, search.value);
      list.replaceChildren(
        ...(found.length
          ? found.map(({ phase, lesson }) => this._lessonRow(phase, lesson))
          : [el("p", { class: "empty" }, translate("No lesson mentions that."))])
      );
    });

    return [
      el("p", { class: "eyebrow" }, translate("A course in type design")),
      el("h2", {}, meta.title || translate("Type Design School")),
      el("p", { class: "intro" }, meta.tagline || ""),
      el("div", { class: "bar" }, el("i", { style: `width:${progress.percent}%` })),
      el(
        "p",
        { class: "progress-line" },
        translate("%0 of %1 lessons done", progress.done, progress.total)
      ),
      resume
        ? el(
            "div",
            { class: "row" },
            el(
              "button",
              {
                type: "button",
                onclick: () =>
                  this._setView({
                    kind: "lesson",
                    phaseId: resume.phase.id,
                    lessonId: resume.lesson.id,
                  }),
              },
              progress.done ? translate("Continue →") : translate("Start the course →")
            )
          )
        : null,
      el("hr"),
      search,
      list,
      el("hr"),
      el(
        "div",
        { class: "row" },
        el(
          "button",
          {
            type: "button",
            onclick: () => this._setView({ kind: "glossary" }),
          },
          translate("Glossary")
        ),
        el(
          "button",
          {
            type: "button",
            onclick: () => this._setView({ kind: "letters" }),
          },
          translate("Letter audit")
        ),
        el(
          "button",
          {
            type: "button",
            title: translate(
              "From the preset to a QA-checked export, one step at a time"
            ),
            onclick: () => this._setView({ kind: "studio" }),
          },
          translate(
            "Guided studio (%0/%1)",
            studioProgress(this._sharedProgress()).done,
            LATIN_TEXT_PRESET.steps.length
          )
        ),
        el(
          "button",
          {
            type: "button",
            title: translate(
              "Forget every tick: the course starts from the beginning again"
            ),
            onclick: () => {
              if (
                !window.confirm(
                  translate(
                    "Forget every lesson and check you ticked?\n\nThis cannot be undone."
                  )
                )
              ) {
                return;
              }
              this.progress = emptyProgress();
              this._save();
              this.render();
            },
          },
          translate("Start over")
        )
      ),
    ];
  }

  // --- the guided studio --------------------------------------------------
  //
  // The studio steps are stored with the shared learning progress (under
  // their spine stage), not in the course's own lesson ticks, so the coach
  // and the tutorials see the same state.

  _sharedProgress() {
    return loadLearningProgress(this.storage);
  }

  async _copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      this.notice = translate("%0 copied to the clipboard.", label);
    } catch (e) {
      // The clipboard can be refused (no focus, no permission): show the
      // text so it can still be copied by hand.
      console.warn("Type Design School: clipboard write failed.", e);
      this.notice = text;
    }
    this.render();
  }

  _renderStudio() {
    const preset = LATIN_TEXT_PRESET;
    const state = studioProgress(this._sharedProgress(), preset);
    const source = this.studioSource.trim() || "MyFont.fontra";

    const sourceInput = el("input", {
      type: "text",
      value: this.studioSource,
      spellcheck: false,
      title: translate("The .fontra, .designspace or .ufo the workflow reads"),
    });
    sourceInput.addEventListener("change", () => {
      this.studioSource = sourceInput.value;
      this.render();
    });

    const lessonLinks = (step) => {
      const entries = lessonIdsForStep(step)
        .map((lessonId) => findLesson(this.course, lessonId))
        .filter(Boolean);
      return entries.map((entry) =>
        el(
          "button",
          {
            type: "button",
            onclick: () =>
              this._setView({
                kind: "lesson",
                phaseId: entry.phase.id,
                lessonId: entry.lesson.id,
              }),
          },
          translate("Lesson: %0", entry.lesson.title)
        )
      );
    };

    const workflowButtons = (step) =>
      ["automation", "qa", "export"].includes(step.kind)
        ? [
            el(
              "button",
              {
                type: "button",
                title: translate(
                  "The workflow config that runs automation, export and QA"
                ),
                onclick: () =>
                  this._copyText(
                    workflowConfigText(preset, { source }),
                    "workflow.json"
                  ),
              },
              translate("Copy workflow.json")
            ),
            el(
              "button",
              {
                type: "button",
                title: translate("Run it from the folder that holds workflow.json"),
                onclick: () =>
                  this._copyText(workflowCommand({ source }), translate("The command")),
              },
              translate("Copy command")
            ),
          ]
        : [];

    const stepCards = state.steps.map(({ step, done }, index) => {
      const box = el("input", { type: "checkbox", checked: done });
      box.addEventListener("change", () => {
        updateLearningProgress(this.storage, (progress) =>
          markStudioStep(progress, step, box.checked)
        );
        this.render();
      });
      const links = [...lessonLinks(step), ...workflowButtons(step)];
      return el(
        "div",
        { class: `step${done ? " done" : ""}` },
        el(
          "label",
          { class: `check${done ? " checked" : ""}` },
          box,
          el("span", {}, `${index + 1}. ${step.title}`)
        ),
        el("p", {}, step.detail),
        links.length ? el("div", { class: "row" }, ...links) : null
      );
    });

    const next = state.steps.find((entry) => !entry.done);

    return [
      el(
        "div",
        { class: "row" },
        el(
          "button",
          { type: "button", onclick: () => this._setView({ kind: "overview" }) },
          "← Course"
        )
      ),
      el("p", { class: "eyebrow" }, translate("Guided studio")),
      el("h2", {}, preset.name),
      el(
        "p",
        { class: "intro" },
        translate(
          "Preset, design, automation, QA, export: tick each step when it is done. The workflow buttons give you the exact config and command to run."
        )
      ),
      el("div", { class: "bar" }, el("i", { style: `width:${state.percent}%` })),
      el(
        "p",
        { class: "progress-line" },
        next
          ? translate(
              "%0 of %1 steps done. Next: %2.",
              state.done,
              state.total,
              next.step.title
            )
          : translate("All %0 steps done.", state.total)
      ),
      el(
        "label",
        { class: "studio-source" },
        el("span", {}, translate("Font source")),
        sourceInput
      ),
      this.notice ? el("p", { class: "copied" }, this.notice) : null,
      ...stepCards,
    ];
  }

  _lessonRow(phase, lesson) {
    return el(
      "button",
      {
        type: "button",
        class: "item",
        onclick: () =>
          this._setView({ kind: "lesson", phaseId: phase.id, lessonId: lesson.id }),
      },
      el("span", { class: "mark" }, isLessonDone(this.progress, lesson.id) ? "✓" : ""),
      el(
        "span",
        { class: "text" },
        el("b", {}, lesson.title),
        el("small", {}, lesson.objective)
      )
    );
  }

  // Put the letters of a lesson on the canvas, next to what is there.
  async _practise(characters) {
    const { fontController } = this.editorController;
    const names = characters.map(
      (character) =>
        fontController.characterMap?.[character.codePointAt(0)] || character
    );
    const missing = names.filter((name) => !fontController.glyphMap?.[name]);
    try {
      const added = await addGlyphsToText(this.editorController, names);
      this.notice = [
        added.length ? translate("On the canvas: %0.", added.join(", ")) : "",
        missing.length
          ? translate("Not in this font yet: %0.", missing.join(", "))
          : "",
      ]
        .filter(Boolean)
        .join(" ");
    } catch (e) {
      this.notice = translate("Could not show the glyphs: %0", e.message);
    }
    this.render();
  }

  _renderPhase() {
    const phase = (this.course.phases || []).find(
      (candidate) => candidate.id === this.view.phaseId
    );
    if (!phase) {
      return this._renderOverview();
    }
    const { done, total } = phaseProgress(this.progress, phase);

    const lessonRows = (phase.lessons || []).map((lesson) =>
      this._lessonRow(phase, lesson)
    );

    return [
      el(
        "p",
        { class: "eyebrow" },
        translate("Phase %0 · %1/%2 done", phase.number, done, total)
      ),
      el("h2", {}, phase.title),
      el("p", { class: "intro" }, phase.goal),
      phase.why ? el("p", {}, phase.why) : null,
      el("hr"),
      ...lessonRows,
      phase.milestone
        ? el(
            "div",
            { class: "coach" },
            el("b", {}, translate("You are done with this phase when…")),
            el("p", {}, phase.milestone)
          )
        : null,
      el(
        "div",
        { class: "row" },
        el(
          "button",
          { type: "button", onclick: () => this._setView({ kind: "overview" }) },
          translate("← All phases")
        )
      ),
    ];
  }

  _renderLesson() {
    const entry = findLesson(this.course, this.view.lessonId);
    if (!entry) {
      return this._renderOverview();
    }
    const { phase, lesson } = entry;
    const done = isLessonDone(this.progress, lesson.id);
    const checks = checkProgress(this.progress, lesson);
    const successor = nextLesson(this.course, lesson.id);
    const predecessor = previousLesson(this.course, lesson.id);

    const principleBlocks = (lesson.principles || []).map((principle) =>
      el(
        "div",
        { class: "principle" },
        el("b", {}, principle.title),
        el("p", {}, principle.body)
      )
    );

    const practiceList = lesson.practice?.length
      ? el(
          "div",
          {},
          el("h3", {}, translate("Do this")),
          el("ul", {}, ...lesson.practice.map((step) => el("li", {}, step)))
        )
      : null;

    const checkList = lesson.checklist?.length
      ? el(
          "div",
          {},
          el("h3", {}, translate("Before you move on")),
          ...lesson.checklist.map((item, index) => {
            const checkId = `${lesson.id}:${index}`;
            const checked = isCheckDone(this.progress, checkId);
            const box = el("input", { type: "checkbox", checked });
            const text = el("span", {}, item);
            const row = el(
              "label",
              { class: `check${checked ? " checked" : ""}` },
              box,
              text
            );
            box.addEventListener("change", () => {
              this.progress = withCheck(this.progress, checkId, box.checked);
              // A lesson is finished when its checklist is.
              const { done, total } = checkProgress(this.progress, lesson);
              if (box.checked && done === total) {
                this.progress = withLessonDone(this.progress, lesson.id, true);
              }
              this._save();
              this.render();
            });
            return row;
          })
        )
      : null;

    const pitfallList = lesson.pitfalls?.length
      ? el(
          "div",
          {},
          el("h3", {}, translate("Watch out for")),
          ...lesson.pitfalls.map((trap) => el("div", { class: "pitfall" }, trap))
        )
      : null;

    const fontraList = lesson.fontra?.length
      ? el(
          "div",
          {},
          el("h3", {}, translate("In Fontra")),
          el("ul", {}, ...lesson.fontra.map((pointer) => el("li", {}, pointer)))
        )
      : null;

    const selected =
      this.editorController?.sceneController?.sceneSettings?.selectedGlyphName;
    const selectedCard = selected ? this._renderCoachCard(selected) : null;
    const lessonGlyphs = lesson.glyphs || [];
    const glyphCards = lessonGlyphs
      .filter((glyphName) => glyphName !== selected)
      .map((glyphName) => this._renderCoachCard(glyphName))
      .filter(Boolean);

    return [
      el(
        "p",
        { class: "eyebrow" },
        translate("Phase %0 · %1", phase.number, phase.title)
      ),
      el("h2", {}, lesson.title),
      el("p", { class: "intro" }, lesson.objective),
      el("hr"),
      ...principleBlocks,
      practiceList,
      checkList,
      pitfallList,
      fontraList,
      selectedCard ? el("h3", {}, translate("The glyph you are on")) : null,
      selectedCard,
      lessonGlyphs.length ? el("h3", {}, translate("The glyphs of this lesson")) : null,
      lessonGlyphs.length
        ? el(
            "div",
            { class: "row" },
            el(
              "button",
              {
                type: "button",
                title: translate("Add these glyphs to the text on the canvas"),
                onclick: () => this._practise(lessonGlyphs),
              },
              translate("Practise %0 →", lessonGlyphs.join(" "))
            )
          )
        : null,
      this.notice ? el("p", { class: "copied" }, this.notice) : null,
      ...glyphCards,
      el("hr"),
      el(
        "div",
        { class: "row" },
        el(
          "button",
          {
            type: "button",
            onclick: () => {
              this.progress = withLessonDone(this.progress, lesson.id, !done);
              this._save();
              this.render();
            },
          },
          done ? translate("Mark as not done") : translate("Mark this lesson done ✓")
        ),
        successor
          ? el(
              "button",
              {
                type: "button",
                onclick: () =>
                  this._setView({
                    kind: "lesson",
                    phaseId: successor.phase.id,
                    lessonId: successor.lesson.id,
                  }),
              },
              translate("Next lesson →")
            )
          : null,
        predecessor
          ? el(
              "button",
              {
                type: "button",
                onclick: () =>
                  this._setView({
                    kind: "lesson",
                    phaseId: predecessor.phase.id,
                    lessonId: predecessor.lesson.id,
                  }),
              },
              translate("← Previous")
            )
          : null
      ),
      checks.total
        ? el(
            "p",
            { class: "progress-line" },
            translate("%0 of %1 checklist items ticked", checks.done, checks.total)
          )
        : null,
      el(
        "div",
        { class: "row" },
        el(
          "button",
          {
            type: "button",
            onclick: () => this._setView({ kind: "phase", phaseId: phase.id }),
          },
          translate("Back to the phase")
        )
      ),
    ];
  }

  // A short card about one glyph, taken from the knowledge base that ships
  // with Fontra. The full story is in the Glyph Advisor panel.
  _renderCoachCard(glyphName) {
    const entry = knowledgeBase?.glyphs?.[glyphName];
    if (!entry) {
      return null;
    }
    const tip = (entry.tips || [])[0];
    const mistake = (entry.commonMistakes || [])[0];
    return el(
      "div",
      { class: "coach" },
      el("b", {}, entry.name || glyphName),
      el(
        "p",
        { class: "meta" },
        translate(
          "Phase %0 · %1",
          entry.phase || "?",
          translate(entry.dna_role?.replaceAll("_", " ") || "glyph")
        )
      ),
      tip ? el("p", {}, tip) : null,
      mistake
        ? el("p", { class: "meta" }, translate("Common mistake: %0", mistake))
        : null,
      el(
        "div",
        { class: "row" },
        el(
          "button",
          {
            type: "button",
            title: translate("Open the Glyph Advisor panel"),
            onclick: () => {
              try {
                this.editorController?.actionExecutor?.doPerformAction?.(
                  "action.sidebars.toggle.pro-advice"
                );
              } catch (e) {
                console.warn(
                  "Type Design School: could not open the Glyph Advisor panel.",
                  e
                );
              }
            },
          },
          translate("Glyph Advisor →")
        )
      )
    );
  }

  // The letter audit: a short list of relational checks for each capital.
  // The method is to compare a letter with a reference letter rather than to
  // measure it, so every check is a comparison, not a number.
  _renderLetterAudit() {
    const entries = this.course.letterChecks || [];
    const letter = this.view.letter;

    if (letter) {
      const entry = entries.find((item) => item.letter === letter);
      if (!entry) {
        this.view = { kind: "letters" };
        return this._renderLetterAudit();
      }
      const checkId = `letter:${entry.letter}`;
      const checked = isCheckDone(this.progress, checkId);
      const box = el("input", { type: "checkbox", checked });
      box.addEventListener("change", () => {
        this.progress = withCheck(this.progress, checkId, box.checked);
        this._save();
        this.render();
      });
      return [
        el("p", { class: "eyebrow" }, translate("Letter audit")),
        el("h2", {}, entry.letter),
        el(
          "p",
          { class: "intro" },
          translate(
            "Check your capital against these, one at a time. A check you cannot answer is a thing to go and look at."
          )
        ),
        el("ul", {}, ...entry.checks.map((text) => el("li", {}, text))),
        el(
          "label",
          { class: `check${checked ? " checked" : ""}` },
          box,
          el("span", {}, translate("I have checked this letter"))
        ),
        el("hr"),
        el(
          "div",
          { class: "row" },
          el(
            "button",
            {
              type: "button",
              onclick: () => this._setView({ kind: "letters" }),
            },
            translate("← All letters")
          ),
          el(
            "button",
            {
              type: "button",
              title: translate("Open the Glyph Advisor panel"),
              onclick: () => {
                try {
                  this.editorController?.actionExecutor?.doPerformAction?.(
                    "action.sidebars.toggle.pro-advice"
                  );
                } catch (e) {
                  console.warn(
                    "Type Design School: could not open the Glyph Advisor panel.",
                    e
                  );
                }
              },
            },
            translate("Glyph Advisor →")
          )
        ),
      ];
    }

    const rows = entries.map((entry) => {
      const checked = isCheckDone(this.progress, `letter:${entry.letter}`);
      return el(
        "button",
        {
          type: "button",
          class: "item",
          onclick: () => this._setView({ kind: "letters", letter: entry.letter }),
        },
        el("span", { class: "mark" }, checked ? "✓" : ""),
        el(
          "span",
          { class: "text" },
          el("b", {}, entry.letter),
          el("small", {}, entry.checks[0] || "")
        ),
        el("span", { class: "length" }, `${entry.checks.length}`)
      );
    });

    return [
      el("p", { class: "eyebrow" }, translate("Reference")),
      el("h2", {}, translate("Letter audit")),
      el(
        "p",
        { class: "intro" },
        translate(
          "Twenty-six capitals, each with a handful of checks. They are comparisons rather than measurements: the bar of the H is compared with the centre of the letter, the leg of the L with the arm of the E."
        )
      ),
      ...rows,
      el("hr"),
      el(
        "div",
        { class: "row" },
        el(
          "button",
          { type: "button", onclick: () => this._setView({ kind: "overview" }) },
          translate("← Back to the course")
        )
      ),
    ];
  }

  _renderGlossary() {
    const entries = glossaryEntries(this.course);
    const search = el("input", {
      class: "search",
      type: "search",
      placeholder: translate("search the glossary"),
    });
    const list = el("dl", { class: "glossary" });

    const draw = () => {
      const query = (search.value || "").trim().toLowerCase();
      const matching = entries.filter((entry) => {
        if (!query) {
          return true;
        }
        const haystack = [entry.term, entry.definition, ...(entry.also || [])]
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      });
      list.replaceChildren(
        ...matching.flatMap((entry) => [
          el("dt", {}, entry.term),
          el(
            "dd",
            {},
            entry.definition,
            entry.also?.length
              ? el(
                  "span",
                  { class: "also" },
                  translate(" (also: %0)", entry.also.join(", "))
                )
              : null
          ),
        ])
      );
      if (!matching.length) {
        list.replaceChildren(
          el("dd", { class: "empty" }, translate("Nothing matches that."))
        );
      }
    };

    search.addEventListener("input", draw);
    draw();

    return [
      el("p", { class: "eyebrow" }, translate("Reference")),
      el("h2", {}, translate("Glossary")),
      search,
      list,
      el("hr"),
      el(
        "div",
        { class: "row" },
        el(
          "button",
          { type: "button", onclick: () => this._setView({ kind: "overview" }) },
          translate("← Back to the course")
        )
      ),
    ];
  }
}

export function registerPanelClass() {
  if (!customElements.get("type-design-course-panel")) {
    customElements.define("type-design-course-panel", TypeDesignCoursePanel);
  }
}
