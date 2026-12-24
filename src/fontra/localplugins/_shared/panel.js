// Shared base classes for the plug-in panels.
//
// Plug-ins load via a native dynamic import, so the editor's own Panel
// (`@fontra/...`) cannot be imported. This is the part of it they need.

export class SimpleElement extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._appendStyleLink("/css/shared.css");
    if (this.constructor.styles) {
      this._appendStyle(this.constructor.styles);
    }
  }

  _appendStyle(cssText) {
    const style = document.createElement("style");
    style.textContent = cssText;
    this.shadowRoot.appendChild(style);
  }

  _appendStyleLink(href) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    this.shadowRoot.appendChild(link);
  }
}

export class Panel extends SimpleElement {
  constructor(editorController) {
    super();
    this.editorController = editorController;
    this.fontController = editorController.fontController;
    this.contentElement = this.getContentElement();
    this.shadowRoot.appendChild(this.contentElement);
  }

  getContentElement() {}

  async toggle(on, focus) {}
}

/**
 * Is this the panel the user is looking at? The editor calls `toggle(false)`
 * when a sidebar is closed, but not when another tab replaces the panel, so
 * the state is read from the sidebar itself. A panel that is not in a sidebar
 * counts as shown.
 */
export function isPanelShown(panel) {
  const container = panel.parentElement;
  return !container?.classList || container.classList.contains("selected");
}
