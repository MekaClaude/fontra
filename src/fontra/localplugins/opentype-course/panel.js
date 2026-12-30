// panel.js — the OpenType Features panel.
//
// Practising happens on a practice font or on a copy of the open font's glyph
// list. There is one single place that changes the font: _writeCode(), after
// a press on "Add to my font", and its Undo.

import { el as domEl } from "../_shared/dom.js";
import {
  LESSONS,
  countDone,
  findLesson,
  loadProgress,
  neighbours,
  nextLesson,
  saveProgress,
} from "./course.js";
import { FEATURE_GROUPS, FEATURES, FURTHER_READING } from "./data/features.js";
import { UNITS } from "./data/lessons.js";
import { DEMO_FONT } from "./demo-font.js";
import {
  explainMessage,
  featureTags,
  insertCode,
  missingGlyphs,
  promisedFeatures,
} from "./fea.js";
import { DEFAULT_ON, createLab, readOpenFont } from "./lab.js";
import { createPlayground } from "./playground.js";
import { STYLE } from "./style.js";
import { translate } from "./texts.js";

export const PANEL_ID = "opentype-course";
const FEATURE_CODE_PAGE = "opentype-feature-code-panel";

const el = (tag, attributes, ...children) => domEl(tag, attributes, children);
const btn = (label, onclick, attributes = {}) =>
  el("button", { type: "button", onclick, ...attributes }, label);

export class OpenTypeCoursePanel extends HTMLElement {
  constructor(editorController, pluginPath, core) {
    super();
    this.identifier = PANEL_ID;
    this.iconPath = `${pluginPath}/icon.svg`;
    this.editorController = editorController;
    this.core = core;
    this.lab = core ? createLab(core) : null;
    try {
      this.storage = globalThis.localStorage || null;
    } catch {
      this.storage = null;
    }
    this.progress = loadProgress(this.storage);
    this.view = "course";
    this.lessonId = null;
    this.query = "";
    this.notice = null;

    this.attachShadow({ mode: "open" });
    this.shadowRoot.append(
      el("style", {}, STYLE),
      (this.wrap = el("div", { class: "wrap" }))
    );
    this.render();
  }

  // Called by Fontra when the panel is shown or hidden.
  toggle(on) {
    if (on && this.view === "myfont") this._refreshMyFont();
  }

  /** For other plug-ins too: show the course at one lesson. */
  openLesson(lessonId) {
    if (!findLesson(lessonId)) return false;
    this.open("lesson", lessonId);
    return true;
  }

  open(view, lessonId = null) {
    this.view = view;
    this.lessonId = lessonId;
    this.notice = null;
    if (lessonId) {
      this.progress.last = lessonId;
      this._save();
    }
    this.render();
    this.scrollTop = 0;
  }

  _save() {
    if (!saveProgress(this.storage, this.progress)) {
      this._say(translate("Your progress could not be saved in this browser."));
    }
  }

  _say(message, ...buttons) {
    this.notice = message ? { message, buttons } : null;
    this._drawNotice();
  }

  _drawNotice() {
    this.noticeBox?.replaceChildren(
      ...(this.notice
        ? [
            el(
              "div",
              { class: "notice" },
              this.notice.message,
              this.notice.buttons.length
                ? el("div", { class: "row" }, ...this.notice.buttons)
                : null
            ),
          ]
        : [])
    );
  }

  // --- actions ---------------------------------------------------------------

  perform(action) {
    const [kind, ...rest] = action.split(":");
    const argument = rest.join(":");
    if (kind === "text") {
      this._showText(argument);
    } else if (kind === "try") {
      const [tag, ...text] = argument.split(":");
      this._tryFeature(tag, text.join(":"));
    } else if (kind === "fontinfo") {
      this._openFontInfo(argument);
    } else {
      this.open(kind);
    }
  }

  actionLabel(action) {
    const [kind, tag] = action.split(":");
    return {
      text: translate("Show in the editor"),
      try: translate("Try %0 in the editor", tag),
      fontinfo: translate("Open the feature code"),
      myfont: translate("Look at my font"),
      reference: translate("Open the reference"),
    }[kind];
  }

  /** Set the text, and zoom out to all of it once it has been laid out. */
  _showText(text) {
    const editor = this.editorController;
    const { sceneSettings, sceneSettingsController } = editor.sceneController;
    text = text.replaceAll("\\n", "\n");
    if (sceneSettings.text === text) {
      editor.zoomFit?.();
      return;
    }
    const zoom = () => {
      sceneSettingsController.removeKeyListener("positionedLines", zoom);
      editor.zoomFit?.();
    };
    sceneSettings.selectedGlyph = null;
    sceneSettingsController.addKeyListener("positionedLines", zoom);
    sceneSettings.text = text;
  }

