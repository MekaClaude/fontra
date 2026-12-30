// cadence-panel.js
//
// The sidebar panel of the Cadence Spacer plugin.

import {
  DEFAULT_GRID_STEPS,
  SIDE_DEFS,
  beamDiagnostics,
  changedGlyphs,
  deleteCustEntry,
  loadCustText,
  measureCadenceUnit,
  revertRun,
  runAutoSpacing,
  runTabularPass,
  serializeCust,
  setCustEntry,
  suggestBeamY,
  waitForUndoSteps,
  getLayerGlyphController,
} from "./cadence-engine.js";
import { getPresetNames, loadPreset } from "./cadence-presets.js";
import { state } from "./cadence-state.js";
import { controlStyles } from "../_shared/controls.js";
import { el } from "../_shared/dom.js";
import { Panel } from "../_shared/panel.js";
import { translate } from "./texts.js";

// `el` is imported from ../_shared/dom.js (single source of truth).

const div = (attrs, ...children) => el("div", attrs, children);
const span = (attrs, ...children) => el("span", attrs, children);
const label = (attrs, ...children) => el("label", attrs, children);
const input = (attrs) => el("input", attrs);
const button = (attrs, ...children) => el("button", attrs, children);
const select = (attrs, ...children) => el("select", attrs, children);
const option = (attrs, ...children) => el("option", attrs, children);
const table = (attrs, ...children) => el("table", attrs, children);
const thead = (attrs, ...children) => el("thead", attrs, children);
const tbody = (attrs, ...children) => el("tbody", attrs, children);
const tr = (attrs, ...children) => el("tr", attrs, children);
const th = (attrs, ...children) => el("th", attrs, children);
const td = (attrs, ...children) => el("td", attrs, children);

export default class CadenceSpacerPanel extends Panel {
  identifier = "cadence-spacer-panel-plugin";
  iconPath = "/images/panel-cadence.svg";

  static styles = `
    ${controlStyles}
    #cs-panel { padding: 4px 12px 12px; display: flex; flex-direction: column; gap: 10px; font-size: 12px; }
    .cs-section { display: flex; flex-direction: column; gap: 5px; }
    .cs-section-title {
      font-size: 11px; font-weight: 500; text-transform: uppercase;
      letter-spacing: .05em; color: var(--ui-element-foreground-color);
      opacity: .55; padding-bottom: 2px;
      border-bottom: 0.5px solid var(--ui-border-color);
    }
    .cs-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .cs-row > select, .cs-row > input:is([type="text"], [type="search"]) { flex: 1; min-width: 0; max-width: 70%; }
    /* Short settings sit side by side when there is room for it */
    .cs-pairs { display: grid; grid-template-columns: repeat(auto-fit, minmax(115px, 1fr)); gap: 5px 12px; }
    .cs-pairs > .cs-wide { grid-column: 1 / -1; }
    .cs-toggles { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 4px 12px; }
    .cs-label { color: var(--ui-element-foreground-color); }
    .cs-hint { color: var(--ui-element-foreground-color); opacity: .55; font-size: 11px; line-height: 1.35; }
    .cs-error {
      color: var(--ui-error-color); font-size: 11px; line-height: 1.35;
      white-space: pre-wrap;
    }
    .cs-warning { color: var(--ui-warning-color); font-size: 11px; line-height: 1.35; white-space: pre-wrap; }
    .cs-ok { color: var(--ui-ok-color); font-size: 11px; }
    .cs-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .cs-actions button { flex: 1 1 auto; }
    .cs-table-wrap { max-height: 260px; overflow: auto; border: 0.5px solid var(--ui-border-color); }
    .cs-table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .cs-table th { position: sticky; top: 0; text-align: right; font-weight: 500; padding: 3px 4px;
      background: var(--ui-element-background-color); color: var(--ui-element-foreground-color); opacity: .8; }
    .cs-table th:first-child, .cs-table td:first-child { text-align: left; }
    .cs-table td { padding: 2px 4px; text-align: right; font-variant-numeric: tabular-nums; }
    .cs-table tr.cs-bad td { color: var(--ui-error-color); }
    .cs-editor { max-height: 300px; overflow: auto; display: flex; flex-direction: column; gap: 2px; }
    .cs-editor-row { display: flex; align-items: center; gap: 4px; }
    .cs-editor-row input { min-width: 0; }
    .cs-editor-row .cs-glyph { flex: 1 1 40%; }
    .cs-editor-row .cs-num { flex: 0 1 46px; padding: 0 2px 0 5px; }
    .cs-editor-row .cs-side { flex: 0 1 54px; padding: 0 2px; }
    .cs-editor-row .cs-del { flex: 0 0 22px; padding: 0; }
    .cs-progress { height: 4px; background: var(--ui-field-color); border-radius: 2px; overflow: hidden; }
    .cs-progress-bar { height: 100%; width: 0; background: var(--ui-ok-color); transition: width .1s linear; }
    .cs-summary { font-size: 11px; line-height: 1.4; white-space: pre-wrap; }
  `;

