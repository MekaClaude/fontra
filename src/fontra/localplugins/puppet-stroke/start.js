// Puppet Stroke plugin entry point: registers the canvas layer, the
// pointer overlay, the sidebar panel, and the mode-toggle action.
//
// POC scope (see docs/puppet-stroke-handwritten-report.md §8, Phase 0):
// click-click spine dots with per-dot width, live rebuilt outline,
// Bake into the glyph, localStorage persistence. No skeletonisation of
// pen outlines, no variable-master baking, no OpenType generation yet.

import * as store from "./puppet-store.js";
import { registerLayer } from "./puppet-layer.js";
import { PuppetOverlay } from "./puppet-overlay.js";
import PuppetStrokePanel from "./puppet-panel.js";

export function registerPlugin(editor, pluginPath) {
  if (editor.__puppetStroke) {
    return editor.__puppetStroke;
  }

  store.setProject(editor.projectIdentifier || "default");
  registerLayer(editor);
  const overlay = new PuppetOverlay(editor);

  const plugin = {
    editor,
    overlay,
    panel: null,
    state: store.state,
    store, // exposed for automation/debugging (the panel uses it via import)

    setMode(onOff) {
      store.state.mode = !!onOff;
      overlay.setMode(store.state.mode);
      this.refreshStatus();
      editor.canvasController?.requestUpdate?.();
    },

    toggleMode() {
      this.setMode(!store.state.mode);
    },

    newStroke(glyphName) {
      if (!glyphName) return;
      const strokes = store.strokesFor(store.state.projectId, glyphName);
      strokes.push({
        capStart: store.state.defaultCap,
        capEnd: store.state.defaultCap,
        points: [],
      });
      store.schedulePersist(store.state.projectId);
      editor.canvasController?.requestUpdate?.();
      this.refreshStatus();
    },

    refreshStatus() {
      this.panel?.refreshStatus?.();
    },
  };

  const panel = new PuppetStrokePanel(plugin);
  plugin.panel = panel;
  editor.addSidebarPanel(panel, "right");

  const actionExecutor = editor.actionExecutor;
  if (actionExecutor?.registerAction) {
    actionExecutor.registerAction(
      "action.puppet-stroke.toggle-mode",
      {
        topic: "action-topics.menu.view",
        titleKey: "action.puppet-stroke.toggle-mode",
        defaultShortCuts: [{ baseKey: "p" }],
      },
      () => plugin.toggleMode(),
      null,
      () => "Puppet Stroke: toggle puppet mode"
    );
  }

  editor.__puppetStroke = plugin;
  plugin.refreshStatus();
  return plugin;
}
