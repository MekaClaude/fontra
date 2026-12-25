import {
  canPerformAction,
  doPerformAction,
  getActionTitle,
  getShortCutRepresentationFromActionIdentifier,
} from "@fontra/core/actions.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import {
  formatOptionNumber,
  getOptionsSignature,
  getToolOptions,
  parseOptionNumber,
} from "./tool-options.js";

// Anything the user does may change what a tool has to offer
const REFRESH_EVENTS = ["pointerup", "click", "keyup", "input", "change"];

// Call `callback` at most once per frame, after something happened that may have
// changed the state of the current tool.
export function addToolStateListener(editorController, callback) {
  let isScheduled = false;
  const requestUpdate = () => {
    if (!isScheduled) {
      isScheduled = true;
      requestAnimationFrame(() => {
        isScheduled = false;
        callback();
      });
    }
  };
  editorController.registerToolChangeListener(requestUpdate);
  editorController.sceneSettingsController.addKeyListener(
    ["selectedGlyph", "selection"],
    requestUpdate
  );
  for (const eventName of REFRESH_EVENTS) {
    window.addEventListener(eventName, requestUpdate, { capture: true, passive: true });
  }
  return requestUpdate;
}

// The floating bar at the top of the canvas with the options of the current tool
export class StudioToolBar {
  constructor(editorController) {
    this.editorController = editorController;
    this.subToolsElement = html.div({ class: "studio-tool-bar-group", role: "group" });
    this.optionsElement = html.div({ class: "studio-tool-bar-group" });
    this.element = html.div(
      {
        class: "studio-tool-bar",
        role: "toolbar",
        ariaLabel: translate("studio.tool-options"),
        hidden: true,
      },
      [this.subToolsElement, this.optionsElement]
    );
    document.querySelector(".main-overlay-container").append(this.element);
    this.controls = [];
    this.requestUpdate = addToolStateListener(editorController, () => this.update());
  }

  set visible(onOff) {
    this._visible = onOff;
    this.requestUpdate();
  }

  get tool() {
    return this.editorController.tools[this.editorController.selectedToolIdentifier];
  }

  update() {
    const { tool } = this;
    if (!this._visible || !tool) {
      this.element.hidden = true;
      return;
    }

    this.updateSubTools(tool);

    let options = [];
    try {
      options = getToolOptions(tool);
    } catch (error) {
      console.error(`can't get the options of ${tool.identifier}`, error);
    }
    const signature = `${tool.identifier} ${getOptionsSignature(options)}`;
    if (signature !== this._signature) {
      this._signature = signature;
      this.controls = options.map((option) => this.makeControl(option));
      this.optionsElement.replaceChildren(
        ...this.controls.map((control) => control.element)
      );
    }
    this.withSelectionContext(() => {
      for (const [index, option] of options.entries()) {
        this.controls[index].update(option);
      }
    });

    // No need to offer the sub tools twice
    this.subToolsElement.hidden =
      !this.subToolsElement.childElementCount ||
      this.editorController.isToolbarShowAllTools;
    this.optionsElement.hidden = !options.length;
    this.element.hidden = this.subToolsElement.hidden && this.optionsElement.hidden;
  }

  // Tools that share a place in the tools column
  updateSubTools(tool) {
    const { tools, topLevelTools } = this.editorController;
    const parent = Object.values(topLevelTools).find((parent) =>
      parent.subTools?.some((subTool) => tool instanceof subTool)
    );
    const subTools = parent
      ? Object.values(tools).filter((candidate) =>
          parent.subTools.includes(candidate.constructor)
        )
      : [];
    if (this._subToolsParent !== parent) {
      this._subToolsParent = parent;
      this.subToolsElement.replaceChildren(
        ...subTools.map((subTool) => {
          const title = subTool.name ?? translate(`editor.${subTool.identifier}`);
          const icon = html.createDomElement("inline-svg", {
            ...(subTool.iconPath ? { src: subTool.iconPath } : {}),
          });
          if (subTool.inlineSVG) {
            icon.innerHTML = subTool.inlineSVG;
          }
          const button = html.button(
            {
              type: "button",
              class: "studio-tool-bar-icon",
              title,
              ariaLabel: title,
              onclick: () => {
                this.editorController.setSelectedTool(subTool.identifier, true);
                this.focusCanvas();
              },
            },
            [icon]
          );
          button.dataset.tool = subTool.identifier;
          return button;
        })
      );
    }
    for (const button of this.subToolsElement.children) {
      button.ariaPressed = `${button.dataset.tool === tool.identifier}`;
    }
  }

  // The contour actions work on what the last context menu was opened for. Here
  // they are about the selection. Put things back, as a menu may be open.
  withSelectionContext(func) {
    const { sceneController } = this.editorController;
    const savedState = sceneController.contextMenuState;
    try {
      sceneController.updateContextMenuState();
    } catch {
      // The glyph is still loading: nothing can be done with the selection
      sceneController.contextMenuState = {};
    }
    func();
    sceneController.contextMenuState = savedState;
  }

