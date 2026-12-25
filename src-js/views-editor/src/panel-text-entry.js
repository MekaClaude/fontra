import { applicationSettingsController } from "@fontra/core/application-settings.js";
import { getGlyphInfoFromCodePoint } from "@fontra/core/glyph-data.js";
import * as html from "@fontra/core/html-utils.js";
import { NumberFormatter } from "@fontra/core/formatters.js";
import { translate } from "@fontra/core/localization.js";
import { features, languages, scripts } from "@fontra/core/opentype-tags.js";
import {
  labeledCheckbox,
  labeledPopupSelect,
  labeledTextInput,
} from "@fontra/core/ui-utils.js";
import { findNestedActiveElement } from "@fontra/core/utils.ts";
import { showMenu } from "@fontra/web-components/menu-panel.js";
import {
  Accordion,
  makeAccordionHeaderButton,
} from "@fontra/web-components/ui-accordion.js";
import Panel from "./panel.js";
import {
  buildKerningProofString,
  DEFAULT_WATERFALL_SIZES,
  KERNING_STRING_PRESETS,
  makeProofSheetHtml,
  parseWaterfallSizes,
  SPACING_STRING_PRESETS,
} from "./proofing.js";

// These features are on by default. See hb-ot-shape.cc
const commonOnFeatures = [
  "abvm",
  "blwm",
  "ccmp",
  "locl",
  "mark",
  "mark-emulated",
  "mkmk",
  "mkmk-emulated",
  "rlig",
  "rvrn",
  "rand",
  "Harf",
  "HARF",
  "Buzz",
  "BUZZ",
];

// These features are on by default for horizontal writing. See hb-ot-shape.cc
const horizontalOnFeatures = new Set([
  ...commonOnFeatures,
  "calt",
  "clig",
  "curs",
  "curs-emulated",
  "dist",
  "kern",
  "kern-emulated",
  "liga",
  "rclt",
]);

// These features are on by default for vertical writing. See hb-ot-shape.cc
const verticalOnFeatures = new Set([...commonOnFeatures, "vert"]);

// HarfBuzz may toggle these features. See hb-ot-shape.cc
const miscDynamicFeatures = [
  "frac", // for automatic fractions
  "numr", // for automatic fractions
  "dnom", // for automatic fractions
  "ltra",
  "ltrm",
  "rtla",
  "rtlm",
  "vkrn",
];

// HarfBuzz may toggle these features. See hb-ot-shaper-*.cc
const dynamicFeatures = new Set([
  ...miscDynamicFeatures,
  "abvf", // indic, khmer, use
  "abvs", // indic, khmer, myanmar, use
  "akhn", // indic, use
  "blwf", // indic, khmer, myanmar, use
  "blws", // indic, khmer, myanmar, use
  // "calt", // arabic, hangul
  // "ccmp", // arabic, indic, khmer, myanmar, use
  "cfar", // khmer
  "cjct", // indic, use
  "clig", // arabic, khmer
  "cswh", // arabic
  "fin2", // arabic
  "fin3", // arabic
  "fina", // arabic, use
  "half", // indic, use
  "haln", // indic, use
  "init", // arabic, indic, use
  "isol", // arabic, use
  "liga", // arabic, indic, khmer. NOTE: khmer turns liga *off*
  "ljmo", // hangul
  // "locl", // arabic, indic, khmer, myanmar, use
  "med2", // arabic
  "medi", // arabic, use
  "mset", // arabic
  "nukt", // indic, use
  "pref", // indic, khmer, myanmar, use
  "pres", // indic, khmer, myanmar, use
  "pstf", // indic, khmer, myanmar, use
  "psts", // indic, khmer, myanmar, use
  // "rclt", // arabic
  "rkrf", // indic, use
  // "rlig", // arabic
  "rphf", // indic, myanmar, use
  "stch", // arabic
  "tjmo", // hangul
  "vatu", // indic, use
  "vjmo", // hangul
]);

export default class TextEntryPanel extends Panel {
  identifier = "text-entry";
  inlineSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M128,96H232a8,8,0,0,1,0,16H128a8,8,0,0,1,0-16Zm104,32H128a8,8,0,0,0,0,16H232a8,8,0,0,0,0-16Zm0,32H80a8,8,0,0,0,0,16H232a8,8,0,0,0,0-16Zm0,32H80a8,8,0,0,0,0,16H232a8,8,0,0,0,0-16ZM96,144a8,8,0,0,0,0-16H88V64h32v8a8,8,0,0,0,16,0V56a8,8,0,0,0-8-8H32a8,8,0,0,0-8,8V72a8,8,0,0,0,16,0V64H72v64H64a8,8,0,0,0,0,16Z"/></svg>`;

