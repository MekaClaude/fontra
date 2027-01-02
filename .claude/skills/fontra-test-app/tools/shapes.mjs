// Curve Harmonizer, Smart Shapes and Shape Effects in the built app: each tool, one undo
// step, and the shapes on disk. In English, with the default font: node shapes.mjs <out>
import fs from "node:fs";
import path from "node:path";
import { connect, sleep } from "./driver.mjs";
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
const undo = () =>
  editor
    .js(`editorController.canvasController.canvas.focus()`)
    .then(() => editor.key("z", 90, { modifiers: 2, code: "KeyW" }))
    .then(() => sleep(500));
const P = (id) => `all().find((e) => e.localName === "panel-${id}")`;
const press = async (id, text) => {
  const pt = await editor.js(
    `const p = ${P(id)}; const b = all(p.shadowRoot).filter((e) => e.localName === "button" && visible(e)).find((e) => (e.textContent.trim() || e.title || e.ariaLabel) === ${JSON.stringify(text)} || e.title === ${JSON.stringify(text)}); if (!b) return "buttons: " + all(p.shadowRoot).filter((e) => e.localName === "button" && visible(e)).map((e) => e.textContent.trim() || e.title).join("|"); if (b.disabled) return "disabled"; b.scrollIntoViewIfNeeded(); await sleep(200); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`
  );
  if (!Array.isArray(pt)) throw new Error(text + ": " + pt);
  await editor.clickAt(pt);
  await sleep(400);
};
const slide = async (id, label, to) => {
  const r = await editor.js(
    `const s = all(${P(id)}.shadowRoot).filter((e) => e.type === "range" && visible(e)).find((s) => (s.ariaLabel || s.closest(".row, label, div")?.textContent || "").includes(${JSON.stringify(label)})); if (!s) return all(${P(id)}.shadowRoot).filter((e) => e.type === "range" && visible(e)).map((s) => s.ariaLabel + "/" + s.closest(".row, label, div")?.textContent).join("|"); s.scrollIntoViewIfNeeded(); await sleep(200); const r = s.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, (s.value - s.min) / (s.max - s.min)]`
  );
  if (!Array.isArray(r)) throw new Error("slider " + label + ": " + r);
  const y = r[1] + r[3] / 2,
    x = (f) => r[0] + 8 + (r[2] - 16) * f;
  await editor.dragAlong([
    [x(r[4]), y],
    [x((r[4] + to) / 2), y],
    [x(to), y],
  ]);
  await sleep(600);
};
const shapes = () =>
  editor.js(
    `const p = ${P("smart-shapes")}, sc = editorController.sceneController, old = sc.selection; sc.selection = new Set(Array.from({ length: __test.glyph().glyph.instance.path.numPoints }, (_, i) => "point/" + i)); const r = p.getSelectedShapes().map((s) => ({ kind: s.shape.kind, intact: s.isIntact, c: s.contourIndex, n: s.numContours, shape: s.shape })); sc.selection = old; return r`
  );
const sum = async () => {
  const s = await editor.summary();
  return s.coordinates;
};
const num = async () => (await editor.summary()).contours;
const layers = (n) =>
  JSON.parse(fs.readFileSync(path.join(font, "glyphs", n + "^1.json"))).layers;
