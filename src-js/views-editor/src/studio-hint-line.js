import { getShortCutRepresentationFromActionIdentifier } from "@fontra/core/actions.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { commandKeyProperty } from "@fontra/core/utils.ts";
import { addToolStateListener } from "./studio-tool-bar.js";
import { getToolHints, NAMED_KEYS } from "./tool-hints.js";

const isMac = commandKeyProperty === "metaKey";

const MODIFIERS = {
  Alt: "altKey",
  Command: commandKeyProperty,
  Shift: "shiftKey",
};

const KEY_SYMBOLS = {
  Arrows: "← ↑ ↓ →",
  ...(isMac ? { Alt: "⌥", Command: "⌘", Shift: "⇧" } : { Alt: "Alt", Command: "Ctrl" }),
};

// These keys are known by their place, see getToolKey() in edit-tools-base.js
const KEY_CODES = {
  ",": "Comma",
  ".": "Period",
  "[": "BracketLeft",
  "]": "BracketRight",
};

// Shortcuts that always work, at the end of the line
const GLOBAL_HINTS = [
  ["action.canvas.clean-view-and-hand-tool", "global.move-around"],
  ["action.view.toggle-user-interface", "global.hide-interface"],
];

// The line in the status bar that tells what the current tool does,
// and what the keys change about it. Keys light up while they are held down.
export class StudioHintLine {
  constructor(editorController) {
    this.editorController = editorController;
    this.toolName = html.span({ class: "studio-hint-tool" });
    this.hints = html.div({ class: "studio-hints" });
    this.globalHints = html.div({ class: "studio-hints" });
    this.actions = html.div({ class: "studio-status-actions" });
    // This is in the bar at the bottom of the window, or in a card
    this.element = html.div({ class: "studio-status" }, [
      this.toolName,
      this.hints,
      this.globalHints,
      this.actions,
    ]);

    this.requestUpdate = addToolStateListener(editorController, () => this.update());
    for (const eventName of ["keydown", "keyup", "pointerdown"]) {
      window.addEventListener(eventName, (event) => this.showHeldKeys(event), {
        capture: true,
        passive: true,
      });
    }
    window.addEventListener("blur", () => this.showHeldKeys({}));
    window.addEventListener("focus", () => this.fetchKeyLabels());
    this.fetchKeyLabels();
  }

  // Find out what is printed on the keys. Not every browser can tell.
  async fetchKeyLabels() {
    const layoutMap = await navigator.keyboard?.getLayoutMap?.().catch(() => null);
    this.keyLabels = Object.fromEntries(
      Object.entries(KEY_CODES).map(([key, code]) => [key, layoutMap?.get(code) ?? key])
    );
    this.requestUpdate();
  }

  set visible(onOff) {
    for (const element of [this.toolName, this.hints, this.globalHints]) {
      element.hidden = !onOff;
    }
    this.requestUpdate();
  }

  update() {
    const { tools, selectedToolIdentifier, sceneSettings, studio } =
      this.editorController;
    // While the map is open, it is the map that the mouse and the keys work on
    const tool = studio?.fontMap?.isOpen
      ? studio.fontMap
      : tools[selectedToolIdentifier];
    if (this.hints.hidden || !tool) {
      return;
    }
    let hints = [];
    try {
      hints = getToolHints(tool, {
        isEditing: !!sceneSettings.selectedGlyph?.isEditing,
      });
    } catch (error) {
      console.error(`can't get the hints of ${tool.identifier}`, error);
    }
    const globalHints = GLOBAL_HINTS.map(([action, textKey]) => ({
      keys: [getShortCutRepresentationFromActionIdentifier(action)].filter(
        (key) => key
      ),
      textKey,
    })).filter(({ keys }) => keys.length);

    const signature = JSON.stringify([
      tool.identifier,
      hints,
      globalHints,
      this.keyLabels,
    ]);
    if (signature === this._signature) {
      return;
    }
    this._signature = signature;
    this.toolName.textContent = tool.name ?? translate(`editor.${tool.identifier}`);
    this.hints.replaceChildren(...hints.map((hint) => makeHint(hint, this.keyLabels)));
    this.globalHints.replaceChildren(...globalHints.map((hint) => makeHint(hint)));
  }

  showHeldKeys(event) {
    for (const element of this.element.querySelectorAll("kbd[data-modifier]")) {
      element.classList.toggle("held", !!event[element.dataset.modifier]);
    }
  }
}

function makeHint({ keys, text, textKey }, keyLabels = {}) {
  return html.span({ class: "studio-hint" }, [
    ...keys.map((key) => {
      const label =
        KEY_SYMBOLS[key] ??
        keyLabels[key] ??
        (NAMED_KEYS.includes(key) ? translate(`tool-hints.key.${key}`) : key);
      const element = html.createDomElement("kbd", {}, [label]);
      if (MODIFIERS[key]) {
        element.dataset.modifier = MODIFIERS[key];
      }
      return element;
    }),
    text ?? translate(`tool-hints.${textKey}`),
  ]);
}
