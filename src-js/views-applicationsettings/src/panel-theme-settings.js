import * as html from "@fontra/core/html-utils.js";
import { addStyleSheet } from "@fontra/core/html-utils.js";
import { MultiPanelBasePanel } from "@fontra/core/multi-panel.js";
import "@fontra/web-components/appearance-settings.js";

addStyleSheet(`
  .fontra-ui-theme-settings-panel-card {
    max-width: 62em;
    padding: 1.4em;
    background-color: var(--ui-surface-color);
    border-radius: var(--ui-radius-l);
  }
  `);

export class ThemeSettingsPanel extends MultiPanelBasePanel {
  static title = "application-settings.theme-settings.title";
  static id = "theme-settings-panel";

  async setupUI() {
    this.panelElement.replaceChildren(
      html.div({ class: "fontra-ui-theme-settings-panel-card" }, [
        html.createDomElement("appearance-settings"),
      ])
    );
  }
}
