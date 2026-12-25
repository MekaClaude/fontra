/**
 * panel-stroke — weight, ends and corners of the selected lines, and the button
 * that turns them into shapes. All the work is done by the stroke tool.
 */
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import {
  STROKE_CAPS,
  STROKE_JOINS,
  STROKE_WEIGHT_MAX,
  STROKE_WEIGHT_MIN,
  getContourStroke,
} from "@fontra/core/stroke-expand.js";
import { STROKE_TOOL_IDENTIFIER } from "./edit-tools-stroke.js";
import Panel from "./panel.js";

const SLIDER_MAX = 300; // Larger weights can be typed

const icon = (content) =>
  `<svg viewBox="0 0 32 20" width="32" height="20" fill="none" stroke="currentColor">${content}</svg>`;

const ICONS = {
  "cap-butt": icon(
    `<path d="M10,10H32" stroke-width="10" opacity=".45"/><path d="M10,10H32"/>`
  ),
  "cap-round": icon(
    `<path d="M10,10H40" stroke-width="10" stroke-linecap="round" opacity=".45"/><path d="M10,10H32"/>`
  ),
  "cap-square": icon(
    `<path d="M10,10H40" stroke-width="10" stroke-linecap="square" opacity=".45"/><path d="M10,10H32"/>`
  ),
  "join-miter": icon(
    `<path d="M10,24V8H34" stroke-width="10" stroke-linejoin="miter" opacity=".45"/><path d="M10,24V8H34"/>`
  ),
  "join-round": icon(
    `<path d="M10,24V8H34" stroke-width="10" stroke-linejoin="round" opacity=".45"/><path d="M10,24V8H34"/>`
  ),
  "join-bevel": icon(
    `<path d="M10,24V8H34" stroke-width="10" stroke-linejoin="bevel" opacity=".45"/><path d="M10,24V8H34"/>`
  ),
};

export default class StrokePanel extends Panel {
  identifier = "stroke-weight";
  inlineSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M40,56H216" stroke-width="10"/><path d="M40,112H216" stroke-width="24"/><path d="M40,184H216" stroke-width="44"/></svg>`;

  static styles = `
    .stroke-panel { display: flex; flex-direction: column; gap: 0.5em; }
    .title { font-weight: bold; }
    .row { display: grid; grid-template-columns: minmax(4em, max-content) minmax(0, 1fr) auto; gap: 0.6em; align-items: center; }
    .row input[type="range"] { width: 100%; min-width: 0; accent-color: var(--fontra-red-color, #f11759); }
    .row input[type="number"] {
      width: 4em; box-sizing: border-box; padding: 0.3em 0.5em; border: none; border-radius: 0.3em;
      font: inherit; color: inherit; background-color: var(--text-input-background-color);
    }
    .choices { grid-column: 2 / 4; display: flex; gap: 0.3em; }
    button {
      font: inherit; color: inherit; cursor: pointer; border: none; border-radius: 0.4em;
      padding: 0.4em 0.5em; background-color: var(--text-input-background-color);
    }
    .choices button { flex: 1; min-width: 0; display: grid; place-items: center; padding: 0.15em; }
    button:focus-visible, input:focus-visible { outline: 2px solid var(--fontra-red-color, #f11759); }
    button[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--fontra-red-color, #f11759); }
    button:disabled { opacity: 0.4; cursor: default; }
    .convert { padding: 0.45em; font-weight: bold; }
    .hint { opacity: 0.65; font-size: 0.9em; line-height: 1.4; }
  `;

  constructor(editorController) {
    super(editorController);
    this.sceneController = editorController.sceneController;
    this.sceneController.sceneSettingsController.addKeyListener(
      ["selectedGlyph", "selectedGlyphName", "selection", "glyphLocation"],
      () => this.scheduleUpdate()
    );
    this.sceneController.addCurrentGlyphChangeListener(() => this.scheduleUpdate());
  }

