// The Test Page in the built app: open, edit on the page, undo, save, PDF, layouts, and
// going back to a saved version: node testpage.mjs <out>
// With a font from the previous version (-Font), compare opened.png with its own picture.
import fs from "node:fs";
import path from "node:path";
import { connect, sleep } from "./driver.mjs";
const openTestPage = async (app) => {
  await app.menu("Font", "Test Page");
  const p = await app.page(/testpage\.html/);
  await p.waitFor("window.testPageController?.drawing", 40);
  await p.js("await sleep(1500)");
  return p;
};
const picture = async (p, out, name) => {
  const d = await p.js(
    `const c = testPageController; await c.scheduleRender(); const b = await c.makePicture(); return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });`
  );
  fs.writeFileSync(
    path.join(out, name + ".png"),
    Buffer.from(d.split(",")[1], "base64")
  );
};
const stored = (font) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(font, "font-data.json"))).customData?.[
      "fontra.testPages"
    ];
  } catch (e) {
    return String(e);
  }
};
const out = process.argv[2];
const app = await connect(out);
const { editor } = app;
const font = app.run.font;
let bad = 0;
const report = (n, ok, d = "") => {
  if (!ok) bad++;
  console.log(ok ? "ok  " : "FAIL", n, d);
};
const step = async (n, f) => {
  try {
    await f();
  } catch (e) {
    report(n, false, e.message.slice(0, 300));
  }
};
const p = await openTestPage(app);
const before = JSON.stringify(stored(font));
await picture(p, out, "opened");
report("opening writes nothing", JSON.stringify(stored(font)) === before);
const state = () =>
  p.js(
    `const c = testPageController; return { objects: c.stored.objects ?? {}, order: c.page.order, selection: c.selection, frames: c.frames, points: !!c.pageCanvas.points, writing: c.isWriting }`
  );
// Page point (pt) to window pixels
const at = (x, y) =>
  p.js(
    `const c = testPageController, r = c.stage.getBoundingClientRect(), s = c.pageCanvas.toStage({ x: ${x}, y: ${y} }); return [r.x + s.x, r.y + s.y]`
  );
const size = await p.js(`return testPageController.layout.size`);
const tool = async (i) =>
  p.js(
    `const b = testPageController.tools.querySelectorAll("button")[${i}].getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]`
  );
const center = async (id) => {
  const f = (await state()).frames[id];
  return at(f.x + f.width / 2, f.y + f.height / 2);
};
const newest = (a, b) => Object.keys(b.objects).find((k) => !(k in a.objects));
const ids = {};
for (const [i, kind, x, y] of [
  [1, "glyph", 0.2, 0.75],
  [2, "rectangle", 0.45, 0.7],
  [5, "star", 0.65, 0.7],
  [7, "arrow", 0.85, 0.7],
])
  await step("drag " + kind, async () => {
    const a = await state();
    await p.dragAlong([await tool(i), await at(size.width * x, size.height * y)]);
    await sleep(900);
    const b = await state();
    ids[kind] = newest(a, b);
    const f = b.frames[ids[kind]];
    report(
      "drag a " + kind + " to the page",
      !!ids[kind] && Math.abs(f.x + f.width / 2 - size.width * x) < size.width * 0.05,
      ids[kind]
    );
  });
await step("text", async () => {
  const a = await state();
  await p.clickAt(await tool(0));
  await sleep(900);
  const b = await state();
  ids.text = newest(a, b);
  report("click adds a text, ready to write", !!ids.text && b.writing);
  await p.type("Bonjour");
  await sleep(1800);
  const c = await state();
  report(
    "typing on the page",
    c.objects[ids.text].text === "Bonjour",
    JSON.stringify(c.objects[ids.text])
  );
  await p.key("Escape", 27);
});
await step("move", async () => {
  const a = (await state()).objects[ids.rectangle];
  const from = await center(ids.rectangle);
  await p.dragAlong([from, [from[0] + 37, from[1] - 61]]);
  await sleep(700);
  const b = (await state()).objects[ids.rectangle];
  report("move with the mouse", b.x > a.x && b.y < a.y, [a.x, a.y, b.x, b.y].join());
  await p.key("ArrowRight", 39);
  await sleep(600);
  const c = (await state()).objects[ids.rectangle];
  report("arrow key moves one point", Math.abs(c.x - b.x - 1) < 0.02);
  await p.key("z", 90, { modifiers: 2, code: "KeyW" });
  await sleep(600);
  const d = (await state()).objects[ids.rectangle];
  report("undo (AZERTY)", d.x === b.x, d.x + " " + b.x);
  await p.key("z", 90, { modifiers: 10, code: "KeyW" });
  await sleep(600);
  report("redo", (await state()).objects[ids.rectangle].x === c.x);
  await p.key("z", 90, { modifiers: 2, code: "KeyW" });
  await sleep(500);
});
await step("resize, turn", async () => {
  const g = await p.js(`return testPageController.pageCanvas.getHandlePlaces()`);
  const r = await p.js(
    `const r = testPageController.stage.getBoundingClientRect(); return [r.x, r.y]`
  );
  const pt = (h) => {
    const q = g.find(
      ({ handle }) => JSON.stringify(handle) === JSON.stringify(h)
    ).point;
    return [q.x + r[0], q.y + r[1]];
  };
  const a = (await state()).objects[ids.rectangle];
  const k = pt([1, 1]);
  await p.dragAlong([k, [k[0] + 31, k[1] + 23]]);
  await sleep(600);
  const b = (await state()).objects[ids.rectangle];
  report("resize", b.width > a.width && b.height > a.height);
  const g2 = await p.js(`return testPageController.pageCanvas.getHandlePlaces()`);
  const t = g2.find(({ handle }) => handle === "turn").point;
  await p.dragAlong([
    [t.x + r[0], t.y + r[1]],
    [t.x + r[0] + 60, t.y + r[1] + 20],
  ]);
  await sleep(600);
  report(
    "turn",
    !!(await state()).objects[ids.rectangle].rotation,
    (await state()).objects[ids.rectangle].rotation
  );
});
const A = path.join(font, "glyphs");
const glyphFiles = () =>
  fs
    .readdirSync(A)
    .map((f) => f + fs.statSync(path.join(A, f)).mtimeMs)
    .join();