  async _tryFeature(tag, text) {
    const { sceneSettings } = this.editorController.sceneController;
    if (text) this._showText(text);
    sceneSettings.applyTextShaping = true;
    sceneSettings.featureSettings = { ...sceneSettings.featureSettings, [tag]: true };
    const tags = await this._tagsInFont();
    this._say(
      tags.has(tag)
        ? translate(
            "%0 is on in the editor. Switch it off again in the Text panel.",
            tag
          )
        : translate(
            "Your font has no %0 feature yet, so the text looks the same. Add the code first.",
            tag
          )
    );
  }

  _openFontInfo(page) {
    const url = new URL(globalThis.location);
    url.pathname = url.pathname.replace(/\/[^/]+\.html$/, "/fontinfo.html");
    url.hash = `#${page}`;
    globalThis.open(
      url.toString(),
      `fontra.fontinfo.${this.editorController.projectIdentifier || "font"}`
    );
  }

  /** Go to a lesson or stage of one of the other learning panels. */
  _openPanel(tagName, panelId, pluginName, go) {
    const panel = document.querySelector(tagName);
    if (!panel) {
      this._say(translate("Turn on the %0 plug-in to open this.", pluginName));
      return;
    }
    go(panel);
    // toggleSidebar() closes a panel that is already open.
    const tab = document.querySelector(`.sidebar-tab[data-sidebar-name="${panelId}"]`);
    if (!tab?.classList.contains("selected")) {
      this.editorController.toggleSidebar(panelId, true);
    }
  }

  _openSchool(lessonId) {
    const [phaseId] = lessonId.split(".");
    this._openPanel(
      "type-design-course-panel",
      "type-design-course",
      translate("Type Design School"),
      (panel) => panel._setView?.({ kind: "lesson", phaseId, lessonId })
    );
  }

  _openStage(stageId) {
    this._openPanel(
      "sketch-to-release-panel",
      "sketch-to-release",
      translate("Sketch to Release"),
      (panel) => panel.open?.("stage", stageId)
    );
  }

  // --- the open font ---------------------------------------------------------

  /** The feature tags the editor's shaper sees in the font right now. */
  async _tagsInFont() {
    const { sceneSettings } = this.editorController.sceneController;
    const tags = new Set();
    try {
      const { shaper } = (await sceneSettings.shaperInfo) || {};
      for (const table of ["GSUB", "GPOS"]) {
        for (const tag of Object.keys(shaper?.getFeatureInfo(table) || {}))
          tags.add(tag);
      }
      const { text } = await this.editorController.fontController.getFeatures();
      for (const tag of featureTags(text)) tags.add(tag);
    } catch (error) {
      console.error("OpenType Features: could not read the features.", error);
    }
    return tags;
  }

  /**
   * Add code to the open font, if the whole of it still compiles. The code is
   * tried on a copy first, so a mistake never reaches the font.
   */
  async addToFont(code, title) {
    const { fontController } = this.editorController;
    if (fontController.readOnly) {
      this._say(
        translate(
          "This font cannot be changed here. Save it as a .fontra or .ufo font first."
        )
      );
      return false;
    }
    try {
      const { text: before } = await fontController.getFeatures();
      const after = insertCode(before, code, title);
      const font = await readOpenFont(this.editorController, this.core);
      const [old, alone, whole] = await Promise.all([
        this.lab.compile(font, before),
        this.lab.compile(font, code),
        this.lab.compile(font, after),
      ]);
      if (!old.shape) {
        this._say(
          translate(
            "The feature code of your font has an error already. Repair that first."
          ),
          btn(translate("Open the feature code"), () =>
            this._openFontInfo(FEATURE_CODE_PAGE)
          )
        );
        return false;
      }
      if (!whole.shape) {
        const missing = missingGlyphs(alone.messages, code);
        const [result, source] = alone.shape ? [whole, after] : [alone, code];
        const problem = explainMessage(result.messages[0], source);
        this._say(
          missing.length
            ? translate(
                "Nothing was added yet. Your font still needs these glyphs: %0.",
                missing.join(", ")
              )
            : translate(
                "Nothing was added, because this code does not work in your font. %0",
                problem.hint || problem.text
              )
        );
        return false;
      }
      const tags = featureTags(code);
      const known = new Set(featureTags(before));
      const twice = tags.filter((tag) => known.has(tag));
      await this._writeCode(after);
      this._say(
        translate(
          "Added %0 to your font.%1",
          tags.join(", "),
          twice.length
            ? translate(
                " It already had %0, so read both parts and keep what you need.",
                twice.join(", ")
              )
            : ""
        ),
        btn(translate("Undo"), () => this._undoAdd(before, after)),
        btn(translate("Open the feature code"), () =>
          this._openFontInfo(FEATURE_CODE_PAGE)
        )
      );
      return true;
    } catch (error) {
      console.error("OpenType Features: could not add the code.", error);
      this._say(translate("The code could not be added. %0", error.message || error));
      return false;
    }
  }

