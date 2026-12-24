import {
  getGlyphInfoFromCodePoint,
  getGlyphInfoFromGlyphName,
} from "@fontra/core/glyph-data.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { splitGlyphNameExtension } from "@fontra/core/utils.ts";
import { categorizeGlyph, GLYPH_CATEGORIES } from "./glyph-categories.js";
import Panel from "./panel.js";

// A short list of glyph categories, with counts. Choosing one narrows down the
// glyph list of the glyph search panel.
export default class GlyphCategoriesPanel extends Panel {
  identifier = "glyph-categories";
  inlineSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M87.24,52.59a8,8,0,0,0-14.48,0l-64,136a8,8,0,1,0,14.48,6.81L39.9,160h80.2l16.66,35.4a8,8,0,1,0,14.48-6.81ZM47.43,144,80,74.79,112.57,144ZM200,96c-12.76,0-22.73,3.47-29.63,10.32a8,8,0,0,0,11.26,11.36c3.8-3.77,10-5.68,18.37-5.68,13.23,0,24,9,24,20v3.22A42.76,42.76,0,0,0,200,128c-22.06,0-40,16.15-40,36s17.94,36,40,36a42.73,42.73,0,0,0,24-7.25,8,8,0,0,0,16-.75V132C240,112.15,222.06,96,200,96Zm0,88c-13.23,0-24-9-24-20s10.77-20,24-20,24,9,24,20S213.23,184,200,184Z"/></svg>`;

  static styles = `
    .categories {
      display: grid;
      padding: 0.3em 0.5em 0.6em 0.5em;
    }
    button {
      display: flex;
      justify-content: space-between;
      font: inherit;
      color: inherit;
      text-align: start;
      background: none;
      border: none;
      border-radius: 0.4em;
      padding: 0.35em 0.7em;
      cursor: pointer;
    }
    button:hover {
      background-color: #8882;
    }
    button[aria-pressed="true"] {
      background-color: #0d99ff30;
      font-weight: bold;
    }
    button:focus-visible {
      outline: 2px solid #0d99ff;
    }
  `;

  selected = "all";

  constructor(editorController) {
    super(editorController);
    this.fontController.ensureInitialized.then(() => {
      this.fontController.addChangeListener({ glyphMap: null }, () => this.update());
      this.update();
    });
  }

  getContentElement() {
    this.listElement = html.div({ class: "categories" });
    return this.listElement;
  }

  select(category) {
    this.selected = category;
    this.editorController
      .getSidebarPanel("glyph-search")
      ?.setGlyphFilter(
        category === "all"
          ? null
          : (glyphName, codePoints) => getCategory(glyphName, codePoints) === category
      );
    this.update();
  }

  update() {
    const counts = {};
    let total = 0;
    for (const [glyphName, codePoints] of Object.entries(
      this.fontController.glyphMap
    )) {
      const category = getCategory(glyphName, codePoints);
      counts[category] = (counts[category] ?? 0) + 1;
      total++;
    }
    counts.all = total;

    this.listElement.replaceChildren(
      ...["all", ...GLYPH_CATEGORIES]
        .filter((category) => counts[category] || category === this.selected)
        .map((category) =>
          html.button(
            {
              type: "button",
              ariaPressed: `${category === this.selected}`,
              onclick: () => this.select(category),
            },
            [
              html.span({}, [translate(`sidebar.glyph-categories.${category}`)]),
              html.span({}, [`${counts[category] ?? 0}`]),
            ]
          )
        )
    );
  }
}

function getCategory(glyphName, codePoints) {
  const [baseGlyphName] = splitGlyphNameExtension(glyphName);
  const info =
    getGlyphInfoFromGlyphName(glyphName) ??
    (codePoints?.length ? getGlyphInfoFromCodePoint(codePoints[0]) : undefined) ??
    getGlyphInfoFromGlyphName(baseGlyphName);
  return categorizeGlyph(info);
}

customElements.define("panel-glyph-categories", GlyphCategoriesPanel);
