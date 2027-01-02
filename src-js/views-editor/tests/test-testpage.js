import { expect } from "chai";
import {
  completePage,
  editItems,
  freezeBlocks,
  getContrast,
  getPageSize,
  packPage,
  rateContrast,
  storePage,
  TEST_PAGES_KEY,
} from "../src/testpage-data.js";
import {
  breakLines,
  getCarets,
  layoutPage,
  placeLine,
} from "../src/testpage-layout.js";
import {
  alignBoxes,
  applyMatrix,
  completeOrder,
  distributeBoxes,
  fitToFrame,
  fromFrame,
  getBox,
  getCenter,
  getCorners,
  getFrame,
  getHandles,
  getSnapLines,
  invertPoint,
  isInFrame,
  makeMatrix,
  makeOutline,
  makePathItem,
  moveLineEnd,
  NEW_SHAPES,
  OBJECT_DEFAULTS,
  OUTLINE_UNITS,
  reorder,
  resizeFrame,
  rotateItem,
  scaleItem,
  snapBox,
} from "../src/testpage-objects.js";
import { makePDF } from "../src/testpage-pdf.js";
import {
  FONT_LETTERS,
  getSample,
  makeSampleFromLetters,
  SAMPLES,
} from "../src/testpage-samples.js";

const breakText = (string, maxWidth) => {
  const characters = [...string];
  return breakLines(
    characters,
    characters.map(() => 1),
    maxWidth
  ).map(([start, end]) => characters.slice(start, end).join(""));
};

describe("test page: data", () => {
  it("only stores what was changed, and never null", () => {
    expect(packPage({})).to.deep.equal({});
    expect(packPage({ format: "A4", margin: 20, sample: undefined })).to.deep.equal({});
    expect(
      packPage({
        format: "B2",
        blocks: { title: { align: "left", text: "Hi", location: {} }, body: {} },
      })
    ).to.deep.equal({ format: "B2", blocks: { title: { text: "Hi" } } });
    // An empty text is not the same as the sample text
    expect(packPage({ blocks: { intro: { text: "" } } }).blocks.intro.text).to.equal(
      ""
    );
  });

  it("keeps other pages and data it doesn't know", () => {
    const customData = {
      other: 1,
      [TEST_PAGES_KEY]: { version: 1, pages: [{}, { format: "A5" }], more: true },
    };
    storePage(customData, { landscape: true });
    expect(customData).to.deep.equal({
      other: 1,
      [TEST_PAGES_KEY]: {
        version: 1,
        pages: [{ landscape: true }, { format: "A5" }],
        more: true,
      },
    });
  });

  it("removes the data when there is nothing left", () => {
    const customData = { [TEST_PAGES_KEY]: { version: 1, pages: [{ margin: 5 }] } };
    storePage(customData, { margin: 20 });
    expect(customData).to.deep.equal({});
  });

  it("has larger text on larger paper", () => {
    const size = (format, block) => completePage({ format }).blocks[block].size;
    expect(size("A4", "body")).to.equal(10);
    expect(size("A4", "title")).to.equal(64);
    expect(size("B2", "title")).to.be.above(140);
    expect(size("B2", "body")).to.be.within(16, 22);
    expect(size("A6", "body")).to.equal(8.5);
    expect(completePage({ format: "unknown" }).format).to.equal("A4");
    expect(getPageSize({ format: "B2", landscape: true })).to.deep.equal({
      width: 707,
      height: 500,
    });
  });

  it("measures contrast", () => {
    expect(getContrast("#000000", "#ffffff")).to.be.closeTo(21, 0.001);
    expect(getContrast("#ffffff", "#ffffff")).to.equal(1);
    expect(getContrast("#767676", "#ffffff")).to.be.closeTo(4.54, 0.01);
    expect([21, 5, 3.5, 2].map(rateContrast)).to.deep.equal([
      "high",
      "good",
      "large-only",
      "low",
    ]);
  });
});