  static styles = `
    .text-entry-section {
      display: grid;
      grid-template-columns: auto;
      gap: 0.5em;
      height: 100%;
      align-content: start;
    }

    #text-entry-textarea {
      background-color: var(--text-input-background-color);
      color: var(--text-input-foreground-color);
      border-radius: 0.25em;
      border: 0.5px solid lightgray;
      outline: none;
      padding: 0.2em 0.5em;
      font-family: fontra-ui-regular, sans-serif;
      font-size: 1.1rem;
      resize: none;
      overflow-x: auto;
      box-sizing: content-box;
      max-height: 22vh;
    }

    ui-accordion {
      min-height: 0;
    }
  `;

  constructor(editorController) {
    super(editorController);

    this.textSettingsController = this.editorController.sceneSettingsController;
    this.sceneController = this.editorController.sceneController;
    this.textSettings = this.editorController.sceneSettingsController.model;
    this.sceneModel = this.sceneController.sceneModel;

    this.textSettingsController.addKeyListener(
      ["featureSettings", "applyTextShaping", "shaperInfo", "dumbShaperInfo"],
      async (event) => this.updateFeatures(await this.getShaper())
    );

    this.setupTextEntryElement();
    this.setupAccordionElement();
    this.setupIntersectionObserver();
  }

  getContentElement() {
    return html.div(
      {
        class: "panel",
      },
      [
        html.div(
          {
            class: "panel-section text-entry-section",
          },
          [
            html.createDomElement("textarea", {
              rows: 1,
              wrap: "off",
              id: "text-entry-textarea",
            }),
            html.div({ id: "text-settings-accordion" }),
          ]
        ),
      ]
    );
  }

  async getShaper() {
    const applyTextShaping = this.textSettings.applyTextShaping;

    const shaperInfoPromise = applyTextShaping
      ? this.textSettings.shaperInfo
      : this.textSettings.dumbShaperInfo;

    if (!shaperInfoPromise) {
      return null;
    }

    const { shaper, messages } = await shaperInfoPromise;

    if (applyTextShaping != this.textSettings.applyTextShaping) {
      // The setting was changed since we were called: ignore, or else we may
      // override the correct things that may have been set up before us.
      return;
    }

    const errorMessages = messages.filter((message) => message.level != "warning");
    const numberOfErrorsMessage = errorMessages.length == 1 ? "an error" : "errors";

    this.updateShaperError(
      errorMessages.length
        ? `The OpenType feature code contains ${numberOfErrorsMessage}`
        : null,
      errorMessages[0]
    );

    return shaper;
  }

  _makeResetFeaturesButton(tableTag) {
    return html.createDomElement("icon-button", {
      src: "/tabler-icons/refresh.svg",
      onclick: async (event) => {
        const shaper = await this.getShaper();
        if (!shaper) {
          return;
        }
        const info = shaper.getFeatureInfo(tableTag);
        const featureSettings = { ...this.textSettings.featureSettings };
        Object.keys(info).forEach((featureTag) => {
          delete featureSettings[featureTag];
        });
        this.textSettings.featureSettings = featureSettings;
      },
      title: translate("sidebar.text-entry.reset-features", tableTag),
    });
  }

  get gsubFeaturesItem() {
    return this.accordion.querySelector("#gsub-features-accordion-item");
  }

  get gposEmulatedFeaturesItem() {
    return this.accordion.querySelector("#gpos-emulated-features-accordion-item");
  }

  get gposFeaturesItem() {
    return this.accordion.querySelector("#gpos-features-accordion-item");
  }

  get gsubFeaturesElement() {
    return this.accordion.querySelector("#gsub-features-contents");
  }

  get gposEmulatedFeaturesElement() {
    return this.accordion.querySelector("#gpos-emulated-features-contents");
  }

  get gposFeaturesElement() {
    return this.accordion.querySelector("#gpos-features-contents");
  }

  _setText(text) {
    this.textSettingsController.setItem("text", text, this);
    this.textSettings.selectedGlyph = null;
  }

  _setProofingStatus(message, isError = false) {
    if (!this._proofingStatusElement) {
      return;
    }
    this._proofingStatusElement.textContent = message || "";
    this._proofingStatusElement.classList.toggle("error", !!isError);
  }

