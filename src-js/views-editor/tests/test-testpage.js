import { expect } from "chai";
import {
  completePage,
  getContrast,
  getPageSize,
  packPage,
  rateContrast,
  storePage,
  TEST_PAGES_KEY,
} from "../src/testpage-data.js";
import { breakLines, layoutPage, placeLine } from "../src/testpage-layout.js";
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
      items: [0, 1, 2].map((i) => ({ path, scale: 0.01, x: 10 * i, y: 20 })),
      ink: "#ff0000",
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
