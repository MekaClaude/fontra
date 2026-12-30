import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  snippet as makeSnippet,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  redo,
  redoDepth,
  undo,
  undoDepth,
} from "@codemirror/commands";
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  indentOnInput,
  LanguageSupport,
  StreamLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import { simpleMode } from "@codemirror/legacy-modes/mode/simple-mode";
import { lintKeymap } from "@codemirror/lint";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import {
  Annotation,
  Compartment,
  EditorSelection,
  EditorState,
} from "@codemirror/state";
import {
  crosshairCursor,
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  placeholder,
  rectangularSelection,
} from "@codemirror/view";
import { applyAutoFeatures, generateAutoFeatures } from "@fontra/core/auto-features.js";
import {
  FEATURE_SNIPPETS,
  getMissingSnippetGlyphs,
  getPlainSnippet,
} from "@fontra/core/feature-snippets.js";
import {
  addLanguageSystems,
  explainStatement,
  findFeatureBlocks,
  getFeaturePosition,
  getMessageHint,
  getStatementAt,
  getTopPosition,
} from "@fontra/core/feature-text.js";
import * as html from "@fontra/core/html-utils.js";
import { SimpleElement } from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { features as featureTags } from "@fontra/core/opentype-tags.js";
import { compare, scheduleCalls } from "@fontra/core/utils.ts";
import { InlineSVG } from "@fontra/web-components/inline-svg.js"; // for <inline-svg>
import { dialogSetup, message } from "@fontra/web-components/modal-dialog.js";
import { themeColorCSS } from "@fontra/web-components/theme-support.js";
import { Tag } from "@lezer/highlight";

const colors = {
  "comment-color": ["#676e78", "#a2a2a2"],
  "keyword-color": ["#0b57d0", "#75bfff"],
  "glyph-class-color": ["#b90063", "#ff7de9"],
  "named-glyph-class-color": ["#198639", "#86de74"],
  "glyph-range-color": ["#b95a00", "#ffbe7d"],
  "feature-error-box-color": ["#f885", "#f885"],
  "feature-warning-box-color": ["#bf84", "#bf84"],
  "feature-error-highlight-color": ["#d665", "#d665"],
  "feature-warning-highlight-color": ["#6e44", "#6e44"],
};

