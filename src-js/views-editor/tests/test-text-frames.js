import { expect } from "chai";
import {
  activateFrame,
  addFrame,
  applyDiff,
  diffStates,
  getCaretX,
  getCharacterIndexAtX,
  getFrameLabel,
  getTextFramesState,
  moveFrame,
  offsetPositionedLine,
  removeFrame,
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
    const state = addFrame(start, { x: 10.4, y: -20.6, text: "B" });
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
    const state = activateFrame(addFrame(start, { x: 0, y: 0, text: "B" }), 1);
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
    const state = addFrame(start, { x: 1, y: 1, text: "B" });
    expect(removeFrame(state, 2)).to.deep.equal(start);
    expect(removeFrame(state, 1)).to.deep.equal({
      frames: [{ id: 2, x: 1, y: 1 }],
      activeId: 2,
      text: "B",
    });
    expect(removeFrame(start, 1)).to.deep.equal({ ...start, text: "" });
  });

  it("undoes and redoes a change", () => {
    const two = addFrame(start, { x: 5, y: 6, text: "B" });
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
    const two = addFrame(start, { x: 5, y: 6, text: "B" });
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
