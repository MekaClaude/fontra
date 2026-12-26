import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { clamp, hyphenatedToLabel } from "@fontra/core/utils.ts";
import { isStudioEnabled } from "./studio.js";

// Plug-ins by others that come with the application, drawn like our own icons
const PANEL_ICONS = {
  "umarks": "/images/panel-marks.svg",
  "fontra-tutorials": "/images/panel-tutorials.svg",
};

export const MIN_SIDEBAR_WIDTH = 252;
export const MAX_SIDEBAR_WIDTH = 720;

export class Sidebar {
  constructor(identifier) {
    this.identifier = identifier;
    this.container = null;
    this.panelIdentifiers = [];
  }

  addPanel(panelElement, origin = "core") {
    if (!this.container) {
      throw new Error("Sidebar needs to be attached to a container element.");
    }

    this.panelIdentifiers.push(panelElement.identifier);

    const sidebarContainer = this.container.querySelector(
      `.sidebar-container.${this.identifier}`
    );

    const panelContent = html.div(
      {
        "class": "sidebar-content",
        "data-sidebarName": panelElement.identifier,
      },
      [panelElement]
    );

    sidebarContainer.append(panelContent);

    const tabOverlayContainer = this.container.querySelector(
      `.tab-overlay-container.${this.identifier}`
    );

    let iconElement;
    const ownIcon = PANEL_ICONS[panelElement.identifier];
    if (ownIcon) {
      iconElement = html.createDomElement("inline-svg", { src: ownIcon });
    } else if (panelElement.inlineSVG) {
      iconElement = html.createDomElement("inline-svg");
      iconElement.innerHTML = panelElement.inlineSVG;
    } else if (panelElement.iconPath) {
      iconElement = html.createDomElement("inline-svg", {
        src: panelElement.iconPath,
      });
    } else {
      // A panel without an icon still needs a usable tab.
      iconElement = html.span({ class: "sidebar-tab-fallback-icon" }, [
        (panelElement.identifier || "?")[0].toUpperCase(),
      ]);
    }

    // Separate extension tabs from the core ones so a crowded rail stays
    // legible. The separator is inserted once, before the first extension.
    if (
      origin === "plugin" &&
      !tabOverlayContainer.querySelector(".sidebar-tab-group-separator")
    ) {
      tabOverlayContainer.appendChild(
        html.div({ class: "sidebar-tab-group-separator" })
      );
    }

    tabOverlayContainer.appendChild(
      html.div(
        {
          "class": "sidebar-tab",
          "data-sidebarName": panelElement.identifier,
          "data-origin": origin,
          "title":
            panelElement.name ??
            (() => {
              const key = "sidebar." + panelElement.identifier;
              const translated = translate(key);
              // Fall back to a humanised identifier when no translation exists,
              // so a plugin panel never shows the raw key as its tooltip.
              return translated === key ? panelElement.identifier : translated;
            })(),
        },
        [iconElement]
      )
    );
  }

  toggle(tabName) {
    const container = document.querySelector(`.sidebar-container.${this.identifier}`);
    let toggledTab;
    for (const panelIdentifier of this.panelIdentifiers) {
      const tabElement = document.querySelector(
        `.sidebar-tab[data-sidebar-name="${panelIdentifier}"]`
      );
      const contentElement = document.querySelector(
        `.sidebar-content[data-sidebar-name="${panelIdentifier}"]`
      );
      if (tabName === panelIdentifier) {
        toggledTab = tabElement;
        const isSelected = tabElement.classList.contains("selected");
        tabElement.classList.toggle("selected", !isSelected);
        container.classList.toggle("visible", !isSelected);
        const shadowBox = document.querySelector(
          `.tab-overlay-container.${this.identifier} > .sidebar-shadow-box`
        );
        if (isSelected) {
          container.addEventListener(
            "transitionend",
            () => {
              contentElement.classList.remove("selected");
              shadowBox.classList.remove("visible");
            },
            { once: true }
          );
        } else {
          contentElement.classList.add("selected");
          shadowBox.classList.add("visible");
        }
      } else {
        tabElement.classList.remove("selected");
        contentElement.classList.remove("selected");
      }
    }
    // Keep the selected tab visible when the rail is scrolled.
    toggledTab?.scrollIntoView({ block: "nearest" });
    return toggledTab.classList.contains("selected");
  }

