// Measures the memory of a built Fontra Pak Desktop while pages are opened and closed.
//
//   node measure-memory.mjs <out>          <out> is the folder given to start-app.ps1
//
// Set PYTHON to a Python with psutil if this copy has no venv of its own.
// Takes about a minute, and quits the app at the end.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connect, sleep } from "../fontra-test-app/tools/driver.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const python =
  process.env.PYTHON ?? path.resolve(here, "../../../venv/Scripts/python.exe");
if (!fs.existsSync(python)) throw new Error(`no Python at ${python}, set PYTHON`);

const app = await connect(process.argv[2]);
const pageCount = async () => (await app.targets().catch(() => [])).length;
const measure = () =>
  JSON.parse(
    execFileSync(python, [path.join(here, "memory.py"), app.out], { encoding: "utf8" })
  );

async function report(label, seconds) {
  await sleep(seconds * 1000);
  const processes = measure();
  const sum = (key) => processes.reduce((total, p) => total + p[key], 0);
  console.log(
    `${label.padEnd(34)} used ${sum("used")} MB, reserved ${sum("reserved")} MB  (` +
      processes.map((p) => `${p.kind} ${p.used}`).join(", ") +
      `)  pages: ${await pageCount()}`
  );
}

function openPage(from, name) {
  return from.send("Runtime.evaluate", {
    userGesture: true, // otherwise it is blocked as a pop-up
    expression: `{ const url = new URL(location.href);
      url.pathname = url.pathname.replace(/\\w+\\.html/, "${name}.html");
      window.open(url, "_blank"); }`,
  });
}

async function closePage(page) {
  const before = await pageCount();
  page.send("Page.close"); // never answers: the page is gone
  for (let i = 0; i < 60 && (await pageCount()) >= before; i++) await sleep(100);
}

const { editor } = app;
if (!(await app.targets()).some((t) => /fontoverview/.test(t.url))) {
  await openPage(editor, "fontoverview");
}
const overview = await app.page(/fontoverview/);
await report("overview + Type Design", 8);
await closePage(editor);
await report("Type Design closed", 9);
for (let i = 0; i < 3; i++) {
  await openPage(overview, "editor");
  const page = await app.page(/editor\.html/);
  await page.waitFor("window.editorController?.studio", 40);
  await sleep(1500);
  await closePage(page);
  await sleep(500);
}
await report("opened and closed 3 more times", 12);

await closePage(overview);
const closedAt = Date.now();
const renderers = () => measure().filter((p) => p.kind === "renderer");
let left = renderers();
while (left.length && Date.now() - closedAt < 40000) {
  await sleep(500);
  left = renderers();
}
console.log(
  left.length
    ? `STILL THERE 40 s after closing all tabs: ${JSON.stringify(left)}`
    : `page processes gone ${((Date.now() - closedAt) / 1000).toFixed(1)} s after closing all tabs`
);
await report("all tabs closed", 0);
await app.finish();
