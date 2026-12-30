// panel-feature-builder — OpenType features without writing code: choose what the font
// should do, see it on your own letters, and add it.
//
// The features themselves are in feature-recipes.js. This panel changes the font in two
// places: writeCode() writes the feature code, and makeGlyphs() makes first versions of
// missing glyphs. What it can't read back, it leaves to the Feature Code panel.

import * as glyphSvg from "@fontra/core/glyph-svg.js";
import {
  explainStatement,
  findFeatureBlocks,
  getFeatureTags,
  removeFeature,
  setFeature,
} from "@fontra/core/feature-text.js";
import * as html from "@fontra/core/html-utils.js";
import { translate, translatePlural } from "@fontra/core/localization.js";
import { features as featureTags } from "@fontra/core/opentype-tags.js";
import * as shaperControllerModule from "@fontra/core/shaper-controller.js";
import * as shaperModule from "@fontra/core/shaper.js";
import { scheduleCalls } from "@fontra/core/utils.ts";
import { openCourseLesson, openPanel } from "./feature-course.js";
// The course has a practice font, and a way to try code without changing the font.
// They work here whether that plug-in is on or off.
import { createLab, DEMO_FONT, drawLine, readOpenFont } from "./feature-lab.js";
import {
  getPicture,
  getRecipes,
  getRecipeState,
  getRuleKey,
  getSampleText,
  getStatements,
  isComplete,
  readTypedGlyphs,
  suggestGlyphName,
  writeRecipe,
} from "./feature-recipes.js";
import { canStart, makeStarterGlyph } from "./feature-starters.js";
import Panel from "./panel.js";

const CODE_PANEL = "feature-code";
const GLYPH_NAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
const core = { glyphSvg };
const h = html.createDomElement;

const button = (label, onclick, attributes = {}) =>
  html.button({ type: "button", onclick, ...attributes }, [label]);

const listSome = (names, limit = 8) =>
  names.length > limit ? `${names.slice(0, limit).join(", ")}…` : names.join(", ");

export default class FeatureBuilderPanel extends Panel {
  identifier = "feature-builder";
  iconPath = "/images/panel-feature-builder.svg";

  static styles = `
    .builder { display: flex; flex-direction: column; gap: 0.9em; line-height: 1.4; }
    .title { font-weight: 600; }
    h2 { font-size: 1.15em; font-weight: 600; margin: 0; }
    h3 { font-size: 1em; font-weight: 600; margin: 0.4em 0 0; }
    p { margin: 0; }
    .muted { color: var(--ui-muted-color); }
    .stack { display: flex; flex-direction: column; gap: 0.4em; }
    .line { display: flex; flex-wrap: wrap; gap: 0.4em; align-items: center; }

    button {
      font: inherit; color: inherit; cursor: pointer;
      border: 1px solid var(--ui-border-color); border-radius: var(--ui-radius-m);
      padding: 0.35em 0.7em; background-color: var(--ui-field-color);
    }
    button:hover { border-color: var(--ui-strong-border-color); }
    button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible {
      outline: 2px solid var(--accent-color); outline-offset: 1px;
    }
    button:disabled { opacity: 0.45; cursor: default; }
    button.main {
      color: var(--accent-foreground-color); background-color: var(--accent-color);
      border-color: transparent; font-weight: 600;
    }
    button.link {
      border: none; padding: 0; background: none; color: var(--accent-color);
      text-decoration: underline; text-underline-offset: 0.15em; text-align: left;
    }

    input[type="text"], select {
      font: inherit; color: inherit; box-sizing: border-box; min-width: 0; width: 100%;
      height: var(--ui-control-height); padding: 0.2em 0.5em;
      border: 1px solid var(--ui-border-color); border-radius: var(--ui-radius-s);
      background-color: var(--ui-field-color);
    }
    ::placeholder { color: var(--ui-muted-color); opacity: 1; }
    input[type="checkbox"] { accent-color: var(--accent-color); margin: 0; }

    .card {
      display: grid; grid-template-columns: 6.6em minmax(0, 1fr); gap: 0.2em 0.8em;
      align-items: center; width: 100%; padding: 0.5em; text-align: left;
      background-color: transparent;
    }
    .card:hover { background-color: var(--ui-hover-color); }
    .card b { font-weight: 600; display: block; }
    .card small { font-size: 0.9em; }
    .thumb { display: flex; align-items: center; gap: 0.2em; }
    .thumb > span { color: var(--ui-muted-color); }
    .thumb svg { width: 2.8em; height: 2em; flex: 1; min-width: 0; }

    /* The drawings of drawLine() */
    svg .line { fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; }
    svg .fill { fill: currentColor; }
    svg .line.swapped { stroke: var(--accent-color); }
    svg .fill.swapped { fill: var(--accent-color); }

    .pictures {
      display: grid; gap: 0.3em; padding: 0.6em 0.8em; border-radius: var(--ui-radius-m);
      background-color: var(--ui-sunken-color); border: 1px solid var(--ui-border-color);
    }
    .pictures svg { display: block; width: 100%; height: 4em; }
    .pictures small { color: var(--ui-muted-color); }

    .rules { display: grid; gap: 0.1em; max-height: 19em; overflow: hidden auto; }
    .rule {
      display: grid; grid-template-columns: auto 6.6em minmax(0, 1fr) auto;
      gap: 0.6em; align-items: center; padding: 0.2em 0.3em; min-height: 2.2em;
      border-radius: var(--ui-radius-s);
    }
    .rule:hover { background-color: var(--ui-hover-color); }
    .rule .names { overflow-wrap: anywhere; }

    .form { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 0.4em 0.6em; align-items: center; }
    .form button { justify-self: start; grid-column: 2; }

    details { border-top: 1px solid var(--ui-border-color); padding-top: 0.6em; }
    summary { cursor: pointer; font-weight: 600; }
    details > div { margin-top: 0.6em; }
    pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.95em; }
    .statement { border-left: 2px solid var(--ui-border-color); padding-left: 0.6em; }

    .notice {
      border: 1px solid var(--accent-color); border-radius: var(--ui-radius-m);
      background-color: var(--accent-soft-color); padding: 0.6em 0.8em;
    }
    .notice.problem { border-color: var(--ui-warning-color); background-color: transparent; }
    .footer {
      position: sticky; bottom: -0.7em; margin: 0 -1em -0.7em; padding: 0.7em 1em;
      background-color: var(--ui-surface-color); border-top: 1px solid var(--ui-border-color);
    }
  `;

