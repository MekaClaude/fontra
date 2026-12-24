import { applicationSettingsController } from "@fontra/core/application-settings.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { MenuItemDivider, showMenu } from "@fontra/web-components/menu-panel.js";
import { askString } from "@fontra/web-components/modal-dialog.js";
import { StudioInfoBox } from "./studio-info-box.js";
import {
  adoptPanel,
  applyWorkspace,
  BUILTIN_WORKSPACES,
  customWorkspaceKey,
  deleteWorkspace,
  findPanel,
  hidePanel,
  movePanel,
  parseStudioState,
  saveWorkspace,
  setPanelOpen,
  SIDES,
  stepPanel,
  STUDIO_STORAGE_KEY,
} from "./studio-layout.js";
import { StudioMasters } from "./studio-masters.js";

const DRAG_THRESHOLD = 5; // pixels

export const isStudioEnabled = () =>
  applicationSettingsController.model.editorLayout !== "classic";

export async function setStudioEnabled(onOff) {
  const settingChanged = applicationSettingsController.waitForKeyChange("editorLayout");
  applicationSettingsController.model.editorLayout = onOff ? "studio" : "classic";
  // The two layouts build the page differently, so start over. The view itself
  // (text, location, selection) is in the URL and comes back.
  await settingChanged; // by now it is in the local storage
  window.location.reload();
}

// The studio arranges the sidebar panels in two stacks in which several panels
// can be open at once, next to Fontra's own icon tabs. Tabs and panel headers
// can be dragged around, and an arrangement can be saved as a workspace.
export class Studio {
  constructor(editorController) {
    this.editorController = editorController;
    this.state = parseStudioState(localStorage.getItem(STUDIO_STORAGE_KEY));
    this.panels = new Map(); // identifier -> see addPanel()
    this.isStarted = false;

    document.documentElement.classList.add("studio-layout");

    this.stacks = {};
    this.rails = {};
    for (const side of SIDES) {
      this.stacks[side] = html.div({ class: "studio-stack" });
      document.querySelector(`.sidebar-container.${side}`).append(this.stacks[side]);
      this.rails[side] = document.querySelector(`.tab-overlay-container.${side}`);
    }
    this.parking = html.div({ hidden: true });
    document.querySelector(".editor-container").append(this.parking);

    this.dropMarker = html.div({ class: "studio-drop-marker" });
  }

  get layout() {
    return this.state.current;
  }

  // To be called when the scene, the tools and the core panels exist. Panels do
  // not hear that they are open before this.
  start() {
    const toolbar = document.querySelector("#studio-toolbar");
    this.toolsOverlay = document.querySelector("#tools-draggable");
    this.toolsOverlayHome = this.toolsOverlay.parentElement;

    this.workspaceBar = html.div({
      class: "studio-workspaces",
      role: "group",
      ariaLabel: translate("studio.workspace"),
    });
    this.topToolsSlot = html.div({ class: "studio-tools-slot" });
    this.sideToolsSlot = document.querySelector("#studio-tools");
    this.sideToolsSlot.classList.add("studio-tools-slot");
    this.masters = new StudioMasters(this.editorController);
    toolbar.append(this.workspaceBar, this.topToolsSlot, this.masters.element);

    this.infoBox = new StudioInfoBox(this.editorController);

    applicationSettingsController.addKeyListener("toolsMenuPosition", () =>
      this.placeTools()
    );
    this.isStarted = true;
    this.update();
  }

  placeTools() {
    const atBottom = applicationSettingsController.model.toolsMenuPosition === "bottom";
    const slot = atBottom
      ? this.toolsOverlayHome
      : this.layout.toolsOnTop
        ? this.topToolsSlot
        : this.sideToolsSlot;
    if (this.toolsOverlay.parentElement !== slot) {
      slot.append(this.toolsOverlay);
    }
    this.sideToolsSlot.hidden = slot !== this.sideToolsSlot;
  }

