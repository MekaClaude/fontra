import { ObservableController } from "./observable-object.ts";

// The look of the application. All views share these settings, and the desktop app
// follows them too: see design.css for what the page does with them.

export const THEMES = [
  "automatic",
  "light",
  "dark",
  "figma",
  "deep-dark",
  "clean-light",
];

// The color of what is selected or active. Each has a version for a light and for a
// dark surface, and `onDark` is the text color on the latter. "theme" is the color
// that belongs to the theme. Instead of a name, it can also be a color: "#rrggbb".
export const ACCENT_COLORS = {
  theme: null,
  graphite: { light: "#2c2c33", dark: "#e4e4ea", onDark: "#18181b" },
  red: { light: "#d0104c", dark: "#ff5c85", onDark: "#2b0610" },
  orange: { light: "#b8420a", dark: "#ff9152", onDark: "#2a1002" },
  green: { light: "#15773a", dark: "#4acb7c", onDark: "#04200f" },
  teal: { light: "#0b746c", dark: "#31c9ba", onDark: "#031f1c" },
  blue: { light: "#1d5fe0", dark: "#5c9dff", onDark: "#0a1629" },
  violet: { light: "#7238dc", dark: "#a98cff", onDark: "#160b30" },
  pink: { light: "#c2167a", dark: "#ff77bd", onDark: "#2d0519" },
};

export const CORNERS = ["square", "soft", "round"];

export const INTERFACE_SIZE = { min: 70, max: 160, step: 5, default: 100 }; // percent

const DARK_THEMES = new Set(["dark", "deep-dark"]);
const LIGHT_THEMES = new Set(["light", "clean-light"]);

export const themeController = new ObservableController({
  theme: "automatic",
  accentColor: "theme",
  corners: "soft",
  interfaceSize: INTERFACE_SIZE.default,
});

themeController.synchronizeWithLocalStorage("fontra-");

// Is there something that can change the size of the interface? A web page can't
// zoom itself: the desktop app does it for us. In a browser, it's up to the browser.
export const canChangeInterfaceSize = () => !!globalThis.fontraPak?.setAppearance;

export function clampInterfaceSize(size) {
  const { min, max, step, default: defaultSize } = INTERFACE_SIZE;
  if (!Number.isFinite(size)) {
    return defaultSize;
  }
  return Math.max(min, Math.min(max, Math.round(size / step) * step));
}

export function stepInterfaceSize(delta) {
  const { model } = themeController;
  model.interfaceSize = clampInterfaceSize(
    clampInterfaceSize(model.interfaceSize) + delta * INTERFACE_SIZE.step
  );
}

export function resetInterfaceSize() {
  themeController.model.interfaceSize = INTERFACE_SIZE.default;
}

export function isDarkTheme(theme = themeController.model.theme) {
  return (
    DARK_THEMES.has(theme) ||
    (!LIGHT_THEMES.has(theme) &&
      globalThis.matchMedia("(prefers-color-scheme: dark)").matches)
  );
}

const isCustomColor = (color) => /^#[0-9a-f]{6}$/i.test(color);

// Black or white, whichever is easier to read on `color` ("#rrggbb")
export function getContrastingColor(color) {
  const [r, g, b] = [1, 3, 5]
    .map((index) => parseInt(color.slice(index, index + 2), 16) / 255)
    .map((value) =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    );
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.179 ? "#000000" : "#ffffff";
}

function getAccentProperties(accentColor) {
  if (isCustomColor(accentColor)) {
    const foreground = getContrastingColor(accentColor);
    return {
      "--theme-accent-light": accentColor,
      "--theme-accent-dark": accentColor,
      "--theme-accent-foreground-light": foreground,
      "--theme-accent-foreground-dark": foreground,
    };
  }
  const { light, dark, onDark } = ACCENT_COLORS[accentColor] ?? {};
  return {
    "--theme-accent-light": light,
    "--theme-accent-dark": dark,
    "--theme-accent-foreground-light": light && "#ffffff",
    "--theme-accent-foreground-dark": onDark,
  };
}

// The colors that the window around the page needs to look like a part of it
const SHELL_COLORS = {
  surface: "--ui-surface-color",
  bar: "--top-bar-background-color",
  background: "--background-color",
  foreground: "--ui-foreground-color",
  muted: "--ui-muted-color",
  field: "--ui-field-color",
  popup: "--ui-popup-color",
  border: "--ui-border-color",
  strongBorder: "--ui-strong-border-color",
  accent: "--accent-color",
  accentForeground: "--accent-foreground-color",
};

// The colors as "#rrggbb", with transparent ones mixed with the surface
function getShellColors() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const probe = document.createElement("div");
  probe.hidden = true;
  document.documentElement.append(probe);
  const colors = {};
  for (const [name, property] of Object.entries(SHELL_COLORS)) {
    for (const layer of [SHELL_COLORS.surface, property]) {
      probe.style.color = `var(${layer})`;
      context.fillStyle = getComputedStyle(probe).color;
      context.fillRect(0, 0, 1, 1);
    }
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    colors[name] =
      "#" + [r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("");
  }
  probe.remove();
  return colors;
}

function applyAppearance() {
  const { theme, accentColor, corners, interfaceSize } = themeController.model;
  const { classList, dataset, style } = document.documentElement;
  for (const name of THEMES) {
    classList.toggle(`${name}-theme`, name === theme && name !== "automatic");
  }
  for (const [property, value] of Object.entries(getAccentProperties(accentColor))) {
    if (value) {
      style.setProperty(property, value);
    } else {
      style.removeProperty(property);
    }
  }
  dataset.corners = corners;
  classList.toggle("desktop-app", canChangeInterfaceSize());
  // A tab of the desktop app, as opposed to a window of its own
  classList.toggle("in-tab", !!globalThis.fontraPak?.isInTab);
  globalThis.fontraPak?.setAppearance?.({
    isDark: isDarkTheme(theme),
    followsSystem: !LIGHT_THEMES.has(theme) && !DARK_THEMES.has(theme),
    corners,
    interfaceSize: clampInterfaceSize(interfaceSize),
    colors: getShellColors(),
  });
}

themeController.addListener(applyAppearance);
globalThis
  .matchMedia("(prefers-color-scheme: dark)")
  .addEventListener("change", applyAppearance);
applyAppearance();