  focusCanvas() {
    this.editorController.canvasController.canvas.focus();
  }

  makeControl(option) {
    const makers = {
      toggle: () => this.makeToggle(),
      number: () => this.makeNumber(),
      choice: () => this.makeChoice(option),
      button: () => this.makeButton(),
      action: () => this.makeAction(option),
    };
    const make = makers[option.type];
    if (!make) {
      console.warn(`unknown type of tool option: ${option.type}`);
      return { element: html.span(), update: () => {} };
    }
    return make();
  }

  makeButton() {
    let current;
    const element = html.button({
      type: "button",
      onclick: () => {
        current.onClick();
        this.focusCanvas();
        this.requestUpdate();
      },
    });
    const update = (option) => {
      current = option;
      element.textContent = getTitle(option);
      element.title = option.description ?? "";
      element.disabled = !!option.disabled;
    };
    return { element, update };
  }

  makeAction({ action }) {
    const element = html.button({
      type: "button",
      onclick: (event) => {
        this.editorController.sceneController.updateContextMenuState();
        doPerformAction(action, event);
        this.focusCanvas();
        this.requestUpdate();
      },
    });
    const update = () => {
      element.textContent = getActionTitle(action);
      element.title = getShortCutRepresentationFromActionIdentifier(action);
      element.disabled = !canPerformAction(action);
    };
    return { element, update };
  }

  makeToggle() {
    let current;
    const element = html.button({
      type: "button",
      onclick: () => {
        current.onChange(!current.value);
        this.focusCanvas();
        this.requestUpdate();
      },
    });
    const update = (option) => {
      current = option;
      element.textContent = getTitle(option);
      element.title = option.description ?? "";
      element.ariaPressed = `${!!option.value}`;
      element.disabled = !!option.disabled;
    };
    return { element, update };
  }

  makeChoice({ choices }) {
    let current;
    const title = html.span();
    const select = html.select(
      {
        onchange: () => {
          current.onChange(choices[select.selectedIndex].value);
          this.focusCanvas();
          this.requestUpdate();
        },
      },
      choices.map((choice) => html.option({}, [choice.title]))
    );
    const update = (option) => {
      current = option;
      title.textContent = getTitle(option);
      select.title = option.description ?? "";
      select.selectedIndex = choices.findIndex(({ value }) => value === option.value);
      select.disabled = !!option.disabled;
    };
    return { element: html.label({}, [title, select]), update };
  }

  makeNumber() {
    let current;
    const title = html.span();
    const setValue = (text) => {
      const value = parseOptionNumber(text, current);
      if (value !== null && value !== current.value) {
        current.onChange(value);
        current = { ...current, value };
      }
    };
    const range = html.input({
      type: "range",
      tabIndex: -1, // the text field does the same
      oninput: () => {
        setValue(range.value);
        field.value = formatOptionNumber(current.value, current);
      },
      onchange: () => this.focusCanvas(),
    });
    const field = html.input({
      type: "text",
      inputMode: "decimal",
      onfocus: () => field.select(),
      onchange: () => {
        setValue(field.value);
        field.value = formatOptionNumber(current.value, current);
      },
      onkeydown: (event) => {
        const delta = { ArrowUp: 1, ArrowDown: -1 }[event.key];
        if (delta) {
          event.preventDefault();
          const factor = (current.step ?? 1) * (event.shiftKey ? 10 : 1);
          const number = parseFloat(field.value.replace(",", "."));
          setValue(number + delta * factor);
          field.value = formatOptionNumber(current.value, current);
          field.select();
        } else if (event.key === "Escape") {
          field.value = formatOptionNumber(current.value, current);
          this.focusCanvas();
        } else if (event.key === "Enter") {
          this.focusCanvas(); // which triggers the change event
        }
        event.stopPropagation();
      },
    });
    const update = (option) => {
      current = option;
      title.textContent = getTitle(option);
      const factor = option.percent ? 100 : 1;
      const hasRange = option.min !== undefined && option.max !== undefined;
      range.hidden = !hasRange;
      if (hasRange) {
        range.min = option.min * factor;
        range.max = option.max * factor;
        range.step = option.step ?? 1;
        range.value = option.value * factor;
        range.ariaLabel = title.textContent;
      }
      field.title = option.description ?? "";
      range.disabled = field.disabled = !!option.disabled;
      if (document.activeElement !== field) {
        field.value = formatOptionNumber(option.value, option);
      }
    };
    return { element: html.label({}, [title, range, field]), update };
  }
}

function getTitle({ title, titleKey }) {
  return title ?? translate(titleKey);
}
