import { UndoStack } from "@fontra/core/font-controller.js";
import { translate } from "@fontra/core/localization.js";
import {
  activateFrame,
  addFrame,
  applyDiff,
  diffStates,
  getFrameText,
  getTextFramesState,
  keepFrames,
  moveFrame,
  offsetPositionedLine,
  removeFrame,
} from "./text-frame-data.js";

// What the user can do with the pieces of text. See text-frame-data.js.
export class TextFrames {
  constructor(sceneController) {
    this.sceneController = sceneController;
    this.sceneModel = sceneController.sceneModel;
    this.sceneSettingsController = sceneController.sceneSettingsController;
    this.sceneSettings = sceneController.sceneSettings;
    this.undoStack = new UndoStack();
    // Goes up with every edit of a glyph, and down when that is undone. This way we
    // know whether a glyph was edited since the last change to the pieces of text.
    this.glyphEditCount = 0;
  }

  // Make everything that changed since the state `before` a single undo step
  recordChange(before, label) {
    const diff = diffStates(before, this.state);
    if (diff) {
      const info = { label, glyphEditCount: this.glyphEditCount };
      this.undoStack.pushUndoRecord({ diff, info });
      this._keepChangedFrames(diff);
    }
  }

  // From now on these are saved in the font
  _keepChangedFrames(diff) {
    const ids = diff.changes.map(({ id }) => id);
    this.sceneSettings.textFrames = keepFrames(this.state, ids).frames;
  }

  // Return the info of the change that is next to be undone, if it came after the
  // last edit of a glyph
  getUndoRedoInfo(isRedo, hasGlyphUndo) {
    const info = this.undoStack.getTopUndoRedoRecord(isRedo)?.info;
    return !hasGlyphUndo || info?.glyphEditCount === this.glyphEditCount
      ? info
      : undefined;
  }

  doUndoRedo(isRedo) {
    const { diff } = this.undoStack.popUndoRedoRecord(isRedo);
    this.setState(applyDiff(this.state, diff, isRedo));
    this._keepChangedFrames(diff);
  }

  get state() {
    return getTextFramesState(this.sceneSettings);
  }

  get count() {
    return this.state.frames.length;
  }

  // Everything changes at once, with the lines that are on screen already, so that
  // the caller can go on to select a glyph, and nothing flickers.
  setState(state) {
    const previous = this.state;
    const { sceneController, sceneModel, sceneSettings, sceneSettingsController } =
      this;

    // Whatever was placed by the user should stay where it is
    sceneController.autoViewBox = false;
    sceneController.scrollAdjustBehavior = null;

    const isSwitching = state.activeId !== previous.activeId;
    let positionedLines;
    if (isSwitching) {
      sceneSettings.selectedGlyph = undefined;
      const passiveLines = new Map(sceneModel.passiveLines);
      positionedLines = passiveLines.get(state.activeId) ?? [];
      passiveLines.set(previous.activeId, sceneSettings.positionedLines);
      sceneModel.passiveLines = new Map(
        state.frames
          .filter(({ id }) => id !== state.activeId && passiveLines.has(id))
          .map(({ id }) => [id, passiveLines.get(id)])
      );
    } else {
      for (const id of sceneModel.passiveLines.keys()) {
        if (!state.frames.some((frame) => frame.id === id)) {
          sceneModel.passiveLines.delete(id);
        }
      }
    }

    sceneSettings.textFrames = state.frames;
    sceneSettings.activeTextFrame = state.activeId;
    if (isSwitching) {
      const senderInfo = { senderID: sceneController };
      sceneSettingsController.setItem("text", state.text, senderInfo);
      sceneSettingsController.setItem(
        "characterLines",
        sceneModel.getCharacterLines(state.text),
        senderInfo
      );
      sceneSettings.positionedLines = positionedLines;
    } else if (state.text !== previous.text) {
      sceneSettings.selectedGlyph = undefined;
      sceneSettings.text = state.text;
    }
    sceneController.canvasController.requestUpdate();
  }

  activate(id) {
    if (id !== this.state.activeId) {
      this.setState(activateFrame(this.state, id));
    }
  }

  add(options) {
    const { frames, activeId, text } = this.state;
    if (frames.length === 1 && !text) {
      // There is nothing there yet, so use that
      this.setState(
        moveFrame({ frames, activeId, text: options.text ?? "" }, activeId, options)
      );
    } else {
      this.setState(addFrame(this.state, options));
    }
  }

  remove(id = this.state.activeId) {
    const before = this.state;
    this.setState(removeFrame(before, id));
    this.recordChange(before, translate("text-tool.delete"));
  }

  // Put a copy below the original
  duplicate(id = this.state.activeId) {
    const { state } = this;
    const frame = state.frames.find((frame) => frame.id === id);
    const text = getFrameText(state, frame);
    const { lineHeight } = this.sceneModel;
    const numLines = text.split("\n").length;
    this.add({ x: frame.x, y: frame.y - (numLines + 0.5) * lineHeight, text });
    this.recordChange(state, translate("text-tool.duplicate"));
  }

  // The hit testing of the scene model can return a glyph in another frame, with
  // the id of that frame. Make that frame active, and return the glyph the way the
  // rest of the editor wants it.
  resolveGlyph(glyphSelection) {
    if (glyphSelection?.frameId === undefined) {
      return glyphSelection;
    }
    const { frameId, ...rest } = glyphSelection;
    this.activate(frameId);
    return rest;
  }

  activateAtPoint(point) {
    const id = this.sceneModel.textFrameAtPoint(point);
    if (id === undefined) {
      return false;
    }
    this.activate(id);
    return true;
  }

  async handleDrag(eventStream, initialEvent, id) {
    const { sceneController, sceneModel, sceneSettings } = this;
    const { canvas } = sceneController.canvasController;
    const frame = this.state.frames.find((frame) => frame.id === id);
    const isActive = id === this.state.activeId;
    const initialPoint = sceneController.localPoint(initialEvent);
    const lines = isActive
      ? sceneSettings.positionedLines
      : sceneModel.passiveLines.get(id);
    let position;

    sceneController.autoViewBox = false;
    sceneController.scrollAdjustBehavior = null;
    sceneController.hoveredGlyph = undefined;
    canvas.style.cursor = "grabbing";
    for await (const event of eventStream) {
      if (event.x === undefined) {
        continue; // Not a pointer event
      }
      const point = sceneController.localPoint(event);
      let dx = Math.round(point.x - initialPoint.x);
      let dy = Math.round(point.y - initialPoint.y);
      if (event.shiftKey) {
        [dx, dy] = Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy];
      }
      // Moving doesn't change the glyphs, so there is no need to set the text again
      position = { x: frame.x + dx, y: frame.y + dy };
      sceneModel.draggedTextFrame = { id, ...position };
      const movedLines = lines.map((line) => offsetPositionedLine(line, dx, dy));
      if (isActive) {
        sceneSettings.positionedLines = movedLines;
      } else {
        sceneModel.passiveLines.set(id, movedLines);
      }
      sceneController.canvasController.requestUpdate();
    }
    canvas.style.cursor = "default";
    delete sceneModel.draggedTextFrame;
    if (position) {
      const before = this.state;
      this.setState(moveFrame(before, id, position));
      this.recordChange(before, translate("text-tool.move"));
    }
  }
}
