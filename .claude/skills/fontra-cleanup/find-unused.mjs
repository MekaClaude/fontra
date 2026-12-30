// Finds code in the client, the plug-ins and the Python server that nothing seems to use.
//
//   node .claude/skills/fontra-cleanup/find-unused.mjs [--base <commit>] [--also <folder>]... [--all]
//
// --base  the original Fontra commit. What already exists there is left out.
// --also  another copy, such as the worktree of a branch that isn't combined yet.
//         What is used there counts as used.
// --all   also show what comes from the original Fontra.
// --runtime  also count the texts whose name is put together while the app runs.
//
// It only makes a list of suspects. Code can be reached in ways that this can't see, so
// check each one by hand: see SKILL.md.

import { parse, tokenizer } from "acorn";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";

process.removeAllListeners("warning"); // stripTypeScriptTypes is experimental

const args = process.argv.slice(2);
const option = (name) => args.flatMap((arg, i) => (arg === name ? [args[i + 1]] : []));
const git = (folder, ...rest) =>
  execFileSync("git", ["-C", folder, ...rest], {
    encoding: "utf-8",
    maxBuffer: 1 << 30,
    stdio: ["ignore", "pipe", "ignore"],
  });

const base = option("--base")[0];
const SCANNED =
  /^(src-js\/[^/]+\/(src|assets)\/|src-js\/[^/]+\/[^/]+\.html$|src\/fontra\/(?!client\/))/;
const CORPUS =
  /^(src-js\/|src\/fontra\/(?!client\/)|fontra-pak\/|fontra-mcp\/|scripts\/|test-py\/[^/]+\.py$|\.claude\/|webpack|pyproject|[^/]+\.(json|cjs|js|py|toml)$)/;
const IS_TEST = /(^|\/)tests?\/|^test-py\/|\.test\.|^\.claude\//;
const NOT_OURS = /localplugins\/(fontra-umarks|fontra-tutorials)\//;
const TEXT = /\.(js|ts|mjs|cjs|py|css|html|json|toml|spec|svg|md|ps1|yml)$/;
const LANG = /assets\/lang\//;

