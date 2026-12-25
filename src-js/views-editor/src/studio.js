import { applicationSettingsController } from "@fontra/core/application-settings.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { MenuItemDivider, showMenu } from "@fontra/web-components/menu-panel.js";
import { askString } from "@fontra/web-components/modal-dialog.js";
import { FontMap } from "./font-map.js";
import { StudioHintLine } from "./studio-hint-line.js";
import { StudioInfoBox } from "./studio-info-box.js";
import {
  adoptPanel,
  applyWorkspace,
  arrangePanel,
  BUILTIN_WORKSPACES,
  customWorkspaceKey,
  deleteWorkspace,
  dockPanel,
  explodePanels,
  findPanel,
  floatPanel,
  getComfortableWidth,
  getToolsPlaceAtPoint,
  hidePanel,
  isFloating,
  isPanelShown,
  keepInView,
  movePanel,
  parseStudioState,
  saveWorkspace,
  setPanelOpen,
  showPanel,
  SIDES,
  snapRect,
  stepPanel,
  STATE_VERSION,
  STUDIO_STORAGE_KEY,
  TOOLS_PLACES,
} from "./studio-layout.js";
import { StudioMasters } from "./studio-masters.js";
import { StudioPanelList } from "./studio-panel-list.js";
import { StudioToolBar } from "./studio-tool-bar.js";

const DRAG_THRESHOLD = 5; // pixels
const TAB_DRAG_MARGIN = 60; // a tab stays among the tabs until it is this far away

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
// can be dragged around. A panel that is dropped on the canvas floats there, in a
// little window of its own. An arrangement can be saved as a workspace.
export class Studio {
  constructor(editorController) {
    this.editorController = editorController;
    const storedState = localStorage.getItem(STUDIO_STORAGE_KEY);
    this.state = parseStudioState(storedState);
    if (!storedState?.includes(`"version":${STATE_VERSION}`)) {
      // This layout has room for all tools. From now on it is the user's choice.
      applicationSettingsController.model.showAllTools = true;
    }
    this.panels = new Map(); // identifier -> see addPanel()
    this.isStarted = false;

    document.documentElement.classList.add("studio-layout");

    this.stacks = {};
    this.rails = {};
    for (const side of SIDES) {
      this.stacks[side] = html.div({ class: "studio-stack" });
      document.querySelector(`.sidebar-container.${side}`).append(this.stacks[side]);
      this.rails[side] = document.querySelector(`.tab-overlay-container.${side}`);
      this.rails[side].append(this.makeArrangeButton());
      const gutter = document.querySelector(
        `.sidebar-container.${side} .sidebar-resize-gutter`
      );
      gutter.title = translate("studio.resize-side");
      gutter.addEventListener("dblclick", () => this.toggleSideWidth(side));
    }
    this.parking = html.div({ hidden: true });
    document.querySelector(".editor-container").append(this.parking);

    this.floatingLayer = html.div({
      id: "studio-floating-panels",
      class: "cleanable-overlay",
    });
    document.querySelector(".editor-container").append(this.floatingLayer);
    window.addEventListener("resize", () => this.placeFloatingPanels());

    this.dropMarker = html.div({ class: "studio-drop-marker" });
    this.dropOutline = html.div({ class: "studio-drop-outline" });
  }

  get layout() {
    return this.state.current;
  }