  async _setKerningStringFromGroups() {
    try {
      const kerningController = await this.fontController.getKerningController("kern");
      const text = buildKerningProofString(
        kerningController,
        this.fontController.glyphMap
      );
      if (!text) {
        this._setProofingStatus(
          translate("sidebar.text-entry.proofing.no-kerning"),
          true
        );
        return;
      }
      this._setText(text);
      this._setProofingStatus(
        translate("sidebar.text-entry.proofing.kerning-string-set", text)
      );
    } catch (e) {
      console.warn("Could not build kerning string", e);
      this._setProofingStatus(
        translate("sidebar.text-entry.proofing.no-kerning"),
        true
      );
    }
  }

  async _openProofSheet() {
    const text = (this.textSettings.text || "").trim();
    if (!text) {
      this._setProofingStatus(translate("sidebar.text-entry.proofing.no-text"), true);
      return;
    }

    // Open the window synchronously within the click handler so that it is
    // not blocked by the browser's popup blocker.
    const proofWindow = window.open("", "_blank");
    if (!proofWindow) {
      this._setProofingStatus(
        translate("sidebar.text-entry.proofing.print-blocked"),
        true
      );
      return;
    }

    proofWindow.document.open();
    proofWindow.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${translate(
        "sidebar.text-entry.proofing.sheet.title"
      )}</title></head><body style="font-family: system-ui, sans-serif; padding: 2em;">${translate(
        "sidebar.text-entry.proofing.sheet.building"
      )}</body></html>`
    );
    proofWindow.document.close();

    try {
      const shaper = await this.getShaper();
      if (!shaper) {
        proofWindow.close();
        this._setProofingStatus(
          translate("sidebar.text-entry.proofing.no-shaper"),
          true
        );
        return;
      }

      const sizes = parseWaterfallSizes(
        this._waterfallSizesInput?.value || DEFAULT_WATERFALL_SIZES.join(" ")
      );
      const waterfallLines = await this.sceneModel.shapeTextToPositionedLines(text);
      if (!waterfallLines.length) {
        proofWindow.close();
        this._setProofingStatus(translate("sidebar.text-entry.proofing.no-text"), true);
        return;
      }

      const waterfall = sizes.map((sizePt) => ({
        sizePt,
        positionedLines: waterfallLines,
      }));

      const spacingSamples = [];
      for (const sampleText of SPACING_STRING_PRESETS) {
        const positionedLines =
          await this.sceneModel.shapeTextToPositionedLines(sampleText);
        if (positionedLines.length) {
          spacingSamples.push({ label: sampleText, positionedLines });
        }
      }

      const kerningSamples = [];
      try {
        const kerningController =
          await this.fontController.getKerningController("kern");
        const kerningText = buildKerningProofString(
          kerningController,
          this.fontController.glyphMap
        );
        if (kerningText) {
          const positionedLines =
            await this.sceneModel.shapeTextToPositionedLines(kerningText);
          if (positionedLines.length) {
            kerningSamples.push({ label: kerningText, positionedLines });
          }
        }
      } catch (e) {
        console.warn("Could not add kerning samples to proof sheet", e);
      }

      const fontInfo = await this.fontController.getFontInfo().catch(() => ({}));
      const familyName = fontInfo?.familyName || "Font";
      const metrics = {
        unitsPerEm: this.fontController.unitsPerEm,
        ascender: this.sceneModel.ascender,
        descender: this.sceneModel.descender,
      };

      const html = makeProofSheetHtml({
        familyName,
        text,
        metrics,
        waterfall,
        spacingSamples,
        kerningSamples,
        labels: {
          sheetTitle: translate("sidebar.text-entry.proofing.sheet.title"),
          print: translate("sidebar.text-entry.proofing.sheet.print-button"),
          waterfall: translate("sidebar.text-entry.proofing.sheet.waterfall"),
          spacing: translate("sidebar.text-entry.proofing.sheet.spacing"),
          kerning: translate("sidebar.text-entry.proofing.sheet.kerning"),
        },
      });

      proofWindow.document.open();
      proofWindow.document.write(html);
      proofWindow.document.close();
      proofWindow.focus();
      this._setProofingStatus(translate("sidebar.text-entry.proofing.sheet.ready"));
    } catch (e) {
      console.warn("Could not build proof sheet", e);
      try {
        proofWindow.close();
      } catch {}
      this._setProofingStatus(
        translate("sidebar.text-entry.proofing.sheet.failed"),
        true
      );
    }
  }

  makeProofingElement() {
    const chip = (label, onclick, title, extraClass = "") =>
      html.button(
        {
          type: "button",
          class: `proofing-chip ${extraClass}`.trim(),
          title,
          onclick,
        },
        [label]
      );

    this._waterfallSizesInput = html.input({
      "type": "text",
      "id": "proofing-waterfall-sizes",
      "value": DEFAULT_WATERFALL_SIZES.join(" "),
      "aria-label": translate("sidebar.text-entry.proofing.waterfall-sizes"),
      "title": translate("sidebar.text-entry.proofing.waterfall-sizes-tooltip"),
    });
    this._waterfallSizesInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        this._openProofSheet();
      }
    });

    this._proofingStatusElement = html.div(
      { id: "proofing-status", class: "proofing-status", role: "status" },
      [""]
    );

    return html.div({ id: "proofing-contents" }, [
      html.div({ class: "proofing-group" }, [
        html.label(
          {
            class: "proofing-label",
            for: "proofing-waterfall-sizes",
          },
          [translate("sidebar.text-entry.proofing.waterfall-sizes")]
        ),
        html.div({ class: "proofing-row" }, [
          this._waterfallSizesInput,
          chip(
            translate("sidebar.text-entry.proofing.print-proof-sheet"),
            () => this._openProofSheet(),
            translate("sidebar.text-entry.proofing.print-proof-sheet-tooltip"),
            "proofing-primary"
          ),
        ]),
      ]),
      html.div({ class: "proofing-group" }, [
        html.div({ class: "proofing-label" }, [
          translate("sidebar.text-entry.proofing.spacing-strings"),
        ]),
        html.div(
          { class: "proofing-chips" },
          SPACING_STRING_PRESETS.map((preset) =>
            chip(
              preset,
              () => {
                this._setText(preset);
                this._setProofingStatus(
                  translate("sidebar.text-entry.proofing.preset-applied", preset)
                );
              },
              translate("sidebar.text-entry.proofing.use-preset-tooltip", preset)
            )
          )
        ),
      ]),
      html.div({ class: "proofing-group" }, [
        html.div({ class: "proofing-label" }, [
          translate("sidebar.text-entry.proofing.kerning-strings"),
        ]),
        html.div({ class: "proofing-chips" }, [
          ...KERNING_STRING_PRESETS.map((preset) =>
            chip(
              preset,
              () => {
                this._setText(preset);
                this._setProofingStatus(
                  translate("sidebar.text-entry.proofing.preset-applied", preset)
                );
              },
              translate("sidebar.text-entry.proofing.use-preset-tooltip", preset)
            )
          ),
          chip(
            translate("sidebar.text-entry.proofing.kerning-from-groups"),
            () => this._setKerningStringFromGroups(),
            translate("sidebar.text-entry.proofing.kerning-from-groups-tooltip"),
            "proofing-primary"
          ),
        ]),
      ]),
      this._proofingStatusElement,
    ]);
  }

  makeTextOptionsElement() {
    this.textAlignElement = html.div(
      {
        id: "text-align-menu",
      },
      [
        html.createDomElement("inline-svg", {
          "data-align": "left",
          "src": "/tabler-icons/align-left.svg",
        }),
        html.createDomElement("inline-svg", {
          "class": "selected",
          "data-align": "center",
          "src": "/tabler-icons/align-center.svg",
        }),
        html.createDomElement("inline-svg", {
          "data-align": "right",
          "src": "/tabler-icons/align-right.svg",
        }),
      ]
    );

    for (const el of this.textAlignElement.children) {
      el.onclick = (event) => {
        if (event.target.classList.contains("selected")) {
          return;
        }
        this.textSettings.align = el.dataset.align;
      };
    }

    this.textSettingsController.addKeyListener("align", (event) => {
      this.updateAlignElement(this.textSettings.align);
    });

    this.updateAlignElement(this.textSettings.align);

    const textSizeInput = labeledTextInput(
      translate("sidebar.text-entry.text-layout-options.text-size"),
      this.textSettingsController,
      "textSize",
      {
        formatter: NumberFormatter,
        continuous: false,
        id: "text-size-input",
      }
    );

    const lineHeightInput = labeledTextInput(
      translate("sidebar.text-entry.text-layout-options.line-height"),
      this.textSettingsController,
      "lineHeight",
      {
        formatter: NumberFormatter,
        continuous: false,
        id: "line-height-input",
      }
    );

    return html.div({ id: "text-options-container" }, [
      html.label({ style: "white-space: nowrap; text-align: right;" }, [
        translate("sidebar.text-entry.text-layout-options.align"),
      ]),
      this.textAlignElement,
      ...textSizeInput,
      ...lineHeightInput,
    ]);
  }

  setupTextEntryElement() {
    this.textEntryElement = this.contentElement.querySelector("#text-entry-textarea");
    this.textEntryElement.value = this.textSettings.text;

    const updateTextEntryElementFromModel = (event) => {
      if (event.senderInfo === this) {
        return;
      }
      this.textEntryElement.value = event.newValue;

      // https://github.com/fontra/fontra/issues/754
      // In Safari, setSelectionRange() changes the focus. We don't want that,
      // so we make sure to restore the focus to whatever it was.
      const savedActiveElement = findNestedActiveElement();
      this.textEntryElement.setSelectionRange(0, 0);
      savedActiveElement?.focus();
    };

    this.textSettingsController.addKeyListener(
      "text",
      updateTextEntryElementFromModel,
      true
    );

    this.textEntryElement.addEventListener(
      "input",
      () => {
        this.textSettingsController.setItem("text", this.textEntryElement.value, this);
        this.textSettings.selectedGlyph = null;
      },
      false
    );

    this.textSettingsController.addKeyListener(
      "text",
      (event) => {
        this.adjustTextEntryAlignment();
        this.fixTextEntryHeight();
      },
      false
    );
  }

  updateAlignElement(align) {
    for (const el of this.textAlignElement.children) {
      el.classList.toggle("selected", align === el.dataset.align);
    }
  }

  setupAccordionElement() {
    this.textSettingsController.addKeyListener("textScript", async (event) => {
      const shaper = await this.getShaper();
      if (shaper) {
        this.updateLanguages(shaper.getScriptAndLanguageInfo());
      }
    });

    this.accordion = new Accordion();
    this.accordion.appendStyle(`
      #text-options-container {
        display: grid;
        grid-template-columns: min-content min-content;
        align-items: center;
        gap: 0.5em;
      }

