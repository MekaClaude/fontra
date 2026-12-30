import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import {
  addTab,
  findTab,
  findTabOfPanel,
  getActiveTab,
  getUnusedWorkspaceName,
  hidePanel,
  movePanel,
  removeTab,
  renameTab,
  renameWorkspace,
  REQUIRED_TOOL,
  saveWorkspace,
  setPanelOpen,
  setToolShown,
  SIDES,
  STATUS_PANEL,
  TOOLS_PLACES,
} from "./studio-layout.js";

const DRAG_TYPE = "application/x-fontra-studio-panel";

// The screen to put a workspace together: choose the tools, choose a tab, and choose
// the modules that go in it. Nothing changes in the editor before it is saved.
export class StudioBuilder {
  constructor(studio) {
    this.studio = studio;
    this.toolList = html.div({ class: "studio-builder-list" });
    this.moduleList = html.div({ class: "studio-builder-list" });
    this.sides = Object.fromEntries(
      SIDES.map((side) => [
        side,
        html.div({
          class: "studio-builder-side",
          role: "group",
          ariaLabel: translate(`studio.side.${side}`),
        }),
      ])
    );
    this.toolsPreview = html.div({ class: "studio-builder-tools" });
    this.statusPreview = html.div({ class: "studio-builder-status" });
    this.toolsPlace = html.div({ class: "studio-builder-places", role: "group" });
    this.middle = html.div({ class: "studio-builder-middle" }, [
      html.div({ class: "studio-builder-label" }, [translate("studio.tools-place")]),
      this.toolsPlace,
      this.toolsPreview,
      html.div({ class: "studio-builder-canvas" }, [translate("studio.build.canvas")]),
      this.statusPreview,
    ]);
    this.nameField = html.input({
      type: "text",
      ariaLabel: translate("studio.build.name"),
      oninput: () => this.updateSaveButton(),
      // Don't return a value: `false` would keep the key from doing anything
      onkeydown: (event) => {
        if (event.key === "Enter") {
          this.save();
        }
      },
    });
    this.saveButton = html.button({
      type: "button",
      class: "studio-builder-primary",
      onclick: () => this.save(),
    });
    this.saveAsNewButton = html.button(
      { type: "button", onclick: () => this.saveAsNew() },
      [translate("studio.build.save-as-new")]
    );
    const make = (tag, key) => html.createDomElement(tag, {}, [translate(key)]);
    this.element = html.createDomElement(
      "dialog",
      { class: "studio-builder", ariaLabel: translate("studio.build") },
      [
        html.div({ class: "studio-builder-library" }, [
          make("h1", "studio.build"),
          make("p", "studio.build.explanation"),
          make("h2", "studio.build.tools"),
          this.toolList,
          make("h2", "studio.build.modules"),
          this.moduleList,
        ]),
        html.div({ class: "studio-builder-stage" }, [
          this.sides.left,
          this.middle,
          this.sides.right,
        ]),
        html.div({ class: "studio-builder-footer" }, [
          html.label({}, [translate("studio.build.name"), this.nameField]),
          this.saveButton,
          this.saveAsNewButton,
          html.button({ type: "button", onclick: () => this.element.close() }, [
            translate("dialog.cancel"),
          ]),
        ]),
      ]
    );
    document.body.append(this.element);
    // Keys must not end up being shortcuts of the editor, such as those for tools
    for (const eventName of ["keydown", "keyup"]) {
      this.element.addEventListener(eventName, (event) => event.stopPropagation());
    }
  }

  open(tabId = null) {
    const { studio } = this;
    this.layout = studio.layout;
    this.tabId =
      tabId ??
      getActiveTab(this.layout, "right")?.id ??
      getActiveTab(this.layout, "left")?.id;
    // The saved workspace that this is about, if any
    this.savedName = studio.savedWorkspaceName;
    this.nameField.value = this.savedName ?? "";
    this.nameField.placeholder = getUnusedWorkspaceName(
      studio.state,
      translate("studio.build.default-name")
    );
    this.element.showModal();
    this.update();
  }

  get name() {
    return this.nameField.value.trim() || this.nameField.placeholder;
  }

  // The name was changed to one that isn't in use
  get isRenamed() {
    return (
      this.savedName !== undefined &&
      !Object.hasOwn(this.studio.state.custom, this.name)
    );
  }

  save() {
    const { state } = this.studio;
    this.saveIn(
      this.isRenamed ? renameWorkspace(state, this.savedName, this.name) : state
    );
  }

  saveAsNew() {
    this.saveIn(this.studio.state);
  }

  saveIn(state) {
    const { name } = this;
    this.element.close();
    this.studio.setState(saveWorkspace({ ...state, current: this.layout }, name));
  }

  setLayout(layout) {
    this.layout = layout;
    this.update();
  }

  updateSaveButton() {
    const { custom } = this.studio.state;
    this.saveButton.textContent = Object.hasOwn(custom, this.name)
      ? translate("studio.update-workspace", this.name)
      : translate(this.isRenamed ? "studio.build.rename" : "studio.build.save");
    this.saveAsNewButton.hidden = !this.isRenamed;
  }

