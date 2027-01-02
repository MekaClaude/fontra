/**
 * panel-curve-harmonizer — how full the curves are, and how well they flow.
 * The geometry is in @fontra/core/curve-harmonizer.js.
 */
import { registerAction } from "@fontra/core/actions.js";
import {
  ROUND,
  TENSION_MAX,
  TENSION_MIN,
  TENSION_PRESETS,
  curveStraightLines,
  getCurveSegments,
  getLineSegments,
  getOutsideTurn,
  getSegmentShape,
  harmonize,
  measureFlow,
  measureTension,
  setTension,
} from "@fontra/core/curve-harmonizer.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { ObservableController } from "@fontra/core/observable-object.ts";
import {
  LiveEdit,
  getEditedGlyph,
  getEditedPath,
  getSelectedPoints,
} from "./live-edit.js";
import {
  SliderRow,
  controlStyles,
  icon,
  makeButton,
  makeCheckbox,
  watchOutline,
} from "./panel-controls.js";
import Panel from "./panel.js";
import {
  glyphSelector,
  registerVisualizationLayerDefinition,
} from "./visualization-layer-definitions.js";

const PRESET_ICONS = {
  soft: icon(`<path d="M5 19C5 15.5 15.5 5 19 5"/>`),
  round: icon(`<path d="M5 19C5 11.3 11.3 5 19 5"/>`),
  full: icon(`<path d="M5 19C5 8 8 5 19 5"/>`),
  square: icon(`<path d="M5 19C5 5 5 5 19 5"/>`),
};

const toPercent = (tension) => Math.round(tension * 100);
// The slider has whole numbers. Its 55 is a real circle.
const fromPercent = (percent) => (percent === toPercent(ROUND) ? ROUND : percent / 100);

registerVisualizationLayerDefinition({
  identifier: "fontra.curve-harmonizer.before",
  name: "Curve Harmonizer: shape before",
  selectionFunc: glyphSelector("editing"),
  zIndex: 490,
  screenParameters: { strokeWidth: 1.5 },
  colors: { strokeColor: "#d9660fCC" },
  colorsDarkMode: { strokeColor: "#ffa45cCC" },
  draw: ({ context, parameters, model }) => {
    if (model.harmonizerBefore) {
      context.strokeStyle = parameters.strokeColor;
      context.lineWidth = parameters.strokeWidth;
      context.stroke(model.harmonizerBefore);
    }
  },
});

export default class CurveHarmonizerPanel extends Panel {
  identifier = "curve-harmonizer";
  iconPath = "/images/panel-curve-harmonizer.svg";

  static styles = `
    ${controlStyles}
    .presets { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.3em; }
    .presets button { padding: 0.2em 0; display: grid; place-items: center; }
    .presets svg { width: 1.9em; height: 1.9em; }
    .meter { height: 0.45em; border-radius: var(--ui-radius-s); background: var(--ui-field-color); overflow: hidden; }
    .meter div { height: 100%; border-radius: inherit; background: var(--accent-color); }
    .flow { display: grid; grid-template-columns: 5.6em minmax(0, 1fr) 4.6em; gap: 0.6em; align-items: center; }
    .flow output { font-weight: 600; }
    .match { display: grid; grid-template-columns: minmax(0, 1fr) 4.2em auto; gap: 0.5em; align-items: center; }
  `;

  constructor(editorController) {
    super(editorController);
    this.sceneController = editorController.sceneController;
    this.sceneModel = this.sceneController.sceneModel;
    this.liveEdit = new LiveEdit(this.sceneController);
    this.settingsController.synchronizeWithLocalStorage(
      "fontra-curve-harmonizer-",
      true
    );
    this.scheduleUpdate = watchOutline(this);
    this.settingsController.addListener(() => this.scheduleUpdate());

    registerAction(
      "action.harmonize-curves",
      {
        topic: "0030-action-topics.menu.edit",
        sortIndex: 102,
        defaultShortCuts: [{ baseKey: "h", shiftKey: true }],
      },
      () => this.harmonize(),
      () => this.getSegments().length > 0
    );
  }

  get settingsController() {
    return (this._settingsController ??= new ObservableController({
      optical: true,
      movePoints: false,
      strength: 100,
      matchGlyph: "o",
    }));
  }

  get settings() {
    return this.settingsController.model;
  }

  getSegments(path = getEditedPath(this.sceneModel), getAll = getCurveSegments) {
    return path ? getAll(path, getSelectedPoints(this.sceneController, path)) : [];
  }