function readCopy(root) {
  const files = new Map();
  const add = (folder, prefix) => {
    for (const name of git(folder, "ls-files", "-z").split("\0")) {
      const file = prefix + name;
      const full = path.join(folder, name);
      if (!CORPUS.test(file) || /(package-lock|\/data\/.*\.(json|ufo))/.test(file)) {
        if (!/localplugins\/.*\.json$/.test(file)) continue;
      }
      if (/tests\/data\//.test(file) || !existsSync(full)) continue;
      files.set(file, TEXT.test(file) ? readFileSync(full, "utf-8") : null);
    }
  };
  add(root, "");
  if (existsSync(path.join(root, "fontra-pak", ".git"))) {
    add(path.join(root, "fontra-pak"), "fontra-pak/");
  }
  return files;
}

const root = git(".", "rev-parse", "--show-toplevel").trim();
const files = readCopy(root);
const others = option("--also").map(readCopy);

// ---- the words in each file, without comments

const parsed = new Map();

function toJavaScript(file, text) {
  return file.endsWith(".ts") ? stripTypeScriptTypes(text) : text;
}

function codeOnly(file, text) {
  if (/\.(js|ts|mjs)$/.test(file)) {
    try {
      const source = toJavaScript(file, text);
      // Blank the comments out, so that a mention in one isn't a use
      const comments = [];
      const ast = parse(source, {
        ecmaVersion: "latest",
        sourceType: "module",
        locations: true,
        onComment: (_block, _text, start, end) => comments.push([start, end]),
      });
      parsed.set(text, { ast, source });
      let result = "";
      let position = 0;
      for (const [start, end] of comments) {
        result += source.slice(position, start) + " ";
        position = end;
      }
      return result + source.slice(position);
    } catch (error) {
      console.error(`can't read ${file}: ${error.message}`);
      return text;
    }
  }
  if (file.endsWith(".py")) return text.replace(/(^|\s)#.*$/gm, "$1");
  if (file.endsWith(".css")) return text.replace(/\/\*[\s\S]*?\*\//g, " ");
  if (file.endsWith(".html")) return text.replace(/<!--[\s\S]*?-->/g, " ");
  return text;
}

const code = new Map(); // file -> text without comments, "n:file" for the other copies
files.forEach((text, file) => text !== null && code.set(file, codeOnly(file, text)));
others.forEach((copy, n) =>
  copy.forEach((text, file) => {
    if (text !== null && text !== files.get(file)) {
      code.set(`${n}:${file}`, codeOnly(file, text));
    }
  })
);

function indexWords(pattern) {
  const index = new Map();
  for (const [file, text] of code) {
    if (file.endsWith(".md")) continue;
    for (const [word] of text.matchAll(pattern)) {
      let counts = index.get(word);
      if (!counts) index.set(word, (counts = new Map()));
      counts.set(file, (counts.get(file) || 0) + 1);
    }
  }
  return index;
}
const words = indexWords(/[\p{L}_$][\p{L}\p{N}_$]*/gu);
const dashed = indexWords(/[A-Za-z_][\w-]*/g);

const plain = (file) => file.replace(/^\d+:/, "");
const usesOf = (index, word, skip = () => false) =>
  [...(index.get(word) || [])].filter(([file]) => !skip(file));

// ---- what the original Fontra has

const originals = base && !args.includes("--all") ? readOriginals() : new Map();

function readOriginals() {
  const names = git(root, "ls-tree", "-r", "-z", "--name-only", base)
    .split("\0")
    .filter((name) => files.has(name));
  // One call for all files: starting git for each one takes minutes on Windows
  const output = execFileSync("git", ["-C", root, "cat-file", "--batch"], {
    input: names.map((name) => `${base}:${name}\n`).join(""),
    maxBuffer: 1 << 30,
  });
  const result = new Map();
  let position = 0;
  for (const name of names) {
    const end = output.indexOf(10, position);
    const size = Number(output.toString("utf-8", position, end).split(" ")[2]);
    result.set(name, output.toString("utf-8", end + 1, end + 1 + size));
    position = end + size + 2;
  }
  return result;
}

function isOriginal(file, word) {
  const text = originals.get(file);
  return text !== undefined && (word === undefined || text.includes(word));
}

// ---- the report

const start = Date.now();
const step = (name) =>
  args.includes("--time") && console.error(`${name}: ${Date.now() - start} ms`);
const report = new Map();
const totals = new Map();
function add(kind, file, line, name, note = "") {
  if (NOT_OURS.test(file) || !SCANNED.test(file)) return;
  if (isOriginal(file, name)) {
    totals.set(kind, (totals.get(kind) || 0) + 1);
    return;
  }
  if (!report.has(kind)) report.set(kind, []);
  report.get(kind).push(`${file}${line ? ":" + line : ""}  ${name || ""}  ${note}`.trim());
}

function* walk(node, parent = null) {
  if (!node || typeof node.type !== "string") return;
  yield [node, parent];
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc") continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child === "object") yield* walk(child, node);
    }
  }
}

const PACKAGES = {
  "@fontra/core/": "src-js/fontra-core/src/",
  "@fontra/web-components/": "src-js/fontra-webcomponents/src/",
  "@fontra/projectmanager-filesystem/": "src-js/projectmanager-filesystem/src/",
};
function resolveModule(from, name) {
  name = name.replace(/\?.*$/, "");
  let target = name;
  const known = Object.keys(PACKAGES).find((p) => name.startsWith(p));
  const view = name.match(/^@fontra\/(views-[^/]+)\/(.*)$/);
  if (known) target = PACKAGES[known] + name.slice(known.length);
  else if (view) target = `src-js/${view[1]}/src/${view[2]}`;
  else if (name.startsWith("/localplugins/")) target = "src/fontra" + name;
  else if (name.startsWith("/")) target = "src-js/fontra-core/assets" + name;
  else if (name.startsWith(".")) target = path.posix.join(path.posix.dirname(from), name);
  return [target, target.replace(/\.js$/, ".ts")].find((f) => files.has(f));
}
// What each module takes from another: "file name", or "file *" for everything
const taken = new Map();
const take = (target, name, by) => {
  const key = `${target} ${name}`;
  if (!taken.has(key)) taken.set(key, []);
  taken.get(key).push(by);
};
for (const [file, text] of [files, ...others].flatMap((copy) => [...copy])) {
  const { ast } = parsed.get(text) || {};
  if (!ast) continue;
  for (const [node] of walk(ast)) {
    if (node.type === "ImportExpression") {
      const target = node.source.value && resolveModule(file, node.source.value);
      if (target) take(target, "*", file);
    }
    if (!/^(Import|ExportNamed|ExportAll)Declaration$/.test(node.type) || !node.source) continue;
    const target = resolveModule(file, node.source.value);
    if (!target) continue;
    if (!node.specifiers) take(target, "*", file);
    for (const s of node.specifiers || []) {
      const name = (s.imported || (s.type === "ExportSpecifier" && s.local))?.name;
      take(target, name || (s.type === "ImportDefaultSpecifier" ? "default" : "*"), file);
    }
  }
}

function isEntryFunction(file, name) {
  const plugin = files.get(path.posix.join(path.posix.dirname(file), "plugin.json"));
  if (!plugin) return false;
  const { init, function: entry } = JSON.parse(plugin);
  return init === path.basename(file) && entry === name;
}

const bodies = new Map(); // the same function in more than one place
const lineOf = (node) => node.loc.start.line;
const isLang = (file) => LANG.test(file) || /\/lang\//.test(file);

for (const [file, text] of files) {
  if (text === null || !SCANNED.test(file) || IS_TEST.test(file)) continue;

  // Files that nothing names
  const name = path.basename(file);
  const stem = name.replace(/\.[^.]+$/, "");
  if (!/__init__|__main__|\.(md|svg)$|LICENSE/.test(name)) {
    const named = [...code].filter(
      ([other, content]) =>
        plain(other) !== file &&
        !other.endsWith(".md") &&
        (content.includes(name) ||
          content.includes(stem + (/\.(js|ts)$/.test(name) ? ".js" : "\0")) ||
          (name.endsWith(".py") && new RegExp(`\\b${stem}\\b`).test(content)))
    );
    if (!named.length) add("File that nothing names", file, 0, undefined);
    else if (named.every(([other]) => IS_TEST.test(plain(other))))
      add("File that only tests name", file, 0, undefined);
  }

  const { ast, source } = parsed.get(text) || {};
  if (!ast) continue;
  const own = new Map();
  const seenImports = new Set();
  const seenShorthand = new Set();
  for (const [node, parent] of walk(ast)) {
    if (node.type !== "Identifier" && node.type !== "PrivateIdentifier") continue;
    // import { name } and { name } are one thing, but visited twice
    if (parent.type === "ImportSpecifier" && parent.imported === node) {
      if (seenImports.has(node) || parent.local !== node) continue;
      seenImports.add(node);
    }
    const key = (node.type === "PrivateIdentifier" ? "#" : "") + node.name;
    if (parent.type === "Property" && parent.shorthand) {
      if (seenShorthand.has(parent)) continue;
      seenShorthand.add(parent);
    }
    own.set(key, (own.get(key) || 0) + 1);
  }

  const exported = new Set();
  for (const node of ast.body) {
    if (node.type !== "ExportNamedDeclaration") continue;
    const names = node.declaration
      ? node.declaration.declarations
        ? node.declaration.declarations.map((d) => d.id.name)
        : [node.declaration.id.name]
      : node.specifiers.map((s) => s.exported.name);
    for (const exportedName of names.filter(Boolean)) {
      exported.add(exportedName);
      const users = [
        ...(taken.get(`${file} ${exportedName}`) || []),
        ...(taken.get(`${file} *`) || []),
      ];
      if (users.some((f) => !IS_TEST.test(f))) continue;
      // The loaders take these by name: plugin.json and the language files
      if (isLang(file) || isEntryFunction(file, exportedName)) continue;
      const inside = (own.get(exportedName) || 0) > 1;
      const kind = inside
        ? users.length
          ? null // exported for a test: fine
          : "Export that only its own file uses"
        : users.length
          ? "Export that only tests use"
          : "Export that nothing uses";
      if (kind) add(kind, file, lineOf(node), exportedName);
    }
  }

  for (const [node, parent] of walk(ast)) {
    if (/^Import(Default|Namespace)?Specifier$/.test(node.type)) {
      if (own.get(node.local.name) === 1)
        add("Import that is not used", file, lineOf(node), node.local.name);
    } else if (
      (node.type === "VariableDeclarator" && node.id.type === "Identifier") ||
      node.type === "FunctionDeclaration" ||
      node.type === "ClassDeclaration"
    ) {
      const id = node.id?.name;
      if (id && !exported.has(id) && own.get(id) === 1)
        add("Variable or function that is not used", file, lineOf(node), id);
    } else if (/^(MethodDefinition|PropertyDefinition)$/.test(node.type)) {
      const id = node.key.name;
      if (id && !node.computed) {
        const uses =
          node.key.type === "PrivateIdentifier"
            ? own.get("#" + id) - 1
            : usesOf(words, id).reduce(
                (sum, [f, n]) => sum + (IS_TEST.test(plain(f)) ? 0 : n),
                0
              ) - 1;
        if (uses <= 0) add("Method that nothing names", file, lineOf(node), id);
      }
    }

    // Statements after a return
    if (node.type === "BlockStatement") {
      const end = node.body.findIndex((s) => /^(Return|Throw)Statement$/.test(s.type));
      const rest = end < 0 ? [] : node.body.slice(end + 1);
      const dead = rest.find((s) => s.type !== "FunctionDeclaration");
      if (dead) add("Code after a return", file, lineOf(dead), undefined);
    }

    // The same function twice, apart from its name and layout
    if (/Function/.test(node.type) && node.body.type === "BlockStatement") {
      const content = [];
      for (const token of tokenizer(source.slice(node.body.start, node.body.end), {
        ecmaVersion: "latest",
        sourceType: "module",
        allowReturnOutsideFunction: true,
        allowAwaitOutsideFunction: true,
        allowSuperOutsideMethod: true,
      })) {
        content.push(token.value?.toString() ?? token.type.label);
      }
      if (content.length >= 40) {
        const key = createHash("sha1").update(content.join(" ")).digest("hex");
        if (!bodies.has(key)) bodies.set(key, []);
        const id = node.id?.name || parent?.key?.name || parent?.id?.name || "";
        bodies.get(key).push({ file, line: lineOf(node), id, size: content.length });
      }
    }
  }
}

for (const places of bodies.values()) {
  const ours = places.filter((p) => !NOT_OURS.test(p.file));
  if (ours.length < 2) continue;
  const first = ours.find((p) => !isOriginal(p.file, p.id)) || ours[0];
  const rest = ours.filter((p) => p !== first).map((p) => `${p.file}:${p.line}`);
  add("Same function in more than one place", first.file, first.line, first.id, `${first.size} words, also ${rest.join(", ")}`);
}

step("code");

// ---- modules that no page, plug-in or worker loads

const isModule = (f) => /\.(js|ts)$/.test(f) && SCANNED.test(f) && !IS_TEST.test(f);
const reached = new Set(
  [...files.keys()].filter(
    (f) => (f.endsWith(".html") || f.endsWith("plugin.json")) && SCANNED.test(f)
  )
);
for (const file of reached) {
  const content = code.get(file);
  if (content === undefined) continue;
  for (const [, name] of content.matchAll(/["'`]([^"'`\s]+\.(?:js|ts)(?:\?[^"'`]*)?)["'`]/g)) {
    const target =
      resolveModule(file, name) ||
      resolveModule(file, "./" + name) ||
      (file.endsWith(".html") && resolveModule(file, "./src/" + name));
    if (target && isModule(target)) reached.add(target);
  }
}
for (const file of files.keys()) {
  if (isModule(file) && !reached.has(file) && !isLang(file))
    add("Module that nothing loads", file, 0, undefined);
}

// Translations of texts that are gone
const enKeys = new Set([...files.get("src-js/fontra-core/assets/lang/en.js").matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]));
for (const [file, text] of files) {
  if (!/fontra-core\/assets\/lang\//.test(file) || /texts-|en\.js$/.test(file)) continue;
  text.split("\n").forEach((line, i) => {
    const key = line.match(/^\s*"([^"]+)":/)?.[1];
    if (key && !enKeys.has(key)) add("Translation without an English text", file, i + 1, key);
  });
}
// ---- texts, styles and pictures

