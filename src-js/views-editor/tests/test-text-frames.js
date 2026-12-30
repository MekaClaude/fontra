import { expect } from "chai";
import {
  activateFrame,
  addFrame,
  changedPieceIds,
  cleanPieces,
  combineWithPieces,
  applyDiff,
  diffStates,
  getCaretX,
  getCharacterIndexAtX,
  getFrameLabel,
  getKeptPieces,
  getTextFramesState,
  keepFrames,
  moveFrame,
  offsetPositionedLine,
  removeFrame,
  updateFramesFromPieces,
} from "../src/text-frame-data.js";

const start = getTextFramesState({ textFrames: [], activeTextFrame: null, text: "A" });

describe("text frames", () => {
  it("starts with a single frame at the origin", () => {
    expect(start).to.deep.equal({
      frames: [{ id: 1, x: 0, y: 0 }],
      activeId: 1,
      text: "A",
    });
  });

  it("falls back to the first frame when the active one doesn't exist", () => {
    const textFrames = [{ id: 3, x: 0, y: 0 }];
    const state = getTextFramesState({ textFrames, activeTextFrame: 9, text: "" });
    expect(state.activeId).to.equal(3);
  });

  it("adds a frame, and keeps the text of the previous one", () => {
    const state = addFrame(start, { id: 2, x: 10.4, y: -20.6, text: "B" });
    expect(state).to.deep.equal({
      frames: [
        { id: 1, x: 0, y: 0, text: "A" },
        { id: 2, x: 10, y: -21 },
      ],
      activeId: 2,
      text: "B",
    });
    expect(start.frames).to.have.length(1);
  });

  it("switches between frames without losing a text", () => {
    const state = activateFrame(addFrame(start, { id: 2, x: 0, y: 0, text: "B" }), 1);
    expect(state.text).to.equal("A");
    expect(state.frames[1].text).to.equal("B");
    expect(state.frames[0]).to.not.have.property("text");
    expect(activateFrame(state, 1)).to.equal(state);
    expect(activateFrame(state, 99)).to.equal(state);
  });

  it("moves a frame", () => {
    const state = moveFrame(start, 1, { x: 5.5, y: 7 });
    expect(state.frames).to.deep.equal([{ id: 1, x: 6, y: 7 }]);
  });

  it("removes a frame and activates its neighbor", () => {
    const state = addFrame(start, { id: 2, x: 1, y: 1, text: "B" });
    expect(removeFrame(state, 2)).to.deep.equal(start);
    expect(removeFrame(state, 1)).to.deep.equal({
      frames: [{ id: 2, x: 1, y: 1 }],
      activeId: 2,
      text: "B",
    });
    expect(removeFrame(start, 1)).to.deep.equal({ ...start, text: "" });
  });

  it("undoes and redoes a change", () => {
    const two = addFrame(start, { id: 2, x: 5, y: 6, text: "B" });
    const moved = moveFrame(two, 1, { x: 50, y: 60 });
    for (const [before, after] of [
      [start, two],
      [two, moved],
      [two, removeFrame(two, 2)],
      [two, removeFrame(two, 1)],
      [start, removeFrame(start, 1)],
    ]) {
      const diff = diffStates(before, after);
      expect(applyDiff(after, diff, false)).to.deep.equal(before);
      expect(applyDiff(before, diff, true)).to.deep.equal(after);
    }
    expect(diffStates(two, activateFrame(two, 1))).to.equal(null);
  });

  it("leaves other changes alone when undoing", () => {
    const two = addFrame(start, { id: 2, x: 5, y: 6, text: "B" });
    const diff = diffStates(two, removeFrame(two, 2));
    const state = applyDiff({ ...start, text: "edited" }, diff, false);
    expect(state.text).to.equal("B");
    expect(state.frames[0].text).to.equal("edited");

    const move = diffStates(start, moveFrame(start, 1, { x: 9, y: 9 }));
    const undone = applyDiff({ ...start, text: "edited" }, move, false);
    expect(undone).to.deep.equal({ ...start, text: "edited" });
  });

  it("makes a short label", () => {
    expect(getFrameLabel("  HAM\nBURG ")).to.equal("HAM BURG");
    expect(getFrameLabel("abcdefgh", 5)).to.equal("abcd…");
  });
});

describe("text frame lines", () => {
  const glyph = (cluster, x, xAdvance) => ({ cluster, x, y: 0, glyph: { xAdvance } });
  const origin = { x: 0, y: 0 };
  // The second glyph is a ligature of the characters 1 and 2
  const line = {
    origin,
    endPoint: { x: 60, y: 0 },
    direction: "ltr",
    glyphs: [glyph(0, 0, 10), glyph(1, 10, 30), glyph(3, 40, 20)],
  };
  const rtlLine = {
    origin,
    direction: "rtl",
    glyphs: [glyph(1, 0, 10), glyph(0, 10, 30)],
  };

  it("finds the place of the cursor", () => {
    expect([0, 1, 3, 4].map((i) => getCaretX(line, i))).to.deep.equal([0, 10, 40, 60]);
    expect([0, 1, 2].map((i) => getCaretX(rtlLine, i))).to.deep.equal([40, 10, 0]);
    expect(getCaretX({ glyphs: [], origin: { x: 7, y: 0 } }, 0)).to.equal(7);
  });

  it("finds the character at a position", () => {
    expect(getCharacterIndexAtX(line, -50, 4)).to.equal(0);
    expect(getCharacterIndexAtX(line, 12, 4)).to.equal(1);
    expect(getCharacterIndexAtX(line, 500, 4)).to.equal(4);
    expect(getCharacterIndexAtX(rtlLine, 38, 2)).to.equal(0);
  });

  it("moves a line without changing the original", () => {
    const moved = offsetPositionedLine(line, 5, -3);
    expect(moved.origin).to.deep.equal({ x: 5, y: -3 });
    expect(moved.glyphs[1].x).to.equal(15);
    expect(line.glyphs[1].x).to.equal(10);
  });
});

