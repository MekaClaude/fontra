import { translate } from "@fontra/core/localization.js";
import { pointInRect } from "@fontra/core/rectangle.ts";
import { MenuItemDivider } from "@fontra/web-components/menu-panel.js";
import { BaseTool, shouldInitiateDrag } from "./edit-tools-base.js";
import {
  getCaretX,
  getCharacterIndexAtX,
  getFrameLabel,
  getFrameText,
  getTextFramesState,
  removeFrame,
} from "./text-frame-data.js";
import { registerVisualizationLayerDefinition } from "./visualization-layer-definitions.js";

const CARET_BLINK_TIME = 530; // milliseconds

// Click on the canvas to add a piece of text there, or click a piece of text to
// type in it. See text-frame-data.js.
export class TextTool extends BaseTool {
  iconPath = "/phosphor-icons/text-t.svg";
  identifier = "text-tool";
  defaultShortCut = { baseKey: "t" };

  constructor(editor) {
    super(editor);
    this.textFrames = this.sceneController.textFrames;
    this.typing = new CanvasTyping(this);
  }

  activate() {
    super.activate();
    this.sceneSettings.selectedGlyph = undefined;
    this.sceneController.hoveredGlyph = undefined;
    this.sceneModel.isTextToolActive = true;
  }

  deactivate() {
    super.deactivate();
    this.typing.stop();
    this.sceneModel.isTextToolActive = false;
  }

  setCursor(cursor = "text") {
    this.canvasController.canvas.style.cursor = cursor;
  }

  handleHover(event) {
    const point = this.sceneController.localPoint(event);
    const isOnLabel = getTextFrameLabelAtPoint(this.sceneModel, point) !== undefined;
    this.setCursor(isOnLabel ? "move" : "text");
  }

  async handleDrag(eventStream, initialEvent) {
    // Keep the focus where it is while the user clicks around in the text
    initialEvent.preventDefault();
    const { sceneController, sceneModel, textFrames, typing } = this;
    const point = sceneController.localPoint(initialEvent);

    const labelFrameId = getTextFrameLabelAtPoint(sceneModel, point);
    if (labelFrameId !== undefined) {
      if (await shouldInitiateDrag(eventStream, initialEvent)) {
        await textFrames.handleDrag(eventStream, initialEvent, labelFrameId);
      } else {
        this.editTextFrame(labelFrameId);
      }
      return;
    }

    const frameId = sceneModel.textFrameAtPoint(point);
    if (frameId === undefined) {
      eventStream.done();
      if (typing.isActive) {
        typing.stop();
      } else {
        const before = textFrames.state;
        textFrames.add({ x: point.x, y: point.y });
        typing.start(before);
      }
      return;
    }

    if (frameId !== textFrames.state.activeId) {
      typing.stop();
    }
    textFrames.activate(frameId);
    const start = typing.getOffsetAtPoint(point);
    typing.start();
    if (initialEvent.detail === 2 || initialEvent.myTapCount === 2) {
      eventStream.done();
      typing.selectWord(start);
      return;
    }
    typing.select(start, start);
    for await (const event of eventStream) {
      if (event.x !== undefined) {
        const end = typing.getOffsetAtPoint(sceneController.localPoint(event));
        typing.select(start, end);
      }
    }
    typing.focus();
  }

  editTextFrame(id) {
    this.typing.stop();
    this.textFrames.activate(id);
    this.typing.start();
    this.typing.select(0, this.sceneSettings.text.length);
  }

  getContextMenuItems() {
    return getTextFrameMenuItems(this.editor);
  }

  getToolOptions() {
    const { sceneSettings, textFrames, typing } = this;
    return [
      {
        type: "choice",
        title: translate("text-tool.align"),
        value: sceneSettings.align,
        choices: ["left", "center", "right"].map((value) => ({
          value,
          title: translate(`text-tool.align.${value}`),
        })),
        onChange: (value) => (sceneSettings.align = value),
      },
      {
        type: "number",
        title: translate("text-tool.line-height"),
        value: sceneSettings.lineHeight,
        min: 0.5,
        max: 3,
        percent: true,
        onChange: (value) => (sceneSettings.lineHeight = value),
      },
      {
        type: "button",
        title: translate("text-tool.duplicate"),
        disabled: !sceneSettings.text,
        onClick: () => textFrames.duplicate(),
      },
      {
        type: "button",
        title: translate("text-tool.delete"),
        disabled: !sceneSettings.text && textFrames.count < 2,
        onClick: () => {
          typing.stop();
          textFrames.remove();
        },
      },
    ];
  }

