// Saved versions of a font, and copies of it. The versions themselves are kept by the
// server, see versions.py.

import {
  askString,
  dialogSetup,
  message,
} from "@fontra/web-components/modal-dialog.js";
import { registerActionCallbacks } from "./actions.js";
import { applicationSettingsController } from "./application-settings.js";
import { VersionError } from "./errors.js";
import * as html from "./html-utils.js";
import { SimpleElement } from "./html-utils.js";
import { languageController, translate } from "./localization.js";
import {
  copyLocalData,
  getSiblingIdentifier,
  groupByDay,
} from "./font-versions-support.js";
import { packProject } from "./pack-project.js";
import { getFontName } from "./utils.ts";

const PREVIEWS_PER_PAGE = 60; // the server gives at most 100 at once
const SAVED_MESSAGE_TIMEOUT = 1500;

export function registerVersionActions(fontController, projectIdentifier) {
  registerActionCallbacks("action.save-version", () => saveVersion(fontController));
  registerActionCallbacks("action.version-history", () =>
    showVersionHistory(fontController, projectIdentifier)
  );
  registerActionCallbacks("action.duplicate-font", () =>
    duplicateFont(fontController, projectIdentifier)
  );
  registerActionCallbacks("action.pack-project", () =>
    packProject(fontController, { formatSize, showError })
  );
}

export async function saveVersion(fontController) {
  const name = await askString(translate("versions.save.question"));
  if (!name?.trim()) {
    return;
  }
  try {
    await fontController.versionCommand("saveVersion", { name });
  } catch (error) {
    await showError(translate("versions.save.failed"), error);
    return;
  }
  const dialog = await dialogSetup(
    translate("versions.save.done", name.trim()),
    null,
    [{ title: translate("dialog.okay"), isDefaultButton: true }],
    SAVED_MESSAGE_TIMEOUT
  );
  await dialog.run();
}

/**
 * Ask for a name, copy the font or a version of it, and open the copy.
 */
export async function duplicateFont(fontController, projectIdentifier, version = null) {
  let name = translate(
    "versions.duplicate.default-name",
    getFontName(projectIdentifier)
  );
  let relativePath;
  while (relativePath === undefined) {
    name = await askString(
      version
        ? translate("versions.duplicate.question-version", getVersionTitle(version))
        : translate("versions.duplicate.question"),
      name
    );
    if (!name) {
      return;
    }
    try {
      relativePath = await fontController.versionCommand("duplicate", {
        name,
        identifier: version?.identifier ?? null,
      });
    } catch (error) {
      await showError(translate("versions.duplicate.failed"), error);
      if (!["exists", "bad-file-name"].includes(error.key)) {
        return;
      }
    }
  }

  const copyIdentifier = getSiblingIdentifier(projectIdentifier, relativePath);
  copyLocalData(projectIdentifier, copyIdentifier);

  const url = `/fontoverview.html?project=${encodeURIComponent(copyIdentifier)}`;
  if (!window.open(url, "_blank")) {
    // Browsers don't allow this if copying took more than a few seconds
    const dialog = await dialogSetup(translate("versions.duplicate.done"), null, [
      { title: translate("dialog.cancel"), isCancelButton: true },
      { title: translate("versions.open"), isDefaultButton: true, resultValue: true },
    ]);
    if (await dialog.run()) {
      window.open(url, "_blank");
    }
  }
}

export function getVersionTitle(version) {
  return version.name || translate(`versions.reason.${version.reason || "interval"}`);
}

function getErrorMessage(error) {
  if (!(error instanceof VersionError && error.key)) {
    return error.message || String(error);
  }
  // The keys of write errors are complete, as they are not only about versions
  const key = error.key.startsWith("write-error.")
    ? error.key
    : `versions.error.${error.key}`;
  return translate(key, ...error.arguments);
}

async function showError(headline, error) {
  console.error(error);
  await message(headline, getErrorMessage(error));
}

function groupVersionsByDay(versions) {
  return groupByDay(versions).map(({ date, age, versions }) => ({
    title: formatDay(date, age),
    versions,
  }));
}

function getLocale() {
  // The language of the app, and if possible the way of writing dates and times that
  // the user chose for the computer: "en" could be "en-GB"
  const language = languageController.model.language || "en";
  return (
    navigator.languages?.find((locale) => locale.split("-")[0] === language) ?? language
  );
}

