import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { consolidateCalls } from "@fontra/core/utils.ts";
import Panel from "./panel.js";
import {
  getPreviewColors,
  PALETTES,
  previewColorsController,
  swapPreviewColors,
} from "./preview-colors.js";
import { addThemeListener, fillCanvas } from "./studio-canvas.js";

const MARGIN = 12;
const MIN_PIXELS_PER_EM = 28;

// The current line of text, filled and without any of the editing decorations.
// Click a glyph to select it.
export default class PreviewPanel extends Panel {
  identifier = "preview";
  inlineSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M247.31,124.76c-.35-.79-8.82-19.58-27.65-38.41C194.57,61.26,162.88,48,128,48S61.43,61.26,36.34,86.35C17.51,105.18,9,124,8.69,124.76a8,8,0,0,0,0,6.5c.35.79,8.82,19.57,27.65,38.4C61.43,194.74,93.12,208,128,208s66.57-13.26,91.66-38.34c18.83-18.83,27.3-37.61,27.65-38.4A8,8,0,0,0,247.31,124.76ZM128,192c-30.78,0-57.67-11.19-79.93-33.25A133.47,133.47,0,0,1,25,128,133.33,133.33,0,0,1,48.07,97.25C70.33,75.19,97.22,64,128,64s57.67,11.19,79.93,33.25A133.46,133.46,0,0,1,231.05,128C223.84,141.46,192.43,192,128,192Zm0-112a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Z"/></svg>`;

  static styles = `
    .preview {
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
    }
    .line {
      flex: 1;
      min-height: 0;
      overflow: hidden;
      color: var(--ui-element-foreground-color);
    }
    .colors {
      display: flex;
      flex: none;
      gap: 0.2em;
      padding: 0.2em 0.6em;
      font-size: 0.85em;
    }
    .colors > button {
      display: flex;
      align-items: center;
      gap: 0.4em;
      padding: 0.15em 0.6em;
      font: inherit;
      color: inherit;
      white-space: nowrap;
      background: none;
      border: none;
      border-radius: 0.45em;
      cursor: pointer;
    }
    .colors > button:hover {
      background-color: color-mix(in srgb, currentColor 10%, transparent);
    }
    .colors > button[aria-pressed="true"] {
      background-color: color-mix(in srgb, currentColor 18%, transparent);
    }
    .colors inline-svg {
      display: block;
      width: 1.4em;
      height: 1.4em;
    }
    canvas {
      display: block;
      cursor: pointer;
    }
  `;

  constructor(editorController) {
    super(editorController);
    this.sceneModel = editorController.sceneModel;
    this.sceneSettingsController = editorController.sceneSettingsController;
    this.sceneSettings = this.sceneSettingsController.model;

    this.requestDraw = consolidateCalls(() => this.draw());
    this.sceneSettingsController.addKeyListener(
      ["positionedLines", "selectedGlyph"],
      this.requestDraw
    );
    addThemeListener(this.requestDraw);
    previewColorsController.addListener(() => this.updateColors());
    this.updateColors();
    // This also takes care of the panel being opened
    new ResizeObserver(this.requestDraw).observe(this.lineElement);
  }

  getContentElement() {
    this.canvas = html.createDomElement("canvas", {
      role: "img",
      ariaLabel: translate("sidebar.preview"),
      onclick: (event) => this.selectGlyphAt(event.offsetX),
    });
    this.lineElement = html.div({ class: "line" }, [this.canvas]);
    const { model } = previewColorsController;
    this.paletteButtons = PALETTES.map((palette) =>
      html.button({ type: "button", onclick: () => (model.palette = palette) }, [
        translate(`preview-colors.${palette}`),
      ])
    );
    const swap = translate("preview-colors.swap");
    this.swapButton = html.button(
      { type: "button", title: swap, ariaLabel: swap, onclick: swapPreviewColors },
      [html.createDomElement("inline-svg", { src: "/images/studio-swap.svg" })]
    );
    return html.div({ class: "preview" }, [
      this.lineElement,
      html.div(
        {
          class: "colors",
          role: "group",
          ariaLabel: translate("preview-colors.title"),
        },
        [...this.paletteButtons, this.swapButton]
      ),
    ]);
  }

  updateColors() {
    const { palette, swapped } = previewColorsController.model;
    for (const [index, button] of this.paletteButtons.entries()) {
      button.ariaPressed = `${PALETTES[index] === palette}`;
    }
    this.swapButton.ariaPressed = `${swapped}`;
    this.requestDraw();
  }

  get glyphs() {
    const lineIndex = this.sceneSettings.selectedGlyph?.lineIndex ?? 0;
    const line = this.sceneSettings.positionedLines[lineIndex];
    return line?.glyphs ?? [];
  }

  draw() {
    const { clientWidth: width, clientHeight: height } = this.lineElement;
    if (!width || !height) {
      return;
    }
    // The theme's colors are those of the card
    const { palette, swapped } = previewColorsController.model;
    const { foreground, background } =
      palette === "theme" && !swapped ? {} : getPreviewColors();
    this.lineElement.style.color = foreground ?? "";
    this.lineElement.style.backgroundColor = background ?? "";

    const glyphs = this.glyphs;
    fillCanvas(this.canvas, width, height, (context) => {
      if (!glyphs.length) {
        return;
      }
      const { ascender, descender } = this.sceneModel;
      const advance = (glyph) => glyph.glyph.xAdvance ?? 0;
      const start = Math.min(...glyphs.map((glyph) => glyph.x));
      const end = Math.max(...glyphs.map((glyph) => glyph.x + advance(glyph)));

      // Fit the line in the panel, unless that makes it too small to judge
      const lineHeight = ascender - descender || 1000;
      const scale = Math.min(
        (height - 14) / lineHeight,
        Math.max(
          (width - 2 * MARGIN) / (end - start || 1),
          MIN_PIXELS_PER_EM / this.fontController.unitsPerEm
        )
      );

      let offset = MARGIN;
      const overflow = (end - start) * scale + 2 * MARGIN - width;
      const selected = this.sceneModel.getSelectedPositionedGlyph();
      if (overflow > 0 && selected) {
        // The line does not fit: scroll to the selected glyph
        const center = (selected.x + advance(selected) / 2 - start) * scale;
        offset = MARGIN - Math.min(Math.max(center + MARGIN - width / 2, 0), overflow);
      }
      this.view = { scale, start, offset };

      context.translate(offset, (height - lineHeight * scale) / 2 + ascender * scale);
      context.scale(scale, -scale);
      context.translate(-start, -glyphs[0].y);
      for (const { x, y, glyph } of glyphs) {
        const left = (x - start) * scale + offset;
        if (left > width || left + (glyph.xAdvance ?? 0) * scale < 0) {
          continue; // Out of sight
        }
        context.save();
        context.translate(x, y);
        context.fill(glyph.flattenedPath2d);
        context.restore();
      }
    });
  }

  selectGlyphAt(canvasX) {
    if (!this.view) {
      return;
    }
    const { scale, start, offset } = this.view;
    const x = (canvasX - offset) / scale + start;
    const glyphIndex = this.glyphs.findIndex(
      (glyph) => x >= glyph.x && x < glyph.x + (glyph.glyph.xAdvance ?? 0)
    );
    if (glyphIndex < 0) {
      return;
    }
    const selectedGlyph = this.sceneSettings.selectedGlyph;
    this.sceneSettings.selectedGlyph = {
      lineIndex: selectedGlyph?.lineIndex ?? 0,
      glyphIndex,
      isEditing: !!selectedGlyph?.isEditing,
    };
  }
}

customElements.define("panel-preview", PreviewPanel);