const openTypeFeatureCodeSimpleMode = simpleMode({
  start: [
    { regex: /#.*/, token: "comment" },
    {
      regex:
        /\b(?:anchor|anchorDef|anon|anonymous|by|contourpoint|cursive|device|enum|enumerate|exclude_dflt|feature|from|ignore|IgnoreBaseGlyphs|IgnoreLigatures|IgnoreMarks|include|include_dflt|language|languagesystem|lookup|lookupflag|mark|MarkAttachmentType|markClass|nameid|NULL|parameters|pos|position|required|reversesub|RightToLeft|rsub|script|sub|substitute|subtable|table|useExtension|useMarkFilteringSet|valueRecordDef|excludeDFLT|includeDFLT)\b/,
      token: "keyword",
    },
    {
      regex: /\[\s*(\\?[a-zA-Z0-9_.]+)\s*-\s*(\\?[a-zA-Z0-9_.]+)\s*\]/,
      token: "glyphRange",
    },
    {
      regex: /\[\s*\\?[a-zA-Z0-9_.-]+(?:\s+\\?[a-zA-Z0-9_.-]+)*\s*\]/,
      token: "glyphClass",
    },
    { regex: /@[a-zA-Z0-9_.-]+/, token: "namedGlyphClass" },
  ],
  languageData: {
    commentTokens: { line: "#" },
  },
});

openTypeFeatureCodeSimpleMode.tokenTable = {
  comment: Tag.define(),
  keyword: Tag.define(),
  glyphClass: Tag.define(),
  glyphRange: Tag.define(),
  namedGlyphClass: Tag.define(),
};

const openTypeFeatureCodeStreamLanguage = StreamLanguage.define(
  openTypeFeatureCodeSimpleMode
);

const openTypeFeatureCodeHighlighter = syntaxHighlighting(
  HighlightStyle.define([
    {
      tag: openTypeFeatureCodeSimpleMode.tokenTable.comment,
      color: "var(--comment-color)",
    },
    {
      tag: openTypeFeatureCodeSimpleMode.tokenTable.keyword,
      color: "var(--keyword-color)",
    },
    {
      tag: openTypeFeatureCodeSimpleMode.tokenTable.glyphClass,
      color: "var(--glyph-class-color)",
    },
    {
      tag: openTypeFeatureCodeSimpleMode.tokenTable.glyphRange,
      color: "var(--glyph-range-color)",
    },
    {
      tag: openTypeFeatureCodeSimpleMode.tokenTable.namedGlyphClass,
      color: "var(--named-glyph-class-color)",
    },
  ])
);

const openTypeFeatureLanguage = new LanguageSupport(openTypeFeatureCodeStreamLanguage, [
  openTypeFeatureCodeHighlighter,
]);

const OT_CODE_EDITOR_FONT_SCALE_BASE = 1.05;
const OT_CODE_EDITOR_FONT_SCALE_MINIMUM = -6;
const OT_CODE_EDITOR_FONT_SCALE_KEY = "fontra-opentype-code-editor-font-scale";

function getCustomFontScale() {
  return parseFloat(localStorage.getItem(OT_CODE_EDITOR_FONT_SCALE_KEY) ?? 0);
}

function getCustomThemeData() {
  const fontScale = 100 * OT_CODE_EDITOR_FONT_SCALE_BASE ** getCustomFontScale();

  return {
    ".cm-scroller": {
      fontFamily: CODE_FONT,
    },
    ".cm-content": {
      fontSize: `${fontScale}%`,
    },
    ".cm-cursor": {
      borderLeft: "2px solid var(--accent-color)",
    },
    ".cm-gutters": {
      fontSize: `${fontScale}%`,
      backgroundColor: "var(--ui-element-background-color)",
      color: "var(--ui-muted-color)",
      borderRight: "1px solid var(--ui-border-color)",
    },
    ".cm-activeLine": {
      backgroundColor: "#8D8D8D10",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "transparent",
      color: "var(--ui-element-foreground-color)",
    },
    ".cm-placeholder": {
      color: "var(--ui-muted-color)",
      fontFamily: '"fontra-ui-regular", sans-serif',
    },
    ".cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
      backgroundColor: "#BBB5",
    },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
      backgroundColor: "#A6CCF250",
    },
    ".cm-selectionMatch": {
      backgroundColor: "#99ff7750",
    },
    ".cm-snippetField": {
      backgroundColor: "var(--accent-soft-color)",
      borderRadius: "2px",
    },
    ".cm-tooltip": {
      backgroundColor: "var(--ui-popup-color)",
      border: "1px solid var(--ui-border-color)",
      borderRadius: "var(--ui-radius-m)",
      boxShadow: "var(--ui-shadow-popup)",
      padding: "0.5em 0",
      fontFamily: CODE_FONT,
      fontSize: "1.1em",
    },
    ".cm-tooltip-autocomplete": {
      "& > ul > li[aria-selected]": {
        backgroundColor: "var(--accent-color)",
        color: "var(--accent-foreground-color)",
      },
    },
    ".cm-tooltip.cm-completionInfo": {
      fontSize: "1em",
      padding: "0.5em 0.8em 0.7em 0.8em",
      whiteSpace: "pre-wrap",
    },
  };
}

// Marks a change that comes from the font, and so doesn't have to be written to it
const fromFont = Annotation.define();

const CODE_FONT = "ui-monospace, 'Cascadia Mono', Consolas, Menlo, monospace";

const SAVE_DELAY = 350; // ms after the last key

