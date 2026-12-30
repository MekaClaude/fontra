// Sketch to Release: an editor plug-in for Fontra.
//
// The Type Design School teaches the subject. This plug-in is the workflow
// next to it: twelve stages that carry one real font from a sketch to a
// release, with checks that read the font that is open.
//
// Loaded by Fontra from plugin.json: init(editor, pluginPath). Plain
// JavaScript on the objects the editor gives: no import from Fontra's own
// modules.

import { PANEL_ID, SketchToReleasePanel, registerPanelClass } from "./panel.js";
import { translate } from "./texts.js";

export function init(editor, pluginPath) {
  registerPanelClass();
  const panel = new SketchToReleasePanel(editor, pluginPath);
  editor.addSidebarPanel(panel, "right");
  const tab = document.querySelector(`.sidebar-tab[data-sidebar-name="${PANEL_ID}"]`);
  if (tab) {
    tab.title = translate("Sketch to Release");
  }
}
