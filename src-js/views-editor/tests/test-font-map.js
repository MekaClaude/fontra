import { expect } from "chai";
import {
  FONT_MAP_GROUPS,
  fitView,
  getFontMapLayout,
  getFontMapProgress,
  getGroupCharacters,
  getNeighborCell,
  zoomView,
} from "../src/font-map-data.js";

const [lowercase, capitals, figures] = FONT_MAP_GROUPS;

describe("font map", () => {
  it("has every basic letter and figure once", () => {
    const sorted = (group) => getGroupCharacters(group).sort().join("");
    expect(sorted(lowercase)).to.equal("abcdefghijklmnopqrstuvwxyzæœ");
    expect(sorted(capitals)).to.equal("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    expect(sorted(figures)).to.equal("0123456789");
  });

  for (const group of FONT_MAP_GROUPS) {
    it(`gives everything a place of its own: ${group.id}`, () => {
      const { cells, bounds } = getFontMapLayout(group);
      expect(cells.map(({ character }) => character)).to.deep.equal(
        getGroupCharacters(group)
      );
      cells.forEach((a, index) => {
        expect(a.x).to.be.at.least(0);
        expect(a.y).to.be.at.least(0);
        expect(a.x + a.size).to.be.at.most(bounds.width);
        expect(a.y + a.size).to.be.at.most(bounds.height);
        for (const b of cells.slice(index + 1)) {
          const overlaps =
            a.x < b.x + b.size &&
            b.x < a.x + a.size &&
            a.y < b.y + b.size &&
            b.y < a.y + a.size;
          expect(overlaps, `${a.character} and ${b.character}`).to.equal(false);
        }
      });
    });
  }

  it("suggests the first letter that isn't drawn", () => {
    const drawn = new Set("noh");
    expect(getFontMapProgress(lowercase, (c) => drawn.has(c))).to.deep.equal({
      total: 28,
      drawn: 3,
      next: "m",
    });
    expect(getFontMapProgress(figures, () => true).next).to.equal(undefined);
  });

  it("finds the neighbor for an arrow key", () => {
    const { cells } = getFontMapLayout(lowercase);
    const go = (character, key) =>
      getNeighborCell(
        cells,
        cells.find((cell) => cell.character === character),
        key
      )?.character;
    expect(go("n", "ArrowRight")).to.equal("o");
    expect(go("h", "ArrowRight")).to.equal("m");
    expect(go("i", "ArrowDown")).to.equal("f");
    expect(go("h", "ArrowLeft")).to.equal(undefined);
  });

  it("fits the map in an area, in the middle", () => {
    const view = fitView(
      { width: 100, height: 50 },
      { x: 10, y: 0, width: 50, height: 50 }
    );
    expect(view).to.deep.equal({ x: 10, y: 12.5, zoom: 0.5 });
  });

  it("keeps the point under the mouse in place while zooming", () => {
    const view = { x: 10, y: 20, zoom: 1 };
    const point = { x: 60, y: 70 };
    expect(zoomView(view, 2, point)).to.deep.equal({ x: -40, y: -30, zoom: 2 });
    expect(zoomView(view, 1000, point).zoom).to.equal(8);
  });
});
