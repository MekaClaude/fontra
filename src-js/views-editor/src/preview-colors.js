import { translate } from "@fontra/core/localization.js";
import { ObservableController } from "@fontra/core/observable-object.ts";

export const PALETTES = ["theme", "black-white"];

// The colors of the preview: in the Preview panel, on the canvas while the space bar
// is held down, and in screenshots of the preview
export const previewColorsController = new ObservableController({
  palette: "theme",
  swapped: false,
});
previewColorsController.synchronizeWithLocalStorage("fontra-preview-colors-");

export function choosePreviewColors({ palette, swapped }, themeColors) {
  const { foreground, background } =
    palette === "black-white"
      ? { foreground: "#000", background: "#fff" }
      : themeColors;
  return swapped
    ? { foreground: background, background: foreground }
    : { foreground, background };
}

export function getPreviewColors() {
  const { color, backgroundColor } = getComputedStyle(document.body);
  return choosePreviewColors(previewColorsController.model, {
    foreground: color,
    background: backgroundColor,
  });
}

export function swapPreviewColors() {
  const { model } = previewColorsController;
  model.swapped = !model.swapped;
}

export function getPreviewColorsMenuItems() {
  const { model } = previewColorsController;
  return [
    ...PALETTES.map((palette) => ({
      title: translate(`preview-colors.${palette}`),
      checked: model.palette === palette,
      callback: () => (model.palette = palette),
    })),
    {
      title: translate("preview-colors.swap"),
      checked: model.swapped,
      callback: swapPreviewColors,
    },
  ];
}
