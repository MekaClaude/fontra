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
// Everything in this module is plain data, so it can be tested without a browser.
// The class that changes the scene is in text-frames.js. A "state" is { frames, activeId, text }.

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

function getFramesById(state) {
  return new Map(
    state.frames.map((frame) => [
      frame.id,
      { ...frame, text: getFrameText(state, frame) },
    ])
  );
}

// Return what is needed to go from one state to the other, and back, or null if they
// are the same. Only what changed is in there, so that undoing it leaves everything
// else alone, for example a text that was edited in another way since.
export function diffStates(before, after) {
  const [framesBefore, framesAfter] = [getFramesById(before), getFramesById(after)];
  const changes = [];
  for (const id of new Set([...framesBefore.keys(), ...framesAfter.keys()])) {
    const [from, to] = [framesBefore.get(id), framesAfter.get(id)];
    if (!from || !to) {
      changes.push({ id, from, to });
      continue;
    }
    const keys = ["x", "y", "text"].filter((key) => from[key] !== to[key]);
    if (keys.length) {
      const pick = (frame) => Object.fromEntries(keys.map((key) => [key, frame[key]]));
      changes.push({ id, from: pick(from), to: pick(to) });
    }
  }
  return changes.length
    ? { changes, activeIds: { from: before.activeId, to: after.activeId } }
    : null;
}

export function applyDiff(state, { changes, activeIds }, isRedo) {
  const direction = isRedo ? "to" : "from";
  const framesById = getFramesById(state);
  for (const { id, [direction]: values } of changes) {
    if (!values) {
      framesById.delete(id);
    } else if (framesById.has(id) || values.id === id) {
      framesById.set(id, { ...framesById.get(id), ...values });
    }
  }
  if (!framesById.size) {
    return state;
  }
  const activeId =
    [activeIds[direction], state.activeId].find((id) => framesById.has(id)) ??
    framesById.keys().next().value;
  return {
    frames: [...framesById.values()]
      .sort((a, b) => a.id - b.id)
      .map(({ text, ...frame }) =>
        frame.id === activeId ? frame : { ...frame, text }
      ),
    activeId,
    text: framesById.get(activeId).text,
  };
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