  async _undoAdd(before, after) {
    const { text } = await this.editorController.fontController.getFeatures();
    if (text !== after) {
      this._say(
        translate(
          "The feature code has changed since. Remove the part you do not want by hand."
        ),
        btn(translate("Open the feature code"), () =>
          this._openFontInfo(FEATURE_CODE_PAGE)
        )
      );
      return;
    }
    await this._writeCode(before);
    this._say(translate("Taken out again. Your feature code is as it was."));
  }

  async _writeCode(text) {
    await this.editorController.fontController.performEdit(
      translate("edit OpenType feature code"),
      "features",
      (root) => {
        root.features.text = text;
      },
      this
    );
  }

  // --- drawing ---------------------------------------------------------------

  render() {
    const tab = (view, label) =>
      btn(label, () => this.open(view), {
        ariaPressed: String(
          this.view === view || (view === "course" && this.view === "lesson")
        ),
      });
    const body = {
      course: () => this._renderCourse(),
      lesson: () => this._renderLesson(findLesson(this.lessonId)),
      reference: () => this._renderReference(),
      myfont: () => this._renderMyFont(),
    }[this.view]();
    this.noticeBox = el("div", { role: "status" });
    this.wrap.replaceChildren(
      el(
        "div",
        { class: "tabs" },
        tab("course", translate("Course")),
        tab("reference", translate("Reference")),
        tab("myfont", translate("My font"))
      ),
      this.noticeBox,
      ...body.filter(Boolean)
    );
    this._drawNotice();
  }

  _renderCourse() {
    const done = countDone(this.progress);
    const next = nextLesson(this.progress);
    return [
      el("h2", {}, translate("OpenType Features")),
      el(
        "p",
        { class: "soft" },
        translate(
          "Ligatures, small capitals, alternates, fractions and kerning: what they are, how to draw them, and how to write the code. Every example runs, and you can change it."
        )
      ),
      el(
        "div",
        { class: "bar" },
        el("i", { style: `width:${(done / LESSONS.length) * 100}%` })
      ),
      el(
        "p",
        { class: "soft" },
        translate("%0 of %1 lessons done", done, LESSONS.length)
      ),
      next
        ? btn(
            translate(
              "%0: %1",
              done || this.progress.last ? translate("Continue") : translate("Start"),
              next.title
            ),
            () => this.open("lesson", next.id),
            { class: "primary" }
          )
        : el(
            "p",
            {},
            translate(
              "You have done every lesson. Now give your font one feature it needs."
            )
          ),
      ...UNITS.flatMap((unit) => [
        el("h3", {}, unit.title),
        ...unit.lessons.map((lesson) =>
          el(
            "button",
            {
              type: "button",
              class: "lesson",
              onclick: () => this.open("lesson", lesson.id),
            },
            el("span", { class: "n" }, this.progress.done[lesson.id] ? "✓" : "○"),
            el(
              "span",
              {},
              lesson.title,
              el("small", {}, `${lesson.minutes} min · ${lesson.goal}`)
            )
          )
        ),
      ]),
    ];
  }

  _playground(options) {
    if (!this.lab) {
      return {
        element: el(
          "p",
          { class: "problem" },
          translate("Live examples need a newer version of the app.")
        ),
      };
    }
    return createPlayground({ el, btn, lab: this.lab, font: DEMO_FONT, ...options });
  }

