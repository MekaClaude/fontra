// commonform-panel.js
//
// The sidebar panel of the Commonform plugin.
//
// Commonform looks for *common forms*: the shapes that a typeface reuses from
// one glyph to the next — the bowl of b/d/p/q, the arm of R and k. A typeface
// built from common forms is a typeface whose parts agree with each other.
//
import { controlStyles } from "../_shared/controls.js";
import {
  DEFAULT_SIGNATURE_COUNT,
  DEFAULT_TOLERANCE_FACTOR,
  defaultSearchOptions,
  findMatches,
  prepareContour,
  summarizeMatches,
  toleranceFor,
} from "./commonform-engine.js";
import {
  buildQuery,
  collectCandidates,
  selectContour,
} from "./commonform-font.js";
import { state, clearSearch, tierEnabled } from "./commonform-state.js";
import { el } from "../_shared/dom.js";
import { Panel } from "../_shared/panel.js";
import { addGlyphsToText } from "../_shared/scene.js";

// More rows than this are not read by anyone, and make the panel slow.
const MAX_ROWS = 300;
const MAX_GLYPHS_ON_CANVAS = 100;


const div = (attrs, ...children) => el("div", attrs, children);
const span = (attrs, ...children) => el("span", attrs, children);
const label = (attrs, ...children) => el("label", attrs, children);
const input = (attrs) => el("input", attrs);
const button = (attrs, ...children) => el("button", attrs, children);
// (checkbox alias removed; use input({ type: "checkbox", ... }))
const table = (attrs, ...children) => el("table", attrs, children);
const thead = (attrs, ...children) => el("thead", attrs, children);
const tbody = (attrs, ...children) => el("tbody", attrs, children);
const tr = (attrs, ...children) => el("tr", attrs, children);
const th = (attrs, ...children) => el("th", attrs, children);
const td = (attrs, ...children) => el("td", attrs, children);

export default class CommonformPanel extends Panel {
  identifier = "commonform-panel-plugin";
  inlineSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M71.59,61.47a8,8,0,0,0-15.18,0l-40,120A8,8,0,0,0,24,192h80a8,8,0,0,0,7.59-10.53ZM35.1,176,64,89.3,92.9,176ZM208,76a52,52,0,1,0-52,52A52.06,52.06,0,0,0,208,76Zm-88,0a36,36,0,1,1,36,36A36,36,0,0,1,120,76Zm104,68H136a8,8,0,0,0-8,8v56a8,8,0,0,0,8,8h88a8,8,0,0,0,8-8V152A8,8,0,0,0,224,144Zm-8,56H144V160h72Z"/></svg>`;

  static styles = `
    ${controlStyles}
    #cf-panel { padding: 4px 12px 12px; display: flex; flex-direction: column; gap: 10px; font-size: 12px; }
    .cf-section { display: flex; flex-direction: column; gap: 5px; }
    .cf-section-title {
      font-size: 11px; font-weight: 500; text-transform: uppercase;
      letter-spacing: .05em; color: var(--ui-element-foreground-color);
      opacity: .55; padding-bottom: 2px;
      border-bottom: 0.5px solid var(--ui-element-background-color);
    }
    .cf-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .cf-label { color: var(--ui-element-foreground-color); }
    .cf-hint { color: var(--ui-element-foreground-color); opacity: .55; font-size: 11px; line-height: 1.35; }
    .cf-error { color: var(--ui-error-color); font-size: 11px; line-height: 1.35; white-space: pre-wrap; }
    .cf-warning { color: var(--ui-warning-color); font-size: 11px; line-height: 1.35; white-space: pre-wrap; }
    .cf-ok { color: var(--ui-ok-color); font-size: 11px; }
    .cf-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .cf-actions button { flex: 1 1 auto; }
    .cf-progress { height: 4px; background: var(--ui-element-background-color); border-radius: 2px; overflow: hidden; }
    .cf-progress-bar { height: 100%; width: 0; background: var(--ui-ok-color); transition: width .1s linear; }
    .cf-summary { font-size: 11px; line-height: 1.4; white-space: pre-wrap; }
    .cf-table-wrap { max-height: 260px; overflow: auto; border: 0.5px solid var(--ui-element-background-color); }
    .cf-table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .cf-table th { position: sticky; top: 0; text-align: right; font-weight: 500; padding: 3px 4px;
      background: var(--ui-element-background-color); color: var(--ui-element-foreground-color); opacity: .8; }
    .cf-table th:first-child, .cf-table td:first-child { text-align: left; }
    .cf-table td { padding: 2px 4px; text-align: right; font-variant-numeric: tabular-nums; }
    .cf-table tr.cf-bad td { color: var(--ui-error-color); }
    .cf-table tr.cf-near td { color: var(--ui-warning-color); }
    .cf-glyph-button { height: auto; background: none; border: none; padding: 0; font: inherit; color: var(--accent-color);
      cursor: pointer; text-decoration: underline; }
    .cf-tier { font-size: 10px; letter-spacing: .03em; text-transform: uppercase; opacity: .7; }
    .cf-number { width: 64px; }
  `;

