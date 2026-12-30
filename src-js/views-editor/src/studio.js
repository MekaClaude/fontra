import { applicationSettingsController } from "@fontra/core/application-settings.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { MenuItemDivider, showMenu } from "@fontra/web-components/menu-panel.js";
import { askString } from "@fontra/web-components/modal-dialog.js";
import { FontMap } from "./font-map.js";
import {
  getPreviewColors,
  getPreviewColorsMenuItems,
  previewColorsController,
} from "./preview-colors.js";
import { addThemeListener } from "./studio-canvas.js";
import { getToolTitle, StudioBuilder } from "./studio-builder.js";
import { StudioHintLine } from "./studio-hint-line.js";
import { StudioInfoBox } from "./studio-info-box.js";
import { StudioInterfaceSize } from "./studio-interface-size.js";
import {
  addTab,
  adoptPanel,
  WORKSPACE_WIDTHS,
  applyWorkspace,
  BUILTIN_WORKSPACES,
  customWorkspaceKey,
  deleteWorkspace,
  dockPanel,
  explodePanels,
  findTabOfPanel,
  fitLines,
  floatPanel,
  getActiveTab,
  getComfortableWidth,
  getCustomWorkspaceName,
  getToolsPlaceAtPoint,
  getUnusedWorkspaceName,
  hidePanel,
  isFloating,
  isPanelInView,
  isPanelShown,
  isSideVisible,
  keepInView,
  moveAllTabs,
  movePanel,
  moveTab,
  otherSide,
  parseStudioState,
  removeTab,
  renameTab,
  renameWorkspace,
  REQUIRED_TOOL,
  revealPanel,
  saveWorkspace,
  setActiveTab,
  setPanelOpen,
  setSideOpen,
  setToolShown,
  showPanel,
  SIDES,
  snapRect,
  STATE_VERSION,
  STATUS_PANEL,
  stepPanel,
  STUDIO_STORAGE_KEY,
  TOOLS_PLACES,
} from "./studio-layout.js";
import { StudioMasters } from "./studio-masters.js";
import { StudioScreenshot } from "./studio-screenshot.js";
import { StudioTabs } from "./studio-tabs.js";
import { StudioToolBar } from "./studio-tool-bar.js";

const WORKSPACE_ICONS = {
  draw: "tool-pen",
  space: "tool-sidebearing",
  features: "panel-feature-builder",
  learn: "panel-course",
  focus: "studio-focus",
};

const DRAG_THRESHOLD = 5; // pixels
const TOOL_BAR_INSET = 0.6; // rem, the least space at each side of the tools
const EDGE_WIDTH = 60; // where a panel is docked at a side that is closed or empty
const OPEN_TAB_DELAY = 400; // ms, while a panel is dragged over a tab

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