// The code of the font's OpenType features, with snippets, an explanation of the
// statement at the cursor, and mistakes in plain words. Used by the OpenType Features
// page of Font Info, and by the Feature Code panel in the editor.
//
// Options: { fontController, shaperController, heading, onLesson(lessonId) }
export class FeatureCodeEditor extends SimpleElement {
  static styles = `
    ${themeColorCSS(colors)}

    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      box-sizing: border-box;
      overflow: hidden;
    }

    .header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4em;
      padding: var(--feature-code-header-padding, 0.6em 1em);
    }

    .title {
      flex: 1;
      font-weight: 600;
    }

    button {
      font: inherit;
      color: inherit;
      cursor: pointer;
      border: 1px solid var(--ui-border-color);
      border-radius: var(--ui-radius-m);
      padding: 0.3em 0.7em;
      background-color: var(--ui-field-color);
    }

    button:hover {
      border-color: var(--ui-strong-border-color);
    }

    button:focus-visible {
      outline: 2px solid var(--accent-color);
      outline-offset: 1px;
    }

    button:disabled {
      opacity: 0.45;
      cursor: default;
    }

    button[aria-expanded="true"] {
      color: var(--accent-foreground-color);
      background-color: var(--accent-color);
      border-color: transparent;
    }

    .link {
      border: none;
      padding: 0;
      background: none;
      color: var(--accent-color);
      text-decoration: underline;
      text-underline-offset: 0.15em;
    }

    .snippets {
      max-height: 45vh;
      overflow: hidden auto;
      border-bottom: 1px solid var(--ui-border-color);
      background-color: var(--ui-sunken-color);
      padding: 0.2em 1em 0.6em;
    }

    .snippets[hidden], .messages[hidden] {
      display: none;
    }

    .snippet {
      padding: 0.6em 0;
      border-bottom: 1px solid var(--ui-border-color);
    }

    .snippet:last-child {
      border-bottom: none;
    }

    .snippet-head {
      display: flex;
      align-items: baseline;
      gap: 0.6em;
    }

    .snippet-head > b {
      flex: 1;
      font-weight: 600;
    }

    .snippet p {
      margin: 0.2em 0 0;
    }

    .snippet pre, .messages pre {
      margin: 0.4em 0 0;
      overflow-x: auto;
      font-size: 0.95em;
    }

    pre {
      font-family: ${CODE_FONT};
    }

    .muted {
      color: var(--ui-muted-color);
    }

    :host > :not(.code) {
      flex: none;
    }

    .code {
      flex: 1;
      min-height: 6em;
      overflow: hidden;
      font-size: 1.1em;
      border-top: 1px solid var(--ui-border-color);
    }

    .code > .cm-editor {
      height: 100%;
    }

    .code > .cm-editor.cm-focused {
      outline: none;
    }

    .explanation {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.2em 1em;
      padding: 0.6em 1em;
      border-top: 1px solid var(--ui-border-color);
      background-color: var(--ui-sunken-color);
      overflow-wrap: anywhere;
    }

    .explanation b {
      display: block;
      font-weight: 600;
      color: var(--ui-muted-color);
    }

    /* Tab indents the code, so it doesn't go to the next button */
    .leave {
      display: none;
      padding: 0.3em 0.7em 0;
      font-size: 0.9em;
      color: var(--ui-muted-color);
    }

    .code.editing:focus-within + .leave {
      display: block;
    }

    .messages {
      display: grid;
      gap: 0.2em;
      max-height: 30vh;
      overflow-y: auto;
      padding: 0.3em;
    }

    .message {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0.2em 0.6em;
      padding: 0.4em 0.6em;
      border-radius: var(--ui-radius-m);
      background-color: var(--feature-error-box-color);
      cursor: pointer;
    }

    .message.warning {
      background-color: var(--feature-warning-box-color);
    }

    .message > inline-svg {
      width: 1.25em;
      height: 1.25em;
    }

    .message .highlight {
      font-weight: bold;
      background-color: var(--feature-error-highlight-color);
    }

    .message.warning .highlight {
      background-color: var(--feature-warning-highlight-color);
    }

    .messages > .link {
      justify-self: start;
      padding: 0.2em 0.7em;
    }

    .good {
      padding: 0.2em 0.7em;
      color: var(--ui-ok-color);
    }
  `;

  constructor(options) {
    super();
    Object.assign(this, options);
    this.showAllMessages = false;
    this.themeConfig = new Compartment();
    this._save = scheduleCalls(() => this.flush(), SAVE_DELAY);
    this._scheduleExplanation = scheduleCalls(() => this.updateExplanation(), 50);
    this._onFeaturesChanged = () => this.reload();
  }

  async setup() {
    const { readOnly } = this.fontController;
    const { text } = await this.fontController.getFeatures();
    this.savedText = text;

    this.snippetsButton = html.button(
      {
        type: "button",
        class: "snippets-button",
        title: translate("feature-code.snippets.tooltip"),
        ariaExpanded: "false",
        disabled: readOnly,
        onclick: () => this.toggleSnippets(),
      },
      [translate("feature-code.snippets")]
    );
    this.snippetsElement = html.div({
      class: "snippets",
      hidden: true,
      onkeydown: (event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          this.toggleSnippets(false);
          this.snippetsButton.focus();
        }
      },
    });
    this.codeElement = html.div({
      class: "code",
      onpointerdown: () => setTimeout(() => this.setPassing(false), 0),
      onkeydown: (event) => {
        if (!["Tab", "Shift"].includes(event.key)) {
          this.setPassing(event.key === "Escape");
        }
      },
    });
    this.codeElement.addEventListener("focusin", () => this.setPassing(true));
    this.explanationElement = html.div({ class: "explanation", ariaLive: "polite" });
    this.leaveElement = html.div({ class: "leave" }, [translate("feature-code.leave")]);
    this.messagesElement = html.div({ class: "messages" });