      #text-align-menu {
        display: grid;
        grid-template-columns: auto auto auto;
        justify-content: start;
        gap: 0.25em;
      }

      #text-align-menu > inline-svg {
        width: 1.1rem;
        height: 1.1rem;
        position: relative;
        padding: 0.2em 0.3em 0.2em 0.3em;
        border-radius: 0.4em;
        cursor: pointer;
        user-select: none;
        transition: 120ms;
        box-sizing: content-box; /* FIXME: use border-box */
      }

      #text-align-menu > inline-svg:hover {
        background-color: #c0c0c050;
      }

      #text-align-menu > inline-svg:active {
        background-color: #c0c0c080;
      }

      #text-align-menu > inline-svg.selected {
        background-color: #c0c0c060;
      }

      input[type="text"] {
        background-color: var(--text-input-background-color);
        color: var(--text-input-foreground-color);
        border-radius: 0.25em;
        border: none;
        outline: none;
        padding: 0.1em 0.3em;
        font-family: fontra-ui-regular, sans-serif;
        font-size: 100%;
      }

      .labeled-thing {
        display: flex;
        gap: 0.3em;
        align-items: center;
      }

      #text-size-input,
      #line-height-input {
        width: 4.5em;
      }

      #proofing-contents {
        display: grid;
        gap: 0.65em;
      }

      .proofing-group {
        display: grid;
        gap: 0.25em;
      }

      .proofing-label {
        font-size: 0.9em;
        opacity: 0.85;
      }

      .proofing-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.4em;
      }

      #proofing-waterfall-sizes {
        width: 9em;
      }

      .proofing-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.3em;
      }

      .proofing-chip {
        font: inherit;
        font-family: menlo, monospace;
        font-size: 0.82rem;
        line-height: 1.5;
        padding: 0.05em 0.5em;
        border-radius: 0.45em;
        border: 1px solid #8884;
        background: #8881;
        color: var(--text-color);
        cursor: pointer;
      }

      .proofing-chip:hover {
        background: #8883;
      }

      .proofing-chip:active {
        background: #8884;
      }

      .proofing-chip.proofing-primary {
        font-family: inherit;
        font-size: 0.86rem;
        font-weight: 600;
        background: #2a6fdb22;
        border-color: #2a6fdb88;
      }

      .proofing-chip.proofing-primary:hover {
        background: #2a6fdb38;
      }

      .proofing-status {
        min-height: 1.2em;
        font-size: 0.84em;
        opacity: 0.8;
      }

      .proofing-status.error {
        color: #c62828;
        opacity: 1;
      }

      .features-container {
        display: grid;
        grid-template-columns: min-content auto;
        align-items: center;
        justify-items: start;
        gap: 0.4em;
        padding: 2px;
      }

      .feature-tag-button {
        color: var(--text-color);
        font-family: menlo, monospace;
        cursor: pointer;
        display: grid;
        grid-template-columns: auto auto;
        align-items: center;
        justify-content: start;
        gap: 0.4em;
        width: 100%;
      }

      .feature-tag-button.emulated {
        font-style: oblique;
      }

      .feature-tag-button > .fea-tag {
        background-color: #BBB4;
        padding: 0.1em 0.5em 0.1em 0.5em;
        border-radius: 0.5em;
      }

      .feature-tag-button:hover > .fea-tag {
        background-color: #88888848;
      }

      .feature-tag-button:active > .fea-tag {
        background-color: #88888870;
      }

      .feature-tag-button > .fea-toggle {
        width: 0.65em;
        height: 0.65em;
        border-radius: 1em;
      }

      .feature-tag-button.not-at-default > .fea-toggle {
        outline: 1px solid #AAAA;
        outline-offset: 1px;
      }

      .feature-tag-button.neutral > .fea-toggle {
        background-color: #BBB9;
      }

      .feature-tag-button.on > .fea-toggle {
        background-color: #00BB00;
      }

      .feature-tag-button.off > .fea-toggle {
        background-color: #0000;
      }


      .feature-tag-label {
        color: var(--text-color);
        text-decoration-color: lightgray;
        cursor: pointer;
      }

      icon-button {
        width: 1.3em;
        height: 1.3em;
      }

      #shaping-options-contents {
        display: grid;
        grid-template-columns: min-content minmax(0, 1fr);
        align-items: center;
        gap: 0.5em;
      }

      #shaping-options-contents > .labeled-checkbox {
        grid-column: 1 / span 2;
      }

      #features-errors {
        grid-column: 1 / span 2;
        display: grid;
        grid-template-columns: auto auto;
        justify-content: start;
        align-items: start;
        gap: 0.5em;
        border-radius: 0.5em;
        background-color: #f885;
        padding: 0.25em 0.25em 0.5em 0.25em;
        cursor: pointer;
        color: var(--foreground-color);
      }

      #features-errors.hidden {
        display: none;
      }

      #features-errors > inline-svg {
        display: inline-block;
        width: 1.25em;
        height: 1.25em;
      }

      #features-errors-message {
        overflow: auto;
        margin: 0;
      }

    `);

    this.textScriptOptions = [
      { label: translate("sidebar.text-entry.automatic"), value: null },
    ];
    this.textLanguageOptions = [{ label: "Default (dflt)", value: null }];

    this.accordion.items = [
      {
        id: "text-layout-options-item",
        label: translate("sidebar.text-entry.text-layout-options"),
        open: true,
        content: this.makeTextOptionsElement(),
      },
      {
        id: "proofing-accordion-item",
        label: translate("sidebar.text-entry.proofing"),
        open: true,
        content: this.makeProofingElement(),
      },
      {
        id: "shaping-options-accordion-item",
        label: translate("sidebar.text-entry.text-shaping-options"),
        open: true,

        auxiliaryHeaderElement: makeAccordionHeaderButton({
          icon: "menu-2",
          id: "shaping-options-options-button",
          tooltip: translate("sidebar.text-entry.text-shaping.options.tooltip"),
          onclick: (event) => this.showTextShapingOptionsMenu(event),
        }),

        content: html.div({ id: "shaping-options-contents" }, [
          labeledCheckbox(
            translate("sidebar.text-entry.apply-text-shaping"),
            this.textSettingsController,
            "applyTextShaping",
            { class: "labeled-checkbox" }
          ),
          ...labeledPopupSelect(
            translate("sidebar.text-entry.direction"),
            this.textSettingsController,
            "textDirection",
            [
              { value: null, label: translate("sidebar.text-entry.automatic") },
              {
                value: "ltr",
                label: translate("sidebar.text-entry.direction.left-to-right"),
              },
              {
                value: "rtl",
                label: translate("sidebar.text-entry.direction.right-to-left"),
              },
            ]
          ),
          ...labeledPopupSelect(
            translate("sidebar.text-entry.script"),
            this.textSettingsController,
            "textScript",
            this.textScriptOptions
          ),
          ...labeledPopupSelect(
            translate("sidebar.reference-font.language"),
            this.textSettingsController,
            "textLanguage",
            this.textLanguageOptions
          ),
          html.a(
            {
              id: "features-errors",
              class: "hidden",
              href: "", // will get filled in later
              target: `fontra.fontinfo.${this.editorController.projectIdentifier}`,
            },
            [
              html.createDomElement("inline-svg", {
                src: "/tabler-icons/bug.svg",
              }),
              html.div({ id: "features-errors-message" }, [""]),
            ]
          ),
        ]),
      },
      {
        id: "gsub-features-accordion-item",
        label: translate("sidebar.text-entry.section.substitution"),
        open: true,
        hidden: true,
        content: html.div(
          { class: "features-container", id: "gsub-features-contents" },
          []
        ),
        auxiliaryHeaderElement: this._makeResetFeaturesButton("GSUB"),
      },
      {
        id: "gpos-emulated-features-accordion-item",
        label: translate("sidebar.text-entry.section.positioning-from-font-data"),
        open: true,
        hidden: true,
        content: html.div(
          { class: "features-container", id: "gpos-emulated-features-contents" },
          []
        ),
        auxiliaryHeaderElement: this._makeResetFeaturesButton("GPOS-emulated"),
      },
      {
        id: "gpos-features-accordion-item",
        label: translate("sidebar.text-entry.section.positioning"),
        open: true,
        hidden: true,
        content: html.div(
          { class: "features-container", id: "gpos-features-contents" },
          []
        ),
        auxiliaryHeaderElement: this._makeResetFeaturesButton("GPOS"),
      },
    ];

    const placeHolder = this.contentElement.querySelector("#text-settings-accordion");
    placeHolder.replaceWith(this.accordion);
  }

  showTextShapingOptionsMenu(event) {
    const menuItems = [
      {
        title: "Disable ad-hoc mark detection",
        callback: () => {
          applicationSettingsController.model.disableAdHocMarks =
            !applicationSettingsController.model.disableAdHocMarks;
        },
        checked: applicationSettingsController.model.disableAdHocMarks,
      },
    ];

    const button = this.accordion.querySelector("#shaping-options-options-button");
    const buttonRect = button.getBoundingClientRect();
    showMenu(menuItems, { x: buttonRect.left, y: buttonRect.bottom });
  }

  updateShaperError(error, errorMessage) {
    const errorElement = this.accordion.querySelector("#features-errors");
    const messageElement = this.accordion.querySelector("#features-errors-message");
    errorElement.classList.toggle("hidden", !error);
    messageElement.innerText = error ?? "";

    if (errorMessage) {
      const opentypeFeaturesURL = new URL(window.location);
      opentypeFeaturesURL.pathname = "fontinfo.html";
      opentypeFeaturesURL.hash = `#opentype-feature-code-panel#C${errorMessage.span[0]}-${errorMessage.span[1]}`;
      errorElement.href = opentypeFeaturesURL;
    }
  }

  updateFeatures(shaper) {
    if (!shaper) {
      return;
    }

    const gsubFeatureInfo = shaper.getFeatureInfo("GSUB");
    const gposEmulatedFeatureInfo = shaper.getFeatureInfo("GPOS-emulated");
    const gposFeatureInfo = shaper.getFeatureInfo("GPOS");
    const scriptAndLanguageInfo = shaper.getScriptAndLanguageInfo();

    this.textScriptOptions.splice(
      0,
      Infinity,
      { label: translate("sidebar.text-entry.automatic"), value: null },
      ...Object.keys(scriptAndLanguageInfo).map((script) => ({
        label: `${scripts[script] ?? script} (${script.trim()})`,
        value: script,
      }))
    );

    if (
      this.textSettings.textScript &&
      !this.textScriptOptions.find(
        (item) => item.value === this.textSettings.textScript
      )
    ) {
      this.textSettings.textScript = null;
    }

    this.updateLanguages(scriptAndLanguageInfo);

    for (const [info, element, accordionItem] of [
      [gsubFeatureInfo, this.gsubFeaturesElement, this.gsubFeaturesItem],
      [
        gposEmulatedFeatureInfo,
        this.gposEmulatedFeaturesElement,
        this.gposEmulatedFeaturesItem,
      ],
      [gposFeatureInfo, this.gposFeaturesElement, this.gposFeaturesItem],
    ]) {
      const tags = Object.keys(info).sort();
      accordionItem.hidden = !tags.length;

      element.innerHTML = "";

      tags.forEach((tag) => {
        const cleanTag = tag.slice(0, 4); // strip "-emulated"
        const [featureDescription, url] = features[cleanTag] ?? ["", null];
        const label = info[tag]?.uiLabelName || featureDescription;

        // TODO: fix this for vertical layout once we support it.
        const emulateDefaultValue = info[tag]?.defaultOn ?? true;
        const defaultValue =
          horizontalOnFeatures.has(tag) && emulateDefaultValue
            ? true
            : dynamicFeatures.has(tag)
              ? undefined
              : false;

        element.append(
          ...featureTagButton(this.textSettingsController, tag, label, {
            url,
            defaultValue,
          })
        );
      });
    }
  }

  updateLanguages(scriptAndLanguageInfo) {
    const { textScript, textLanguage } = this.textSettingsController.model;
    const languages = textScript ? scriptAndLanguageInfo[textScript] || [] : [];
    const languageOptions = languages.map((language) => ({
      label: `${languages[language] || language} (${language.trim()})`,
      value: language,
    }));

    if (textLanguage && !languages.includes(textLanguage)) {
      this.textSettingsController.model.textLanguage = null;
    }

    this.textLanguageOptions.splice(1, Infinity, ...languageOptions);
  }

  fixTextEntryHeight() {
    // This adapts the text entry height to its content
    this.textEntryElement.style.height = "auto";
    this.textEntryElement.style.height = this.textEntryElement.scrollHeight + 14 + "px";
  }

  adjustTextEntryAlignment() {
    if (!this.textEntryElement.value) {
      return;
    }
    // Set the writing direction based on the first Letter in the text
    for (const char of this.textEntryElement.value) {
      const codePoint = char.codePointAt(0);
      const info = getGlyphInfoFromCodePoint(codePoint);
      if (info?.category === "Letter") {
        this.textEntryElement.dir = info?.direction == "RTL" ? "rtl" : "ltr";
        break;
      }
    }
  }

  setupIntersectionObserver() {
    const observer = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.intersectionRatio > 0) {
            this.fixTextEntryHeight();
          }
        });
      },
      {
        root: document.documentElement,
      }
    );
    observer.observe(this.textEntryElement);
  }

  focusTextEntry() {
    this.textEntryElement.focus();
  }

  async toggle(on, focus) {
    if (focus) {
      this.focusTextEntry();
    }
  }
}

