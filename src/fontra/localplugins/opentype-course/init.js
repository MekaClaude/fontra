// OpenType Features: an editor plug-in for Fontra.
//
// A course about OpenType features, next to the font they are for. Lessons
// with live examples, exercises that are compiled and checked, a reference,
// and a page about the open font.
//
// Loaded by Fontra from plugin.json: init(editor, pluginPath, internals).

import { OpenTypeCoursePanel, PANEL_ID, registerPanelClass } from "./panel.js";
import { translate } from "./texts.js";

export function init(editor, pluginPath, internals) {
  registerPanelClass();
  const panel = new OpenTypeCoursePanel(editor, pluginPath, internals?.core);
  editor.addSidebarPanel(panel, "right");
  const tab = document.querySelector(`.sidebar-tab[data-sidebar-name="${PANEL_ID}"]`);
  if (tab) {
    tab.title = translate("OpenType Features");
  }
}