await editor.openGlyph("A");
await step("smart shapes", async () => {
  await editor.panel("smart-shapes");
  await editor.shot("smart");
  const names = await editor.js(
    `return all(${P("smart-shapes")}.shadowRoot).filter((e) => e.localName === "button" && visible(e)).map((e) => e.textContent.trim() || e.title || e.ariaLabel)`
  );
  console.log("    ", names.join(" | "));
  let x = 20;
  const before = await num();
  for (const n of names.slice(0, 10)) {
    await editor.js(`editorController.sceneController.selection = new Set()`);
    await press("smart-shapes", n);
    const a = await num();
    await editor.dragGlyph([
      [x, 100],
      [x + 160, 300],
    ]);
    await sleep(400);
    report(
      "draw " + n,
      (await num()) > a && (await shapes()).at(-1)?.intact,
      JSON.stringify((await shapes()).at(-1)?.shape)
    );
    x += 15;
  }
  const s0 = await sum();
  const sliders = await editor.js(
    `return all(${P("smart-shapes")}.shadowRoot).filter((e) => e.type === "range" && visible(e)).map((s) => s.ariaLabel || s.closest(".row, label, div")?.textContent)`
  );
  console.log("     sliders:", sliders.join(" | "));
  await slide("smart-shapes", sliders[0], 0.8);
  const s1 = await sum();
  report("a slider changes the shape", s1 !== s0);
  await undo();
  report("one undo brings it back", (await sum()) === s0);
  await sleep(1500);
  const disk = Object.values(layers("A"));
  report(
    "shapes are on disk",
    JSON.stringify(disk).includes("fontra.shape"),
    disk.length + " layers"
  );
  await editor.js(`await editorController.reloadEverything(); await sleep(2500)`);
  await editor.openGlyph("A");
  const back = await shapes();
  report(
    "still smart after reading from disk",
    back.length === 10 && back.every((s) => s.intact),
    back.length
  );
  await editor.shot("smart-drawn");
});
await step("harmonizer", async () => {
  await editor.openGlyph("G");
  await editor.panel("curve-harmonizer");
  const o = await sum();
  const n = await editor.summary();
  // A bump: pull one handle
  await editor.select();
  await editor.js(`editorController.sceneController.selection = new Set()`);
  await editor.shot("harm0");
  await editor.js(`editorController.canvasController.canvas.focus()`);
  await editor.key("H", 72, { modifiers: 8, code: "KeyH" });
  await sleep(900);
  const h = await sum();
  report(
    "Shift+H",
    h !== o,
    await editor.js(
      `return ${P("curve-harmonizer")}.notice.textContent + " " + ${P("curve-harmonizer")}.flowValue.textContent`
    )
  );
  report("same number of points", h.split(" ").length === o.split(" ").length);
  await editor.shot("harm1");
  await undo();
  report("undo", (await sum()) === o);
  for (const b of ["Full", "Soft"]) {
    await press("curve-harmonizer", b);
    report("preset " + b, (await sum()) !== o);
    await undo();
  }
  report("undo of presets", (await sum()) === o);
  await slide("curve-harmonizer", "Fullness", 0.7);
  report("fullness slider", (await sum()) !== o);
  await undo();
  await slide("curve-harmonizer", "Strength", 0.4);
  await undo();
  report("strength slider, undo", (await sum()) === o);
  await editor.js(
    `const p = ${P("curve-harmonizer")}; p.matchInput.value = "O"; p.matchInput.dispatchEvent(new Event("change"))`
  );
  await sleep(300);
  await editor.js(`${P("curve-harmonizer")}.matchButton.click(); await sleep(900)`);
  report(
    "like the letter O",
    (await sum()) !== o,
    await editor.js(`return ${P("curve-harmonizer")}.notice.textContent`)
  );
  await undo();
  report("glyph as at the start", (await sum()) === o);
  await editor.openGlyph("E");
  const e = await sum();
  await press("curve-harmonizer", "Curve straight lines").catch(async (x) => {
    console.log("     ", x.message.slice(0, 300));
    await editor.js(`${P("curve-harmonizer")}.curveButton.click(); await sleep(700)`);
  });
  report("lines to curves", (await sum()).length > e.length);
  await undo();
  report("undo", (await sum()) === e);
});
await step("effects", async () => {
  await editor.openGlyph("H");
  await editor.panel("shape-effects");
  const o = await sum();
  const w = (await editor.summary()).bounds;
  await editor.shot("effects");
  await slide("shape-effects", "Stems", 0.7);
  const t = await editor.summary();
  report(
    "thicker stems, same height",
    t.coordinates !== o && t.bounds[1] === w[1] && t.bounds[3] === w[3],
    [w, t.bounds].join(" > ")
  );
  await undo();
  report("undo", (await sum()) === o);
  await slide("shape-effects", "Horizontals", 0.3);
  report("thinner bars", (await sum()) !== o);
  await undo();
  await editor.js(
    `const f = ${P("shape-effects")}.repeatFields; f.copies.value = 2; f.dx.value = 300; ${P("shape-effects")}.repeatButton.click(); await sleep(800)`
  );
  report("repeat", (await num()) === 3 * 3 || (await num()) % 3 === 0, await num());
  await undo();
  report("undo", (await sum()) === o);
  await editor.js(
    `${P("shape-effects")}.symmetryBoxes[0].input.click(); await sleep(300)`
  );
  await editor.tool("pointer-tool");
  await editor.js(`editorController.sceneController.selection = new Set()`);
  await editor.tool("shape-tool-ellipse");
  await editor.dragGlyph([
    [100, 100],
    [300, 300],
  ]);
  await editor.tool("pointer-tool");
  await sleep(400);
  const c = await editor.js(
    `const p = __test.glyph().glyph.instance.path; const n = p.numContours - 1, s = p.getAbsolutePointIndex(n, 0); return p.getUnpackedContour(n).points.map((q, i) => ({ ...q, i: s + i }))`
  );
  const side = c.filter((q) => !q.type).sort((a, b) => a.x - b.x);
  await editor.js(
    `editorController.sceneController.selection = new Set(["point/${side[0].i}"])`
  );
  await editor.dragGlyph([
    [side[0].x, side[0].y],
    [side[0].x - 40, side[0].y],
  ]);
  const d = await editor.js(
    `const p = __test.glyph().glyph.instance.path; return [p.getPoint(${side[0].i}), p.getPoint(${side.at(-1).i})]`
  );
  report(
    "live symmetry moves the other side",
    Math.abs(d[0].x - side[0].x + 40) < 3 &&
      Math.abs(d[1].x - side.at(-1).x + (d[0].x - side[0].x)) < 1.5,
    JSON.stringify(d.map((q) => q.x)) + " from " + side[0].x + "," + side.at(-1).x
  );
  await undo();
  const e = await editor.js(
    `const p = __test.glyph().glyph.instance.path; return [p.getPoint(${side[0].i}).x, p.getPoint(${side.at(-1).i}).x]`
  );
  report("undo puts both back", e[0] === side[0].x && e[1] === side.at(-1).x);
  await editor.js(
    `${P("shape-effects")}.symmetryBoxes[0].input.click(); await sleep(300)`
  );
});
await sleep(2000);
await step("smart shape in every master", async () => {
  const l = layers("A");
  console.log(
    "     layers:",
    Object.entries(l)
      .map(
        ([k, v]) =>
          k +
          ":" +
          (v.glyph.path?.contours?.length ?? 0) +
          (JSON.stringify(v).includes("fontra.shape") ? "*" : "")
      )
      .join(" ")
  );
});
await editor.openGlyph("A");
const keep = await shapes();
fs.writeFileSync(path.join(out, "shapes.json"), JSON.stringify(keep));
if (bad) app.errors.push(bad + " checks failed");
await app.finish();
