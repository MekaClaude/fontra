// stage.js — a letter made of strokes, with sliders under it.

import { svgPath } from "./lab.js";
import { AXES, LETTERS, WORD, X_HEIGHT, copyLetter, settingsOf } from "./stroke.js";
import { translate } from "./texts.js";

const SVG = "http://www.w3.org/2000/svg";
const PAD = 30;

function svg(tag, attributes, ...children) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  element.append(...children);
  return element;
}

function picture([xMin, yMin, xMax, yMax], label, ...layers) {
  const guide = (y) =>
    svg("line", { class: "guide", x1: xMin, x2: xMax, y1: y, y2: y });
  return svg(
    "svg",
    {
      "viewBox": `${xMin} ${-yMax} ${xMax - xMin} ${yMax - yMin}`,
      "role": "img",
      "aria-label": label,
    },
    svg("g", { transform: "scale(1 -1)" }, guide(0), guide(X_HEIGHT), ...layers)
  );
}

/** One frame around everything that the sliders shown can do. */
function frameFor(lab, letters, axes) {
  const box = [0, 0, 0, 0];
  const include = (path) => {
    const bounds = path.getBounds();
    if (!bounds) return;
    box[0] = Math.min(box[0], bounds.xMin);
    box[1] = Math.min(box[1], bounds.yMin);
    box[2] = Math.max(box[2], bounds.xMax);
    box[3] = Math.max(box[3], bounds.yMax);
  };
  for (const letter of letters) {
    for (const placed of letter.strokes) {
      include(lab.placedPath(placed));
      if (placed.bar) continue;
      for (const axis of AXES.filter(({ name }) => axes.includes(name))) {
        // A stem at its very longest would make everything else tiny.
        const most = axis.name.startsWith("stem") ? 250 : axis.maxValue;
        for (const value of [axis.minValue, most]) {
          include(
            lab.placedPath({ ...placed, set: { ...placed.set, [axis.name]: value } })
          );
        }
      }
    }
  }
  return [box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD];
}

/** Keep the editor's single-key shortcuts away from a field. */
function quiet(field) {
  for (const type of ["keydown", "keyup", "copy", "cut", "paste"]) {
    field.addEventListener(type, (event) => event.stopPropagation());
  }
  return field;
}

function slider({ el, label, min, max, value, step = 1, onInput }) {
  const attributes = { min, max, step, ariaLabel: label };
  // The value comes last: a range first needs to know how far it goes.
  const range = quiet(el("input", { type: "range", ...attributes, value }));
  const field = quiet(el("input", { type: "number", ...attributes, value }));
  range.addEventListener("input", () => {
    field.value = range.value;
    onInput(Number(range.value));
  });
  field.addEventListener("input", () => {
    if (field.value === "" || !Number.isFinite(field.valueAsNumber)) return;
    const wanted = Math.min(max, Math.max(min, field.valueAsNumber));
    range.value = wanted;
    onInput(wanted);
  });
  field.addEventListener("change", () => (field.value = range.value));
  return el("div", { class: "slider" }, el("span", {}, label), range, field);
}

/**
 * options: { el, btn, core, lab, letter, axes, target, points, picked, onChange }
 * Returns { element, getLetter, setLetter }.
 */
export function createStage(options) {
  const { el, btn, core, lab, axes, target } = options;
  let letter = copyLetter(options.letter);
  let picked = options.picked ?? 0;
  const strokes = letter.strokes.filter((placed) => !placed.bar);
  const canPick = axes.length > 0 && strokes.length > 1;
  const frame = frameFor(lab, [letter, ...(target ? [target] : [])], axes);
  const canvas = el("div", {});
  const names = el("div", { class: "row" });
  const sliders = el("div", {});

  function draw() {
    const ghosts = (target?.strokes || []).map((placed) =>
      svg("path", { class: "target", d: svgPath(core, lab.placedPath(placed)) })
    );
    const parts = letter.strokes.map((placed, index) => {
      const shape = svg("path", {
        class: placed.bar
          ? "part bar-shape"
          : `part c${index % 3}${canPick ? " pickable" : ""}${
              canPick && index === picked ? " picked" : ""
            }`,
        d: svgPath(core, lab.placedPath(placed)),
      });
      if (canPick && !placed.bar) shape.addEventListener("click", () => pick(index));
      return shape;
    });
    const points = options.points
      ? [...lab.placedPath(letter.strokes[picked]).iterPoints()].map((point) =>
          svg("circle", {
            class: point.type ? "point handle" : "point",
            cx: point.x,
            cy: point.y,
            r: point.type ? 4 : 6,
          })
        )
      : [];
    canvas.replaceChildren(
      picture(
        frame,
        translate("The letter, built from strokes"),
        ...ghosts,
        ...parts,
        ...points
      )
    );
  }

  function drawControls() {
    names.replaceChildren(
      ...(canPick
        ? strokes.map((_, index) =>
            btn(translate("Stroke %0", index + 1), () => pick(index), {
              ariaPressed: String(index === picked),
            })
          )
        : [])
    );
    const values = settingsOf(letter.strokes[picked]);
    sliders.replaceChildren(
      ...AXES.filter(({ name }) => axes.includes(name)).map((axis) =>
        slider({
          el,
          label: axis.name,
          min: axis.minValue,
          max: axis.maxValue,
          value: values[axis.name],
          onInput: (value) => {
            letter.strokes[picked].set[axis.name] = value;
            draw();
            options.onChange?.(letter);
          },
        })
      )
    );
  }

  function pick(index) {
    picked = index;
    draw();
    drawControls();
  }

  pick(picked);
  return {
    element: el("div", { class: "stage" }, canvas, names, sliders),
    getLetter: () => letter,
    setLetter(value) {
      letter = copyLetter(value);
      pick(picked);
      options.onChange?.(letter);
    },
  };
}

/** The whole word. `letters` may replace some of the letters. */
export function createWord({ el, core, lab, letters = {}, weight = false }) {
  const canvas = el("div", {});
  const draw = (heavy) => {
    let x = 0;
    const groups = [...WORD].map((name) => {
      const letter = letters[name] || LETTERS[name];
      const group = svg(
        "g",
        { transform: `translate(${x} 0)` },
        ...letter.strokes.map((placed, index) =>
          svg("path", {
            class: placed.bar ? "part bar-shape" : `part c${index % 3}`,
            d: svgPath(core, lab.placedPath(placed, heavy)),
          })
        )
      );
      x += letter.width;
      return group;
    });
    canvas.replaceChildren(
      picture([-240, -240, x + 330, 840], translate("The word %0", WORD), ...groups)
    );
  };
  draw(0);
  return el(
    "div",
    { class: "stage" },
    canvas,
    weight
      ? slider({
          el,
          label: translate("Weight"),
          min: 100,
          max: 400,
          value: 100,
          onInput: (value) => draw((value - 100) / 300),
        })
      : null
  );
}
