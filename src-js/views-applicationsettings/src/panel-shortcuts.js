import {
  getActionIdentifiers,
  getActionInfo,
  getActionListTitle,
  getBaseKeyForRecording,
  getShortCutConflicts,
  getShortCutRepresentation,
  getShortCuts,
  setCustomShortCuts,
} from "@fontra/core/actions.js";
import * as html from "@fontra/core/html-utils.js";
import { addStyleSheet } from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { MultiPanelBasePanel } from "@fontra/core/multi-panel.js";
import {
  groupShortCuts,
  isSameShortCut,
  matchesShortCutSearch,
} from "@fontra/core/shortcuts.js";
import { commandKeyProperty, isMac } from "@fontra/core/utils.ts";
import "@fontra/web-components/inline-svg.js";
import { dialog } from "@fontra/web-components/modal-dialog.js";

function getShortCutsGrouped() {
  const shortCutsGrouped = {};
  for (const actionIdentifier of getActionIdentifiers()) {
    const actionInfo = getActionInfo(actionIdentifier);
    if (!actionInfo) {
      continue;
    }
    const topic = actionInfo.topic || "9999-shortcuts.other";
    if (!shortCutsGrouped[topic]) {
      shortCutsGrouped[topic] = [];
    }
    shortCutsGrouped[topic].push(actionIdentifier);
  }

  // sort the actions by sortIndex
  for (const topic in shortCutsGrouped) {
    shortCutsGrouped[topic].sort((a, b) => {
      const actionInfoA = getActionInfo(a);
      const actionInfoB = getActionInfo(b);
      return actionInfoA.sortIndex - actionInfoB.sortIndex;
    });
  }

  return shortCutsGrouped;
}

addStyleSheet(`
.fontra-ui-shortcuts-panel {
  background-color: var(--ui-element-background-color);
  border-radius: 0.5em;
  padding: 1em;
}
.fontra-ui-shortcuts-panel-header {
  font-weight: bold;
}
.fontra-ui-shortcuts-panel-buttons {
  display: grid;
  grid-template-columns: minmax(10em, 24em) max-content max-content max-content;
  gap: 1em;
}
.fontra-ui-shortcuts-panel-search {
  padding: 0.3em 0.6em;
}
`);

export class ShortCutsPanel extends MultiPanelBasePanel {
  static title = "application-settings.shortcuts.title";
  static id = "shortcuts-panel";

  async setupUI() {
    this.panelElement.innerHTML = "";

    this.panelElement.style = "gap: 1em;";

    const containerButtons = html.div(
      { class: "fontra-ui-shortcuts-panel-buttons" },
      []
    );
    this.searchField = html.input({
      type: "text",
      class: "fontra-ui-shortcuts-panel-search",
      placeholder: translate("shortcuts.search"),
      ariaLabel: translate("shortcuts.search"),
      oninput: () => this.updateSearch(),
    });
    containerButtons.appendChild(this.searchField);
    containerButtons.appendChild(
      html.input({
        type: "button",
        class: "fontra-button",
        style: `justify-self: start;`,
        value: translate("shortcuts.reset-all"),
        onclick: (event) => this.resetToDefault(),
      })
    );

    containerButtons.appendChild(
      html.input({
        type: "button",
        class: "fontra-button",
        style: `justify-self: start;`,
        value: translate("shortcuts.export"),
        onclick: (event) => this.exportShortCuts(),
      })
    );

    containerButtons.appendChild(
      html.input({
        type: "button",
        class: "fontra-button",
        style: `justify-self: start;`,
        value: translate("shortcuts.import"),
        onclick: (event) => this.importShortCuts(),
      })
    );

    this.panelElement.appendChild(containerButtons);
    const shortCutsGrouped = getShortCutsGrouped();
    for (const topic of Object.keys(shortCutsGrouped).sort()) {
      const container = html.div({ class: "fontra-ui-shortcuts-panel" }, []);
      container.appendChild(
        html.createDomElement("div", {
          class: "fontra-ui-shortcuts-panel-header",
          innerHTML: translate(topic.slice(5)),
        })
      );
      for (const actionIdentifier of shortCutsGrouped[topic]) {
        container.appendChild(new ShortCutElement(actionIdentifier));
      }
      this.panelElement.appendChild(container);
    }
    this.nothingFound = html.div({ role: "status" });
    this.panelElement.appendChild(this.nothingFound);
  }

