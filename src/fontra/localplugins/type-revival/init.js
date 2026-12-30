// Type Revival: an editor plug-in for Fontra.
//
// A course about bringing an old typeface back as a digital font, with a light
// table for scanned pages and a file for the notes that belong to the font.
//
// Loaded by Fontra from plugin.json: init(editor, pluginPath, internals).

import { PANEL_ID, TITLE, TypeRevivalPanel, registerPanelClass } from "./panel.js";

export function init(editor, pluginPath, internals) {
  registerPanelClass();
  const panel = new TypeRevivalPanel(editor, pluginPath, internals?.core);
  editor.addSidebarPanel(panel, "right");
  const tab = document.querySelector(`.sidebar-tab[data-sidebar-name="${PANEL_ID}"]`);
  if (tab) {
    tab.title = panel.tr(TITLE);
  }
}
