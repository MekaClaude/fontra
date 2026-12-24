import { themeController } from "@fontra/core/theme-settings.js";

// Call `listener` when the colors change, in our settings or in the system's
export function addThemeListener(listener) {
  themeController.addListener(listener);
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", listener);
}

// Size a canvas for the screen's pixel density and draw in the text color
export function fillCanvas(canvas, width, height, drawFunc) {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const context = canvas.getContext("2d");
  context.scale(ratio, ratio);
  context.fillStyle = getComputedStyle(canvas).color;
  drawFunc(context);
}