  getContentElement() {
    const key = "sidebar.curve-harmonizer";
    this.meter = html.div({}, []);
    this.flowValue = html.createDomElement("output", {}, []);
    this.flowRow = html.div({ class: "flow", title: translate(`${key}.flow.hint`) }, [
      html.span({}, [translate(`${key}.flow`)]),
      html.div({ class: "meter" }, [this.meter]),
      this.flowValue,
    ]);
    this.harmonizeButton = makeButton(
      translate("action.harmonize-curves"),
      () => this.harmonize(),
      { className: "primary", title: translate(`${key}.harmonize.hint`) }
    );
    this.strength = new SliderRow({
      label: translate(`${key}.strength`),
      min: 0,
      max: 100,
      unit: "%",
      onInput: (value) => this.previewStrength(value),
      onChange: (value) => this.finishStrength(value),
    });
    this.movePoints = makeCheckbox(
      translate(`${key}.move-points`),
      (checked) => (this.settings.movePoints = checked),
      { title: translate(`${key}.move-points.hint`) }
    );

    this.presetButtons = Object.entries(TENSION_PRESETS).map(([name, tension]) => ({
      tension,
      button: makeButton(
        translate(`${key}.preset.${name}`),
        () => this.applyTension(toPercent(tension)),
        { svg: PRESET_ICONS[name] }
      ),
    }));
    this.tension = new SliderRow({
      label: translate(`${key}.fullness`),
      title: translate(`${key}.fullness.hint`),
      min: toPercent(TENSION_MIN),
      max: toPercent(TENSION_MAX),
      unit: "%",
      onInput: (value) => this.previewTension(value),
      onChange: (value) => this.applyTension(value),
    });
    this.optical = makeCheckbox(
      translate(`${key}.optical`),
      (checked) => (this.settings.optical = checked),
      { title: translate(`${key}.optical.hint`) }
    );
    this.matchInput = html.input({
      "type": "text",
      "aria-label": translate(`${key}.match`),
      "spellcheck": false,
    });
    this.matchInput.addEventListener("change", () => {
      this.settings.matchGlyph = this.matchInput.value.trim();
    });
    this.matchButton = makeButton(translate(`${key}.match.apply`), () => this.match());
    this.curveButton = makeButton(
      translate(`${key}.curve-lines`),
      () => this.curveLines(),
      { title: translate(`${key}.curve-lines.hint`) }
    );
    this.notice = html.div({ "class": "hint", "aria-live": "polite" }, []);

    return html.div({ class: "panel" }, [
      html.div(
        { class: "panel-section panel-section--flex panel-section--scrollable" },
        [
          html.div({ class: "tools-panel" }, [
            html.div({ class: "title panel-title" }, [translate(key)]),
            html.div({ class: "group" }, [
              this.flowRow,
              this.harmonizeButton,
              this.strength.element,
              this.movePoints.element,
            ]),
            html.div({ class: "group" }, [
              html.div({ class: "presets" }, [
                ...this.presetButtons.map(({ button }) => button),
              ]),
              this.tension.element,
              this.optical.element,
              html.div({ class: "match", title: translate(`${key}.match.hint`) }, [
                html.span({}, [translate(`${key}.match`)]),
                this.matchInput,
                this.matchButton,
              ]),
              this.curveButton,
            ]),
            this.notice,
          ]),
        ]
      ),
    ]);
  }

  // ------------------------------------------------------------------ actions

  _showBefore() {
    const path = getEditedPath(this.sceneModel);
    if (path && !this.sceneModel.harmonizerBefore) {
      const path2d = new Path2D();
      path.drawToPath2d(path2d);
      this.sceneModel.harmonizerBefore = path2d;
    }
  }

  async _finish() {
    await this.liveEdit.finish();
    delete this.sceneModel.harmonizerBefore;
    this.editorController.canvasController.requestUpdate();
    this.updateControls();
  }

  // The functions that LiveEdit calls. Every layer is measured and changed on its own,
  // as its curves differ, but it's the same segments in all of them.
  _makeEditor(edit) {
    const points = getSelectedPoints(
      this.sceneController,
      getEditedPath(this.sceneModel)
    );
    return (paths, value) =>
      paths.map((path) =>
        edit(
          path,
          getCurveSegments(
            path,
            points.filter((i) => i < path.numPoints)
          ),
          value
        )
      );
  }

  _harmonizeEditor() {
    return this._makeEditor((path, segments, strength) =>
      harmonize(path, segments, {
        strength: strength / 100,
        keepPoints: !this.settings.movePoints,
      })
    );
  }

  previewStrength(value) {
    if (!this.getSegments().length) {
      return;
    }
    this._showBefore();
    this.liveEdit.update(
      value,
      this._harmonizeEditor(),
      translate("action.harmonize-curves")
    );
  }

  async finishStrength(value) {
    if (this.liveEdit.isBusy) {
      await this._finish();
    }
    this.settings.strength = value; // also for the button and the shortcut
  }