  constructor(editorController) {
    super(editorController);
    this._busy = false;
    this._refreshQuery();

    // The query follows what the user has selected. The selection changes
    // while points are being dragged around, so the refresh is debounced.
    //
    // The results of the last search stay: going through the copies one by one
    // changes the selection, and correcting one changes a glyph. The table says
    // which shape they belong to, and which glyphs were edited since.
    const sceneController = this.editorController.sceneController;
    sceneController?.addCurrentGlyphChangeListener?.(() => {
      this._noteEdit();
      this._scheduleQueryRefresh();
    });
    sceneController?.sceneSettingsController?.addKeyListener?.(
      "selection",
      () => this._scheduleQueryRefresh()
    );
  }

  _noteEdit() {
    const glyphName =
      this.editorController.sceneController.sceneSettings?.selectedGlyphName;
    const concerned =
      glyphName === this._resultsFor ||
      state.matches.some((match) => match.glyphName === glyphName);
    if (concerned && !this._editedGlyphs.has(glyphName)) {
      this._editedGlyphs.add(glyphName);
      this._updateResults();
    }
  }

  _scheduleQueryRefresh() {
    if (this._queryTimer) {
      clearTimeout(this._queryTimer);
    }
    this._queryTimer = setTimeout(() => {
      this._queryTimer = null;
      this._refreshQuery();
    }, 150);
  }

  getContentElement() {
    // The glyph the results belong to, and the glyphs edited since the search.
    this._resultsFor = null;
    this._editedGlyphs = new Set();
    // contour -> { key, prepared }
    this._prepared = new WeakMap();

    this._queryLabel = div({ class: "cf-hint" }, "No shape selected yet.");
    // "cf-status" is a stable hook: the colour class is swapped on every
    // update, so the status line cannot be addressed by class alone.
    this._status = div({ class: "cf-status cf-hint" }, "");
    this._summary = div({ class: "cf-summary" }, "");
    this._resultsTable = table({ class: "cf-table" });
    this._resultsWrap = div({ class: "cf-table-wrap" }, [this._resultsTable]);
    this._progressFill = div({ class: "cf-progress-bar" });
    this._progress = div({ class: "cf-progress" }, [this._progressFill]);

    return div({ id: "cf-panel" }, [
      this._buildQuerySection(),
      this._buildSettingsSection(),
      this._buildSearchSection(),
      this._buildResultsSection(),
    ]);
  }

  // -------------------------------------------------------------------
  // Sections
  // -------------------------------------------------------------------

