// panel.js — the Type Revival panel: the course, the light table and the
// revival file. The font only changes through font-edit.js, after a press on a
// button that says so, and with an Undo.

import { el as domEl } from "../_shared/dom.js";
import { takeSnapshot } from "../sketch-to-release/snapshot.js";
import { LightTable } from "./bench.js";
import {
  LESSONS,
  countDone,
  findLesson,
  loadProgress,
  neighbours,
  nextLesson,
  saveProgress,
} from "./course.js";
import { SOURCES, UNITS } from "./data/lessons.js";
import { FIELDS, LETTERS, checkFont, fileAsText } from "./file.js";
import { canPlaceImages, placeLetters, undoPlacing } from "./font-edit.js";
import { L, makeTranslate } from "./i18n.js";
import { makeLibrary } from "./picture.js";
import { createExercise, createScene } from "./scenes.js";
import { STYLE } from "./style.js";

export const PANEL_ID = "type-revival";
export const TITLE = L("Type Revival", "Revival");

const SKETCH = {
  id: "sketch-to-release",
  title: L("Sketch to Release", "Du croquis à la police"),
};
const OPENTYPE = {
  id: "opentype-course",
  title: L("OpenType Features", "Fonctions OpenType"),
};

const ACTION_LABELS = {
  table: L("Open the light table", "Ouvrir la table lumineuse"),
  images: L("Open the Images page", "Ouvrir la page Images"),
  file: L("Open the revival file", "Ouvrir le dossier"),
  text: L("Show in the editor", "Afficher dans l'éditeur"),
  fontinfo: L("Open Font Info", "Ouvrir les informations de police"),
  stage: L(
    "Open this stage in Sketch to Release",
    "Ouvrir cette étape dans « Du croquis à la police »"
  ),
  parts: L("Find the key parts", "Trouver les formes clés"),
  opentype: L("Open the feature lesson", "Ouvrir la leçon sur les fonctions"),
  panel: L("Open the panel", "Ouvrir le panneau"),
};

const el = (tag, attributes, ...children) => domEl(tag, attributes, children);
const btn = (label, onclick, attributes = {}) =>
  el("button", { type: "button", onclick, ...attributes }, label);
const link = (label, href) =>
  el("a", { href, target: "_blank", rel: "noopener noreferrer" }, label);