  _renderLesson(lesson) {
    const { previous, next } = neighbours(lesson.id);
    const { example } = lesson;
    return [
      el("p", { class: "soft" }, `${lesson.unit.title} · ${lesson.minutes} min`),
      el("h2", {}, lesson.title),
      el("p", {}, lesson.goal),
      ...lesson.ideas.map((text) => el("p", {}, text)),
      el("h3", {}, translate("Try it")),
      el("p", { class: "soft" }, example.note),
      this._renderExample(lesson),
      el("h3", {}, translate("Do it in your font")),
      el("ol", {}, ...lesson.howto.map((step) => this._renderStep(step))),
      lesson.exercise ? this._renderExercise(lesson) : this._renderQuiz(lesson),
      el("h3", {}, translate("Common mistakes")),
      el("ul", {}, ...lesson.mistakes.map((text) => el("li", {}, text))),
      lesson.school ? el("h3", {}, translate("The design side")) : null,
      lesson.school
        ? btn(translate("Read more in the Type Design School"), () =>
            this._openSchool(lesson.school)
          )
        : null,
      el(
        "div",
        { class: "row", style: "margin-top:1.6em" },
        previous
          ? btn(translate("← Previous"), () => this.open("lesson", previous.id))
          : null,
        btn(translate("All lessons"), () => this.open("course")),
        next
          ? btn(translate("Next lesson →"), () => this.open("lesson", next.id), {
              class: "primary",
            })
          : null
      ),
    ];
  }

  _renderStep(step) {
    const action = step.path
      ? btn(translate("Open Sketch to Release"), () => this._openStage(step.path))
      : step.action
        ? btn(this.actionLabel(step.action), () => this.perform(step.action), {
            title: /^(text|try):/.test(step.action)
              ? step.action.split(":").at(-1)
              : "",
          })
        : null;
    return el("li", {}, step.text, action ? el("div", { class: "row" }, action) : null);
  }

  _renderExample(lesson) {
    const { example } = lesson;
    const playground = this._playground(example);
    if (!playground.ready) return playground.element;

    const status = el("p", { class: "soft" });
    const use = async (mine) => {
      demo.ariaPressed = String(!mine);
      own.ariaPressed = String(mine);
      status.textContent = "";
      if (!mine) return playground.setFont(DEMO_FONT);
      try {
        const font = await readOpenFont(this.editorController, this.core);
        await playground.setFont(font);
      } catch (error) {
        console.error("OpenType Features: could not read the font.", error);
        status.textContent = translate(
          "Your font could not be read. %0",
          error.message || error
        );
      }
    };
    const demo = btn(translate("Practice font"), () => use(false), {
      ariaPressed: "true",
    });
    const own = btn(translate("My font"), () => use(true), { ariaPressed: "false" });
    return el(
      "div",
      {},
      el("div", { class: "row" }, demo, own),
      status,
      playground.element,
      el(
        "div",
        { class: "row" },
        btn(translate("Reset the code"), () => playground.setCode(example.code)),
        lesson.id === "position.kern" || lesson.id === "languages.mark"
          ? null // the app makes these two by itself
          : btn(translate("Add this code to my font"), () =>
              this.addToFont(playground.getCode(), lesson.title)
            )
      )
    );
  }

  _markDone(lesson) {
    this.progress.done[lesson.id] = true;
    this._save();
  }

  _renderExercise(lesson) {
    const { exercise } = lesson;
    const [first] = exercise.tests;
    const verdict = el("div", { class: "verdict", role: "status" });
    const playground = this._playground({
      code: this.progress.drafts[lesson.id] ?? exercise.start,
      text: first.text,
      on: first.on,
      language: first.language,
      onCode: (code) => {
        if (code === exercise.start) delete this.progress.drafts[lesson.id];
        else this.progress.drafts[lesson.id] = code;
        this._save();
        verdict.replaceChildren();
      },
    });
    const say = (passed, ...lines) =>
      verdict.replaceChildren(
        ...lines.map((line) => el("p", { class: passed ? "pass" : "" }, line))
      );
    const check = async () => {
      const code = playground.getCode();
      const { passed, messages, results } = await this.lab.check(
        DEMO_FONT,
        code,
        exercise.tests
      );
      if (code !== playground.getCode()) return;
      if (messages.some(({ level }) => level !== "warning")) {
        say(false, translate("The code has an error. Read the message under it."));
      } else if (passed && exercise.contains) {
        const { pattern, message } = exercise.contains;
        if (!new RegExp(pattern).test(code)) return say(false, message);
      }
      if (passed) {
        this._markDone(lesson);
        say(true, translate("Correct. This lesson is done."));
      } else if (results.length) {
        say(false, ...results.filter((r) => !r.passed).map(describeFailure));
      }
    };
    return el(
      "div",
      { class: "exercise" },
      el("h3", {}, translate("Exercise")),
      el("p", {}, exercise.task),
      playground.element,
      playground.ready
        ? el(
            "div",
            { class: "row" },
            btn(translate("Check my code"), check, { class: "primary" }),
            btn(translate("Hint"), () => say(false, exercise.hint)),
            btn(translate("Show the solution"), () =>
              playground.setCode(exercise.solution)
            ),
            btn(translate("Start again"), () => playground.setCode(exercise.start))
          )
        : null,
      verdict
    );
  }