  _buildQuerySection() {
    const useButton = button({ type: "button" }, "Use the selection");
    useButton.addEventListener("click", () => this._refreshQuery());

    this._queryGlyphLabel = span({ class: "cf-tier" }, "");
    const queryRow = div({ class: "cf-row" }, [
      label({ class: "cf-label" }, "Query"),
      this._queryGlyphLabel,
    ]);

    return div({ class: "cf-section" }, [
      div({ class: "cf-section-title" }, "Common form"),
      queryRow,
      this._queryLabel,
      div({ class: "cf-actions" }, [useButton]),
    ]);
  }

  _buildSettingsSection() {
    const options = defaultSearchOptions();

    this._floorInput = input({
      type: "number",
      min: "0",
      step: "0.5",
      class: "cf-number",
      value: String(state.toleranceFloor),
    });
    this._floorInput.addEventListener("change", () => {
      const value = parseFloat(this._floorInput.value);
      state.toleranceFloor = Number.isFinite(value) ? Math.max(0, value) : 2;
      this._floorInput.value = String(state.toleranceFloor);
      this._updateToleranceHint();
    });

    this._factorInput = input({
      type: "number",
      min: "0",
      step: "0.1",
      class: "cf-number",
      value: String(state.toleranceFactor * 100),
    });
    this._factorInput.addEventListener("change", () => {
      const value = parseFloat(this._factorInput.value);
      state.toleranceFactor = Number.isFinite(value)
        ? Math.max(0, value) / 100
        : DEFAULT_TOLERANCE_FACTOR;
      this._factorInput.value = String(state.toleranceFactor * 100);
      this._updateToleranceHint();
    });

    this._scaleInvariantInput = input({ type: "checkbox", checked: state.scaleInvariant });
    this._scaleInvariantInput.addEventListener("change", () => {
      state.scaleInvariant = this._scaleInvariantInput.checked;
    });

    this._mirroredInput = input({ type: "checkbox", checked: state.allowMirrored });
    this._mirroredInput.addEventListener("change", () => {
      state.allowMirrored = this._mirroredInput.checked;
    });

    this._toleranceHint = div({ class: "cf-hint" }, "");

    const title = div({ class: "cf-section-title" }, "Settings");

    return div({ class: "cf-section" }, [
      title,
      div({ class: "cf-row" }, [
        label({ class: "cf-label" }, "Tolerance floor (units)"),
        this._floorInput,
      ]),
      div({ class: "cf-row" }, [
        label({ class: "cf-label" }, "Tolerance (% of size)"),
        this._factorInput,
      ]),
      this._toleranceHint,
      div({ class: "cf-row" }, [
        label({ class: "cf-label" }, "Ignore size"),
        this._scaleInvariantInput,
      ]),
      div({ class: "cf-row" }, [
        label({ class: "cf-label" }, "Allow mirrored"),
        this._mirroredInput,
      ]),
    ]);
  }

  _buildSearchSection() {
    const title = div({ class: "cf-section-title" }, "Search");

    this._searchButton = button({ type: "button" }, "Find in font");
    this._searchButton.addEventListener("click", () => {
      if (this._busy) {
        this._cancelled = true;
      } else {
        this._runSearch();
      }
    });

    this._signatureInput = input({
      type: "number",
      min: "16",
      step: "16",
      class: "cf-number",
      value: String(DEFAULT_SIGNATURE_COUNT),
    });
    this._signatureInput.addEventListener("change", () => {
      const value = parseInt(this._signatureInput.value, 10);
      this._signatureCount =
        Number.isFinite(value) && value >= 16 ? value : DEFAULT_SIGNATURE_COUNT;
      this._signatureInput.value = String(this._signatureCount);
    });
    this._signatureCount = DEFAULT_SIGNATURE_COUNT;

    return div({ class: "cf-section" }, [
      title,
      div({ class: "cf-row" }, [
        label({ class: "cf-label" }, "Compare directions"),
        this._signatureInput,
      ]),
      div({ class: "cf-actions" }, [this._searchButton]),
      this._progress,
      this._status,
    ]);
  }

