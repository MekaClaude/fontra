import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import {
  consolidateCalls,
  makeUPlusStringFromCodePoint,
  round,
} from "@fontra/core/utils.ts";

const GAP = 14;
const TABS_WIDTH = 48; // the panel tabs at both sides

// A small box below the selected glyph with its name and metrics. The metrics
// can be edited in the Selection info panel, which opens with a click.
export class StudioInfoBox {
  constructor(editorController) {
    this.editorController = editorController;
    this.canvasController = editorController.canvasController;
    this.sceneModel = editorController.sceneModel;
    this.sceneSettings = editorController.sceneSettings;

    const value = (key) =>
      (this[key] = html.span({ title: translate(`studio.info-box.${key}`) }));
    this.element = html.button(
      {
        type: "button",
        class: "studio-info-box",
        hidden: true,
        onclick: () => editorController.studio.setOpen("selection-info", true),
      },
      [value("name"), value("unicode"), value("left"), value("width"), value("right")]
    );
    document.querySelector(".main-overlay-container").append(this.element);

    this.requestUpdate = consolidateCalls(() => this.update());
    editorController.sceneSettingsController.addKeyListener(
      ["positionedLines", "selectedGlyph", "viewBox"],
      this.requestUpdate
    );
    editorController.registerToolChangeListener(this.requestUpdate);
  }

  set visible(onOff) {
    this._visible = onOff;
    this.requestUpdate();
  }

  update() {
    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
    // The metrics tool shows the same numbers on its own handles
    const isMetricsTool = this.editorController.selectedToolIdentifier?.match(
      /sidebearing|kerning|metrics/
    );
    const isShown = this._visible && positionedGlyph?.glyph && !isMetricsTool;
    this.element.hidden = !isShown;
    if (!isShown) {
      return;
    }

    const { x, y, glyph, glyphName, character } = positionedGlyph;
    const codePoint =
      this.editorController.fontController.glyphMap[glyphName]?.[0] ??
      character?.codePointAt(0);
    this.name.textContent = glyphName;
    this.unicode.textContent = codePoint ? makeUPlusStringFromCodePoint(codePoint) : "";
    const number = (value) => (value === undefined ? "–" : `${round(value, 1)}`);
    this.left.textContent = number(glyph.leftMargin);
    this.width.textContent = number(glyph.xAdvance);
    this.right.textContent = number(glyph.rightMargin);

    const point = this.canvasController.canvasPoint({
      x: x + (glyph.xAdvance ?? 0) / 2,
      y: y + this.sceneModel.descender,
    });
    // Stay in view when the glyph is larger than the canvas
    const { canvasWidth, canvasHeight } = this.canvasController;
    const { offsetWidth, offsetHeight } = this.element;
    const clamp = (value, max, margin, minimum = margin) =>
      Math.max(minimum, Math.min(value, max - margin));
    const left = clamp(
      point.x - offsetWidth / 2,
      canvasWidth - offsetWidth,
      TABS_WIDTH
    );
    const toolBar = this.editorController.studio.toolBar.element;
    const isToolBarFloating = toolBar.parentElement === this.element.parentElement;
    const belowToolBar = isToolBarFloating
      ? toolBar.offsetTop + toolBar.offsetHeight + GAP / 2
      : GAP;
    // Stay clear of the tools, which may float over the canvas
    const tools = this.editorController.studio.floatingTools;
    const toolsMargin = (place, margin) =>
      tools?.place === place ? tools.rect.height + 1.5 * GAP : margin;
    const top = clamp(
      point.y + GAP,
      canvasHeight - offsetHeight,
      toolsMargin("bottom", GAP),
      toolsMargin("top", belowToolBar)
    );
    this.element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }
}
