// Drives an app started by start-app.ps1, over the debugging port of its web engine
// and, for native windows, through agent.ps1. Needs Node 22 or newer, no packages.
//
//   import { connect } from "<path>/driver.mjs";
//   const app = await connect(process.argv[2]);   // the -Out folder
//   await app.editor.openGlyph("A");
//   console.log(await app.editor.summary());
//   await app.finish();                           // prints page errors, quits the app
//
// Clicks and keys go to the page itself: the real mouse and clipboard are not used.
import fs from "node:fs";
import path from "node:path";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const J = JSON.stringify;

// Available in every js() call. The app is built from web components, so a plain
// querySelector does not see most of it: all() goes through shadow roots.
const HELPERS = `
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const all = (root = document, out = []) => {
    for (const e of root.querySelectorAll("*")) { out.push(e); if (e.shadowRoot) all(e.shadowRoot, out); }
    return out;
  };
  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const textOf = (root = document) => all(root)
    .filter((e) => visible(e) && !e.children.length && !/^(STYLE|SCRIPT)$/.test(e.tagName))
    .map((e) => e.textContent.trim() || e.value || "").filter(Boolean).join(" | ");
`;

class Page {
  constructor(app, target) {
    Object.assign(this, { app, url: target.url, nextId: 0, pending: new Map() });
    this.socket = new WebSocket(target.webSocketDebuggerUrl);
  }