  _buildResultsSection() {
    const title = div({ class: "cf-section-title" }, "Results");

    const tierToggles = [
      { key: "showIdentical", label: "Show identical" },
      { key: "showSame", label: "Show same" },
      { key: "showNear", label: "Show near" },
    ].map(({ key, label: text }) => {
      const chk = input({ type: "checkbox", checked: state[key] });
      chk.addEventListener("change", () => {
        state[key] = chk.checked;
        this._updateResults();
        this.editorController.canvasController?.requestUpdate();
      });
      return div({ class: "cf-row" }, [label({ class: "cf-label" }, text), chk]);
    });

    this._showButton = button({ type: "button" }, "Show on canvas");
    this._showButton.title = "Add the glyphs of these results to the text";
    this._showButton.addEventListener("click", () => this._showOnCanvas());
    this._clearButton = button({ type: "button" }, "Clear results");
    this._clearButton.addEventListener("click", () => {
      clearSearch();
      this._resultsFor = null;
      this._updateResults();
      this._setStatus("");
      this.editorController.canvasController?.requestUpdate();
    });

    return div({ class: "cf-section" }, [
      title,
      this._summary,
      this._resultsWrap,
      div({ class: "cf-actions" }, [this._showButton, this._clearButton]),
      ...tierToggles,
    ]);
  }

  // -------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------

  _searchOptions() {
    return {
      ...defaultSearchOptions(),
      scaleInvariant: state.scaleInvariant,
      allowMirrored: state.allowMirrored,
      toleranceFloor: state.toleranceFloor,
      toleranceFactor: state.toleranceFactor,
      nearFloor: state.nearFloor,
      nearFactor: state.nearFactor,
      signatureCount: this._signatureCount || DEFAULT_SIGNATURE_COUNT,
      // Only the selected contours are the shape the designer is looking at.
      // Other contours of the same glyph are ordinary candidates and must be
      // reported — they are exactly the in-glyph repetitions we want to find.
      sourceGlyphName: state.query?.glyphName ?? null,
      sourceContourIndices:
        state.query?.contours?.map((contour) => contour.contourIndex) ?? null,
    };
  }

  /**
   * Turn one of the query's contours into the thing the engine compares:
   * a flattened polyline plus its radial signature. The contours of a glyph
   * that did not change are the same objects in the next search, so this is
   * only done once for them.
   */
  _prepare(contour, options) {
    const key = `${options.signatureCount}/${options.stepsPerCurve}`;
    let entry = this._prepared.get(contour);
    if (entry?.key !== key) {
      entry = { key, prepared: prepareContour(contour, options) };
      this._prepared.set(contour, entry);
    }
    return entry.prepared;
  }

  async _refreshQuery() {
    const query = await buildQuery(this.editorController);
    if (!query.ok) {
      state.query = null;
      state.queryError = query.reason;
      this._queryLabel.textContent = query.reason;
      this._queryGlyphLabel.textContent = "";
      this._updateToleranceHint();
      return;
    }
    state.query = query;
    state.queryError = null;

    const options = this._searchOptions();
    const prepared = query.contours.map((contour) => this._prepare(contour, options));
    const total = prepared.reduce(
      (sum, item) => sum + (item.features.pointCount || 0),
      0
    );
    const size = prepared.length
      ? Math.max(...prepared.map((item) => item.features.diagonal))
      : 0;

    this._queryGlyphLabel.textContent = query.glyphName || "";
    this._queryLabel.textContent =
      `${query.contours.length} contour(s) from "${query.glyphName}"` +
      (query.source === "component" ? " (component)" : "") +
      `, ${total} point(s), size ${formatNumber(size)} units.`;
    this._updateToleranceHint();
  }

