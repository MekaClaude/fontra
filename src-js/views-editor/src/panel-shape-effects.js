/**
 * panel-shape-effects — symmetry, thicker or thinner, pucker and bloat, repeat.
 * They work on the contours with selected points, or on all of them.
 * The geometry is in @fontra/core/shape-effects.js.
 */
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import {
  makeSymmetric,
  puckerBloat,
  repeat,
  thicken,
} from "@fontra/core/shape-effects.js";
import {
  LiveEdit,
  getEditedPath,
  getSelectedPoints,
  getTargetContours,
} from "./live-edit.js";
import { storeSymmetrySettings, symmetrySettings } from "./live-symmetry.js";
import {
  SliderRow,
  controlStyles,
  makeButton,
  makeCheckbox,
  watchOutline,
} from "./panel-controls.js";
import Panel from "./panel.js";

export default class ShapeEffectsPanel extends Panel {
  identifier = "shape-effects";
  iconPath = "/images/panel-shape-effects.svg";

  static styles = `
    ${controlStyles}
    .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(7.5em, 1fr)); gap: 0.4em 0.8em; }
    .fields label { display: grid; grid-template-columns: minmax(0, 1fr) 4em; gap: 0.4em; align-items: center; }
  `;

  constructor(editorController) {
    super(editorController);
    this.sceneController = editorController.sceneController;
    this.sceneModel = this.sceneController.sceneModel;
    this.liveEdit = new LiveEdit(this.sceneController);
    this.scheduleUpdate = watchOutline(this);
    storeSymmetrySettings();
    symmetrySettings.addListener(() => {
      this.updateControls();
      editorController.canvasController.requestUpdate();
    });
  }

  getContentElement() {
    const key = "sidebar.shape-effects";
    const group = (name, children) =>
      html.div({ class: "group" }, [
        html.div({ class: "heading" }, [translate(`${key}.${name}`)]),
        ...children,
      ]);

    this.symmetryBoxes = ["leftRight", "topBottom"].map((name) => ({
      name,
      ...makeCheckbox(
        translate(`${key}.live.${name === "leftRight" ? "left-right" : "top-bottom"}`),
        (checked) => (symmetrySettings.model[name] = checked),
        { title: translate(`${key}.live.hint`) }
      ),
    }));

    // These are gestures: the slider goes back to the middle when it is done
    this.gestures = [];
    const gesture = (name, max, edit) => {
      const row = new SliderRow({
        label: translate(`${key}.${name}`),
        min: -max,
        max,
        onInput: (value) => this.preview(value, edit, name),
        onChange: (value) => this.finish(value, edit, name),
      });
      row.set(0);
      this.gestures.push(row);
      return row.element;
    };
    this.keepHeight = makeCheckbox(translate(`${key}.keep-height`), () => {}, {
      title: translate(`${key}.keep-height.hint`),
    });
    this.keepHeight.input.checked = true;
    const thickenBy = (name) => (path, contours, value) =>
      thicken(path, contours, {
        [name]: value,
        keepHeight: this.keepHeight.input.checked,
      });

    const field = (name, value, min, max) => {
      const input = html.input({ type: "number", value, min, max, step: 1 });
      this.repeatFields[name] = input;
      return html.label({}, [translate(`${key}.repeat.${name}`), input]);
    };
    this.repeatFields = {};

    this.symmetricButtons = ["x", "y"].map((axis) =>
      makeButton(
        translate(
          `${key}.make-symmetric.${axis === "x" ? "left-right" : "top-bottom"}`
        ),
        () => this.makeSymmetric(axis)
      )
    );
    this.repeatButton = makeButton(translate(`${key}.repeat.apply`), () =>
      this.repeat()
    );
    this.notice = html.div({ "class": "hint", "aria-live": "polite" }, []);

    return html.div({ class: "panel" }, [
      html.div(
        { class: "panel-section panel-section--flex panel-section--scrollable" },
        [
          html.div({ class: "tools-panel" }, [
            html.div({ class: "title panel-title" }, [translate(key)]),
            this.notice,
            group(
              "live",
              this.symmetryBoxes.map(({ element }) => element)
            ),
            group("make-symmetric", [
              html.div({ class: "buttons" }, this.symmetricButtons),
            ]),
            group("thicken", [
              gesture("stems", 120, thickenBy("stems")),
              gesture("bars", 120, thickenBy("bars")),
              this.keepHeight.element,
            ]),
            group("distort", [gesture("pucker-bloat", 100, puckerBloat)]),
            group("repeat", [
              html.div({ class: "fields" }, [
                field("copies", 3, 1, 100),
                field("dx", 100, -5000, 5000),
                field("dy", 0, -5000, 5000),
                field("angle", 0, -360, 360),
                field("scale", 100, 1, 1000),
              ]),
              this.repeatButton,
            ]),
          ]),
        ]
      ),
    ]);
  }

  get contours() {
    const path = getEditedPath(this.sceneModel);
    return path ? getTargetContours(this.sceneController, path) : [];
  }

  _getEditor(edit) {
    const contours = this.contours;
    return (paths, value) =>
      paths.map((path) =>
        edit(
          path,
          contours.filter((i) => i < path.numContours),
          value
        )
      );
  }

  preview(value, edit, name) {
    if (this.contours.length) {
      this.liveEdit.update(
        value,
        this._getEditor(edit),
        translate(`sidebar.shape-effects.${name}`)
      );
    }
  }

  async finish(value, edit, name) {
    if (!this.liveEdit.isBusy) {
      this.preview(value, edit, name); // a typed number
    }
    await this.liveEdit.finish();
    for (const row of this.gestures) {
      row.slider.value = row.number.value = 0;
    }
  }

  async makeSymmetric(axis) {
    let skipped = 0;
    await this.liveEdit.apply(
      axis,
      this._getEditor((path, contours) => {
        const result = makeSymmetric(path, contours, axis);
        skipped = Math.max(skipped, result.skipped);
        return result.path;
      }),
      translate("sidebar.shape-effects.make-symmetric")
    );
    this._message = skipped
      ? translate("sidebar.shape-effects.make-symmetric.skipped", skipped)
      : undefined;
    this.updateControls();
    this._message = undefined;
  }

  async repeat() {
    const settings = Object.fromEntries(
      Object.entries(this.repeatFields).map(([name, input]) => {
        const value = input.valueAsNumber;
        const [min, max] = [Number(input.min), Number(input.max)];
        return [name, Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0];
      })
    );
    await this.liveEdit.apply(
      { ...settings, copies: Math.round(settings.copies) },
      this._getEditor(repeat),
      translate("sidebar.shape-effects.repeat.apply")
    );
  }

  async toggle(on, focus) {
    if (on) {
      this.updateControls();
    }
  }

  updateControls() {
    for (const { name, input } of this.symmetryBoxes) {
      input.checked = symmetrySettings.model[name];
    }
    const path = getEditedPath(this.sceneModel);
    const disabled = !this.contours.length || this.fontController.readOnly;
    for (const control of [
      ...this.gestures,
      ...this.symmetricButtons,
      this.repeatButton,
    ]) {
      control.disabled = disabled;
    }
    this.notice.textContent =
      this._message ??
      translate(
        !path
          ? "sidebar.shape-effects.open-a-glyph"
          : getSelectedPoints(this.sceneController, path).length
            ? "sidebar.shape-effects.scope.selection"
            : "sidebar.shape-effects.scope.glyph"
      );
  }
}

customElements.define("panel-shape-effects", ShapeEffectsPanel);