describe("test page: layout", () => {
  it("breaks lines", () => {
    expect(breakText("one two three", 7)).to.deep.equal(["one two", "three"]);
    expect(breakText("one two three", 6)).to.deep.equal(["one", "two", "three"]);
    expect(breakText("one", 7)).to.deep.equal(["one"]);
    expect(breakText("", 7)).to.deep.equal([""]);
    expect(breakText("one   two  ", 4)).to.deep.equal(["one", "two"]);
    expect(breakText("a well-known word", 7)).to.deep.equal([
      "a well-",
      "known",
      "word",
    ]);
    expect(breakText("unbreakable", 4)).to.deep.equal(["unbr", "eaka", "ble"]);
    expect(breakText("ab", 0.5)).to.deep.equal(["a", "b"]);
    expect(breakText("漢字漢字漢", 2)).to.deep.equal(["漢字", "漢字", "漢"]);
    expect(breakText("a\u00a0b c", 3)).to.deep.equal(["a\u00a0b", "c"]);
  });

  const glyphs = [..."ab cd"].map((character) => ({
    advance: 10,
    offset: 0,
    isSpace: character === " ",
  }));
  const place = (options) =>
    placeLine(glyphs, { align: "left", maxWidth: 70, tracking: 0, ...options });

  it("aligns lines", () => {
    expect(place({})).to.deep.equal([0, 10, 20, 30, 40]);
    expect(place({ align: "right" })).to.deep.equal([20, 30, 40, 50, 60]);
    expect(place({ align: "center" })).to.deep.equal([10, 20, 30, 40, 50]);
    expect(place({ align: "justify" })).to.deep.equal([0, 10, 20, 50, 60]);
    expect(place({ align: "justify", isLastLine: true })[4]).to.equal(40);
    expect(place({ tracking: 5, align: "right" })[4]).to.equal(60);
  });

  const lines = (count) => Array.from({ length: count }, () => ({ items: [{}] }));
  const layout = (counts, stored = {}) =>
    layoutPage(completePage(stored), async (name) => lines(counts[name] ?? 0));

  it("puts blocks below each other, and the caption at the bottom", async () => {
    const { blocks, size, overflow, lines } = await layout({
      title: 1,
      intro: 2,
      body: 10,
      caption: 1,
    });
    expect(size.width).to.be.closeTo(595.3, 0.1);
    expect(blocks.title.y).to.be.closeTo(56.7, 0.1);
    expect(blocks.intro.y).to.be.above(blocks.title.y + blocks.title.height);
    expect(blocks.body.y).to.be.above(blocks.intro.y + blocks.intro.height);
    expect(blocks.caption.y + blocks.caption.height).to.be.closeTo(
      size.height - 56.7,
      0.1
    );
    expect(overflow).to.deep.equal({});
    expect(lines.length).to.equal(14);
  });

  it("fills columns, and tells what doesn't fit", async () => {
    const { blocks, size, overflow, lines } = await layout({ body: 1000, caption: 1 });
    expect(overflow).to.deep.equal({ body: true });
    expect(new Set(lines.map(({ x }) => x)).size).to.equal(3 - 1);
    const { y, height, width } = blocks.body;
    expect(y + height).to.be.at.most(blocks.caption.y);
    expect(width).to.be.closeTo(size.width - 2 * 56.7, 0.1);
  });
});

describe("test page: sample texts", () => {
  it("has the same texts in each language", () => {
    for (const sample of Object.values(SAMPLES)) {
      expect(Object.keys(sample)).to.deep.equal(["title", "intro", "body", "caption"]);
    }
    expect(getSample(undefined, "fr").title).to.equal(SAMPLES.fr.title);
    expect(getSample("de", "fr").title).to.equal(SAMPLES.de.title);
    expect(getSample(undefined, "ja").title).to.equal(SAMPLES.en.title);
  });

  for (const letters of [
    "no",
    "HO",
    "a",
    "nohaeisrtl.",
    "abcdefghijklmnopqrstuvwxyz",
  ]) {
    it(`only uses the letters ${letters}`, () => {
      const allowed = new Set(` \n${letters}`);
      const sample = makeSampleFromLetters((c) => allowed.has(c), "en");
      for (const text of Object.values(sample)) {
        expect(text).to.not.equal("");
        expect([...text].filter((c) => !allowed.has(c))).to.deep.equal([]);
      }
    });
  }

  it("does without letters", () => {
    expect(getSample(FONT_LETTERS, "en", () => false).body).to.equal("");
  });
});

