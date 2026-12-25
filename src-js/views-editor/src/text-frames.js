// The pieces of text on the canvas.
//
// Each piece ("text frame") has its own text, and its own place: the point where
// the baseline of its first line starts. One of them is the active frame. That is
// the one that the rest of the editor knows about: `sceneSettings.text`,
// `characterLines`, `positionedLines` and `selectedGlyph` all belong to it. The
// other frames are only drawn, until the user clicks one, which makes it active.
//
// `sceneSettings.textFrames` is a list of { id, x, y, text }, without the text for
// the active frame, as that would be a second copy of `sceneSettings.text`. The
// list is empty as long as there is just one frame that hasn't been moved.
//
// The first half of this module is plain data, so it can be tested without a
// browser. A "state" is { frames, activeId, text }.

import { characterLinesFromString } from "@fontra/core/character-lines.js";
import { offsetRect } from "@fontra/core/rectangle.ts";

const DEFAULT_FRAME = { id: 1, x: 0, y: 0 };

export function getTextFramesState({ textFrames, activeTextFrame, text }) {
  const frames = textFrames?.length ? textFrames : [DEFAULT_FRAME];
  const activeId = frames.some(({ id }) => id === activeTextFrame)
    ? activeTextFrame
    : frames[0].id;
  return { frames, activeId, text: text ?? "" };
}

export function getActiveFrame({ frames, activeId }) {
  return frames.find(({ id }) => id === activeId);
}

export function getFrameText({ activeId, text }, frame) {
  return frame.id === activeId ? text : (frame.text ?? "");
}

export function activateFrame(state, id) {
  const target = state.frames.find((frame) => frame.id === id);
  if (!target || id === state.activeId) {
    return state;
  }
  return {
    frames: state.frames.map((frame) => {
      if (frame.id === id) {
        const { text, ...rest } = frame;
        return rest;
      }
      return { ...frame, text: getFrameText(state, frame) };
    }),
    activeId: id,
    text: getFrameText(state, target),
  };
}

// The new frame becomes the active one
export function addFrame(state, { x, y, text = "" }) {
  const id = Math.max(0, ...state.frames.map((frame) => frame.id)) + 1;
  const frame = { id, x: Math.round(x), y: Math.round(y), text };
  return activateFrame({ ...state, frames: [...state.frames, frame] }, id);
}

export function moveFrame(state, id, { x, y }) {
  return {
    ...state,
    frames: state.frames.map((frame) =>
      frame.id === id ? { ...frame, x: Math.round(x), y: Math.round(y) } : frame
    ),
  };
}

// There is always at least one frame: the last one is emptied instead
export function removeFrame(state, id) {
  const index = state.frames.findIndex((frame) => frame.id === id);
  if (index < 0) {
    return state;
  }
  if (state.frames.length === 1) {
    return { ...state, text: "" };
  }
  const neighbor = state.frames[index - 1] ?? state.frames[index + 1];
  const { frames, ...rest } =
    id === state.activeId ? activateFrame(state, neighbor.id) : state;
  return { ...rest, frames: frames.filter((frame) => frame.id !== id) };
}

// The short text that identifies a frame on the canvas
export function getFrameLabel(text, maxLength = 24) {
  const label = text.trim().split(/\s+/).join(" ");
  return label.length > maxLength ? `${label.slice(0, maxLength - 1).trim()}…` : label;
}

// Where in a line of glyphs the character with index `characterIndex` starts
export function getCaretX(positionedLine, characterIndex) {
  const { glyphs, origin, direction } = positionedLine;
  if (!glyphs.length) {
    return origin.x;
  }
  const isRTL = direction === "rtl";
  const right = ({ x, glyph }) => x + glyph.xAdvance;
  // The glyphs are in visual order, `cluster` is the index of the character
  const inTextOrder = isRTL ? [...glyphs].reverse() : glyphs;
  const next = inTextOrder.find(({ cluster }) => cluster >= characterIndex);
  if (next) {
    return isRTL ? right(next) : next.x;
  }
  const last = inTextOrder.at(-1);
  return isRTL ? last.x : right(last);
}

// The index of the character that starts closest to `x`
export function getCharacterIndexAtX(positionedLine, x, characterCount) {
  let best = 0;
  let bestDistance = Infinity;
  for (let index = 0; index <= characterCount; index++) {
    const distance = Math.abs(getCaretX(positionedLine, index) - x);
    if (distance < bestDistance) {
      [best, bestDistance] = [index, distance];
    }
  }
  return best;
}

export function offsetPositionedLine(positionedLine, dx, dy) {
  const offsetPoint = ({ x, y }) => ({ x: x + dx, y: y + dy });
  return {
    ...positionedLine,
    origin: offsetPoint(positionedLine.origin),
    endPoint: offsetPoint(positionedLine.endPoint),
    bounds: positionedLine.bounds && offsetRect(positionedLine.bounds, dx, dy),
    glyphs: positionedLine.glyphs.map((glyph) => ({
      ...glyph,
      ...offsetPoint(glyph),
      bounds: glyph.bounds && offsetRect(glyph.bounds, dx, dy),
    })),
  };
}

// What the user can do with the pieces of text
export class TextFrames {
  constructor(sceneController) {
    this.sceneController = sceneController;
    this.sceneModel = sceneController.sceneModel;
    this.sceneSettingsController = sceneController.sceneSettingsController;
    this.sceneSettings = sceneController.sceneSettings;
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
    this.setState(removeFrame(this.state, id));
  }

  // Put a copy below the original
  duplicate(id = this.state.activeId) {
    const { state } = this;
    const frame = state.frames.find((frame) => frame.id === id);
    const text = getFrameText(state, frame);
    const { lineHeight } = this.sceneModel;
    const numLines = text.split("\n").length;
    this.add({ x: frame.x, y: frame.y - (numLines + 0.5) * lineHeight, text });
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
      this.setState(moveFrame(this.state, id, position));
    }
  }
}

export function getCharacterLines(text, fontController, sceneSettings) {
  return characterLinesFromString(
    text,
    fontController.characterMap,
    fontController.glyphMap,
    sceneSettings.combinedCharacterMap,
    sceneSettings.combinedGlyphMap,
    sceneSettings.substituteGlyphName
  );
}
