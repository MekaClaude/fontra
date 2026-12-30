// Variable Components: an editor plug-in for Fontra.
//
// A course and a workshop about one technique: draw a single stroke with
// axes of its own, and build letters by placing it again and again with
// different settings.
//
// Loaded by Fontra from plugin.json: init(editor, pluginPath, internals).

import { PANEL_ID, VariableComponentsPanel, registerPanelClass } from "./panel.js";
import { translate } from "./texts.js";

export function init(editor, pluginPath, internals) {
  registerPanelClass();
  const panel = new VariableComponentsPanel(editor, pluginPath, internals?.core);
  editor.addSidebarPanel(panel, "right");
  const tab = document.querySelector(`.sidebar-tab[data-sidebar-name="${PANEL_ID}"]`);
  if (tab) {
    tab.title = translate("Variable Components");
  }
}
