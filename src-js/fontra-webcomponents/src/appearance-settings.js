import * as html from "@fontra/core/html-utils.js";
import { SimpleElement } from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import {
  ACCENT_COLORS,
  canChangeInterfaceSize,
  clampInterfaceSize,
  CORNERS,
  INTERFACE_SIZE,
  isDarkTheme,
  resetInterfaceSize,
  themeController,
  THEMES,
} from "@fontra/core/theme-settings.js";

// The colors of the little windows: background, surface, text, and the accent color
// that belongs to the theme
const THEME_SAMPLES = {
  "light": ["#f6f6f6", "#ffffff", "#000000", "#d0104c"],
  "dark": ["#333333", "#484848", "#ffffff", "#ff5c85"],
  "figma": ["#ffffff", "#ececec", "#333333", "#0d99ff"],
  "deep-dark": ["#0f0f11", "#1b1b20", "#e8e8ee", "#5c9dff"],
  "clean-light": ["#f7f7f9", "#ffffff", "#1f2430", "#2563eb"],
};

const themeTitleKeys = {
  "automatic": "appearance.theme.automatic",
  "light": "sidebar.user-settings.theme.light",
  "dark": "sidebar.user-settings.theme.dark",
  "figma": "sidebar.user-settings.theme.figma",
  "deep-dark": "sidebar.user-settings.theme.deep-dark",
  "clean-light": "sidebar.user-settings.theme.clean-light",
};

// Theme, accent color, corners and interface size: the settings that the whole
// application shares. This is in the application settings and in the Settings panel.
export class AppearanceSettings extends SimpleElement {
  static styles = `
    :host {
      display: grid;
      gap: 1.3em;
      container-type: inline-size;
    }

    section {
      display: grid;
      gap: 0.55em;
    }

    h3 {
      margin: 0;
      font-size: 1em;
      font-weight: 600;
    }

    .themes {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(6.2em, 1fr));
      gap: 0.5em;
    }

    @container (min-width: 40em) {
      .themes {
        grid-template-columns: repeat(3, 1fr);
        gap: 0.9em;
      }
    }

    @container (min-width: 52em) {
      .themes {
        grid-template-columns: repeat(6, 1fr);
      }
    }

    .themes > button {
      display: grid;
      gap: 0.4em;
      padding: 0.35em 0.35em 0.45em;
      background: none;
      border: 1px solid var(--ui-border-color);
      border-radius: var(--ui-radius-l);
    }

    .themes > button > span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    button:hover {
      border-color: var(--ui-strong-border-color);
    }

    button:focus-visible,
    input:focus-visible,
    .custom:focus-within {
      outline: 2px solid var(--accent-color);
      outline-offset: 2px;
    }

    .themes > button[aria-checked="true"] {
      border-color: var(--accent-color);
      box-shadow: inset 0 0 0 1px var(--accent-color);
    }

    .themes svg {
      display: block;
      width: 100%;
      border-radius: calc(var(--ui-radius-l) - 4px);
    }

    .swatches,
    .size {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6em;
    }

    .swatches > * {
      position: relative;
      width: 1.75em;
      height: 1.75em;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: var(--swatch);
      cursor: pointer;
    }

    .swatches > button:hover {
      background: var(--swatch);
      box-shadow: 0 0 0 2px var(--ui-border-color);
    }

    .swatches > [aria-checked="true"] {
      box-shadow:
        0 0 0 2px var(--ui-surface-color),
        0 0 0 4px var(--swatch-ring, var(--accent-color)) !important;
    }

    .custom {
      display: grid;
      place-items: center;
      overflow: hidden;
    }

    .custom > input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      opacity: 0;
      cursor: pointer;
    }

    .corners {
      display: inline-flex;
      justify-self: start;
      gap: 2px;
      padding: 2px;
      background: var(--ui-field-color);
      border-radius: calc(var(--ui-radius-m) + 2px);
    }

    .corners > button {
      padding: 0.3em 0.9em;
      background: none;
      border: none;
    }

    .corners > button[aria-checked="true"] {
      font-weight: 600;
      color: var(--accent-foreground-color);
      background: var(--accent-color);
    }

    .size > input {
      flex: 1;
      min-width: 6em;
      max-width: 26em;
      margin: 0;
    }

    .size > output {
      min-width: 3.2em;
      text-align: end;
      font-variant-numeric: tabular-nums;
    }

    .size > button {
      padding: 0.25em 0.8em;
    }

    p {
      margin: 0;
      color: var(--ui-muted-color);
      line-height: 1.4;
    }
  `;

