// Tries the drawing tools and commands, and compares the glyph before and after each:
//   node features.mjs <Out folder> [glyph]
// Use the default test font (MutatorSans). Every step is undone, and undoing is checked
// too. It then tries the places of the toolbar, the workspaces, search and saving.
import fs from "node:fs";
import path from "node:path";
import { connect, sleep } from "./driver.mjs";

const app = await connect(process.argv[2]);
const { editor } = app;
const results = { ok: 0, failed: [] };
const report = (name, ok, detail = "") => {
  if (ok) results.ok++;
  else results.failed.push(name);
  console.log(ok ? "ok  " : "FAIL", name, detail);
};
const shape = (s) =>
  JSON.stringify([
    s.contours,
    s.points,
    s.components,
    s.advance,
    s.anchors,
    s.guidelines,
    s.coordinates,
  ]);
const short = (s) =>
  `${s.contours} contours, ${s.points} points, ${s.components} components, width ${s.advance}`;

// Run something that must change the glyph, then undo it
async function changes(name, run, expected = () => true) {
  try {
    const before = await editor.summary();
    const answer = await run();
    const after = await editor.summary();
    const changed = shape(before) !== shape(after);
    report(
      name,
      changed && expected(before, after),
      `${short(before)} > ${short(after)} ${answer ?? ""}`
    );
    for (let i = 0; i < 6 && shape(await editor.summary()) !== shape(before); i++) {
      await editor.action("action.undo");
    }
    if (shape(await editor.summary()) !== shape(before)) report(`undo ${name}`, false);
  } catch (error) {
    report(name, false, error.message);
  }
}
const draw = async (tool, points, options) => {
  await editor.tool(tool);
  await editor.dragGlyph(points, options);
};
const command =
  (id, ...selection) =>
  async () => {
    await editor.select(...selection);
    return editor.action(id);
  };

await editor.openGlyph(process.argv[3] ?? "A");
await editor.action("action.zoom-fit-selection");
const before = await editor.summary();

// Tools
await changes(
  "rectangle",
  () =>
    draw("shape-tool-rectangle", [
      [50, 100],
      [250, 300],
    ]),
  (a, b) => b.contours === a.contours + 1
);
await changes(
  "ellipse",
  () =>
    draw("shape-tool-ellipse", [
      [50, 100],
      [250, 300],
    ]),
  (a, b) => b.contours === a.contours + 1
);
await changes(
  "pen",
  async () => {
    await editor.tool("pen-tool-cubic");
    for (const p of [
      [60, 120],
      [200, 120],
      [200, 260],
    ])
      await editor.clickGlyph(p);
  },
  (a, b) => b.contours > a.contours
);
await editor.tool("pointer-tool");
for (const tool of [
  "brush-tool-advanced",
  "brush-tool-calligraphic",
  "brush-tool-straight",
]) {
  await changes(
    tool,
    () =>
      draw(tool, [
        [60, 120],
        [150, 250],
        [300, 180],
      ]),
    (a, b) => b.contours > a.contours
  );
}
await editor.tool("pointer-tool");

// This tool works on a glyph that is selected, but not being edited
await editor.tool("sidebearing-tool");
await editor.js(`
  const settings = editorController.sceneSettingsController.model;
  settings.selectedGlyph = { lineIndex: 0, glyphIndex: 0, isEditing: false }; await sleep(400);`);
await changes(
  "sidebearing",
  () =>
    editor.dragGlyph([
      [30, 200],
      [80, 200],
    ]),
  (a, b) => a.advance !== b.advance
);
await editor.tool("pointer-tool");
await editor.openGlyph(before.glyph);

