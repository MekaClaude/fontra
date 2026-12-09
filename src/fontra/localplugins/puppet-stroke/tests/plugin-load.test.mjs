// tests/plugin-load.test.mjs
//
// The plugin must load and register in a plain browser page with no build
// step and no Fontra import. Checked in plain Node with a small DOM stub
// (installed before the dynamic import, as in sketch-layer's tests), plus
// the store → contour → bake flow against a fake editor whose path class
// behaves like Fontra's VarPackedPath.

import { test } from "node:test";
import assert from "node:assert/strict";

function installDomStub() {
  class FakeElement {
    constructor(tagName) {
      this.tagName = String(tagName).toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.dataset = {};
      this.style = {};
      this.shadowRoot = null;
      this.textContent = "";
      this.value = "";
      this.disabled = false;
      this.listeners = new Map();
    }
    attachShadow() {
      this.shadowRoot = new FakeElement("shadow-root");
      return this.shadowRoot;
    }
    append(...nodes) {
      for (const node of nodes) {
        if (Array.isArray(node)) node.forEach((n) => this.append(n));
        else this.appendChild(node);
      }
    }
    appendChild(node) {
      if (typeof node !== "object" || node === null) {
        node = { tagName: "#text", textContent: String(node), children: [], parentNode: null };
      }
      node.parentNode = this;
      this.children.push(node);
      return node;
    }
    insertBefore(node, reference) {
      const index = reference ? this.children.indexOf(reference) : -1;
      if (index >= 0) this.children.splice(index, 0, node);
      else this.children.push(node);
      node.parentNode = this;
      return node;
    }
    get nextSibling() {
      const parent = this.parentNode;
      if (!parent) return null;
      return parent.children[parent.children.indexOf(this) + 1] || null;
    }
    setAttribute() {}
    getAttribute() {
      return null;
    }
    addEventListener(type, handler) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(handler);
    }
    focus() {}
    getBoundingClientRect() {
      return { left: 0, top: 0 };
    }
    dispatchEvent() {
      return true;
    }
    setPointerCapture() {}
  }

  globalThis.HTMLElement = FakeElement;
  globalThis.customElements = {
    _registry: new Map(),
    get(name) {
      return this._registry.get(name);
    },
    define(name, ctor) {
      this._registry.set(name, ctor);
    },
  };
  globalThis.document = {
    createElement: (tag) => new FakeElement(tag),
  };
  globalThis.window = globalThis;
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  };
  return FakeElement;
}

class FakePath {
  constructor(contours = []) {
    this.contours = contours;
    this.appended = [];
  }
  static fromUnpackedContours(contours) {
    return new FakePath(contours);
  }
  appendPath(other) {
    this.appended.push(other);
  }
}

function makeFakeEditor(FakeElement) {
  const canvasParent = new FakeElement("div");
  const canvas = new FakeElement("canvas");
  canvasParent.appendChild(canvas);
  const layerPath = new FakePath([]);
  const variableGlyph = {
    layers: { "public.default": { glyph: { path: layerPath, xAdvance: 500 } } },
  };
  const editor = {
    projectIdentifier: "test-project",
    canvasController: {
      canvas,
      origin: { x: 0, y: 0 },
      magnification: 1,
      updates: 0,
      requestUpdate() {
        this.updates++;
      },
    },
    sceneController: {
      sceneModel: { positionedLines: [] },
      sceneSettings: { selectedGlyphName: "n" },
      editCalls: 0,
      async editNamedGlyphAndRecordChanges(glyphName, editFunc) {
        this.editCalls++;
        this.lastGlyphName = glyphName;
        const label = editFunc(variableGlyph);
        this.lastLabel = label;
        return label;
      },
    },
    fontController: { readOnly: false },
    visualizationLayers: {
      definitions: [],
      toggled: null,
      toggle(id, on) {
        this.toggled = [id, on];
      },
    },
    visualizationLayersSettings: { model: {} },
    panel: null,
    panelSide: null,
    addSidebarPanel(panel, side) {
      this.panel = panel;
      this.panelSide = side;
    },
    actionExecutor: {
      actions: [],
      registerAction(id, spec, callback) {
        this.actions.push({ id, spec, callback });
      },
    },
    _layerPath: layerPath,
  };
  return editor;
}

test("plugin registers layer, panel and toggle action; bake appends contours", async () => {
  const FakeElement = installDomStub();
  const editor = makeFakeEditor(FakeElement);

  const { registerPlugin } = await import("../start.js");
  const plugin = registerPlugin(editor, "/localplugins/puppet-stroke/");
  assert.ok(plugin, "registerPlugin returns the plugin");

  // Double registration is a no-op returning the same plugin.
  assert.equal(registerPlugin(editor, "/localplugins/puppet-stroke/"), plugin);

  // Layer registered and switched on.
  const identifiers = editor.visualizationLayers.definitions.map((d) => d.identifier);
  assert.ok(identifiers.includes("com.fontra.plugins.puppet-stroke.overlay"));
  assert.deepEqual(editor.visualizationLayers.toggled, [
    "com.fontra.plugins.puppet-stroke.overlay",
    true,
  ]);

  // Panel added to the right sidebar; toggle action registered.
  assert.ok(editor.panel && editor.panelSide === "right");
  assert.equal(editor.actionExecutor.actions.length, 1);
  assert.equal(editor.actionExecutor.actions[0].id, "action.puppet-stroke.toggle-mode");

  // Mode toggling flips the overlay on and the state.
  assert.equal(plugin.state.mode, false);
  plugin.toggleMode();
  assert.equal(plugin.state.mode, true);
  assert.equal(plugin.overlay.element.style.pointerEvents, "auto");
  plugin.toggleMode();
  assert.equal(plugin.state.mode, false);

  // Place three dots (an "n" arch spine), then bake.
  const store = await import("../puppet-store.js");
  store.appendDot("test-project", "n", 0, 0);
  store.appendDot("test-project", "n", 0, 300);
  store.appendDot("test-project", "n", 250, 300);
  const strokes = store.strokesFor("test-project", "n");
  assert.equal(strokes.length, 1);
  assert.equal(strokes[0].points.length, 3);

  const { bakeStrokes, contoursForStrokes } = await import("../puppet-bake.js");
  const contours = contoursForStrokes(strokes);
  assert.equal(contours.length, 1);
  assert.ok(contours[0].points.length >= 4);

  const result = await bakeStrokes(editor, "n", strokes);
  assert.equal(result.ok, true);
  assert.equal(editor.sceneController.editCalls, 1);
  assert.equal(editor.sceneController.lastGlyphName, "n");
  assert.equal(editor._layerPath.appended.length, 1);
  assert.equal(editor._layerPath.appended[0].contours.length, 1);

  // Read-only fonts refuse honestly.
  editor.fontController.readOnly = true;
  const refused = await bakeStrokes(editor, "n", strokes);
  assert.equal(refused.ok, false);
  assert.match(refused.message, /read-only/);
});