  constructor(editorController) {
    super(editorController);
    this._updateDiagnostics();
    this._refreshTableEditor();
    this._updatePreviewTable(null);
    this._updateApplyState();
    const sceneController = this.editorController.sceneController;
    // A glyph edit makes that glyph's measurements out of date. The plan is
    // kept (the desired sidebearings still stand), but its "current" values
    // are no longer drawn: the overlay must not contradict the canvas.
    sceneController?.addCurrentGlyphChangeListener?.(() => {
      this._markPlansStale();
      this._scheduleDiagnosticsUpdate();
    });
    sceneController?.sceneSettingsController?.addKeyListener?.(
      "selectedGlyphName",
      () => {
        this._scheduleDiagnosticsUpdate();
      }
    );
  }

  getContentElement() {
    // Start out with the first built-in preset, unless a previously-edited
    // table was persisted.
    let restored = false;
    try {
      const raw = localStorage.getItem("fontra.cadence-spacer.cust");
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && typeof saved.text === "string") {
          this._cust = loadCustText(saved.text, saved.source || "saved");
          this._custSource = saved.source || "saved";
          restored = true;
        }
      }
    } catch (e) {
      restored = false;
    }
    if (!restored) {
      const presetName = getPresetNames()[0];
      this._cust = loadPreset(presetName).cust;
      this._custSource = presetName;
    }
    this._results = null;
    this._busy = false;
    // The glyphs changed by each run that was applied, for "Revert last run".
    this._runs = [];
    // Counts the changes that make a preview out of date.
    this._version = 0;
    // NOTE: do NOT adopt the table's beam height on initial load — doing so
    // would clobber a beam height the user has persisted. The table's nBeam is
    // only adopted when the user explicitly loads a preset (see _loadPreset).

    return div({ id: "cs-panel" }, [
      this._buildTableSection(),
      this._buildMeasurementSection(),
      this._buildPreviewSection(),
      this._buildEditorSection(),
    ]);
  }

  // -------------------------------------------------------------------
  // Spacing table
  // -------------------------------------------------------------------

  _buildTableSection() {
    const title = div({ class: "cs-section-title" }, translate("Spacing table"));

    this._presetSelect = select({ class: "cs-select" });
    for (const name of getPresetNames()) {
      this._presetSelect.appendChild(option({ value: name }, name));
    }
    this._presetSelect.value = this._custSource;
    this._presetSelect.addEventListener("change", () => {
      this._loadPreset(this._presetSelect.value);
    });

    const fileInput = input({ type: "file", accept: ".txt,.csv,text/plain" });
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        return;
      }
      try {
        const text = await file.text();
        this._useTable(loadCustText(text, file.name), file.name);
      } catch (e) {
        this._setStatus(e.message, "error");
      }
    });

    this._tableSourceLabel = span(
      { class: "cs-hint" },
      translate("Using: %0", this._custSource)
    );

    const saveButton = button({ type: "button" }, translate("Save table…"));
    saveButton.addEventListener("click", () => this._downloadTable());

    // The browser's own file field is too wide for a sidebar
    fileInput.hidden = true;
    const loadButton = button(
      {
        type: "button",
        title: translate("Load a spacing table from a .txt or .csv file"),
      },
      translate("Load table…")
    );
    loadButton.addEventListener("click", () => {
      fileInput.value = ""; // So that the same file can be loaded again
      fileInput.click();
    });

    return div({ class: "cs-section" }, [
      title,
      div({ class: "cs-row" }, [
        label({ class: "cs-label" }, translate("Preset")),
        this._presetSelect,
      ]),
      div({ class: "cs-actions" }, [loadButton, fileInput, saveButton]),
      this._tableSourceLabel,
    ]);
  }

  // -------------------------------------------------------------------
  // Measurement
  // -------------------------------------------------------------------

  _buildMeasurementSection() {
    const title = div({ class: "cs-section-title" }, translate("Measurement"));

    this._gridStepsInput = input({
      type: "number",
      min: "1",
      step: "1",
      value: String(state.gridSteps),
    });
    this._gridStepsInput.addEventListener("change", () => {
      const value = parseInt(this._gridStepsInput.value, 10);
      state.gridSteps =
        Number.isFinite(value) && value > 0 ? value : DEFAULT_GRID_STEPS;
      this._gridStepsInput.value = String(state.gridSteps);
      this._invalidatePreview();
      this._updateDiagnostics();
    });

    this._refSelect = select({});
    for (const name of ["n", "m"]) {
      this._refSelect.appendChild(option({ value: name }, name));
    }
    this._refSelect.value = state.refGlyphName;
    this._refSelect.addEventListener("change", () => {
      state.refGlyphName = this._refSelect.value;
      this._invalidatePreview();
      this._updateDiagnostics();
    });

    this._beamInput = input({
      type: "number",
      step: "1",
      value: String(state.beamY),
    });
    this._beamInput.addEventListener("change", () => {
      const value = parseFloat(this._beamInput.value);
      if (Number.isFinite(value)) {
        state.beamY = value;
        this._beamInput.value = String(state.beamY);
      }
      this._updateDiagnostics();
      this._invalidatePreview();
    });

    const suggestButton = button({ type: "button" }, translate("From glyph"));
    suggestButton.title = translate("Put the beam in the middle of the selected glyph");
    suggestButton.addEventListener("click", () => this._suggestBeam());

    this._diagnostics = div({ class: "cs-hint" }, "—");

    const toggles = [
      // "enabled" gates the whole overlay, and it is persisted: without a
      // control for it, a stale setting left the overlay blank with no way
      // to bring it back except in the developer tools.
      { key: "enabled", label: translate("Overlay on") },
      { key: "showBeam", label: translate("Show beam") },
      { key: "showCrossings", label: translate("Show stem crossings") },
      { key: "showSidebearings", label: translate("Show sidebearings") },
      { key: "showDesired", label: translate("Show desired sidebearings") },
    ];
    const toggleRows = toggles.map(({ key, label: text }) => {
      const chk = input({ type: "checkbox", checked: state[key] });
      chk.addEventListener("change", () => {
        state[key] = chk.checked;
        this._requestCanvasUpdate();
      });
      return div({ class: "cs-row" }, [label({ class: "cs-label" }, text), chk]);
    });

    return div({ class: "cs-section" }, [
      title,
      div({ class: "cs-pairs" }, [
        div({ class: "cs-row cs-wide" }, [
          label({ class: "cs-label" }, translate("Grid steps")),
          this._gridStepsInput,
        ]),
        div({ class: "cs-row cs-wide" }, [
          label({ class: "cs-label" }, translate("Reference glyph")),
          this._refSelect,
        ]),
        div({ class: "cs-row" }, [
          label({ class: "cs-label" }, translate("Beam Y")),
          this._beamInput,
        ]),
        suggestButton,
      ]),
      this._diagnostics,
      div({ class: "cs-toggles" }, toggleRows),
    ]);
  }

  // -------------------------------------------------------------------
  // Preview (dry run) and apply
  // -------------------------------------------------------------------

  _buildPreviewSection() {
    const title = div({ class: "cs-section-title" }, translate("Preview"));

    this._previewButton = button({ type: "button" }, translate("Preview (dry run)"));
    this._previewButton.addEventListener("click", () => {
      if (this._busy) {
        this._cancelled = true;
      } else {
        this._runPreview();
      }
    });

    this._revertButton = button({ type: "button" }, translate("Revert last run"));
    this._revertButton.title = translate(
      "Undo the last spacing or tabular run in every glyph that was not edited since"
    );
    this._revertButton.disabled = true;
    this._revertButton.addEventListener("click", () => this._revertLastRun());

    this._applyButton = button({ type: "button" }, translate("Apply spacing"));
    this._applyButton.disabled = true;
    this._applyButton.addEventListener("click", () => this._applySpacing());

    this._applyAsMetricsKeysCheckbox = input({
      type: "checkbox",
      checked: !!state.applyAsMetricsKeys,
    });
    this._applyAsMetricsKeysCheckbox.addEventListener("change", () => {
      state.applyAsMetricsKeys = this._applyAsMetricsKeysCheckbox.checked;
      this._invalidatePreview();
    });
    const metricsKeysRow = div({ class: "cs-row" }, [
      label(
        {
          class: "cs-label",
          title: translate(
            "Glyphs whose sidebearings follow metrics key expressions are skipped; the resulting sidebearings of the other glyphs are stored as numeric metrics keys."
          ),
        },
        translate("Apply as metrics keys")
      ),
      this._applyAsMetricsKeysCheckbox,
    ]);
    const metricsKeysHint = div(
      { class: "cs-hint" },
      translate(
        "Only key glyphs are spaced; derived glyphs follow their metrics keys, and the result can be re-applied with Update Metrics."
      )
    );

    this._progressFill = div({ class: "cs-progress-bar" });
    this._progress = div({ class: "cs-progress" }, [this._progressFill]);

    this._status = div({ class: "cs-hint" }, "");
    this._summary = div({ class: "cs-summary" }, "");

    this._previewTable = table({ class: "cs-table" });
    this._previewTableWrap = div({ class: "cs-table-wrap" }, [this._previewTable]);

    this._layerModeSelect = select({});
    this._layerModeSelect.appendChild(
      option({ value: "editing" }, translate("editing layer(s)"))
    );
    this._layerModeSelect.appendChild(
      option({ value: "all" }, translate("all layers"))
    );
    this._layerModeSelect.addEventListener("change", () => this._invalidatePreview());

    this._scopeSelect = select({});
    this._scopeSelect.appendChild(
      option({ value: "table" }, translate("all in the table"))
    );
    this._scopeSelect.appendChild(
      option({ value: "canvas" }, translate("only on the canvas"))
    );
    this._scopeSelect.addEventListener("change", () => this._invalidatePreview());

    return div({ class: "cs-section" }, [
      title,
      div({ class: "cs-row" }, [
        label({ class: "cs-label" }, translate("Apply to")),
        this._layerModeSelect,
      ]),
      div({ class: "cs-row" }, [
        label({ class: "cs-label" }, translate("Glyphs")),
        this._scopeSelect,
      ]),
      metricsKeysRow,
      metricsKeysHint,
      div({ class: "cs-actions" }, [
        this._previewButton,
        this._applyButton,
        this._revertButton,
      ]),
      this._progress,
      this._status,
      this._summary,
      this._previewTableWrap,
    ]);
  }

  // -------------------------------------------------------------------
  // Spacing-table editor + tabular figures
  // -------------------------------------------------------------------

  _buildEditorSection() {
    const title = div({ class: "cs-section-title" }, translate("Table editor"));

    this._editorFilter = input({
      type: "search",
      placeholder: translate("filter glyphs"),
    });
    // The editor rows are rebuilt from scratch, so filtering is debounced:
    // rebuilding on every keystroke recreated five elements and four
    // listeners per entry, for every entry in the table.
    this._editorFilter.addEventListener("input", () => {
      if (this._editorFilterTimer) {
        clearTimeout(this._editorFilterTimer);
      }
      this._editorFilterTimer = setTimeout(() => {
        this._editorFilterTimer = null;
        this._refreshTableEditor();
      }, 150);
    });

    this._editorList = div({ class: "cs-editor" });

    const newName = input({ type: "text", placeholder: "glyph", class: "cs-glyph" });
    const newSide = select({ class: "cs-side" });
    for (const sideDef of SIDE_DEFS) {
      newSide.appendChild(option({ value: sideDef }, sideDef));
    }
    const newLeft = input({ type: "number", step: "1", value: "8", class: "cs-num" });
    const newRight = input({ type: "number", step: "1", value: "8", class: "cs-num" });
    const addButton = button({ type: "button", class: "cs-del" }, "+");
    addButton.addEventListener("click", () => {
      try {
        setCustEntry(this._cust, newName.value, {
          sideDef: newSide.value,
          left: newLeft.value,
          right: newRight.value,
          beam: "Beam",
        });
        newName.value = "";
        this._refreshTableEditor();
        this._invalidatePreview();
        this._persistCust();
        this._setStatus(translate("Added a spacing-table entry."), "ok");
      } catch (e) {
        this._setStatus(e.message, "error");
      }
    });

    // --- tabular (fixed width) figures ---
    this._tabularWidthInput = input({
      type: "number",
      step: "1",
      value: String(this._cust.meta.tabularWidth ?? 600),
    });
    this._tabularWidthInput.addEventListener("change", () => {
      const value = parseFloat(this._tabularWidthInput.value);
      this._cust.meta.tabularWidth = Number.isFinite(value) ? value : null;
      this._invalidatePreview();
      this._persistCust();
    });

    this._tabularGlyphsInput = input({
      type: "text",
      value: (this._cust.meta.tabular || []).join(","),
    });
    this._tabularGlyphsInput.addEventListener("change", () => {
      this._cust.meta.tabular = this._tabularGlyphsInput.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      this._invalidatePreview();
      this._persistCust();
    });

    this._tabularPreviewButton = button(
      { type: "button" },
      translate("Preview tabular")
    );
    this._tabularPreviewButton.addEventListener("click", () => this._runTabular(true));
    this._tabularApplyButton = button({ type: "button" }, translate("Apply tabular"));
    this._tabularApplyButton.addEventListener("click", () => this._runTabular(false));

    return div({ class: "cs-section" }, [
      title,
      div({ class: "cs-row" }, [
        label({ class: "cs-label" }, translate("Filter")),
        this._editorFilter,
      ]),
      this._editorList,
      div({ class: "cs-editor-row" }, [newName, newSide, newLeft, newRight, addButton]),
      div({ class: "cs-section-title" }, translate("Tabular figures")),
      div({ class: "cs-row" }, [
        label({ class: "cs-label" }, translate("Width")),
        this._tabularWidthInput,
      ]),
      div({ class: "cs-row" }, [
        label({ class: "cs-label" }, translate("Glyphs")),
        this._tabularGlyphsInput,
      ]),
      div({ class: "cs-actions" }, [
        this._tabularPreviewButton,
        this._tabularApplyButton,
      ]),
    ]);
  }

  // -------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------

  _persistCust() {
    try {
      localStorage.setItem(
        "fontra.cadence-spacer.cust",
        JSON.stringify({ text: serializeCust(this._cust), source: this._custSource })
      );
    } catch (e) {
      // Storage unavailable: ignore.
    }
  }

  _loadPreset(name) {
    let preset;
    try {
      preset = loadPreset(name);
    } catch (e) {
      this._setStatus(e.message, "error");
      return;
    }
    this._useTable(preset.cust, name);
  }

  // Everything in the panel that shows a part of the table has to follow it.
  _useTable(cust, source) {
    this._cust = cust;
    this._custSource = source;
    this._tableSourceLabel.textContent = translate("Using: %0", this._custSource);
    this._adoptTableBeam();
    this._tabularWidthInput.value = String(this._cust.meta.tabularWidth ?? 600);
    this._tabularGlyphsInput.value = (this._cust.meta.tabular || []).join(",");
    this._refreshTableEditor();
    this._invalidatePreview();
    this._updateDiagnostics();
    this._persistCust();
    this._setStatus(translate('Loaded the "%0" spacing table.', source), "ok");
  }

  // A spacing table may declare its own beam height ("nBeam=200"); when it
  // does, the panel follows it.
  _adoptTableBeam() {
    const tableBeam = this._cust?.meta?.nBeam;
    if (tableBeam != null) {
      state.beamY = tableBeam;
      if (this._beamInput) {
        this._beamInput.value = String(state.beamY);
      }
    }
  }

  _downloadTable() {
    try {
      const text = serializeCust(this._cust);
      const blob = new Blob([text], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "cadence-table.txt";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this._setStatus(translate("Saved the spacing table as cadence-table.txt."), "ok");
    } catch (e) {
      this._setStatus(e.message, "error");
    }
  }

  async _suggestBeam() {
    try {
      const sceneController = this.editorController.sceneController;
      const glyphName = sceneController?.sceneSettings?.selectedGlyphName;
      if (!glyphName) {
        this._setStatus(translate("No glyph is selected."), "error");
        return;
      }
      const layerName = sceneController?.editingLayerNames?.[0] ?? null;
      const controller = await getLayerGlyphController(
        this.editorController,
        glyphName,
        layerName
      );
      if (!controller) {
        this._setStatus(translate("Could not load the selected glyph."), "error");
        return;
      }
      state.beamY = suggestBeamY(controller);
      this._beamInput.value = String(state.beamY);
      this._updateDiagnostics();
      this._invalidatePreview();
      this._setStatus(
        translate('Beam set to y=%0 (middle of "%1").', state.beamY, glyphName),
        "ok"
      );
    } catch (e) {
      this._setStatus(e.message, "error");
    }
  }

  async _updateDiagnostics() {
    if (!this._diagnostics) {
      return;
    }
    // Sequence token: two overlapping runs (a beam change and a selection
    // change in the same event-loop turn) could otherwise land out of
    // order, and the diagnostics box would then describe a beam or a glyph
    // that is no longer current.
    const token = (this._diagnosticsToken = (this._diagnosticsToken || 0) + 1);
    const isCurrent = () => token === this._diagnosticsToken;
    const selectedGlyphInfo = await this._describeSelectedGlyph();
    if (!isCurrent()) {
      return;
    }
    try {
      const sceneController = this.editorController.sceneController;
      const primaryLayer = sceneController?.editingLayerNames?.[0] ?? null;
      const info = await measureCadenceUnit({
        editor: this.editorController,
        refGlyphName: state.refGlyphName,
        beamY: state.beamY,
        gridSteps: state.gridSteps,
        layerName: primaryLayer,
      });
      if (!isCurrent()) {
        return;
      }
      this._selectedGlyphInfo = selectedGlyphInfo;
      this._diagnostics.textContent = translate(
        'Reference "%0": %1 beam crossing(s), %2 stem(s).\nStem interval: %3 units\nCadence unit: %4 units (%5 grid steps)%6%7',
        info.refGlyphName,
        info.crossingCount,
        info.stemCount,
        formatNumber(info.interval),
        formatNumber(info.cadenceUnit),
        info.gridSteps,
        info.warnings?.length ? `\n${info.warnings.join("\n")}` : "",
        this._selectedGlyphInfo ? `\n${this._selectedGlyphInfo}` : ""
      );
      this._selectedGlyphInfo = null;
    } catch (e) {
      if (!isCurrent()) {
        return;
      }
      this._selectedGlyphInfo = null;
      this._diagnostics.textContent = translate(
        'Cannot measure the reference glyph "%0": %1',
        state.refGlyphName,
        e.message
      );
    }
  }

  // The diagnostics do two scene lookups and two full path walks, so they
  // are debounced: a drag-edit fires the glyph-change listener continuously
  // and there is no point measuring on every intermediate position.
  _scheduleDiagnosticsUpdate() {
    if (this._diagnosticsTimer !== null) {
      clearTimeout(this._diagnosticsTimer);
    }
    this._diagnosticsTimer = setTimeout(() => {
      this._diagnosticsTimer = null;
      this._updateDiagnostics();
    }, 150);
  }

  _glyphNames() {
    // fontController.glyphMap is the font's live glyph map; its keys are the
    // glyph names (see shaper-controller.js:121).
    return Object.keys(this.editorController.fontController.glyphMap || {});
  }

  // A one-line report about the glyph that is currently open: how many
  // times the beam crosses it, and whether the beam is usable there.
  async _describeSelectedGlyph() {
    try {
      const sceneController = this.editorController.sceneController;
      const glyphName = sceneController?.sceneSettings?.selectedGlyphName;
      if (!glyphName) {
        return null;
      }
      const layerName = sceneController?.editingLayerNames?.[0] ?? null;
      const controller = await getLayerGlyphController(
        this.editorController,
        glyphName,
        layerName
      );
      if (!controller) {
        return null;
      }
      const info = beamDiagnostics(controller, state.beamY);
      return translate(
        'Selected "%0": %1 beam crossing(s)%2',
        glyphName,
        info.crossingCount,
        info.isUsable ? "" : translate(" (odd or too few — check the beam height)")
      );
    } catch (e) {
      return null;
    }
  }

  _layerMode() {
    return this._layerModeSelect?.value === "all" ? "all" : "editing";
  }

  // The glyphs the run is limited to, or null for the whole table.
  _scope() {
    if (this._scopeSelect.value !== "canvas") {
      return null;
    }
    const lines =
      this.editorController.sceneController.sceneModel.positionedLines || [];
    return new Set(
      lines.flatMap((line) => line.glyphs || []).map((glyph) => glyph.glyphName)
    );
  }

  _editingLayers() {
    return JSON.stringify(this.editorController.sceneController.editingLayerNames);
  }

  async _revertLastRun() {
    if (this._busy || !this._runs.length) {
      return;
    }
    this._busy = true;
    this._setBusy(true);
    try {
      const { reverted, skipped } = await revertRun(
        this.editorController,
        this._runs.at(-1)
      );
      this._runs.pop();
      this._invalidatePreview();
      this._summary.textContent = "";
      this._setStatus(
        translate(
          "Reverted %0 glyph(s).%1",
          reverted.length,
          skipped.length
            ? translate(
                " Left alone, because they were edited or undone since: %0.",
                skipped.join(", ")
              )
            : ""
        ),
        skipped.length ? "warning" : "ok"
      );
    } catch (e) {
      this._setStatus(e.message, "error");
    } finally {
      this._busy = false;
      this._setBusy(false);
    }
  }

  // Remember what a run changed. A cancelled run counts too.
  async _rememberRun(results) {
    const names = changedGlyphs(results);
    if (names.length) {
      this._runs.push(names);
      await waitForUndoSteps(this.editorController, names);
    }
  }

  async _runPreview() {
    if (this._busy) {
      return;
    }
    const version = this._version;
    const layers = this._editingLayers();
    this._busy = true;
    this._setBusy(true);
    this._progressFill.style.width = "0%";
    this._summary.textContent = "";
    try {
      const result = await runAutoSpacing({
        editor: this.editorController,
        cust: this._cust,
        glyphNames: this._glyphNames(),
        gridSteps: state.gridSteps,
        refGlyphName: state.refGlyphName,
        beamY: state.beamY,
        dryRun: true,
        layerMode: this._layerMode(),
        applyAsMetricsKeys: !!state.applyAsMetricsKeys,
        onlyGlyphs: this._scope(),
        isCancelled: () => this._cancelled,
        onProgress: (i, total) => this._setProgress(i, total),
      });
      if (result.cancelled) {
        this._invalidatePreview();
        this._setStatus(translate("Preview cancelled."));
        return;
      }
      if (version !== this._version) {
        this._setStatus(
          translate("The settings changed. Run Preview again."),
          "warning"
        );
        return;
      }
      this._plan = result;
      this._planLayers = layers;
      this._results = result.results;
      this._updatePreviewTable(result);
      this._storePlans(result.results);
      this._summary.textContent = formatSummary(result);
      this._setStatus(
        translate(
          "Preview: %0 glyph(s) in the table, %1 measured successfully.",
          result.targetCount,
          result.summary.ok
        ),
        "ok"
      );
    } catch (e) {
      this._plan = null;
      this._results = null;
      this._updatePreviewTable(null);
      this._setStatus(e.message, "error");
    } finally {
      this._busy = false;
      this._setBusy(false);
    }
  }

  async _applySpacing() {
    if (this._busy) {
      return;
    }
    if (this._planLayers !== this._editingLayers()) {
      // The run would go to another layer than the one that was previewed.
      this._invalidatePreview();
      this._setStatus(
        translate(
          "Another layer is being edited than in the preview. Run Preview again."
        ),
        "warning"
      );
      return;
    }
    this._busy = true;
    this._setBusy(true);
    this._progressFill.style.width = "0%";
    try {
      const result = await runAutoSpacing({
        editor: this.editorController,
        cust: this._cust,
        glyphNames: this._glyphNames(),
        gridSteps: state.gridSteps,
        refGlyphName: state.refGlyphName,
        beamY: state.beamY,
        dryRun: false,
        senderID: this,
        layerMode: this._layerMode(),
        applyAsMetricsKeys: !!state.applyAsMetricsKeys,
        onlyGlyphs: this._scope(),
        isCancelled: () => this._cancelled,
        onProgress: (i, total) => this._setProgress(i, total),
      });
      await this._rememberRun(result.results);
      this._results = result.results;
      this._updatePreviewTable(result);
      this._storePlans(result.results);
      this._plan = null;
      this._summary.textContent = formatSummary(result);
      // Count what was really applied. `summary.ok` is the number of glyphs
      // that measured successfully, which is *not* the number of applied
      // glyphs once some of them are skipped — subtracting the failures from
      // it can even produce a negative count.
      const appliedCount = result.results.filter(
        (r) => r.status === "ok" && r.applied === true
      ).length;
      const keyedCount = result.results.filter((r) => r.status === "keyed").length;
      const failed = result.results.filter(
        (r) => r.status !== "ok" && r.status !== "keyed"
      ).length;
      const keyedNote = keyedCount
        ? translate(" %0 carried by metrics keys.", keyedCount)
        : "";
      if (result.cancelled) {
        this._setStatus(
          translate(
            "Cancelled after %0 glyph(s). Revert last run takes them back.",
            appliedCount
          ),
          "warning"
        );
      } else if (failed > 0) {
        this._setStatus(
          translate(
            "Applied %0 of %1 glyph(s); %2 could not be applied.%3",
            appliedCount,
            result.results.length,
            failed,
            keyedNote
          ),
          "warning"
        );
      } else {
        this._setStatus(
          translate("Applied %0 glyph(s).%1", appliedCount, keyedNote),
          "ok"
        );
      }
    } catch (e) {
      this._setStatus(e.message, "error");
    } finally {
      this._busy = false;
      this._setBusy(false);
    }
  }

  async _runTabular(dryRun) {
    if (this._busy) {
      return;
    }
    this._busy = true;
    this._setBusy(true);
    this._progressFill.style.width = "0%";
    try {
      const result = await runTabularPass({
        editor: this.editorController,
        cust: this._cust,
        dryRun,
        senderID: this,
        layerMode: this._layerMode(),
        isCancelled: () => this._cancelled,
        onProgress: (i, total) => this._setProgress(i, total),
      });
      this._updatePreviewTable(result);
      this._summary.textContent = formatSummary(result);
      if (!dryRun) {
        await this._rememberRun(result.results);
        // The previewed spacing was measured on the old widths.
        this._plan = null;
        this._storePlans([]);
      }
      if (result.cancelled) {
        this._setStatus(translate("Tabular run cancelled."), "warning");
      } else if (dryRun) {
        this._setStatus(
          translate(
            "Tabular preview: %0 glyph(s) with a fixed width of %1.",
            result.targetCount,
            this._cust.meta.tabularWidth
          ),
          "ok"
        );
      } else {
        const appliedCount = result.results.filter(
          (r) => r.status === "ok" && r.applied === true
        ).length;
        this._setStatus(
          translate("Tabular widths applied to %0 glyph(s).", appliedCount),
          "ok"
        );
      }
    } catch (e) {
      this._setStatus(e.message, "error");
    } finally {
      this._busy = false;
      this._setBusy(false);
    }
  }

  _storePlans(results) {
    const plans = new Map();
    for (const result of results) {
      if (result.status === "ok") {
        plans.set(result.glyphName, {
          beamY: result.beamY,
          currentLeft: result.currentLeft,
          currentRight: result.currentRight,
          desiredLeft: result.desiredLeft,
          desiredRight: result.desiredRight,
          // Set when the glyph is edited: the "current" sidebearings were
          // measured on the old outline and are no longer true.
          stale: false,
        });
      }
    }
    state.plans = plans;
    this._requestCanvasUpdate();
  }

  // A glyph edit makes the measurements of that glyph out of date. The plan
  // is kept — the desired sidebearings are still what the designer asked
  // for — but the stale "current" values are no longer drawn, so the overlay
  // cannot contradict the canvas.
  _markPlansStale() {
    const glyphName =
      this.editorController.sceneController?.sceneSettings?.selectedGlyphName;
    const plan = glyphName ? state.plans.get(glyphName) : null;
    if (!plan || plan.stale) {
      return;
    }
    plan.stale = true;
    this._requestCanvasUpdate();
    this._setStatus(
      translate(
        '"%0" was edited: its measured sidebearings are out of date. Run Preview again to measure it anew.',
        glyphName
      ),
      "warning"
    );
  }

  _updatePreviewTable(result) {
    const headRows = [];
    const bodyRows = [];
    if (result?.results?.length) {
      const isTabular = result.results[0].kind === "tabular";
      // The table is built in one synchronous batch, nine cells per row: on
      // a font with a thousand entries that is nine thousand DOM nodes at
      // once, and the panel stops responding for a moment. Only the first
      // rows are shown, and the rest is counted.
      const MAX_PREVIEW_ROWS = 200;
      const results = result.results;
      const shown = results.slice(0, MAX_PREVIEW_ROWS);
      const omitted = results.length - shown.length;
      if (isTabular) {
        headRows.push(
          tr({}, [
            th({}, translate("Glyph")),
            th({}, translate("Advance")),
            th({}, translate("Fixed")),
            th({}, "Δ"),
            th({}, ""),
          ])
        );
        for (const item of shown) {
          bodyRows.push(
            tr({ class: item.status === "ok" ? "" : "cs-bad" }, [
              td({}, item.glyphName),
              td({}, formatNumber(item.xAdvanceBefore)),
              td({}, formatNumber(item.xAdvanceDesired)),
              td(
                {},
                formatNumber((item.xAdvanceDesired ?? 0) - (item.xAdvanceBefore ?? 0))
              ),
              td({}, item.message || ""),
            ])
          );
        }
      } else {
        headRows.push(
          tr({}, [
            th({}, translate("Glyph")),
            th({}, "SD"),
            th({}, translate("cur L")),
            th({}, translate("want L")),
            th({}, "ΔL"),
            th({}, translate("cur R")),
            th({}, translate("want R")),
            th({}, "ΔR"),
            th({}, ""),
          ])
        );
        for (const item of shown) {
          const bad = item.status !== "ok" && item.status !== "keyed";
          bodyRows.push(
            tr({ class: bad ? "cs-bad" : "" }, [
              td({}, item.glyphName),
              td({}, item.sideDef || ""),
              td({}, formatNumber(item.currentLeft)),
              td({}, formatNumber(item.desiredLeft)),
              td({}, formatNumber(item.deltaLeft)),
              td({}, formatNumber(item.currentRight)),
              td({}, formatNumber(item.desiredRight)),
              td({}, formatNumber(item.deltaRight)),
              td({}, item.message || (item.applied ? translate("applied") : "")),
            ])
          );
        }
      }
      if (omitted > 0) {
        bodyRows.push(
          tr({ class: "cs-bad" }, [
            td(
              { colspan: "9" },
              translate(
                "…and %0 more glyph(s). The full result is in the summary above.",
                omitted
              )
            ),
          ])
        );
      }
    } else {
      bodyRows.push(
        tr({}, [
          td(
            { colspan: "9" },
            translate("No preview yet — press “Preview (dry run)”.")
          ),
        ])
      );
    }
    this._previewTable.replaceChildren(thead({}, headRows), tbody({}, bodyRows));
  }

  _refreshTableEditor() {
    if (!this._editorList) {
      return;
    }
    const filter = (this._editorFilter?.value || "").trim().toLowerCase();
    const rows = [];
    for (const key of this._cust.order) {
      const entry = this._cust.entries.get(key);
      if (!entry) {
        continue;
      }
      if (filter && !key.toLowerCase().includes(filter)) {
        continue;
      }
      rows.push(this._makeEditorRow(key, entry));
    }
    this._editorList.replaceChildren(...rows);
  }

  _makeEditorRow(key, entry) {
    const nameInput = input({ type: "text", value: key, class: "cs-glyph" });
    const sideSelect = select({ class: "cs-side" });
    for (const sideDef of SIDE_DEFS) {
      sideSelect.appendChild(option({ value: sideDef }, sideDef));
    }
    sideSelect.value = entry.sideDef;
    const leftInput = input({
      type: "number",
      step: "1",
      value: String(entry.left),
      class: "cs-num",
    });
    const rightInput = input({
      type: "number",
      step: "1",
      value: String(entry.right),
      class: "cs-num",
    });
    const deleteButton = button({ type: "button", class: "cs-del" }, "×");

    const commit = () => {
      try {
        const newKey = nameInput.value.trim();
        if (!newKey) {
          this._setStatus(
            translate("A spacing-table entry needs a glyph name."),
            "error"
          );
          nameInput.value = key;
          return;
        }
        const newValues = {
          sideDef: sideSelect.value,
          left: leftInput.value,
          right: rightInput.value,
          beam: entry.beam,
        };
        if (newKey === key) {
          setCustEntry(this._cust, key, newValues);
        } else {
          if (this._cust.entries.has(newKey)) {
            this._setStatus(
              translate('An entry named "%0" already exists.', newKey),
              "error"
            );
            nameInput.value = key;
            return;
          }
          // Create the new entry first, then remove the old one, so a failure
          // can never silently delete the user's data.
          setCustEntry(this._cust, newKey, newValues);
          deleteCustEntry(this._cust, key);
        }
        this._refreshTableEditor();
        this._invalidatePreview();
        this._persistCust();
        this._setStatus(translate('Updated the entry for "%0".', newKey), "ok");
      } catch (e) {
        this._setStatus(e.message, "error");
      }
    };

    nameInput.addEventListener("change", commit);
    sideSelect.addEventListener("change", commit);
    leftInput.addEventListener("change", commit);
    rightInput.addEventListener("change", commit);
    deleteButton.addEventListener("click", () => {
      deleteCustEntry(this._cust, key);
      this._refreshTableEditor();
      this._invalidatePreview();
      // The removal must be written to the storage, like every other change
      // to the table — otherwise the entry comes back on the next reload.
      this._persistCust();
      this._setStatus(translate('Removed the entry for "%0".', key), "ok");
    });

    return div({ class: "cs-editor-row" }, [
      nameInput,
      sideSelect,
      leftInput,
      rightInput,
      deleteButton,
    ]);
  }

  _invalidatePreview() {
    this._version++;
    this._plan = null;
    this._results = null;
    state.plans = new Map();
    this._updatePreviewTable(null);
    this._updateApplyState();
    this._requestCanvasUpdate();
  }

  _updateApplyState() {
    if (!this._applyButton) {
      return;
    }
    const readOnly = !!this.editorController.fontController.readOnly;
    this._applyButton.disabled = readOnly || !this._plan;
    this._revertButton.disabled = readOnly || !this._runs.length;
    this._applyButton.title = readOnly ? translate("The font is read-only.") : "";
  }

  _setBusy(busy) {
    this._cancelled = false;
    this._previewButton.textContent = busy
      ? translate("Cancel")
      : translate("Preview (dry run)");
    this._revertButton.disabled = busy;
    this._tabularPreviewButton.disabled = busy;
    this._tabularApplyButton.disabled = busy;
    if (!busy) {
      this._updateApplyState();
    } else {
      this._applyButton.disabled = true;
    }
  }

  _setProgress(index, total) {
    const percent = total ? Math.round((index / total) * 100) : 0;
    this._progressFill.style.width = `${percent}%`;
  }

  _setStatus(text, kind = "hint") {
    if (!this._status) {
      return;
    }
    this._status.textContent = text || "";
    this._status.className =
      kind === "error"
        ? "cs-error"
        : kind === "warning"
          ? "cs-warning"
          : kind === "ok"
            ? "cs-ok"
            : "cs-hint";
  }

  _requestCanvasUpdate() {
    this.editorController.canvasController?.requestUpdate();
  }
}

