// The grid settings and the checklist are saved in the font.

import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeFontController } from "../../_shared/tests/fake-font-controller.mjs";
import { FontItem } from "../../_shared/font-item.js";
import * as store from "../grid-store.js";

const KEY = "fontra.controlGrid";
const items = new Map();
globalThis.localStorage = {
  getItem: (key) => items.get(key) ?? null,
  setItem: (key, value) => void items.set(key, String(value)),
};

test("settings on this computer move in the font, and the font wins after that", async () => {
  items.set("fontra.controlGrid.a", JSON.stringify({ columnLines: 9 }));
  const font = new FakeFontController();
  const item = new FontItem(font, KEY, () => {});
  store.setProject("a", item);
  assert.equal(store.state.settings.columnLines, 9);
  await item.flush();
  assert.equal(font.customData[KEY].columnLines, 9);
  assert.equal(font.customData[KEY].version, 1);
  assert.ok(items.has("fontra.controlGrid.a"));

  store.setGlyphEnabled("A", false);
  store.persist();
  await item.flush();
  assert.deepEqual(font.customData[KEY].glyphStates, { A: false });

  // The same font, moved
  store.setProject("b", new FontItem(font, KEY, () => {}));
  assert.equal(store.state.settings.columnLines, 9);
  assert.equal(store.glyphEnabled("A"), false);
});

test("a font without settings is not changed by opening it", async () => {
  const font = new FakeFontController();
  const item = new FontItem(font, KEY, () => {});
  store.setProject("c", item);
  await item.flush();
  assert.deepEqual(font.writes, []);
});

test("a font that can't hold the settings has them on this computer", () => {
  const font = new FakeFontController({ canStoreCustomData: false });
  store.setProject("d", new FontItem(font, KEY, () => {}));
  store.state.settings.rowLines = 5;
  store.persist();
  assert.equal(JSON.parse(items.get("fontra.controlGrid.d")).rowLines, 5);
});

test("only changes from elsewhere are reported", async () => {
  const font = new FakeFontController();
  const seen = [];
  const item = new FontItem(font, KEY, (value) => seen.push(value));
  item.set({ a: 1 });
  await item.flush();
  font.notify();
  assert.deepEqual(seen, []);
  font.customData[KEY] = { a: 2 };
  font.notify();
  delete font.customData[KEY];
  font.notify();
  assert.deepEqual(seen, [{ a: 2 }, undefined]);
});