  constructor(editorController) {
    super(editorController);
    this.lab = createLab({
      shaperController: shaperControllerModule,
      shaper: shaperModule,
    });
    this.isOpen = false;
    this.tag = null; // of the feature that is open, or null for the list
    this.refresh = scheduleCalls(() => this._refresh(), 50);
    this.resetChoices();

    const onChange = () => this.isOpen && this.refresh();
    this.fontController.addChangeListener(
      { features: null, glyphMap: null, glyphs: null },
      onChange
    );
  }

  getContentElement() {
    return html.div({ class: "panel" }, [
      html.div(
        { class: "panel-section panel-section--flex panel-section--scrollable" },
        [html.div({ class: "builder", id: "builder" })]
      ),
    ]);
  }

  async toggle(on, focus) {
    this.isOpen = on;
    if (on) {
      await this._refresh();
      if (focus) {
        this.focusFirst();
      }
    }
  }

  focusFirst() {
    this.shadowRoot.querySelector(this.tag ? "#back" : ".card")?.focus();
  }

  resetChoices() {
    this.choices = new Map(); // key of a rule -> whether it is wanted
    this.ownRules = []; // rules that were typed here
    this.setName = null; // typed name of a stylistic set
    this.sampleText = null; // typed text
    this.form = {}; // what is typed for a new rule
    this.isCodeShown = false;
    this.isHelpShown = false;
  }

  open(tag, notice = null) {
    const previousTag = this.tag;
    this.tag = tag;
    this.notice = notice;
    this.resetChoices();
    this._refresh().then(() => {
      this.contentElement.firstChild.scrollTop = 0;
      // Back in the list, go on where you were
      const card = !tag && this.shadowRoot.getElementById(`card-${previousTag}`);
      if (card) {
        card.focus();
      } else {
        this.focusFirst();
      }
    });
  }

  // Reading the font

  async _refresh() {
    const run = (this._run = (this._run ?? 0) + 1);
    await this.fontController.ensureInitialized;
    const { text: code } = await this.fontController.getFeatures();
    const font = await readOpenFont(this.editorController, core);
    if (run !== this._run) {
      return;
    }
    this.code = code;
    this.font = font;
    const { glyphMap } = font;
    const recipes = getRecipes(glyphMap, code);
    const recipe = recipes.find(({ tag }) => tag === this.tag);
    const content = recipe
      ? await this.makeRecipePage(recipe, glyphMap)
      : await this.makeList(recipes, glyphMap);
    if (run !== this._run) {
      return; // Something changed in the meantime, and a newer page is on its way
    }
    this.replaceContent(content.filter(Boolean));
  }