  constructor() {
    super();
    this._update = () => this.update();
    this._systemColors = window.matchMedia("(prefers-color-scheme: dark)");
  }

  connectedCallback() {
    if (!this.themeButtons) {
      this.build();
    }
    themeController.addListener(this._update);
    this._systemColors.addEventListener("change", this._update);
    this.update();
  }

  disconnectedCallback() {
    themeController.removeListener(this._update);
    this._systemColors.removeEventListener("change", this._update);
  }

  build() {
    const { model } = themeController;

    this.themeButtons = THEMES.map((theme) =>
      makeRadio(theme, getThemeTitle(theme), () => (model.theme = theme), [
        makeThemeSample(theme),
        html.span({}, [getThemeTitle(theme)]),
      ])
    );
    this.accentButtons = Object.keys(ACCENT_COLORS).map((name) =>
      makeRadio(name, translate(`appearance.accent.${name}`), () => {
        model.accentColor = name;
      })
    );
    const customTitle = translate("appearance.accent.custom");
    this.customInput = html.input({
      type: "color",
      ariaLabel: customTitle,
      // "input" comes with every move in the color picker, which is a good preview
      oninput: () => (model.accentColor = this.customInput.value),
    });
    this.customSwatch = html.label({ class: "custom", title: customTitle }, [
      this.customInput,
    ]);
    this.cornerButtons = CORNERS.map((corners) => {
      const title = translate(`appearance.corners.${corners}`);
      return makeRadio(corners, title, () => (model.corners = corners), [title]);
    });

    this.shadowRoot.append(
      makeSection("appearance.theme", makeRadioGroup("themes", this.themeButtons)),
      makeSection(
        "appearance.accent",
        makeRadioGroup("swatches", [...this.accentButtons, this.customSwatch])
      ),
      makeSection("appearance.corners", makeRadioGroup("corners", this.cornerButtons)),
      makeSection(
        "appearance.interface-size",
        canChangeInterfaceSize()
          ? this.makeSizeControl()
          : html.createDomElement("p", {}, [
              translate("appearance.interface-size.browser"),
            ])
      )
    );
  }

  makeSizeControl() {
    const { min, max, step } = INTERFACE_SIZE;
    this.sizeOutput = html.createDomElement("output");
    this.sizeSlider = html.input({
      type: "range",
      min,
      max,
      step,
      ariaLabel: translate("appearance.interface-size"),
      oninput: () => (this.sizeOutput.textContent = `${this.sizeSlider.value}%`),
      // Only at the end: the slider itself would change size under the mouse
      onchange: () =>
        (themeController.model.interfaceSize = parseInt(this.sizeSlider.value)),
    });
    this.sizeReset = html.button({ type: "button", onclick: resetInterfaceSize }, [
      translate("appearance.interface-size.reset"),
    ]);
    return html.div({ class: "size" }, [
      this.sizeSlider,
      this.sizeOutput,
      this.sizeReset,
    ]);
  }

