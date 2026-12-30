import {
  getGlyphInfoFromCodePoint,
  guessGlyphPlaceholderString,
} from "@fontra/core/glyph-data.js";
import { SVGPath2D } from "@fontra/core/glyph-svg.js";
import * as html from "@fontra/core/html-utils.js";
import { UnlitElement } from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { checkOutline } from "@fontra/core/outline-checks.js";
import * as svg from "@fontra/core/svg-utils.js";
import { Transform } from "@fontra/core/transform.js";
import {
  assert,
  makeUPlusStringFromCodePoint,
  rgbaToCSS,
  throttleCalls,
} from "@fontra/core/utils.ts";
import { InlineSVG } from "./inline-svg.js";
import { themeColorCSS } from "./theme-support.js";

const colors = {
  "cell-background-color": ["var(--ui-cell-color)", "var(--ui-cell-color)"],
  "cell-missing-color": ["#0000", "#0000"],
  "cell-hover-color": ["var(--ui-cell-hover-color)", "var(--ui-cell-hover-color)"],
  "cell-active-color": ["var(--ui-cell-active-color)", "var(--ui-cell-active-color)"],
  "cell-selected-color": [
    "var(--ui-cell-selected-color)",
    "var(--ui-cell-selected-color)",
  ],
  "glyph-shape-placeholder-color": ["#AAA", "#AAA"],
};

const UNSCALED_CELL_HEIGHT = 75;

const cellObserver = new IntersectionObserver(
  (entries, observer) => {
    entries.forEach((entry) => {
      const cell = entry.target;
      if (entry.intersectionRatio > 0) {
        cell.locationController.addKeyListener(cell.locationKey, cell.throttledUpdate);
        cell.fontController.addGlyphChangeListener(
          cell.glyphName,
          cell.throttledUpdate
        );
        cell.throttledUpdate();
        cell.visible = true;
      } else {
        if (cell._glyphInstanceRequestID) {
          cell.fontController.cancelGlyphInstanceRequest(cell._glyphInstanceRequestID);
          delete cell._glyphInstanceRequestID;
        }
        cell.locationController.removeKeyListener(
          cell.locationKey,
          cell.throttledUpdate
        );
        cell.fontController.removeGlyphChangeListener(
          cell.glyphName,
          cell.throttledUpdate
        );
        cell.visible = false;
      }
    });
  },
  {
    root: document.documentElement, // Maybe use a more nearby clipping element?
  }
);

export class GlyphCell extends UnlitElement {
  static styles = `
    ${themeColorCSS(colors)}

  :host {
    display: inline-block;
    contain: paint; /* a cell that changes doesn't make the others paint again */
    --glyph-cell-scale-factor: calc(var(--glyph-cell-scale-factor-override, 1));
  }

  #glyph-cell-container {
    --this-background-color: var(--cell-background-color);
    background-color: var(--this-background-color);
    display: inline-block;
    margin: 1px;
    border-radius: var(--ui-radius-m);
    overflow: hidden;
    transition: 100ms;
    cursor: pointer;
  }

  #glyph-cell-container:hover {
    --this-background-color: var(--cell-hover-color);
  }

  #glyph-cell-container:active:not(.dragging) {
    --this-background-color: var(--cell-active-color);
  }

  #glyph-cell-container.selected {
    --this-background-color: var(--cell-selected-color);
  }

  #glyph-cell-container.missing {
    background-color: rgb(from var(--this-background-color) r g b / 25%);
  }

  #glyph-cell-container.missing:hover,
  #glyph-cell-container.missing:active,
  #glyph-cell-container.missing.selected {
    background-color: rgb(from var(--this-background-color) r g b / 80%);
  }

  #glyph-cell-content {
    display: grid;
    grid-template-rows: calc(${UNSCALED_CELL_HEIGHT}px * var(--glyph-cell-scale-factor, 1)) auto auto;
    justify-items: center;
    gap: 0;
    user-select: none;
    -webkit-user-select: none;
  }

  .glyph-shape-placeholder {
    display: grid;  /* for vertical text centering */
    place-items: center;
    color: var(--glyph-shape-placeholder-color);
    text-align: center;
  }

  .glyph-name-label {
    font-size: 0.85em;
    overflow-x: hidden;
    text-overflow: ellipsis;
    text-overflow: ellipsis;
    text-wrap: nowrap;
    text-align: center;
    word-break: keep-all;
  }

  .glyph-part-badge {
    display: inline-block;
    margin-inline-end: 0.25em;
    padding: 0 0.3em;
    border-radius: 0.3em;
    background-color: var(--glyph-part-badge-background, #8884);
    font-size: 0.75em;
    line-height: 1.4;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    vertical-align: 0.08em;
  }

  .glyph-part-badge.part {
    background-color: #4a86c866;
  }

  .glyph-part-badge.corner {
    background-color: #c8864a66;
  }

  .glyph-part-badge.smart {
    background-color: #8a4ac866;
  }

  .glyph-status-color {
    height: 0.3rem;
    justify-self: stretch;
  }

  .glyph-status-badge {
    display: inline-block;
    margin-inline-end: 0.2em;
    padding: 0 0.3em;
    border-radius: 0.6em;
    font-size: 0.75em;
    line-height: 1.4;
    font-weight: bold;
    vertical-align: 0.08em;
  }

  .glyph-status-badge.compatibility {
    background-color: #e5393544;
    color: #c62828;
  }

  .glyph-status-badge.note {
    background-color: #1e88e544;
    color: #1565c0;
  }

  .glyph-status-badge.not-exported {
    background-color: #8884;
    color: #555;
  }

  .glyph-status-badge.outline {
    background-color: #f9a82544;
    color: #a06a00;
  }
  `;