  _renderQuiz(lesson) {
    const verdict = el("div", { class: "verdict", role: "status" });
    const buttons = lesson.quiz.options.map((option) =>
      btn(option.text, () => {
        for (const other of buttons)
          other.ariaPressed = String(other === chosen(option));
        if (option.correct) this._markDone(lesson);
        verdict.replaceChildren(
          el("p", { class: option.correct ? "pass" : "" }, option.why)
        );
      })
    );
    const chosen = (option) => buttons[lesson.quiz.options.indexOf(option)];
    return el(
      "div",
      { class: "exercise" },
      el("h3", {}, translate("Check yourself")),
      el("p", {}, lesson.quiz.question),
      el("div", { class: "row" }, ...buttons),
      verdict
    );
  }

  _renderReference() {
    const results = el("div", {});
    const draw = () => {
      const words = this.query.toLowerCase().split(/\s+/).filter(Boolean);
      const found = FEATURES.filter((feature) => {
        const text = `${feature.tag} ${feature.name} ${feature.what}`.toLowerCase();
        return words.every((word) => text.includes(word));
      });
      results.replaceChildren(
        ...FEATURE_GROUPS.flatMap((group) => {
          const members = found.filter((feature) => feature.group === group);
          return members.length
            ? [el("h3", {}, group), ...members.map((f) => this._renderFeature(f))]
            : [];
        }),
        ...(found.length
          ? []
          : [el("p", {}, translate("No feature matches. Try another word."))])
      );
    };
    const search = el("input", {
      type: "search",
      placeholder: translate("Search, for example: figures"),
      ariaLabel: translate("Search the features"),
      value: this.query,
    });
    search.addEventListener("input", () => {
      this.query = search.value;
      draw();
    });
    for (const type of ["keydown", "keyup", "copy", "cut", "paste"]) {
      search.addEventListener(type, (event) => event.stopPropagation());
    }
    draw();
    return [
      el("h2", {}, translate("Feature reference")),
      el(
        "p",
        { class: "soft" },
        translate(
          "The features a Latin type designer meets most often. “On” means that programs normally apply it without being asked."
        )
      ),
      search,
      results,
      el("h3", {}, translate("Read further")),
      ...FURTHER_READING.map((item) =>
        el(
          "div",
          { class: "feature" },
          el(
            "a",
            { href: item.url, target: "_blank", rel: "noopener noreferrer" },
            item.title
          ),
          el("div", { class: "soft" }, item.by),
          item.why
        )
      ),
    ];
  }

  _renderFeature(feature) {
    return el(
      "div",
      { class: "feature" },
      el("b", {}, el("code", {}, feature.tag), ` ${feature.name}`),
      el(
        "div",
        {},
        `${feature.what} ${feature.on ? translate("On.") : translate("Off until chosen.")}`
      ),
      el("pre", {}, el("code", {}, feature.code)),
      feature.suffix
        ? el(
            "div",
            { class: "soft" },
            translate("Glyph name for the generator: %0", feature.suffix)
          )
        : null,
      feature.css
        ? el("div", { class: "soft" }, translate("On the web: %0", feature.css))
        : null,
      el(
        "div",
        { class: "row" },
        btn(translate("Lesson"), () => this.open("lesson", feature.lesson))
      )
    );
  }

  _renderMyFont() {
    this.myFontBox = el(
      "div",
      {},
      el("p", { class: "soft" }, translate("Reading the font…"))
    );
    this._refreshMyFont();
    return [
      el("h2", {}, translate("Features in my font")),
      this.myFontBox,
      el(
        "div",
        { class: "row" },
        btn(translate("Look again"), () => this._refreshMyFont()),
        btn(translate("Open the feature code"), () =>
          this._openFontInfo(FEATURE_CODE_PAGE)
        )
      ),
    ];
  }

