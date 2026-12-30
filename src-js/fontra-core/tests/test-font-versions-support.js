import {
  copyLocalData,
  getSiblingIdentifier,
  groupByDay,
} from "@fontra/core/font-versions-support.js";
import { expect } from "chai";

class Storage {
  constructor(items) {
    this.items = new Map(Object.entries(items));
  }
  get length() {
    return this.items.size;
  }
  key(index) {
    return [...this.items.keys()][index];
  }
  getItem(key) {
    return this.items.get(key) ?? null;
  }
  setItem(key, value) {
    this.items.set(key, value);
  }
}

describe("font-versions-support", () => {
  it("getSiblingIdentifier", () => {
    expect(getSiblingIdentifier("A.fontra", "B.fontra")).to.equal("B.fontra");
    expect(getSiblingIdentifier("C:/Fonts/A.fontra", "B.fontra")).to.equal(
      "C:/Fonts/B.fontra"
    );
    expect(getSiblingIdentifier("x/A.designspace", "B/B.designspace")).to.equal(
      "x/B/B.designspace"
    );
  });

  it("copyLocalData", () => {
    const storage = new Storage({
      "sketch.x/A.fontra": "1",
      "grid.x/A.fontra": "2",
      "sketch.y/x/A.fontra": "3",
      "theme": "dark",
    });
    copyLocalData("x/A.fontra", "x/B.fontra", storage);
    expect(Object.fromEntries(storage.items)).to.deep.equal({
      "sketch.x/A.fontra": "1",
      "grid.x/A.fontra": "2",
      "sketch.y/x/A.fontra": "3",
      "theme": "dark",
      "sketch.x/B.fontra": "1",
      "grid.x/B.fontra": "2",
    });
  });

  it("groupByDay", () => {
    const now = new Date(2026, 11, 30, 0, 30);
    const versions = [
      new Date(2026, 11, 30, 0, 10),
      new Date(2026, 11, 29, 23, 50),
      new Date(2026, 11, 29, 9, 0),
      new Date(2026, 11, 1, 9, 0),
    ].map((date) => ({ timestamp: date.getTime() / 1000 }));
    expect(
      groupByDay(versions, now).map(({ age, versions }) => [age, versions.length])
    ).to.deep.equal([
      [0, 1],
      [1, 2],
      [29, 1],
    ]);
  });
});