  // Typing in a field should go on after the page is made again, and so should using
  // the keyboard: without focus, it would start from the top of the window
  replaceContent(content) {
    const active = this.shadowRoot.activeElement;
    const id = active?.id;
    const selection =
      active instanceof HTMLInputElement && active.type === "text"
        ? [active.selectionStart, active.selectionEnd]
        : null;
    const scroller = this.contentElement.firstChild;
    const { scrollTop } = scroller;
    const listTop = this.shadowRoot.querySelector(".rules")?.scrollTop;
    this.contentElement.querySelector("#builder").replaceChildren(...content);
    scroller.scrollTop = scrollTop;
    const list = this.shadowRoot.querySelector(".rules");
    if (list && listTop) {
      list.scrollTop = listTop;
    }
    if (this.isNoticeNew) {
      this.isNoticeNew = false;
      this.shadowRoot.querySelector(".notice")?.scrollIntoView({ block: "nearest" });
    }
    const field = id && this.shadowRoot.getElementById(id);
    if (field) {
      field.focus({ preventScroll: true });
      if (selection) {
        field.setSelectionRange(...selection);
      }
    }
    if (active && !this.shadowRoot.activeElement) {
      // The button did its work and is gone, or can't be used now. Go to the next step,
      // and not to Undo: pressing Enter twice should be harmless.
      const next = this.shadowRoot.querySelector(
        ["#make-0", "#save:enabled", "#show", "#notice-0", "#back", ".card"].find(
          (selector) => this.shadowRoot.querySelector(selector)
        ) ?? "button"
      );
      next?.focus({ preventScroll: true });
    }
  }

  getName(recipe) {
    return translate(`feature-builder.recipe.${recipe.id}.name`, recipe.number);
  }

  // The list

  async makeList(recipes, glyphMap) {
    const groups = { added: [], ready: [], glyphs: [], letters: [] };
    for (const recipe of recipes) {
      const state = getRecipeState(recipe, glyphMap, this.code);
      if (["glyphs", "letters"].includes(state.status) && recipe.onlyWhenFound) {
        continue;
      }
      groups[state.status === "code" ? "added" : state.status].push({ recipe, state });
    }
    const known = new Set(recipes.map(({ tag }) => tag));
    const others = getFeatureTags(this.code).filter((tag) => !known.has(tag));

    const sections = [];
    for (const [status, items] of Object.entries(groups)) {
      if (!items.length && status !== "added") {
        continue;
      }
      const cards = await Promise.all(
        items.map(({ recipe, state }) => this.makeCard(recipe, state, glyphMap))
      );
      sections.push(
        html.div({ class: "stack", role: "group" }, [
          h("h3", {}, [translate(`feature-builder.group.${status}`)]),
          items.length
            ? ""
            : h("p", { class: "muted" }, [
                translate("feature-builder.group.added.empty"),
              ]),
          status !== "added"
            ? h("p", { class: "muted" }, [
                translate(`feature-builder.group.${status}.what`),
              ])
            : "",
          ...cards,
          status === "added" && others.length ? this.makeOthers(others) : "",
        ])
      );
    }
    return [
      h("p", {}, [translate("feature-builder.intro")]),
      this.makeNotice(),
      ...sections,
      h("p", { class: "muted" }, [translate("feature-builder.automatic")]),
      html.div({ class: "line" }, [
        button(
          translate("feature-builder.open-course"),
          () => this.openLesson("basics.what"),
          { id: "course" }
        ),
      ]),
    ];
  }

  makeOthers(tags) {
    return html.div({ class: "stack" }, [
      h("p", { class: "muted" }, [translate("feature-builder.others")]),
      html.div(
        { class: "line" },
        tags.map((tag) =>
          button(tag, () => this.openCode(tag), {
            id: `code-${tag}`,
            title: featureTags[tag]?.[0] ?? tag,
          })
        )
      ),
    ]);
  }

  async makeCard(recipe, state, glyphMap) {
    const own = [...state.added, ...state.found].filter((rule) =>
      isComplete(rule, glyphMap)
    );
    const [font, rules] = own.length ? [this.font, own] : [DEMO_FONT, recipe.example];
    const count = state.added.length || state.found.length;
    const status =
      state.status === "code"
        ? translate("feature-builder.status.code")
        : state.status === "glyphs" || state.status === "letters"
          ? translate(`feature-builder.status.${state.status}`)
          : translatePlural(`feature-builder.status.${state.status}`, count);
    return html.button(
      {
        type: "button",
        class: "card",
        id: `card-${recipe.tag}`,
        onclick: () => this.open(recipe.tag),
      },
      [
        await this.makeThumb(recipe, rules, font),
        html.span({}, [
          h("b", {}, [this.getName(recipe)]),
          h("small", { class: "muted" }, [status]),
        ]),
      ]
    );
  }

