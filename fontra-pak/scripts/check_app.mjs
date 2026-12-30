// Starts a built app with a copy of a font, and checks that it works. For macOS and
// Linux; on Windows, use smoke.mjs of the skill fontra-test-app. Needs Node 22, no packages.
//   node check_app.mjs <program> <font> <folder for pictures>
// On Linux, xdotool has to be installed, and an X display has to be there.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { connect, sleep } from "../../.claude/skills/fontra-test-app/tools/driver.mjs";

const [program, font, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const work = fs.mkdtempSync(path.join(os.tmpdir(), "fontra-check-"));
const copy = path.join(work, path.basename(font));
fs.cpSync(font, copy, { recursive: true });

const log = fs.openSync(path.join(out, "app.log"), "w");
const started = spawn(program, ["--new-instance", copy], {
  env: { ...process.env, QTWEBENGINE_REMOTE_DEBUGGING: "9377" },
  stdio: ["ignore", log, log],
});
let exited = null;
started.on("exit", (code, signal) => (exited = `${code ?? signal}`));
fs.writeFileSync(
  path.join(out, "run.json"),
  JSON.stringify({ pid: started.pid, port: 9377 })
);

let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures++;
  console.log(ok ? "ok  " : "FAIL", name, detail);
};

function screenPicture(name) {
  const file = path.join(out, `${name}.png`);
  try {
    if (process.platform === "darwin") execFileSync("screencapture", ["-x", file]);
    else execFileSync("import", ["-window", "root", file]);
  } catch (error) {
    console.log("no picture of the screen:", error.message.split("\n")[0]);
  }
}

const systemEvents = (command) =>
  execFileSync("osascript", ["-e", `tell application "System Events" to ${command}`], {
    timeout: 30000,
  })
    .toString()
    .trim();

// The windows of the app, with the Save dialog and messages. Only on macOS.
const countWindows = () =>
  Number(
    systemEvents(`count windows of (first process whose unix id is ${started.pid})`)
  );

async function waitForWindows(condition, seconds) {
  for (let i = 0; i < seconds * 2; i++) {
    if (condition(countWindows())) return true;
    await sleep(500);
  }
  return false;
}

// Type a path in the Save dialog, and press Enter
async function saveAs(file, windowCount) {
  if (process.platform === "darwin") {
    if (!(await waitForWindows((count) => count > windowCount, 40)))
      console.log("no new window for the Save dialog");
    await sleep(1000);
    const script = [
      `tell application "System Events"`,
      `keystroke "g" using {command down, shift down}`,
      `delay 1.5`,
      `keystroke "${file}"`,
      `delay 1`,
      `key code 36`,
      `delay 1.5`,
      `key code 36`,
      `end tell`,
    ];
    execFileSync(
      "osascript",
      script.flatMap((line) => ["-e", line])
    );
    return;
  }
  const find = ["search", "--sync", "--onlyvisible", "--name", "^Export font"];
  const id = execFileSync("xdotool", find, { timeout: 20000 })
    .toString()
    .split("\n")[0];
  execFileSync("xdotool", ["windowfocus", "--sync", id]);
  execFileSync("xdotool", ["key", "ctrl+a"]);
  execFileSync("xdotool", ["type", "--delay", "20", file]);
  await sleep(500);
  execFileSync("xdotool", ["key", "Return"]);
}

try {
  const app = await connect(out);
  const { editor } = app;
  const web = await editor.js("return navigator.userAgent");
  console.log("web engine", web.match(/Chrome\/\S+/)?.[0]);
  await editor.openGlyph("A");
  const before = await editor.summary();
  check("open a glyph", before.points > 0, `${before.points} points`);

  await editor.tool("shape-tool-rectangle");
  await editor.dragGlyph([
    [100, 100],
    [300, 300],
  ]);
  const drawn = (await editor.summary()).contours;
  check("draw a rectangle", drawn === before.contours + 1, `${drawn} contours`);
  await sleep(1500);
  const glyphFile = fs
    .readdirSync(copy, { recursive: true })
    .map((name) => path.join(copy, name))
    .find((name) => /^A(\^1)?\.json$/.test(path.basename(name)));
  check(
    "save it in the font",
    !!glyphFile &&
      fs.readFileSync(glyphFile, "utf8") !==
        fs.readFileSync(path.join(font, path.relative(copy, glyphFile)), "utf8")
  );
  await editor.action("action.undo");
  check("undo", (await editor.summary()).coordinates === before.coordinates);
  await editor.tool("pointer-tool");

  const ids = await editor.panels();
  const empty = [];
  for (const id of ids) if (!(await editor.panel(id))) empty.push(id);
  check("every panel has contents", !empty.length, `${ids.length} panels ${empty}`);
  await editor.shot("editor");
  screenPicture("screen");

  for (const format of ["ttf", "otf", "woff2"]) {
    const file = path.join(work, `exported.${format}`);
    const isMac = process.platform === "darwin";
    try {
      const windowCount = isMac ? countWindows() : 0;
      await editor.action(`action.export-as.${format}`, { wait: false });
      await sleep(2500);
      if (format === "ttf") screenPicture("export");
      await saveAs(file, windowCount);
      for (let i = 0; i < 90 && !fs.existsSync(file); i++) await sleep(1000);
      check(
        `export as ${format}`,
        fs.existsSync(file),
        fs.existsSync(file) ? `${fs.statSync(file).size} bytes` : ""
      );
      if (!fs.existsSync(file)) {
        screenPicture(`export-${format}-failed`);
        break;
      }
      fs.copyFileSync(file, path.join(out, path.basename(file)));
      await sleep(2000);
      if (format === "ttf") screenPicture("exported");
      // Close the message about the axis that a font file can't have
      if (isMac) {
        await waitForWindows((count) => count > windowCount, 20);
        systemEvents("key code 36");
        if (!(await waitForWindows((count) => count <= windowCount, 20)))
          console.log("the message about the export is still open");
      } else execFileSync("xdotool", ["key", "Return"]);
      await sleep(1500);
    } catch (error) {
      check(`export as ${format}`, false, error.message);
      screenPicture(`export-${format}-failed`);
      break;
    }
  }

  check("no errors in the pages", !app.errors.length, app.errors.join("\n"));
  check("still running", exited === null, exited ?? "");
} catch (error) {
  check("start the app", false, `${error.message} (exit: ${exited})`);
  screenPicture("failed");
}
started.kill();
await sleep(3000);
console.log("--- log of the app");
const lines = fs.readFileSync(path.join(out, "app.log"), "utf8").split("\n");
const ownLines = lines.filter((line) => !/aiohttp\.access|dbus/.test(line));
console.log(ownLines.join("\n").slice(0, 5000));
console.log(failures ? `${failures} FAILED` : "all checks passed");
process.exit(failures ? 1 : 0);