  attach(element) {
    this.container = element;
    this.initResizeGutter();

    if (isStudioEnabled()) {
      return; // The studio decides which panels are open
    }

    if (localStorage.getItem(`fontra-selected-sidebar-${this.identifier}`)) {
      const container = document.querySelector(`.sidebar-container.${this.identifier}`);
      const shadowBox = document.querySelector(
        `.tab-overlay-container.${this.identifier} > .sidebar-shadow-box`
      );
      container.classList.add("visible");
      shadowBox.classList.add("visible");
    }
  }

  applyWidth(width, saveLocalStorage = false) {
    if (width === undefined) {
      return;
    }
    if (saveLocalStorage) {
      localStorage.setItem(`fontra-sidebar-width-${this.identifier}`, width);
    }
    document.documentElement.style.setProperty(
      `--sidebar-content-width-${this.identifier}`,
      `${width}px`
    );
  }

  // Go back to the width from the style sheet
  resetWidth() {
    localStorage.removeItem(`fontra-sidebar-width-${this.identifier}`);
    document.documentElement.style.removeProperty(
      `--sidebar-content-width-${this.identifier}`
    );
  }

  getStoredWidth() {
    const sidebarWidth = localStorage.getItem(
      `fontra-sidebar-width-${this.identifier}`
    );

    if (!sidebarWidth) {
      return;
    }

    return clamp(parseInt(sidebarWidth), MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH);
  }

  getDOMWidth() {
    return parseInt(
      getComputedStyle(document.documentElement)
        .getPropertyValue(`--sidebar-content-width-${this.identifier}`)
        .replace("px", "")
    );
  }

  initResizeGutter() {
    let initialWidth;
    let initialPointerCoordinateX;
    let sidebarResizing;
    let growDirection;
    let width;
    const onPointerMove = (event) => {
      if (sidebarResizing) {
        let cssProperty;
        if (growDirection === "left") {
          width = initialWidth + (initialPointerCoordinateX - event.clientX);
          cssProperty = "--sidebar-content-width-right";
        } else {
          width = initialWidth + (event.clientX - initialPointerCoordinateX);
          cssProperty = "--sidebar-content-width-left";
        }
        width = clamp(width, MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH);
        document.documentElement.style.setProperty(cssProperty, `${width}px`);
      }
    };
    const onPointerUp = () => {
      this.applyWidth(width, true);
      width = undefined; // A click without a move must not bring an old width back
      sidebarResizing.classList.add("animating");
      sidebarResizing = undefined;
      initialWidth = undefined;
      growDirection = undefined;
      initialPointerCoordinateX = undefined;
      document.documentElement.classList.remove("sidebar-resizing");
      document.removeEventListener("pointermove", onPointerMove);
    };
    const gutter = document.querySelector(
      `.sidebar-container.${this.identifier} .sidebar-resize-gutter`
    );
    gutter.addEventListener("pointerdown", (event) => {
      sidebarResizing = gutter.parentElement;
      initialWidth = sidebarResizing.getBoundingClientRect().width;
      initialPointerCoordinateX = event.clientX;
      sidebarResizing.classList.remove("animating");
      growDirection = gutter.dataset.growDirection;
      document.documentElement.classList.add("sidebar-resizing");
      document.addEventListener("pointermove", onPointerMove);
      document.addEventListener("pointerup", onPointerUp, { once: true });
    });
    const sidebarWidth = this.getStoredWidth();
    this.applyWidth(sidebarWidth);
  }
}