  update() {
    const { theme, accentColor, corners, interfaceSize } = themeController.model;
    updateRadios(this.themeButtons, theme);
    updateRadios(this.accentButtons, accentColor);
    updateRadios(this.cornerButtons, corners);

    const isDark = isDarkTheme();
    for (const button of this.accentButtons) {
      const color = ACCENT_COLORS[button.dataset.value];
      button.style.setProperty(
        "--swatch",
        color?.[isDark ? "dark" : "light"] ?? getThemeAccentColor(theme, isDark)
      );
    }
    const isCustom = !(accentColor in ACCENT_COLORS);
    this.customSwatch.setAttribute("aria-checked", `${isCustom}`);
    this.customSwatch.style.setProperty(
      "--swatch",
      isCustom
        ? accentColor
        : "conic-gradient(#f55, #fb3, #4c6, #2bc, #46f, #b4f, #f4a, #f55)"
    );
    if (isCustom) {
      this.customInput.value = accentColor;
    }

    if (this.sizeSlider) {
      const size = clampInterfaceSize(interfaceSize);
      this.sizeSlider.value = size;
      this.sizeOutput.textContent = `${size}%`;
      this.sizeReset.disabled = size === INTERFACE_SIZE.default;
    }
  }
}

function getThemeTitle(theme) {
  return translate(themeTitleKeys[theme]);
}

function getThemeAccentColor(theme, isDark) {
  return (THEME_SAMPLES[theme] ?? THEME_SAMPLES[isDark ? "dark" : "light"])[3];
}

function makeSection(titleKey, content) {
  const title = translate(titleKey);
  content.ariaLabel ||= title;
  return html.section({}, [html.createDomElement("h3", {}, [title]), content]);
}

function makeRadio(value, title, onclick, content = []) {
  const button = html.button(
    { type: "button", role: "radio", title, ariaLabel: title, onclick },
    content
  );
  button.dataset.value = value;
  return button;
}

// Like all radio buttons: one stop for the Tab key, and the arrows choose
function makeRadioGroup(className, items) {
  const group = html.div({ class: className, role: "radiogroup" }, items);
  group.addEventListener("keydown", (event) => {
    const buttons = [...group.querySelectorAll("button")];
    const index = buttons.indexOf(event.target);
    const delta = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[
      event.key
    ];
    if (index < 0 || !delta) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const button = buttons[(index + delta + buttons.length) % buttons.length];
    button.focus();
    button.click();
  });
  return group;
}

function updateRadios(buttons, selectedValue) {
  const hasSelected = buttons.some(({ dataset }) => dataset.value === selectedValue);
  for (const [index, button] of buttons.entries()) {
    const isSelected = button.dataset.value === selectedValue;
    button.setAttribute("aria-checked", `${isSelected}`);
    button.tabIndex = isSelected || (!hasSelected && !index) ? 0 : -1;
  }
}

// A tiny window: a bar, a panel, a letter to draw, and something that is selected
function makeThemeSample(theme) {
  const drawWindow = ([background, surface, text, accent], attributes = "") => `
    <g ${attributes}>
      <rect width="96" height="60" fill="${background}"/>
      <rect width="96" height="9" fill="${surface}"/>
      <rect y="10" width="24" height="50" fill="${surface}"/>
      <rect x="4" y="3" width="14" height="3" rx="1.5" fill="${text}" opacity=".55"/>
      <rect x="4" y="15" width="16" height="7" rx="2" fill="${accent}"/>
      <rect x="4" y="27" width="13" height="3" rx="1.5" fill="${text}" opacity=".45"/>
      <rect x="4" y="34" width="15" height="3" rx="1.5" fill="${text}" opacity=".45"/>
      <rect x="4" y="41" width="10" height="3" rx="1.5" fill="${text}" opacity=".45"/>
      <path d="M47 50 59 19h4l12 31M51.5 39.5h19" fill="none" stroke="${text}"
        stroke-width="3.2" stroke-linejoin="round"/>
      <rect x="57.7" y="15.7" width="6.6" height="6.6" rx="1.4" fill="${accent}"/>
    </g>`;
  const windows =
    theme === "automatic"
      ? drawWindow(THEME_SAMPLES["light"]) +
        drawWindow(
          THEME_SAMPLES["dark"],
          'style="clip-path: polygon(62% 0, 100% 0, 100% 100%, 38% 100%)"'
        )
      : drawWindow(THEME_SAMPLES[theme]);
  const template = document.createElement("template");
  template.innerHTML = `<svg viewBox="0 0 96 60" aria-hidden="true">${windows}</svg>`;
  return template.content.firstElementChild;
}

customElements.define("appearance-settings", AppearanceSettings);
