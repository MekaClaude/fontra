/**
 * panel-smart-shapes — choose a shape, draw it, and keep changing its settings.
 * The geometry is in @fontra/core/smart-shapes.js, drawing is done by the Smart Shape
 * Tool in edit-tools-shape.js.
 */
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import {
  SHAPE_FLAGS,
  SHAPE_KINDS,
  SHAPE_PRESETS,
  changeSmartShape,
  getSmartShapes,
  isUnusedSetting,
  normalizeShape,
  releaseSmartShape,
} from "@fontra/core/smart-shapes.js";
import {
  LiveEdit,
  getEditedPath,
  getSelectedPoints,
  getTargetContours,
  selectContours,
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

export const SMART_SHAPE_TOOL = "shape-tool-smart";

const area = `fill="currentColor" fill-opacity=".18"`;
const PRESET_ICONS = {
  rectangle: icon(`<path ${area} d="M4.5 6h15v12h-15z"/>`),
  circle: icon(`<circle ${area} cx="12" cy="12" r="8"/>`),
  squircle: icon(
    `<path ${area} d="M4 12C4 5.5 5.5 4 12 4s8 1.5 8 8-1.5 8-8 8-8-1.5-8-8z"/>`
  ),
  pill: icon(`<rect ${area} x="3" y="7.5" width="18" height="9" rx="4.5"/>`),
  polygon: icon(`<path ${area} d="M12 3.5l7.4 4.25v8.5L12 20.5l-7.4-4.25v-8.5z"/>`),
  star: icon(
    `<path ${area} d="M12 3.5l2.5 5.4 5.9.7-4.4 4 1.2 5.9-5.2-3-5.2 3L8 13.600l-4.4-4 5.9-.7z"/>`
  ),
  bowl: icon(
    `<path ${area} fill-rule="evenodd" d="M12 3.500c4.7 0 8 3.6 8 8.500s-3.3 8.5-8 8.5-8-3.6-8-8.5 3.3-8.5 8-8.500zM12 6c-2.6 0-4 2.4-4 6s1.4 6 4 6 4-2.4 4-6-1.4-6-4-6z"/>`
  ),
  arch: icon(
    `<path ${area} d="M4.5 20v-15h3.500v2.500c1-1.7 2.8-2.7 5-2.7 4 0 6.5 2.2 6.5 6.700v8.500h-3.500v-8.500c0-2.5-1.2-3.7-3.5-3.700S8 9.5 8 12v8z"/>`
  ),
  stem: icon(`<path ${area} d="M9.5 3.500h5v17h-5z"/>`),
  serif: icon(
    `<path ${area} d="M5 3.500h14v2.500c-3 0-4.5 1-4.5 3.500v5c0 2.5 1.5 3.5 4.5 3.500v2.500H5V18c3 0 4.5-1 4.5-3.500v-5C9.5 7 8 6 5 6z"/>`
  ),
};

export default class SmartShapesPanel extends Panel {
  identifier = "smart-shapes";
  iconPath = "/images/panel-smart-shapes.svg";
  static styles = controlStyles;

  constructor(editorController) {
    super(editorController);
    this.sceneController = editorController.sceneController;
    this.sceneModel = this.sceneController.sceneModel;
    this.liveEdit = new LiveEdit(this.sceneController);
    this.scheduleUpdate = watchOutline(this);
  }

  get tool() {
    return this.editorController.tools?.[SMART_SHAPE_TOOL];
  }

  getContentElement() {
    const key = "sidebar.smart-shapes";
    this.presetButtons = Object.entries(SHAPE_PRESETS).map(([name, preset]) => ({
      name,
      preset,
      button: makeButton(
        translate(`${key}.preset.${name}`),
        () => this.choosePreset(preset),
        { svg: PRESET_ICONS[name] }
      ),
    }));

    // All rows exist all the time, and only those of the current kind are shown
    this.rows = Object.entries(SHAPE_KINDS).flatMap(([kind, settings]) => [
      ...Object.entries(settings).map(([name, { min, max, sliderMax, unit }]) => {
        const row = new SliderRow({
          label: translate(`${key}.${name}`),
          min,
          max,
          sliderMax,
          unit,
          onInput: (value) => this.preview({ [name]: value }),
          onChange: (value) => this.change({ [name]: value }),
        });
        return { kind, name, element: row.element, set: (value) => row.set(value) };
      }),
      ...SHAPE_FLAGS[kind].map((name) => {
        const { element, input } = makeCheckbox(
          translate(`${key}.${name}`),
          (checked) => this.change({ [name]: checked }),
          { title: translate(`${key}.${name}.hint`) }
        );
        return { kind, name, element, set: (value) => (input.checked = !!value) };
      }),
    ]);

    this.rebuildButton = makeButton(
      translate(`${key}.rebuild`),
      () => this.change({}, true),
      { title: translate(`${key}.rebuild.hint`) }
    );
    this.releaseButton = makeButton(translate(`${key}.release`), () => this.release(), {
      title: translate(`${key}.release.hint`),
    });
    this.hint = html.div({ "class": "hint", "aria-live": "polite" }, []);

    return html.div({ class: "panel" }, [
      html.div(
        { class: "panel-section panel-section--flex panel-section--scrollable" },
        [
          html.div({ class: "tools-panel" }, [
            html.div({ class: "title panel-title" }, [translate(key)]),
            html.div({ class: "icons" }, [
              ...this.presetButtons.map(({ button }) => button),
            ]),
            ...this.rows.map(({ element }) => element),
            this.hint,
            html.div({ class: "buttons" }, [this.rebuildButton, this.releaseButton]),
          ]),
        ]
      ),
    ]);
  }

  /** The smart shapes that the selection touches */
  getSelectedShapes(path = getEditedPath(this.sceneModel)) {
    return path && getSelectedPoints(this.sceneController, path).length
      ? getSmartShapes(path, getTargetContours(this.sceneController, path))
      : [];
  }

  // ------------------------------------------------------------------ actions

  async choosePreset(preset) {
    const shapes = this.getSelectedShapes();
    if (shapes.length && shapes.every(({ isIntact }) => isIntact)) {
      await this.change(preset);
    } else {
      this.tool?.updateSettings(preset);
      this.editorController.setSelectedTool(SMART_SHAPE_TOOL, true);
      this.updateControls();
    }
  }

  preview(changes, force = false) {
    const shapes = this.getSelectedShapes();
    const first = shapes.find(({ isIntact }) => isIntact || force);
    if (!first) {
      return false;
    }
    if (!this.liveEdit.isBusy) {
      const contourIndices = shapes
        .filter(({ isIntact }) => isIntact || force)
        .map(({ contourIndex }) => contourIndex);
      this._contourIndices = contourIndices;
    }
    const contourIndices = this._contourIndices;
    this.liveEdit.update(
      changes,
      (paths, changes) => {
        let selection;
        const newPaths = paths.map((path, layerIndex) => {
          const newPath = path.copy();
          // From the last to the first, so that the indices before it stay right
          const shapes = getSmartShapes(path, contourIndices).reverse();
          const counts = new Map();
          for (const shape of shapes) {
            counts.set(shape.contourIndex, changeSmartShape(newPath, shape, changes));
          }
          if (layerIndex === 0) {
            selection = selectContours(newPath, getNewContours(shapes, counts));
          }
          return newPath;
        });
        return { paths: newPaths, selection };
      },
      translate("sidebar.smart-shapes.undo.change")
    );
    return true;
  }

  async change(changes, force = false) {
    if (this.liveEdit.isBusy || getEditedPath(this.sceneModel)) {
      this.preview(changes, force);
    }
    this.tool?.updateSettings(changes); // the next one will be like this
    await this.liveEdit.finish();
    this.updateControls();
  }

  async release() {
    const indices = this.getSelectedShapes().map(({ contourIndex }) => contourIndex);
    await this.liveEdit.apply(
      null,
      (paths) =>
        paths.map((path) => {
          const newPath = path.copy();
          for (const shape of getSmartShapes(path, indices)) {
            releaseSmartShape(newPath, shape);
          }
          return newPath;
        }),
      translate("sidebar.smart-shapes.release")
    );
    this.updateControls();
  }

  // ----------------------------------------------------------------- display

  async toggle(on, focus) {
    if (on) {
      this.updateControls();
    }
  }

  updateControls() {
    const selected = this.getSelectedShapes();
    const shape = selected[0]?.shape ?? this.tool?.settings ?? normalizeShape({});
    const isChanged = selected.length > 0 && !selected.some(({ isIntact }) => isIntact);

    for (const { kind, name, element, set } of this.rows) {
      element.hidden = kind !== shape.kind || isUnusedSetting(name, shape) || isChanged;
      if (kind === shape.kind) {
        set(shape[name]);
      }
    }
    for (const { preset, button } of this.presetButtons) {
      button.setAttribute("aria-pressed", isPreset(shape, preset));
    }
    this.rebuildButton.hidden = !isChanged;
    this.releaseButton.hidden = !selected.length;
    this.hint.textContent = translate(
      isChanged
        ? "sidebar.smart-shapes.hint.changed"
        : selected.length
          ? "sidebar.smart-shapes.hint.selected"
          : "sidebar.smart-shapes.hint.draw"
    );
  }
}

const isPreset = (shape, preset) => {
  const expected = normalizeShape({ ...shape, even: false, ...preset });
  return (
    JSON.stringify(expected) === JSON.stringify(normalizeShape(shape)) &&
    !(preset.kind === "stem" && !preset.serif && shape.serif)
  );
};

function getNewContours(shapes, counts) {
  const result = [];
  let shift = 0;
  for (const { contourIndex, numContours } of [...shapes].reverse()) {
    const count = counts.get(contourIndex);
    for (let i = 0; i < count; i++) {
      result.push(contourIndex + shift + i);
    }
    shift += count - numContours;
  }
  return result;
}

customElements.define("panel-smart-shapes", SmartShapesPanel);
