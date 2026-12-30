import * as html from "@fontra/core/html-utils.js";
import {
  KERN_PAIR_KIND_EXCEPTION,
  KERN_PAIR_KIND_GROUP,
  KERN_PAIR_KIND_GROUP_GLYPH,
  KERN_PAIR_KIND_GLYPH,
  compressKerningData,
  listKerningPairs,
} from "@fontra/core/kerning-utils.js";
import { translate } from "@fontra/core/localization.js";
import { throttleCalls } from "@fontra/core/utils.ts";
import { message } from "@fontra/web-components/modal-dialog.js";
import Panel from "./panel.js";

const MAX_UNGROUPED_TO_SHOW = 80;
const MAX_PAIRS_TO_SHOW = 400;

const PAIR_KIND_LABELS = {
  [KERN_PAIR_KIND_GROUP]: "sidebar.kerning-manager.kind.group",
  [KERN_PAIR_KIND_GROUP_GLYPH]: "sidebar.kerning-manager.kind.group-glyph",
  [KERN_PAIR_KIND_EXCEPTION]: "sidebar.kerning-manager.kind.exception",
  [KERN_PAIR_KIND_GLYPH]: "sidebar.kerning-manager.kind.glyph",
};

export default class KerningManagerPanel extends Panel {
  identifier = "kerning-manager";
  iconPath = "/images/tool-kerning.svg";

  static styles = `
    .kerning-manager-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5em;
    }

    .kerning-manager-actions {
      display: flex;
      gap: 0.3em;
      flex-wrap: wrap;
    }

    .kerning-manager-actions > button {
      font: inherit;
      color: var(--text-input-foreground-color);
      background-color: var(--text-input-background-color);
      border: none;
      border-radius: 0.35em;
      padding: 0.25em 0.8em;
      cursor: pointer;
    }

    .kerning-manager-summary {
      font-size: 0.9em;
      opacity: 0.8;
      padding-top: 0;
    }

    .kerning-manager-controls {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4em 0.6em;
      align-items: center;
      padding-top: 0;
      padding-bottom: 0;
    }

    #kerning-manager-filter {
      background-color: var(--text-input-background-color);
      color: var(--text-input-foreground-color);
      border-radius: 0.25em;
      border: 1px solid var(--ui-border-color);
      outline: none;
      padding: 0.2em 0.4em;
      flex: 1 1 10em;
      min-width: 0;
      font-family: fontra-ui-regular, sans-serif;
    }

    .kerning-manager-exceptions-only {
      display: flex;
      align-items: center;
      gap: 0.25em;
      white-space: nowrap;
      font-size: 0.9em;
    }

    .kerning-manager-section-title {
      font-weight: bold;
      margin: 0.6em 0 0.3em 0;
    }

    .kerning-side-columns {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5em), 1fr));
      gap: 0.5em;
    }

    .kerning-side-columns > * {
      min-width: 0;
    }

    .kerning-side-title {
      font-weight: bold;
      font-size: 0.85em;
      opacity: 0.8;
      margin-bottom: 0.2em;
    }

    .kerning-group {
      border: 1px solid var(--horizontal-rule-color, #8884);
      border-radius: 0.3em;
      padding: 0.25em 0.35em;
      margin-bottom: 0.35em;
      min-height: 1.6em;
    }

    .kerning-group.drop-target {
      outline: 2px solid var(--accent-color, #08f);
      outline-offset: -1px;
    }

    .kerning-group-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.3em;
      font-size: 0.85em;
      margin-bottom: 0.2em;
      overflow-wrap: anywhere;
    }

    .kerning-group-count {
      opacity: 0.65;
      font-size: 0.85em;
    }

    .kerning-group-glyphs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.2em;
    }

    .kerning-glyph-chip {
      display: inline-flex;
      align-items: center;
      box-sizing: border-box;
      max-width: 100%;
      gap: 0.15em;
      padding: 0.05em 0.3em;
      border-radius: 0.25em;
      background-color: var(--ui-element-background-color, #8881);
      border: 0.5px solid var(--horizontal-rule-color, #8884);
      font-size: 0.85em;
      cursor: grab;
      user-select: none;
      white-space: nowrap;
    }

    .kerning-glyph-name {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .kerning-glyph-chip.dragging {
      opacity: 0.4;
    }

    .kerning-glyph-remove {
      appearance: none;
      border: none;
      background: none;
      color: inherit;
      cursor: pointer;
      padding: 0 0.15em;
      font-size: 0.9em;
      line-height: 1;
      opacity: 0.65;
    }

    .kerning-glyph-remove:hover {
      opacity: 1;
    }

    .kerning-ungrouped {
      border: 1px dashed var(--horizontal-rule-color, #8886);
      border-radius: 0.3em;
      padding: 0.25em 0.35em;
      margin-top: 0.3em;
    }

    .kerning-ungrouped.drop-target {
      outline: 2px solid var(--accent-color, #08f);
      outline-offset: -1px;
    }

    .kerning-ungrouped-glyphs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.2em;
      max-height: 7em;
      overflow: hidden auto;
    }

    .kerning-pair {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      gap: 0.15em 0.4em;
      align-items: center;
      padding: 0.25em 0.1em;
      border-bottom: 0.5px solid var(--horizontal-rule-color, #8883);
      font-size: 0.9em;
    }

    .kerning-pair-names {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .kerning-pair-values {
      grid-column: 1 / -1;
      font-size: 0.85em;
      opacity: 0.7;
      overflow-wrap: anywhere;
    }

    .kerning-pair-kind {
      font-size: 0.75em;
      padding: 0.05em 0.35em;
      border-radius: 0.6em;
      white-space: nowrap;
      background-color: #8883;
    }

    .kerning-pair-kind.kind-exception {
      background-color: #ff950033;
      color: #c46a00;
    }

    .kerning-pair-delete {
      appearance: none;
      border: none;
      background: none;
      color: inherit;
      cursor: pointer;
      padding: 0 0.2em;
      font-size: 1em;
      line-height: 1;
      opacity: 0.6;
    }

    .kerning-pair-delete:hover {
      opacity: 1;
    }

    .kerning-manager-note {
      font-size: 0.8em;
      opacity: 0.7;
      margin: 0.2em 0;
    }
  `;