  // Before and after, without looking at the code
  async makeThumb(recipe, rules, font) {
    if (!rules?.length) {
      return html.span({ class: "thumb" }, []);
    }
    const { before, after } = getPicture(recipe, rules);
    const drawings = await font.loadGlyphs([...new Set([...before, ...after])]);
    const draw = (names, isSwapped) =>
      drawLine(
        names.map((name) => ({
          drawing: drawings[name],
          xAdvance: drawings[name]?.xAdvance ?? 500,
          xOffset: 0,
          yOffset: 0,
          swapped: isSwapped(name),
        })),
        font,
        names.join(" ")
      );
    const picture = html.span({ class: "thumb" }, [
      draw(before, () => false),
      html.span({ ariaHidden: "true" }, ["→"]),
      draw(after, (name) => !before.includes(name)),
    ]);
    for (const svg of picture.querySelectorAll("svg")) {
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    }
    return picture;
  }

  // One feature

  async makeRecipePage(recipe, glyphMap) {
    const state = getRecipeState(recipe, glyphMap, this.code);
    const back = button(
      `‹ ${translate("feature-builder.back")}`,
      () => this.open(null),
      {
        class: "link",
        id: "back",
      }
    );
    const heading = [
      back,
      html.div({ class: "stack" }, [
        h("h2", {}, [this.getName(recipe)]),
        h("p", {}, [translate(`feature-builder.recipe.${recipe.id}.what`)]),
        h("p", { class: "muted" }, [
          translate(
            `feature-builder.${recipe.isAutomatic ? "automatic-on" : "on-request"}`
          ),
        ]),
      ]),
    ];
    if (state.status === "code") {
      return [
        ...heading,
        await this.makeExample(recipe),
        h("p", {}, [translate("feature-builder.own-code")]),
        html.div({ class: "line" }, [
          button(
            translate("feature-builder.open-code"),
            () => this.openCode(recipe.tag),
            { class: "main", id: "open-code" }
          ),
        ]),
        this.makeHelp(recipe),
      ];
    }

    const key = getRuleKey;
    const known = new Set(
      [...state.added, ...state.found, ...state.ideas].map((rule) => key(rule))
    );
    const own = this.ownRules.filter((rule) => !known.has(key(rule)));
    const usable = [
      ...state.added,
      ...(state.missing.length
        ? []
        : [...state.found, ...own.filter((rule) => isComplete(rule, glyphMap))]),
    ];
    const canMakeMissing = state.missing.every(
      (glyphName) => recipe.helpers[glyphName].base in glyphMap
    );
    const unmade = [
      ...own.filter((rule) => !isComplete(rule, glyphMap)),
      ...state.ideas,
    ];
    const addedKeys = new Set(state.added.map(key));
    const isChosen = (rule) =>
      this.choices.get(key(rule)) ??
      (state.status !== "added" || addedKeys.has(key(rule)));
    const chosen = usable.filter(isChosen);
    const name = recipe.hasName ? (this.setName ?? state.name ?? "") : null;
    const featureCode = chosen.length
      ? writeRecipe(recipe, chosen, name?.trim() || null)
      : "";
    const isChanged =
      chosen.length !== addedKeys.size ||
      chosen.some((rule) => !addedKeys.has(key(rule))) ||
      (recipe.hasName && (name.trim() || null) !== state.name);

    return [
      ...heading,
      chosen.length
        ? await this.makePreview(recipe, chosen, featureCode, glyphMap)
        : await this.makeExample(recipe),
      this.makeNotice(),
      state.missing.length
        ? h("p", { class: "muted" }, [
            translate("feature-builder.needs", state.missing.join(", ")),
            " ",
            canMakeMissing
              ? button(
                  translate("feature-builder.make"),
                  () => this.makeGlyphs(recipe, []),
                  { id: "make-missing", disabled: this.fontController.readOnly }
                )
              : "",
          ])
        : null,
      usable.length ? await this.makeRules(recipe, usable, isChosen) : null,
      unmade.length ? await this.makeUnmade(recipe, unmade) : null,
      !usable.length && !unmade.length && !state.missing.length
        ? h("p", { class: "muted" }, [
            state.letters.length
              ? translate("feature-builder.nothing-yet", listSome(state.letters))
              : translate("feature-builder.start-own"),
          ])
        : null,
      recipe.kind === "fractions" ? null : this.makeForm(recipe, glyphMap),
      recipe.hasName ? this.makeNameField(name) : null,
      featureCode ? this.makeCode(recipe, featureCode) : null,
      this.makeHelp(recipe),
      this.makeFooter(recipe, state, featureCode, isChanged),
    ];
  }

  // The feature at work in the practice font
  async makeExample(recipe) {
    if (!recipe.example) {
      return null;
    }
    const text =
      recipe.exampleText ?? getSampleText(recipe, recipe.example, DEMO_FONT.glyphMap);
    return html.div({ class: "pictures" }, [
      h("small", {}, [translate("feature-builder.example")]),
      ...(await this.drawBeforeAfter(
        DEMO_FONT,
        writeRecipe(recipe, recipe.example),
        recipe.tag,
        text
      )),
    ]);
  }