// Names that are put together at runtime: `sidebar.${name}.title`, or "sidebar." + name.
// Each becomes a pattern, with the place in the source where it was found.
const patterns = [];
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
for (const [file, content] of code) {
  if (isLang(plain(file)) || !/\.(js|ts|html|py)$/.test(file)) continue;
  const found = [
    ...[...content.matchAll(/`((?:[^`\\\n]|\\.)*\$\{(?:[^`\\\n]|\\.)*)`/g)].map((m) =>
      m[1].split(/\$\{[^}]*\}+/)
    ),
    // inside another template
    ...[...content.matchAll(/`([\w.-]+)\$\{[^{}`]*\}([\w.-]*)`/g)].map((m) => [m[1], m[2]]),
    ...[...content.matchAll(/["']([\w-]+[\w.-]*[.-])["']\s*\+/g)].map((m) => [m[1], ""]),
  ];
  for (const parts of found) {
    // Paths and class names in a list: look at each word
    const last = parts.map((part) => part.replace(/^.*[\s/"'=>]/, ""));
    last[last.length - 1] = parts.at(-1).replace(/[\s"'<?].*$/, "").replace(/\.svg$/, "");
    const fixed = last.join("");
    if (fixed.length < 4 || !/^[\w.-]+$/.test(fixed)) continue;
    patterns.push([new RegExp(`^${last.map(escape).join("[\\w.-]+")}$`), plain(file)]);
  }
}
const madeAtRuntime = (key) => patterns.find(([pattern]) => pattern.test(key))?.[1];

const sources = [...code].filter(([f]) => !isLang(plain(f)) && !IS_TEST.test(plain(f)));
const allSources = sources.map(([, content]) => content).join("\n");
const enFile = "src-js/fontra-core/assets/lang/en.js";
const madeAt = new Map();
files.get(enFile).split("\n").forEach((line, i) => {
  const key = line.match(/^\s*"([^"]+)":/)?.[1];
  if (!key) return;
  const bare = key.replace(/\.plural$/, "");
  if (allSources.includes(bare)) return;
  const maker = madeAtRuntime(bare);
  if (maker) madeAt.set(maker, (madeAt.get(maker) || 0) + 1);
  else add("Text that nothing names", enFile, i + 1, key);
});

step("texts");
for (const [file, text] of files) {
  if (text === null || !SCANNED.test(file)) continue;
  const styles = file.endsWith(".css")
    ? [[text, 0]]
    : /\.(js|html)$/.test(file)
      ? [...text.matchAll(/(?:static styles\s*=\s*`|<style[^>]*>)([\s\S]*?)(?:`|<\/style>)/g)]
          .map((m) => [m[1], text.slice(0, m.index).split("\n").length - 1])
      : [];
  for (const [css, offset] of styles) {
    const seen = new Set();
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
    clean.split("\n").forEach((line, i) => {
      const found = [
        ...(/[{,]\s*$|^\s*[.#&:]/.test(line) && !/^\s*[\w-]+\s*:\s/.test(line)
          ? [...line.matchAll(/[.#]([A-Za-z_][\w-]*)/g)].map((m) => [m[1], m[0]])
          : []),
        ...[...line.matchAll(/^\s*(--[\w-]+)\s*:/g)].map((m) => [m[1], m[1]]),
      ];
      for (const [id, shown] of found) {
        if (seen.has(shown)) continue;
        seen.add(shown);
        const property = shown.startsWith("--");
        const pattern = property
          ? new RegExp(`${shown}(?![\\w-])(?!\\s*:)`)
          : null;
        const used = property
          ? [...code.values()].some((c) => pattern.test(c))
          : usesOf(dashed, id, (f) => f.endsWith(".css")).some(
              ([f, n]) => plain(f) !== file || n > (css.match(new RegExp(`[.#]${id}(?![\\w-])`, "g"))?.length || 0)
            );
        if (!used && !madeAtRuntime(id))
          add(property ? "Style variable that is not used" : "Style that nothing names", file, offset + i + 1, shown);
      }
    });
  }
}