  constructor(editorController) {
    super(editorController);
    this.sceneController = editorController.sceneController;
    this._filterText = "";
    this._exceptionsOnly = false;
    this.kerningController = null;
    this.throttledUpdate = throttleCalls(() => this.update(), 100);
    this.fontController.addChangeListener({ kerning: null }, () =>
      this.throttledUpdate()
    );
    this.fontController.addChangeListener({ glyphMap: null }, () =>
      this.throttledUpdate()
    );
    this.summaryElement = this.contentElement.querySelector("#kerning-manager-summary");
    this.contentArea = this.contentElement.querySelector("#kerning-manager-content");
  }

  getContentElement() {
    return html.div({ class: "panel" }, [
      html.div({ class: "panel-section kerning-manager-header" }, [
        html.b({ class: "panel-title" }, [translate("sidebar.kerning-manager.title")]),
        html.div({ class: "kerning-manager-actions" }, [
          html.button(
            {
              id: "kerning-manager-compress",
              title: translate("sidebar.kerning-manager.compress-tooltip"),
              onclick: () => this.compressPairs(),
            },
            [translate("sidebar.kerning-manager.compress")]
          ),
          html.button(
            {
              id: "kerning-manager-refresh",
              onclick: () => this.update(),
            },
            [translate("sidebar.kerning-manager.refresh")]
          ),
        ]),
      ]),
      html.div({
        class: "panel-section kerning-manager-summary",
        id: "kerning-manager-summary",
      }),
      html.div({ class: "panel-section kerning-manager-controls" }, [
        html.input({
          id: "kerning-manager-filter",
          type: "text",
          placeholder: translate("sidebar.kerning-manager.filter-placeholder"),
          oninput: (event) => {
            this._filterText = event.target.value;
            this.throttledUpdate();
          },
        }),
        html.label({ class: "kerning-manager-exceptions-only" }, [
          html.input({
            type: "checkbox",
            onchange: (event) => {
              this._exceptionsOnly = event.target.checked;
              this.throttledUpdate();
            },
          }),
          translate("sidebar.kerning-manager.exceptions-only"),
        ]),
      ]),
      html.div(
        {
          class: "panel-section panel-section--flex panel-section--scrollable",
          id: "kerning-manager-content",
        },
        []
      ),
    ]);
  }

  async toggle(on, focus) {
    if (on) {
      await this.update();
    }
  }