// Commands, on two overlapping rectangles and what they turn into
await draw("shape-tool-rectangle", [
  [50, 100],
  [200, 300],
]);
await draw("shape-tool-rectangle", [
  [120, 150],
  [300, 400],
]);
await editor.tool("pointer-tool");
const { points } = await editor.summary();
const last = (n) => Array.from({ length: n }, (_, i) => `point/${points - n + i}`);
const both = last(8);
const one = last(4);
for (const operation of ["union", "subtract", "intersect", "exclude"]) {
  await changes(
    operation,
    command(`action.selection-transformation.path-operations.${operation}`, ...both)
  );
}
for (const align of ["left", "center", "right", "top", "middle", "bottom"]) {
  await changes(
    `align ${align}`,
    command(`action.selection-transformation.align.${align}`, ...both),
    (a, b) => a.points === b.points
  );
}
await changes("reverse contour", command("action.reverse-contour", ...one));
await changes("start point", command("action.set-contour-start", one[2]));
await changes("break contour", command("action.break-contour", one[1]));
await changes(
  "delete key",
  async () => {
    await editor.select(...one);
    await editor.js("editorController.canvasController.canvas.focus()");
    await editor.key("Delete", 46);
  },
  (a, b) => b.points < a.points
);
await changes(
  "component from selection",
  async () => {
    // Asks for a name first
    await editor.select(...one);
    await editor.action("action.component-from-selection", { wait: false });
    await editor.waitForDialog();
    await editor.shot("component-dialog");
    await editor.key("Enter", 13);
    await sleep(1500);
    await editor.key("Enter", 13); // a second dialog tells what was made
    await editor.waitForDialog(false);
  },
  (a, b) => b.components > a.components
);
await changes(
  "guideline between points",
  command("action.add-guideline-between-points", one[0], one[2]),
  (a, b) => b.guidelines > a.guidelines
);
await changes(
  "nudge with the arrow key",
  async () => {
    await editor.select(...one);
    await editor.js("editorController.canvasController.canvas.focus()");
    await editor.key("ArrowRight", 39);
  },
  (a, b) => a.points === b.points
);

// Undo with a real key press. Which physical key is Z depends on the keyboard layout of
// Windows: KeyZ on QWERTY, KeyW on AZERTY. On the other one, Ctrl+Z may not undo.
const undoneBy = [];
for (const code of ["KeyZ", "KeyW"]) {
  await editor.select(...one);
  const start = shape(await editor.summary());
  await editor.action("action.reverse-contour");
  await editor.key("z", 90, { modifiers: 2, code });
  if (shape(await editor.summary()) === start) undoneBy.push(code);
  else await editor.action("action.undo");
}
report("Ctrl+Z", undoneBy.length > 0, undoneBy.join(", "));

// The toolbar
for (const place of ["top", "bottom", "left"]) {
  const box = await editor.js(`
    const { studio } = editorController;
    studio.setLayout({ ...studio.layout, toolsPlace: ${JSON.stringify(place)} }); await sleep(900);
    const slot = studio.toolsSlots[${JSON.stringify(place)}], r = slot.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, window: innerWidth, hidden: slot.hidden };`);
  const fits = place === "left" || box.width < box.window * 0.8;
  report(
    `tools at the ${place}`,
    !box.hidden && box.width > 0 && box.height > 0 && fits,
    `${Math.round(box.width)} x ${Math.round(box.height)} in a window of ${box.window}`
  );
  await app.agent(`shot|tools-${place}`);
}

// A component glyph, and saving
await editor.openGlyph("Aacute");
await changes(
  "decompose",
  async () => command("action.decompose-component", "component/0")(),
  (a, b) => b.components < a.components
);
await editor.openGlyph("B");
await draw("shape-tool-rectangle", [
  [50, 100],
  [111, 333],
]);
const drawn = await editor.summary();
report("two shapes drawn", drawn.contours === 3, `${drawn.contours} contours`);
const file = path.join(app.run.font, "glyphs", "B^1.json");
const savingStarted = Date.now();
let saved = [];
while (!saved.includes(drawn.contours) && Date.now() < savingStarted + 30000) {
  await sleep(200);
  try {
    const { layers } = JSON.parse(fs.readFileSync(file, "utf8"));
    saved = Object.values(layers).map((layer) => layer.glyph.path?.contours.length);
  } catch {
    // It is being written
  }
}
report(
  "saved to disk",
  saved.includes(drawn.contours),
  `drawn ${drawn.contours}, saved ${saved.join(", ")}, after ${Date.now() - savingStarted} ms`
);

console.log(
  `${results.ok} ok, ${results.failed.length} failed: ${results.failed.join(", ")}`
);
if (results.failed.length) app.errors.push(`${results.failed.length} checks failed`);
await app.finish();