  async open() {
    await new Promise((resolve, reject) => {
      this.socket.onopen = resolve;
      this.socket.onerror = () => reject(new Error(`cannot connect to ${this.url}`));
    });
    const name = this.url.replace(/^https?:\/\/[^/]+/, "").split(/[?#]/)[0];
    this.socket.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) {
        this.pending.get(m.id)?.(m);
        this.pending.delete(m.id);
      } else if (m.method === "Runtime.exceptionThrown") {
        const d = m.params.exceptionDetails;
        this.app.errors.push(
          `${name}: ${d.exception?.description ?? d.text}`.slice(0, 400)
        );
      } else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
        const text = m.params.args.map((a) => a.value ?? a.description).join(" ");
        this.app.errors.push(`${name}: console.error ${text}`.slice(0, 400));
      }
    };
    await this.send("Runtime.enable");
    return this;
  }

  send(method, params = {}) {
    return new Promise((resolve) => {
      const id = ++this.nextId;
      this.pending.set(id, resolve);
      this.socket.send(J({ id, method, params }));
    });
  }

  // Run the body of an async function in the page: js("return document.title")
  async js(body) {
    const { result, error } = await this.send("Runtime.evaluate", {
      expression: `(async () => {${HELPERS}${body}\n})()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (error) throw new Error(error.message);
    if (result.exceptionDetails) {
      throw new Error(
        result.exceptionDetails.exception?.description ?? "error in page"
      );
    }
    return result.result.value;
  }

  async waitFor(expression, seconds = 20) {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(150)) {
      const value = await this.js(`return !!(${expression})`);
      if (value) return;
    }
    throw new Error(`waited ${seconds} s for: ${expression}`);
  }

  // The element of a dialog stays in the page after it was closed
  waitForDialog(open = true) {
    return this.waitFor(
      `${open} === all().some((e) => e.localName === "dialog" && e.open)`
    );
  }

  // Modifiers: 1 Alt, 2 Ctrl, 4 Meta, 8 Shift; add them up
  mouse(type, [x, y], { buttons = 0, count = 1, modifiers = 0 } = {}) {
    const button = type === "mouseMoved" && !buttons ? "none" : "left";
    return this.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button,
      buttons,
      clickCount: count,
      modifiers,
    });
  }

  async clickAt(point, { count = 1, modifiers = 0 } = {}) {
    await this.mouse("mouseMoved", point, { modifiers });
    for (let i = 1; i <= count; i++) {
      await this.mouse("mousePressed", point, { buttons: 1, count: i, modifiers });
      await this.mouse("mouseReleased", point, { count: i, modifiers });
    }
    await sleep(400);
  }

  async dragAlong(points, { modifiers = 0 } = {}) {
    await this.mouse("mouseMoved", points[0], { modifiers });
    await this.mouse("mousePressed", points[0], { buttons: 1, modifiers });
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      for (let k = 1; k <= 8; k++) {
        const at = [a[0] + ((b[0] - a[0]) * k) / 8, a[1] + ((b[1] - a[1]) * k) / 8];
        await this.mouse("mouseMoved", at, { buttons: 1, modifiers });
        await sleep(15);
      }
    }
    await this.mouse("mouseReleased", points.at(-1), { modifiers });
    await sleep(500);
  }

  wheel([x, y], deltaY) {
    return this.send("Input.dispatchMouseEvent", {
      type: "mouseWheel",
      x,
      y,
      deltaX: 0,
      deltaY,
    });
  }

  // Click the last visible element for which the page expression on `e` is true, like
  // click('e.localName === "button" && e.textContent.trim() === "Apply"')
  async click(condition, options) {
    const point = await this.js(`
      const e = all().filter((e) => visible(e) && (${condition})).pop();
      if (!e) return null;
      e.scrollIntoViewIfNeeded?.(); await sleep(150);
      const r = e.getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];`);
    if (!point) throw new Error(`nothing visible matches: ${condition}`);
    await this.clickAt(point, options);
  }

  clickText(text, selector = "*") {
    return this.click(
      `!e.children.length && e.matches(${J(selector)}) && (e.textContent.trim() || e.value) === ${J(text)}`
    );
  }

  async type(text) {
    for (const key of text) {
      await this.send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key,
        text: key,
        unmodifiedText: key,
      });
      await this.send("Input.dispatchKeyEvent", { type: "keyUp", key });
      await sleep(20);
    }
  }

  // key("Escape", 27); Ctrl+Z is key("z", 90, { modifiers: 2, code: "KeyZ" })
  async key(key, windowsVirtualKeyCode, { modifiers = 0, code = key } = {}) {
    const event = { key, code, windowsVirtualKeyCode, modifiers };
    await this.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...event });
    if (key === "Enter")
      await this.send("Input.dispatchKeyEvent", { type: "char", text: "\r" });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
    await sleep(250);
  }

  text(maxLength = 2000) {
    return this.js(`return textOf().slice(0, ${maxLength})`);
  }

  // Picture of the page without the title bar; app.agent("shot|name") has the window
  async shot(name) {
    const { result } = await this.send("Page.captureScreenshot", { format: "png" });
    const file = path.join(this.app.out, `${name}.png`);
    fs.writeFileSync(file, Buffer.from(result.data, "base64"));
    return file;
  }
}

class Editor extends Page {
  async prepare() {
    await this.waitFor("window.editorController?.studio", 60);
    await sleep(1500);
    // The first start asks to take the tour
    await this.js(
      `all().find((e) => !e.children.length && e.textContent.trim() === "Not now")?.click()`
    );
    // The app's modules are not global. Get the actions module from webpack.
    await this.js(`
      if (window.__test) return;
      let load;
      const chunks = Object.keys(window).find((k) => /^webpackChunk/.test(k));
      window[chunks].push([[Symbol()], {}, (r) => { load = r; }]);
      const find = (name) => {
        for (const m of Object.values(load.c ?? {})) if (m.exports && name in m.exports) return m.exports;
        // Only load what defines this name: loading everything starts other pages in here
        for (const id in load.m) { if (!String(load.m[id]).includes(name + ":()=>")) continue; try { const m = load(id); if (m && typeof m === "object" && name in m) return m; } catch {} }
      };
      const ec = window.editorController;
      window.__test = {
        actions: find("doPerformAction"), module: find,
        glyph: () => ec.sceneModel.getSelectedPositionedGlyph(),
      };`);
    return this;
  }

  async openGlyph(name) {
    await this.js(`
      const settings = editorController.sceneSettingsController.model;
      settings.text = "/" + ${J(name)}; await sleep(700);
      settings.selectedGlyph = { lineIndex: 0, glyphIndex: 0, isEditing: true }; await sleep(700);`);
    const opened = (await this.summary()).glyph;
    if (opened !== name) throw new Error(`asked for glyph ${name}, got ${opened}`);
  }

  // Compare before and after a command: "it ran without an error" proves nothing
  summary() {
    return this.js(`
      const p = __test.glyph(), g = p?.glyph.instance, path = g?.path;
      const bounds = path?.getBounds?.();
      return { glyph: p?.glyphName, contours: path?.numContours, points: path?.numPoints,
        components: g?.components.length, advance: g?.xAdvance, anchors: g?.anchors?.length,
        guidelines: g?.guidelines?.length, bounds: bounds && Object.values(bounds).map(Math.round),
        coordinates: path && Array.from(path.coordinates).map(Math.round).join(" "),
        selected: editorController.sceneController.selection.size };`);
  }

  actions() {
    return this.js("return __test.actions.getActionIdentifiers()");
  }

  // Run a menu command by its identifier. Returns ok, not available or unknown.
  // wait: false for commands that open a dialog and only finish when it closes.
  action(id, { wait = true } = {}) {
    return this.js(`
      const { actions } = __test, id = ${J(id)};
      if (!actions.getActionIdentifiers().includes(id)) return "unknown";
      // Without this, commands of the context menu do nothing or throw
      editorController.sceneController.updateContextMenuState();
      if (!actions.canPerformAction(id)) return "not available";
      const done = actions.doPerformAction(id, null);
      ${wait ? "await done;" : "done?.catch?.((e) => console.error(e));"} await sleep(500);
      return "ok";`);
  }

  async tool(id) {
    await this.js(`editorController.setSelectedTool(${J(id)})`);
    await sleep(250);
  }

  // select("point/0", "component/1"); without arguments, all points
  select(...items) {
    return this.js(`
      const n = __test.glyph().glyph.instance.path.numPoints, items = ${J(items)};
      editorController.sceneController.selection =
        new Set(items.length ? items : Array.from({ length: n }, (_, i) => "point/" + i));`);
  }

  // Glyph units to page pixels
  toPage([x, y]) {
    return this.js(`
      const g = __test.glyph(), c = editorController.canvasController;
      const p = c.canvasPoint({ x: g.x + ${x}, y: g.y + ${y} }), r = c.canvas.getBoundingClientRect();
      return [p.x + r.x, p.y + r.y];`);
  }

  async clickGlyph(point, options) {
    await this.clickAt(await this.toPage(point), options);
  }

  async dragGlyph(points, options) {
    const converted = [];
    for (const point of points) converted.push(await this.toPage(point));
    await this.dragAlong(converted, options);
  }

  panels() {
    return this.js("return [...editorController.studio.panels.keys()]");
  }

  // Open a panel and return its text
  panel(id, maxLength = 400) {
    return this.js(`
      const { studio } = editorController;
      if (!studio.panels.has(${J(id)})) return "no such panel";
      studio.setOpen(${J(id)}, true); await sleep(800);
      return textOf(studio.panels.get(${J(id)}).section).slice(0, ${maxLength});`);
  }
}

class App {
  constructor(out) {
    this.out = path.resolve(out);
    this.run = JSON.parse(fs.readFileSync(path.join(this.out, "run.json"), "utf8"));
    this.errors = [];
  }

  async targets() {
    const response = await fetch(`http://127.0.0.1:${this.run.port}/json`);
    return (await response.json()).filter((t) => t.type === "page");
  }

  // page(/fontoverview/): connect to a page of the app, waiting for it to open
  async page(pattern, PageClass = Page) {
    let seen = "nothing answers on the port";
    for (const end = Date.now() + 60000; Date.now() < end; await sleep(250)) {
      const targets = await this.targets().catch(() => []);
      const target = targets.find((t) => pattern.test(t.url));
      if (target) return new PageClass(this, target).open();
      if (targets.length) seen = targets.map((t) => t.url).join(", ");
    }
    throw new Error(`no page like ${pattern}: ${seen}`);
  }

  // Without earlier settings, the app opens the font overview instead of the editor.
  // Open the editor from there, like the page does.
  async openEditor() {
    await this.page(/(editor|fontoverview)\.html/);
    const isOpen = async () =>
      (await this.targets().catch(() => [])).some((t) => /editor\.html/.test(t.url));
    for (let i = 0; i < 32; i++, await sleep(250)) if (await isOpen()) return;
    const overview = await this.page(/fontoverview\.html/);
    await overview.send("Runtime.evaluate", {
      expression: `{
        const url = new URL(location.href);
        url.pathname = url.pathname.replace("fontoverview", "editor");
        window.open(url);
      }`,
      userGesture: true,
    });
  }

  // See agent.ps1 for the commands
  async agent(command) {
    const file = (name) => path.join(this.out, name);
    fs.rmSync(file("out.txt"), { force: true });
    fs.writeFileSync(file("cmd.tmp"), command);
    fs.renameSync(file("cmd.tmp"), file("cmd.txt"));
    for (const end = Date.now() + 40000; Date.now() < end; await sleep(100)) {
      if (fs.existsSync(file("out.txt"))) {
        await sleep(50);
        return fs.readFileSync(file("out.txt"), "utf8");
      }
    }
    throw new Error(`no answer from agent.ps1 to ${command}, see agent.log`);
  }

  // menu("Help", "Feature Guide"): the menus are in the native title bar, their items
  // in the page that is in front
  async menu(name, item, page = this.editor) {
    const answer = await this.agent(`button|^${name}$`);
    if (!answer.startsWith("pressed")) throw new Error(`menu ${name}: ${answer}`);
    await sleep(700);
    await page.click(
      `e.matches(".context-menu-item") && e.textContent.trim().toLowerCase().startsWith(${J(item.toLowerCase())})`
    );
    await sleep(1500);
  }

  isRunning() {
    try {
      process.kill(this.run.pid, 0);
      return true;
    } catch {
      return false;
    }
  }

  // Quit like the user does. Leaves the app open and says so if it asks something.
  async finish() {
    console.log(
      this.errors.length ? `PAGE ERRORS:\n${this.errors.join("\n")}` : "no page errors"
    );
    await this.agent("quit");
    for (let i = 0; i < 40 && this.isRunning(); i++) await sleep(250);
    const closed = !this.isRunning();
    if (!closed) console.log("STILL OPEN:", await this.agent("texts"));
    console.log(closed ? "closed" : "did not close: use stop-app.ps1");
    process.exit(this.errors.length || !closed ? 1 : 0);
  }
}

export async function connect(out) {
  if (!out) throw new Error("pass the -Out folder of start-app.ps1");
  const app = new App(out);
  await app.openEditor();
  app.editor = await (await app.page(/editor\.html/, Editor)).prepare();
  return app;
}