  _updateToleranceHint() {
    const size = this._querySize();
    const options = this._searchOptions();
    const tolerance = toleranceFor(size, options);
    this._toleranceHint.textContent = `Same-shape threshold: ${formatNumber(
      tolerance
    )} units (max(${options.toleranceFloor}, ${formatNumber(
      size
    )} × ${(options.toleranceFactor * 100).toFixed(1)}%)).`;
  }

  _querySize() {
    if (!state.query?.contours?.length) {
      return 0;
    }
    let size = 0;
    for (const contour of state.query.contours) {
      const prepared = this._prepare(contour, this._searchOptions());
      size = Math.max(size, prepared.features.diagonal);
    }
    return size;
  }

  async _runSearch() {
    if (this._busy) {
      return;
    }
    // Flush the pending query refresh before searching. The query follows the
    // selection with a 150 ms debounce, so without this the search runs
    // against the *previous* shape — and the debounce that fires afterwards
    // replaces the results with those of the new one.
    if (this._queryTimer) {
      clearTimeout(this._queryTimer);
      this._queryTimer = null;
    }
    await this._refreshQuery();
    if (!state.query) {
      this._setStatus(state.queryError || "Select a shape first.", "error");
      return;
    }
    // The selection can change while the search runs.
    const shape = state.query;
    const options = this._searchOptions();
    this._busy = true;
    this._cancelled = false;
    this._searchButton.textContent = "Cancel";
    this._progressFill.style.width = "0%";
    this._setStatus("Searching…", "hint");

    try {
      // --- the query ---------------------------------------------------
      const queryItems = shape.contours.map((contour) =>
        this._prepare(contour, options)
      );

      // --- the candidates ----------------------------------------------
      const candidates = [];
      await collectCandidates(this.editorController, {
        isCancelled: () => this._cancelled,
        onCandidate: ({ glyphName, contourIndex, contour }) =>
          candidates.push({
            prepared: this._prepare(contour, options),
            meta: { glyphName, contourIndex },
          }),
        onProgress: (done, total) => {
          this._progressFill.style.width = `${Math.round((done / total) * 100)}%`;
        },
      });

      if (this._cancelled) {
        this._progressFill.style.width = "0%";
        this._setStatus("Search cancelled.", "hint");
        return;
      }

      // --- the matches --------------------------------------------------
      let matches = [];
      for (const query of queryItems) {
        const found = findMatches(query, candidates, options);
        matches = matches.concat(found);
      }
      matches.sort((a, b) => a.distance - b.distance);
      this._resultsFor = shape.glyphName;
      this._editedGlyphs.clear();
      state.matches = matches;
      state.summary = summarizeMatches(matches, options);
      this._updateResults();
      this._setStatus(
        `Found ${matches.length} common form(s) in ${candidates.length} contour(s).`,
        matches.length ? "ok" : "hint"
      );
    } catch (e) {
      this._setStatus(e.message, "error");
    } finally {
      this._busy = false;
      state.isSearching = false;
      this._searchButton.textContent = "Find in font";
      this.editorController.canvasController?.requestUpdate();
    }
  }