  // Everything is made again after each change. Keep the focus where it was.
  update() {
    const focusKey = document.activeElement?.dataset?.key;
    this.updateSaveButton();
    this.updateTools();
    this.updateModules();
    this.updateMiddle();
    for (const side of SIDES) {
      this.updateSide(side);
    }
    if (focusKey) {
      [...this.element.querySelectorAll("[data-key]")]
        .find((element) => element.dataset.key === focusKey)
        ?.focus({ preventScroll: true });
    }
  }

  // The tools in the order of the toolbar, with their icons
  get tools() {
    const { tools, topLevelTools } = this.studio.editorController;
    return Object.values(topLevelTools).flatMap((tool) =>
      tool.subTools
        ? Object.values(tools).filter((item) =>
            tool.subTools.includes(item.constructor)
          )
        : [tool]
    );
  }

  makeChoice(key, icon, title, isChosen, props) {
    const button = html.button(
      { type: "button", class: "studio-builder-choice", title, ...props },
      [icon, html.span({}, [title])]
    );
    button.ariaPressed = `${isChosen}`;
    button.dataset.key = key;
    return button;
  }

  updateTools() {
    this.toolList.replaceChildren(
      ...this.tools.map((tool) => {
        const { identifier } = tool;
        const isShown = !this.layout.hiddenTools.includes(identifier);
        return this.makeChoice(
          `tool:${identifier}`,
          makeToolIcon(tool),
          getToolTitle(tool),
          isShown,
          {
            disabled: identifier === REQUIRED_TOOL,
            onclick: () =>
              this.setLayout(setToolShown(this.layout, identifier, !isShown)),
          }
        );
      })
    );
  }

  updateModules() {
    const panels = [...this.studio.panels].sort(([, a], [, b]) =>
      a.title.localeCompare(b.title)
    );
    this.moduleList.replaceChildren(
      ...panels.map(([identifier, { tab, title }]) => {
        const isShown = !!findTabOfPanel(this.layout, identifier);
        const button = this.makeChoice(
          `module:${identifier}`,
          tab.firstElementChild.cloneNode(true),
          title,
          isShown,
          {
            onclick: () =>
              isShown
                ? this.setLayout(hidePanel(this.layout, identifier))
                : this.place(identifier, this.getTargetTab()),
          }
        );
        this.makeDraggable(button, identifier);
        return button;
      })
    );
  }

  // The tab that modules are added to. There may be none yet.
  getTargetTab() {
    if (!findTab(this.layout, this.tabId)) {
      const tab =
        getActiveTab(this.layout, "right") ?? getActiveTab(this.layout, "left");
      this.tabId = tab?.id ?? this.addTab("right");
    }
    return this.tabId;
  }

  addTab(side) {
    const { layout, tabId } = addTab(this.layout, side);
    this.layout = layout;
    this.tabId = tabId;
    return tabId;
  }

  place(identifier, tabId, beforeIdentifier = null) {
    const isNew = !findTabOfPanel(this.layout, identifier);
    const layout = movePanel(this.layout, identifier, tabId, beforeIdentifier);
    this.tabId = tabId;
    this.setLayout(isNew ? setPanelOpen(layout, identifier, true) : layout);
  }

  updateSide(side) {
    this.sides[side].replaceChildren(
      ...this.layout[side].map((tab) => this.makeTab(tab)),
      html.button(
        {
          type: "button",
          class: "studio-builder-add",
          onclick: () => {
            const tabId = this.addTab(side);
            this.update();
            this.element.querySelector(`[data-key="name:${tabId}"]`)?.select();
          },
        },
        [`+ ${translate(`studio.build.add-tab.${side}`)}`]
      )
    );
  }

  makeTab(tab) {
    const { panels } = this.studio;
    const title = this.studio.getTabTitle(tab);
    const nameField = html.input({
      type: "text",
      value: title,
      ariaLabel: translate("studio.tab-name"),
      onchange: () => {
        if (nameField.value.trim() !== title) {
          this.setLayout(renameTab(this.layout, tab.id, nameField.value));
        }
      },
    });
    nameField.dataset.key = `name:${tab.id}`;
    const removeLabel = translate("studio.remove-tab");
    const identifiers = tab.panels.filter((identifier) => panels.has(identifier));
    const element = html.div({ class: "studio-builder-tab" }, [
      html.div({ class: "studio-builder-tab-header" }, [
        nameField,
        html.button(
          {
            type: "button",
            title: removeLabel,
            ariaLabel: `${removeLabel}: ${title}`,
            onclick: (event) => {
              event.stopPropagation();
              this.setLayout(removeTab(this.layout, tab.id));
            },
          },
          ["×"]
        ),
      ]),
      ...identifiers.map((identifier) => this.makeRow(identifier, tab, identifiers)),
      html.button({ type: "button", class: "studio-builder-drop" }, [
        translate("studio.build.drop"),
      ]),
    ]);
    element.classList.toggle("target", tab.id === this.tabId);
    element.addEventListener("click", () => this.setTarget(tab.id, element));
    element.addEventListener("focusin", () => this.setTarget(tab.id, element));
    this.makeDropTarget(element, tab.id);
    return element;
  }