describe("test page: PDF", () => {
  it("has a page of the right size, and each glyph once", async () => {
    const path = {
      drawToPath2d(path2d) {
        path2d.moveTo(0, 0);
        path2d.quadraticCurveTo(50, 100, 100, 0);
        path2d.closePath();
      },
    };
    const blob = await makePDF({
      size: { width: 595.276, height: 841.89 },
      items: [0, 1, 2].map((i) => ({
        path,
        matrix: [0.01, 0, 0, -0.01, 10 * i, 20],
        color: "#ff0000",
      })),
      paper: "#ffffff",
      title: "Épreuve",
    });
    const bytes = Buffer.from(await blob.arrayBuffer());
    const string = bytes.toString("latin1");
    expect(string.startsWith("%PDF-1.5\n")).to.equal(true);
    expect(string).to.contain("/MediaBox [0 0 595.276 841.89]");
    expect(string).to.contain("/Title <feff00c900700072");
    expect(string.match(/\/Subtype \/Form/g).length).to.equal(1);
    // The table has the right places
    const start = Number(/startxref\n(\d+)/.exec(string)[1]);
    expect(string.slice(start, start + 4)).to.equal("xref");
    const offsets = [...string.slice(start).matchAll(/^(\d{10}) 00000 n/gm)];
    expect(offsets.length).to.equal(6);
    offsets.forEach(([, offset], i) =>
      expect(string.slice(Number(offset)).startsWith(`${i + 1} 0 obj`)).to.equal(true)
    );
  });
});