  // There can be thousands of cells: let them share one style sheet, instead of each
  // loading its own, because each of those makes the browser update the layout. The
  // first rule is what we need from shared.css.
  static _getSharedStyleSheet() {
    if (!this._sharedStyleSheet) {
      this._sharedStyleSheet = new CSSStyleSheet();
      this._sharedStyleSheet.replaceSync(
        `*, *::before, *::after { box-sizing: border-box; } ${this.styles}`
      );
    }
    return this._sharedStyleSheet;
  }

  _attachStyles() {
    this.shadowRoot.adoptedStyleSheets = [this.constructor._getSharedStyleSheet()];
  }

  constructor(fontController, glyphName, codePoints, locationController, locationKey) {
    super();
    this.title = formatGlyphInfoForTooltip(glyphName, codePoints);
    this.fontController = fontController;
    this.glyphName = glyphName;
    this.codePoints = codePoints;
    this.locationController = locationController;
    this.locationKey = locationKey;
    this.throttledUpdate = throttleCalls(() => this._updateGlyph(), 50);
    this.marginTop = 0.2;
    this.marginBottom = 0.05;
    this.marginSide = 0;
    this.size = 60;
    this.height = (1 + this.marginTop + this.marginBottom) * this.size;
    assert(this.height === UNSCALED_CELL_HEIGHT, "manual size dependency incorrect");
    this.width = this.height;
    const { glyphString, direction } = guessGlyphPlaceholderString(
      this.codePoints,
      this.glyphName
    );
    this._placeholderString = glyphString;
    this._placeholderDirection = direction || "auto";
    this._selected = false;
  }

