// Control Grid plugin entry point: registers the canvas layer, the sidebar
// panel and the editor actions.

import { FontItem } from "../_shared/font-item.js";
import { LAYER_IDENTIFIER, getSnapLines, registerLayer } from "./grid-layer.js";
import ControlGridPanel from "./grid-panel.js";
import * as store from "./grid-store.js";
import { translate } from "./texts.js";

export function registerPlugin(editor, pluginPath) {
  // Guard against double registration (e.g. a plugin listed twice).
  if (editor.__controlGrid) {
    return editor.__controlGrid;
  }

  const fontItem = new FontItem(
    editor.fontController,
    "fontra.controlGrid",
    (settings) => {
      store.setFromFont(settings);
      plugin.redraw();
      panel.refreshInputs();
    }
  );
  store.setProject(editor.projectIdentifier || "default", fontItem);
  registerLayer(editor);

  const plugin = {
    editor,
    store,

    get settings() {
      return store.state.settings;
    },

    selectedGlyphName() {
      return editor.sceneController?.sceneSettings?.selectedGlyphName;
    },

    // Persist the settings, redraw the canvas and refresh the panel.
    changed() {
      store.persist();
      this.redraw();
    },

    redraw() {
      editor.canvasController?.requestUpdate();
      editor.sceneController?.snapping?.invalidate();
      this.panel?.refreshStatus();
    },

    toggleGlyph() {
      const glyphName = this.selectedGlyphName();
      if (!glyphName) {
        return undefined;
      }
      const enabled = store.toggleGlyph(glyphName);
      this.changed();
      return enabled;
    },
  };

  const panel = new ControlGridPanel(plugin);
  plugin.panel = panel;
  editor.addSidebarPanel(panel, "right");

  // Older editors have no snapping: the grid works without it.
  const layerSettings = editor.visualizationLayersSettings?.model;
  editor.sceneController?.snapping?.addProvider((info) =>
    layerSettings?.[LAYER_IDENTIFIER] === false ? null : getSnapLines(info)
  );

  const actionExecutor = editor.actionExecutor;
  if (actionExecutor) {
    actionExecutor.registerAction(
      "action.control-grid.toggle-glyph",
      {
        topic: "0020-action-topics.menu.view",
        titleKey: "action.control-grid.toggle-glyph",
        defaultShortCuts: [{ baseKey: "g", commandKey: true, shiftKey: true }],
      },
      () => plugin.toggleGlyph(),
      null,
      () => translate("Control grid: show/hide on the selected glyph")
    );
  } else {
    console.warn(
      "[Control Grid] editor.actionExecutor is not available; " +
        "the plugin actions will not be registered."
    );
  }

  editor.__controlGrid = plugin;
  return plugin;
}