    this.shadowRoot.append(
      html.div({ class: "header" }, [
        html.div({ class: "title" }, [this.heading ?? ""]),
        this.snippetsButton,
        html.button(
          {
            type: "button",
            title: translate("opentype-feature-code.generate-button.tooltip"),
            disabled: readOnly,
            onclick: () => this.generateAutomaticFeatures(),
          },
          [translate("opentype-feature-code.generate-button")]
        ),
      ]),
      this.snippetsElement,
      this.codeElement,
      this.leaveElement,
      this.explanationElement,
      this.messagesElement
    );

    this.editorView = new EditorView({
      doc: text,
      extensions: this.makeExtensions(readOnly),
      root: this.shadowRoot,
      parent: this.codeElement,
    });

    this.fontController.addChangeListener({ features: null }, this._onFeaturesChanged);
    this.fontController.addChangeListener({ glyphMap: null }, () => this.checkCode());
    this.updateExplanation();
    await this.checkCode();
  }

  makeExtensions(readOnly) {
    return [
      openTypeFeatureLanguage,
      openTypeFeatureCodeStreamLanguage.data.of({
        autocomplete: (context) => this.getCompletions(context),
      }),
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      foldGutter(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      autocompletion(),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      placeholder(translate("feature-code.placeholder")),
      keymap.of([
        indentWithTab,
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...foldKeymap,
        ...completionKeymap,
        ...lintKeymap,
      ]),
      this.themeConfig.of(EditorView.theme(getCustomThemeData())),
      EditorView.lineWrapping,
      EditorView.updateListener.of((update) => {
        if (
          update.docChanged &&
          !update.transactions.some((transaction) => transaction.annotation(fromFont))
        ) {
          this.hasUnsavedText = true;
          this._save();
        }
        if (update.docChanged || update.selectionSet) {
          this._scheduleExplanation();
        }
      }),
      EditorState.readOnly.of(readOnly),
      EditorView.editable.of(!readOnly),
      EditorView.contentAttributes.of({
        "tabindex": "0",
        "aria-label": translate("opentype-feature-code.title"),
      }),
    ];
  }

  get code() {
    return this.editorView.state.doc.toString();
  }

  focus() {
    this.editorView?.focus();
    this.setPassing(false);
  }

  // Someone who comes by with Tab, on the way to another button, goes on with Tab. It
  // indents as soon as they do something in the code, until they press Escape.
  setPassing(isPassing) {
    this.editorView?.setTabFocusMode(isPassing);
    this.codeElement?.classList.toggle("editing", !isPassing);
  }

  // Write what was typed to the font
  async flush() {
    if (!this.hasUnsavedText) {
      return;
    }
    this.hasUnsavedText = false;
    const code = this.code;
    if (code !== this.savedText) {
      this.savedText = code;
      await this.fontController.performEdit(
        translate("feature-code.undo.edit"),
        "features",
        (root) => {
          root.features.text = code;
        },
        this
      );
    }
    await this.checkCode();
  }

  // The features were changed: here, by the Feature Builder, or in another window
  async reload() {
    const { text } = await this.fontController.getFeatures();
    if (this.hasUnsavedText || text === this.code) {
      return;
    }
    this.savedText = text;
    // Only replace what is different, so that the cursor stays where it is
    const old = this.code;
    const shortest = Math.min(old.length, text.length);
    let from = 0;
    while (from < shortest && old[from] === text[from]) {
      from++;
    }
    let end = 0;
    while (
      end < shortest - from &&
      old[old.length - 1 - end] === text[text.length - 1 - end]
    ) {
      end++;
    }
    this.editorView.dispatch({
      changes: {
        from,
        to: old.length - end,
        insert: text.slice(from, text.length - end),
      },
      annotations: fromFont.of(true),
    });
    await this.checkCode();
  }

  // Explanation

  updateExplanation() {
    const statement = getStatementAt(
      this.code,
      this.editorView.state.selection.main.head
    );
    const { key, args } = explainStatement(statement);
    const lesson = this.onLesson && statement.context && getLesson(statement.context);
    this.explanationElement.replaceChildren(
      html.div({}, [
        html.createDomElement("b", {}, [translate("feature-code.explain.title")]),
        translate(key, ...args.map((arg) => getFeatureTitle(key, arg))),
      ]),
      lesson
        ? html.button(
            { type: "button", class: "link", onclick: () => this.onLesson(lesson) },
            [translate("feature-code.learn")]
          )
        : ""
    );
  }

  // Mistakes

  async checkCode() {
    const code = this.code;
    const { messages } = await this.shaperController.getShaperFontData(true);
    if (code !== this.code) {
      return; // There is newer code
    }

    // Messages don't always arrive sorted by position in fea source
    messages.sort(feaMessageCompare);
    const shown = this.showAllMessages ? messages : messages.slice(0, 1);
    this.messagesElement.replaceChildren(
      ...shown.map((message) => this.makeMessage(message, code)),
      messages.length > 1
        ? html.button(
            {
              type: "button",
              class: "link",
              onclick: () => {
                this.showAllMessages = !this.showAllMessages;
                this.checkCode();
              },
            },
            [
              this.showAllMessages
                ? translate("feature-code.fewer-messages")
                : translate("feature-code.more-messages", messages.length - 1),
            ]
          )
        : "",
      !messages.length && code.trim()
        ? html.div({ class: "good" }, [`✓ ${translate("feature-code.no-mistakes")}`])
        : ""
    );
    this.messagesElement.hidden = !messages.length && !code.trim();
    if (this.editorView.hasFocus) {
      // The messages took room from the code: keep the line in view that is written
      this.editorView.dispatch({
        effects: EditorView.scrollIntoView(this.editorView.state.selection.main.head),
      });
    }
  }

  makeMessage(message, code) {
    const isException = message.level === "exception";
    const isWarning = message.level === "warning";
    const from = Math.min(message.span[0], code.length);
    const line = this.editorView.state.doc.lineAt(from);
    const to = Math.min(message.span[1], line.to);
    const hint = getMessageHint(message, code);

    const element = html.div(
      {
        class: `message ${message.level}`,
        role: "button",
        tabIndex: 0,
        onclick: () => !isException && this.goToSpan(from, to),
        onkeydown: (event) => {
          if ((event.key === "Enter" || event.key === " ") && !isException) {
            event.preventDefault();
            this.goToSpan(from, to);
          }
        },
      },
      [
        html.createDomElement("inline-svg", {
          src: isWarning ? "/tabler-icons/alert-triangle.svg" : "/tabler-icons/bug.svg",
        }),
        html.div({}, [
          isException
            ? message.text
            : translate("feature-code.message-line", line.number, message.text),
          hint
            ? html.createDomElement(
                "b",
                { style: "display: block; font-weight: 600" },
                [translate(hint.key, ...hint.args)]
              )
            : "",
          isException
            ? ""
            : html.pre({}, [
                line.text.slice(0, from - line.from),
                html.span({ class: "highlight" }, [
                  line.text.slice(from - line.from, to - line.from),
                ]),
                line.text.slice(to - line.from),
              ]),
        ]),
      ]
    );
    return element;
  }

  // Snippets

  toggleSnippets(show = this.snippetsElement.hidden) {
    this.snippetsElement.hidden = !show;
    this.snippetsButton.ariaExpanded = `${show}`;
    if (show) {
      const { glyphMap } = this.fontController;
      this.snippetsElement.replaceChildren(
        ...FEATURE_SNIPPETS.map((snippet) => {
          const missing = getMissingSnippetGlyphs(snippet, glyphMap);
          const name = translate(`feature-code.snippet.${snippet.id}`);
          return html.div({ class: "snippet" }, [
            html.div({ class: "snippet-head" }, [
              html.createDomElement("b", {}, [name]),
              this.onLesson
                ? html.button(
                    {
                      type: "button",
                      class: "link",
                      onclick: () => this.onLesson(snippet.lesson),
                    },
                    [translate("feature-code.learn")]
                  )
                : "",
              html.button(
                {
                  type: "button",
                  ariaLabel: translate("feature-code.insert-snippet", name),
                  onclick: () => this.insertSnippet(snippet),
                },
                [translate("feature-code.insert")]
              ),
            ]),
            html.createDomElement("p", {}, [
              translate(`feature-code.snippet.${snippet.id}.what`),
            ]),
            html.pre({}, [getPlainSnippet(snippet)]),
            missing.length
              ? html.createDomElement("p", { class: "muted" }, [
                  translate("feature-code.snippet-missing", missing.join(", ")),
                ])
              : "",
          ]);
        })
      );
    }
  }

  // Put a snippet where it works: a rule goes in its feature, and the feature is made
  // if it isn't there. After that, Tab goes from one place to fill in to the next.
  insertSnippet(snippet) {
    this.toggleSnippets(false);
    if (snippet.systems) {
      const code = this.code;
      const newCode = addLanguageSystems(code, snippet.systems);
      if (newCode !== code) {
        this.replaceCode(newCode);
      }
    }

    const code = this.code;
    const blocks = findFeatureBlocks(code);
    const { head } = this.editorView.state.selection.main;
    const tag = snippet.tag ?? snippet.anyTag;
    const isTopLevel = snippet.top || snippet.whole;
    const block =
      !isTopLevel &&
      ((snippet.anyTag &&
        blocks.find(({ bodyFrom, bodyTo }) => head >= bodyFrom && head <= bodyTo)) ||
        blocks.find((block) => block.tag === tag && !block.isGenerated));

    if (block) {
      const isInside = head >= block.bodyFrom && head <= block.bodyTo;
      const body = code.slice(block.bodyFrom, block.bodyTo);
      let position = block.bodyFrom + body.trimEnd().length;
      if (isInside) {
        // After the statement that the cursor is in
        const { to } = getStatementAt(code, head);
        position = Math.max(block.bodyFrom, Math.min(to, position));
      }
      const hasBreak = /^[ \t]*\n/.test(code.slice(position));
      this.runSnippet(
        `\n  ${snippet.code.replaceAll("\n", "\n  ")}${hasBreak ? "" : "\n"}`,
        position
      );
      return;
    }

    const template = isTopLevel
      ? snippet.code
      : `feature ${tag} {\n  ${snippet.code.replaceAll("\n", "\n  ")}\n} ${tag};`;
    const position = snippet.top ? getTopPosition(code) : getFeaturePosition(code, tag);
    const start = code.slice(0, position).trimEnd().length;
    const rest = code.slice(position).trimStart();
    const end = code.length - rest.length;
    this.runSnippet(
      `${start ? "\n\n" : ""}${template}${rest ? "\n\n" : "\n"}`,
      start,
      Math.max(start, end)
    );
  }

  runSnippet(template, from, to = from) {
    // Otherwise it gives every line the indent of the line that it starts on
    const lineStart = this.editorView.state.doc.lineAt(from);
    const indent = /^\s*/.exec(lineStart.text)[0];
    const text = indent ? template.replaceAll(`\n${indent}`, "\n") : template;
    makeSnippet(text)(this.editorView, null, from, to);
    this.editorView.dispatch({
      effects: EditorView.scrollIntoView(this.editorView.state.selection.main.head, {
        y: "center",
      }),
    });
    this.focus();
  }

  // Completions

  getCompletions(context) {
    const line = context.state.doc.lineAt(context.pos);
    const before = line.text.slice(0, context.pos - line.from);
    if (before.includes("#")) {
      return null;
    }
    const tag = /\bfeature\s+(\w*)$/.exec(before);
    if (tag) {
      return {
        from: context.pos - tag[1].length,
        options: Object.entries(featureTags).map(([label, [detail]]) => ({
          label,
          detail: translate(detail),
          type: "type",
        })),
        validFor: /^\w*$/,
      };
    }
    const word = context.matchBefore(/@?[\w.]+/);
    if (!word && !context.explicit) {
      return null;
    }
    const options = completions.map((completion) => ({
      ...completion,
      info: completion.info?.replace(/^Examples?:/, (heading) => translate(heading)),
      detail: completion.detail && translate(completion.detail),
    }));
    if (context.explicit || word.text.length > 1) {
      const classes = new Set(this.code.match(/@[\w.]+(?=\s*=)/g));
      options.push(
        ...[...classes].map((label) => ({ label, type: "class" })),
        ...Object.keys(this.fontController.glyphMap).map((label) => ({
          label,
          type: "text",
          detail: translate("feature-code.glyph"),
          boost: -1,
        }))
      );
    }
    return {
      from: word ? word.from : context.pos,
      options,
      validFor: /^@?[\w.]*$/,
    };
  }

  // Everything else

  replaceCode(newCode) {
    this.editorView.dispatch({
      changes: { from: 0, to: this.editorView.state.doc.length, insert: newCode },
    });
  }

  async generateAutomaticFeatures() {
    if (this.fontController.readOnly) {
      await message(
        translate("dialog.cant-edit-font.title"),
        translate("dialog.cant-edit-glyph.content")
      );
      return;
    }
    const oldText = this.code;
    const glyphMap = this.fontController.glyphMap || {};
    const generated = generateAutoFeatures(glyphMap);
    const newText = applyAutoFeatures(oldText, generated);

    if (newText === oldText) {
      await message(
        translate("opentype-feature-code.generate-button.title"),
        translate("opentype-feature-code.generate-button.nothing-to-do")
      );
      return;
    }

    const preview = html.div({
      style: `font-family: ${CODE_FONT}; font-size: 1.05em; line-height: 1.4; white-space: pre;
        max-height: 50vh; min-width: 24em; overflow: auto; padding: 0.4em 0.6em;
        border-radius: var(--ui-radius-s); border: 1px solid var(--ui-border-color);`,
    });
    for (const { type, line } of diffLines(oldText, newText)) {
      const [prefix, color] = {
        added: ["+ ", "#4caf5044"],
        removed: ["- ", "#f4433644"],
        context: ["  ", "transparent"],
      }[type];
      preview.appendChild(
        html.div({ style: `white-space: pre; background-color: ${color}` }, [
          prefix + line,
        ])
      );
    }

    const theDialog = await dialogSetup(
      translate("opentype-feature-code.generate-button.title"),
      translate("opentype-feature-code.generate-button.description"),
      [
        { title: translate("dialog.cancel"), isCancelButton: true },
        {
          title: translate("opentype-feature-code.generate-button.apply"),
          isDefaultButton: true,
        },
      ]
    );
    theDialog.setContent(preview);
    if (!(await theDialog.run())) {
      return;
    }

    this.replaceCode(newText);
    this.focus();
  }

  goToSpan(spanFrom, spanTo) {
    const { length } = this.editorView.state.doc;
    spanFrom = Math.min(spanFrom, length);
    this.editorView.dispatch({
      selection: EditorSelection.create(
        [
          spanTo != undefined
            ? EditorSelection.range(Math.min(spanTo, length), spanFrom)
            : EditorSelection.cursor(spanFrom),
        ],
        0
      ),
      effects: EditorView.scrollIntoView(spanFrom, { y: "center" }),
    });

    this.focus();
  }

  goToFeature(tag) {
    const block = findFeatureBlocks(this.code).find((block) => block.tag === tag);
    if (block) {
      this.goToSpan(block.from);
    }
  }

  canUndoRedo(isRedo) {
    return !!(isRedo
      ? redoDepth(this.editorView.state)
      : undoDepth(this.editorView.state));
  }

  doUndoRedo(isRedo) {
    if (isRedo) {
      redo(this.editorView);
    } else {
      undo(this.editorView);
    }
  }

  canZoomOut() {
    return getCustomFontScale() > OT_CODE_EDITOR_FONT_SCALE_MINIMUM;
  }

  doZoom(delta) {
    localStorage.setItem(
      OT_CODE_EDITOR_FONT_SCALE_KEY,
      Math.max(getCustomFontScale() + delta, OT_CODE_EDITOR_FONT_SCALE_MINIMUM)
    );

    this.editorView.dispatch({
      effects: this.themeConfig.reconfigure(EditorView.theme(getCustomThemeData())),
    });
  }
}

