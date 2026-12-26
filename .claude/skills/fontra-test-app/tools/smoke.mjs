// A first check of a build, about a minute:  node smoke.mjs <Out folder>
// Draws, edits, undoes, opens every panel and the main pages, then quits. A pass here
// does not replace the full list in ../checklist.md.
import { connect } from "./driver.mjs";

const app = await connect(process.argv[2]);
const { editor } = app;
let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures++;
  console.log(ok ? "ok  " : "FAIL", name, detail);
};
const attempt = async (name, run) => {
  try {
    await run();
  } catch (error) {
    check(name, false, error.message);
  }
};

const glyph = process.argv[3] ?? "A";
await editor.openGlyph(glyph);
const before = await editor.summary();
check("open a glyph", before.points > 0, `${glyph}, ${before.points} points`);

await attempt("draw a rectangle", async () => {
  await editor.tool("shape-tool-rectangle");
  await editor.dragGlyph([
    [100, 100],
    [300, 300],
  ]);
  const drawn = await editor.summary();
  check(
    "draw a rectangle",
    drawn.contours === before.contours + 1,
    `${before.contours} to ${drawn.contours} contours`
  );
  await editor.action("action.undo");
  check("undo", (await editor.summary()).coordinates === before.coordinates);
  await editor.tool("pointer-tool");
});

const ids = await editor.panels();
const empty = [];
for (const id of ids) {
  const text = await editor.panel(id);
  if (!text) empty.push(id);
}
check(
  "every panel has contents",
  !empty.length,
  empty.length ? `empty: ${empty.join(", ")}` : `${ids.length} panels`
);

for (const [menu, item, url] of [
  ["Help", "Feature Guide", /featureguide/],
  ["Font", "Font Overview", /fontoverview/],
]) {
  await attempt(item, async () => {
    await app.menu(menu, item);
    const page = await app.page(url);
    await page.waitFor("textOf().length > 100");
    check(item, true);
    await page.shot(item.replaceAll(" ", "-"));
    await app.agent("tab|Glyph Editor");
  });
}
console.log(await app.agent("shot|window"));
if (failures) console.log(`${failures} FAILED`);
if (failures) app.errors.push(`${failures} checks failed`);
await app.finish();
