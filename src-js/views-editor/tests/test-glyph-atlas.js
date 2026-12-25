import { expect } from "chai";
import { getLevelScale, GlyphAtlas, Shelves, snap } from "../src/glyph-atlas.js";

function makeContext(log, transform) {
  const context = { a: 1, e: 0, f: 0, ...transform };
  return {
    log,
    fillStyle: null,
    getTransform: () => context,
    setTransform: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    clearRect: () => {},
    fill(path) {
      log.push(["fill", path.name, this.fillStyle]);
    },
    drawImage: (canvas, ...numbers) => log.push(["copy", ...numbers]),
  };
}

function makeCanvas(log) {
  return { addEventListener: () => {}, getContext: () => makeContext(log) };
}

function makeGlyphs(number, bounds = { xMin: 0, yMin: 0, xMax: 500, yMax: 700 }) {
  const path = { name: "A" };
  const glyph = { filledPath2d: path, flattenedPath2d: path, controlBounds: bounds };
  return Array.from({ length: number }, (_, i) => ({ x: 600 * i, y: 0, glyph }));
}

function draw(atlas, glyphs, log, scale = 0.02) {
  atlas.startFrame({
    numGlyphs: glyphs.length,
    unitsPerEm: 1000,
    scale,
    x: 0,
    y: 0,
  });
  atlas.fillGlyphs(makeContext(log, { a: scale }), glyphs, () => "#000");
}

describe("glyph-atlas tests", () => {
  let screen, pages, updates, atlas;

  beforeEach(() => {
    screen = [];
    pages = [];
    updates = 0;
    atlas = new GlyphAtlas(
      () => updates++,
      () => makeCanvas(pages)
    );
  });

  afterEach(() => clearTimeout(atlas._restTimer));

  const count = (log, kind) => log.filter(([k]) => k === kind).length;

  it("copies glyphs from the second frame on", () => {
    const glyphs = makeGlyphs(200);
    draw(atlas, glyphs, screen);
    expect(updates).to.equal(1);
    // The first one is new, the rest are the same outline
    expect(count(screen, "fill") + count(screen, "copy")).to.equal(200);
    screen.length = 0;
    pages.length = 0;
    draw(atlas, glyphs, screen);
    expect(count(screen, "copy")).to.equal(200);
    expect(count(screen, "fill")).to.equal(0);
    expect(count(pages, "fill")).to.be.lessThan(17);
    pages.length = 0;
    draw(atlas, glyphs, screen);
    expect(count(pages, "fill")).to.equal(0);
  });

  it("isn't active for a few glyphs, or for large ones", () => {
    draw(atlas, makeGlyphs(10), screen);
    expect(atlas.isActive).to.equal(false);
    draw(atlas, makeGlyphs(200), screen, 1);
    expect(atlas.isActive).to.equal(false);
  });

  it("copies exact pictures to whole pixels at rest", () => {
    const glyphs = makeGlyphs(50);
    draw(atlas, glyphs, screen, 0.0213);
    draw(atlas, glyphs, screen, 0.0213);
    const [, , , width, height, x, y, toWidth, toHeight] = screen.at(-1);
    expect([toWidth, toHeight]).to.deep.equal([width, height]);
    expect([x % 1, y % 1].map(Math.abs)).to.deep.equal([0, 0]);
  });

  it("scales pictures down while zooming", () => {
    const glyphs = makeGlyphs(50);
    draw(atlas, glyphs, screen, 0.02);
    draw(atlas, glyphs, screen, 0.021);
    pages.length = 0;
    draw(atlas, glyphs, screen, 0.0215);
    expect(count(pages, "fill")).to.equal(0);
    const [, , , width, , , , toWidth] = screen.at(-1);
    expect(toWidth / width).to.be.within(0.7, 1);
  });

  it("draws nothing for an empty glyph, and outlines for lines with a weight", () => {
    const empty = makeGlyphs(50, undefined);
    empty.forEach(({ glyph }) => (glyph.controlBounds = undefined));
    draw(atlas, empty, screen);
    expect(screen).to.deep.equal([]);
    const lines = makeGlyphs(50);
    lines[0].glyph.filledPath2d = { name: "outline" };
    draw(atlas, lines, screen);
    draw(atlas, lines, screen);
    expect(count(screen, "fill")).to.equal(100);
  });

  it("falls back to outlines when full, and starts over", () => {
    const glyphs = Array.from({ length: 3000 }, () => makeGlyphs(1)[0]);
    draw(atlas, glyphs, screen, 0.25);
    screen.length = 0;
    draw(atlas, glyphs, screen, 0.25);
    expect(count(screen, "fill")).to.be.greaterThan(0);
    expect(count(screen, "fill") + count(screen, "copy")).to.equal(3000);
    expect(atlas.isFull).to.equal(true);
    draw(atlas, glyphs.slice(0, 50), screen, 0.25);
    expect(atlas.isFull).to.equal(false);
  });

  it("puts rectangles next to each other", () => {
    const shelves = new Shelves(100);
    expect(shelves.findPlace(60, 20)).to.deep.equal({ left: 0, top: 0 });
    expect(shelves.findPlace(40, 22)).to.deep.equal({ left: 60, top: 0 });
    expect(shelves.findPlace(10, 24)).to.deep.equal({ left: 0, top: 24 });
    expect(shelves.findPlace(101, 10)).to.equal(null);
    expect(shelves.findPlace(10, 60)).to.equal(null);
  });

  it("rounds scales up to a level, and positions to a quarter", () => {
    expect(getLevelScale(0.5)).to.equal(0.5);
    expect(getLevelScale(0.51)).to.be.closeTo(Math.SQRT1_2, 1e-9);
    expect(snap(3.3)).to.deep.equal({ pixel: 3, phase: 1 });
    expect(snap(3.9)).to.deep.equal({ pixel: 4, phase: 0 });
    expect(snap(-0.3)).to.deep.equal({ pixel: -1, phase: 3 });
  });
});