const g0 = glyphFiles();
await step("glyph points", async () => {
  await p.clickAt(await center(ids.glyph));
  await p.key("Enter", 13);
  await sleep(500);
  report("Enter edits points", (await state()).points);
  await p.shot("points");
  const q = await p.js(
    `const c = testPageController, { path, matrix } = c.pageCanvas.getOutline(${JSON.stringify(ids.glyph)}); const o = path.getPoint(0); const x = matrix[0] * o.x + matrix[2] * o.y + matrix[4], y = matrix[1] * o.x + matrix[3] * o.y + matrix[5]; const r = c.stage.getBoundingClientRect(), s = c.pageCanvas.toStage({ x, y }); return [r.x + s.x, r.y + s.y]`
  );
  await p.dragAlong([q, [q[0] - 25, q[1] + 30]]);
  await sleep(700);
  const o = (await state()).objects[ids.glyph];
  report(
    "moving a point makes a copy",
    o.type === "path" && !!o.glyph,
    o.type + " " + o.glyph
  );
  await p.key("Escape", 27);
  report("the font's glyphs are not touched", glyphFiles() === g0);
});
await step("duplicate, delete", async () => {
  await p.clickAt(await center(ids.star));
  const n = Object.keys((await state()).objects).length;
  await p.key("d", 68, { modifiers: 2, code: "KeyD" });
  await sleep(600);
  const m = Object.keys((await state()).objects).length;
  await p.key("Delete", 46);
  await sleep(600);
  report(
    "duplicate and delete",
    m === n + 1 && Object.keys((await state()).objects).length === n,
    [n, m].join()
  );
});
await step("save", async () => {
  await p.shot("edited");
  await picture(p, out, "edited");
  await sleep(1500);
  const s = stored(font).pages[0];
  const now = await state();
  report(
    "saved in the font",
    Object.keys(s.objects).sort().join() === Object.keys(now.objects).sort().join() &&
      s.order.join() === now.order.join(),
    JSON.stringify(s).length + " characters"
  );
  const old = JSON.parse(before ?? "{}").pages?.[0] ?? {};
  const sorted = (value) =>
    JSON.stringify(value, (_, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort())
        : v
    );
  report(
    "what was there before is kept",
    Object.keys(old).every(
      (k) => ["objects", "order"].includes(k) || sorted(old[k]) === sorted(s[k])
    )
  );
  await p.js(`setTimeout(() => location.reload(), 50)`);
  await sleep(3000);
  await p.waitFor("window.testPageController?.drawing", 40);
  await sleep(1500);
  await picture(p, out, "reloaded");
});
await step("pdf", async () => {
  const d = await p.js(
    `const c = testPageController; let b; const s = c.save; c.save = (x) => { b = x; }; await c.savePDF(); c.save = s; const f = new FileReader(); return await new Promise((r) => { f.onload = () => r(f.result); f.readAsDataURL(b); });`
  );
  fs.writeFileSync(path.join(out, "page.pdf"), Buffer.from(d.split(",")[1], "base64"));
  report("PDF", d.length > 5000, d.length);
});
await step("layouts", async () => {
  const n = await p.js(
    `return testPageController.item.parentElement.querySelectorAll(".testpage-layouts").length`
  );
  const L = ["poster", "alphabet"];
  const all = await p.js(
    `return [...document.querySelectorAll(".testpage-settings > .testpage-section > .testpage-layouts button")].filter((b) => b.offsetParent).map((b) => b.textContent)`
  );
  console.log("    layouts:", all.join(" | "));
  for (const [i, t] of all.entries()) {
    const t0 = Date.now();
    await p.clickText(t, "button");
    await p.js(`await testPageController.isRendering`);
    await sleep(1200);
    await p.shot("layout" + i);
    report(
      "layout " + t,
      Object.keys((await state()).frames).length > 0,
      Object.keys((await state()).frames).length + " items"
    );
  }
});
await step("save strategy", async () => {
  const cmd = (c, a = {}) =>
    editor.js(
      `return await editorController.fontController.versionCommand(${JSON.stringify(c)}, ${JSON.stringify(a)})`
    );
  await sleep(1500);
  const one = JSON.stringify(stored(font));
  await cmd("saveVersion", { name: "One" });
  const v = (await cmd("getVersions")).versions.find((x) => x.name === "One");
  await p.js(
    `await testPageController.useLayout("${"poster"}").catch(() => testPageController.swapColors()); await sleep(2500)`
  );
  await p.js(`testPageController.swapColors(); await sleep(2500)`);
  const two = JSON.stringify(stored(font));
  await cmd("restoreVersion", { identifier: v.identifier });
  await sleep(4000);
  report(
    "a saved version brings the page back",
    two !== one && JSON.stringify(stored(font)) === one
  );
  const shown = await p.js(`return testPageController.page.ink`);
  report(
    "the open page follows",
    shown === (JSON.parse(one).pages[0].ink ?? "#000000"),
    shown
  );
});
if (bad) app.errors.push(bad + " checks failed");
await app.finish();
