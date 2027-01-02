// What the hint line at the bottom of the studio layout says about each tool.
//
// A tool can speak for itself, by having a method
//
//   getToolHints({ isEditing }) {
//     return [
//       { text: "Drag across shapes to join them" },
//       { keys: ["Alt"], text: "cut instead of join" },
//       { keys: ["Shift", "Drag"], text: "…" },
//     ];
//   }
//
// (`isEditing` is true while a glyph is open for editing.) The tools below do
// not have that method. Their texts are localized strings: "tool-hints.<textKey>".
//
// Everything in this module is plain data, so it can be tested without a browser.

// These are translated or drawn as a symbol; any other key is shown as it is
export const NAMED_KEYS = [
  "Alt",
  "Arrows",
  "Backspace",
  "Click",
  "Command",
  "DoubleClick",
  "Drag",
  "Escape",
  "Shift",
];

const hint = (textKey, ...keys) => ({ textKey, keys });

const editFirst = [hint("edit-glyph-first", "DoubleClick")];

const pointerHints = [
  hint("pointer.select", "Drag"),
  hint("pointer.toggle-smooth", "DoubleClick"),
  hint("pointer.add-to-selection", "Shift", "Click"),
  hint("pointer.constrain", "Shift", "Drag"),
  hint("pointer.leave-handles", "Alt", "Drag"),
  hint("pointer.nudge", "Arrows"),
  hint("pointer.step-points", ",", "."),
];

const scaleHints = [
  hint("scale.drag-handles", "Drag"),
  hint("scale.keep-proportions", "Shift"),
  hint("scale.from-opposite-origin", "Alt"),
];

const penHints = [
  hint("pen.add-point", "Click"),
  hint("pen.add-curve", "Drag"),
  hint("constrain-angle", "Shift"),
  hint("pen.insert-handles", "Alt", "Click"),
];

const shapeHints = (shape) => [
  hint(`shape.draw-${shape}`, "Drag"),
  hint(`shape.regular-${shape}`, "Shift"),
  hint("shape.from-center", "Alt"),
  hint("shape.counter", "Command"),
];

const brushHints = [
  hint("brush.draw", "Drag"),
  hint("constrain-angle", "Shift"),
  hint("brush.dot", "Alt", "Click"),
  hint("brush.size", "[", "]"),
  hint("brush.angle", ",", "."),
  hint("cancel", "Escape"),
];

// Hints while a glyph is being edited
const EDITING_HINTS = {
  "pointer-tool": pointerHints,
  "pointer-tool-scale": scaleHints,
  "pen-tool-cubic": penHints,
  "pen-tool-quad": penHints,
  "knife-tool": [hint("knife.cut", "Drag"), hint("constrain-angle", "Shift")],
  "shape-tool-rectangle": shapeHints("rectangle"),
  "shape-tool-ellipse": shapeHints("ellipse"),
  "shape-tool-smart": [
    hint("smart-shape.draw", "Drag"),
    hint("smart-shape.same-size", "Shift"),
    hint("shape.from-center", "Alt"),
    hint("shape.counter", "Command"),
  ],
  "power-ruler-tool": [
    hint("ruler.measure", "Drag"),
    hint("constrain-angle", "Shift"),
    hint("ruler.remove", "Backspace"),
  ],
  "brush-tool-calligraphic": brushHints,
  "brush-tool-straight": brushHints,
  "brush-tool-sculpt": [hint("sculpt.push", "Drag"), hint("cancel", "Escape")],
  "brush-tool-eraser": [
    hint("eraser.erase", "Drag"),
    hint("brush.size", "[", "]"),
    hint("cancel", "Escape"),
  ],
  "brush-tool-puppet": [
    hint("puppet.add-dot", "Click"),
    hint("puppet.move-dot", "Drag"),
    hint("puppet.dot-width", "Alt", "Drag"),
    hint("puppet.delete-dot", "Backspace"),
  ],
  "shape-builder-tool": [
    hint("shape-builder.merge", "Drag"),
    hint("shape-builder.erase", "Alt", "Drag"),
    hint("cancel", "Escape"),
  ],
  "stroke-weight-tool": [
    hint("stroke-weight.add", "Click"),
    hint("stroke-weight.change", "Drag"),
    hint("stroke-weight.convert", "Enter"),
    hint("stroke-weight.remove", "Backspace"),
    hint("stroke-weight.step", "Arrows"),
    hint("metrics.step-10", "Shift"),
  ],
};

// Hints that hold whether or not a glyph is being edited
const GENERAL_HINTS = {
  "sidebearing-tool": [
    hint("sidebearing.drag", "Drag"),
    hint("metrics.step-10", "Shift"),
    hint("sidebearing.both-sides", "Alt"),
    hint("metrics.nudge", "Arrows"),
    hint("metrics.step", ",", "."),
  ],
  "kerning-tool": [
    hint("kerning.drag", "Drag"),
    hint("metrics.step-5", "Alt"),
    hint("metrics.step-10", "Shift"),
    hint("metrics.nudge", "Arrows"),
    hint("metrics.step", ",", "."),
    hint("kerning.delete", "Backspace"),
  ],
  "hand-tool": [hint("hand.drag", "Drag")],
  "triangle-guardian": [
    hint("triangle.about"),
    hint("triangle.explain", "E"),
    hint("back-to-pointer", "Escape"),
  ],
  "curve-trajectory": [
    hint("trajectory.about"),
    hint("trajectory.apply", "F"),
    hint("back-to-pointer", "Escape"),
  ],
};

const NOT_EDITING_HINTS = {
  "pointer-tool": [hint("pointer.select-glyph", "Click"), ...editFirst],
  "pointer-tool-scale": [hint("pointer.select-glyph", "Click"), ...editFirst],
};

// Return a list of { keys, text } or { keys, textKey }
export function getToolHints(tool, { isEditing = false } = {}) {
  if (!tool) {
    return [];
  }
  if (tool.getToolHints) {
    return (tool.getToolHints({ isEditing }) ?? []).map((item) => ({
      ...item,
      keys: item.keys ?? [],
    }));
  }
  const { identifier } = tool;
  if (GENERAL_HINTS[identifier]) {
    return GENERAL_HINTS[identifier];
  }
  if (!EDITING_HINTS[identifier]) {
    return [];
  }
  return isEditing
    ? EDITING_HINTS[identifier]
    : (NOT_EDITING_HINTS[identifier] ?? editFirst);
}

export function getAllHints() {
  return [EDITING_HINTS, GENERAL_HINTS, NOT_EDITING_HINTS].flatMap((hints) =>
    Object.values(hints).flat()
  );
}