  async _refreshMyFont() {
    const box = this.myFontBox;
    const { fontController } = this.editorController;
    try {
      await fontController.ensureInitialized;
      const [inFont, { text }] = await Promise.all([
        this._tagsInFont(),
        fontController.getFeatures(),
      ]);
      const promised = promisedFeatures(Object.keys(fontController.glyphMap));
      const waiting = [...promised].filter(([tag]) => !inFont.has(tag));
      let problems = [];
      if (this.lab && text.trim()) {
        const font = await readOpenFont(this.editorController, this.core);
        const { messages } = await this.lab.compile(font, text);
        problems = messages.map((message) => explainMessage(message, text));
      }
      if (box !== this.myFontBox) return;
      const row = (tag, detail) => {
        const known = describeTag(tag);
        return el(
          "div",
          { class: "feature" },
          el("b", {}, el("code", {}, tag), ` ${known?.name || ""}`),
          detail ? el("div", {}, detail) : null,
          el(
            "div",
            { class: "row" },
            inFont.has(tag) && !DEFAULT_ON.has(tag)
              ? btn(translate("Switch on in the editor"), () =>
                  this._tryFeature(tag, "")
                )
              : null,
            known
              ? btn(translate("Lesson"), () => this.open("lesson", known.lesson))
              : null
          )
        );
      };
      box.replaceChildren(
        ...problems.map((problem) =>
          el(
            "p",
            { class: problem.isError ? "problem" : "problem warning" },
            el("b", {}, translate("Line %0: %1", problem.line, problem.text)),
            ` ${problem.hint}`
          )
        ),
        el("h3", {}, translate("Working now")),
        ...(inFont.size
          ? [...inFont].sort().map((tag) => row(tag))
          : [
              el(
                "p",
                {},
                translate(
                  "Your font has no features in its code yet. Kerning and accents that you made with the tools are added when you export."
                )
              ),
            ]),
        el("h3", {}, translate("Drawn, but not switched on")),
        ...(waiting.length
          ? [
              el(
                "p",
                { class: "soft" },
                translate(
                  "These glyphs have the right names, but no feature uses them. Open the feature code and press “Generate from glyph names”."
                )
              ),
              ...waiting.map(([tag, names]) =>
                row(
                  tag,
                  `${names.slice(0, 6).join(", ")}${
                    names.length > 6 ? translate(" and %0 more", names.length - 6) : ""
                  }`
                )
              ),
            ]
          : [
              el(
                "p",
                {},
                translate(
                  "No forgotten glyphs. When you draw one with a name such as a.sc or f_i, it shows up here."
                )
              ),
            ])
      );
    } catch (error) {
      console.error("OpenType Features: could not read the font.", error);
      box.replaceChildren(
        el(
          "p",
          { class: "problem" },
          translate("The font could not be read. %0", error.message || error)
        )
      );
    }
  }
}

function describeTag(tag) {
  const [, family, number] = tag.match(/^(ss|cv)(\d\d)$/) || [];
  if (!family) return FEATURES.find((feature) => feature.tag === tag);
  return {
    ...FEATURES.find((feature) => feature.tag === `${family}01`),
    name: `${family === "ss" ? translate("Stylistic set") : translate("Character variant")} ${Number(number)}`,
  };
}

function describeFailure({ test, got, glyphs }) {
  const on = Object.entries(test.on)
    .filter(([, value]) => value)
    .map(([tag, value]) => (value > 1 ? `${tag} ${value}` : tag));
  const situation = `“${test.text}”${on.length ? translate(" with %0 on", on.join(translate(" and "))) : ""}${
    test.language ? translate(" in language %0", test.language) : ""
  }`;
  if (got.join(" ") !== test.expect.join(" ")) {
    return translate(
      "%0 should give %1. Yours gives %2.",
      situation,
      test.expect.join(" "),
      got.join(" ")
    );
  }
  const wrong = Object.entries(test.advances || {}).find(
    ([index, value]) => glyphs[index].xAdvance !== value
  );
  if (wrong) {
    const [index, value] = wrong;
    return translate(
      "%0: %1 should be %2 wide, and is %3.",
      situation,
      got[index],
      value,
      glyphs[index].xAdvance
    );
  }
  return translate(
    "%0: the glyphs are right, but not yet in the right place.",
    situation
  );
}

export function registerPanelClass() {
  if (!customElements.get("opentype-course-panel")) {
    customElements.define("opentype-course-panel", OpenTypeCoursePanel);
  }
}