  updateSearch() {
    const query = this.searchField.value;
    let numFound = 0;
    for (const container of this.panelElement.querySelectorAll(
      ".fontra-ui-shortcuts-panel"
    )) {
      let numInTopic = 0;
      for (const element of container.querySelectorAll("shortcut-element")) {
        element.hidden = !element.matchesSearch(query);
        numInTopic += element.hidden ? 0 : 1;
      }
      container.hidden = !numInTopic;
      numFound += numInTopic;
    }
    this.nothingFound.textContent = numFound
      ? ""
      : translate("shortcuts.search.nothing");
  }

  async resetToDefault() {
    const result = await dialog(
      translate("shortcuts.dialog.reset-all.title"),
      translate("shortcuts.dialog.reset-all.content"),
      [
        { title: translate("dialog.cancel"), isCancelButton: true },
        { title: translate("dialog.okay"), isDefaultButton: true },
      ]
    );
    if (!result) {
      return;
    }
    for (const actionIdentifier of getActionIdentifiers()) {
      setCustomShortCuts(actionIdentifier, null);
    }
    location.reload();
  }

  async exportShortCuts() {
    // Only export custom shortcuts,
    // because default shortcuts are already in the code.
    const shortCutsDataCustom = {};
    for (const actionIdentifier of getActionIdentifiers()) {
      const actionInfo = getActionInfo(actionIdentifier);
      const shortCuts = actionInfo.customShortCuts;
      if (!shortCuts) {
        continue;
      }
      shortCutsDataCustom[actionIdentifier] = shortCuts;
    }
    const data = JSON.stringify(shortCutsDataCustom, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fontra-shortcuts.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async importShortCuts() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (event) => {
      const file = event.target.files[0];
      if (!file) {
        return;
      }
      const reader = new FileReader();
      reader.onload = async (event) => {
        const data = JSON.parse(event.target.result);
        for (const actionIdentifier in data) {
          if (getActionInfo(actionIdentifier)) {
            setCustomShortCuts(actionIdentifier, data[actionIdentifier]);
          }
        }
        location.reload();
      };
      reader.readAsText(file);
    };
    input.click();
  }
}

function getTopicTitle(actionIdentifier) {
  const topic = getActionInfo(actionIdentifier)?.topic || "9999-shortcuts.other";
  return translate(topic.slice(5));
}

// Set the custom short cuts of an action. `shortCuts` are the ones it gets that it may
// not have had before: if other actions use them, ask whether to take them
// away there. Returns false if the user doesn't want that.
async function changeShortCuts(actionIdentifier, shortCuts, customShortCuts) {
  const conflicts = getShortCutConflicts(actionIdentifier, shortCuts);
  if (conflicts.length) {
    const taken = shortCuts.filter(
      (shortCut) => getShortCutConflicts(actionIdentifier, [shortCut]).length
    );
    const result = await dialog(
      translate("shortcuts.dialog.taken.title"),
      translate(
        "shortcuts.dialog.taken.content",
        taken.map(getShortCutRepresentation).join(", "),
        conflicts
          .map(
            ({ actionIdentifier }) =>
              `${getTopicTitle(actionIdentifier)} › ${getActionListTitle(actionIdentifier)}`
          )
          .join(", ")
      ),
      [
        { title: translate("dialog.cancel"), isCancelButton: true },
        {
          title: translate("dialog.replace"),
          isDefaultButton: true,
          resultValue: true,
        },
      ]
    );
    if (!result) {
      return false;
    }
    for (const { actionIdentifier, remaining } of conflicts) {
      setCustomShortCuts(actionIdentifier, remaining);
    }
  }
  setCustomShortCuts(actionIdentifier, customShortCuts);
  for (const element of document.querySelectorAll("shortcut-element")) {
    element.update();
  }
  return true;
}

const MODIFIER_KEYS = new Set(["Alt", "AltGraph", "Control", "Meta", "OS", "Shift"]);

// The short cut that is being pressed. There is no base key while only modifiers are.
function getShortCutFromEvent(event) {
  const shortCut = {};
  for (const modifier of ["metaKey", "ctrlKey", "shiftKey", "altKey"]) {
    if (event[modifier]) {
      shortCut[modifier === commandKeyProperty ? "commandKey" : modifier] = true;
    }
  }
  if (!MODIFIER_KEYS.has(event.key)) {
    shortCut.baseKey = getBaseKeyForRecording(event);
  }
  return shortCut;
}

const shortcutsPanelInputWidth = isMac ? "8em" : "12em"; // longer on windows because no icons are shown.
addStyleSheet(`
  .fontra-ui-shortcuts-panel-element {
    padding: 0.35rem 0 0 0;
    display: grid;
    grid-template-columns: 18em auto;
    grid-column-gap: 1em;
    align-items: center;
  }

  .fontra-ui-shortcuts-panel-element[hidden],
  .fontra-ui-shortcuts-panel[hidden] {
    display: none;
  }

  .fontra-ui-shortcuts-panel-label {
    text-align: right;
  }

  .fontra-ui-shortcuts-panel-keys {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3em;
  }

  .fontra-ui-shortcuts-panel-input {
    min-width: ${shortcutsPanelInputWidth};
    min-height: 1.6em;
    text-align: center;
    background-color: var(--text-input-background-color);
    color: var(--text-input-foreground-color);
    border-radius: 0.25em;
    border: none;
    padding: 0.1em 0.3em;
    font-family: "fontra-ui-regular";
    font-size: 100%;
    cursor: pointer;
  }

  .fontra-ui-shortcuts-panel-input.recording {
    outline: 2px solid var(--accent-color);
  }

  .fontra-ui-shortcuts-panel-button {
    display: grid;
    place-items: center;
    width: 1.6em;
    height: 1.6em;
    padding: 0.2em;
    background: none;
    border: none;
    border-radius: 0.25em;
    color: inherit;
    font-size: 100%;
    cursor: pointer;
    opacity: 0;
  }

  .fontra-ui-shortcuts-panel-button inline-svg {
    width: 1.1em;
    height: 1.1em;
  }

  .fontra-ui-shortcuts-panel-button:hover {
    background-color: var(--text-input-background-color);
  }

  .fontra-ui-shortcuts-panel-element:hover .fontra-ui-shortcuts-panel-button,
  .fontra-ui-shortcuts-panel-element:focus-within .fontra-ui-shortcuts-panel-button,
  .fontra-ui-shortcuts-panel-button.changed {
    opacity: unset;
  }
`);

// A command with its short cuts. Click one to record another, and press the keys.
class ShortCutElement extends HTMLElement {
  constructor(actionIdentifier) {
    super();
    this.classList.add("fontra-ui-shortcuts-panel-element");
    this.actionIdentifier = actionIdentifier;
    this.shortCutLabel = getActionListTitle(this.actionIdentifier);
    this.keysElement = html.div({ class: "fontra-ui-shortcuts-panel-keys" });
    this.append(
      html.span({ class: "fontra-ui-shortcuts-panel-label" }, [this.shortCutLabel]),
      this.keysElement
    );
    this.update();
  }