const everything = [...code]
  .filter(([f]) => !f.endsWith(".md"))
  .map(([, content]) => content)
  .join("\n");
for (const file of files.keys()) {
  if (!/\.(svg|png|jpe?g|ico|woff2?|ttf|json|gif)$/.test(file) || !SCANNED.test(file)) continue;
  const name = path.basename(file);
  const stem = name.replace(/\.[^.]+$/, "");
  const folder = path.basename(path.dirname(file));
  if (everything.includes(`/${name}`) || everything.includes(`${folder}/${stem}`)) continue;
  if (new RegExp(`["'\`]${stem}["'\`]`).test(everything) || madeAtRuntime(stem)) continue;
  add("Asset that nothing names", file, 0, undefined);
}

step("styles");
// ---- Python

step("assets");
const python = [...files].filter(([f]) => f.endsWith(".py") && SCANNED.test(f) && !IS_TEST.test(f));
for (const [file] of python) {
  const lines = code.get(file).split("\n");
  const count = (word) =>
    usesOf(words, word).reduce((sum, [f, n]) => sum + (IS_TEST.test(plain(f)) ? 0 : n), 0);
  lines.forEach((line, i) => {
    const def = line.match(/^\s*(?:async\s+)?(?:def|class)\s+(\w+)/)?.[1];
    if (def && !def.startsWith("__") && !/^\s*@/.test(lines[i - 1] || "") && count(def) <= 1)
      add("Python function or class that nothing names", file, i + 1, def,
        usesOf(words, def, (f) => !IS_TEST.test(plain(f))).length ? "(only in tests)" : "");
    const constant = line.match(/^([A-Za-z_]\w*)\s*(?::[^=]+)?=/)?.[1];
    if (constant && !constant.startsWith("__") && count(constant) <= 1)
      add("Python variable that nothing names", file, i + 1, constant);
  });
  // Imports: the names between import and the end of the statement
  const content = lines.join("\n");
  if (file.endsWith("__init__.py")) continue;
  for (const m of content.matchAll(/^[ \t]*(?:from\s+[\w.]+\s+)?import\s+(\([^)]*\)|.*)$/gm)) {
    for (const part of m[1].replace(/[()]/g, "").split(",")) {
      const id = part.trim().split(/\s+as\s+/).pop().split(".")[0].trim();
      if (id && id !== "annotations" && [...content.matchAll(new RegExp(`\\b${id}\\b`, "g"))].length === 1)
        add("Python import that is not used", file, content.slice(0, m.index).split("\n").length, id);
    }
  }
}

for (const [kind, lines] of [...report].sort()) {
  console.log(`\n${kind} (${lines.length})`);
  for (const line of lines) console.log("  " + line);
}
for (const [file, n] of madeAt) {
  if (args.includes("--runtime")) console.log(`${n} texts have a name that ${file} makes at runtime`);
}
const hidden = [...totals].map(([kind, n]) => `${kind.toLowerCase()}: ${n}`).join("; ");
if (hidden) console.log(`\nLeft out, because it is in the original Fontra: ${hidden}`);