  updateWorkspaceBar() {
    const workspaces = [
      ...Object.keys(BUILTIN_WORKSPACES),
      ...Object.keys(this.state.custom).map(customWorkspaceKey),
    ];
    const label = translate("studio.workspace-options");
    this.workspaceBar.replaceChildren(
      ...workspaces.map((workspace) =>
        html.button(
          {
            type: "button",
            ariaPressed: `${workspace === this.state.workspace}`,
            onclick: () => this.setState(applyWorkspace(this.state, workspace)),
          },
          [this.getWorkspaceTitle(workspace)]
        )
      ),
      html.button(
        {
          type: "button",
          title: label,
          ariaLabel: label,
          ariaHasPopup: "menu",
          onclick: (event) => {
            const { left, bottom } = event.currentTarget.getBoundingClientRect();
            showMenu(this.getMenuItems(), { x: left, y: bottom + 2 });
          },
        },
        ["⋯"]
      )
    );
  }

  addPanel(panel, side) {
    const { identifier } = panel;
    const tab = document.querySelector(
      `.sidebar-tab[data-sidebar-name="${identifier}"]`
    );
    const content = document.querySelector(
      `.sidebar-content[data-sidebar-name="${identifier}"]`
    );
    const title = tab.title;

    const header = html.div({ class: "studio-panel-header" }, [
      tab.firstElementChild.cloneNode(true),
      html.span({ class: "studio-panel-title" }, [title]),
      html.button(
        {
          type: "button",
          ariaLabel: translate("studio.panel-options", title),
          onclick: (event) => {
            const { left, bottom } = event.currentTarget.getBoundingClientRect();
            showMenu(this.getPanelMenuItems(identifier), { x: left, y: bottom });
          },
        },
        ["⋯"]
      ),
      html.button(
        {
          type: "button",
          ariaLabel: translate("studio.close-panel", title),
          onclick: () => this.setOpen(identifier, false),
        },
        ["×"]
      ),
    ]);
    const section = html.section({ class: "studio-panel", ariaLabel: title }, [
      header,
      content,
    ]);
    section.dataset.panel = identifier;

    for (const element of [tab, header]) {
      element.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        showMenu(this.getPanelMenuItems(identifier), {
          x: event.clientX,
          y: event.clientY,
        });
      });
      this.makeDraggable(element, identifier);
    }

    this.panels.set(identifier, { tab, section, panel, title, side, isOpen: false });
    this.setLayout(this.layout);
  }

  // The panels of a side that exist, in order
  getPanelsOnSide(side) {
    return this.layout[side].filter((identifier) => this.panels.has(identifier));
  }

  isOpen(identifier) {
    return !!this.panels.get(identifier)?.isOpen;
  }

  // Toggle a panel, making it visible first if need be. Returns whether the
  // panel is now open.
  toggle(identifier, focus = false) {
    return this.setOpen(identifier, !this.isOpen(identifier), focus);
  }

  setOpen(identifier, open, focus = false) {
    if (!this.panels.has(identifier)) {
      return false;
    }
    let layout = this.layout;
    if (open && findPanel(layout, identifier) === "hidden") {
      layout = movePanel(layout, identifier, "right");
    }
    this.setLayout(setPanelOpen(layout, identifier, open), focus && identifier);
    if (open) {
      this.panels.get(identifier).section.scrollIntoView({ block: "nearest" });
    }
    return open;
  }

  setLayout(layout, focusIdentifier = null) {
    this.setState({ ...this.state, current: layout }, focusIdentifier);
  }

  setState(state, focusIdentifier = null) {
    let { current } = state;
    for (const [identifier, { side }] of this.panels) {
      current = adoptPanel(current, identifier, side);
    }
    this.state = { ...state, current };
    localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(this.state));
    this.update(focusIdentifier);
  }

  update(focusIdentifier = null) {
    if (!this.isStarted) {
      return;
    }
    const toggled = [];
    for (const side of SIDES) {
      const identifiers = this.getPanelsOnSide(side);
      placeInOrder(
        this.rails[side],
        identifiers.map((identifier) => this.panels.get(identifier).tab)
      );
      placeInOrder(
        this.stacks[side],
        identifiers.map((identifier) => this.panels.get(identifier).section)
      );
      const anyOpen = identifiers.some((id) => this.layout.open.includes(id));
      document
        .querySelector(`.sidebar-container.${side}`)
        .classList.toggle("visible", anyOpen);
      this.rails[side]
        .querySelector(".sidebar-shadow-box")
        .classList.toggle("visible", anyOpen);
    }

    for (const [identifier, item] of this.panels) {
      const isHidden = !SIDES.includes(findPanel(this.layout, identifier));
      if (isHidden && item.section.parentElement !== this.parking) {
        this.parking.append(item.tab, item.section);
      }
      const isOpen = !isHidden && this.layout.open.includes(identifier);
      item.tab.classList.toggle("selected", isOpen);
      item.section.classList.toggle("open", isOpen);
      item.section
        .querySelector(".sidebar-content")
        .classList.toggle("selected", isOpen);
      if (item.isOpen !== isOpen) {
        item.isOpen = isOpen;
        toggled.push([item.panel, isOpen, identifier === focusIdentifier]);
      }
    }

    // Tell the panels only when everything is in place, as they may measure
    // themselves to see if they are visible
    for (const [panel, isOpen, focus] of toggled) {
      panel.toggle?.(isOpen, focus);
    }

    this.placeTools();
    this.updateWorkspaceBar();
    this.infoBox.visible = this.layout.infoBox;
  }

  // Workspaces

  getWorkspaceTitle(workspace = this.state.workspace) {
    if (workspace?.startsWith("custom:")) {
      return workspace.slice(7);
    }
    return translate(
      Object.hasOwn(BUILTIN_WORKSPACES, workspace ?? "")
        ? `studio.workspace.${workspace}`
        : "studio.workspace"
    );
  }

  async saveWorkspaceAs() {
    const name = (await askString(translate("studio.save-workspace.title")))?.trim();
    if (name) {
      this.setState(saveWorkspace(this.state, name));
    }
  }

  getMenuItems() {
    const { workspace } = this.state;
    const customNames = Object.keys(this.state.custom);
    const workspaceItem = (key) => ({
      title: this.getWorkspaceTitle(key),
      checked: key === workspace,
      callback: () => this.setState(applyWorkspace(this.state, key)),
    });
    const customName = customNames.find(
      (name) => customWorkspaceKey(name) === workspace
    );

    const items = [
      ...Object.keys(BUILTIN_WORKSPACES).map(workspaceItem),
      MenuItemDivider,
    ];
    if (customNames.length) {
      items.push(
        ...customNames.map((name) => workspaceItem(customWorkspaceKey(name))),
        MenuItemDivider
      );
    }
    items.push({
      title: translate("studio.save-workspace"),
      callback: () => this.saveWorkspaceAs(),
    });
    if (customName !== undefined) {
      items.push(
        {
          title: translate("studio.update-workspace", customName),
          callback: () => this.setState(saveWorkspace(this.state, customName)),
        },
        {
          title: translate("studio.delete-workspace", customName),
          callback: () => this.setState(deleteWorkspace(this.state, customName)),
        }
      );
    }
    if (workspace) {
      items.push({
        title: translate("studio.reset-workspace", this.getWorkspaceTitle()),
        callback: () => this.setState(applyWorkspace(this.state, workspace)),
      });
    }
    items.push(
      MenuItemDivider,
      {
        title: translate("studio.panels"),
        getItems: () =>
          [...this.panels].map(([identifier, { title }]) => {
            const isShown = findPanel(this.layout, identifier) !== "hidden";
            return {
              title,
              checked: isShown,
              callback: () =>
                isShown
                  ? this.setLayout(hidePanel(this.layout, identifier))
                  : this.setOpen(identifier, true),
            };
          }),
      },
      {
        title: translate("studio.tools-on-top"),
        checked: this.layout.toolsOnTop,
        callback: () =>
          this.setLayout({ ...this.layout, toolsOnTop: !this.layout.toolsOnTop }),
      },
      {
        title: translate("studio.info-box"),
        checked: this.layout.infoBox,
        callback: () =>
          this.setLayout({ ...this.layout, infoBox: !this.layout.infoBox }),
      },
      MenuItemDivider,
      {
        title: translate("studio.use-classic-layout"),
        callback: () => setStudioEnabled(false),
      }
    );
    return items;
  }

  getPanelMenuItems(identifier) {
    const side = findPanel(this.layout, identifier);
    const identifiers = this.getPanelsOnSide(side);
    const index = identifiers.indexOf(identifier);
    const otherSide = side === "left" ? "right" : "left";
    const isOpen = this.isOpen(identifier);
    const step = (delta) =>
      this.setLayout(stepPanel(this.layout, identifier, delta, identifiers));
    return [
      {
        title: translate(isOpen ? "studio.close" : "studio.open"),
        callback: () => this.setOpen(identifier, !isOpen),
      },
      MenuItemDivider,
      {
        title: translate("studio.move-up"),
        enabled: () => index > 0,
        callback: () => step(-1),
      },
      {
        title: translate("studio.move-down"),
        enabled: () => index < identifiers.length - 1,
        callback: () => step(1),
      },
      {
        title: translate(`studio.move-to-${otherSide}`),
        callback: () => this.setLayout(movePanel(this.layout, identifier, otherSide)),
      },
      MenuItemDivider,
      {
        title: translate("studio.hide-panel"),
        callback: () => this.setLayout(hidePanel(this.layout, identifier)),
      },
    ];
  }

  // Dragging

  makeDraggable(element, identifier) {
    element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button")) {
        return;
      }
      const start = { x: event.clientX, y: event.clientY };
      const cleanup = new AbortController();
      const options = { signal: cleanup.signal };
      let isDragging = false;
      let target = null;

      const finish = () => {
        cleanup.abort();
        this.dropMarker.remove();
        document.documentElement.classList.remove("studio-dragging");
        element.classList.remove("studio-dragged");
      };

      window.addEventListener(
        "pointermove",
        (event) => {
          if (
            !isDragging &&
            Math.hypot(event.clientX - start.x, event.clientY - start.y) <
              DRAG_THRESHOLD
          ) {
            return;
          }
          if (!isDragging) {
            isDragging = true;
            document.documentElement.classList.add("studio-dragging");
            element.classList.add("studio-dragged");
          }
          target = this.findDropTarget(event.clientX, event.clientY);
          this.showDropMarker(target);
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
          // The click that follows a drag must not toggle the panel
          const stopClick = (event) => event.stopImmediatePropagation();
          window.addEventListener("click", stopClick, { capture: true, once: true });
          setTimeout(
            () => window.removeEventListener("click", stopClick, { capture: true }),
            0
          );
          if (target) {
            this.setLayout(
              movePanel(this.layout, identifier, target.side, target.beforeIdentifier)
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
    });
  }

  // Near an edge of the window or over a stack, the panel goes there. Over the
  // canvas there is no target, and the panel stays where it is.
  findDropTarget(x, y) {
    for (const side of SIDES) {
      const stackRect = this.stacks[side].getBoundingClientRect();
      const railRect = this.rails[side].getBoundingClientRect();
      const overStack =
        x >= stackRect.left && x <= stackRect.right && stackRect.width > 0;
      const overRail = x >= railRect.left && x <= railRect.right;
      if (!overStack && !overRail) {
        continue;
      }
      const kind = overStack ? "section" : "tab";
      const elements = this.getPanelsOnSide(side)
        .filter((identifier) => kind === "tab" || this.isOpen(identifier))
        .map((identifier) => [identifier, this.panels.get(identifier)[kind]]);
      const next = elements.find(([, element]) => {
        const rect = element.getBoundingClientRect();
        return y < rect.top + rect.height / 2;
      });
      return {
        side,
        container: overStack ? this.stacks[side] : this.rails[side],
        beforeIdentifier: next?.[0] ?? null,
        beforeElement: next?.[1] ?? null,
      };
    }
    return null;
  }

  showDropMarker(target) {
    if (target) {
      target.container.insertBefore(this.dropMarker, target.beforeElement);
    } else {
      this.dropMarker.remove();
    }
  }
}

// Put `elements` last in `container`, in this order, without touching the ones
// that are already there: moving an element resets its scroll position.
function placeInOrder(container, elements) {
  let next = null;
  for (const element of [...elements].reverse()) {
    if (element.parentElement !== container || element.nextElementSibling !== next) {
      container.insertBefore(element, next);
    }
    next = element;
  }
}