  getToolHints() {
    if (this.typing.isActive) {
      return [
        { text: translate("tool-hints.text.type") },
        { keys: ["Drag"], text: translate("tool-hints.text.select") },
        { keys: ["Escape"], text: translate("tool-hints.text.finish") },
      ];
    }
    return [
      { keys: ["Click"], text: translate("tool-hints.text.add") },
      { keys: ["Drag"], text: translate("tool-hints.text.move") },
      { keys: ["Shift", "Drag"], text: translate("tool-hints.text.move-straight") },
    ];
  }
}

// Typing on the canvas. The browser takes care of everything that has to do with
// the keyboard (dead keys, the clipboard, undo, selecting), in a text field that can't
// be seen. We draw the cursor and the selection of that field on the canvas.
class CanvasTyping {
  constructor(tool) {
    this.tool = tool;
    this.sceneModel = tool.sceneModel;
    this.sceneSettings = tool.sceneSettings;
    this.isActive = false;

    const element = document.createElement("textarea");
    element.className = "canvas-typing";
    element.wrap = "off";
    element.spellcheck = false;
    element.autocapitalize = "off";
    element.ariaLabel = translate("editor.text-tool");
    element.hidden = true;
    element.addEventListener("input", () => {
      this.sceneSettings.text = element.value;
      this.showCaret();
    });
    element.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        this.stop();
        this.tool.canvasController.canvas.focus();
      }
    });
    element.addEventListener("blur", () => {
      // The field also loses the focus, but only for now, with the window
      if (document.activeElement !== element) {
        this.stop();
      }
    });
    document.addEventListener("selectionchange", () => this.showCaret());
    element.addEventListener("selectionchange", () => this.showCaret());
    document.querySelector(".main-container").append(element);
    this.element = element;

    tool.sceneSettingsController.addKeyListener("text", (event) => {
      if (this.isActive && element.value !== event.newValue) {
        element.value = event.newValue;
      }
    });
  }

  // Everything that happens until stop() is a single undo step, back to `before`
  start(before = this.tool.textFrames.state) {
    const { element } = this;
    element.hidden = false;
    if (element.value !== this.sceneSettings.text) {
      element.value = this.sceneSettings.text;
    }
    if (!this.isActive) {
      this.isActive = true;
      this.stateBefore = before;
      this.sceneModel.canvasTyping = this;
      this.sceneSettings.selectedGlyph = undefined;
    }
    this.focus();
    this.showCaret();
  }

  stop() {
    if (!this.isActive) {
      return;
    }
    this.isActive = false;
    clearInterval(this._blinkTimer);
    delete this.sceneModel.canvasTyping;
    this.element.hidden = true;
    const { textFrames } = this.tool;
    if (!this.sceneSettings.text.trim() && textFrames.count > 1) {
      // Nothing was typed, or everything was deleted
      textFrames.setState(removeFrame(textFrames.state, textFrames.state.activeId));
    }
    textFrames.recordChange(this.stateBefore, translate("text-tool.edit"));
    this.tool.canvasController.requestUpdate();
  }

  focus() {
    this.element.focus({ preventScroll: true });
    // The canvas takes the focus when it is clicked
    setTimeout(() => this.isActive && this.element.focus({ preventScroll: true }), 0);
  }

  select(from, to) {
    const direction = from <= to ? "forward" : "backward";
    this.element.setSelectionRange(Math.min(from, to), Math.max(from, to), direction);
    this.showCaret();
  }

  selectWord(offset) {
    const { value } = this.element;
    const before = value.slice(0, offset).match(/\S*$/)[0].length;
    const after = value.slice(offset).match(/^\S*/)[0].length;
    this.select(offset - before, offset + after);
  }

  // Let the cursor blink, starting from now
  showCaret() {
    if (!this.isActive) {
      return;
    }
    clearInterval(this._blinkTimer);
    this.isCaretVisible = true;
    this._blinkTimer = setInterval(() => {
      this.isCaretVisible = !this.isCaretVisible;
      this.tool.canvasController.requestUpdate();
    }, CARET_BLINK_TIME);
    this.tool.canvasController.requestUpdate();
  }

  getLine(lineIndex) {
    const { frames, activeId } = getTextFramesState(this.sceneSettings);
    const { x, y } = frames.find(({ id }) => id === activeId);
    return (
      this.sceneModel.positionedLines[lineIndex] ?? {
        // This line hasn't been set yet
        glyphs: [],
        origin: { x, y: y - lineIndex * this.sceneModel.lineHeight },
      }
    );
  }

  // One character on the canvas can take several in the text, for example "/a.alt"
  countCharacters(lineText) {
    return this.sceneModel.getCharacterLines(lineText)[0].length;
  }

  // Return the line and the horizontal position for an offset in the text
  getPosition(offset) {
    const textLines = this.element.value.slice(0, offset).split("\n");
    const lineIndex = textLines.length - 1;
    const line = this.getLine(lineIndex);
    return {
      lineIndex,
      x: getCaretX(line, this.countCharacters(textLines[lineIndex])),
      y: line.origin.y,
    };
  }

  getOffsetAtPoint(point) {
    const { sceneModel } = this;
    const textLines = this.sceneSettings.text.split("\n");
    const firstY = this.getLine(0).origin.y;
    const middle = (sceneModel.ascender + sceneModel.descender) / 2;
    const lineIndex = Math.max(
      0,
      Math.min(
        Math.round((firstY + middle - point.y) / sceneModel.lineHeight),
        textLines.length - 1
      )
    );
    const lineText = textLines[lineIndex];
    const characterIndex = getCharacterIndexAtX(
      this.getLine(lineIndex),
      point.x,
      this.countCharacters(lineText)
    );
    let offset = 0;
    while (
      offset < lineText.length &&
      this.countCharacters(lineText.slice(0, offset)) < characterIndex
    ) {
      offset++;
    }
    const lineStart = textLines.slice(0, lineIndex).join("\n").length;
    return lineStart + (lineIndex ? 1 : 0) + offset;
  }

  // The cursor, and the rectangles of the selection
  getShapes() {
    const { selectionStart, selectionEnd, selectionDirection, value } = this.element;
    const { ascender, descender } = this.sceneModel;
    const height = ascender - descender;
    const start = this.getPosition(selectionStart);
    const end = this.getPosition(selectionEnd);
    const caret = selectionDirection === "backward" ? start : end;
    const rects = [];
    const textLines = value.split("\n");
    for (let index = start.lineIndex; index <= end.lineIndex; index++) {
      const line = this.getLine(index);
      const from = index === start.lineIndex ? start.x : getCaretX(line, 0);
      const to =
        index === end.lineIndex
          ? end.x
          : getCaretX(line, this.countCharacters(textLines[index]));
      rects.push({
        x: Math.min(from, to),
        y: line.origin.y + descender,
        width: Math.abs(to - from),
        height,
      });
    }
    return {
      rects: selectionStart === selectionEnd ? [] : rects,
      caret: { x: caret.x, y: caret.y + descender, height },
    };
  }
}