  async update() {
    if (!this.contentArea) {
      return;
    }
    await this.fontController.ensureInitialized;
    const kerningController = await this.fontController.getKerningController("kern");
    this.kerningController = kerningController;

    const kernData = kerningController.kernData;
    const groupsSide1 = kernData.groupsSide1 || {};
    const groupsSide2 = kernData.groupsSide2 || {};
    const pairs = listKerningPairs(kerningController);

    const readOnly = this.fontController.readOnly;
    this.summaryElement.textContent = translate(
      "sidebar.kerning-manager.summary",
      Object.keys(groupsSide1).length,
      Object.keys(groupsSide2).length,
      pairs.length
    );
    const compressButton = this.contentElement.querySelector(
      "#kerning-manager-compress"
    );
    if (compressButton) {
      compressButton.disabled = readOnly;
    }

    const filterText = this._filterText.trim().toLowerCase();
    const content = [];
    content.push(
      ...this.renderGroupsSection(groupsSide1, groupsSide2, filterText, readOnly)
    );
    content.push(
      html.div({ class: "kerning-manager-section-title" }, [
        translate("sidebar.kerning-manager.pairs-title"),
      ])
    );
    content.push(...this.renderPairsSection(pairs, filterText, readOnly));
    this.contentArea.replaceChildren(...content);
  }

  renderGroupsSection(groupsSide1, groupsSide2, filterText, readOnly) {
    const elements = [];
    elements.push(
      html.div({ class: "kerning-manager-section-title" }, [
        translate("sidebar.kerning-manager.groups-title"),
      ]),
      html.div({ class: "kerning-side-columns" }, [
        this.renderGroupsColumn(groupsSide1, 1, filterText, readOnly),
        this.renderGroupsColumn(groupsSide2, 2, filterText, readOnly),
      ])
    );
    return elements;
  }

  renderGroupsColumn(groups, side, filterText, readOnly) {
    const glyphNames = Object.keys(this.fontController.glyphMap || {});
    const column = [
      html.div({ class: "kerning-side-title" }, [
        translate(
          side === 1
            ? "sidebar.kerning-manager.groups-side1"
            : "sidebar.kerning-manager.groups-side2"
        ),
      ]),
    ];

    const groupNames = Object.keys(groups).sort((a, b) => a.localeCompare(b));
    const groupedGlyphs = new Set();

    for (const groupName of groupNames) {
      const groupGlyphs = groups[groupName] || [];
      for (const glyphName of groupGlyphs) {
        groupedGlyphs.add(glyphName);
      }
      const matchesFilter =
        !filterText ||
        groupName.toLowerCase().includes(filterText) ||
        groupGlyphs.some((glyphName) => glyphName.toLowerCase().includes(filterText));
      if (!matchesFilter && filterText) {
        continue;
      }
      column.push(this.renderGroupBox(groupName, groupGlyphs, side, readOnly));
    }

    const ungrouped = glyphNames.filter((glyphName) => !groupedGlyphs.has(glyphName));
    const filteredUngrouped = filterText
      ? ungrouped.filter((glyphName) => glyphName.toLowerCase().includes(filterText))
      : ungrouped;
    const shownUngrouped = filteredUngrouped.slice(0, MAX_UNGROUPED_TO_SHOW);

    const ungroupedBox = html.div(
      {
        class: "kerning-ungrouped",
        title: readOnly
          ? ""
          : translate("sidebar.kerning-manager.ungrouped-drop-tooltip"),
        ondragover: (event) => {
          if (readOnly) {
            return;
          }
          event.preventDefault();
          event.currentTarget.classList.add("drop-target");
        },
        ondragleave: (event) => {
          event.currentTarget.classList.remove("drop-target");
        },
        ondrop: async (event) => {
          event.preventDefault();
          event.currentTarget.classList.remove("drop-target");
          const dragged = readDragData(event);
          if (!dragged || readOnly) {
            return;
          }
          // Dropping on the ungrouped area removes the glyph from the group
          // side it was dragged from.
          await this.setGlyphGroup(dragged.glyphName, "", dragged.side || side);
        },
      },
      [
        html.div({ class: "kerning-group-header" }, [
          html.span({}, [translate("sidebar.kerning-manager.ungrouped-title")]),
          html.span({ class: "kerning-group-count" }, [String(ungrouped.length)]),
        ]),
        html.div({ class: "kerning-ungrouped-glyphs" }, [
          ...shownUngrouped.map((glyphName) =>
            this.renderGlyphChip(glyphName, side, false, readOnly)
          ),
          ...(filteredUngrouped.length > shownUngrouped.length
            ? [
                html.div({ class: "kerning-manager-note" }, [
                  translate(
                    "sidebar.kerning-manager.ungrouped-truncated",
                    shownUngrouped.length,
                    filteredUngrouped.length
                  ),
                ]),
              ]
            : []),
        ]),
      ]
    );
    column.push(ungroupedBox);
    return html.div({}, column);
  }

