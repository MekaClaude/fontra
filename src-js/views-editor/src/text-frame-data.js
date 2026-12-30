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
// Frames that someone made, moved or typed in on the canvas are "kept": these have
// `kept: true`, and are saved in the font, see text-frame-storage.js. The text that the
// editor was opened with is not, or else every letter one looks at would be.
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

// The frames in the font can come from several windows, and even from copies of the
// font, so a number that goes up by one isn't good enough
export function newFrameId(frames = []) {
  return Math.max(Date.now(), ...frames.map((frame) => frame.id + 1));
}

export function keepFrames(state, ids) {
  return {
    ...state,
    frames: state.frames.map((frame) =>
      ids.includes(frame.id) ? { ...frame, kept: true } : frame
    ),
  };
}

// What to save in the font: { id: { x, y, text } }
export function getKeptPieces(state) {
  const pieces = {};
  for (const frame of state.frames) {
    const text = getFrameText(state, frame);
    if (frame.kept && text.trim()) {
      pieces[frame.id] = { x: frame.x, y: frame.y, text };
    }
  }
  return pieces;
}

// Keep only what is good: the font may have been changed by hand
export function cleanPieces(pieces) {
  return Object.fromEntries(
    Object.entries(pieces ?? {}).filter(
      ([id, piece]) =>
        Number.isSafeInteger(Number(id)) &&
        Number.isFinite(piece?.x) &&
        Number.isFinite(piece?.y) &&
        typeof piece.text === "string"
    )
  );
}

// The ids of the pieces that are not the same in both
export function changedPieceIds(piecesA, piecesB) {
  const isEqual = (a, b) =>
    a === b || (a && b && a.x === b.x && a.y === b.y && a.text === b.text);
  return [...new Set([...Object.keys(piecesA), ...Object.keys(piecesB)])]
    .filter((id) => !isEqual(piecesA[id], piecesB[id]))
    .map(Number);
}

// Give the frames with these ids the state they have in `pieces`
export function updateFramesFromPieces(state, pieces, ids) {
  for (const id of ids) {
    const piece = pieces[id];
    const frame = state.frames.find((frame) => frame.id === id);
    if (!piece) {
      state = frame ? removeFrame(state, id) : state;
      continue;
    }
    const { x, y, text } = piece;
    if (!frame) {
      const frames = [...state.frames, { id, x, y, text, kept: true }];
      state = { ...state, frames: frames.sort((a, b) => a.id - b.id) };
    } else if (id === state.activeId) {
      state = moveFrame(keepFrames({ ...state, text }, [id]), id, { x, y });
    } else {
      state = {
        ...state,
        frames: state.frames.map((frame) =>
          frame.id === id ? { id, x, y, text, kept: true } : frame
        ),
      };
    }
  }
  return state;
}

// Combine what is in the address of the page with the pieces in the font. The font
// wins, because the address can be an old one. With `isSaved`, pieces that were kept
// and are not in the font any more were deleted elsewhere.
export function combineWithPieces(viewInfo, pieces, { lineHeight, isSaved }) {
  let { textFrames = [], activeTextFrame, text = "" } = viewInfo;
  const ids = Object.keys(pieces)
    .map(Number)
    .sort((a, b) => a - b);

  if (!textFrames.length) {
    if (!text && ids.length) {
      // There is nothing to add to the pieces that are there
      textFrames = ids.map((id) => ({ id, ...pieces[id], kept: true }));
      const [{ id: activeId, text: activeText }] = textFrames;
      delete textFrames[0].text;
      return { textFrames, activeTextFrame: activeId, text: activeText };
    }
    // Put the text that the editor was opened with below the pieces
    const lowest = Math.min(
      ...ids.map((id) => {
        const { y, text } = pieces[id];
        return y - (text.split("\n").length - 1) * lineHeight;
      })
    );
    const y = ids.length ? Math.round(lowest - 1.5 * lineHeight) : 0;
    textFrames = [{ id: newFrameId(ids.map((id) => ({ id }))), x: 0, y }];
    activeTextFrame = textFrames[0].id;
  } else if (textFrames.length > 1 && !textFrames.some((frame) => frame.kept)) {
    // From before there were pieces in the font
    textFrames = textFrames.map((frame) => ({ ...frame, kept: true }));
    isSaved = false;
  }

  let state = getTextFramesState({ textFrames, activeTextFrame, text });
  const gone = isSaved
    ? state.frames.filter(({ id, kept }) => kept && !pieces[id]).map(({ id }) => id)
    : [];
  // First what is new, so that there is something left when the others are removed
  state = updateFramesFromPieces(state, pieces, [...ids, ...gone]);
  return {
    textFrames: state.frames,
    activeTextFrame: state.activeId,
    text: state.text,
  };
}

// The new frame becomes the active one
export function addFrame(state, { x, y, text = "", id = newFrameId(state.frames) }) {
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
