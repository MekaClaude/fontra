import { getShortCutRepresentationFromActionIdentifier } from "@fontra/core/actions.js";
import * as html from "@fontra/core/html-utils.js";

const OPEN_DELAY = 100; // don't flash when the pointer only passes by
const CLOSE_DELAY = 250; // time to go from the button to the flyout
const LONG_PRESS_DELAY = 500; // touch screens can't hover
const GAP = 6;
const WINDOW_MARGIN = 8;

// The tools that share a button in the toolbar. They open next to that button when the
// pointer is over it, with a long press, or with the arrow keys.
//
// getTools(group): the tools to offer, as {identifier, title, icon, isSelected}
// selectTool(identifier): called when the user picks one
export class ToolFlyout {
  constructor({ getTools, selectTool, focusCanvas }) {
    this.getTools = getTools;
    this.selectTool = selectTool;
    this.focusCanvas = focusCanvas;
    this.group = null;
    this.element = html.div({ id: "tool-flyout", role: "menu", hidden: true });
    this.element.addEventListener("pointerenter", () => clearTimeout(this._timer));
    this.element.addEventListener("pointerleave", (event) => this.pointerLeft(event));
    this.element.addEventListener("contextmenu", (event) => event.preventDefault());
    this.element.addEventListener("keydown", (event) => this.handleKeyDown(event));
    document.body.append(this.element);

    // Anything else that the user does puts it away
    window.addEventListener(
      "pointerdown",
      (event) => {
        if (!this.contains(event.target)) {
          this.close();
        }
      },
      { capture: true }
    );
    window.addEventListener(
      "keydown",
      (event) => {
        if (this.element.contains(document.activeElement)) {
          return; // see handleKeyDown()
        }
        if (this.isOpen && event.key === "Escape") {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
        this.close();
      },
      { capture: true }
    );
    window.addEventListener("resize", () => this.close());
    window.addEventListener("blur", () => this.close());
  }

  get isOpen() {
    return !this.element.hidden;
  }

  contains(target) {
    return this.element.contains(target) || !!this.group?.contains(target);
  }

  addGroup(group) {
    group.ariaHasPopup = "menu";
    group.ariaExpanded = "false";
    group.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "touch" && !event.buttons) {
        clearTimeout(this._timer);
        // Going from one group to the next needs no patience
        this._timer = setTimeout(() => this.open(group), this.isOpen ? 0 : OPEN_DELAY);
      }
    });
    group.addEventListener("pointerleave", (event) => this.pointerLeft(event));
    group.addEventListener("pointerdown", (event) => {
      if (event.button === 0 && !this.isOpen) {
        clearTimeout(this._timer);
        this._timer = setTimeout(() => this.open(group), LONG_PRESS_DELAY);
      }
    });
    group.addEventListener("pointerup", (event) => {
      if (event.pointerType === "touch") {
        clearTimeout(this._timer);
      }
    });
    group.addEventListener("keydown", (event) => {
      if (event.key.startsWith("Arrow")) {
        event.preventDefault();
        event.stopPropagation();
        this.open(group, true);
      }
    });
  }

  open(group, takeFocus = false) {
    clearTimeout(this._timer);
    const tools = this.getTools(group);
    if (tools.length < 2 || !group.isConnected) {
      this.close();
      return;
    }
    if (this.group !== group) {
      this.close();
    }
    this.group = group;
    group.ariaExpanded = "true";
    this.element.replaceChildren(...tools.map((tool) => this.makeItem(tool)));
    this.element.hidden = false;
    this.place();
    if (takeFocus) {
      const { children } = this.element;
      const index = tools.findIndex(({ isSelected }) => isSelected);
      children[Math.max(index, 0)].focus();
    }
  }

  pointerLeft(event) {
    // A finger that is lifted also leaves. The flyout stays open then, until the user
    // picks a tool or touches something else.
    if (event.pointerType === "touch") {
      if (!this.isOpen) {
        clearTimeout(this._timer);
      }
      return;
    }
    this.closeSoon();
  }

  closeSoon() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.close(), CLOSE_DELAY);
  }

  close() {
    clearTimeout(this._timer);
    if (this.group) {
      this.group.ariaExpanded = "false";
      this.group = null;
    }
    this.element.hidden = true;
  }

  makeItem({ identifier, title, icon, isSelected }) {
    const item = html.button(
      {
        type: "button",
        class: "tool-flyout-item",
        role: "menuitemradio",
        ariaChecked: `${isSelected}`,
        onclick: () => {
          this.close();
          this.selectTool(identifier);
          this.focusCanvas();
        },
      },
      [
        icon,
        html.span({}, [title]),
        html.span({ class: "tool-flyout-shortcut" }, [
          getShortCutRepresentationFromActionIdentifier(`actions.tools.${identifier}`),
        ]),
      ]
    );
    item.dataset.flyoutTool = identifier;
    return item;
  }

  // Away from the edge that the toolbar is at: to the right of a column of tools,
  // else above or below the button
  place() {
    const { style } = this.element;
    style.left = style.top = "0";
    const button = this.group.getBoundingClientRect();
    const { width, height } = this.element.getBoundingClientRect();
    let left, top;
    if (this.group.closest("#studio-tools")) {
      left = button.right + GAP;
      top = button.top;
    } else {
      left = button.left + (button.width - width) / 2;
      const isLow = button.top + button.height / 2 > window.innerHeight / 2;
      top = isLow ? button.top - GAP - height : button.bottom + GAP;
    }
    const fit = (value, size, available) =>
      Math.max(WINDOW_MARGIN, Math.min(value, available - size - WINDOW_MARGIN));
    style.left = `${fit(left, width, window.innerWidth)}px`;
    style.top = `${fit(top, height, window.innerHeight)}px`;
  }

  handleKeyDown(event) {
    const items = [...this.element.children];
    const index = items.indexOf(document.activeElement);
    const targets = {
      ArrowDown: (index + 1) % items.length,
      ArrowRight: (index + 1) % items.length,
      ArrowUp: (index + items.length - 1) % items.length,
      ArrowLeft: (index + items.length - 1) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    // Enter and the space bar click the button
    event.stopPropagation();
    if (event.key in targets) {
      event.preventDefault();
      items[targets[event.key]].focus();
    } else if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      const { group } = this;
      this.close();
      group.focus();
    }
  }
}
