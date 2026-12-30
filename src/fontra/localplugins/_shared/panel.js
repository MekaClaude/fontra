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

/** Show a panel of the sidebar. toggleSidebar() closes one that is already open. */
export function showSidebarPanel(editor, panelId) {
  const tab = document.querySelector(`.sidebar-tab[data-sidebar-name="${panelId}"]`);
  if (!tab?.classList.contains("selected")) {
    editor.toggleSidebar(panelId, true);
  }
}

/** Open another page of the app, such as "fontinfo", for the same font. */
export function openPage(editor, name, hash = "") {
  const url = new URL(globalThis.location);
  url.pathname = url.pathname.replace(/\/[^/]+\.html$/, `/${name}.html`);
  url.hash = hash;
  globalThis.open(url.toString(), `fontra.${name}.${editor.projectIdentifier || "font"}`);
}

/** Set the text, and zoom out to all of it once it has been laid out. */
export function showText(editor, text) {
  const { sceneSettings, sceneSettingsController } = editor.sceneController;
  if (sceneSettings.text === text) {
    editor.zoomFit?.();
    return;
  }
  const zoom = () => {
    sceneSettingsController.removeKeyListener("positionedLines", zoom);
    editor.zoomFit?.();
  };
  sceneSettings.selectedGlyph = null;
  sceneSettingsController.addKeyListener("positionedLines", zoom);
  sceneSettings.text = text;
}

/** A measurement for people: at most one decimal, and a dash for nothing. */
export function formatNumber(value) {
  if (value == null || !Number.isFinite(value)) {
    return "—";
  }
  const rounded = Math.round(value * 10) / 10;
  return String(rounded);
}