  // The feature at work in the open font, before it is added
  async makePreview(recipe, rules, featureCode, glyphMap) {
    const text = this.sampleText ?? getSampleText(recipe, rules, glyphMap);
    return html.div({ class: "stack" }, [
      html.div({ class: "pictures" }, [
        h("small", {}, [translate("feature-builder.your-letters")]),
        ...(await this.drawBeforeAfter(this.font, featureCode, recipe.tag, text)),
      ]),
      h("input", {
        type: "text",
        id: "sample",
        value: text,
        spellcheck: false,
        ariaLabel: translate("feature-builder.sample"),
        title: translate("feature-builder.sample"),
        oninput: (event) => {
          this.sampleText = event.target.value;
          this.refresh();
        },
      }),
    ]);
  }

  async drawBeforeAfter(font, code, tag, text) {
    const { shape, messages } = await this.lab.compile(font, code);
    if (!shape) {
      console.error("Feature Builder: this should compile", code, messages);
      return [h("p", {}, [messages[0]?.text ?? ""])];
    }
    const rows = [];
    for (const [title, value] of [
      ["feature-builder.before", 0],
      ["feature-builder.after", 1],
    ]) {
      const glyphs = await shape(text, { [tag]: value });
      const label = `${translate(title)}: ${glyphs.map(({ name }) => name).join(" ")}`;
      rows.push(
        html.div({}, [
          h("small", {}, [translate(title)]),
          drawLine(glyphs, font, label),
        ])
      );
    }
    return rows;
  }

  makeNotice() {
    if (!this.notice) {
      return null;
    }
    const { text, buttons = [], isProblem } = this.notice;
    buttons.forEach((element, index) => (element.id = `notice-${index}`));
    return html.div(
      { class: isProblem ? "notice problem stack" : "notice stack", role: "status" },
      [h("p", {}, [text]), buttons.length ? html.div({ class: "line" }, buttons) : ""]
    );
  }

  say(text, buttons = [], isProblem = false) {
    this.notice = { text, buttons, isProblem };
    this.isNoticeNew = true;
    this.refresh();
  }

  describeRule(recipe, { from, to, also, before = [], after = [] }) {
    if (before.length) {
      return translate("feature-builder.rule.after", from[0], to, before.join(" "));
    }
    if (after.length) {
      return translate("feature-builder.rule.before", from[0], to, after.join(" "));
    }
    return `${from.join(" ")} → ${also ? `${to}, ${also}` : to}`;
  }

  async makeRules(recipe, rules, isChosen) {
    const rows = await Promise.all(
      rules.map(async (rule, index) => {
        const text = this.describeRule(recipe, rule);
        return h("label", { class: "rule" }, [
          h("input", {
            type: "checkbox",
            id: `rule-${index}`,
            checked: isChosen(rule),
            onchange: (event) => {
              this.choices.set(getRuleKey(rule), event.target.checked);
              this.refresh();
            },
          }),
          await this.makeThumb({ ...recipe, group: "join" }, [rule], this.font),
          html.span({ class: "names" }, [text]),
        ]);
      })
    );
    return html.div({ class: "stack" }, [
      html.div({ class: "line" }, [
        h("h3", { style: "flex: 1" }, [translate("feature-builder.swaps")]),
        rules.length > 3
          ? button(
              translate(
                rules.every(isChosen) ? "feature-builder.none" : "feature-builder.all"
              ),
              () => {
                const isWanted = !rules.every(isChosen);
                rules.forEach((rule) => this.choices.set(getRuleKey(rule), isWanted));
                this.refresh();
              },
              { class: "link", id: "all" }
            )
          : "",
      ]),
      html.div({ class: "rules" }, rows),
    ]);
  }

  // Swaps whose glyph is not there yet
  async makeUnmade(recipe, rules) {
    const makeable = rules.filter(canStart);
    const { readOnly } = this.fontController;
    return html.div({ class: "stack" }, [
      h("h3", {}, [translate("feature-builder.unmade")]),
      makeable.length
        ? h("p", { class: "muted" }, [
            translate(`feature-builder.starter.${makeable[0].starter.kind}`),
          ])
        : "",
      html.div(
        { class: "rules" },
        rules.map((rule, index) =>
          html.div(
            { class: "rule", style: "grid-template-columns: minmax(0, 1fr) auto" },
            [
              html.span({ class: "names" }, [this.describeRule(recipe, rule)]),
              canStart(rule)
                ? button(
                    translate("feature-builder.make"),
                    () => this.makeGlyphs(recipe, [rule]),
                    {
                      id: `make-${index}`,
                      disabled: readOnly,
                      ariaLabel: translate("feature-builder.make-glyph", rule.to),
                    }
                  )
                : "",
            ]
          )
        )
      ),
      makeable.length > 1
        ? html.div({ class: "line" }, [
            button(
              translate("feature-builder.make-all", makeable.length),
              () => this.makeGlyphs(recipe, makeable),
              { id: "make-all", disabled: readOnly }
            ),
          ])
        : "",
    ]);
  }