  setTarget(tabId, element) {
    if (this.tabId !== tabId) {
      this.tabId = tabId;
      this.element
        .querySelector(".studio-builder-tab.target")
        ?.classList.remove("target");
      element.classList.add("target");
    }
  }

  makeRow(identifier, tab, identifiers) {
    const { tab: iconTab, title } = this.studio.panels.get(identifier);
    const row = html.div(
      {
        class: "studio-builder-row",
        tabIndex: 0,
        title: translate("studio.build.reorder"),
        onkeydown: (event) => {
          const delta = { ArrowUp: -1, ArrowDown: 1 }[event.key];
          const index = identifiers.indexOf(identifier) + (delta ?? 0);
          if (event.target !== row || !delta || !identifiers[index]) {
            return;
          }
          event.preventDefault();
          const before = identifiers[delta < 0 ? index : index + 1] ?? null;
          this.place(identifier, tab.id, before);
        },
      },
      [
        iconTab.firstElementChild.cloneNode(true),
        html.span({}, [title]),
        html.button(
          {
            type: "button",
            ariaLabel: `${translate("studio.hide-panel")}: ${title}`,
            onclick: (event) => {
              event.stopPropagation();
              this.setLayout(hidePanel(this.layout, identifier));
            },
          },
          ["×"]
        ),
      ]
    );
    row.dataset.panel = identifier;
    row.dataset.key = `row:${identifier}`;
    this.makeDraggable(row, identifier);
    return row;
  }

  makeDraggable(element, identifier) {
    element.draggable = true;
    element.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData(DRAG_TYPE, identifier);
      event.dataTransfer.effectAllowed = "move";
    });
  }

  makeDropTarget(element, tabId) {
    const getRowAt = (y) =>
      [...element.querySelectorAll(".studio-builder-row")].find((row) => {
        const { top, height } = row.getBoundingClientRect();
        return y < top + height / 2;
      }) ?? null;
    const clear = () => {
      element.classList.remove("dragging-over");
      element.querySelector(".drop-before")?.classList.remove("drop-before");
    };
    element.addEventListener("dragover", (event) => {
      if (!event.dataTransfer.types.includes(DRAG_TYPE)) {
        return;
      }
      event.preventDefault();
      clear();
      const next = getRowAt(event.clientY) ?? element.lastElementChild;
      next.classList.add("drop-before");
      element.classList.add("dragging-over");
    });
    element.addEventListener("dragleave", (event) => {
      if (!element.contains(event.relatedTarget)) {
        clear();
      }
    });
    element.addEventListener("drop", (event) => {
      const identifier = event.dataTransfer.getData(DRAG_TYPE);
      if (this.studio.panels.has(identifier)) {
        event.preventDefault();
        this.place(identifier, tabId, getRowAt(event.clientY)?.dataset.panel ?? null);
      }
    });
  }

  updateMiddle() {
    const { toolsPlace, hiddenTools } = this.layout;
    this.toolsPlace.replaceChildren(
      ...TOOLS_PLACES.map((place) => {
        const button = html.button(
          {
            type: "button",
            onclick: () => this.setLayout({ ...this.layout, toolsPlace: place }),
          },
          [translate(`studio.tools-place.${place}`)]
        );
        button.ariaPressed = `${place === toolsPlace}`;
        button.dataset.key = `place:${place}`;
        return button;
      })
    );
    this.middle.dataset.tools = toolsPlace;
    this.toolsPreview.replaceChildren(
      ...this.tools
        .filter(({ identifier }) => !hiddenTools.includes(identifier))
        .map(makeToolIcon)
    );

    const isCard = !!findTabOfPanel(this.layout, STATUS_PANEL);
    const isShown = isCard || this.layout.hints || this.layout.toolOptions;
    const checkbox = html.input({
      type: "checkbox",
      checked: !isCard && isShown,
      onchange: () =>
        this.setLayout({
          ...hidePanel(this.layout, STATUS_PANEL),
          hints: checkbox.checked,
          toolOptions: checkbox.checked,
        }),
    });
    checkbox.dataset.key = "status";
    this.statusPreview.replaceChildren(
      html.label({}, [checkbox, translate("studio.build.status-bar")])
    );
  }
}

export function getToolTitle(tool) {
  return tool.name ?? translate(`editor.${tool.identifier}`);
}

export function makeToolIcon(tool) {
  const icon = html.createDomElement(
    "inline-svg",
    tool.iconPath ? { src: tool.iconPath } : {}
  );
  if (tool.inlineSVG) {
    icon.innerHTML = tool.inlineSVG;
  }
  return icon;
}
