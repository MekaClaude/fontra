// The rows that the curve and shape panels are made of

import * as html from "@fontra/core/html-utils.js";

export const controlStyles = `
  .tools-panel { display: flex; flex-direction: column; gap: 0.55em; }
  .title { font-weight: bold; }
  .row {
    display: grid; grid-template-columns: 5.6em minmax(0, 1fr) 4.6em;
    gap: 0.6em; align-items: center;
  }
  .row input[type="range"] {
    width: 100%; min-width: 0; margin: 0; accent-color: var(--accent-color);
  }
  .value { display: flex; align-items: center; gap: 0.2em; }
  .value span { width: 1em; color: var(--ui-muted-color); }
  input[type="number"], input[type="text"] {
    width: 100%; min-width: 0; box-sizing: border-box; padding: 0.3em 0.4em;
    border: none; border-radius: var(--ui-radius-s); font: inherit; color: inherit;
    background-color: var(--ui-field-color);
  }
  .value input { appearance: textfield; }
  .value input::-webkit-inner-spin-button { display: none; }
  button {
    font: inherit; color: inherit; cursor: pointer; border: none;
    border-radius: var(--ui-radius-m); padding: 0.4em 0.6em;
    background-color: var(--ui-field-color);
  }
  button:hover:not(:disabled) { background-image: linear-gradient(var(--ui-hover-color), var(--ui-hover-color)); }
  button.primary {
    color: var(--accent-foreground-color); background-color: var(--accent-color);
    font-weight: 600;
  }
  button[aria-pressed="true"] {
    color: var(--accent-foreground-color); background-color: var(--accent-color);
  }
  button:disabled, input:disabled { opacity: 0.45; cursor: default; }
  button:focus-visible, input:focus-visible { outline: 2px solid var(--accent-color); }
  .buttons { display: flex; flex-wrap: wrap; gap: 0.35em; }
  .buttons > button { flex: 1 1 auto; }
  .icons { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.3em; }
  .icons button { padding: 0.3em 0; display: grid; place-items: center; }
  .icons svg { width: 1.9em; height: 1.9em; }
  .check { display: flex; gap: 0.5em; align-items: center; cursor: pointer; }
  .check input { margin: 0; accent-color: var(--accent-color); }
  .hint { color: var(--ui-muted-color); font-size: 0.92em; line-height: 1.4; }
  .group { display: flex; flex-direction: column; gap: 0.45em; }
  .group + .group { border-top: 1px solid var(--ui-border-color); padding-top: 0.6em; }
  .heading { font-weight: 600; }
  [hidden] { display: none !important; }
`;

export const icon = (content) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`;

/**
 * A label, a slider and a number. `onInput(value)` is called while the slider moves,
 * `onChange(value)` once at the end, or when a number was typed.
 */
export class SliderRow {
  constructor({ label, title, min, max, sliderMax, unit = "", onInput, onChange }) {
    const attributes = { "min": min, "step": 1, "aria-label": label };
    this.slider = html.input({ ...attributes, type: "range", max: sliderMax ?? max });
    this.number = html.input({ ...attributes, type: "number", max });
    this.element = html.div({ class: "row", title: title ?? "" }, [
      html.span({}, [label]),
      this.slider,
      html.div({ class: "value" }, [
        this.number,
        ...(unit ? [html.span({}, [unit])] : []),
      ]),
    ]);
    this.slider.addEventListener("input", () => {
      this.isMoving = true;
      this.number.value = this.slider.value;
      onInput?.(this.slider.valueAsNumber);
    });
    this.slider.addEventListener("change", () => {
      this.isMoving = false;
      onChange(this.slider.valueAsNumber);
    });
    this.number.addEventListener("change", () => {
      const value = this.number.valueAsNumber;
      if (Number.isFinite(value)) {
        onChange(Math.round(Math.min(max, Math.max(min, value))));
      }
    });
  }

  set(value) {
    if (this.isMoving) {
      return; // don't pull it away from under the mouse
    }
    this.slider.value = value;
    if (this.number !== this.number.getRootNode().activeElement) {
      this.number.value = value;
    }
  }

  set disabled(disabled) {
    this.slider.disabled = this.number.disabled = disabled;
  }
}

export function makeButton(label, onClick, { title, className, svg } = {}) {
  const button = html.button(
    { type: "button", title: title ?? "" },
    svg ? [] : [label]
  );
  if (svg) {
    button.innerHTML = svg;
    button.title = title ?? label;
    button.setAttribute("aria-label", label);
  }
  if (className) {
    button.className = className;
  }
  button.addEventListener("click", onClick);
  return button;
}

export function makeCheckbox(label, onChange, { title } = {}) {
  const input = html.input({ type: "checkbox" });
  input.addEventListener("change", () => onChange(input.checked));
  const element = html.label({ class: "check", title: title ?? "" }, [input, label]);
  return { element, input };
}

/** Panels share when to look again, and that they don't work while nobody looks */
export function watchOutline(panel) {
  const { sceneController } = panel;
  let request;
  const schedule = () => {
    // Selection and glyph changes come in bursts; one update per frame will do
    request ??= requestAnimationFrame(() => {
      request = undefined;
      if (panel.contentElement.offsetParent) {
        panel.updateControls();
      }
    });
  };
  sceneController.sceneSettingsController.addKeyListener(
    [
      "selectedGlyph",
      "selectedGlyphName",
      "selection",
      "glyphLocation",
      "editLayerName",
    ],
    schedule
  );
  sceneController.addCurrentGlyphChangeListener(schedule);
  return schedule;
}