export class TypeRevivalPanel extends HTMLElement {
  constructor(editorController, pluginPath, core) {
    super();
    this.identifier = PANEL_ID;
    this.iconPath = `${pluginPath}/icon.svg`;
    this.editorController = editorController;
    this.core = core;
    this.tr = makeTranslate(
      core?.localization?.languageController?.model?.language ||
        document.documentElement.lang
    );
    this.tools = { el, btn, tr: this.tr, page: makeLibrary(pluginPath) };
    try {
      this.storage = globalThis.localStorage || null;
    } catch {
      this.storage = null;
    }
    this.progress = loadProgress(this.storage);
    this.view = "course";
    this.lessonId = null;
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
    if (!on) return;
    if (this.view === "file") this._refreshChecks();
    if (this.view === "table") this.table.draw();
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
      this._say(
        L(
          "Your progress could not be saved in this browser.",
          "Votre progression n'a pas pu être enregistrée dans ce navigateur."
        )
      );
    }
  }

  /** The notes for the open font. */
  get file() {
    const id = this.editorController.projectIdentifier || "font";
    return (this.progress.files[id] ??= {});
  }

  _say(message, values = [], buttons = []) {
    this.notice = message ? { message: this.tr(message, ...values), buttons } : null;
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
              el(
                "div",
                { class: "row" },
                ...this.notice.buttons,
                btn("OK", () => this._say(null))
              )
            ),
          ]
        : [])
    );
  }

  // --- actions: "kind:argument", as written in the lessons -------------------

  perform(action) {
    const split = action.indexOf(":");
    const kind = split < 0 ? action : action.slice(0, split);
    const argument = split < 0 ? "" : action.slice(split + 1);
    this._say(null);
    if (kind === "text") {
      this._showText(argument);
    } else if (kind === "fontinfo") {
      this._openPage("fontinfo", `#${argument}`);
    } else if (kind === "images") {
      this._openPage("images");
    } else if (kind === "stage") {
      this._openCourse(SKETCH, (panel) => panel.open("stage", argument));
    } else if (kind === "parts") {
      this._openCourse(SKETCH, (panel) => panel.open("parts"));
    } else if (kind === "opentype") {
      this._openCourse(OPENTYPE, (panel) => panel.openLesson(argument));
    } else if (kind === "panel") {
      this._showPanel(argument);
    } else {
      this.open(kind);
    }
  }

  _actionButton(action) {
    return btn(this.tr(ACTION_LABELS[action.split(":")[0]]), () =>
      this.perform(action)
    );
  }

  /** Set the text, and zoom to all of it once it has been laid out. */
  _showText(text) {
    const { sceneSettings, sceneSettingsController } =
      this.editorController.sceneController;
    if (sceneSettings.text === text) {
      this._zoomToText();
      return;
    }
    const zoom = () => {
      sceneSettingsController.removeKeyListener("positionedLines", zoom);
      this._zoomToText();
    };
    sceneSettings.selectedGlyph = null;
    sceneSettingsController.addKeyListener("positionedLines", zoom);
    sceneSettings.text = text;
  }

  /** The editor's own zoomFit() looks at outlines, and here glyphs can be empty. */
  _zoomToText() {
    const editor = this.editorController;
    const glyphs = editor.sceneController.sceneSettings.positionedLines.flatMap(
      (line) => line.glyphs
    );
    if (!glyphs.length) return;
    const upm = editor.fontController.unitsPerEm || 1000;
    editor.animateToViewBox({
      xMin: Math.min(...glyphs.map(({ x }) => x)) - upm * 0.2,
      xMax: Math.max(...glyphs.map(({ x, glyph }) => x + glyph.xAdvance)) + upm * 0.2,
      yMin: Math.min(...glyphs.map(({ y }) => y)) - upm * 0.4,
      yMax: Math.max(...glyphs.map(({ y }) => y)) + upm,
    });
  }

  /** Another page of the app, for the same font. */
  _openPage(name, hash = "") {
    const url = new URL(globalThis.location);
    url.pathname = url.pathname.replace(/\/[^/]+\.html$/, `/${name}.html`);
    url.hash = hash;
    globalThis.open(
      url.toString(),
      `fontra.${name}.${this.editorController.projectIdentifier || "font"}`
    );
  }

  /** Show something in one of the other learning panels, when its plug-in is on. */
  _openCourse({ id, title }, go) {
    const panel = document.querySelector(`${id}-panel`);
    if (!panel) {
      this._say(
        L(
          "Turn on the %0 plug-in to open this.",
          "Activez le module %0 pour ouvrir ceci."
        ),
        [this.tr(title)]
      );
      return;
    }
    go(panel);
    this._showPanel(id);
  }

  _showPanel(id) {
    // toggleSidebar() closes a panel that is already open.
    const tab = document.querySelector(`.sidebar-tab[data-sidebar-name="${id}"]`);
    if (!tab?.classList.contains("selected")) {
      this.editorController.toggleSidebar(id, true);
    }
  }

  // --- the open font ---------------------------------------------------------

  /** The x-height of the font's default source, or half of the em. */
  _xHeight() {
    const { fontController } = this.editorController;
    const source = fontController.sources?.[fontController.defaultSourceIdentifier];
    const value = source?.lineMetricsHorizontalLayout?.xHeight?.value;
    return value > 0 ? value : (fontController.unitsPerEm || 1000) / 2;
  }

  async _place(items) {
    const editor = this.editorController;
    if (!canPlaceImages(editor.fontController)) {
      this._say(
        L(
          "This font cannot hold pictures. Save it as a .fontra font first, and open that one.",
          "Cette police ne peut pas contenir d'images. Enregistrez-la d'abord au format .fontra, puis ouvrez cette copie."
        )
      );
      return;
    }
    if (this._busy) return;
    this._busy = true;
    try {
      const { placed, failed, shared, records } = await placeLetters(
        editor,
        this.core,
        items,
        (index, count) =>
          this._say(
            L("Placing letter %0 of %1…", "Placement de la lettre %0 sur %1…"),
            [index + 1, count]
          )
      );
      editor.visualizationLayersSettings.model["fontra.background-image"] = true;
      // So that a drag moves the points and not the picture.
      editor.sceneController.sceneSettings.backgroundImagesAreLocked = true;
      if (placed.length)
        this._showText(placed.map((char) => (char === "/" ? "//" : char)).join(""));
      const { tr } = this;
      const message = [
        placed.length
          ? tr(
              L(
                "Placed: %0. Double-click a letter in the editor and draw over it.",
                "Placé : %0. Double-cliquez sur une lettre dans l'éditeur et dessinez par-dessus."
              ),
              placed.join(" ")
            )
          : "",
        shared.length
          ? tr(
              L(
                "Left out: %0. In this font, these share a glyph with their capital.",
                "Laissé de côté : %0. Dans cette police, ces lettres partagent le glyphe de leur capitale."
              ),
              shared.join(" ")
            )
          : "",
        failed.length
          ? tr(
              L(
                "Not changed, because the glyph is locked: %0.",
                "Non modifié, car le glyphe est verrouillé : %0."
              ),
              failed.join(" ")
            )
          : "",
      ];
      this._say(
        message.filter(Boolean).join(" "),
        [],
        placed.length
          ? [btn(tr(L("Undo", "Annuler le placement")), () => this._undoPlace(records))]
          : []
      );
    } catch (error) {
      console.error("Type Revival: could not place the letters.", error);
      this._say(
        L(
          "The letters could not be placed. %0",
          "Les lettres n'ont pas pu être placées. %0"
        ),
        [error.message || error]
      );
    } finally {
      this._busy = false;
    }
  }

  async _undoPlace(records) {
    if (this._busy) return;
    this._busy = true;
    try {
      // Leave the glyphs first: one of them may go away.
      const { sceneSettings } = this.editorController.sceneController;
      sceneSettings.selectedGlyph = null;
      if (records.some(({ created }) => created)) sceneSettings.text = "";
      const { kept } = await undoPlacing(this.editorController, records);
      if (kept.length) {
        this._say(
          L(
            "Undone, except for %0. You have worked on it since.",
            "Annulé, sauf pour %0 : vous y avez travaillé depuis."
          ),
          [kept.join(", ")]
        );
      } else {
        this._say(
          L(
            "Taken out again. Your font is as it was.",
            "Images retirées. Votre police est comme avant."
          )
        );
      }
    } catch (error) {
      console.error("Type Revival: could not undo.", error);
      this._say(
        L("That could not be undone here. %0", "Impossible d'annuler ici. %0"),
        [error.message || error]
      );
    } finally {
      this._busy = false;
    }
  }

  // --- drawing ---------------------------------------------------------------

  render() {
    const { tr } = this;
    const tab = (view, label) =>
      btn(tr(label), () => this.open(view), {
        ariaPressed: String(
          this.view === view || (view === "course" && this.view === "lesson")
        ),
      });
    this.noticeBox = el("div", { role: "status", class: "notices" });
    const body = {
      course: () => this._renderCourse(),
      lesson: () => this._renderLesson(findLesson(this.lessonId)),
      table: () => this._renderTable(),
      file: () => this._renderFile(),
    }[this.view]();
    this.wrap.replaceChildren(
      el(
        "div",
        { class: "tabs" },
        tab("course", L("Course", "Cours")),
        tab("table", L("Light table", "Table lumineuse")),
        tab("file", L("Revival file", "Dossier"))
      ),
      this.noticeBox,
      ...body.filter(Boolean)
    );
    this._drawNotice();
  }

  _renderCourse() {
    const { tr } = this;
    const done = countDone(this.progress);
    const next = nextLesson(this.progress);
    const hasStarted = done || this.progress.last;
    return [
      el("h2", {}, tr(TITLE)),
      el(
        "p",
        { class: "soft" },
        tr(
          L(
            "Bring an old typeface back: from a scanned page to a font you can release.",
            "Faire revivre un caractère ancien : de la page scannée à la police prête à publier."
          )
        )
      ),
      createScene(this.tools, { kind: "sheet", which: "first" }),
      el(
        "div",
        { class: "bar" },
        el("i", { style: `width:${(done / LESSONS.length) * 100}%` })
      ),
      el(
        "p",
        { class: "soft" },
        tr(
          L("%0 of %1 lessons done", "%0 leçons terminées sur %1"),
          done,
          LESSONS.length
        )
      ),
      next
        ? btn(
            tr(
              hasStarted
                ? L("Continue: %0", "Continuer : %0")
                : L("Start: %0", "Commencer : %0"),
              tr(next.title)
            ),
            () => this.open("lesson", next.id),
            { class: "primary" }
          )
        : el(
            "p",
            {},
            tr(
              L(
                "You have done every lesson. The light table is yours now.",
                "Vous avez terminé toutes les leçons. La table lumineuse est à vous."
              )
            )
          ),
      ...UNITS.flatMap((unit) => [
        el("h3", {}, tr(unit.title)),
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
              tr(lesson.title),
              el("small", {}, `${lesson.minutes} min · ${tr(lesson.goal)}`)
            )
          )
        ),
      ]),
      el("h3", {}, tr(L("Where this comes from", "Sources"))),
      el(
        "p",
        { class: "item" },
        tr(
          L(
            "The text and exercises were made for this course, after reading these. The two pages of Caslon's types are in the public domain.",
            "Les textes et les exercices ont été écrits pour ce cours, d'après ces lectures. Les deux pages de caractères de Caslon sont dans le domaine public."
          )
        )
      ),
      ...Object.values(SOURCES).map(({ title, url, why }) =>
        el("div", { class: "item" }, link(title, url), el("div", {}, tr(why)))
      ),
    ];
  }

  _renderLesson(lesson) {
    const { tr } = this;
    const { previous, next } = neighbours(lesson.id);
    return [
      el("p", { class: "soft" }, `${tr(lesson.unit.title)} · ${lesson.minutes} min`),
      el("h2", {}, tr(lesson.title)),
      el("p", {}, tr(lesson.goal)),
      ...lesson.ideas.map((text) => el("p", {}, tr(text))),
      lesson.scene ? el("h3", {}, tr(L("Look closely", "À la loupe"))) : null,
      lesson.note ? el("p", { class: "soft" }, tr(lesson.note)) : null,
      lesson.scene ? createScene(this.tools, lesson.scene) : null,
      el("h3", {}, tr(L("Do it in your font", "Dans votre police"))),
      el(
        "ol",
        {},
        ...lesson.howto.map(({ text, action }) =>
          el(
            "li",
            {},
            tr(text),
            action ? el("div", { class: "row" }, this._actionButton(action)) : null
          )
        )
      ),
      this._renderQuestion(lesson),
      el("h3", {}, tr(L("Common mistakes", "Erreurs fréquentes"))),
      el("ul", {}, ...lesson.mistakes.map((text) => el("li", {}, tr(text)))),
      el("h3", {}, tr(L("Read more", "Pour aller plus loin"))),
      el(
        "ul",
        { class: "soft" },
        ...lesson.basedOn.map((id) =>
          el("li", {}, link(SOURCES[id].title, SOURCES[id].url))
        )
      ),
      el(
        "div",
        { class: "row", style: "margin-top:1.6em" },
        previous
          ? btn(tr(L("← Previous", "← Précédente")), () =>
              this.open("lesson", previous.id)
            )
          : null,
        btn(tr(L("All lessons", "Toutes les leçons")), () => this.open("course")),
        next
          ? btn(
              tr(L("Next lesson →", "Leçon suivante →")),
              () => this.open("lesson", next.id),
              {
                class: "primary",
              }
            )
          : null
      ),
    ];
  }

  _renderQuestion(lesson) {
    const { tr } = this;
    const verdict = el("div", { class: "verdict", role: "status" });
    const say = (passed, text, ...values) => {
      if (passed) {
        this.progress.done[lesson.id] = true;
        this._save();
      }
      verdict.replaceChildren(
        el("p", { class: passed ? "pass" : "" }, tr(text, ...values))
      );
    };
    if (lesson.exercise) {
      return el(
        "div",
        { class: "exercise" },
        el("h3", {}, tr(L("Exercise", "Exercice"))),
        el("p", {}, tr(lesson.exercise.task)),
        createExercise(this.tools, lesson.exercise, {
          say,
          clear: () => verdict.replaceChildren(),
        }),
        verdict
      );
    }
    const buttons = lesson.quiz.options.map((option, index) =>
      btn(tr(option.text), () => {
        buttons.forEach((button, i) => (button.ariaPressed = String(i === index)));
        say(!!option.correct, option.why);
      })
    );
    return el(
      "div",
      { class: "exercise" },
      el("h3", {}, tr(L("Check yourself", "Vérifiez vos acquis"))),
      el("p", {}, tr(lesson.quiz.question)),
      el("div", { class: "row" }, ...buttons),
      verdict
    );
  }

  _renderTable() {
    const { tr } = this;
    this.table ??= new LightTable(
      { ...this.tools, say: (message) => this._say(message) },
      { getXHeight: () => this._xHeight(), place: (items) => this._place(items) }
    );
    this.table.draw();
    return [
      el("h2", {}, tr(L("Light table", "Table lumineuse"))),
      el(
        "p",
        { class: "soft" },
        tr(
          L(
            "Put the letters of an old page behind your own glyphs, all at the right size.",
            "Placez les lettres d'une page ancienne derrière vos glyphes, toutes à la bonne taille."
          )
        )
      ),
      this.table.element,
      el(
        "p",
        { class: "soft" },
        tr(
          L(
            "Letters that touch, a dark photo or a sketch? Crop them by hand in Font › Images. It keeps the whole scan in the font.",
            "Des lettres qui se touchent, une photo sombre ou un croquis ? Recadrez-les à la main dans Police › Images. L'image entière reste dans la police."
          )
        )
      ),
      el("div", { class: "row" }, this._actionButton("images")),
    ];
  }

  _renderFile() {
    const { tr, file } = this;
    this.checkBox = el(
      "div",
      {},
      el("p", { class: "soft" }, tr(L("Reading the font…", "Lecture de la police…")))
    );
    this._refreshChecks();
    return [
      el("h2", {}, tr(L("Revival file", "Dossier de revival"))),
      el(
        "p",
        { class: "soft" },
        tr(
          L(
            "What you know about the source of this font. It stays on this computer. Save it as a text to keep it with the font.",
            "Ce que vous savez de la source de cette police. Tout reste sur cet ordinateur. Enregistrez le dossier en texte pour le garder avec la police."
          )
        )
      ),
      ...FIELDS.map(({ id, label, hint, long }) => {
        const input = el(long ? "textarea" : "input", {
          value: file[id] || "",
          placeholder: hint ? tr(hint) : "",
          oninput: () => {
            file[id] = input.value;
            this._save();
          },
          onchange: () => this._refreshChecks(),
        });
        return el("label", { class: "field" }, tr(label), input);
      }),
      el(
        "div",
        { class: "row" },
        btn(tr(L("Save as text", "Enregistrer en texte")), () => this._saveFile())
      ),
      el("h3", {}, tr(L("My revival so far", "Où en est mon revival"))),
      this.checkBox,
      el(
        "div",
        { class: "row" },
        btn(tr(L("Look again", "Actualiser")), () => this._refreshChecks()),
        this._actionButton("fontinfo:font-info-panel"),
        this._actionButton("parts")
      ),
    ];
  }

  async _refreshChecks() {
    const box = this.checkBox;
    const { fontController } = this.editorController;
    const { tr } = this;
    try {
      await fontController.ensureInitialized;
      const snapshot = await takeSnapshot(fontController, [...LETTERS]);
      if (box !== this.checkBox) return;
      this.familyName = snapshot.info.familyName;
      const marks = {
        pass: ["✓", L("Done", "Fait")],
        todo: ["○", L("To do", "À faire")],
        look: ["!", L("Look at this", "À vérifier")],
      };
      box.replaceChildren(
        ...checkFont(snapshot, this.file).map(({ status, label, message, values }) =>
          el(
            "div",
            { class: `check ${status}` },
            el(
              "span",
              { class: "mark", role: "img", ariaLabel: tr(marks[status][1]) },
              marks[status][0]
            ),
            el("div", {}, el("b", {}, tr(label)), tr(message, ...values))
          )
        )
      );
    } catch (error) {
      console.error("Type Revival: could not read the font.", error);
      box.replaceChildren(
        el(
          "p",
          { class: "problem" },
          tr(
            L("The font could not be read. %0", "La police n'a pas pu être lue. %0"),
            error.message || error
          )
        )
      );
    }
  }

  _saveFile() {
    const text = fileAsText(this.tr, this.file, this.familyName);
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    el("a", {
      href: url,
      download: this.tr(L("revival-file.md", "dossier-revival.md")),
    }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}

export function registerPanelClass() {
  if (!customElements.get("type-revival-panel")) {
    customElements.define("type-revival-panel", TypeRevivalPanel);
  }
}