  matchesSearch(query) {
    return matchesShortCutSearch(query, {
      title: this.shortCutLabel,
      topic: getTopicTitle(this.actionIdentifier),
      shortCutLabels: this.groups.map(([first]) => getShortCutRepresentation(first)),
    });
  }

  update() {
    this.groups = groupShortCuts(getShortCuts(this.actionIdentifier));
    const { customShortCuts } = getActionInfo(this.actionIdentifier);
    const slots = this.groups.length ? this.groups : [[]];
    this.keysElement.replaceChildren(
      ...slots.flatMap((group, index) => [
        this.makeKeyField(group, index),
        ...(group.length
          ? [
              this.makeButton("shortcuts.tooltip.clear", "/tabler-icons/x.svg", () =>
                this.save(this.getShortCutsWith(index, []))
              ),
            ]
          : []),
      ]),
      ...(this.groups.length
        ? [
            this.makeButton("shortcuts.tooltip.add", "/images/plus.svg", () =>
              this.add()
            ),
          ]
        : []),
      ...(customShortCuts
        ? [
            this.makeButton(
              "shortcuts.tooltip.reset-to-default",
              "/tabler-icons/refresh.svg",
              () => this.reset(),
              "changed"
            ),
          ]
        : [])
    );
  }

  makeButton(titleKey, src, onclick, extraClass = "") {
    const title = translate(titleKey);
    return html.button(
      {
        type: "button",
        class: `fontra-ui-shortcuts-panel-button ${extraClass}`,
        title,
        ariaLabel: `${title}: ${this.shortCutLabel}`,
        onclick,
      },
      [html.createDomElement("inline-svg", { src })]
    );
  }

