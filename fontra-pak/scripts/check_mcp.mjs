// Checks the server for AI agents of a built app: that it needs nothing else to run, and
// does only what the person allows. For every system. Needs Node 22, no packages.
//   node check_mcp.mjs <program "Fontra Pak MCP"> <font> <folder for the picture>
// It doesn't use the settings of the person: see FONTRA_MCP_ACCESS.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

const [program, font, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const work = fs.mkdtempSync(path.join(os.tmpdir(), "fontra-check-mcp-"));
const name = path.basename(font);
fs.cpSync(font, path.join(work, "fonts", name), { recursive: true });
const accessPath = path.join(work, "access.json");
const allow = (isAllowed, writesAllowed) =>
  fs.writeFileSync(
    accessPath,
    JSON.stringify({ isAllowed, writesAllowed, folders: [path.join(work, "fonts")] })
  );

const env = {
  ...process.env,
  FONTRA_MCP_ACCESS: accessPath,
  FONTRA_MCP_HISTORY: path.join(work, "history"),
};
const log = fs.openSync(path.join(out, "mcp.log"), "w");
const server = spawn(program, [], { env, stdio: ["pipe", "pipe", log] });
const ended = new Promise((resolve) => server.on("exit", resolve));
const lines = readline.createInterface({ input: server.stdout })[Symbol.asyncIterator]();
const send = (message) =>
  server.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");

const timer = setTimeout(() => {
  console.log("FAIL no answer in time");
  server.kill();
  process.exit(1);
}, 60000);

let failures = 0;
const check = (what, ok, detail = "") => {
  if (!ok) failures++;
  console.log(ok ? "ok  " : "FAIL", what, detail);
};

let lastId = 0;
async function request(method, params) {
  const id = ++lastId;
  send({ id, method, params });
  while (true) {
    const { value, done } = await lines.next();
    if (done) throw new Error("the server stopped");
    const answer = JSON.parse(value);
    if (answer.id === id) return answer.result ?? answer;
  }
}
const call = (tool, args = {}) =>
  request("tools/call", { name: tool, arguments: args });

try {
  await request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "check", version: "1" },
  });
  send({ method: "notifications/initialized" });
  const { tools } = await request("tools/list", {});
  check("list the tools", tools.length > 50, `${tools.length} tools`);

  let result = await call("list_fonts");
  check("no access until the person allows it", result.isError === true);

  allow(true, false);
  result = await call("list_fonts");
  check("find the font", !result.isError && result.content[0].text.includes(name));
  result = await call("draw_glyphs", { font: name, text: "AVE" });
  const picture = result.content.find((item) => item.type === "image");
  check("draw a picture", !!picture);
  if (picture)
    fs.writeFileSync(path.join(out, "mcp.png"), Buffer.from(picture.data, "base64"));
  result = await call("get_glyph_dna", { glyph_name: "n" });
  check("advice about a glyph", /builds_from/.test(result.content[0].text));

  const write = { font: name, spacing: { A: { left: 33 } }, dry_run: false };
  result = await call("set_spacing", write);
  check("only look, until the person allows changes", result.isError === true);
  allow(true, true);
  result = await call("set_spacing", write);
  check("change the font", !result.isError, result.isError ? result.content[0].text : "");
  result = await call("undo_changes", { font: name, dry_run: false });
  check("undo it", !result.isError, result.isError ? result.content[0].text : "");

  allow(false, false);
  result = await call("list_fonts");
  check("no access after the person changed their mind", result.isError === true);

  server.stdin.end();
  check("stop when the client leaves", (await ended) === 0);
} catch (error) {
  check("talk with the server", false, error.message);
  server.kill();
}
clearTimeout(timer);
if (failures) console.log(fs.readFileSync(path.join(out, "mcp.log"), "utf8"));
console.log(failures ? `${failures} FAILED` : "all checks passed");
process.exit(failures ? 1 : 0);