  renderGroupBox(groupName, groupGlyphs, side, readOnly) {
    const groupElement = html.div(
      {
        "class": "kerning-group",
        "data-group-name": groupName,
        "data-side": side,
        // Allow dropping onto empty groups, too.
        "ondragover": (event) => {
          if (readOnly) {
            return;
          }
          event.preventDefault();
          event.currentTarget.classList.add("drop-target");
        },
        "ondragleave": (event) => {
          event.currentTarget.classList.remove("drop-target");
        },
        "ondrop": async (event) => {
          event.preventDefault();
          event.currentTarget.classList.remove("drop-target");
          const dragged = readDragData(event);
          if (!dragged || readOnly) {
            return;
          }
          await this.setGlyphGroup(dragged.glyphName, groupName, side);
        },
      },
      [
        html.div({ class: "kerning-group-header" }, [
          html.b({}, ["@" + groupName]),
          html.span({ class: "kerning-group-count" }, [String(groupGlyphs.length)]),
        ]),
        html.div({ class: "kerning-group-glyphs" }, [
          ...groupGlyphs.map((glyphName) =>
            this.renderGlyphChip(glyphName, side, true, readOnly)
          ),
        ]),
      ]
    );
    return groupElement;
  }

  renderGlyphChip(glyphName, side, removable, readOnly) {
    const chip = html.span(
      {
        class: "kerning-glyph-chip",
        draggable: !readOnly,
        title: `${glyphName}\n${translate("sidebar.kerning-manager.glyph-chip-tooltip")}`,
        ondragstart: (event) => {
          if (readOnly) {
            event.preventDefault();
            return;
          }
          event.currentTarget.classList.add("dragging");
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", JSON.stringify({ glyphName, side }));
        },
        ondragend: (event) => {
          event.currentTarget.classList.remove("dragging");
        },
      },
      [html.span({ class: "kerning-glyph-name" }, [glyphName])]
    );
    if (removable && !readOnly) {
      chip.appendChild(
        html.button(
          {
            class: "kerning-glyph-remove",
            title: translate("sidebar.kerning-manager.remove-from-group"),
            onclick: async (event) => {
              event.stopPropagation();
              await this.setGlyphGroup(glyphName, "", side);
            },
          },
          ["\u00d7"]
        )
      );
    }
    return chip;
  }

  renderPairsSection(pairs, filterText, readOnly) {
    const elements = [];
    let filteredPairs = pairs;
    if (this._exceptionsOnly) {
      filteredPairs = filteredPairs.filter(
        (pair) => pair.kind === KERN_PAIR_KIND_EXCEPTION
      );
    }
    if (filterText) {
      filteredPairs = filteredPairs.filter((pair) => {
        const leftGroup =
          this.kerningController.leftPairGroupMapping?.[pair.leftName] || "";
        const rightGroup =
          this.kerningController.rightPairGroupMapping?.[pair.rightName] || "";
        return (
          pair.leftName.toLowerCase().includes(filterText) ||
          pair.rightName.toLowerCase().includes(filterText) ||
          leftGroup.toLowerCase().includes(filterText) ||
          rightGroup.toLowerCase().includes(filterText)
        );
      });
    }

    if (!filteredPairs.length) {
      elements.push(
        html.div({ class: "kerning-manager-note" }, [
          translate("sidebar.kerning-manager.no-pairs"),
        ])
      );
      return elements;
    }

    const shownPairs = filteredPairs.slice(0, MAX_PAIRS_TO_SHOW);
    if (filteredPairs.length > shownPairs.length) {
      elements.push(
        html.div({ class: "kerning-manager-note" }, [
          translate(
            "sidebar.kerning-manager.pairs-truncated",
            shownPairs.length,
            filteredPairs.length
          ),
        ])
      );
    }

    for (const pair of shownPairs) {
      const kindLabelKey =
        PAIR_KIND_LABELS[pair.kind] || "sidebar.kerning-manager.kind.glyph";
      const valuesText = formatPairValues(this.kerningController, pair.sourceValues);
      const row = html.div({ class: "kerning-pair" }, [
        html.span(
          {
            class: "kerning-pair-names",
            title: pair.leftName + " " + pair.rightName,
          },
          [html.b({}, [pair.leftName]), " \u00b7 ", html.b({}, [pair.rightName])]
        ),
        html.span({ class: "kerning-pair-kind kind-" + pair.kind }, [
          translate(kindLabelKey),
        ]),
        html.button(
          {
            class: "kerning-pair-delete",
            title: translate("sidebar.kerning-manager.delete-pair"),
            disabled: readOnly,
            onclick: () => this.deletePair(pair.leftName, pair.rightName),
          },
          ["\u00d7"]
        ),
        html.span(
          {
            class: "kerning-pair-values",
            title: valuesText,
          },
          [valuesText]
        ),
      ]);
      elements.push(row);
    }
    return elements;
  }

