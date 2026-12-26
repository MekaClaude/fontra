import * as html from "@fontra/core/html-utils.js";
import Panel from "./panel.js";
import { STATUS_PANEL } from "./studio-layout.js";

// The status bar as a card: the options of the current tool, and what the keys do.
// The studio moves the elements in and out, see placeStatusBar() in studio.js. They
// stay in the document, outside of the shadow root, to look the same in both places.
export default class ToolHintsPanel extends Panel {
  identifier = STATUS_PANEL;
  iconPath = "/images/panel-tool-hints.svg";

  getContentElement() {
    return html.createDomElement("slot");
  }
}

customElements.define("panel-tool-hints", ToolHintsPanel);