  _updateResults() {
    if (!this._summary || !this._resultsTable) {
      // The panel content does not exist yet (the constructor refreshes the
      // query before it is built).
      return;
    }
    const matches = state.matches || [];
    const summary = state.summary;

    this._showButton.disabled = this._clearButton.disabled = !matches.length;
    if (!matches.length) {
      this._summary.textContent = this._resultsFor
        ? `No common forms found for the shape in "${this._resultsFor}".`
        : "";
      this._resultsTable.replaceChildren(
        thead({}),
        tbody({}, [tr({}, [td({ colspan: "4" }, "No results yet.")])])
      );
      return;
    }

    const worst = summary.worst;
    const recurrences = summary.identical + summary.same;
    const parts = [
      `The shape in "${this._resultsFor}": `,
      `${summary.count} other shape(s) in the font: `,
      `${summary.identical} identical, ${summary.same} the same, `,
      `${summary.near} near.`,
    ];
    if (summary.turned) {
      parts.push(` ${summary.turned} of them are turned or mirrored.`);
    }
    let text = parts.join("");
    if (recurrences) {
      text +=
        `\nThe copies of this shape differ by up to ` +
        `${formatNumber(worst.distance)} units (worst: "${worst.glyphName}").`;
    } else {
      text +=
        `\nNone of them is within the tolerance, so at this tolerance the ` +
        `shape does not recur; the closest is ` +
        `${formatNumber(summary.closest?.distance ?? worst.distance)} units ` +
        `away ("${summary.closest?.glyphName ?? worst.glyphName}").`;
    }
    if (this._editedGlyphs.size) {
      text +=
        `\nEdited since this search: ${[...this._editedGlyphs].join(", ")}. ` +
        `Search again to measure them.`;
    }
    this._summary.textContent = text;

    const head = tr({}, [
      th({}, "Glyph"),
      th({}, "Δ"),
      th({}, ""),
      th({}, "Nodes"),
    ]);
    const visible = matches.filter(tierEnabled);
    const rows = visible.slice(0, MAX_ROWS).map((match) => {
      const glyphButton = button(
        { type: "button", class: "cf-glyph-button" },
        match.glyphName
      );
      glyphButton.addEventListener("click", () => this._goTo(match));
      const tier = match.tier.replace("-mirrored", "").replace("-", " ");
      // Say *how* the copy had to be turned to match: the bowl of d is the
      // bowl of b, mirrored; the bowl of p is it, flipped.
      const orientation =
        match.orientation && match.orientation !== "as-drawn"
          ? ` · ${match.orientation}`
          : "";
      return tr(
        { class: match.tier.startsWith("near") ? "cf-near" : "" },
        [
          td({}, [glyphButton]),
          td({}, formatNumber(match.distance)),
          td({}, [span({ class: "cf-tier" }, tier + orientation)]),
          td({}, match.sameNodes ? "same" : "—"),
        ]
      );
    });
    if (visible.length > MAX_ROWS) {
      rows.push(
        tr({}, [td({ colspan: "4" }, `… and ${visible.length - MAX_ROWS} more`)])
      );
    }
    this._resultsTable.replaceChildren(thead({}, [head]), tbody({}, rows));
  }

  async _showOnCanvas() {
    const names = new Set([this._resultsFor]);
    for (const match of state.matches.filter(tierEnabled)) {
      names.add(match.glyphName);
    }
    const shown = [...names].slice(0, MAX_GLYPHS_ON_CANVAS);
    try {
      await addGlyphsToText(this.editorController, shown);
      if (shown.length < names.size) {
        this._setStatus(
          `Showing the best ${shown.length} of ${names.size} glyphs.`,
          "hint"
        );
      }
    } catch (e) {
      this._setStatus(e.message, "error");
    }
  }

  async _goTo(match) {
    try {
      const ok = await selectContour(
        this.editorController,
        match.glyphName,
        match.contourIndex
      );
      if (!ok) {
        this._setStatus(`Could not open "${match.glyphName}".`, "error");
      }
    } catch (e) {
      this._setStatus(e.message, "error");
    }
  }

  _setStatus(text, kind = "hint") {
    if (!this._status) {
      return;
    }
    this._status.textContent = text || "";
    const colourClass =
      kind === "error"
        ? "cf-error"
        : kind === "warning"
        ? "cf-warning"
        : kind === "ok"
        ? "cf-ok"
        : "cf-hint";
    this._status.className = `cf-status ${colourClass}`;
  }
}

function formatNumber(value) {
  if (value == null || !Number.isFinite(value)) {
    return "—";
  }
  const rounded = Math.round(value * 10) / 10;
  return String(rounded);
}

if (!customElements.get("panel-commonform-plugin")) {
  customElements.define("panel-commonform-plugin", CommonformPanel);
}