export function getTextFrameMenuItems(editor) {
  const { textFrames } = editor.sceneController;
  if (editor.sceneSettings.selectedGlyph?.isEditing) {
    return [];
  }
  return [
    MenuItemDivider,
    {
      title: translate("text-tool.edit"),
      enabled: () => true,
      callback: () => editor.editTextFrame(textFrames.state.activeId),
    },
    {
      title: translate("text-tool.duplicate"),
      enabled: () => !!editor.sceneSettings.text,
      callback: () => textFrames.duplicate(),
    },
    {
      title: translate("text-tool.delete"),
      enabled: () => textFrames.count > 1,
      callback: () => textFrames.remove(),
    },
  ];
}

// The labels above the pieces of text, by which they can be dragged

export function getTextFrameLabelAtPoint(sceneModel, point) {
  for (const { id, rect } of getLabels(sceneModel)) {
    if (rect && pointInRect(point.x, point.y, rect)) {
      return id;
    }
  }
}

function getLabels(model) {
  const { frames, activeId, text } = getTextFramesState(model.sceneSettings);
  const isHidden = document.documentElement.classList.contains("user-interface-hidden");
  if (isHidden || !(frames.length > 1 || model.isTextToolActive)) {
    return [];
  }
  // Keep the label out of the way of the glyph that is being edited
  const isEditingGlyph = model.selectedGlyph?.isEditing;
  const labeledFrames = frames.filter(({ id }) => !isEditingGlyph || id !== activeId);
  return labeledFrames.map((frame) => {
    const isActive = frame.id === activeId;
    const lines = isActive ? model.positionedLines : model.passiveLines.get(frame.id);
    const position = lines?.[0]?.origin ?? frame;
    const lefts = (lines ?? [])
      .filter((line) => line.glyphs.length)
      .map((line) => line.glyphs[0].x);
    return {
      id: frame.id,
      isActive,
      label: getFrameLabel(getFrameText({ activeId, text }, frame)),
      x: lefts.length ? Math.min(...lefts) : position.x,
      y: position.y + model.ascender,
      // Known after it has been drawn
      rect: model.textFrameLabelRects?.get(frame.id),
    };
  });
}

