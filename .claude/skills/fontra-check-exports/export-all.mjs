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
  // Finished when the size stays the same and no progress or message window is open
  const started = Date.now();
  let last = -1;
  let message = "";
  while (Date.now() - started < 120000) {
    await sleep(1500);
    const now = size(file);
    const windows = (await app.agent("state")).split("\n")[0].split(" ; ");
    const texts = await app.agent("texts");
    message = texts
      .split(" ; ")
      .filter((t) =>
        /^(Text|Edit|Document):.*(error|not support|cannot|failed)/i.test(t)
      )
      .join(" / ");
    if (message || (now && now === last && windows.length === 1)) break;
    last = now;
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(
    format,
    message
      ? `REFUSED: ${message.slice(0, 500)}`
      : `${size(file)} ${path.extname(file) && fs.existsSync(file) && fs.statSync(file).isDirectory() ? "files" : "bytes"}, ${seconds} s`
  );
  if (message) {
    refused[path.basename(file)] = message;
    await app.agent("button|^(OK|Close)$");
    await sleep(700);
  }
}
fs.writeFileSync(path.join(folder, "refused.json"), JSON.stringify(refused));
await app.finish();
