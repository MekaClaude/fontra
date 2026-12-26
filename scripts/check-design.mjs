// Check new work against the design system, see docs/design/design-system.md.
//
//   node scripts/check-design.mjs [branch, tag or commit to compare with]
//
// It looks at the lines that were added since then, also the ones that are not
// committed, and at new or changed icons. What it finds is not always wrong: the
// exceptions are in the document. The exit code is 1 if there is something to look at.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const base = process.argv[2] ?? "HEAD";
const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf-8", maxBuffer: 2 ** 28 });

const PLACES = ["src-js", "src/fontra/localplugins"];

// Themes define colors; layers and tools draw on the canvas; tests are tests
const NOT_CHECKED =
  /-theme\.css$|\/(core|design)\.css$|theme-settings\.js$|appearance-settings\.js$|\/tests?\/|\/lang\/|-layer(-definitions|s)?\.js$|\/edit-tools-|\/proofing\.js$|\/fontra-(umarks|tutorials)\//;

const RULES = [
  [/(?<![\w&/"'`(-])#[0-9a-f]{3,8}\b(?=[^\w]|$)/i, "fixed color"],
  [/\brgba?\(\s*\d/, "fixed color"],
  [/border-?radius:\s*(?!0\b|[123]px|50%|inherit|calc|var)[\d.]+(px|r?em)/i, "fixed corner"],
];

const problems = [];

function checkLine(file, number, line) {
  for (const [pattern, title] of RULES) {
    if (pattern.test(line) && !line.trim().startsWith("//")) {
      problems.push(`${file}:${number}: ${title}: ${line.trim().slice(0, 90)}`);
    }
  }
}

function checkIcon(file) {
  const svg = fs.readFileSync(path.join(root, file), "utf-8");
  if (!svg.includes('viewBox="0 0 24 24"')) {
    problems.push(`${file}: an icon has viewBox="0 0 24 24"`);
  }
  if (/(fill|stroke)="(?!none|currentColor)/.test(svg)) {
    problems.push(`${file}: an icon only uses currentColor`);
  }
  if (!svg.includes('stroke-width="1.5"')) {
    problems.push(`${file}: the lines of an icon are 1.5 wide`);
  }
}

const isChecked = (file) => /\.(js|ts|css)$/.test(file) && !NOT_CHECKED.test(file);
const isIcon = (file) =>
  /\/(tool|panel|studio)-[^/]+\.svg$|localplugins\/[^/]+\/icon\.svg$/.test(file) &&
  !NOT_CHECKED.test(file);

let file;
let number;
for (const line of git("diff", "--unified=0", base, "--", ...PLACES).split("\n")) {
  if (line.startsWith("+++ ")) {
    file = line.startsWith("+++ b/") ? line.slice(6).trim() : null;
    if (file && isIcon(file)) {
      checkIcon(file);
    }
  } else if (line.startsWith("@@")) {
    number = parseInt(line.match(/\+(\d+)/)[1]);
  } else if (line.startsWith("+") && file) {
    if (isChecked(file)) {
      checkLine(file, number, line.slice(1));
    }
    number++;
  }
}

for (const name of git("ls-files", "-o", "--exclude-standard", "--", ...PLACES)
  .split("\n")
  .filter((name) => name)) {
  if (isIcon(name)) {
    checkIcon(name);
  } else if (isChecked(name)) {
    const lines = fs.readFileSync(path.join(root, name), "utf-8").split("\n");
    lines.forEach((line, index) => checkLine(name, index + 1, line));
  }
}

console.log(problems.join("\n") || "Nothing found.");
if (problems.length) {
  console.log(`\n${problems.length} to look at. See docs/design/design-system.md.`);
}
process.exitCode = problems.length ? 1 : 0;