  // A swap of one's own
  makeForm(recipe, glyphMap) {
    const field = (id, labelKey, placeholder, attributes = {}) => [
      h("label", { htmlFor: id }, [translate(labelKey)]),
      h("input", {
        type: "text",
        id,
        placeholder,
        spellcheck: false,
        autocomplete: "off",
        value: this.form[id] ?? "",
        oninput: (event) => {
          this.form[id] = event.target.value;
        },
        onkeydown: (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            this.addOwnRule(recipe);
          }
        },
        ...attributes,
      }),
    ];
    const isContext = recipe.kind === "context";
    const fields = [
      ...field("from", "feature-builder.form.from", recipe.readsLetters ? "tt" : "g"),
      ...(isContext
        ? [
            h("label", { htmlFor: "side" }, [translate("feature-builder.form.when")]),
            h(
              "select",
              {
                id: "side",
                onchange: (event) => (this.form.side = event.target.value),
              },
              ["after", "before"].map((side) =>
                h("option", { value: side, selected: this.form.side === side }, [
                  translate(`feature-builder.form.neighbors-${side}`),
                ])
              )
            ),
            ...field("neighbors", "feature-builder.form.neighbors", "b h k l"),
          ]
        : []),
      ...field(
        "to",
        "feature-builder.form.to",
        suggestGlyphName(recipe, recipe.readsLetters ? ["t", "t"] : ["g"])
      ),
    ];
    // Suggest a name that fits, and offer the names there are
    const toField = fields.at(-1);
    toField.setAttribute("list", "glyph-names");
    const fromField = fields[1];
    fromField.addEventListener("input", () => {
      const { names } = this.readNames(fromField.value, recipe.readsLetters);
      toField.placeholder = names?.length ? suggestGlyphName(recipe, names) : "";
    });
    return h(
      "details",
      {
        open: !!this.isFormOpen,
        ontoggle: (event) => (this.isFormOpen = event.target.open),
      },
      [
        h("summary", { id: "form-title" }, [translate("feature-builder.form.title")]),
        html.div({ class: "form" }, [
          ...fields,
          h(
            "datalist",
            { id: "glyph-names" },
            Object.keys(glyphMap).map((name) => h("option", { value: name }, []))
          ),
          button(translate("feature-builder.form.add"), () => this.addOwnRule(recipe), {
            id: "form-add",
          }),
        ]),
      ]
    );
  }

  readNames(text, readsLetters) {
    return readTypedGlyphs(
      text,
      this.font.glyphMap,
      this.fontController.characterMap,
      readsLetters
    );
  }

  addOwnRule(recipe) {
    const problem = (key, ...args) => this.say(translate(key, ...args), [], true);
    const { names, unknown } = this.readNames(
      this.form.from ?? "",
      recipe.readsLetters
    );
    if (unknown) {
      return problem("feature-builder.form.unknown", unknown);
    }
    if (!names.length) {
      return problem("feature-builder.form.no-from");
    }
    if (recipe.group === "join" ? names.length < 2 : names.length > 1) {
      return problem(
        recipe.group === "join"
          ? "feature-builder.form.need-two"
          : "feature-builder.form.need-one"
      );
    }
    const to = (this.form.to ?? "").trim() || suggestGlyphName(recipe, names);
    if (!GLYPH_NAME.test(to)) {
      return problem("feature-builder.form.bad-name", to);
    }
    const rule = {
      from: names,
      to,
      starter: names.length > 1 ? { kind: "join" } : { kind: "copy", base: names[0] },
    };
    if (recipe.kind === "context") {
      const neighbors = this.readNames(this.form.neighbors ?? "", true);
      if (neighbors.unknown) {
        return problem("feature-builder.form.unknown", neighbors.unknown);
      }
      if (!neighbors.names.length) {
        return problem("feature-builder.form.no-neighbors");
      }
      const isBefore = this.form.side === "before";
      rule.before = isBefore ? neighbors.names : [];
      rule.after = isBefore ? [] : neighbors.names;
    }
    const key = getRuleKey(rule);
    this.ownRules = [
      ...this.ownRules.filter((other) => getRuleKey(other) !== key),
      rule,
    ];
    this.choices.set(key, true);
    this.form = { side: this.form.side };
    this.notice = null;
    this.refresh();
  }

  makeNameField(name) {
    return html.div({ class: "stack" }, [
      h("label", { htmlFor: "set-name" }, [translate("feature-builder.set-name")]),
      h("input", {
        type: "text",
        id: "set-name",
        value: name,
        placeholder: translate("feature-builder.set-name.example"),
        oninput: (event) => {
          this.setName = event.target.value;
          this.refresh();
        },
      }),
    ]);
  }

  // The code, with an explanation the first time that something occurs
  makeCode(recipe, featureCode) {
    const explained = new Set();
    const items = [];
    for (const statement of getStatements(featureCode)) {
      const { key, args } = explainStatement(statement);
      const original = featureCode
        .slice(statement.from, statement.to)
        .replace(/\s+/g, " ");
      const isKnown = explained.has(key);
      if (isKnown && items.at(-1).key === key) {
        items.at(-1).code += `\n${original}`;
        continue;
      }
      explained.add(key);
      items.push({ key, code: original, text: isKnown ? "" : translate(key, ...args) });
    }
    return h(
      "details",
      {
        open: this.isCodeShown,
        ontoggle: (event) => (this.isCodeShown = event.target.open),
      },
      [
        h("summary", { id: "code-title" }, [translate("feature-builder.code")]),
        html.div({ class: "stack" }, [
          h("p", { class: "muted" }, [translate("feature-builder.code.what")]),
          ...items.map(({ code, text }) =>
            html.div({ class: "statement" }, [
              h("pre", {}, [code]),
              text ? h("p", { class: "muted" }, [text]) : "",
            ])
          ),
        ]),
      ]
    );
  }

  makeHelp(recipe) {
    return h(
      "details",
      {
        open: this.isHelpShown,
        ontoggle: (event) => (this.isHelpShown = event.target.open),
      },
      [
        h("summary", { id: "help-title" }, [translate("feature-builder.tips")]),
        html.div({ class: "stack" }, [
          h("p", {}, [translate(`feature-builder.recipe.${recipe.id}.tip`)]),
          button(
            translate("feature-builder.open-lesson"),
            () => this.openLesson(recipe.lesson),
            { class: "link", id: "lesson" }
          ),
        ]),
      ]
    );
  }

  makeFooter(recipe, state, featureCode, isChanged) {
    const { readOnly } = this.fontController;
    const isAdded = state.status === "added";
    return html.div({ class: "footer line" }, [
      button(
        translate(
          !isAdded
            ? "feature-builder.add"
            : isChanged
              ? "feature-builder.update"
              : "feature-builder.is-added"
        ),
        () => this.save(recipe, featureCode),
        {
          class: "main",
          id: "save",
          disabled: readOnly || (isAdded ? !isChanged : !featureCode),
          title: readOnly
            ? translate("feature-builder.read-only")
            : !isAdded && !featureCode
              ? translate("feature-builder.add.disabled")
              : "",
        }
      ),
      isAdded
        ? button(translate("feature-builder.show"), () => this.showOnCanvas(recipe), {
            id: "show",
          })
        : "",
      isAdded
        ? button(translate("feature-builder.remove"), () => this.save(recipe, ""), {
            id: "remove",
            disabled: readOnly,
          })
        : "",
    ]);
  }

  // Changing the font

  async makeGlyphs(recipe, rules) {
    const made = [];
    try {
      for (const [name, starter] of Object.entries(recipe.helpers ?? {})) {
        if (
          this.fontController.hasGlyph(starter.base) &&
          (await makeStarterGlyph(this.fontController, name, starter, []))
        ) {
          made.push(name);
        }
      }
      for (const rule of rules) {
        for (const [name, starter] of [
          [rule.to, rule.starter],
          [rule.also, rule.alsoStarter],
        ]) {
          if (
            name &&
            (await makeStarterGlyph(this.fontController, name, starter, rule.from))
          ) {
            made.push(name);
          }
        }
        this.choices.set(getRuleKey(rule), true);
      }
    } catch (error) {
      console.error("Feature Builder: could not make a glyph", error);
      this.say(translate("feature-builder.make-failed", error.message), [], true);
      return;
    }
    const [first] = made;
    if (!first) {
      this.refresh();
      return;
    }
    this.say(
      made.length === 1
        ? translate("feature-builder.made", first)
        : translate("feature-builder.made-several", made.length),
      [button(translate("feature-builder.draw"), () => this.showGlyphs(made))]
    );
  }

  // Add, change or (without code) take out a feature. The new code is tried first, so
  // that a font whose features work keeps working.
  async save(recipe, featureCode) {
    if (this.isSaving) {
      return;
    }
    this.isSaving = true;
    try {
      await this.editorController.getSidebarPanel(CODE_PANEL)?.flush?.();
      const { text: before } = await this.fontController.getFeatures();
      const title = this.getName(recipe);
      const blocks = findFeatureBlocks(before).filter(({ tag }) => tag === recipe.tag);
      const after = featureCode
        ? setFeature(before, recipe.tag, featureCode, blocks.length ? null : title)
        : removeFeature(before, recipe.tag, title);

      const font = await readOpenFont(this.editorController, core);
      const { shape, messages } = await this.lab.compile(font, after);
      if (!shape) {
        const { shape: oldShape } = await this.lab.compile(font, before);
        this.say(
          oldShape
            ? translate("feature-builder.does-not-work", messages[0]?.text ?? "")
            : translate("feature-builder.has-mistake"),
          [button(translate("feature-builder.open-code"), () => this.openCode())],
          true
        );
        return;
      }

      await this.writeCode(after);
      this.resetChoices();
      const undoButton = button(translate("feature-builder.undo"), () =>
        this.undo(before, after)
      );
      if (featureCode) {
        this.switchOn(recipe);
        this.say(
          translate(
            blocks.length ? "feature-builder.updated" : "feature-builder.added",
            title
          ),
          [undoButton]
        );
        if (!this.editorController.sceneSettings.text) {
          this.placeText(this.getCanvasText(recipe, after));
        }
      } else {
        this.say(translate("feature-builder.removed", title), [undoButton]);
      }
    } catch (error) {
      console.error("Feature Builder: could not change the features", error);
      this.say(translate("feature-builder.does-not-work", error.message), [], true);
    } finally {
      this.isSaving = false;
    }
  }

  async writeCode(code) {
    await this.fontController.performEdit(
      translate("feature-code.undo.edit"),
      "features",
      (root) => {
        root.features.text = code;
      },
      this
    );
  }

  async undo(before, after) {
    await this.editorController.getSidebarPanel(CODE_PANEL)?.flush?.();
    const { text } = await this.fontController.getFeatures();
    if (text !== after) {
      this.say(translate("feature-builder.undo-failed"), [], true);
      return;
    }
    await this.writeCode(before);
    this.say(translate("feature-builder.undone"));
  }

  // The canvas

  // The features that readers have to ask for are off on the canvas too
  switchOn(recipe) {
    const { sceneSettings } = this.editorController.sceneController;
    sceneSettings.applyTextShaping = true;
    sceneSettings.featureSettings = {
      ...sceneSettings.featureSettings,
      [recipe.tag]: true,
    };
  }

  showOnCanvas(recipe) {
    this.switchOn(recipe);
    this.showText(this.getCanvasText(recipe));
  }

  getCanvasText(recipe, code = this.code) {
    const { glyphMap } = this.font;
    const { added } = getRecipeState(recipe, glyphMap, code);
    return this.sampleText ?? getSampleText(recipe, added, glyphMap);
  }

  // "/a.ss01" on the canvas is that glyph, whatever the features are
  showGlyphs(names) {
    this.showText(names.map((name) => `/${name}`).join(""));
  }

  placeText(text) {
    const { sceneSettings, sceneSettingsController } =
      this.editorController.sceneController;
    const previous = sceneSettings.text;
    if (previous !== text) {
      // Zoom out once the new text is laid out. A change of the features lays out the
      // old text first.
      let timer;
      const zoom = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          sceneSettingsController.removeKeyListener("positionedLines", zoom);
          this.editorController.zoomFit();
        }, 150);
      };
      sceneSettings.selectedGlyph = null;
      sceneSettingsController.addKeyListener("positionedLines", zoom);
      sceneSettings.text = text;
    } else {
      this.editorController.zoomFit();
    }
    return previous;
  }

  showText(text) {
    const { sceneSettings } = this.editorController.sceneController;
    const previous = this.placeText(text);
    this.previousText ??= previous;
    this.say(
      translate("feature-builder.on-canvas"),
      this.previousText && this.previousText !== text
        ? [
            button(translate("feature-builder.text-back"), () => {
              sceneSettings.selectedGlyph = null;
              sceneSettings.text = this.previousText;
              this.previousText = null;
              this.notice = null;
              this.refresh();
            }),
          ]
        : []
    );
  }

  // Other panels

  openCode(tag = null) {
    openPanel(this.editorController, CODE_PANEL);
    const panel = this.editorController.getSidebarPanel(CODE_PANEL);
    panel?.goToFeature(tag);
    return panel;
  }

  openLesson(lessonId) {
    if (!openCourseLesson(this.editorController, lessonId)) {
      this.say(translate("feature-builder.no-course"), [], true);
    }
  }
}

customElements.define("panel-feature-builder", FeatureBuilderPanel);