function formatNumber(value) {
  if (value == null || !Number.isFinite(value)) {
    return "—";
  }
  const rounded = Math.round(value * 10) / 10;
  return String(rounded);
}

function formatSummary(result) {
  const summary = result.summary || {};
  const parts = [
    `targets: ${summary.total ?? 0}`,
    `ok: ${summary.ok ?? 0}`,
    `missing: ${summary.missing ?? 0}`,
    `locked: ${summary.locked ?? 0}`,
    `errors: ${summary.error ?? 0}`,
  ];
  if (summary.keyed) {
    parts.push(`keyed: ${summary.keyed}`);
  }
  if (summary["read-only"]) {
    parts.push(`read-only: ${summary["read-only"]}`);
  }
  let text = parts.join("  ·  ");
  if (result.cadence) {
    text += translate(
      "\ncadence unit %0 (stem interval %1 / %2 steps)",
      formatNumber(result.cadence.cadenceUnit),
      formatNumber(result.cadence.interval),
      result.cadence.gridSteps
    );
  }
  const warnings = [
    ...(result.cadence?.warnings || []),
    ...(result.results || []).flatMap((r) => r.warnings || []),
  ];
  if (warnings.length) {
    text += `\n${[...new Set(warnings)].join("\n")}`;
  }
  return text;
}

if (!customElements.get("panel-cadence-spacer-plugin")) {
  customElements.define("panel-cadence-spacer-plugin", CadenceSpacerPanel);
}