  get tool() {
    return this.editorController.tools?.[STROKE_TOOL_IDENTIFIER];
  }

  getContentElement() {
    const input = (type, max) =>
      html.input({
        "type": type,
        "min": STROKE_WEIGHT_MIN,
        "max": max,
        "step": 1,
        "aria-label": translate("sidebar.stroke-weight.weight"),
      });

    this.slider = input("range", SLIDER_MAX);
    this.number = input("number", STROKE_WEIGHT_MAX);
    this.slider.oninput = () => {
      this.number.value = this.slider.value;
      this.tool.previewStroke(this.tool.getSelectedContours(), {
        weight: this.slider.valueAsNumber,
      });
    };
    this.slider.onchange = () => this.apply({ weight: this.slider.valueAsNumber });
    this.number.onchange = () => {
      if (Number.isFinite(this.number.valueAsNumber)) {
        this.apply({ weight: this.number.valueAsNumber });
      } else {
        this.updateControls();
      }
    };

    this.choiceButtons = [];
    const choices = (property, values) =>
      html.div({ class: "row" }, [
        html.span({}, [translate(`sidebar.stroke-weight.${property}`)]),
        html.div(
          { class: "choices" },
          values.map((value) => {
            const label = translate(`sidebar.stroke-weight.${property}.${value}`);
            const button = html.button(
              {
                "title": label,
                "aria-label": label,
                "onclick": () => this.apply({ [property]: value }),
              },
              []
            );
            button.innerHTML = ICONS[`${property}-${value}`];
            this.choiceButtons.push({ button, property, value });
            return button;
          })
        ),
      ]);

    this.convertButton = html.button(
      { class: "convert", onclick: () => this.tool.convertToShape() },
      [translate("action.convert-stroke-to-shape")]
    );
    this.removeButton = html.button(
      { onclick: () => this.tool.removeStroke(this.tool.getSelectedContours()) },
      [translate("sidebar.stroke-weight.remove")]
    );

    return html.div({ class: "panel" }, [
      html.div(
        { class: "panel-section panel-section--flex panel-section--scrollable" },
        [
          html.div({ class: "stroke-panel" }, [
            html.div({ class: "title panel-title" }, [
              translate("sidebar.stroke-weight"),
            ]),
            html.div({ class: "row" }, [
              html.span({}, [translate("sidebar.stroke-weight.weight")]),
              this.slider,
              this.number,
            ]),
            choices("cap", STROKE_CAPS),
            choices("join", STROKE_JOINS),
            this.convertButton,
            this.removeButton,
            html.div({ class: "hint" }, [translate("sidebar.stroke-weight.hint")]),
          ]),
        ]
      ),
    ]);
  }

  async apply(properties) {
    await this.tool.applyStroke(this.tool.getSelectedContours(), properties);
    this.updateControls();
  }

  async toggle(on, focus) {
    if (on) {
      this.updateControls();
    }
  }

  scheduleUpdate() {
    // Selection and glyph changes come in bursts; one update per frame will do
    this._updateRequest ??= requestAnimationFrame(() => {
      delete this._updateRequest;
      this.updateControls();
    });
  }

  updateControls() {
    const tool = this.tool;
    if (!tool || !this.contentElement.offsetParent) {
      return; // Not visible
    }
    const stroke = tool.getCurrentStroke();
    if (this.shadowRoot.activeElement !== this.number) {
      this.number.value = stroke.weight;
    }
    this.slider.value = stroke.weight;
    for (const { button, property, value } of this.choiceButtons) {
      button.setAttribute("aria-pressed", stroke[property] === value);
    }
    this.convertButton.disabled = !tool.getConvertibleContours().length;
    this.removeButton.disabled = !tool
      .getSelectedContours()
      .some((i) => getContourStroke(tool.path, i));
  }
}

customElements.define("panel-stroke-weight", StrokePanel);
