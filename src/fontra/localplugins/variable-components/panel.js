// panel.js — the Variable Components panel. The font only changes through
// font-edit.js, after a press on a button that says so, and with an Undo.

import { el as domEl } from "../_shared/dom.js";
import {
  LESSONS,
  changedLetter,
  countDone,
  exerciseLetters,
  findLesson,
  loadProgress,
  neighbours,
  nextLesson,
  saveProgress,
  workshopLetter,
} from "./course.js";
import { FURTHER_READING, UNITS, VIDEO, videoAt } from "./data/lessons.js";
import { checkLetter, checkPart, componentsOf, isPart } from "./font-check.js";
import { STROKE_NAME, addPractice, letterName, removePractice } from "./font-edit.js";
import { checkExercise, createLab, difference } from "./lab.js";
import { createStage, createWord } from "./stage.js";
import { AXIS_NAMES, LETTERS } from "./stroke.js";
import { STYLE } from "./style.js";
import { translate } from "./texts.js";

export const PANEL_ID = "variable-components";
const SCAN_LIMIT = 1000;
const SCAN_BATCH = 25;

const el = (tag, attributes, ...children) => domEl(tag, attributes, children);
const btn = (label, onclick, attributes = {}) =>
  el("button", { type: "button", onclick, ...attributes }, label);
const link = (label, href) =>
  el("a", { href, target: "_blank", rel: "noopener noreferrer" }, label);
