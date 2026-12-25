// What the floating bar of the studio layout offers for each tool.
//
// A tool can supply its own options, by having a method
//
//   getToolOptions() {
//     return [
//       { type: "toggle", title: "Cut", value: this.cut, onChange: (on) => … },
//       { type: "number", title: "Width", value: 80, min: 1, max: 400, onChange },
//       { type: "choice", title: "Ends", value: "round",
//         choices: [{ value: "round", title: "Round" }, …], onChange },
//       { type: "button", title: "Apply", disabled: false, onClick: () => … },
//       { type: "action", action: "action.reverse-contour" },
//     ];
//   }
//
// Optional: `description` (the tooltip), and for numbers `step` and `percent`
// (a value from 0 to 1, shown as 0 to 100). The bar asks for the options again
// after every click, key press and selection change, so a tool has nothing to
// report when a value changes some other way.
//
// Tools that are grouped behind one icon (the sub tools) are offered by the bar
// itself. The tools below do not have the method.

import { BRUSH_BOUNDS, BRUSH_TOOL_BOUNDS } from "@fontra/core/brush-settings.js";

const BOUNDS = { ...BRUSH_BOUNDS, ...BRUSH_TOOL_BOUNDS };

const brushNumber = (tool, key, titleKey, more = {}) => ({
  type: "number",
  titleKey: `sidebar.brush-settings.${titleKey}`,
  value: tool.settings[key],
  min: BOUNDS[key][0],
  max: BOUNDS[key][1],
  onChange: (value) => tool.updateSettings({ [key]: value }),
  ...more,
});

const drawingBrushOptions = (tool) => [
  brushNumber(tool, "maxWidth", "max-width"),
  brushNumber(tool, "minWidth", "min-width"),
  brushNumber(tool, "brushAngle", "brush-angle"),
  {
    type: "toggle",
    titleKey: "sidebar.brush-settings.union",
    value: !!tool.settings.autoUnion,
    onChange: (onOff) => tool.updateSettings({ autoUnion: onOff ? 1 : 0 }),
  },
];

const contourActions = (tool) =>
  tool.sceneModel?.selectedGlyph?.isEditing &&
  ["join-contours", "break-contour", "reverse-contour", "set-contour-start"].map(
    (name) => ({ type: "action", action: `action.${name}` })
  );

const trajectoryToggle = (tool, key, titleKey) => ({
  type: "toggle",
  titleKey: `sidebar.curve-trajectory-panel.${titleKey}`,
  value: tool.settings.model[key],
  onChange: (onOff) => tool.settings.setItem(key, onOff),
});

const TOOL_OPTIONS = {
  "pointer-tool": contourActions,
  "pointer-tool-scale": contourActions,
  "brush-tool-calligraphic": drawingBrushOptions,
  "brush-tool-straight": drawingBrushOptions,
  "brush-tool-sculpt": (tool) => [
    brushNumber(tool, "sculptRadius", "sculpt-radius"),
    brushNumber(tool, "sculptStrength", "sculpt-strength", { percent: true }),
  ],
  "brush-tool-eraser": (tool) => [brushNumber(tool, "eraserWidth", "eraser-width")],
  "brush-tool-puppet": (tool) => [brushNumber(tool, "puppetWidth", "puppet-width")],
  "curve-trajectory": (tool) => [
    trajectoryToggle(tool, "showCircle", "circle"),
    trajectoryToggle(tool, "showRibbon", "ribbon"),
    trajectoryToggle(tool, "showHandles", "handles"),
    trajectoryToggle(tool, "showLabels", "labels"),
  ],
};

// Return a list of options. They have a `title` or, when they come from the
// table above, a `titleKey` to be localized.
export function getToolOptions(tool) {
  if (!tool) {
    return [];
  }
  return (
    tool.getToolOptions?.() ||
    TOOL_OPTIONS[tool.identifier]?.(tool) ||
    []
  ).filter((option) => option);
}

// Two lists of options with the same signature can be shown with the same
// elements: only the values differ.
export function getOptionsSignature(options) {
  return JSON.stringify(
    options.map(({ type, title, titleKey, action, min, max, choices }) => [
      type,
      type === "button" ? "" : (title ?? titleKey),
      action,
      min,
      max,
      choices?.map((choice) => [choice.value, choice.title]),
    ])
  );
}

// Turn typed text into a valid value, or return null if it is not a number
export function parseOptionNumber(text, { min = -Infinity, max = Infinity, percent }) {
  const number = parseFloat(`${text}`.replace(",", "."));
  if (!Number.isFinite(number)) {
    return null;
  }
  return Math.max(min, Math.min(max, percent ? number / 100 : number));
}

export function formatOptionNumber(value, { percent }) {
  return `${Math.round((percent ? value * 100 : value) * 10) / 10}`;
}
