import * as html from "@fontra/core/html-utils.js";
import Panel from "./panel.js";
import { STATUS_PANEL } from "./studio-layout.js";

// The status bar as a card: the options of the current tool, and what the keys do.
// The studio moves the elements in and out, see placeStatusBar() in studio.js. They
// stay in the document, outside of the shadow root, to look the same in both places.
export default class ToolHintsPanel extends Panel {
  identifier = STATUS_PANEL;
  inlineSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"><rect x="24" y="64" width="208" height="128" rx="12"/><path d="M60 104h8M100 104h8M140 104h8M188 104h8M60 152h8M188 152h8M100 152h56"/></svg>`;

  getContentElement() {
    return html.createDomElement("slot");
  }
}

customElements.define("panel-tool-hints", ToolHintsPanel);