  // To be called when the scene, the tools and the core panels exist. Panels do
  // not hear that they are open before this.
  start() {
    const toolbar = document.querySelector("#studio-toolbar");
    this.toolsOverlay = document.querySelector("#tools-draggable");

    this.workspaceBar = html.div({
      class: "studio-workspaces",
      role: "group",
      ariaLabel: translate("studio.workspace"),
    });
    this.toolsSlots = {
      top: html.div(),
      bottom: document.querySelector("#studio-bottom-tools"),
      left: document.querySelector("#studio-tools"),
    };
    for (const slot of Object.values(this.toolsSlots)) {
      slot.classList.add("studio-tools-slot");
    }
    this.toolsOverlay.prepend(this.makeToolsGrip());
    this.masters = new StudioMasters(this.editorController);
    toolbar.append(this.workspaceBar, this.toolsSlots.top, this.masters.element);

    this.panelList = new StudioPanelList(this);
    this.toolBar = new StudioToolBar(this.editorController);
    this.hintLine = new StudioHintLine(this.editorController);
    this.infoBox = new StudioInfoBox(this.editorController);

    // The setting that the classic layout has for this
    applicationSettingsController.addKeyListener("toolsMenuPosition", (event) => {
      if ((this.layout.toolsPlace === "bottom") !== (event.newValue === "bottom")) {
        this.setLayout({ ...this.layout, toolsPlace: event.newValue });
      }
    });
    this.fontMap = new FontMap(this.editorController);
    this.fontMap.onToggle = () => {
      this.updateWorkspaceBar();
      this.hintLine.requestUpdate();
    };
    this.isStarted = true;
    this.update();
  }

  makeArrangeButton() {
    const label = translate("studio.arrange-panels");
    const button = html.button(
      {
        type: "button",
        class: "studio-arrange-button",
        title: label,
        ariaLabel: label,
        onclick: () => this.panelList.open(button),
      },
      [
        html.createDomElement("inline-svg", {
          src: "/phosphor-icons/sliders-horizontal.svg",
        }),
      ]
    );
    return button;
  }

  placeTools() {
    const { toolsPlace } = this.layout;
    const slot = this.toolsSlots[toolsPlace];
    if (this.toolsOverlay.parentElement !== slot) {
      slot.append(this.toolsOverlay);
    }
    this.toolsSlots.bottom.hidden = toolsPlace !== "bottom";
    this.toolsSlots.left.hidden = toolsPlace !== "left";
    applicationSettingsController.model.toolsMenuPosition =
      toolsPlace === "bottom" ? "bottom" : "top";

    // With a column of tools, their options float at the top of the canvas
    const { element } = this.toolBar;
    const isDocked = toolsPlace !== "left";
    const optionsParent = isDocked
      ? this.hintLine.element
      : document.querySelector(".main-overlay-container");
    if (element.parentElement !== optionsParent) {
      optionsParent.prepend(element);
    }
  }

