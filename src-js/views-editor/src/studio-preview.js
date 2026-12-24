import { themeController } from "@fontra/core/theme-settings.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { consolidateCalls } from "@fontra/core/utils.ts";

const MARGIN = 16;

// The strip below the canvas: the current line of text, filled and without any
// of the editing decorations. Click a glyph to select it.
export class StudioPreview {
  constructor(editorController) {
    this.sceneModel = editorController.sceneModel;
    this.sceneSettingsController = editorController.sceneSettingsController;
    this.sceneSettings = this.sceneSettingsController.model;

    this.canvas = html.createDomElement("canvas", {
      role: "img",
      ariaLabel: translate("studio.preview"),
      onclick: (event) => this.selectGlyphAt(event.offsetX),
    });
    this.element = html.div({ class: "studio-preview" }, [this.canvas]);

    this.requestDraw = consolidateCalls(() => this.draw());
    this.sceneSettingsController.addKeyListener(
      ["positionedLines", "selectedGlyph"],
      this.requestDraw
    );
    addThemeListener(this.requestDraw);
    new ResizeObserver(this.requestDraw).observe(this.element);
  }

  set visible(onOff) {
    this.element.hidden = !onOff;
    this.requestDraw();
  }

  get glyphs() {
    const lineIndex = this.sceneSettings.selectedGlyph?.lineIndex ?? 0;
    const line = this.sceneSettings.positionedLines[lineIndex];
    return line?.glyphs ?? [];
  }

  draw() {
    const { clientWidth: width, clientHeight: height } = this.element;
    if (!width || !height) {
      return;
    }
    const glyphs = this.glyphs;
    fillCanvas(this.canvas, width, height, (context) => {
      if (!glyphs.length) {
        return;
      }
      const { ascender, descender } = this.sceneModel;
      const scale = (height - 14) / (ascender - descender || 1000);
      const advance = (glyph) => glyph.glyph.xAdvance ?? 0;
      const start = Math.min(...glyphs.map((glyph) => glyph.x));
      const end = Math.max(...glyphs.map((glyph) => glyph.x + advance(glyph)));

      let offset = MARGIN;
      const overflow = (end - start) * scale + 2 * MARGIN - width;
      const selected = this.sceneModel.getSelectedPositionedGlyph();
      if (overflow > 0 && selected) {
        // The line does not fit: scroll to the selected glyph
        const center = (selected.x + advance(selected) / 2 - start) * scale;
        offset = MARGIN - Math.min(Math.max(center + MARGIN - width / 2, 0), overflow);
      }
      this.view = { scale, start, offset };

      context.translate(offset, 7 + ascender * scale);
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

// Call `listener` when the colors change, in our settings or in the system's
export function addThemeListener(listener) {
  themeController.addListener(listener);
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", listener);
}

// Size a canvas for the screen's pixel density and draw in the text color
export function fillCanvas(canvas, width, height, drawFunc) {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const context = canvas.getContext("2d");
  context.scale(ratio, ratio);
  context.fillStyle = getComputedStyle(canvas).color;
  drawFunc(context);
}