describe("pieces of text in the font", () => {
  const pieces = {
    5: { x: 0, y: 100, text: "Head\nline" },
    7: { x: 50, y: 900, text: "Body" },
  };
  const options = { lineHeight: 1000, isSaved: true };

  it("saves only what was made on the canvas", () => {
    let state = addFrame(start, { id: 2, x: 5, y: 6, text: "B" });
    expect(getKeptPieces(state)).to.deep.equal({});
    state = activateFrame(keepFrames(state, [2]), 1);
    expect(getKeptPieces(state)).to.deep.equal({ 2: { x: 5, y: 6, text: "B" } });
    expect(getKeptPieces(keepFrames({ ...state, text: " \n" }, [1]))).to.have.keys("2");
  });

  it("gives every new frame another id", () => {
    const one = addFrame(start, { x: 0, y: 0 });
    const two = addFrame(one, { x: 0, y: 0 });
    expect(new Set(two.frames.map(({ id }) => id)).size).to.equal(3);
  });

  it("puts the text the editor was opened with below the pieces", () => {
    const { textFrames, activeTextFrame, text } = combineWithPieces(
      { text: "A" },
      pieces,
      options
    );
    expect(text).to.equal("A");
    expect(textFrames.map(({ y }) => y).sort()).to.deep.equal([-2400, 100, 900]);
    const opened = textFrames.find(({ id }) => id === activeTextFrame);
    expect(opened).to.deep.equal({ id: activeTextFrame, x: 0, y: -2400 });
    const state = getTextFramesState({ textFrames, activeTextFrame, text });
    expect(getKeptPieces(state)).to.deep.equal(pieces);
  });

  it("shows the pieces when the editor is opened without a text", () => {
    expect(combineWithPieces({}, pieces, options)).to.deep.equal({
      textFrames: [
        { id: 5, x: 0, y: 100, kept: true },
        { id: 7, x: 50, y: 900, text: "Body", kept: true },
      ],
      activeTextFrame: 5,
      text: "Head\nline",
    });
    const { textFrames } = combineWithPieces({}, {}, options);
    expect(textFrames).to.have.length(1);
    expect(textFrames[0]).to.include({ x: 0, y: 0 });
  });

  it("uses the font, not an old address", () => {
    const viewInfo = {
      textFrames: [
        { id: 3, x: 0, y: 0, text: "opened with" },
        { id: 5, x: 1, y: 1, kept: true },
        { id: 6, x: 2, y: 2, text: "deleted elsewhere", kept: true },
      ],
      activeTextFrame: 5,
      text: "old",
    };
    const combined = combineWithPieces(viewInfo, pieces, options);
    expect(combined.textFrames.map(({ id }) => id)).to.deep.equal([3, 5, 7]);
    expect(combined.text).to.equal("Head\nline");
    expect(combined.textFrames[1]).to.deep.equal({ id: 5, x: 0, y: 100, kept: true });
    // A font that can't hold them
    const kept = combineWithPieces(viewInfo, {}, { ...options, isSaved: false });
    expect(kept.textFrames).to.deep.equal(viewInfo.textFrames);
  });

  it("removes all pieces that were deleted elsewhere, also the active one", () => {
    const textFrames = [{ id: 5, x: 1, y: 1, kept: true }];
    const viewInfo = { textFrames, activeTextFrame: 5, text: "old" };
    expect(combineWithPieces(viewInfo, {}, options).text).to.equal("");
    const { [7]: other } = pieces;
    expect(combineWithPieces(viewInfo, { 7: other }, options)).to.deep.equal({
      textFrames: [{ id: 7, x: 50, y: 900, kept: true }],
      activeTextFrame: 7,
      text: "Body",
    });
  });

  it("keeps the pieces of an address from before they were in the font", () => {
    const textFrames = [
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 0, y: 9, text: "B" },
    ];
    const viewInfo = { textFrames, activeTextFrame: 1, text: "A" };
    const state = getTextFramesState(combineWithPieces(viewInfo, {}, options));
    expect(getKeptPieces(state)).to.have.keys("1", "2");
  });

  it("applies changes from elsewhere", () => {
    let state = getTextFramesState(combineWithPieces({}, pieces, options));
    const changed = { 7: { x: 1, y: 2, text: "Copy" }, 9: { x: 0, y: 0, text: "New" } };
    const ids = changedPieceIds(pieces, changed);
    expect(ids).to.have.members([5, 7, 9]);
    state = updateFramesFromPieces(state, changed, ids);
    expect(getKeptPieces(state)).to.deep.equal(changed);
    expect(changedPieceIds(changed, getKeptPieces(state))).to.deep.equal([]);
  });

  it("ignores damaged pieces", () => {
    const bad = { x: 1, 3: null, 4: { x: "a", y: 1, text: "" }, 6: { x: 0, y: 0 } };
    expect(cleanPieces({ ...bad, ...pieces })).to.deep.equal(pieces);
    expect(cleanPieces(undefined)).to.deep.equal({});
  });
});