customElements.define("feature-code-editor", FeatureCodeEditor);

// "liga (Standard Ligatures)" where a text is about a feature
function getFeatureTitle(key, arg) {
  return /\.(feature|end|empty-inside)$/.test(key) && featureTags[arg]
    ? `${arg} (${featureTags[arg][0]})`
    : (arg ?? "");
}

// The lesson of the OpenType Features course about a feature
const LESSONS = {
  liga: "letters.liga",
  dlig: "letters.dlig",
  hlig: "letters.dlig",
  smcp: "letters.smcp",
  c2sc: "letters.smcp",
  case: "letters.case",
  salt: "letters.salt",
  swsh: "letters.salt",
  aalt: "letters.salt",
  lnum: "figures.styles",
  onum: "figures.styles",
  pnum: "figures.styles",
  tnum: "figures.styles",
  frac: "figures.frac",
  numr: "figures.frac",
  dnom: "figures.frac",
  sups: "figures.sups",
  subs: "figures.sups",
  zero: "figures.zero",
  calt: "context.calt",
  locl: "languages.locl",
  ccmp: "languages.ccmp",
  mark: "languages.mark",
  mkmk: "languages.mark",
  kern: "position.kern",
  cpsp: "position.cpsp",
};

export const getLesson = (tag) =>
  LESSONS[tag] ?? (/^(ss|cv)\d\d$/.test(tag) ? "letters.sets" : "basics.what");