  async harmonize() {
    const path = getEditedPath(this.sceneModel);
    const segments = this.getSegments();
    if (!segments.length) {
      return;
    }
    const before = measureFlow(path, segments);
    await this.liveEdit.apply(
      this.settings.strength || 100,
      this._harmonizeEditor(),
      translate("action.harmonize-curves")
    );
    const newPath = getEditedPath(this.sceneModel);
    const after = newPath && measureFlow(newPath, this.getSegments(newPath));
    this.say(
      before !== undefined && after !== undefined
        ? translate(
            "sidebar.curve-harmonizer.result",
            toPercent(before),
            toPercent(after)
          )
        : ""
    );
    this.updateControls();
  }

  _tensionEditor() {
    return this._makeEditor((path, segments, percent) =>
      setTension(path, segments, fromPercent(percent), {
        optical: this.settings.optical,
      })
    );
  }

  previewTension(value) {
    if (!this.getSegments().length) {
      return;
    }
    this._showBefore();
    this.liveEdit.update(
      value,
      this._tensionEditor(),
      translate("sidebar.curve-harmonizer.undo.fullness")
    );
  }

  async applyTension(value) {
    if (!this.getSegments().length) {
      return;
    }
    this.previewTension(value);
    await this._finish();
  }

  /** Measure the outside curves of another letter, and use the same fullness here */
  async match() {
    const name = this.settings.matchGlyph;
    const { fontController } = this.editorController;
    const glyphName = fontController.hasGlyph(name)
      ? name
      : fontController.characterMap[name.codePointAt(0)];
    const glyph =
      glyphName && (await this.sceneModel.getGlyphInstance(glyphName))?.instance;
    const tension = glyph && measureOutside(glyph.path);
    if (!tension) {
      this.say(translate("sidebar.curve-harmonizer.match.none", name));
      return;
    }
    await this.applyTension(toPercent(tension));
    this.say(
      translate("sidebar.curve-harmonizer.match.done", glyphName, toPercent(tension))
    );
  }

  async curveLines() {
    const path = getEditedPath(this.sceneModel);
    const lines = this.getSegments(path, getLineSegments);
    if (!lines.length) {
      return;
    }
    await this.liveEdit.apply(
      fromPercent(this.tension.slider.valueAsNumber),
      (paths, tension) => ({
        paths: curveStraightLines(paths, lines, tension),
        selection: new Set(),
      }),
      translate("sidebar.curve-harmonizer.curve-lines")
    );
    this.updateControls();
  }

  say(text) {
    this.notice.textContent = text;
    this._noticeGlyph = getEditedGlyph(this.sceneModel);
  }

  // ----------------------------------------------------------------- display

  async toggle(on, focus) {
    if (on) {
      this.updateControls();
    }
  }

  updateControls() {
    const path = getEditedPath(this.sceneModel);
    const segments = this.getSegments(path);
    const hasCurves = segments.length > 0;
    const canEdit = !this.fontController.readOnly;

    const flow = hasCurves ? measureFlow(path, segments) : undefined;
    this.flowRow.hidden = flow === undefined;
    if (flow !== undefined) {
      this.meter.style.width = `${toPercent(flow)}%`;
      this.flowValue.textContent = `${toPercent(flow)} %`;
    }
    const tension = hasCurves ? measureOutside(path, segments) : undefined;
    this.tension.set(toPercent(tension ?? ROUND));
    for (const { button, tension: preset } of this.presetButtons) {
      button.setAttribute(
        "aria-pressed",
        tension !== undefined && Math.abs(tension - preset) < 0.01
      );
      button.disabled = !hasCurves || !canEdit;
    }
    this.strength.set(this.settings.strength);
    this.movePoints.input.checked = this.settings.movePoints;
    this.optical.input.checked = this.settings.optical;
    if (this.shadowRoot.activeElement !== this.matchInput) {
      this.matchInput.value = this.settings.matchGlyph;
    }
    for (const control of [
      this.harmonizeButton,
      this.matchButton,
      this.strength,
      this.tension,
    ]) {
      control.disabled = !hasCurves || !canEdit;
    }
    this.curveButton.disabled =
      !canEdit || !this.getSegments(path, getLineSegments).length;

    if (!path) {
      this.notice.textContent = translate("sidebar.curve-harmonizer.open-a-glyph");
    } else if (getEditedGlyph(this.sceneModel) !== this._noticeGlyph) {
      this.notice.textContent = getSelectedPoints(this.sceneController, path).length
        ? translate("sidebar.curve-harmonizer.scope.selection")
        : translate("sidebar.curve-harmonizer.scope.glyph");
    }
  }
}

/** The fullness that the slider sets is that of the outside. The inside follows. */
function measureOutside(path, segments = getCurveSegments(path)) {
  const turn = getOutsideTurn(path);
  const outside = segments.filter(
    ({ indices }) =>
      getSegmentShape(indices.map((i) => path.getPoint(i)))?.turn === turn
  );
  return measureTension(path, outside.length ? outside : segments);
}

customElements.define("panel-curve-harmonizer", CurveHarmonizerPanel);