// The studio arranges the sidebar panels as cards in tabs, at both sides of the
// window. A card can be folded, dragged to another place or another tab, or dropped
// on the canvas, where it floats in a little window of its own. Each side can be
// closed. An arrangement, with the choice of tools, can be saved as a workspace.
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
    this.workspaceWidths = {}; // side -> the width that applyWorkspaceWidths() gave it

    document.documentElement.classList.add("studio-layout");

    this.stacks = {};
    this.tabs = {};
    for (const side of SIDES) {
      this.stacks[side] = html.div({ class: "studio-stack" });
      this.tabs[side] = new StudioTabs(this, side);
      const container = document.querySelector(`.sidebar-container.${side}`);
      container.append(
        html.div({ class: "studio-side" }, [this.tabs[side].element, this.stacks[side]])
      );
      const gutter = container.querySelector(".sidebar-resize-gutter");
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
    window.addEventListener("resize", () => {
      this.placeFloatingPanels();
      this.applyWorkspaceWidths(true);
    });

    this.dropMarker = html.div({ class: "studio-drop-marker" });
    this.dropOutline = html.div({ class: "studio-drop-outline" });
  }

  get layout() {
    return this.state.current;
  }

  // To be called when the scene, the tools and the core panels exist. Panels do
  // not hear that they are open before this.
  // In a column of their own, the tools use as many columns as the height asks for
  fitToolColumns() {
    const { left: slot } = this.toolsSlots;
    const tools = slot.querySelector("#edit-tools");
    const tool = tools?.querySelector(".subtool-button, .tool-button:not(.multi-tool)");
    if (!tool?.offsetHeight) {
      return;
    }
    const others = [...this.toolsOverlay.children].filter((item) => item !== tools);
    const gap = parseFloat(getComputedStyle(this.toolsOverlay).rowGap) || 0;
    const height =
      this.toolsOverlay.clientHeight -
      others.reduce((sum, item) => sum + item.offsetHeight + gap, 0) -
      (tools.offsetHeight - tools.clientHeight);
    const rows = Math.max(1, Math.floor(height / tool.offsetHeight));
    slot.style.setProperty("--studio-tool-rows", rows);
  }

  // At the top and at the bottom, the bar is as wide as the tools. If there is no room
  // for that, the tools become smaller, and then they go on several lines of about
  // the same length.
  fitToolBar() {
    const { toolsPlace } = this.layout;
    const slot = this.toolsSlots[toolsPlace];
    const tools = this.toolsOverlay.querySelector("#edit-tools");
    if (toolsPlace === "left" || !tools.offsetWidth) {
      return;
    }
    const isShown = (element) => getComputedStyle(element).display !== "none";
    const buttons = [...tools.children].flatMap((button) =>
      getComputedStyle(button).display === "contents" ? [...button.children] : [button]
    );
    const others = [...this.toolsOverlay.children].filter((item) => item !== tools);
    const canvas = document.querySelector(".main-container");

    const measure = (isCompact) => {
      slot.classList.toggle("studio-compact-tools", isCompact);
      const gap = parseFloat(getComputedStyle(this.toolsOverlay).columnGap) || 0;
      const available =
        getSize(canvas).content -
        2 *
          TOOL_BAR_INSET *
          parseFloat(getComputedStyle(document.documentElement).fontSize) -
        getSize(slot).around -
        getSize(tools).around -
        others.reduce((sum, item) => sum + getSize(item).total + gap, 0);
      const widths = buttons.filter(isShown).map((button) => getSize(button).total);
      return fitLines(widths, available);
    };

    let { lines, width } = measure(false);
    if (lines > 1) {
      ({ lines, width } = measure(true));
    }
    tools.classList.toggle("several-lines", lines > 1);
    // Round up, or the last tool may not fit
    tools.style.setProperty("--studio-tools-width", `${Math.ceil(width) + 1}px`);
  }

  start() {
    // The menus, the workspaces and the masters share one bar
    const topBar = document.querySelector(".top-bar-container");
    this.toolsOverlay = document.querySelector("#tools-draggable");

    this.workspaceBar = html.div({
      class: "studio-workspaces",
      role: "group",
      ariaLabel: translate("studio.workspace"),
    });
    this.toolsSlots = {
      top: document.querySelector("#studio-toolbar"),
      bottom: document.querySelector("#studio-bottom-tools"),
      left: document.querySelector("#studio-tools"),
    };
    for (const slot of Object.values(this.toolsSlots)) {
      slot.classList.add("studio-tools-slot");
      slot.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        showMenu(this.getToolsMenuItems(), { x: event.clientX, y: event.clientY });
      });
    }
    this.toolsOverlay.prepend(this.makeToolsGrip());
    const toolsObserver = new ResizeObserver(() => {
      this.fitToolColumns();
      this.fitToolBar();
    });
    toolsObserver.observe(document.querySelector(".main-container"));
    toolsObserver.observe(this.toolsSlots.left);
    toolsObserver.observe(this.toolsOverlay.querySelector("#edit-tools"));
    this.masters = new StudioMasters(this.editorController);
    this.sideButtons = Object.fromEntries(
      SIDES.map((side) => [side, this.makeSideButton(side)])
    );
    topBar.prepend(this.sideButtons.left);
    topBar.append(this.workspaceBar, this.masters.element, this.sideButtons.right);

    this.builder = new StudioBuilder(this);
    this.toolBar = new StudioToolBar(this.editorController);
    this.hintLine = new StudioHintLine(this.editorController);
    this.hintLine.element.prepend(this.makeStatusGrip(), this.toolBar.element);
    this.screenshot = new StudioScreenshot(this.editorController);
    this.hintLine.actions.append(
      this.makePreviewColorsButton(),
      this.makeScreenshotButton(),
      this.makeReloadButton()
    );
    this.interfaceSize = new StudioInterfaceSize();
    this.hintLine.element.append(this.interfaceSize.element);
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
    this.applyWorkspaceWidths();
  }

  makeSideButton(side) {
    const button = html.button(
      {
        type: "button",
        class: "studio-side-button",
        onclick: () =>
          this.setLayout(
            setSideOpen(this.layout, side, !isSideVisible(this.layout, side))
          ),
      },
      [html.createDomElement("inline-svg", { src: `/images/studio-side-${side}.svg` })]
    );
    return button;
  }

  updateSideButtons() {
    for (const side of SIDES) {
      const isVisible = isSideVisible(this.layout, side);
      const isEmpty = !this.layout[side].length;
      const button = this.sideButtons[side];
      button.ariaPressed = `${isVisible}`;
      button.disabled = isEmpty;
      button.title = button.ariaLabel = translate(
        isEmpty
          ? "studio.side-empty"
          : `studio.${isVisible ? "close" : "open"}-side.${side}`
      );
    }
  }

  // The status bar can be dragged to a tab, like the cards
  makeStatusGrip() {
    const grip = html.div(
      { class: "studio-tools-grip", title: translate("studio.move-status-bar") },
      ["⠿"]
    );
    this.makeDraggable(grip, STATUS_PANEL);
    this.hintLine.element.addEventListener("contextmenu", (event) => {
      if (!isPanelShown(this.layout, STATUS_PANEL)) {
        event.preventDefault();
        showMenu(this.getStatusMenuItems(), { x: event.clientX, y: event.clientY });
      }
    });
    return grip;
  }

  // Shows the colors, and opens a menu to change them
  makePreviewColorsButton() {
    const title = translate("preview-colors.title");
    const button = html.button(
      {
        type: "button",
        class: "studio-preview-colors",
        title: translate("preview-colors.explanation"),
        ariaLabel: title,
        ariaHasPopup: "menu",
        onclick: () => {
          const { left, top } = button.getBoundingClientRect();
          showMenu(getPreviewColorsMenuItems(), { x: left, y: top - 4 });
        },
      },
      [html.span({}, ["A"])]
    );
    const update = () => {
      const { foreground, background } = getPreviewColors();
      button.firstChild.style.color = foreground;
      button.firstChild.style.backgroundColor = background;
    };
    previewColorsController.addListener(update);
    addThemeListener(update);
    update();
    return button;
  }

  makeScreenshotButton() {
    const title = translate("screenshot.take");
    return html.button(
      {
        type: "button",
        class: "studio-screenshot-button",
        title,
        ariaLabel: title,
        onclick: () => this.screenshot.open(),
      },
      [html.createDomElement("inline-svg", { src: "/images/studio-screenshot.svg" })]
    );
  }

  makeReloadButton() {
    const title = translate("studio.reload");
    return html.button(
      {
        type: "button",
        class: "studio-reload-button",
        title,
        ariaLabel: title,
        onclick: () => window.location.reload(),
      },
      [html.createDomElement("inline-svg", { src: "/images/studio-reload.svg" })]
    );
  }

  placeStatusBar() {
    const { hints, toolOptions } = this.layout;
    const isCard = isPanelShown(this.layout, STATUS_PANEL);
    const bar = document.querySelector("#studio-hint-line");
    const parent = isCard ? this.panels.get(STATUS_PANEL)?.panel : bar;
    if (parent && this.hintLine.element.parentElement !== parent) {
      parent.append(this.hintLine.element);
    }
    bar.hidden = isCard || !(hints || toolOptions);
    // A card that shows nothing makes no sense
    this.toolBar.visible = isCard || toolOptions;
    this.hintLine.visible = isCard || hints;
  }

  getStatusMenuItems() {
    return [
      {
        title: translate("studio.status-bar-to-tab"),
        callback: () => this.setOpen(STATUS_PANEL, true),
      },
      ...this.getBarMenuItems(),
    ];
  }

  getBarMenuItems() {
    return [
      ["toolOptions", "studio.tool-options"],
      ["hints", "studio.hints"],
    ].map(([key, titleKey]) => ({
      title: translate(titleKey),
      checked: this.layout[key],
      callback: () => this.setLayout({ ...this.layout, [key]: !this.layout[key] }),
    }));
  }

  placeTools() {
    const { toolsPlace } = this.layout;
    const slot = this.toolsSlots[toolsPlace];
    if (this.toolsOverlay.parentElement !== slot) {
      slot.append(this.toolsOverlay);
    }
    for (const [place, slot] of Object.entries(this.toolsSlots)) {
      slot.hidden = place !== toolsPlace;
    }
    applicationSettingsController.model.toolsMenuPosition =
      toolsPlace === "bottom" ? "bottom" : "top";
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
      top: { x: innerWidth * 0.2, y: y + 10, width: innerWidth * 0.6, height: 44 },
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
      html.div(
        { class: "studio-workspace-group" },
        workspaces.map((workspace) =>
          html.button(
            {
              type: "button",
              ariaPressed: `${workspace === this.state.workspace}`,
              onclick: () => this.chooseWorkspace(workspace),
              oncontextmenu: (event) => {
                event.preventDefault();
                const name = getCustomWorkspaceName(workspace);
                if (name !== undefined) {
                  const { left, bottom } = event.currentTarget.getBoundingClientRect();
                  showMenu(this.getSavedWorkspaceMenuItems(name), {
                    x: left,
                    y: bottom + 2,
                  });
                }
              },
            },
            [
              html.createDomElement("inline-svg", {
                src: `/images/${WORKSPACE_ICONS[workspace] ?? "studio-workspace"}.svg`,
              }),
              this.getWorkspaceTitle(workspace),
            ]
          )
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
          class: "studio-build-button",
          title: translate("studio.build"),
          ariaLabel: translate("studio.build"),
          onclick: () => this.builder.open(),
        },
        [html.createDomElement("inline-svg", { src: "/images/studio-build.svg" })]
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

    // The tab of the classic layout is the icon of the card. Tutorials and other
    // panels look for it to open a panel, or to see if it is open.
    const header = html.div({ class: "studio-panel-header" }, [
      tab,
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
          class: "studio-fold-button",
          ariaLabel: title,
          onclick: () => this.toggleFolded(identifier),
        },
        [
          html.createDomElement("inline-svg", {
            src: "/tabler-icons/chevron-right.svg",
          }),
        ]
      ),
      html.button(
        {
          type: "button",
          class: "studio-dock-button",
          title: translate("studio.dock"),
          ariaLabel: translate("studio.dock-panel", title),
          onclick: () => this.setLayout(dockPanel(this.layout, identifier)),
        },
        ["×"]
      ),
    ]);
    header.addEventListener("click", (event) => {
      if (!event.target.closest("button, .sidebar-tab")) {
        this.toggleFolded(identifier);
      }
    });
    const section = html.section({ class: "studio-panel", ariaLabel: title }, [
      header,
      content,
    ]);
    section.dataset.panel = identifier;
    this.parking.append(section);

    header.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      showMenu(this.getPanelMenuItems(identifier), {
        x: event.clientX,
        y: event.clientY,
      });
    });
    this.makeDraggable(header, identifier);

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
    const [titleElement, optionsButton, foldButton, dockButton] =
      item.section.querySelectorAll(
        ".studio-panel-header > :is(.studio-panel-title, button)"
      );
    titleElement.textContent = titleElement.title = title;
    optionsButton.setAttribute("aria-label", translate("studio.panel-options", title));
    foldButton.setAttribute("aria-label", title);
    dockButton.setAttribute("aria-label", translate("studio.dock-panel", title));
  }

  // The panels of a tab that exist, in order
  getPanelsInTab(tab) {
    return tab?.panels.filter((identifier) => this.panels.has(identifier)) ?? [];
  }

  // The cards that can be seen at a side
  getCardsAtSide(side) {
    return isSideVisible(this.layout, side)
      ? this.getPanelsInTab(getActiveTab(this.layout, side)).filter(
          (identifier) => !isFloating(this.layout, identifier)
        )
      : [];
  }

  // Whether the contents of a panel can be seen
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
    const { side } = this.panels.get(identifier);
    this.setLayout(
      open
        ? revealPanel(this.layout, identifier, side)
        : setPanelOpen(this.layout, identifier, false),
      focus && identifier
    );
    if (open) {
      this.bringToFront(identifier);
      this.panels.get(identifier).section.scrollIntoView({ block: "nearest" });
    }
    return open;
  }

  toggleFolded(identifier) {
    this.setOpen(identifier, !this.layout.open.includes(identifier));
  }

  // The part of the interface that leads to a panel: its icon, or if that is out of
  // sight, the tab it is in, or the button that opens that side.
  getWayToPanel(identifier) {
    const place = findTabOfPanel(this.layout, identifier);
    if (!place) {
      return this.workspaceBar.querySelector(".studio-build-button");
    }
    if (isPanelInView(this.layout, identifier)) {
      return this.panels.get(identifier)?.tab;
    }
    return isSideVisible(this.layout, place.side)
      ? this.tabs[place.side].getButton(place.tab.id)
      : this.sideButtons[place.side];
  }

  getTabTitle({ id, name }) {
    if (name) {
      return name;
    }
    const key = `studio.tab.${id.split(":")[0]}`;
    const title = translate(key);
    return title === key ? translate("studio.tab.tab") : title;
  }

  async renameTab(tab) {
    const name = await askString(translate("studio.tab-name"), this.getTabTitle(tab));
    if (name?.trim()) {
      this.setLayout(renameTab(this.layout, tab.id, name));
    }
  }

  async addTab(side) {
    const name = await askString(translate("studio.tab-name"));
    if (name?.trim()) {
      this.setLayout(addTab(this.layout, side, name.trim()).layout);
    }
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
      placeInOrder(
        this.stacks[side],
        this.layout[side]
          .flatMap((tab) => this.getPanelsInTab(tab))
          .filter((identifier) => !isFloating(this.layout, identifier))
          .map((identifier) => this.panels.get(identifier).section)
      );
      document
        .querySelector(`.sidebar-container.${side}`)
        .classList.toggle("visible", isSideVisible(this.layout, side));
      this.tabs[side].update();
    }

    for (const [identifier, item] of this.panels) {
      if (
        !isPanelShown(this.layout, identifier) &&
        item.section.parentElement !== this.parking
      ) {
        this.parking.append(item.section);
      }
      const isInView = isPanelInView(this.layout, identifier);
      const isOpen = isInView && this.layout.open.includes(identifier);
      item.section.hidden = !isInView;
      item.tab.classList.toggle("selected", isOpen);
      item.section.classList.toggle("open", isOpen);
      item.section.querySelector(".studio-fold-button").ariaExpanded = `${isOpen}`;
      item.section
        .querySelector(".sidebar-content")
        .classList.toggle("selected", isOpen);
      if (item.isOpen !== isOpen) {
        item.isOpen = isOpen;
        toggled.push([item.panel, isOpen, identifier === focusIdentifier]);
      }
    }

    this.placeTools(); // first, as the panels stay clear of the tools
    this.placeFloatingPanels();

    // Tell the panels only when everything is in place, as they may measure
    // themselves to see if they are visible
    for (const [panel, isOpen, focus] of toggled) {
      panel.toggle?.(isOpen, focus);
    }

    this.placeStatusBar();
    this.editorController.setHiddenTools(this.layout.hiddenTools);
    this.fitToolBar();
    this.updateWorkspaceBar();
    this.updateSideButtons();
    this.infoBox.visible = this.layout.infoBox;
  }

  // Floating panels

  get hasFloatingPanels() {
    return [...this.panels.keys()].some(
      (identifier) =>
        isFloating(this.layout, identifier) && isPanelShown(this.layout, identifier)
    );
  }

  // The part of the window between the bars, where panels can float
  get floatingArea() {
    const { top, bottom } = document
      .querySelector(".main-container")
      .getBoundingClientRect();
    return { x: 0, y: top, width: window.innerWidth, height: bottom - top };
  }

  // The tools float over the canvas, unless they have a column of their own
  get floatingTools() {
    const { toolsPlace } = this.layout;
    const rect =
      toolsPlace !== "left" && this.toolsSlots[toolsPlace].getBoundingClientRect();
    return rect?.width ? { place: toolsPlace, rect } : null;
  }

  // A panel can be next to the floating tools, but not behind them
  keepPanelInView(rect) {
    const area = this.floatingArea;
    const inView = keepInView(rect, area);
    const tools = this.floatingTools;
    if (
      !tools ||
      inView.x >= tools.rect.right ||
      inView.x + inView.width <= tools.rect.left
    ) {
      return inView;
    }
    const { top, bottom } = tools.rect;
    return keepInView(
      rect,
      tools.place === "top"
        ? { ...area, y: bottom, height: area.y + area.height - bottom }
        : { ...area, height: top - area.y }
    );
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
      section.style.height = height && this.isOpen(identifier) ? `${height}px` : "";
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
    const { section } = this.panels.get(identifier);
    const area = this.floatingArea;
    const width = this.getPanelWidth(identifier);
    const step = 24 * (Object.keys(this.layout.floating).length % 8);
    const top = section.getBoundingClientRect().top || area.y;
    const { side } = findTabOfPanel(this.layout, identifier) ?? { side: "right" };
    return {
      x: side === "left" ? width + 120 + step : area.width - 2 * width - 120 - step,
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
    const wanted = Math.max(
      ...this.getCardsAtSide(side)
        .filter((identifier) => this.isOpen(identifier))
        .map(getComfortableWidth)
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

  chooseWorkspace(workspace) {
    this.setState(applyWorkspace(this.state, workspace));
    this.applyWorkspaceWidths();
  }

  // A workspace can ask for wider sides. The width that the user gave them comes back
  // in the other workspaces.
  applyWorkspaceWidths(onlyUnchanged = false) {
    const wanted = WORKSPACE_WIDTHS[this.state.workspace] ?? {};
    const mostly = document.querySelector(".editor-container").offsetWidth * 0.28;
    for (const sidebar of this.editorController.sidebars) {
      const side = sidebar.identifier;
      if (
        onlyUnchanged &&
        (!wanted[side] || sidebar.getDOMWidth() !== this.workspaceWidths[side])
      ) {
        continue; // Another workspace, or the user dragged the edge
      }
      const stored = sidebar.getStoredWidth();
      const em = parseFloat(getComputedStyle(this.stacks[side]).fontSize);
      const width = Math.round(Math.min((wanted[side] ?? 0) * em, mostly));
      if (stored) {
        sidebar.applyWidth(Math.max(stored, width));
      } else {
        sidebar.resetWidth();
        if (width > sidebar.getDOMWidth() * em) {
          sidebar.applyWidth(width);
        }
      }
      this.workspaceWidths[side] = sidebar.getDOMWidth();
    }
  }

  // Panels that show a list fill the height they get, so they need one
  getPanelHeight(identifier) {
    if (identifier === STATUS_PANEL) {
      return null; // what it says changes with the tool
    }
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
      this.getCardsAtSide(side)
        .filter((identifier) => this.isOpen(identifier))
        .map((identifier) => ({
          identifier,
          side,
          width: this.getPanelWidth(identifier),
          height: this.getPanelHeight(identifier) ?? 200,
        }))
    );
    // Leave the sides alone, where the tabs are
    const area = this.floatingArea;
    const { left, right } = document
      .querySelector(".main-container")
      .getBoundingClientRect();
    area.x = left;
    area.width = right - left;
    for (const [identifier, rect] of Object.entries(explodePanels(panels, area))) {
      layout = floatPanel(layout, identifier, rect);
    }
    this.setLayout(layout);
  }

  // Workspaces

  getWorkspaceTitle(workspace = this.state.workspace) {
    return (
      getCustomWorkspaceName(workspace) ??
      translate(
        Object.hasOwn(BUILTIN_WORKSPACES, workspace ?? "")
          ? `studio.workspace.${workspace}`
          : "studio.workspace"
      )
    );
  }

  // The name of the current workspace, if the user made it
  get savedWorkspaceName() {
    const name = getCustomWorkspaceName(this.state.workspace);
    return Object.hasOwn(this.state.custom, name ?? "") ? name : undefined;
  }

  async saveWorkspaceAs() {
    const name = (await askString(translate("studio.save-workspace.title")))?.trim();
    if (name) {
      this.setState(
        saveWorkspace(this.state, getUnusedWorkspaceName(this.state, name))
      );
    }
  }

  async renameWorkspace(name) {
    const newName = (
      await askString(translate("studio.rename-workspace.title"), name)
    )?.trim();
    if (newName && newName !== name) {
      this.setState(
        renameWorkspace(this.state, name, getUnusedWorkspaceName(this.state, newName))
      );
    }
  }

  getSavedWorkspaceMenuItems(name) {
    return [
      {
        title: translate("studio.rename-workspace", name),
        callback: () => this.renameWorkspace(name),
      },
      {
        title: translate("studio.delete-workspace", name),
        callback: () => this.setState(deleteWorkspace(this.state, name)),
      },
    ];
  }

  getMenuItems() {
    const { workspace } = this.state;
    const customNames = Object.keys(this.state.custom);
    const workspaceItem = (key) => ({
      title: this.getWorkspaceTitle(key),
      checked: key === workspace,
      callback: () => this.chooseWorkspace(key),
    });
    const customName = this.savedWorkspaceName;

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
        ...this.getSavedWorkspaceMenuItems(customName)
      );
    }
    if (workspace) {
      items.push({
        title: translate("studio.reset-workspace", this.getWorkspaceTitle()),
        callback: () => this.chooseWorkspace(workspace),
      });
    }
    items.push(
      MenuItemDivider,
      {
        title: translate(this.hasFloatingPanels ? "studio.dock-all" : "studio.explode"),
        callback: () => this.toggleExploded(),
      },
      ...SIDES.map((side) => ({
        title: translate(`studio.all-to-${side}`),
        enabled: () => this.layout[otherSide(side)].length > 0,
        callback: () => this.setLayout(moveAllTabs(this.layout, side)),
      })),
      {
        title: translate("studio.build"),
        callback: () => this.builder.open(),
      },
      this.getAllToolsMenuItem(),
      {
        title: translate("studio.tools-place"),
        getItems: () => this.getToolsPlaceMenuItems(),
      },
      ...this.getBarMenuItems(),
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

  getAllToolsMenuItem() {
    const { model } = applicationSettingsController;
    return {
      title: translate("studio.all-tools"),
      checked: !!model.showAllTools,
      callback: () => {
        model.showAllTools = !model.showAllTools;
      },
    };
  }

  getToolsPlaceMenuItems() {
    return TOOLS_PLACES.map((toolsPlace) => ({
      title: translate(`studio.tools-place.${toolsPlace}`),
      checked: this.layout.toolsPlace === toolsPlace,
      callback: () => this.setLayout({ ...this.layout, toolsPlace }),
    }));
  }

  // The settings of the toolbar itself
  getToolsMenuItems() {
    return [
      ...this.getToolsPlaceMenuItems(),
      MenuItemDivider,
      this.getAllToolsMenuItem(),
      {
        title: translate("studio.choose-tools"),
        getItems: () =>
          this.builder.tools.map((tool) => {
            const { identifier } = tool;
            const isShown = !this.layout.hiddenTools.includes(identifier);
            return {
              title: getToolTitle(tool),
              checked: isShown,
              enabled: () => identifier !== REQUIRED_TOOL,
              callback: () =>
                this.setLayout(setToolShown(this.layout, identifier, !isShown)),
            };
          }),
      },
    ];
  }

  getPanelMenuItems(identifier) {
    const { tab } = findTabOfPanel(this.layout, identifier);
    const identifiers = this.getPanelsInTab(tab);
    const index = identifiers.indexOf(identifier);
    const step = (delta) =>
      this.setLayout(stepPanel(this.layout, identifier, delta, identifiers));
    const isUnfolded = this.layout.open.includes(identifier);
    return [
      {
        title: translate(isUnfolded ? "studio.fold" : "studio.unfold"),
        callback: () => this.toggleFolded(identifier),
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
        title: translate("studio.move-to-tab"),
        getItems: () =>
          SIDES.flatMap((side) => this.layout[side]).map((other) => ({
            title: this.getTabTitle(other),
            checked: other === tab,
            callback: () => {
              const layout = movePanel(
                dockPanel(this.layout, identifier),
                identifier,
                other.id
              );
              this.setLayout(setActiveTab(layout, other.id));
            },
          })),
      },
      MenuItemDivider,
      {
        title: translate(
          identifier === STATUS_PANEL
            ? "studio.status-bar-to-bottom"
            : "studio.hide-panel"
        ),
        callback: () => this.setLayout(hidePanel(this.layout, identifier)),
      },
    ];
  }

  getTabMenuItems(tab) {
    const { side } = tab;
    return [
      {
        title: translate("studio.add-module"),
        getItems: () => this.getAddModuleItems(tab.id),
      },
      {
        title: translate("studio.rename-tab"),
        callback: () => this.renameTab(tab),
      },
      {
        title: translate(`studio.move-to-${otherSide(side)}`),
        callback: () => this.setLayout(moveTab(this.layout, tab.id, otherSide(side))),
      },
      MenuItemDivider,
      {
        title: translate("studio.remove-tab"),
        callback: () => this.setLayout(removeTab(this.layout, tab.id)),
      },
    ];
  }

  // The modules that are in none of the tabs
  getAddModuleItems(tabId) {
    const items = [...this.panels]
      .filter(([identifier]) => !isPanelShown(this.layout, identifier))
      .map(([identifier, { title }]) => ({
        title,
        callback: () =>
          this.setLayout(
            setPanelOpen(movePanel(this.layout, identifier, tabId), identifier, true)
          ),
      }))
      .sort((a, b) => a.title.localeCompare(b.title));
    return [
      ...items,
      ...(items.length ? [MenuItemDivider] : []),
      { title: translate("studio.build"), callback: () => this.builder.open(tabId) },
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
      const isHeader = section.contains(element); // or else, the grip of a bar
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
        this.showDropMarker(null);
        this.openTabAfterDelay(null);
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
          target = this.findDropTarget(event.clientX, event.clientY, identifier);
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
          this.openTabAfterDelay(target);
          if (isMovingWindow) {
            section.style.left = `${Math.round(rect.x)}px`;
            section.style.top = `${Math.round(rect.y)}px`;
          } else {
            this.showDropOutline(target ? target.outline : rect);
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
            this.dropPanel(identifier, target);
          } else {
            this.setLayout(
              setPanelOpen(
                floatPanel(
                  showPanel(this.layout, identifier, this.panels.get(identifier).side),
                  identifier,
                  rect
                ),
                identifier,
                true
              )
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

  dropPanel(identifier, { side, tabId, beforeIdentifier, isBottom }) {
    let layout = dockPanel(this.layout, identifier);
    if (isBottom) {
      this.setLayout(hidePanel(layout, identifier));
      return;
    }
    if (!tabId) {
      ({ layout, tabId } = addTab(layout, side));
    }
    layout = movePanel(layout, identifier, tabId, beforeIdentifier);
    if (identifier === STATUS_PANEL) {
      layout = setPanelOpen(layout, identifier, true);
    }
    this.setLayout(setActiveTab(layout, tabId));
    this.panels.get(identifier).section.scrollIntoView({ block: "nearest" });
  }

  // Over a tab, or over the cards, or near the edge of the window when that side is
  // closed: the panel is docked there. Over the canvas there is no target, and the
  // panel floats. The status bar can go back to the bottom.
  findDropTarget(x, y, identifier) {
    for (const side of SIDES) {
      const activeTab = getActiveTab(this.layout, side);
      if (!isSideVisible(this.layout, side)) {
        const area = this.floatingArea;
        const isNear = side === "left" ? x < EDGE_WIDTH : x > area.width - EDGE_WIDTH;
        if (isNear && y > area.y && y < area.y + area.height) {
          return {
            side,
            tabId: activeTab?.id ?? null,
            outline: {
              ...area,
              x: side === "left" ? 0 : area.width - EDGE_WIDTH,
              width: EDGE_WIDTH,
            },
          };
        }
        continue;
      }
      const tabsRect = this.tabs[side].element.getBoundingClientRect();
      const stack = this.stacks[side];
      const { left, right, bottom } = stack.getBoundingClientRect();
      if (x < left || x > right || y < tabsRect.top || y > bottom) {
        continue;
      }
      if (y < tabsRect.bottom) {
        const button = this.tabs[side].getButtonAtPoint(x, y);
        return { side, tabId: button?.dataset.tab ?? activeTab.id, button };
      }
      const next = this.getCardsAtSide(side)
        .map((id) => [id, this.panels.get(id).section])
        .find(([, section]) => {
          const { top, height } = section.getBoundingClientRect();
          return y < top + height / 2;
        });
      return {
        side,
        tabId: activeTab.id,
        container: stack,
        beforeIdentifier: next?.[0] ?? null,
        beforeElement: next?.[1] ?? null,
      };
    }
    const { innerHeight: height, innerWidth: width } = window;
    if (identifier === STATUS_PANEL && y > height - 40) {
      return { isBottom: true, outline: { x: 0, y: height - 40, width, height: 40 } };
    }
    return null;
  }

  showDropMarker(target) {
    for (const side of SIDES) {
      this.tabs[side].highlight(target?.button);
    }
    if (target?.container) {
      target.container.insertBefore(this.dropMarker, target.beforeElement);
    } else {
      this.dropMarker.remove();
    }
  }

  // To drop a panel between the cards of another tab, hold it over that tab first
  openTabAfterDelay(target) {
    const tabId = target?.button?.dataset.tab ?? null;
    if (tabId === this._tabToOpen) {
      return;
    }
    this._tabToOpen = tabId;
    clearTimeout(this._openTabTimer);
    if (tabId) {
      this._openTabTimer = setTimeout(
        () => this.setLayout(setActiveTab(this.layout, tabId)),
        OPEN_TAB_DELAY
      );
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

// The width of an element in CSS pixels: what is in it, and what is around that
function getSize(element) {
  const style = getComputedStyle(element);
  const sum = (...names) =>
    names.reduce((sum, name) => sum + (parseFloat(style[name]) || 0), 0);
  const inside = sum(
    "paddingLeft",
    "paddingRight",
    "borderLeftWidth",
    "borderRightWidth"
  );
  const width = sum("width");
  const content = style.boxSizing === "border-box" ? width - inside : width;
  const around = inside + sum("marginLeft", "marginRight");
  return { content, around, total: content + around };
}