  makeKeyField(group, index) {
    const label = getShortCutRepresentation(group[0]);
    const field = html.button(
      {
        type: "button",
        class: "fontra-ui-shortcuts-panel-input",
        title: translate("shortcuts.tooltip.click-and-record"),
        ariaLabel: `${this.shortCutLabel}: ${label}`,
        onclick: () => {
          field.classList.add("recording");
          field.textContent = translate("shortcuts.recording");
        },
        onkeydown: (event) => this.handleKeyDown(event, field, index),
        onkeyup: (event) => {
          if (field.classList.contains("recording")) {
            event.preventDefault();
            this.showPressedKeys(event, field);
          }
        },
        onblur: () => {
          field.classList.remove("recording");
          field.textContent = label;
        },
      },
      [label]
    );
    return field;
  }

  showPressedKeys(event, field) {
    const { baseKey, ...modifiers } = getShortCutFromEvent(event);
    field.textContent =
      getShortCutRepresentation(modifiers) || translate("shortcuts.recording");
  }

  async handleKeyDown(event, field, index) {
    if (!field.classList.contains("recording")) {
      return; // Enter and the space bar start the recording, tab goes on
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) {
      return;
    }
    if (event.key === "Escape") {
      field.blur();
      field.focus();
      return;
    }
    const shortCut = getShortCutFromEvent(event);
    if (!shortCut.baseKey) {
      this.showPressedKeys(event, field);
      return;
    }
    field.blur();
    await this.save(this.getShortCutsWith(index, [shortCut]), [shortCut]);
    this.update();
    this.keysElement
      .querySelectorAll(".fontra-ui-shortcuts-panel-input")
      [index]?.focus();
  }

  // The short cuts of this command, with something else at one place
  getShortCutsWith(index, shortCuts) {
    // Pressing a short cut that this command has already doesn't add it twice
    const groups = this.groups.map((group) =>
      group.filter(
        (old) => !shortCuts.some((shortCut) => isSameShortCut(old, shortCut))
      )
    );
    groups[index] = shortCuts;
    return groups.flat();
  }

  add() {
    const field = this.makeKeyField([], this.groups.length);
    const fields = this.keysElement.querySelectorAll(
      ".fontra-ui-shortcuts-panel-input"
    );
    // After the last one, and the button that clears it
    fields[fields.length - 1].nextSibling.after(field);
    field.focus();
    field.click();
    field.addEventListener("blur", () => field.remove());
  }

  save(shortCuts, newShortCuts = []) {
    // Only what is new can be in the way of something else
    return changeShortCuts(this.actionIdentifier, newShortCuts, shortCuts);
  }

  reset() {
    const { defaultShortCuts } = getActionInfo(this.actionIdentifier);
    return changeShortCuts(this.actionIdentifier, defaultShortCuts ?? [], null);
  }
}

customElements.define("shortcut-element", ShortCutElement);