function formatDay(date, age) {
  if (age === 0) {
    return translate("versions.today");
  } else if (age === 1) {
    return translate("versions.yesterday");
  }
  return date.toLocaleDateString(getLocale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

function formatTime(version) {
  return new Date(version.timestamp * 1000).toLocaleTimeString(getLocale(), {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDateTime(version) {
  return new Date(version.timestamp * 1000).toLocaleString(getLocale(), {
    dateStyle: "long",
    timeStyle: "short",
  });
}

function formatSize(numBytes) {
  const megaBytes = numBytes / 1e6;
  return new Intl.NumberFormat(getLocale(), {
    style: "unit",
    unit: "megabyte",
    maximumFractionDigits: megaBytes < 10 ? 1 : 0,
  }).format(megaBytes);
}

export async function showVersionHistory(fontController, projectIdentifier) {
  if (document.querySelector("font-version-history")) {
    return;
  }
  const history = new FontVersionHistory(fontController, projectIdentifier);
  document.body.append(history);
  await history.run();
  history.remove();
}

class FontVersionHistory extends SimpleElement {
  static styles = `
    dialog {
      box-sizing: border-box;
      width: min(68em, 94vw);
      height: min(46em, 90vh);
      padding: 0;
      overflow: hidden;
      font-size: 1rem;
      color: var(--ui-foreground-color);
      background-color: var(--ui-surface-color);
      border: 1px solid var(--ui-border-color);
      border-radius: calc(1.3 * var(--ui-radius-l));
      box-shadow: var(--ui-shadow-popup);
      outline: none;
    }

    dialog::backdrop {
      background-color: #8888;
    }

    .window {
      display: grid;
      grid-template-columns: minmax(13em, 19em) minmax(0, 1fr);
      height: 100%;
    }

    .side {
      display: grid;
      grid-template-rows: auto auto minmax(0, 1fr) auto;
      gap: 0.8em;
      min-height: 0;
      padding: 1.2em 0 1em 0;
      background-color: var(--ui-sunken-color);
      border-right: 1px solid var(--ui-border-color);
    }

    .side > * {
      padding: 0 1em;
    }

    h1, h2, h3 {
      margin: 0;
      font-size: 1em;
      font-weight: 600;
    }

    h1, h2 {
      font-size: 1.15em;
    }

    .save-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.4em;
    }

    .save-row input {
      min-width: 0;
      height: var(--ui-control-height);
      box-sizing: border-box;
      padding: 0 0.5em;
      color: var(--ui-foreground-color);
      background-color: var(--ui-field-color);
      border: 1px solid var(--ui-border-color);
      border-radius: var(--ui-radius-s);
      font: inherit;
    }

    button {
      min-height: var(--ui-control-height);
      padding: 0.2em 0.9em;
      color: var(--ui-foreground-color);
      background-color: var(--ui-field-color);
      border: 1px solid var(--ui-border-color);
      border-radius: var(--ui-radius-m);
      font: inherit;
      cursor: pointer;
      transition: 100ms;
    }

    button:hover {
      border-color: var(--ui-strong-border-color);
    }

    button:disabled {
      opacity: 0.45;
      cursor: default;
    }

    button.main {
      font-weight: 600;
      color: var(--accent-foreground-color);
      background-color: var(--accent-color);
      border-color: transparent;
    }

    input::placeholder {
      color: var(--ui-muted-color);
      opacity: 1;
    }

    :is(button, input):focus-visible {
      outline: 2px solid var(--accent-color);
      outline-offset: 1px;
    }

    .list {
      overflow-y: auto;
      padding: 0 0.6em;
    }

    .list h3 {
      padding: 0.8em 0.4em 0.3em 0.4em;
      font-size: 0.85em;
      font-weight: 400;
      color: var(--ui-muted-color);
    }

    .list h3:first-child {
      padding-top: 0;
    }

    .row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.6em;
      width: 100%;
      padding: 0.4em;
      text-align: left;
      background-color: transparent;
      border-color: transparent;
    }

    .row:hover {
      background-color: var(--ui-hover-color);
      border-color: transparent;
    }

    .row[aria-selected="true"] {
      background-color: var(--accent-soft-color);
    }

    .row .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 600;
    }

    .row.automatic .name {
      font-weight: 400;
    }

    .row .time, .hint {
      color: var(--ui-muted-color);
    }

    .hint {
      font-size: 0.85em;
    }

    .side label {
      display: flex;
      gap: 0.5em;
      align-items: center;
      margin-bottom: 0.3em;
    }

    .side input[type="checkbox"] {
      margin: 0;
      accent-color: var(--accent-color);
    }

    .detail {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr) auto;
      min-height: 0;
      min-width: 0;
    }

    .detail > * {
      padding: 1.2em;
    }

    .header {
      display: flex;
      gap: 0.4em;
      align-items: start;
      padding-right: 3.4em; /* the close button */
    }

    .header > :first-child {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .close {
      position: absolute;
      top: 1.1em;
      right: 1.1em;
      width: 2em;
      height: 2em;
      padding: 0;
      background-color: transparent;
      border-color: transparent;
    }

    .close:hover {
      background-color: var(--ui-hover-color);
    }

    .close inline-svg {
      display: block;
      width: 1.2em;
      height: 1.2em;
      margin: auto;
    }

    .changes {
      overflow-y: auto;
      padding-top: 0;
      padding-bottom: 0;
    }

    .changes p {
      margin: 0 0 0.8em 0;
    }

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3em 1.2em;
      margin-bottom: 0.8em;
    }

    .legend span::before {
      content: "";
      display: inline-block;
      box-sizing: border-box;
      width: 0.8em;
      height: 0.8em;
      margin-right: 0.4em;
      vertical-align: -0.05em;
    }

    .legend .now::before {
      background-color: var(--ui-foreground-color);
      opacity: 0.28;
    }

    .legend .version::before {
      border: 1.5px solid var(--accent-color);
    }

    .glyphs {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(8.4em, 1fr));
      gap: 0.6em;
    }

    .glyph {
      display: grid;
      grid-template-rows: 7em auto auto;
      gap: 0.1em;
      min-width: 0;
      padding: 0.5em;
      text-align: left;
    }

    .glyph[aria-pressed="true"] {
      background-color: var(--accent-soft-color);
      border-color: var(--accent-color);
    }

    .glyph svg {
      width: 100%;
      height: 100%;
    }

    .glyph svg .now {
      fill: var(--ui-foreground-color);
      fill-opacity: 0.28;
    }

    .glyph svg .version {
      fill: none;
      stroke: var(--accent-color);
      stroke-width: 1.5px;
      vector-effect: non-scaling-stroke;
    }

    .glyph div {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .more {
      margin: 0.8em 0;
    }

    .footer {
      display: flex;
      flex-wrap: wrap;
      gap: 0.6em;
      align-items: center;
      justify-content: end;
      padding-top: 0.8em;
      padding-bottom: 1em;
      border-top: 1px solid var(--ui-border-color);
    }

    .footer .status {
      flex: 1 1 14em;
    }
  `;

  constructor(fontController, projectIdentifier) {
    super();
    this.fontController = fontController;
    this.projectIdentifier = projectIdentifier;
    this.versions = [];
    this.selectedIdentifier = null;
    this.selectedGlyphNames = new Set();
    this.changes = null;
    this.isBusy = false;

    this.nameInput = html.input({
      type: "text",
      placeholder: translate("versions.name"),
      ariaLabel: translate("versions.name"),
      oninput: () => this.updateButtons(),
      onkeydown: (event) => {
        if (event.key === "Enter" && !event.isComposing) {
          this.saveVersion();
        }
      },
    });
    this.saveButton = html.button({ onclick: () => this.saveVersion() }, [
      translate("versions.save"),
    ]);
    this.listElement = html.div({
      class: "list",
      role: "listbox",
      ariaLabel: translate("versions.title"),
      onkeydown: (event) => this.handleListKey(event),
    });
    this.sizeElement = html.div({ class: "hint" });
    this.headerElement = html.div({ class: "header" });
    this.changesElement = html.div({ class: "changes" });
    this.statusElement = html.div({ class: "status", role: "status" });
    this.copyButton = html.button({ onclick: () => this.openAsCopy() }, [
      translate("versions.open-as-copy"),
    ]);
    this.restoreButton = html.button({ class: "main", onclick: () => this.restore() });

    const automaticCheckbox = html.input({
      type: "checkbox",
      checked: applicationSettingsController.model.automaticVersions,
      onchange: (event) => {
        applicationSettingsController.model.automaticVersions = event.target.checked;
      },
    });

    this.dialogElement = html.createDomElement("dialog", { tabindex: -1 }, [
      html.div({ class: "window" }, [
        html.div({ class: "side" }, [
          html.h1({}, [translate("versions.title")]),
          html.div({ class: "save-row" }, [this.nameInput, this.saveButton]),
          this.listElement,
          html.div({}, [
            html.label({ title: translate("versions.automatic.hint") }, [
              automaticCheckbox,
              translate("versions.automatic"),
            ]),
            this.sizeElement,
          ]),
        ]),
        html.div({ class: "detail" }, [
          this.headerElement,
          this.changesElement,
          html.div({ class: "footer" }, [
            this.statusElement,
            this.copyButton,
            this.restoreButton,
          ]),
        ]),
      ]),
      html.button(
        {
          class: "close",
          title: translate("versions.close"),
          ariaLabel: translate("versions.close"),
          onclick: () => this.dialogElement.close(),
        },
        [html.createDomElement("inline-svg", { src: "/tabler-icons/x.svg" })]
      ),
    ]);
    this.dialogElement.addEventListener("keydown", (event) => {
      // The shortcuts of the page behind this window should not work
      event.stopPropagation();
      if (event.key === "Escape" && !event.isComposing) {
        // Browsers do this too, but not if the page looked at the key first
        event.preventDefault();
        this.dialogElement.close();
      }
    });
    let downInBackdrop = false;
    this.dialogElement.addEventListener("pointerdown", (event) => {
      downInBackdrop = event.target === this.dialogElement;
    });
    this.dialogElement.addEventListener("pointerup", (event) => {
      if (downInBackdrop && event.target === this.dialogElement) {
        this.dialogElement.close();
      }
    });
    this.shadowRoot.append(this.dialogElement);
  }

  async run() {
    const closed = new Promise((resolve) =>
      this.dialogElement.addEventListener("close", resolve, { once: true })
    );
    this.dialogElement.showModal();
    this.nameInput.focus();
    this.updateButtons();
    await this.reload();
    await closed;
  }

  get selectedVersion() {
    return this.versions.find(
      ({ identifier }) => identifier === this.selectedIdentifier
    );
  }

  // Run something that should not be interrupted. Returns true if it succeeded.
  async perform(headline, func, status = "") {
    if (this.isBusy) {
      return false;
    }
    this.isBusy = true;
    this.statusElement.textContent = status;
    this.updateButtons();
    try {
      await func();
      this.statusElement.textContent = "";
      return true;
    } catch (error) {
      this.statusElement.textContent = "";
      await showError(headline, error);
      return false;
    } finally {
      this.isBusy = false;
      this.updateButtons();
    }
  }

  async reload(selectIdentifier = this.selectedIdentifier) {
    let result;
    try {
      result = await this.fontController.versionCommand("getVersions");
    } catch (error) {
      await showError(translate("versions.title"), error);
      return;
    }
    this.versions = result.versions;
    this.sizeElement.textContent = this.versions.length
      ? translate("versions.size", formatSize(result.size))
      : "";
    const exists = this.versions.some((v) => v.identifier === selectIdentifier);
    this.selectedIdentifier = exists
      ? selectIdentifier
      : (this.versions[0]?.identifier ?? null);
    this.updateList();
    await this.updateDetail();
  }

  updateList() {
    this.listElement.replaceChildren(
      ...groupVersionsByDay(this.versions).flatMap(({ title, versions }) => [
        html.h3({}, [title]),
        ...versions.map((version) => {
          const isSelected = version.identifier === this.selectedIdentifier;
          const row = html.button(
            {
              class: "row",
              role: "option",
              ariaSelected: `${isSelected}`,
              tabindex: isSelected ? 0 : -1,
              title: getVersionTitle(version),
              onclick: () => this.select(version.identifier),
            },
            [
              html.span({ class: "name" }, [getVersionTitle(version)]),
              html.span({ class: "time" }, [formatTime(version)]),
            ]
          );
          row.classList.toggle("automatic", version.isAutomatic);
          row.dataset.identifier = version.identifier;
          return row;
        }),
      ])
    );
  }

  handleListKey(event) {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    const index = this.versions.indexOf(this.selectedVersion);
    const version = this.versions[index + step];
    if (version && !this.isBusy) {
      this.select(version.identifier);
      this.listElement.querySelector('[aria-selected="true"]').focus();
    }
  }

  select(identifier) {
    if (this.isBusy || identifier === this.selectedIdentifier) {
      return;
    }
    this.selectedIdentifier = identifier;
    this.statusElement.textContent = "";
    for (const row of this.listElement.querySelectorAll(".row")) {
      const isSelected = row.dataset.identifier === identifier;
      row.ariaSelected = `${isSelected}`;
      row.tabIndex = isSelected ? 0 : -1;
    }
    this.updateDetail();
  }

  async updateDetail() {
    const version = this.selectedVersion;
    this.selectedGlyphNames.clear();
    this.changes = null;
    this.updateButtons();

    if (!version) {
      this.headerElement.replaceChildren(
        html.div({}, [html.h2({}, [translate("versions.none.title")])])
      );
      this.changesElement.replaceChildren(html.p({}, [translate("versions.none")]));
      return;
    }

    this.headerElement.replaceChildren(
      html.div({}, [
        html.h2({}, [getVersionTitle(version)]),
        html.div({ class: "hint" }, [formatDateTime(version)]),
      ]),
      html.button({ onclick: () => this.renameVersion(version) }, [
        translate(version.isAutomatic ? "versions.keep" : "versions.rename"),
      ]),
      html.button({ onclick: () => this.deleteVersion(version) }, [
        translate("dialog.delete"),
      ])
    );
    this.changesElement.replaceChildren(
      html.div({ class: "hint" }, [translate("versions.comparing")])
    );

    const isCurrent = () => version.identifier === this.selectedIdentifier;
    let changes;
    try {
      changes = await this.fontController.versionCommand("compareVersion", {
        identifier: version.identifier,
      });
    } catch (error) {
      if (isCurrent()) {
        this.changesElement.replaceChildren(getErrorMessage(error));
      }
      return;
    }
    if (!isCurrent()) {
      return;
    }
    this.changes = changes;
    this.updateButtons();
    await this.showChanges(version, changes, isCurrent);
  }

  async showChanges(version, { glyphNames, others }, isCurrent) {
    if (!glyphNames.length && !others.length) {
      this.changesElement.replaceChildren(html.p({}, [translate("versions.same")]));
      return;
    }

    const elements = [];
    if (others.length) {
      const names = others.map((key) => translate(`versions.other.${key}`));
      const list = new Intl.ListFormat(getLocale()).format(names);
      elements.push(html.p({}, [translate("versions.others-changed", list)]));
    }
    const glyphsElement = html.div({ class: "glyphs" });
    const moreButton = html.button({ class: "more", onclick: () => showMore() }, [
      translate("versions.show-more"),
    ]);
    if (glyphNames.length) {
      elements.push(
        html.p({}, [
          glyphNames.length === 1
            ? translate("versions.glyph-changed")
            : translate("versions.glyphs-changed", glyphNames.length),
        ]),
        html.div({ class: "legend hint" }, [
          html.span({ class: "now" }, [translate("versions.legend.now")]),
          html.span({ class: "version" }, [translate("versions.legend.version")]),
        ]),
        glyphsElement,
        moreButton
      );
    }
    this.changesElement.replaceChildren(...elements);
    this.changesElement.scrollTop = 0;

    let numShown = 0;
    const showMore = async () => {
      moreButton.hidden = true;
      const names = glyphNames.slice(numShown, numShown + PREVIEWS_PER_PAGE);
      numShown += names.length;
      let previews;
      try {
        previews = await this.fontController.versionCommand("getPreviews", {
          identifier: version.identifier,
          glyphNames: names,
        });
      } catch (error) {
        // Restoring is still possible
        console.error(error);
        previews = { unitsPerEm: 1000, glyphs: {} };
      }
      if (isCurrent()) {
        for (const name of names) {
          glyphsElement.append(
            this.makeGlyphButton(name, previews.glyphs[name] ?? {}, previews.unitsPerEm)
          );
        }
        moreButton.hidden = numShown >= glyphNames.length;
      }
    };
    await showMore();
  }

  makeGlyphButton(glyphName, preview, unitsPerEm) {
    const button = html.button(
      {
        class: "glyph",
        ariaPressed: "false",
        title: glyphName,
        onclick: () => {
          const isSelected = !this.selectedGlyphNames.delete(glyphName);
          if (isSelected) {
            this.selectedGlyphNames.add(glyphName);
          }
          button.ariaPressed = `${isSelected}`;
          this.updateButtons();
        },
      },
      [
        makePreviewSVG(preview, unitsPerEm),
        html.div({}, [glyphName]),
        html.div({ class: "hint" }, [getPreviewNote(preview)]),
      ]
    );
    return button;
  }

  updateButtons() {
    const canRestore = !!(
      this.changes?.glyphNames.length || this.changes?.others.length
    );
    const numGlyphs = this.selectedGlyphNames.size;
    this.saveButton.disabled = this.isBusy || !this.nameInput.value.trim();
    this.copyButton.disabled = this.isBusy || !this.selectedVersion;
    this.restoreButton.disabled = this.isBusy || !canRestore;
    this.restoreButton.textContent =
      numGlyphs === 0
        ? translate("versions.restore")
        : numGlyphs === 1
          ? translate("versions.restore-glyph", [...this.selectedGlyphNames][0])
          : translate("versions.restore-glyphs", numGlyphs);
    for (const button of this.headerElement.querySelectorAll("button")) {
      button.disabled = this.isBusy;
    }
    if (this.shadowRoot.activeElement?.disabled) {
      // A disabled button swallows all keys, also Escape
      this.dialogElement.focus();
    }
  }

  async saveVersion() {
    const name = this.nameInput.value.trim();
    if (!name) {
      return;
    }
    let version;
    const succeeded = await this.perform(
      translate("versions.save.failed"),
      async () => {
        version = await this.fontController.versionCommand("saveVersion", { name });
      }
    );
    if (succeeded) {
      this.nameInput.value = "";
      this.updateButtons();
      await this.reload(version.identifier);
    }
  }

  async renameVersion(version) {
    const name = await askString(translate("versions.rename.question"), version.name);
    if (!name?.trim()) {
      return;
    }
    const { identifier } = version;
    const succeeded = await this.perform(translate("versions.rename.failed"), () =>
      this.fontController.versionCommand("renameVersion", { identifier, name })
    );
    if (succeeded) {
      await this.reload();
    }
  }

  async deleteVersion(version) {
    const dialog = await dialogSetup(
      translate("versions.delete.question", getVersionTitle(version)),
      `${formatDateTime(version)}\n${translate("versions.delete.warning")}`,
      [
        { title: translate("dialog.cancel"), isCancelButton: true },
        { title: translate("dialog.delete"), isDefaultButton: true, resultValue: true },
      ]
    );
    if (!(await dialog.run())) {
      return;
    }
    const index = this.versions.indexOf(version);
    const next = this.versions[index + 1] ?? this.versions[index - 1];
    const { identifier } = version;
    const succeeded = await this.perform(translate("versions.delete.failed"), () =>
      this.fontController.versionCommand("deleteVersion", { identifier })
    );
    if (succeeded) {
      await this.reload(next?.identifier);
    }
  }

  async restore() {
    const { identifier } = this.selectedVersion;
    const glyphNames = [...this.selectedGlyphNames];
    const succeeded = await this.perform(
      translate("versions.restore.failed"),
      () =>
        glyphNames.length
          ? this.fontController.versionCommand("restoreGlyphs", {
              identifier,
              glyphNames,
            })
          : this.fontController.versionCommand("restoreVersion", { identifier }),
      translate("versions.restoring")
    );
    await this.reload(identifier);
    if (succeeded) {
      this.statusElement.textContent = translate("versions.restored");
    }
  }

  async openAsCopy() {
    await duplicateFont(
      this.fontController,
      this.projectIdentifier,
      this.selectedVersion
    );
  }
}

function getPreviewNote({ old, new: now, sourceName }) {
  if (old && !now) {
    return translate("versions.glyph.deleted");
  } else if (now && !old) {
    return translate("versions.glyph.added");
  } else if (!old) {
    return translate("versions.glyph.no-preview");
  } else if (old.path === now.path && old.xAdvance === now.xAdvance) {
    return translate("versions.glyph.other");
  }
  const notes = sourceName ? [sourceName] : [];
  if (old.xAdvance !== now.xAdvance) {
    const [oldWidth, newWidth] = [old, now].map(({ xAdvance }) => Math.round(xAdvance));
    notes.push(translate("versions.glyph.width", oldWidth, newWidth));
  }
  return notes.join(", ");
}

const svgNamespace = "http://www.w3.org/2000/svg";

function makePreviewSVG({ old, new: now }, unitsPerEm) {
  const svg = document.createElementNS(svgNamespace, "svg");
  const width = Math.max(old?.xAdvance ?? 0, now?.xAdvance ?? 0, unitsPerEm / 4);
  // From 30% below to 100% above the baseline
  svg.setAttribute("viewBox", `0 ${-unitsPerEm} ${width} ${unitsPerEm * 1.3}`);
  svg.setAttribute("aria-hidden", "true");
  for (const [className, outline] of [
    ["now", now],
    ["version", old],
  ]) {
    if (outline?.path) {
      const path = document.createElementNS(svgNamespace, "path");
      path.setAttribute("class", className);
      path.setAttribute("d", outline.path);
      path.setAttribute("transform", "scale(1 -1)");
      svg.append(path);
    }
  }
  return svg;
}

customElements.define("font-version-history", FontVersionHistory);