function featureTagButton(controller, featureTag, label, options) {
  const controllerKey = options?.key ?? "featureSettings";
  let state = controller.model[controllerKey]?.[featureTag];
  const id = options?.id ?? `features-button-${featureTag}`;

  const updateState = () => {
    buttonElement.classList.toggle("tri-state", options.defaultValue === undefined);
    buttonElement.classList.remove("neutral");
    buttonElement.classList.remove("on");
    buttonElement.classList.remove("off");
    buttonElement.classList.toggle("not-at-default", state !== undefined);
    switch (state === undefined ? options.defaultValue : state) {
      case undefined:
        buttonElement.classList.add("neutral");
        break;
      case false:
        buttonElement.classList.add("off");
        break;
      default:
        buttonElement.classList.add("on");
    }
  };

  const toggleState = (reverse = false) => {
    if (options.defaultValue !== undefined) {
      state = state === undefined ? !options.defaultValue : !state;
    } else {
      switch (state) {
        case undefined:
          state = reverse ? false : true;
          break;
        case false:
          state = reverse ? true : undefined;
          break;
        default:
          state = reverse ? undefined : false;
      }
    }

    const features = { ...controller.model[controllerKey] };

    if (state !== options.defaultValue) {
      features[featureTag] = state;
    } else {
      delete features[featureTag];
    }

    controller.model[controllerKey] = features;
  };

  const buttonElement = html.div(
    {
      class: "feature-tag-button",
      onclick: (event) => toggleState(event.altKey),
    },
    [
      html.div({ class: "fea-toggle" }),
      html.div({ class: "fea-tag" }, [
        featureTag.slice(0, 4).replaceAll(" ", "\u00A0"), // no-break space
      ]),
    ]
  );

  if (featureTag.endsWith("-emulated")) {
    buttonElement.classList.add("emulated");
  }

  const labelElement = (options?.url ? html.a : html.div)(
    { class: "feature-tag-label", href: options?.url, target: "_blank" },
    [label]
  );

  updateState();

  return [buttonElement, labelElement];
}

customElements.define("panel-text-entry", TextEntryPanel);