  // The handle to drag the tools to the top, the bottom or the left side
  makeToolsGrip() {
    const label = translate("studio.move-tools");
    const grip = html.div({ class: "studio-tools-grip", title: label }, ["⠿"]);
    grip.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      let place = null;
      grip.setPointerCapture(event.pointerId);
      document.documentElement.classList.add("studio-dragging");
      grip.onpointermove = ({ clientX: x, clientY: y }) => {
        const { innerWidth: width, innerHeight: height } = window;
        place = getToolsPlaceAtPoint({ x, y }, { width, height });
        this.showDropOutline(this.getToolsOutline(place));
      };
      const finish = () => {
        grip.onpointermove = grip.onpointerup = grip.onlostpointercapture = null;
        window.removeEventListener("keydown", cancel, { capture: true });
        this.showDropOutline(null);
        document.documentElement.classList.remove("studio-dragging");
      };
      const cancel = (event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          finish();
        }
      };
      window.addEventListener("keydown", cancel, { capture: true });
      grip.onpointerup = () => {
        finish();
        if (place) {
          this.setLayout({ ...this.layout, toolsPlace: place });
        }
      };
      grip.onlostpointercapture = finish;
    });
    return grip;
  }

  getToolsOutline(place) {
    const { y, height } = this.floatingArea;
    const { innerWidth } = window;
    return {
      top: { x: innerWidth * 0.2, y: y - 44, width: innerWidth * 0.6, height: 44 },
      bottom: {
        x: innerWidth * 0.2,
        y: y + height - 54,
        width: innerWidth * 0.6,
        height: 44,
      },
      left: { x: 0, y, width: 44, height },
    }[place];
  }

  updateWorkspaceBar() {
    const workspaces = [
      ...Object.keys(BUILTIN_WORKSPACES),
      ...Object.keys(this.state.custom).map(customWorkspaceKey),
    ];
    const label = translate("studio.workspace-options");
    const explodeLabel = translate(
      this.hasFloatingPanels ? "studio.dock-all" : "studio.explode"
    );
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
      ),
      html.button(
        {
          type: "button",
          class: "studio-explode-button",
          title: explodeLabel,
          ariaLabel: explodeLabel,
          ariaPressed: `${this.hasFloatingPanels}`,
          onclick: () => this.toggleExploded(),
        },
        [html.createDomElement("inline-svg", { src: "/images/studio-explode.svg" })]
      ),
      html.button(
        {
          type: "button",
          class: "studio-font-map-button",
          title: translate("font-map.title"),
          ariaPressed: `${this.fontMap.isOpen}`,
          onclick: () => this.fontMap.toggle(),
        },
        [
          html.createDomElement("inline-svg", { src: "/images/studio-font-map.svg" }),
          html.span({}, [translate("font-map.button")]),
        ]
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
      html.span({ class: "studio-panel-title", title }, [title]),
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
    // Some plug-ins give their tab a proper title only after adding their panel
    new MutationObserver(() => this.updatePanelTitle(identifier)).observe(tab, {
      attributeFilter: ["title"],
    });
    this.makeFloatable(section, identifier);
    this.setLayout(this.layout);
  }

  updatePanelTitle(identifier) {
    const item = this.panels.get(identifier);
    const { title } = item.tab;
    if (!title || title === item.title) {
      return;
    }
    item.title = title;
    item.section.setAttribute("aria-label", title);
    const [titleElement, optionsButton, closeButton] = item.section.querySelectorAll(
      ".studio-panel-header > :is(.studio-panel-title, button)"
    );
    titleElement.textContent = titleElement.title = title;
    optionsButton.setAttribute("aria-label", translate("studio.panel-options", title));
    closeButton.setAttribute("aria-label", translate("studio.close-panel", title));
    this.panelList.update();
  }

  // The panels of a side that exist, in order
  getPanelsOnSide(side) {
    return this.layout[side].filter(
      (identifier) =>
        this.panels.has(identifier) && isPanelShown(this.layout, identifier)
    );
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
    if (open) {
      layout = showPanel(layout, identifier, this.panels.get(identifier).side);
    }
    this.setLayout(setPanelOpen(layout, identifier, open), focus && identifier);
    if (open) {
      this.bringToFront(identifier);
      this.panels.get(identifier).section.scrollIntoView({ block: "nearest" });
    }
    return open;
  }

  // Turn a panel and its tab on or off
  setShown(identifier, onOff) {
    this.setLayout(
      onOff
        ? showPanel(this.layout, identifier, this.panels.get(identifier).side)
        : hidePanel(this.layout, identifier)
    );
  }

  arrange(identifier, side, beforeIdentifier) {
    this.setLayout(arrangePanel(this.layout, identifier, side, beforeIdentifier));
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
      const docked = identifiers.filter((id) => !isFloating(this.layout, id));
      placeInOrder(
        this.stacks[side],
        docked.map((identifier) => this.panels.get(identifier).section)
      );
      const anyOpen = docked.some((id) => this.layout.open.includes(id));
      document
        .querySelector(`.sidebar-container.${side}`)
        .classList.toggle("visible", anyOpen);
      this.rails[side]
        .querySelector(".sidebar-shadow-box")
        .classList.toggle("visible", anyOpen);
    }

    for (const [identifier, item] of this.panels) {
      const isHidden = !isPanelShown(this.layout, identifier);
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

    this.placeFloatingPanels();

    // Tell the panels only when everything is in place, as they may measure
    // themselves to see if they are visible
    for (const [panel, isOpen, focus] of toggled) {
      panel.toggle?.(isOpen, focus);
    }

    this.placeTools();
    this.updateWorkspaceBar();
    this.panelList.update();
    this.toolBar.visible = this.layout.toolOptions;
    this.hintLine.visible = this.layout.hints;
    this.infoBox.visible = this.layout.infoBox;
  }

  // Floating panels

  get hasFloatingPanels() {
    return [...this.panels.keys()].some(
      (identifier) => isFloating(this.layout, identifier) && this.isOpen(identifier)
    );
  }

  // The part of the window between the bars, where panels can float
  get floatingArea() {
    const { top, bottom } = document
      .querySelector(".main-container")
      .getBoundingClientRect();
    return { x: 0, y: top, width: window.innerWidth, height: bottom - top };
  }

  // The tools at the bottom float over the canvas. A panel can be next to them,
  // but not behind them.
  keepPanelInView(rect) {
    const area = this.floatingArea;
    const inView = keepInView(rect, area);
    const tools = this.toolsSlots.bottom.getBoundingClientRect();
    if (
      !tools.width ||
      inView.x >= tools.right ||
      inView.x + inView.width <= tools.left
    ) {
      return inView;
    }
    return keepInView(rect, { ...area, height: tools.top - area.y });
  }

  placeFloatingPanels() {
    for (const [identifier, { section }] of this.panels) {
      const isHidden = !isPanelShown(this.layout, identifier);
      const rect = !isHidden && this.layout.floating[identifier];
      section.classList.toggle("floating", !!rect);
      if (!rect) {
        section.removeAttribute("style");
        continue;
      }
      if (section.parentElement !== this.floatingLayer) {
        this.floatingLayer.append(section);
        this.bringToFront(identifier);
      }
      // While the interface is hidden, the area is the whole window: that is no
      // reason to move anything
      const { x, y, height } = this.keepPanelInView(rect);
      section.style.left = `${Math.round(x)}px`;
      section.style.top = `${Math.round(y)}px`;
      section.style.width = `${rect.width}px`;
      section.style.height = height ? `${height}px` : "";
    }
  }

  bringToFront(identifier) {
    const { section } = this.panels.get(identifier);
    if (section.parentElement === this.floatingLayer) {
      this._topIndex = (this._topIndex ?? 0) + 1;
      section.style.zIndex = this._topIndex;
    }
  }

  makeFloatable(section, identifier) {
    section.addEventListener("pointerdown", () => this.bringToFront(identifier), {
      capture: true,
    });
    const grip = html.div({ class: "studio-resize-grip" });
    grip.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      const start = section.getBoundingClientRect();
      let rect = null;
      grip.setPointerCapture(event.pointerId);
      grip.onpointermove = (moveEvent) => {
        rect = {
          x: start.x,
          y: start.y,
          width: start.width + moveEvent.clientX - event.clientX,
          height: start.height + moveEvent.clientY - event.clientY,
        };
        // Goes through the layout to get the minimum size
        rect = floatPanel(this.layout, identifier, rect).floating[identifier];
        section.style.width = `${rect.width}px`;
        section.style.height = `${rect.height}px`;
      };
      grip.onlostpointercapture = () => {
        grip.onpointermove = grip.onlostpointercapture = null;
        if (rect) {
          this.setLayout(floatPanel(this.layout, identifier, rect));
        }
      };
    });
    section.append(grip);
  }

  // Where a docked panel goes when it is taken out without being dragged
  getDetachedRect(identifier) {
    const { section, side } = this.panels.get(identifier);
    const area = this.floatingArea;
    const width = this.getPanelWidth(identifier);
    const step = 24 * (Object.keys(this.layout.floating).length % 8);
    const top = section.getBoundingClientRect().top || area.y;
    const place = findPanel(this.layout, identifier) ?? side;
    return {
      x: place === "left" ? width + 120 + step : area.width - 2 * width - 120 - step,
      y: Math.max(area.y + 60 + step, Math.min(top, area.y + area.height / 2)),
      width,
      height: this.getPanelHeight(identifier),
    };
  }

  // A docked panel has to do with the width of its side. Once it is taken out, it
  // gets the width that its content asks for.
  getPanelWidth(identifier) {
    const { section } = this.panels.get(identifier);
    const width = section.offsetWidth;
    return isFloating(this.layout, identifier) && width
      ? width
      : Math.max(width, getComfortableWidth(identifier));
  }

  // Double-click on the edge of a side: make it wide enough for the panels that are
  // open there, or go back to the normal width when it is that wide already.
  toggleSideWidth(side) {
    const sidebar = this.editorController.sidebars.find((s) => s.identifier === side);
    const isOpenOnSide = (identifier) =>
      this.isOpen(identifier) && !isFloating(this.layout, identifier);
    const wanted = Math.max(
      ...this.getPanelsOnSide(side).filter(isOpenOnSide).map(getComfortableWidth)
    );
    const available = document.querySelector(".main-container").offsetWidth;
    const current = this.stacks[side].offsetWidth;
    // Leave at least half of the canvas
    const width = Math.round(Math.min(wanted, current + available / 2));
    if (width > current + 4) {
      sidebar.applyWidth(width, true);
    } else {
      sidebar.resetWidth();
    }
  }

  // Panels that show a list fill the height they get, so they need one
  getPanelHeight(identifier) {
    const { section } = this.panels.get(identifier);
    return Math.min(section.offsetHeight || 360, this.floatingArea.height * 0.6);
  }

  detach(identifier) {
    const rect = this.getDetachedRect(identifier);
    this.setLayout(
      setPanelOpen(floatPanel(this.layout, identifier, rect), identifier, true)
    );
  }

  // Take all open panels out of their stacks, or put all of them back
  toggleExploded() {
    let { layout } = this;
    if (this.hasFloatingPanels) {
      this.setLayout({ ...layout, floating: {} });
      return;
    }
    const panels = SIDES.flatMap((side) =>
      this.getPanelsOnSide(side)
        .filter((identifier) => this.isOpen(identifier))
        .map((identifier) => ({
          identifier,
          side,
          width: this.getPanelWidth(identifier),
          height: this.getPanelHeight(identifier),
        }))
    );
    // Leave room for the panel tabs at both sides
    const tabsWidth = this.rails.left.offsetWidth;
    const area = this.floatingArea;
    area.x += tabsWidth;
    area.width -= 2 * tabsWidth;
    for (const [identifier, rect] of Object.entries(explodePanels(panels, area))) {
      layout = floatPanel(layout, identifier, rect);
    }
    this.setLayout(layout);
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
        title: translate(this.hasFloatingPanels ? "studio.dock-all" : "studio.explode"),
        callback: () => this.toggleExploded(),
      },
      {
        title: translate("studio.arrange-panels"),
        callback: () => this.panelList.open(this.workspaceBar.lastElementChild),
      },
      {
        title: translate("studio.all-tools"),
        checked: !!applicationSettingsController.model.showAllTools,
        callback: () => {
          const { model } = applicationSettingsController;
          model.showAllTools = !model.showAllTools;
        },
      },
      {
        title: translate("studio.tools-place"),
        getItems: () =>
          TOOLS_PLACES.map((toolsPlace) => ({
            title: translate(`studio.tools-place.${toolsPlace}`),
            checked: this.layout.toolsPlace === toolsPlace,
            callback: () => this.setLayout({ ...this.layout, toolsPlace }),
          })),
      },
      ...[
        ["toolOptions", "studio.tool-options"],
        ["hints", "studio.hints"],
        ["infoBox", "studio.info-box"],
      ].map(([key, titleKey]) => ({
        title: translate(titleKey),
        checked: this.layout[key],
        callback: () => this.setLayout({ ...this.layout, [key]: !this.layout[key] }),
      })),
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
      isFloating(this.layout, identifier)
        ? {
            title: translate("studio.dock"),
            callback: () => this.setLayout(dockPanel(this.layout, identifier)),
          }
        : {
            title: translate("studio.detach"),
            callback: () => this.detach(identifier),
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
        callback: () => this.setShown(identifier, false),
      },
      {
        title: translate("studio.arrange-panels"),
        callback: () => this.panelList.open(this.rails[side].lastElementChild),
      },
    ];
  }

  // Dragging

  makeDraggable(element, identifier) {
    element.addEventListener("dblclick", (event) => {
      if (isFloating(this.layout, identifier) && !event.target.closest("button")) {
        this.setLayout(dockPanel(this.layout, identifier));
      }
    });
    element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button")) {
        return;
      }
      const start = { x: event.clientX, y: event.clientY };
      const { section } = this.panels.get(identifier);
      const sectionRect = section.getBoundingClientRect();
      const isHeader = section.contains(element);
      const isMovingWindow = isHeader && isFloating(this.layout, identifier);
      const size = this.layout.floating[identifier] ?? {
        width: this.getPanelWidth(identifier),
        height: this.getPanelHeight(identifier),
      };
      // The place in the panel that sticks to the pointer
      const grab = isHeader
        ? { x: start.x - sectionRect.x, y: start.y - sectionRect.y }
        : { x: 40, y: 16 };
      const cleanup = new AbortController();
      const options = { signal: cleanup.signal };
      let isDragging = false;
      let target = null;
      let rect = null;
      let others = [];

      const finish = () => {
        cleanup.abort();
        this.dropMarker.remove();
        this.dropOutline.remove();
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
            element.classList.toggle("studio-dragged", !isMovingWindow);
            others = this.getOpenFloatingRects(identifier);
          }
          target = this.findDropTarget(
            event.clientX,
            event.clientY,
            isHeader ? 0 : TAB_DRAG_MARGIN
          );
          rect = {
            x: event.clientX - grab.x,
            y: event.clientY - grab.y,
            width: size.width,
            height: size.height,
          };
          if (!event.altKey) {
            rect = {
              ...snapRect(
                { ...rect, height: size.height ?? sectionRect.height },
                others
              ),
              height: size.height,
            };
          }
          rect = this.keepPanelInView(rect);
          this.showDropMarker(target);
          if (isMovingWindow) {
            section.style.left = `${Math.round(rect.x)}px`;
            section.style.top = `${Math.round(rect.y)}px`;
          } else {
            this.showDropOutline(target ? null : rect);
          }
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
              movePanel(
                dockPanel(this.layout, identifier),
                identifier,
                target.side,
                target.beforeIdentifier
              )
            );
          } else {
            this.setLayout(
              setPanelOpen(floatPanel(this.layout, identifier, rect), identifier, true)
            );
            this.bringToFront(identifier);
          }
        },
        options
      );
      const cancel = () => {
        finish();
        this.placeFloatingPanels();
      };
      window.addEventListener("pointercancel", cancel, options);
      window.addEventListener(
        "keydown",
        (event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            cancel();
          }
        },
        { ...options, capture: true }
      );
    });
  }

  getOpenFloatingRects(exceptIdentifier) {
    return [...this.panels]
      .filter(
        ([identifier]) =>
          identifier !== exceptIdentifier &&
          isFloating(this.layout, identifier) &&
          this.isOpen(identifier)
      )
      .map(([, { section }]) => section.getBoundingClientRect());
  }

  showDropOutline(rect) {
    if (!rect) {
      this.dropOutline.remove();
      return;
    }
    if (!this.dropOutline.isConnected) {
      this.floatingLayer.append(this.dropOutline);
    }
    this.dropOutline.style.left = `${Math.round(rect.x)}px`;
    this.dropOutline.style.top = `${Math.round(rect.y)}px`;
    this.dropOutline.style.width = `${rect.width}px`;
    this.dropOutline.style.height = `${rect.height ?? 200}px`;
  }

  // Near an edge of the window or over a stack, the panel is docked there. Over
  // the canvas there is no target, and the panel floats.
  findDropTarget(x, y, margin = 0) {
    for (const side of SIDES) {
      const stackRect = this.stacks[side].getBoundingClientRect();
      const railRect = this.rails[side].getBoundingClientRect();
      const overStack =
        x >= stackRect.left && x <= stackRect.right && stackRect.width > 0;
      const overRail =
        side === "left"
          ? x >= railRect.left && x <= railRect.right + margin
          : x >= railRect.left - margin && x <= railRect.right;
      if (!overStack && !overRail) {
        continue;
      }
      const kind = overStack ? "section" : "tab";
      const elements = this.getPanelsOnSide(side)
        .filter(
          (identifier) =>
            kind === "tab" ||
            (this.isOpen(identifier) && !isFloating(this.layout, identifier))
        )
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
