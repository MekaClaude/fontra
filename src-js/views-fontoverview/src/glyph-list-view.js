// A list view for the font overview: one row per glyph, with its character,
// Unicode value, category, advance width, interpolation compatibility and
// note. Rows load their data lazily when they scroll into view, like the glyph
// cells do.

import { getGlyphInfoFromCodePoint } from "@fontra/core/glyph-data.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { checkOutline } from "@fontra/core/outline-checks.js";
import { difference, union } from "@fontra/core/set-ops.js";
import { makeUPlusStringFromCodePoint } from "@fontra/core/utils.ts";

const ROW_CHUNK_SIZE = 300;
const ROW_LOOK_AHEAD = 150;

export class GlyphListView extends HTMLElement {
  constructor(fontController, settingsController, options) {
    super();

    this.fontController = fontController;
    this.settingsController = settingsController;
    this.locationKey = options?.locationKey || "fontLocationSourceMapped";
    this.glyphSelectionKey = options?.glyphSelectionKey || "glyphSelection";
    this.closedGlyphSectionsKey =
      options?.closedGlyphSectionsKey || "closedGlyphSections";

    this.tabIndex = 0;
    this.classList.add("focus-preferred");

    this._sections = [];
    this._rows = [];
    this._rowCache = new Map();
    this._anchorRow = null;
    this._cursorRow = null;

    this._rowObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const row = entry.target;
          if (entry.intersectionRatio <= 0) {
            continue;
          }
          row._isVisible = true;
          this._rowObserver.unobserve(row);
          if (row.onBecomeVisible) {
            const func = row.onBecomeVisible;
            row.onBecomeVisible = null;
            func();
          }
          this._updateRow(row);
        }
      },
      { root: document.documentElement }
    );

    this.settingsController.addKeyListener(this.glyphSelectionKey, (event) => {
      this._updateSelectionClasses();
    });

    this.settingsController.addKeyListener(this.locationKey, (event) => {
      this._rowCache.clear();
      this._updateLoadedRows();
    });

    this.settingsController.addKeyListener(this.closedGlyphSectionsKey, (event) => {
      if (event.senderInfo?.senderID !== this) {
        this._updateSectionOpenClose();
      }
    });

    this.fontController.addChangeListener({ glyphs: null }, () => {
      this._rowCache.clear();
      this._updateLoadedRows();
    });

    html.addStyleSheet(
      `
      :host {
        display: block;
        outline: none;
      }

      .list-view {
        display: grid;
        grid-template-rows: auto 1fr;
        height: 100%;
        min-height: 0;
        font-size: 0.95rem;
      }

      .list-header,
      .list-row {
        display: grid;
        grid-template-columns:
          minmax(9em, 1.2fr) 2.2em 5.5em minmax(4.5em, 0.7fr)
          minmax(4em, 0.5fr) 1.4em minmax(6em, 1fr);
        gap: 0.5em;
        align-items: center;
        padding: 0.1em 0.6em;
      }

      .list-header {
        position: sticky;
        top: 0;
        z-index: 3;
        font-weight: bold;
        border-bottom: 1px solid #8884;
        background-color: var(--ui-element-background-color, #fff);
        padding-top: 0.35em;
        padding-bottom: 0.35em;
      }

      .list-sections {
        overflow: auto;
        min-height: 0;
        /* The grid gives this its size. Without saying so, all rows are measured
           again each time one of them changes. */
        contain: strict;
        /* An opaque background lets the browser scroll what it already painted */
        background-color: var(--background-color);
      }

      .list-section-header {
        position: sticky;
        top: 0;
        z-index: 2;
        display: flex;
        gap: 0.4em;
        align-items: baseline;
        padding: 0.35em 0.6em;
        background-color: var(--ui-element-background-color, #fff);
        border-bottom: 1px solid #8882;
        font-weight: bold;
        cursor: pointer;
        user-select: none;
      }

      .list-section-header .chevron {
        width: 1em;
        opacity: 0.6;
      }

      .list-section-header .glyph-count {
        font-weight: normal;
        opacity: 0.5;
      }

      .list-row {
        contain: content;
        border-bottom: 1px solid #8881;
        cursor: pointer;
        user-select: none;
        white-space: nowrap;
      }

      .list-row:hover {
        background-color: #8882;
      }

      .list-row.selected {
        background-color: var(--selection-background-color, #c8c8c8);
      }

      .list-row.missing {
        opacity: 0.55;
      }

      .list-cell {
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .list-cell.character {
        font-size: 1.05em;
        text-align: center;
      }

      .list-cell.unicode,
      .list-cell.width {
        font-family: menlo, monospace;
        font-size: 0.85em;
      }

      .list-cell.width {
        text-align: right;
      }

      .list-cell.compat {
        text-align: center;
      }

      .list-cell.compat .badge {
        display: inline-block;
        margin: 0 0.1em;
        padding: 0 0.35em;
        border-radius: 0.6em;
        font-size: 0.8em;
        font-weight: bold;
        background-color: #e5393544;
        color: #c62828;
      }

      .list-cell.compat .badge.outline {
        background-color: #f9a82544;
        color: #a06a00;
      }

      .list-cell.note {
        opacity: 0.8;
        font-size: 0.85em;
      }

      .list-cell.name .export-badge {
        margin-inline-start: 0.3em;
        opacity: 0.7;
        font-size: 0.85em;
      }

      .list-empty {
        padding: 1em;
        opacity: 0.6;
      }
      `,
      this
    );

    this._sectionsElement = html.div({ class: "list-sections" });
    this._headerElement = html.div({ class: "list-header" }, [
      html.div({ class: "list-cell" }, [
        translate("font-overview.list.column.glyph-name"),
      ]),
      html.div({ class: "list-cell character" }, [""]),
      html.div({ class: "list-cell" }, [
        translate("font-overview.list.column.unicode"),
      ]),
      html.div({ class: "list-cell" }, [
        translate("font-overview.list.column.category"),
      ]),
      html.div({ class: "list-cell width" }, [
        translate("font-overview.list.column.width"),
      ]),
      html.div({ class: "list-cell compat" }, [""]),
      html.div({ class: "list-cell" }, [translate("font-overview.list.column.note")]),
    ]);

    this.appendChild(
      html.div({ class: "list-view" }, [this._headerElement, this._sectionsElement])
    );

    this.addEventListener("keydown", (event) => this.handleKeyDown(event));
  }

  get glyphSelection() {
    return this.settingsController.model[this.glyphSelectionKey] || new Set();
  }

  set glyphSelection(selection) {
    this.settingsController.model[this.glyphSelectionKey] = selection;
  }

  get closedGlyphSections() {
    return this.settingsController.model[this.closedGlyphSectionsKey] || new Set();
  }

  set closedGlyphSections(selection) {
    this.settingsController.model[this.closedGlyphSectionsKey] = selection;
  }

  get magnification() {
    return 1;
  }

  set magnification(magnification) {
    // The list view has no magnification.
  }

  setGlyphSections(glyphSections, resetGlyphSelection = false) {
    if (resetGlyphSelection) {
      this.glyphSelection = new Set();
    }
    for (const row of this._rows) {
      this._rowObserver.unobserve(row);
    }
    this._sections = glyphSections;
    this._rows = [];
    this._rowCache.clear();
    this._anchorRow = null;
    this._cursorRow = null;
    this._sectionsElement.innerHTML = "";

    for (const section of glyphSections) {
      const item = {
        section,
        resolvedGlyphs: [],
        glyphsToAdd: [],
        nextRowIndex: 0,
        open: !this.closedGlyphSections.has(section.label),
      };
      item.contentElement = html.div({ class: "list-section-rows" });
      item.countElement = html.span({ class: "glyph-count" }, [""]);
      item.chevronElement = html.span({ class: "chevron" }, [
        item.open ? "\u25BE" : "\u25B8",
      ]);
      item.headerElement = html.div(
        {
          class: "list-section-header",
          onclick: () => this._toggleSection(item),
        },
        [item.chevronElement, html.span({}, [section.label]), item.countElement]
      );
      item.element = html.div({}, [item.headerElement, item.contentElement]);
      item.element._item = item;
      item.contentElement.style.display = item.open ? "" : "none";
      this._sectionsElement.appendChild(item.element);
      this._loadSection(item);
    }
  }

  _toggleSection(item) {
    item.open = !item.open;
    item.contentElement.style.display = item.open ? "" : "none";
    item.chevronElement.innerText = item.open ? "\u25BE" : "\u25B8";
    this.settingsController.withSenderInfo({ senderID: this }, () => {
      this.closedGlyphSections = item.open
        ? difference(this.closedGlyphSections, [item.section.label])
        : union(this.closedGlyphSections, [item.section.label]);
    });
  }

  _updateSectionOpenClose() {
    for (const item of this._sectionItems()) {
      const open = !this.closedGlyphSections.has(item.section.label);
      if (open !== item.open) {
        item.open = open;
        item.contentElement.style.display = open ? "" : "none";
        item.chevronElement.innerText = open ? "\u25BE" : "\u25B8";
      }
    }
  }

  *_sectionItems() {
    for (const element of this._sectionsElement.children) {
      // Header + content pairs; items are stored on the element.
      if (element._item) {
        yield element._item;
      }
    }
  }

  async _loadSection(item) {
    const glyphs = await item.section.glyphs;
    item.section.resolvedGlyphs = glyphs;
    item.resolvedGlyphs = glyphs;
    item.countElement.innerText = makeGlyphCountString(
      glyphs,
      this.fontController.glyphMap
    );
    item.glyphsToAdd = [...glyphs];
    this._addRowsIfNeeded(item);
  }

  _addRowsIfNeeded(item) {
    if (!item.glyphsToAdd.length) {
      return;
    }
    const chunk = item.glyphsToAdd.splice(0, ROW_CHUNK_SIZE);
    const numRowsLeft = item.glyphsToAdd.length;
    const fragment = document.createDocumentFragment();
    for (const [index, glyphInfo] of chunk.entries()) {
      const row = this._makeRow(item, glyphInfo);
      fragment.appendChild(row);
      if (index === chunk.length - ROW_LOOK_AHEAD || index === chunk.length - 1) {
        // Add the next chunk before the last row of this one is reached, so that
        // scrolling doesn't stop there. The last row is for if we jumped past that.
        row.onBecomeVisible = () => {
          if (item.glyphsToAdd.length === numRowsLeft) {
            this._addRowsIfNeeded(item);
          }
        };
      }
      this._rowObserver.observe(row);
    }
    item.contentElement.appendChild(fragment);
    this._syncRows();
  }

  _syncRows() {
    // Keep `_rows` in visual document order: chunks of later sections may
    // finish loading after the first chunk of the next section.
    const rows = [];
    for (const item of this._sectionItems()) {
      for (const row of item.contentElement.children) {
        rows.push(row);
      }
    }
    this._rows = rows;
  }

  _getNavigationRows() {
    // Rows of collapsed sections are scrolled away; skip them when moving the
    // selection with the keyboard.
    return this._rows.filter((row) => row.sectionItem?.open !== false);
  }

  _selectionRange(anchorRow, row) {
    const rows = this._getNavigationRows();
    const start = rows.indexOf(anchorRow);
    const end = rows.indexOf(row);
    if (start < 0 || end < 0) {
      return new Set([row.glyphInfo.glyphName]);
    }
    const [first, last] = start < end ? [start, end] : [end, start];
    return new Set(rows.slice(first, last + 1).map((r) => r.glyphInfo.glyphName));
  }

  _makeRow(item, glyphInfo) {
    const row = html.div(
      {
        class: "list-row",
      },
      [
        html.div({ class: "list-cell name" }, [glyphInfo.glyphName]),
        html.div({ class: "list-cell character" }, [""]),
        html.div({ class: "list-cell unicode" }, [""]),
        html.div({ class: "list-cell category" }, [""]),
        html.div({ class: "list-cell width" }, [""]),
        html.div({ class: "list-cell compat" }, [""]),
        html.div({ class: "list-cell note" }, [""]),
      ]
    );
    row.glyphInfo = glyphInfo;
    row.sectionItem = item;
    row._dataLoaded = false;

    row.onclick = (event) => this._handleRowClick(event, row);
    row.ondblclick = (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.glyphSelection.has(glyphInfo.glyphName)) {
        this.onOpenSelectedGlyphs?.(event);
      }
    };
    row.oncontextmenu = (event) => {
      // The context menu itself is shown by the handler the font overview
      // sets on this element: the event bubbles up to it.
      this._handleRowClick(event, row, false);
    };

    return row;
  }

  async _updateRow(row) {
    if (!row._isVisible) {
      return;
    }
    const glyphInfo = row.glyphInfo;
    const glyphName = glyphInfo.glyphName;
    const location = this.settingsController.model[this.locationKey];

    let dataPromise = this._rowCache.get(glyphName);
    if (!dataPromise) {
      dataPromise = this._loadRowData(glyphName, location);
      this._rowCache.set(glyphName, dataPromise);
    }
    let data;
    try {
      data = await dataPromise;
    } catch (e) {
      data = null;
    }
    if (row.glyphInfo !== glyphInfo) {
      return;
    }
    row._dataLoaded = true;
    if (!data) {
      return;
    }

    const cells = row.children;
    const existing = this.fontController.glyphMap[glyphName] !== undefined;
    row.classList.toggle("missing", !existing);
    const codePoint = data.codePoints[0];
    cells[1].innerText = codePoint != null ? String.fromCodePoint(codePoint) : "";
    cells[2].innerText =
      codePoint != null ? makeUPlusStringFromCodePoint(codePoint) : "";
    cells[3].innerText = data.category || "";
    cells[4].innerText = data.xAdvance != null ? String(Math.round(data.xAdvance)) : "";

    cells[5].replaceChildren();
    if (data.compatibility && !data.compatibility.compatible) {
      const issueText = Object.entries(data.compatibility.issueCounts || {})
        .map(([kind, count]) => `${translate("compatibility.issue." + kind)}: ${count}`)
        .join(", ");
      cells[5].appendChild(
        html.span(
          {
            class: "badge",
            title: issueText || translate("compatibility.incompatible"),
          },
          ["!"]
        )
      );
    }
    if (data.outlineCheck?.hasIssues) {
      const counts = [
        ["missing-extremes", data.outlineCheck.missingExtremes.length],
        ["wrong-direction", data.outlineCheck.wrongDirectionContours.length],
        ["tiny-segments", data.outlineCheck.tinySegments.length],
        ["open-contours", data.outlineCheck.openContours.length],
      ]
        .filter(([kind, count]) => count > 0)
        .map(
          ([kind, count]) => `${translate("outline-check.issue." + kind)} (${count})`
        )
        .join(", ");
      cells[5].appendChild(
        html.span(
          {
            class: "badge outline",
            title: translate("outline-check.issues-tooltip", counts),
          },
          ["\u25B3"]
        )
      );
    }

    cells[6].innerText = data.note;
    cells[6].title = data.note;

    const nameChildren = [document.createTextNode(glyphName)];
    if (!data.exported) {
      nameChildren.push(
        html.span(
          {
            class: "export-badge",
            title: translate("font-overview.list.not-exported"),
          },
          ["\u2298"]
        )
      );
    }
    cells[0].replaceChildren(...nameChildren);

    row.classList.toggle("selected", this.glyphSelection.has(glyphName));
  }

  async _loadRowData(glyphName, location) {
    const codePoints = this.fontController.glyphMap[glyphName] || [];
    const codePoint = codePoints[0];
    const glyphInfo = codePoint != null ? getGlyphInfoFromCodePoint(codePoint) : null;

    let xAdvance = null;
    let compatibility = null;
    let outlineCheck = null;
    let note = "";
    let exported = true;

    try {
      const glyphController = await this.fontController.getGlyphInstance(
        glyphName,
        location
      );
      if (glyphController) {
        xAdvance = glyphController.xAdvance;
        const varGlyph = glyphController.varGlyph;
        const glyph = varGlyph?.glyph;
        compatibility = varGlyph?.compatibilityReport || null;
        outlineCheck = glyphController.flattenedPath
          ? checkOutline(glyphController.flattenedPath)
          : null;
        note = glyph?.customData?.["fontra.glyph.note"] || "";
        exported = glyph?.customData?.["fontra.glyph.export"] !== false;
      }
    } catch (e) {
      console.warn("could not load glyph data for the list view", glyphName, e);
    }

    return {
      codePoints,
      category: glyphInfo?.category || "",
      xAdvance,
      compatibility,
      outlineCheck,
      note,
      exported,
    };
  }

  _updateLoadedRows() {
    for (const row of this._rows) {
      if (row._dataLoaded) {
        this._updateRow(row);
      }
    }
  }

  _updateSelectionClasses() {
    for (const row of this._rows) {
      row.classList.toggle(
        "selected",
        this.glyphSelection.has(row.glyphInfo.glyphName)
      );
    }
  }

  _handleRowClick(event, row, resetGlyphSelection = true) {
    const glyphName = row.glyphInfo.glyphName;
    if (event.shiftKey) {
      this._extendSelection(row);
      return;
    }
    this._anchorRow = row;
    this._cursorRow = row;
    if (this.glyphSelection.has(glyphName)) {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        this.glyphSelection = difference(this.glyphSelection, [glyphName]);
      } else if (resetGlyphSelection && this.glyphSelection.size > 1) {
        this.glyphSelection = new Set([glyphName]);
      }
    } else {
      this.glyphSelection =
        event.metaKey || event.ctrlKey || event.altKey
          ? union(this.glyphSelection, [glyphName])
          : new Set([glyphName]);
    }
  }

  _extendSelection(row) {
    const anchor = this._anchorRow || this._findFirstSelectedRow() || row;
    this._anchorRow = anchor;
    this._cursorRow = row;
    this.glyphSelection = this._selectionRange(anchor, row);
  }

  _findFirstSelectedRow() {
    return this._rows.find((row) => this.glyphSelection.has(row.glyphInfo.glyphName));
  }

  getSelectedGlyphInfo(filterDuplicates = false) {
    if (!this.glyphSelection.size) {
      return [];
    }
    let selectedGlyphInfo = this._sections
      .map((section) =>
        (section.resolvedGlyphs || []).filter((glyphInfo) =>
          this.glyphSelection.has(glyphInfo.glyphName)
        )
      )
      .flat();

    if (filterDuplicates) {
      const seen = new Set();
      selectedGlyphInfo = selectedGlyphInfo.filter((glyphInfo) => {
        if (seen.has(glyphInfo.glyphName)) {
          return false;
        }
        seen.add(glyphInfo.glyphName);
        return true;
      });
    }
    return selectedGlyphInfo;
  }

  scrollFirstSelectedGlyphIntoView() {
    if (!this.glyphSelection.size) {
      return;
    }
    const row = this._findFirstSelectedRow();
    row?.scrollIntoView({ behavior: "auto", block: "nearest", inline: "nearest" });
  }

  handleKeyDown(event) {
    const { key } = event;
    if (
      !["ArrowDown", "ArrowUp", "Home", "End", "Enter"].includes(key) ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    ) {
      return;
    }
    if (key === "Enter") {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.onOpenSelectedGlyphs?.(event);
      return;
    }
    if (key === "End") {
      // End should reach the last glyph, not the last row that happened to be
      // loaded by the lazy row loader.
      for (const item of this._sectionItems()) {
        if (item.open && item.resolvedGlyphs.length) {
          while (item.glyphsToAdd.length) {
            this._addRowsIfNeeded(item);
          }
        }
      }
    }
    const rows = this._getNavigationRows();
    if (!rows.length) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    let index = rows.indexOf(this._cursorRow);
    if (index < 0) {
      index = rows.findIndex((row) => this.glyphSelection.has(row.glyphInfo.glyphName));
    }
    let nextIndex;
    if (key === "Home") {
      nextIndex = 0;
    } else if (key === "End") {
      nextIndex = rows.length - 1;
    } else if (index < 0) {
      nextIndex = key === "ArrowDown" ? 0 : rows.length - 1;
    } else {
      nextIndex = index + (key === "ArrowDown" ? 1 : -1);
    }
    nextIndex = Math.max(0, Math.min(nextIndex, rows.length - 1));
    const nextRow = rows[nextIndex];
    if (event.shiftKey && this._anchorRow && rows.includes(this._anchorRow)) {
      this._cursorRow = nextRow;
      this.glyphSelection = this._selectionRange(this._anchorRow, nextRow);
    } else {
      this._anchorRow = nextRow;
      this._cursorRow = nextRow;
      this.glyphSelection = new Set([nextRow.glyphInfo.glyphName]);
    }
    nextRow.scrollIntoView({ block: "nearest" });
  }
}

function makeGlyphCountString(glyphs, glyphMap) {
  const numGlyphs = glyphs.length;
  const numDefinedGlyphs = glyphs.filter(
    (glyph) => glyphMap[glyph.glyphName] !== undefined
  ).length;
  return numGlyphs === numDefinedGlyphs
    ? `(${numGlyphs})`
    : `(${numDefinedGlyphs}/${numGlyphs})`;
}

customElements.define("glyph-list-view", GlyphListView);
