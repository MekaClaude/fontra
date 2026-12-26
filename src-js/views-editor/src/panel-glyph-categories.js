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
  iconPath = "/images/panel-categories.svg";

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