const clock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export class VariableComponentsPanel extends HTMLElement {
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
    this.workshop = "o";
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
    if (!this.noticeBox) return;
    this.noticeBox.replaceChildren(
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
    const [kind, argument] = action.split(":");
    if (kind === "text") {
      this._showText(argument);
    } else if (kind === "fontinfo") {
      this._openFontInfo(argument);
    } else if (kind === "workshop") {
      this.workshop = argument;
      this.open("workshop");
    } else if (kind === "add") {
      this.addToFont();
    } else {
      this.open(kind);
    }
  }

  actionLabel(action) {
    const [kind, argument] = action.split(":");
    return {
      text: translate("Show in the editor"),
      fontinfo: translate("Open the font axes"),
      workshop: translate("Open %0 in the workshop", argument),
      add: translate("Put the practice stroke in my font"),
      myfont: translate("Check my font"),
    }[kind];
  }

  /** Set the text, and zoom out to all of it once it has been laid out. */
  _showText(text) {
    const editor = this.editorController;
    const { sceneSettings, sceneSettingsController } = editor.sceneController;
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

  _openFontInfo(page) {
    const url = new URL(globalThis.location);
    url.pathname = url.pathname.replace(/\/[^/]+\.html$/, "/fontinfo.html");
    url.hash = `#${page}`;
    globalThis.open(
      url.toString(),
      `fontra.fontinfo.${this.editorController.projectIdentifier || "font"}`
    );
  }

  /** Show something in one of the other learning panels. */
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

  // --- the open font ---------------------------------------------------------

  /** Add the practice stroke, and a letter of the workshop when one is given. */
  async addToFont(letter = null) {
    const { fontController } = this.editorController;
    if (fontController.readOnly) {
      this._say(
        translate(
          "This font cannot be changed here. Save it as a .fontra or .ufo font first."
        )
      );
      return;
    }
    if (this._busy) return;
    this._busy = true;
    try {
      const { added, existing, records } = await addPractice(fontController, letter);
      const name = letter ? letterName(letter.name) : STROKE_NAME;
      const show = btn(translate("Show in the editor"), () =>
        this._showText(`/${name}`)
      );
      if (!added.includes(name)) {
        this._say(
          translate("Your font already has %0, so I left it as it is.", name),
          show
        );
        return;
      }
      this._say(
        translate(
          "Added %0. %1Your own glyphs were not changed.",
          added.join(translate(" and ")),
          existing.length
            ? translate("It uses the %0 you already had. ", existing.join(", "))
            : ""
        ),
        show,
        btn(translate("Undo"), () => this._undoAdd(records))
      );
    } catch (error) {
      console.error("Variable Components: could not add the glyphs.", error);
      this._say(
        translate("The practice glyphs could not be added. %0", error.message || error)
      );
    } finally {
      this._busy = false;
    }
  }

  async _undoAdd(records) {
    const { fontController, sceneController } = this.editorController;
    try {
      const { sceneSettings } = sceneController;
      if (records.some(({ name }) => sceneSettings.text.includes(`/${name}`))) {
        sceneSettings.selectedGlyph = null;
        sceneSettings.text = "";
      }
      const { kept } = await removePractice(fontController, records);
      this._say(
        kept.length
          ? translate(
              "I kept %0, because you have changed or used it since.",
              kept.join(translate(" and "))
            )
          : translate("Taken out again. Your font is as it was.")
      );
    } catch (error) {
      console.error("Variable Components: could not undo.", error);
      this._say(translate("That could not be undone here. %0", error.message || error));
    }
  }

  // --- drawing ---------------------------------------------------------------

  render() {
    const tab = (view, label) =>
      btn(label, () => this.open(view), {
        ariaPressed: String(
          this.view === view || (view === "course" && this.view === "lesson")
        ),
      });
    this.noticeBox = el("div", { role: "status" });
    const body = {
      course: () => this._renderCourse(),
      lesson: () => this._renderLesson(findLesson(this.lessonId)),
      workshop: () => this._renderWorkshop(),
      myfont: () => this._renderMyFont(),
    }[this.view]();
    this.wrap.replaceChildren(
      el(
        "div",
        { class: "tabs" },
        tab("course", translate("Course")),
        tab("workshop", translate("Workshop")),
        tab("myfont", translate("My font"))
      ),
      this.noticeBox,
      ...body.filter(Boolean)
    );
    this._drawNotice();
  }

  _noLab() {
    return el(
      "p",
      { class: "problem" },
      translate("The drawings to adjust need a newer version of the app.")
    );
  }

  _renderCourse() {
    const done = countDone(this.progress);
    const next = nextLesson(this.progress);
    return [
      el("h2", {}, translate("Variable Components")),
      el(
        "p",
        { class: "soft" },
        translate(
          "Draw one stroke that you can adjust, and build a whole word from it."
        )
      ),
      this.lab ? createWord({ el, core: this.core, lab: this.lab }) : null,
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
              "You have done every lesson. Now find one movement in your own letters that deserves a part."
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
      el("h3", {}, translate("Where this comes from")),
      el(
        "p",
        { class: "item" },
        translate("The technique is shown in the video "),
        link(VIDEO.title, VIDEO.url),
        translate(
          " by %0. The lessons, drawings and exercises here were made for this course.",
          VIDEO.by
        )
      ),
      ...FURTHER_READING.map((item) =>
        el(
          "div",
          { class: "item" },
          link(item.title, item.url),
          el("div", {}, item.why)
        )
      ),
      el("h3", {}, translate("Go on from here")),
      el(
        "div",
        { class: "row" },
        btn(translate("Find the key parts of my font"), () =>
          this._openPanel(
            "sketch-to-release-panel",
            "sketch-to-release",
            translate("Sketch to Release"),
            (panel) => panel.open?.("parts")
          )
        ),
        btn(translate("Read about letter families"), () =>
          this._openPanel(
            "type-design-course-panel",
            "type-design-course",
            translate("Type Design School"),
            (panel) =>
              panel._setView?.({
                kind: "lesson",
                phaseId: "lowercase",
                lessonId: "lowercase.families",
              })
          )
        )
      ),
    ];
  }

  _renderLesson(lesson) {
    const { previous, next } = neighbours(lesson.id);
    return [
      el("p", { class: "soft" }, `${lesson.unit.title} · ${lesson.minutes} min`),
      el("h2", {}, lesson.title),
      el("p", {}, lesson.goal),
      ...lesson.ideas.map((text) => el("p", {}, text)),
      el(
        "p",
        { class: "soft" },
        link(
          translate("Watch this step in the video, from %0", clock(lesson.at)),
          videoAt(lesson.at)
        )
      ),
      el("h3", {}, translate("Try it")),
      el("p", { class: "soft" }, lesson.note),
      this._renderScene(lesson.scene),
      el("h3", {}, translate("Do it in your font")),
      el(
        "ol",
        {},
        ...lesson.howto.map(({ text, action }) =>
          el(
            "li",
            {},
            text,
            action
              ? el(
                  "div",
                  { class: "row" },
                  btn(this.actionLabel(action), () => this.perform(action))
                )
              : null
          )
        )
      ),
      lesson.exercise ? this._renderExercise(lesson) : this._renderQuiz(lesson),
      el("h3", {}, translate("Common mistakes")),
      el("ul", {}, ...lesson.mistakes.map((text) => el("li", {}, text))),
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

  _renderScene(scene) {
    if (!this.lab) return this._noLab();
    const tools = { el, btn, core: this.core, lab: this.lab };
    if (scene.word) return createWord({ ...tools, weight: scene.weight });
    const letter = changedLetter(scene.letter);
    const stage = createStage({
      ...tools,
      letter,
      axes: scene.axes,
      points: scene.points,
    });
    return el(
      "div",
      {},
      stage.element,
      scene.axes.length
        ? el(
            "div",
            { class: "row" },
            btn(translate("Reset"), () => stage.setLetter(letter))
          )
        : null
    );
  }

  _markDone(lesson) {
    this.progress.done[lesson.id] = true;
    this._save();
  }

  _renderExercise(lesson) {
    if (!this.lab) return this._noLab();
    const { exercise } = lesson;
    const { start, target } = exerciseLetters(exercise);
    const verdict = el("div", { class: "verdict", role: "status" });
    const say = (passed, text) =>
      verdict.replaceChildren(el("p", { class: passed ? "pass" : "" }, text));
    const stage = createStage({
      el,
      btn,
      core: this.core,
      lab: this.lab,
      letter: start,
      axes: exercise.axes,
      // When the joins are what counts, a grey shape would give it away.
      target: exercise.joins ? null : target,
      picked: Number(Object.keys(exercise.solution)[0]),
      onChange: () => verdict.replaceChildren(),
    });
    const check = () => {
      const { passed, largest, missed } = checkExercise(
        this.lab,
        stage.getLetter(),
        exercise,
        target
      );
      if (passed) {
        this._markDone(lesson);
        say(true, translate("Correct. This lesson is done."));
      } else if (missed) {
        say(false, translate("The joins fit, but the letter lost its thick side."));
      } else {
        say(
          false,
          exercise.joins
            ? translate(
                "Not yet. At one join the ends are still %0 units apart.",
                Math.round(largest)
              )
            : translate(
                "Not yet. The outline is still up to %0 units away.",
                Math.round(largest)
              )
        );
      }
    };
    return el(
      "div",
      { class: "exercise" },
      el("h3", {}, translate("Exercise")),
      el("p", {}, exercise.task),
      stage.element,
      el(
        "div",
        { class: "row" },
        btn(translate("Check"), check, { class: "primary" }),
        btn(translate("Hint"), () => say(false, exercise.hint)),
        btn(translate("Show the solution"), () => stage.setLetter(target)),
        btn(translate("Start again"), () => stage.setLetter(start))
      ),
      verdict
    );
  }

  _renderQuiz(lesson) {
    const verdict = el("div", { class: "verdict", role: "status" });
    const buttons = lesson.quiz.options.map((option, index) =>
      btn(option.text, () => {
        buttons.forEach((button, i) => (button.ariaPressed = String(i === index)));
        if (option.correct) this._markDone(lesson);
        verdict.replaceChildren(
          el("p", { class: option.correct ? "pass" : "" }, option.why)
        );
      })
    );
    return el(
      "div",
      { class: "exercise" },
      el("h3", {}, translate("Check yourself")),
      el("p", {}, lesson.quiz.question),
      el("div", { class: "row" }, ...buttons),
      verdict
    );
  }

  _renderWorkshop() {
    const heading = [
      el("h2", {}, translate("Workshop")),
      el(
        "p",
        { class: "soft" },
        translate(
          "Build the letters yourself. The strokes are in their places. You set their sliders. The grey shape is one good answer, not the only one."
        )
      ),
    ];
    if (!this.lab) return [...heading, this._noLab()];
    const name = this.workshop;
    const example = LETTERS[name];
    const { drafts } = this.progress;
    const tools = { el, btn, core: this.core, lab: this.lab };
    const status = el("p", { class: "soft", role: "status" });
    const word = el("div", {});
    const show = (letter) => {
      const distance = Math.round(difference(this.lab, letter, example));
      status.textContent =
        distance <= 6
          ? translate("This matches the grey shape.")
          : translate("Up to %0 units away from the grey shape.", distance);
      word.replaceChildren(
        createWord({
          ...tools,
          letters: Object.fromEntries(
            Object.keys(drafts).map((key) => [key, workshopLetter(key, drafts[key])])
          ),
        })
      );
    };
    const stage = createStage({
      ...tools,
      letter: workshopLetter(name, drafts[name]),
      axes: AXIS_NAMES,
      target: example,
      onChange: (letter) => {
        drafts[name] = letter.strokes.map((placed) => ({ ...placed.set }));
        this._save();
        show(letter);
      },
    });
    show(stage.getLetter());
    return [
      ...heading,
      el(
        "div",
        { class: "row" },
        ...Object.keys(LETTERS).map((key) =>
          btn(
            key,
            () => {
              this.workshop = key;
              this.render();
            },
            {
              ariaPressed: String(key === name),
              ariaLabel: translate("Letter %0", key),
            }
          )
        )
      ),
      stage.element,
      status,
      el(
        "div",
        { class: "row" },
        btn(translate("Show the example"), () => stage.setLetter(example)),
        btn(translate("Start again"), () => stage.setLetter(workshopLetter(name))),
        btn(translate("Put this letter in my font"), () =>
          this.addToFont({ name, letter: stage.getLetter() })
        )
      ),
      el(
        "p",
        { class: "soft" },
        translate(
          "This adds two new glyphs, %0 and %1. Your own %2 stays as it is.",
          STROKE_NAME,
          letterName(name),
          name
        )
      ),
      el("h3", {}, translate("Your word so far")),
      el(
        "p",
        { class: "soft" },
        translate("Letters you have not touched show the example.")
      ),
      word,
    ];
  }

  // --- my font ---------------------------------------------------------------

  _renderMyFont() {
    this.glyphBox = el(
      "div",
      {},
      el("p", { class: "soft" }, translate("Reading the glyph…"))
    );
    this.scanBox = el("div", {});
    this._refreshMyFont();
    return [
      el("h2", {}, translate("Parts in my font")),
      this.glyphBox,
      el(
        "div",
        { class: "row" },
        btn(translate("Look again"), () => this._refreshMyFont()),
        btn(translate("Find all adjustable parts"), () => this._scan())
      ),
      this.scanBox,
    ];
  }

  async _loadParts(glyph) {
    const { fontController } = this.editorController;
    const names = [...new Set(componentsOf(glyph).map(({ name }) => name))];
    return Object.fromEntries(
      await Promise.all(
        names.map(async (name) => [
          name,
          (await fontController.getGlyph(name))?.glyph ?? null,
        ])
      )
    );
  }

  _renderRemarks(title, remarks, detail = null) {
    return el(
      "div",
      { class: "glyph" },
      el("b", {}, title),
      detail ? el("div", { class: "soft" }, detail) : null,
      ...(remarks.length
        ? remarks.map(({ level, text }) =>
            el("p", { class: `problem ${level === "look" ? "look" : ""}` }, text)
          )
        : [el("p", { class: "problem fine" }, translate("No problems found."))])
    );
  }

  /** The glyph that is being edited, and the parts it is made of. */
  async _refreshMyFont() {
    const box = this.glyphBox;
    const { fontController, sceneController } = this.editorController;
    try {
      await fontController.ensureInitialized;
      const name = sceneController.sceneSettings.selectedGlyphName;
      const glyph = name ? (await fontController.getGlyph(name))?.glyph : null;
      if (!glyph) {
        box.replaceChildren(
          el(
            "p",
            {},
            translate("Select a glyph in the editor, then press “Look again”.")
          )
        );
        return;
      }
      const parts = await this._loadParts(glyph);
      const fontAxes = fontController.fontAxesSourceSpace.map((axis) => axis.name);
      if (box !== this.glyphBox) return;
      const adjustable = Object.entries(parts).filter(([, part]) => isPart(part));
      const about = isPart(glyph)
        ? translate(
            "An adjustable part with %0.",
            glyph.axes.map((axis) => axis.name).join(", ")
          )
        : adjustable.length
          ? translate("Built with %0.", adjustable.map(([part]) => part).join(", "))
          : translate(
              "This glyph has no axes of its own and uses no adjustable parts."
            );
      const remarks = [
        ...(isPart(glyph) ? checkPart(glyph) : []),
        ...checkLetter(glyph, parts, fontAxes),
      ].filter(
        (remark, index, all) =>
          all.findIndex(({ text }) => text === remark.text) === index
      );
      box.replaceChildren(
        this._renderRemarks(name, remarks, about),
        ...adjustable.map(([part, partGlyph]) =>
          this._renderRemarks(
            part,
            checkPart(partGlyph),
            translate("Part of this glyph")
          )
        )
      );
    } catch (error) {
      console.error("Variable Components: could not read the glyph.", error);
      box.replaceChildren(
        el(
          "p",
          { class: "problem" },
          translate("The glyph could not be read. %0", error.message || error)
        )
      );
    }
  }

  /** Every glyph with axes of its own, in the whole font. */
  async _scan() {
    const box = this.scanBox;
    const run = (this._scanRun = (this._scanRun || 0) + 1);
    const stale = () => run !== this._scanRun || box !== this.scanBox;
    const { fontController } = this.editorController;
    try {
      const all = Object.keys(fontController.glyphMap).sort();
      const names = all.slice(0, SCAN_LIMIT);
      const found = [];
      for (let i = 0; i < names.length; i += SCAN_BATCH) {
        box.replaceChildren(
          el(
            "p",
            { class: "soft" },
            translate("Reading glyph %0 of %1…", i + 1, names.length)
          )
        );
        const glyphs = await Promise.all(
          names.slice(i, i + SCAN_BATCH).map((name) => fontController.getGlyph(name))
        );
        if (stale()) return;
        found.push(...glyphs.map((g) => g?.glyph).filter(isPart));
      }
      const users = await Promise.all(
        found.map((glyph) => fontController.findGlyphsThatUseGlyph(glyph.name))
      );
      if (stale()) return;
      box.replaceChildren(
        el("h3", {}, translate("Adjustable parts: %0", found.length)),
        found.length
          ? ""
          : el(
              "p",
              {},
              translate(
                "None yet. The lesson “Draw it thin and simple” starts your first one."
              )
            ),
        ...found.map((glyph, index) =>
          this._renderRemarks(
            glyph.name,
            checkPart(glyph),
            users[index].length
              ? translate(
                  "Used by %0%1",
                  users[index].slice(0, 12).join(", "),
                  users[index].length > 12
                    ? translate(" and %0 more", users[index].length - 12)
                    : ""
                )
              : translate("Not used by any glyph yet")
          )
        ),
        all.length > names.length
          ? el(
              "p",
              { class: "soft" },
              translate(
                "This looked at the first %0 of %1 glyphs.",
                names.length,
                all.length
              )
            )
          : ""
      );
    } catch (error) {
      if (stale()) return;
      console.error("Variable Components: could not read the font.", error);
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

export function registerPanelClass() {
  if (!customElements.get("variable-components-panel")) {
    customElements.define("variable-components-panel", VariableComponentsPanel);
  }
}