registerVisualizationLayerDefinition({
  identifier: "fontra.text-frame-labels",
  name: "Text frame labels",
  selectionFunc: ({ model }) => {
    model.textFrameLabelRects = new Map();
    return getLabels(model);
  },
  drawWhenTiny: true,
  zIndex: 650,
  screenParameters: { fontSize: 12, gap: 8, padding: 5 },
  colors: { color: "#777", activeColor: "#0A7CD8", backgroundColor: "#0A7CD81A" },
  colorsDarkMode: {
    color: "#999",
    activeColor: "#5BB4F5",
    backgroundColor: "#5BB4F526",
  },
  draw: ({ context, positionedGlyph: item, parameters, model }) => {
    const { fontSize, gap, padding } = parameters;
    const text = `⠿ ${item.label || translate("text-tool.empty")}`;
    context.font = `${fontSize}px fontra-ui-regular, sans-serif`;
    context.textAlign = "left";
    const width = context.measureText(text).width + 2 * padding;
    const height = fontSize + 1.4 * padding;
    if (item.isActive) {
      context.fillStyle = parameters.backgroundColor;
      context.beginPath();
      context.roundRect(0, gap, width, height, padding * 0.8);
      context.fill();
    }
    context.fillStyle = item.isActive ? parameters.activeColor : parameters.color;
    context.scale(1, -1);
    context.fillText(text, padding, -gap - 1.2 * padding);
    model.textFrameLabelRects.set(item.id, {
      xMin: item.x,
      yMin: item.y + gap,
      xMax: item.x + width,
      yMax: item.y + gap + height,
    });
  },
});

registerVisualizationLayerDefinition({
  identifier: "fontra.canvas-typing",
  name: "Text cursor and selection",
  selectionFunc: ({ model }) => (model.canvasTyping ? [{ x: 0, y: 0 }] : []),
  drawWhenTiny: true,
  zIndex: 150,
  screenParameters: { caretWidth: 2 },
  colors: { caretColor: "#0A7CD8", selectionColor: "#0A7CD84D" },
  colorsDarkMode: { caretColor: "#5BB4F5", selectionColor: "#5BB4F566" },
  draw: ({ context, parameters, model }) => {
    const { rects, caret } = model.canvasTyping.getShapes();
    context.fillStyle = parameters.selectionColor;
    for (const { x, y, width, height } of rects) {
      context.fillRect(x, y, width, height);
    }
    if (model.canvasTyping.isCaretVisible) {
      const { caretWidth } = parameters;
      context.fillStyle = parameters.caretColor;
      context.fillRect(caret.x - caretWidth / 2, caret.y, caretWidth, caret.height);
    }
  },
});