  async deletePair(leftName, rightName) {
    if (this.fontController.readOnly) {
      return;
    }
    await this.fontController.performEdit(
      translate("sidebar.kerning-manager.delete-undo-label"),
      "kerning",
      (root) => {
        const values = root.kerning?.["kern"]?.values;
        const rightPairs = values?.[leftName];
        if (!rightPairs) {
          return;
        }
        delete rightPairs[rightName];
        if (!Object.keys(rightPairs).length) {
          delete values[leftName];
        }
      }
    );
    await this.update();
  }

  async setGlyphGroup(glyphName, groupName, side) {
    if (this.fontController.readOnly) {
      return;
    }
    groupName = (groupName || "").trim().replace(/^@/, "");
    const groupsProperty = side === 1 ? "groupsSide1" : "groupsSide2";
    await this.fontController.performEdit(
      translate("sidebar.kerning-manager.edit-group-undo-label"),
      "kerning",
      (root) => {
        if (!root.kerning) {
          root.kerning = {};
        }
        if (!root.kerning["kern"]) {
          root.kerning["kern"] = {
            sourceIdentifiers: [],
            groupsSide1: {},
            groupsSide2: {},
            values: {},
          };
        }
        const kernTable = root.kerning["kern"];
        if (!kernTable[groupsProperty]) {
          kernTable[groupsProperty] = {};
        }
        const groups = kernTable[groupsProperty];
        for (const existingGroupName of Object.keys(groups)) {
          if (existingGroupName === groupName) {
            continue;
          }
          const group = groups[existingGroupName];
          if (group && group.includes(glyphName)) {
            const newGroup = group.filter((name) => name !== glyphName);
            if (newGroup.length) {
              groups[existingGroupName] = newGroup;
            } else {
              delete groups[existingGroupName];
            }
          }
        }
        if (groupName) {
          const group = groups[groupName] ? [...groups[groupName]] : [];
          if (!group.includes(glyphName)) {
            group.push(glyphName);
            group.sort();
          }
          groups[groupName] = group;
        }
      }
    );
    this.kerningController?.clearCaches();
    await this.update();
  }

  async compressPairs() {
    if (this.fontController.readOnly) {
      return;
    }
    let result = { compressed: 0, skipped: 0 };
    await this.fontController.performEdit(
      translate("sidebar.kerning-manager.compress-undo-label"),
      "kerning",
      (root) => {
        const kernTable = root.kerning?.["kern"];
        if (!kernTable) {
          return;
        }
        if (!kernTable.sourceIdentifiers) {
          kernTable.sourceIdentifiers = [];
        }
        if (!kernTable.values) {
          kernTable.values = {};
        }
        const leftMapping = makeGlyphGroupMapping(kernTable.groupsSide1 || {});
        const rightMapping = makeGlyphGroupMapping(kernTable.groupsSide2 || {});
        result = compressKerningData(kernTable, leftMapping, rightMapping);
      }
    );
    this.kerningController?.clearCaches();
    await this.update();
    await message(
      translate("sidebar.kerning-manager.compress-title"),
      translate(
        "sidebar.kerning-manager.compress-result",
        result.compressed,
        result.skipped
      )
    );
  }
}

function makeGlyphGroupMapping(groups) {
  const mapping = {};
  for (const [groupName, glyphNames] of Object.entries(groups)) {
    for (const glyphName of glyphNames) {
      mapping[glyphName] = groupName;
    }
  }
  return mapping;
}

function formatPairValues(kerningController, sourceValues) {
  const sourceIdentifiers = kerningController.sourceIdentifiers || [];
  const parts = [];
  for (let i = 0; i < sourceValues.length; i++) {
    const value = sourceValues[i];
    if (value == null) {
      continue;
    }
    const sourceName = sourceIdentifiers[i] || "#" + (i + 1);
    parts.push(sourceName + ": " + value);
  }
  return parts.join(", ") || translate("sidebar.kerning-manager.pair-values-zero");
}

function readDragData(event) {
  try {
    const text = event.dataTransfer?.getData("text/plain");
    if (!text) {
      return null;
    }
    const data = JSON.parse(text);
    if (!data || typeof data.glyphName !== "string") {
      return null;
    }
    return data;
  } catch (e) {
    return null;
  }
}

customElements.define("panel-kerning-manager", KerningManagerPanel);