// For details, please see:
// https://codemirror.net/try/?example=Custom%20completions
const completions = [
  {
    label: "feature",
    type: "keyword",
    info: `Example:
    feature case {
      # lookups and rules
    } case;`,
    apply: `feature xxxx {
  # lookups and rules
} xxxx;`,
  },
  {
    label: "lookup",
    type: "keyword",
    info: `Example:
    lookup LookupName {
      # rules
    } LookupName;`,
    apply: `lookup LookupName {
  # rules
} LookupName`,
  },
  {
    label: "sub",
    type: "keyword",
    info: `Examples:
    sub A by A.ss01;
    sub [a b c] by [A.sc B.sc C.sc];
    sub @FIGURES_DFLT by @FIGURES_TLF ;`,
    detail: "substitution",
    // apply: `sub A by A.ss01;`,
  },
  {
    label: "pos",
    type: "keyword",
    info: `Example:
    pos @A V -100;`,
    detail: "position",
  },
  {
    label: "ignore",
    type: "keyword",
    info: `Example:
    ignore sub w o r' d s exclam;
    sub w o r' d s by r.alt;`,
  },
  {
    label: "script",
    type: "keyword",
    info: `Example:
    script latn;`,
  },
  {
    label: "language",
    type: "keyword",
    info: `Example:
    language TRK  exclude_dflt; # Turkish
    sub i by i.dot;`,
  },
  {
    label: "languagesystem",
    type: "keyword",
    info: `Example:
    languagesystem DFLT dflt;
    languagesystem latn AFK ;`,
  },
];