  connectedCallback() {
    super.connectedCallback();
    cellObserver.observe(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback?.();
    cellObserver.unobserve(this);
    this.locationController.removeKeyListener(this.locationKey, this.throttledUpdate);
    this.fontController.removeGlyphChangeListener(this.glyphName, this.throttledUpdate);
  }

  async _updateGlyph() {
    this.width = this.height;

    const location = this.locationController.model[this.locationKey];
    const request = this.fontController.requestGlyphInstance(this.glyphName, location);
    this._glyphInstanceRequestID = request.requestID;
    const glyphController = await request.instancePromise;
    delete this._glyphInstanceRequestID;
    if (!glyphController) {
      // glyph instance request got cancelled, or glyph does not exist
      this._glyphSVG = null;
      this._compatibilityReport = { compatible: true, issues: [], issueCounts: {} };
      this._outlineCheck = null;
      this._glyphNote = "";
      this._glyphNotExported = false;
      this._contentKey = null;
      return;
    }

    const varGlyph = glyphController.varGlyph;
    this._compatibilityReport = varGlyph?.compatibilityReport || {
      compatible: true,
      issues: [],
      issueCounts: {},
    };
    this._glyphNote = varGlyph?.glyph?.customData?.["fontra.glyph.note"] || "";
    this._glyphNotExported =
      varGlyph?.glyph?.customData?.["fontra.glyph.export"] === false;

    this._glyphIsEmpty = !glyphController.controlBounds;
    if (this._glyphIsEmpty) {
      this._glyphSVG = null;
      this._outlineCheck = null;
      this._glyphStatusColor = getStatusColor(
        this.fontController.customData["fontra.sourceStatusFieldDefinitions"],
        varGlyph,
        glyphController.sourceIndex
      );
      this._requestUpdateIfNeeded(null, null);
      return;
    }

    const unitsPerEm = this.fontController.unitsPerEm;
    const fontSource = this.fontController.fontSourcesInstancer.instantiate(location);
    const ascender =
      fontSource?.lineMetricsHorizontalLayout["ascender"]?.value || 0.8 * unitsPerEm;
    const descender =
      fontSource?.lineMetricsHorizontalLayout["descender"]?.value || -0.2 * unitsPerEm;

    this._outlineCheck = glyphController.flattenedPath
      ? checkOutline(glyphController.flattenedPath)
      : null;

    const svgPath = new SVGPath2D();
    glyphController.flattenedPath.drawToPath2d(svgPath);

    const size = this.size;
    const height = this.height;
    this.width = Math.max(
      height,
      ((1 + 2 * this.marginSide) * size * glyphController.xAdvance) / unitsPerEm
    );

    const pathString = svgPath.getPath();
    const viewBox = svg.viewBox(
      -this.marginSide * unitsPerEm,
      -(ascender + this.marginTop * unitsPerEm),
      Math.max(glyphController.xAdvance + 2 * this.marginSide * unitsPerEm, 1), // a width of 0 is problematic
      ascender - descender + (this.marginTop + this.marginBottom) * unitsPerEm
    );

    const svgElement = svg.svg(
      {
        viewBox,
        width: "100%",
        height: "100%",
      },
      [
        svg.path({
          d: pathString,
          transform: new Transform(1, 0, 0, -1, 0, 0),
        }),
      ]
    );

    this._glyphStatusColor = getStatusColor(
      this.fontController.customData["fontra.sourceStatusFieldDefinitions"],
      varGlyph,
      glyphController.sourceIndex
    );
    this._glyphSVG = svgElement;
    this._requestUpdateIfNeeded(pathString, viewBox);
  }

  _requestUpdateIfNeeded(pathString, viewBox) {
    // We get here each time the cell scrolls into view. Building the same contents
    // again would make the browser lay out and paint all cells of the section.
    this._contentKey = JSON.stringify([
      pathString,
      viewBox,
      this.width,
      this._glyphStatusColor,
      this._glyphNote,
      this._glyphNotExported,
      this._compatibilityReport,
      this._outlineCheck,
    ]);
    if (this._contentKey !== this._renderedContentKey) {
      this.requestUpdate();
    }
  }

  render() {
    this._renderedContentKey = this._contentKey;
    const fallbackFontSize = this.height / 2;
    this._glyphCellContent = html.div(
      {
        id: "glyph-cell-container",
        class: this._glyphIsEmpty || this._glyphSVG ? "exists" : "missing",
      },
      [
        html.div(
          {
            id: "glyph-cell-content",
            style: `width: calc(${this.width}px * var(--glyph-cell-scale-factor));`,
          },
          [
            this._glyphSVG
              ? this._glyphSVG
              : html.div(
                  {
                    class: "glyph-shape-placeholder",
                    dir: this._placeholderDirection,
                    style: `
                  width: calc(${this.width}px * var(--glyph-cell-scale-factor));
                  font-size: calc(${fallbackFontSize}px * var(--glyph-cell-scale-factor));
                  line-height: ${fallbackFontSize}px;
                `,
                  },
                  [this._placeholderString]
                ),
            html.div(
              {
                class: "glyph-name-label",
                style: `width: calc(${this.width}px * var(--glyph-cell-scale-factor, 1));`,
              },
              this._glyphNameLabelChildren()
            ),
            html.div({
              class: "glyph-status-color",
              style: `background-color: ${this._glyphStatusColor};`,
            }),
          ]
        ),
      ]
    );

    // update the selected state when rebuilding the cell contents
    this._updateSelectedState();

    return this._glyphCellContent;
  }

  _glyphNameLabelChildren() {
    const partKind = getPartKind(this.glyphName);
    const children = [];
    const compatibilityReport = this._compatibilityReport;
    if (compatibilityReport && !compatibilityReport.compatible) {
      const kindCounts = Object.entries(compatibilityReport.issueCounts || {})
        .map(([kind, count]) => {
          const label = translate("compatibility.issue." + kind);
          return count > 1 ? `${label} (${count})` : label;
        })
        .join(", ");
      children.push(
        html.span(
          {
            class: "glyph-status-badge compatibility",
            title: translate("compatibility.incompatible-tooltip", kindCounts),
          },
          ["!"]
        )
      );
    }
    if (this._outlineCheck?.hasIssues) {
      const counts = [
        ["missing-extremes", this._outlineCheck.missingExtremes.length],
        ["wrong-direction", this._outlineCheck.wrongDirectionContours.length],
        ["tiny-segments", this._outlineCheck.tinySegments.length],
        ["open-contours", this._outlineCheck.openContours.length],
      ]
        .filter(([kind, count]) => count > 0)
        .map(
          ([kind, count]) => `${translate("outline-check.issue." + kind)} (${count})`
        )
        .join(", ");
      children.push(
        html.span(
          {
            class: "glyph-status-badge outline",
            title: translate("outline-check.issues-tooltip", counts),
          },
          ["\u25B3"]
        )
      );
    }
    if (this._glyphNotExported) {
      children.push(
        html.span(
          {
            class: "glyph-status-badge not-exported",
            title: translate("font-overview.list.not-exported"),
          },
          ["\u2298"]
        )
      );
    }
    const glyphNote = this._glyphNote?.trim();
    if (glyphNote) {
      children.push(
        html.span(
          {
            class: "glyph-status-badge note",
            title: glyphNote,
          },
          ["\u270E"]
        )
      );
    }
    if (partKind) {
      children.push(
        html.span(
          {
            class: `glyph-part-badge ${partKind}`,
            title: translate("Non-exporting %0 glyph", partKind),
          },
          [partKind]
        )
      );
    }
    children.push(this.glyphName);
    return children;
  }

  get selected() {
    return this._selected;
  }

  set selected(onOff) {
    this._selected = onOff;
    this._updateSelectedState();
  }

  _updateSelectedState() {
    this._glyphCellContent?.classList.toggle("selected", this._selected);
  }

  setDragging(onOff) {
    this._glyphCellContent?.classList.toggle("dragging", onOff);
  }

  get visible() {
    return this.classList.contains("visible");
  }

  set visible(onOff) {
    this.classList.toggle("visible", onOff);
  }
}

export function getPartKind(glyphName) {
  for (const kind of ["part", "corner", "smart"]) {
    if (glyphName?.startsWith(`_${kind}.`)) {
      return kind;
    }
  }
  return null;
}

function getStatusColor(statusFieldDefinitions, varGlyph, sourceIndex) {
  let statusColor = "var(--cell-background-color)";
  if (!statusFieldDefinitions || sourceIndex === undefined) {
    return statusColor;
  }

  let status = varGlyph?.sources[sourceIndex].customData["fontra.development.status"];
  if (status === undefined) {
    status = statusFieldDefinitions.find((statusDef) => statusDef.isDefault)?.value;
  }

  const color = statusFieldDefinitions[status]?.color;
  if (color) {
    statusColor = rgbaToCSS(color);
  }

  return statusColor;
}

function formatGlyphInfoForTooltip(glyphName, codePoints) {
  const formattedCodePoints = codePoints
    .map((codePoint) => {
      const info = getGlyphInfoFromCodePoint(codePoint);
      let char = String.fromCodePoint(codePoint);

      if (info?.category == "Mark" && info?.subCategory == "Nonspacing") {
        char = " \u200C" + char + "\u200C "; // pad with space and ZERO WIDTH NON-JOINER
      }

      return `${char}  ${makeUPlusStringFromCodePoint(codePoint)} ${info?.description ?? ""}`;
    })
    .join("\n");

  return formattedCodePoints ? `${glyphName}\n${formattedCodePoints}` : glyphName;
}

customElements.define("glyph-cell", GlyphCell);
