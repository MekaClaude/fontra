import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { showMenu } from "@fontra/web-components/menu-panel.js";
import { getActiveTab, moveTab, setActiveTab, SIDES } from "./studio-layout.js";

const DRAG_THRESHOLD = 5; // pixels

// The row of tabs at the top of a side. Tabs can be dragged to another place, or to
// the other side.
export class StudioTabs {
  constructor(studio, side) {
    this.studio = studio;
    this.side = side;
    this.list = html.div({
      class: "studio-tab-list",
      role: "tablist",
      ariaLabel: translate(`studio.side.${side}`),
    });
    const addLabel = translate("studio.add-tab");
    this.addButton = html.button(
      {
        type: "button",
        class: "studio-add-tab",
        title: addLabel,
        ariaLabel: addLabel,
        onclick: () => studio.addTab(side),
      },
      ["+"]
    );
    this.element = html.div({ class: "studio-tabs" }, [this.list, this.addButton]);
    this.addModuleButton = html.button(
      {
        type: "button",
        class: "studio-add-module",
        ariaHasPopup: "menu",
        onclick: () => {
          const { left, bottom } = this.addModuleButton.getBoundingClientRect();
          const { id } = getActiveTab(studio.layout, side);
          showMenu(studio.getAddModuleItems(id), { x: left, y: bottom });
        },
      },
      [`+ ${translate("studio.add-module")}`]
    );
    studio.stacks[side].append(this.addModuleButton);
  }

  update() {
    const { studio, side } = this;
    const tabs = studio.layout[side];
    const activeTab = getActiveTab(studio.layout, side);
    const hadFocus = this.list.contains(document.activeElement);
    const signature = JSON.stringify(tabs.map((tab) => [tab.id, tab.name]));
    if (signature !== this._signature) {
      this._signature = signature;
      this.list.replaceChildren(...tabs.map((tab) => this.makeButton(tab)));
    }
    for (const button of this.list.children) {
      const isActive = button.dataset.tab === activeTab?.id;
      button.ariaSelected = `${isActive}`;
      button.tabIndex = isActive ? 0 : -1;
      if (isActive && hadFocus) {
        button.focus();
      }
    }
  }

  getTab(tabId) {
    return this.studio.layout[this.side].find(({ id }) => id === tabId);
  }

  makeButton({ id, name }) {
    const { studio, side } = this;
    const title = studio.getTabTitle({ id, name });
    const button = html.button(
      {
        type: "button",
        role: "tab",
        title,
        onclick: () => studio.setLayout(setActiveTab(studio.layout, id)),
        ondblclick: () => studio.renameTab(this.getTab(id)),
        oncontextmenu: (event) => {
          event.preventDefault();
          showMenu(studio.getTabMenuItems({ ...this.getTab(id), side }), {
            x: event.clientX,
            y: event.clientY,
          });
        },
        onkeydown: (event) => {
          const next = {
            ArrowLeft: button.previousElementSibling,
            ArrowRight: button.nextElementSibling,
          }[event.key];
          if (next) {
            event.preventDefault();
            event.stopPropagation();
            next.click();
          }
        },
      },
      [title]
    );
    button.dataset.tab = id;
    button.addEventListener("pointerdown", (event) => this.startDrag(event, button));
    return button;
  }

  getButton(tabId) {
    return [...this.list.children].find((button) => button.dataset.tab === tabId);
  }

  getButtonAtPoint(x, y) {
    return (
      [...this.list.children].find((button) => {
        const { left, right, top, bottom } = button.getBoundingClientRect();
        return x >= left && x < right && y >= top && y < bottom;
      }) ?? null
    );
  }

  highlight(target) {
    for (const button of this.list.children) {
      button.classList.toggle("drop-target", button === target);
    }
  }

  startDrag(event, button) {
    if (event.button !== 0) {
      return;
    }
    const { studio } = this;
    const start = { x: event.clientX, y: event.clientY };
    const cleanup = new AbortController();
    const options = { signal: cleanup.signal };
    let isDragging = false;
    let target = null;

    const finish = () => {
      cleanup.abort();
      this.marker?.remove();
      studio.showDropOutline(null);
      button.classList.remove("studio-dragged");
      document.documentElement.classList.remove("studio-dragging");
    };
    window.addEventListener(
      "pointermove",
      ({ clientX: x, clientY: y }) => {
        if (!isDragging && Math.hypot(x - start.x, y - start.y) < DRAG_THRESHOLD) {
          return;
        }
        isDragging = true;
        button.classList.add("studio-dragged");
        document.documentElement.classList.add("studio-dragging");
        target = this.findDropTarget(x, y);
        this.marker ??= html.div({ class: "studio-tab-marker" });
        if (target?.list) {
          target.list.insertBefore(this.marker, target.beforeButton);
        } else {
          this.marker.remove();
        }
        studio.showDropOutline(target?.outline);
      },
      options
    );
    window.addEventListener(
      "pointerup",
      () => {
        finish();
        if (!isDragging) {
          return;
        }
        // The click that follows would bring the tab into view, also after moving
        // it nowhere
        const stopClick = (event) => event.stopImmediatePropagation();
        window.addEventListener("click", stopClick, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", stopClick, true), 0);
        if (target) {
          studio.setLayout(
            moveTab(
              studio.layout,
              button.dataset.tab,
              target.side,
              target.beforeButton?.dataset.tab
            )
          );
        }
      },
      options
    );
    window.addEventListener("pointercancel", finish, options);
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          finish();
        }
      },
      { ...options, capture: true }
    );
  }

  // Among the tabs, or anywhere else in that half of the window: last
  findDropTarget(x, y) {
    const { studio } = this;
    const area = studio.floatingArea;
    if (y < area.y || y > area.y + area.height) {
      return null;
    }
    const side = SIDES[x < area.width / 2 ? 0 : 1];
    const { element, list } = studio.tabs[side];
    const { left, right, bottom } = element.getBoundingClientRect();
    if (left < right && x >= left && x <= right && y <= bottom) {
      const beforeButton = [...list.querySelectorAll("[data-tab]")].find((button) => {
        const rect = button.getBoundingClientRect();
        return y < rect.bottom && x < rect.left + rect.width / 2;
      });
      return { side, list, beforeButton: beforeButton ?? null };
    }
    if (side === this.side) {
      return null;
    }
    const width = Math.max(right - left, 60);
    return {
      side,
      outline: { ...area, x: side === "left" ? 0 : area.width - width, width },
    };
  }
}