// Above this many cells the diff falls back to "removed, then added": a
// quadratically sized table can exhaust memory on large feature files.
const MAX_DIFF_CELLS = 4_000_000;

// Line-based LCS diff, used to preview generated feature code.
function diffLines(oldText, newText) {
  const a = oldText.split(/\r\n|\r|\n/);
  const b = newText.split(/\r\n|\r|\n/);

  // Trim the common prefix and suffix first: the changed part of a generated
  // block is usually small, while the surrounding feature code can be huge.
  let prefixLength = 0;
  while (
    prefixLength < a.length &&
    prefixLength < b.length &&
    a[prefixLength] === b[prefixLength]
  ) {
    prefixLength++;
  }
  let suffixLength = 0;
  while (
    suffixLength < a.length - prefixLength &&
    suffixLength < b.length - prefixLength &&
    a[a.length - 1 - suffixLength] === b[b.length - 1 - suffixLength]
  ) {
    suffixLength++;
  }
  const aMiddle = a.slice(prefixLength, a.length - suffixLength);
  const bMiddle = b.slice(prefixLength, b.length - suffixLength);

  const result = [];
  for (let i = 0; i < prefixLength; i++) {
    result.push({ type: "context", line: a[i] });
  }

  const n = aMiddle.length;
  const m = bMiddle.length;
  if (n * m > MAX_DIFF_CELLS) {
    for (const line of aMiddle) {
      result.push({ type: "removed", line });
    }
    for (const line of bMiddle) {
      result.push({ type: "added", line });
    }
  } else {
    const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] =
          aMiddle[i] === bMiddle[j]
            ? dp[i + 1][j + 1] + 1
            : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (aMiddle[i] === bMiddle[j]) {
        result.push({ type: "context", line: aMiddle[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        result.push({ type: "removed", line: aMiddle[i] });
        i++;
      } else {
        result.push({ type: "added", line: bMiddle[j] });
        j++;
      }
    }
    while (i < n) {
      result.push({ type: "removed", line: aMiddle[i] });
      i++;
    }
    while (j < m) {
      result.push({ type: "added", line: bMiddle[j] });
      j++;
    }
  }

  for (let i = a.length - suffixLength; i < a.length; i++) {
    result.push({ type: "context", line: a[i] });
  }
  return result;
}

const feaMessageLevels = ["error", "warning", "info"];

function feaMessageCompare(a, b) {
  return (
    compare(feaMessageLevels.indexOf(a.level), feaMessageLevels.indexOf(b.level)) ||
    compare(a.span[0], b.span[0])
  );
}
