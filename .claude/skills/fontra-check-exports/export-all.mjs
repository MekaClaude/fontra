// Export the open font to every format through File > Export and the Save dialog.
//   node export-all.mjs <Out folder of start-app.ps1> [ttf,otf,...]
// Writes <Out>/exported/font.<format>, for compare-exports.py.
import fs from "node:fs";
import path from "node:path";
import { connect, sleep } from "../fontra-test-app/tools/driver.mjs";

const formats = process.argv[3]?.split(",") ?? [
  "ttf",
  "otf",
  "woff2",
  "fontra",
  "designspace",
  "ufo",
  "rcjk",
];
const app = await connect(process.argv[2]);
const folder = path.join(app.out, "exported");
fs.mkdirSync(folder, { recursive: true });

const size = (file) => {
  if (!fs.existsSync(file)) return 0;
  if (!fs.statSync(file).isDirectory()) return fs.statSync(file).size;
  return fs.readdirSync(file, { recursive: true }).length;
};

const refused = {};
for (const format of formats) {
  const file = path.join(folder, `font.${format}`);
  // A variable font becomes a folder of UFOs
  const ufoFolder = path.join(folder, "font UFO");
  const answer = await app.editor.action(`action.export-as.${format}`, { wait: false });
  if (answer !== "ok") {
    console.log(format, "command", answer);
    continue;
  }
  const dialog = await app.agent(`savedialog|${file}`);
  if (dialog.startsWith("no dialog")) {
    console.log(format, "NO SAVE DIALOG");
    continue;
  }
  // Finished when the size stays the same and the progress window is gone, or when a
  // message with an OK button is open: an error, or notes about what was exported
  const started = Date.now();
  let last = -1;
  let message = "";
  while (Date.now() - started < 180000) {
    await sleep(1500);
    const now = size(file) || size(ufoFolder);
    const windows = (await app.agent("state")).split("\n")[0].split(" ; ");
    // One line per window. The main window has a Close button too: don't press that.
    const texts = (await app.agent("texts")).split("\n");
    const dialog = texts.find((line) => /(^| )Button:OK( |$)/.test(line));
    if (dialog) {
      message = dialog
        .split(" ; ")
        .filter((t) => /^(Text|Edit|Document):./.test(t))
        .map((t) => t.replace(/^\w+:/, ""))
        .join(" ");
      break;
    }
    if (now && now === last && windows.length === 1) break;
    last = now;
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  const written = fs.existsSync(ufoFolder) && format === "ufo" ? ufoFolder : file;
  const exported = /was exported as/.test(message);
  if (message && !exported) refused[path.basename(file)] = message;
  const title =
    message && !exported
      ? "REFUSED"
      : `${path.basename(written)}, size ${size(written)}, ${seconds} s`;
  console.log(format, title, message.slice(0, 1200));
  if (message) {
    await app.agent("button|^OK$");
    await sleep(700);
  }
}

// Cancel one. Neither the file nor a work folder may stay behind.
await app.editor.action("action.export-as.ttf", { wait: false });
await app.agent(`savedialog|${path.join(folder, "cancelled.ttf")}`);
let pressed = "";
for (let i = 0; i < 30 && !pressed.startsWith("pressed"); i++) {
  await sleep(100);
  pressed = await app.agent("button|^(Cancel|Annuler)$");
}
await sleep(6000);
const left = fs
  .readdirSync(folder)
  .filter((name) => /^cancelled|^\.fontra-export/.test(name));
console.log(
  "cancel:",
  pressed,
  left.length ? `LEFT BEHIND ${left}` : "nothing left behind"
);
fs.writeFileSync(path.join(folder, "refused.json"), JSON.stringify(refused));
await app.finish();
