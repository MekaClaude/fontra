// Sketch Layer plugin entry point: registers the canvas layer, the pointer
// overlay, the sidebar panel, and the editor actions.

import * as store from "./sketch-store.js";
import { SketchFontStorage } from "./sketch-font-storage.js";
import { LAYER_IDENTIFIER, registerLayer, setFontStorage } from "./sketch-layer.js";
import { SketchOverlay } from "./sketch-overlay.js";
import SketchLayerPanel from "./sketch-panel.js";
import { translate } from "./texts.js";

// Is the user typing text? Then the drawing-mode keys must stay out of it.
function isTyping(event) {
  const target = event.composedPath?.()[0] ?? event.target;
  const tagName = target?.tagName?.toLowerCase();
  return (
    tagName === "textarea" ||
    (tagName === "input" && !["range", "checkbox", "button"].includes(target.type)) ||
    !!target?.isContentEditable
  );
}

export function registerPlugin(editor, pluginPath) {
  // Guard against double registration (e.g. a plugin listed twice).
  if (editor.__sketchLayer) {
    return editor.__sketchLayer;
  }

  const projectId = editor.projectIdentifier || "default";
  const { fontController } = editor;
  const fontStorage = fontController
    ? new SketchFontStorage(fontController, projectId)
    : null;
  store.setProject(projectId, fontStorage?.canSave ? () => fontStorage.save() : null);
  setFontStorage(fontStorage);
  store.loadPenSettings();
  registerLayer(editor);

  const overlay = new SketchOverlay(editor);

  const plugin = {
    editor,
    overlay,
    state: store.state,

    // Are the sketches in the font? Else, they are on this computer.
    get isInFont() {
      return !!fontStorage?.canSave;
    },

    strokeCount(projectId, glyphName) {
      if (fontStorage) {
        const glyph =
          editor.sceneController?.sceneModel?.getSelectedPositionedGlyph?.();
        if (glyph?.glyphName === glyphName) {
          fontStorage.resolve(glyphName, glyph.varGlyph?.glyph?.customData);
        }
      }
      return store.strokeCount(projectId, glyphName);
    },

    setMode(onOff) {
      store.state.mode = !!onOff;
      const layers = editor.visualizationLayersSettings?.model;
      if (store.state.mode && layers?.[LAYER_IDENTIFIER] === false) {
        // Drawing on a hidden layer would show nothing.
        layers[LAYER_IDENTIFIER] = true;
      }
      overlay.setMode(store.state.mode);
      panel?.setModeIndicator(store.state.mode);
    },

    toggleMode() {
      this.setMode(!store.state.mode);
    },

    setTool(tool) {
      store.state.tool = tool;
      overlay.updateTool();
      panel?.updateTool();
    },

    canUndo(isRedo) {
      return store.canUndo(store.state.projectId, isRedo);
    },

    undoRedo(isRedo) {
      if (!overlay.isBusy && store.undoRedo(store.state.projectId, isRedo)) {
        sketchesChanged();
      }
    },

    async exportSketches() {
      await fontStorage?.load();
      const json = store.serializeProject(store.ensureProject(store.state.projectId));
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      const name = store.state.projectId.split(/[\\/]/).pop();
      link.download = `${name}-sketches.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    importSketches() {
      const picker = document.createElement("input");
      picker.type = "file";
      picker.accept = ".json,application/json";
      picker.addEventListener("change", async () => {
        const file = picker.files[0];
        if (!file) {
          return;
        }
        try {
          const raw = await file.text();
          await fontStorage?.load([...store.parseSketches(raw).keys()]);
          if (!store.importSketches(store.state.projectId, raw)) {
            throw new Error(translate("there are no sketches in it"));
          }
          sketchesChanged();
        } catch (error) {
          window.alert(
            translate('"%0" was not imported: %1.', file.name, error.message)
          );
        }
      });
      picker.click();
    },

    async clearGlyph() {
      const glyphName = editor.sceneController?.sceneSettings?.selectedGlyphName;
      if (!glyphName) {
        return;
      }
      if (fontStorage) {
        await fontStorage.load([glyphName]);
      }
      store.clearGlyph(store.state.projectId, glyphName);
      sketchesChanged();
    },

    // Sketches on this computer of other fonts, or of this one before it was renamed
    otherSketches() {
      return fontStorage?.canSave ? fontStorage.findOthers() : [];
    },

    async addSketchesFrom(projectId) {
      const count = await fontStorage.addFrom(projectId);
      editor.canvasController.requestUpdate();
      panel?.refreshStatus();
      return count;
    },

    async clearAll() {
      if (fontStorage) {
        await fontStorage.load();
      }
      store.clearProject(store.state.projectId);
      editor.canvasController.requestUpdate();
      panel?.refreshStatus();
    },

    refreshStatus() {
      panel?.refreshStatus();
    },
  };

  function sketchesChanged() {
    store.schedulePersist(store.state.projectId);
    editor.canvasController.requestUpdate();
    panel?.refreshStatus();
  }

  // The panel and the overlay find the plugin here.
  editor.__sketchLayer = plugin;
  const panel = new SketchLayerPanel(editor);
  plugin.panel = panel;
  editor.addSidebarPanel(panel, "right");

  if (fontStorage) {
    fontStorage.moveIn().then(
      (count) => {
        if (count) {
          editor.canvasController.requestUpdate();
        }
        panel.refreshStatus();
      },
      (error) => {
        // They are still in localStorage. The next time the font is opened, this is tried
        // again.
        console.warn("[Sketch Layer] could not copy sketches into the font:", error);
      }
    );
  }

  const actionExecutor = editor.actionExecutor;
  if (actionExecutor) {
    actionExecutor.registerAction(
      "action.sketch-layer.toggle-mode",
      {
        topic: "0020-action-topics.menu.view",
        titleKey: "action.sketch-layer.toggle-mode",
        defaultShortCuts: [{ baseKey: "s" }],
      },
      () => plugin.toggleMode(),
      null,
      () => translate("Sketch layer: toggle drawing mode")
    );
    actionExecutor.registerAction(
      "action.sketch-layer.clear-glyph",
      {
        topic: "0020-action-topics.menu.view",
        titleKey: "action.sketch-layer.clear-glyph",
        defaultShortCuts: [],
      },
      () => plugin.clearGlyph(),
      null,
      () => translate("Sketch layer: clear sketch on selected glyph")
    );
  } else {
    console.warn(
      "[Sketch Layer] editor.actionExecutor is not available; " +
        "the plugin needs a Fontra version that exposes it."
    );
  }

  // Keys of the drawing mode. They are taken in the capture phase, before the
  // editor sees them: there, Ctrl+Z would undo the last outline edit.
  window.addEventListener(
    "keydown",
    (event) => {
      if (!store.state.mode || isTyping(event)) {
        return;
      }
      const key = event.key.toLowerCase();
      const isCommand = event.ctrlKey || event.metaKey;
      let run;
      if (key === "escape") {
        run = () => plugin.setMode(false);
      } else if (isCommand && !event.altKey && (key === "z" || key === "y")) {
        run = () => plugin.undoRedo(key === "y" || event.shiftKey);
      } else if (key === "e" && !isCommand && !event.altKey && !event.repeat) {
        run = () => plugin.setTool(store.state.tool === "eraser" ? "pen" : "eraser");
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      run();
    },
    true
  );

  // Make sure pending sketch edits are saved before the page goes.
  window.addEventListener("pagehide", () => {
    store.persist(store.state.projectId);
  });

  return plugin;
}