describe("test page: items", () => {
  const closeTo = (a, b, margin = 0.02) => {
    for (const key of Object.keys(b)) {
      expect(a[key], key).to.be.closeTo(b[key], margin);
    }
  };
  const complete = (object) => ({ ...OBJECT_DEFAULTS[object.type], ...object });
  const star = complete({
    ...NEW_SHAPES.star,
    x: 100,
    y: 200,
    width: 80,
    height: 50,
    rotation: 30,
  });

  it("only stores what is different, by id, and never null", () => {
    const stored = {
      objects: {
        abc: { ...star, color: undefined, outline: 0 },
        later: { type: "video", speed: 2 },
      },
      order: ["abc", "caption", "gone"],
    };
    const packed = packPage(stored);
    expect(packed).to.deep.equal({
      objects: {
        abc: {
          type: "shape",
          shape: NEW_SHAPES.star.shape,
          x: 100,
          y: 200,
          width: 80,
          height: 50,
          rotation: 30,
        },
        later: { type: "video", speed: 2 },
      },
      order: ["abc", "caption", "body", "intro", "title", "later"],
    });
    const page = completePage(packed);
    expect(page.objects).to.deep.equal({ abc: star });
    expect(packPage(packed)).to.deep.equal(packed);
    expect(JSON.stringify(packed)).to.not.contain("null");
  });

  it("keeps what is in front, whatever a file does with the objects", () => {
    const objects = { z: { type: "line" }, a: { type: "line", width: 3 } };
    const { order } = packPage({ objects });
    expect(order).to.deep.equal(["caption", "body", "intro", "title", "z", "a"]);
    const sorted = { a: objects.a, z: objects.z };
    expect(completePage({ objects: sorted, order }).order).to.deep.equal(order);
  });

  it("opens a page of the first version as it was", () => {
    const old = { format: "A3", blocks: { title: { text: "Hi", size: 90 } } };
    const page = completePage(old);
    expect(page.objects).to.deep.equal({});
    expect(page.blocks.title.x).to.equal(undefined);
    expect(packPage(old)).to.deep.equal(old);
  });

  it("keeps the running text in place when a block gets one of its own", async () => {
    const counts = { title: 1, intro: 3, body: 40, caption: 1 };
    const lines = (count) => Array.from({ length: count }, () => ({ items: [{}] }));
    const setText = async (name) => lines(counts[name]);
    const before = await layoutPage(completePage({}), setText);
    const stored = freezeBlocks({}, before.blocks);
    const after = await layoutPage(completePage(packPage(stored)), setText);
    for (const name of Object.keys(counts)) {
      closeTo(after.blocks[name], before.blocks[name]);
    }
    expect(after.lines.length).to.equal(before.lines.length);
    expect(after.overflow).to.deep.equal({});
    // Only the block that moves, moves
    editItems(stored, { title: { y: 300 } });
    const moved = await layoutPage(completePage(stored), setText);
    expect(moved.blocks.title.y).to.equal(300);
    closeTo(moved.blocks.body, before.blocks.body);
  });

  it("resizes a turned frame from the other side", () => {
    const frame = getFrame(star);
    const corners = getCorners(frame);
    const point = fromFrame(frame, { x: 230, y: 290 });
    const resized = resizeFrame(frame, [1, 1], point);
    closeTo(getCorners(resized)[0], corners[0]);
    closeTo(getCorners(resized)[2], point);
    const centered = resizeFrame(frame, [1, 0], point, { fromCenter: true });
    closeTo(getCenter(centered), getCenter(frame));
    const ratio = resizeFrame(frame, [1, 1], point, { keepRatio: true });
    expect(ratio.width / ratio.height).to.be.closeTo(80 / 50, 0.001);
  });

  it("resizes a turned text around its corner", () => {
    const item = complete({ type: "text", x: 50, y: 60, width: 200, rotation: 90 });
    const frame = getFrame(item, { height: 40 });
    const corners = getCorners(frame);
    closeTo(corners[0], { x: 50, y: 60 });
    const resized = resizeFrame(frame, [-1, 0], { x: 50, y: 100 });
    closeTo(getCorners(resized)[1], corners[1]);
    expect(fitToFrame(item, frame, resized, [-1, 0]).width).to.equal(160);
  });

  it("turns around the center", () => {
    for (const item of [
      star,
      complete({ type: "text", x: 50, y: 60, width: 200 }),
      complete({ type: "line", x: 10, y: 20, width: 90 }),
      complete({ type: "glyph", x: 10, y: 20, size: 90 }),
    ]) {
      const info = {
        height: 40,
        bounds: { xMin: 0.1, yMin: -0.2, xMax: 0.5, yMax: 1 },
      };
      const frame = getFrame(item, info);
      const turned = getFrame({ ...item, ...rotateItem(item, frame, 400) }, info);
      expect(turned.rotation).to.equal(40);
      closeTo(fromFrame(turned, getCenter(turned)), fromFrame(frame, getCenter(frame)));
    }
  });

  it("moves the end of a line", () => {
    const line = complete({ type: "line", x: 10, y: 20, width: 90 });
    const moved = { ...line, ...moveLineEnd(line, true, { x: 10, y: 70 }) };
    expect(moved.width).to.equal(50);
    expect(moved.rotation).to.equal(90);
    const back = { ...moved, ...moveLineEnd(moved, true, { x: 100, y: 20 }) };
    closeTo(back, { x: 10, y: 20, width: 90, rotation: 0 });
  });

  it("is the same again on the first size of paper", () => {
    const [a4, b2] = [
      { width: 595, height: 842 },
      { width: 2004, height: 1417 },
    ];
    for (const item of [star, complete({ type: "line", x: 9, y: 20, weight: 3 })]) {
      const large = { ...item, ...scaleItem(item, getFrame(item), a4, b2) };
      const back = { ...large, ...scaleItem(large, getFrame(large), b2, a4) };
      const { x, y, width } = item;
      closeTo(back, { x, y, width }, 0.05);
    }
  });

  it("turns a shape into points without moving it", () => {
    const frame = getFrame(star);
    const path = makeOutline(star);
    const matrix = makeMatrix(frame, frame.x, frame.y + frame.height, 0.01);
    const item = complete(
      makePathItem(path, {
        frame,
        scale: 1 / OUTLINE_UNITS,
        origin: { x: frame.x, y: frame.y + frame.height },
        color: "#123456",
      })
    );
    expect(item.color).to.equal("#123456");
    expect(JSON.stringify(item.contours)).to.not.match(/null|attrs|fontra/);
    const newFrame = getFrame(item);
    const newMatrix = makeMatrix(
      newFrame,
      newFrame.x,
      newFrame.y + newFrame.height,
      0.01
    );
    const newPath = makeOutline(item);
    for (let i = 0; i < path.numPoints; i++) {
      closeTo(
        applyMatrix(newMatrix, newPath.getPoint(i)),
        applyMatrix(matrix, path.getPoint(i)),
        0.03
      );
    }
    const point = { x: 12, y: 34 };
    closeTo(applyMatrix(matrix, invertPoint(matrix, point)), point);
  });

  it("makes every shape fit its frame", () => {
    for (const shape of Object.values(NEW_SHAPES)) {
      const item = complete(shape);
      const frame = getFrame(item);
      closeTo(
        makeOutline(item).getBounds(),
        {
          xMin: 0,
          yMin: 0,
          xMax: frame.width * OUTLINE_UNITS,
          yMax: frame.height * OUTLINE_UNITS,
        },
        1
      );
      expect(getHandles(item).length).to.be.above(1);
      expect(isInFrame(frame, getCenter(frame))).to.equal(true);
    }
  });

  it("snaps, aligns and distributes", () => {
    const size = { width: 600, height: 800 };
    const lines = getSnapLines(size, 50, [{ x: 100, y: 100, width: 50, height: 50 }]);
    const box = { x: 148, y: 393, width: 300, height: 20 };
    const { dx, dy, guides } = snapBox(box, lines, 6);
    expect([dx, dy]).to.deep.equal([2, -3]);
    expect(guides).to.deep.equal({ x: 150, y: 400 });
    expect(snapBox(box, lines, 1).guides).to.deep.equal({ x: undefined, y: undefined });

    const area = { x: 50, y: 50, width: 500, height: 700 };
    expect(alignBoxes([box], "center", area)).to.deep.equal([{ dx: 2, dy: 0 }]);
    const boxes = [0, 100, 30].map((x) => ({ x, y: x, width: 10, height: 10 }));
    expect(alignBoxes(boxes, "right", area).map(({ dx }) => dx)).to.deep.equal([
      100, 0, 70,
    ]);
    expect(distributeBoxes(boxes, "x").map(({ dx }) => dx)).to.deep.equal([0, 0, 20]);
    expect(getBox(boxes)).to.deep.equal({ x: 0, y: 0, width: 110, height: 110 });
  });

  it("changes what is in front", () => {
    const order = ["a", "b", "c", "d"];
    const move = (ids, step) => reorder(order, new Set(ids), step).join("");
    expect(move(["b"], 1)).to.equal("acbd");
    expect(move(["b"], -1)).to.equal("bacd");
    expect(move(["d"], 1)).to.equal("abcd");
    expect(move(["a"], -1)).to.equal("abcd");
    expect(move(["a", "c"], Infinity)).to.equal("bdac");
    expect(move(["b", "d"], -Infinity)).to.equal("bdac");
    expect(completeOrder(["x", "b", "b"], ["a", "b"])).to.deep.equal(["b", "a"]);
  });

  it("knows where the text cursor goes", () => {
    const glyphs = [
      { cluster: 0, left: 0, advance: 10 },
      { cluster: 1, left: 10, advance: 20 }, // A ligature of two
      { cluster: 3, left: 30, advance: 10 },
    ];
    const places = (...args) => getCarets(...args).map(({ x }) => x);
    expect(places(glyphs, [5, 6, 7, 8, 9], false)).to.deep.equal([0, 10, 20, 30, 40]);
    const rtl = [
      { cluster: 1, left: 0, advance: 10 },
      { cluster: 0, left: 10, advance: 10 },
    ];
    expect(places(rtl, [0, 1, 2], true)).to.deep.equal([20, 10, 0]);
    expect(places([], [3], false).length).to.equal(1);
  });

  it("writes colors, outlines and turned shapes to a PDF", async () => {
    const frame = getFrame(star);
    const matrix = makeMatrix(frame, frame.x, frame.y + frame.height, 0.01);
    const path = makeOutline(star);
    const blob = await makePDF({
      size: { width: 600, height: 800 },
      items: [
        { path, matrix, color: "#ff0000", outline: 0 },
        { path, matrix, color: "#0000ff", outline: 2 },
      ],
      paper: "#ffffff",
      title: "x",
    });
    const string = Buffer.from(await blob.arrayBuffer()).toString("latin1");
    expect(string.match(/\/Subtype \/Form/g).length).to.equal(2);
    expect(string).to.not.match(/NaN|undefined/);
  });
});
