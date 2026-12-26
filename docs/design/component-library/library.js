// The component library: the real components of the app, on one page.
// Build it with: node scripts/build-component-library.mjs

import { homeIcon, icons, sharedCSS } from "./setup.js";

import * as html from "@fontra/core/html-utils.js";
import { ObservableController } from "@fontra/core/observable-object.ts";
import { themeController } from "@fontra/core/theme-settings.js";
import "@fontra/web-components/add-remove-buttons.js";
import "@fontra/web-components/appearance-settings.js";
import "@fontra/web-components/icon-button.js";
import "@fontra/web-components/inline-svg.js";
import { MenuBar } from "@fontra/web-components/menu-bar.js";
import { MenuItemDivider, showMenu } from "@fontra/web-components/menu-panel.js";
import { askString, dialog, message } from "@fontra/web-components/modal-dialog.js";
import { PopupMenu } from "@fontra/web-components/popup-menu.js";
import { RangeSlider } from "@fontra/web-components/range-slider.js";
import { RotaryControl } from "@fontra/web-components/rotary-control.js";
import { SimpleSettings } from "@fontra/web-components/simple-settings.js";
import { Accordion } from "@fontra/web-components/ui-accordion.js";
import { Form } from "@fontra/web-components/ui-form.js";
import { UIList } from "@fontra/web-components/ui-list.js";

// Components link to /css/shared.css, which doesn't exist without a server
html.SimpleElement.prototype._appendStyleSheetLink = function () {
  this._appendStyle(sharedCSS);
};

const { div, span, button, input } = html;
const el = html.createDomElement;
const icon = (src) => el("inline-svg", { src });
const text = (string) => el("p", {}, [string]);

document.body.append(el("modal-dialog"));
const page = document.querySelector("main");
const nav = document.querySelector("nav");

function section(id, title, intro, ...content) {
  nav.append(el("a", { href: `#${id}` }, [title]));
  page.append(html.section({ id }, [el("h2", {}, [title]), text(intro), ...content]));
}

// One component: how it looks, where it lives, and how to use it
function demo(name, source, note, content, code) {
  return el("article", { class: "demo" }, [
    el("header", {}, [el("h3", {}, [name]), el("code", {}, [source])]),
    text(note),
    div({ class: "stage" }, [content].flat()),
    ...(code
      ? [
          el("details", {}, [
            el("summary", {}, ["Code"]),
            el("pre", {}, [el("code", {}, [code.trim()])]),
          ]),
        ]
      : []),
  ]);
}

// === Appearance ===

section(
  "appearance",
  "Appearance",
  "Change these and look at everything below. A component is ready when it looks right with all of them.",
  demo(
    "Appearance settings",
    "fontra-webcomponents/src/appearance-settings.js",
    "Theme, accent color, corners and interface size. In the app: Settings › Appearance, and the Settings panel.",
    el("appearance-settings"),
    `document.createElement("appearance-settings")`
  )
);

// === Colors ===

const COLORS = {
  "Surfaces": {
    "--background-color": "Canvas and page, behind everything",
    "--top-bar-background-color": "Title bar and top bar",
    "--ui-surface-color": "Panels and cards",
    "--ui-sunken-color": "An area that lies lower than its panel",
    "--ui-field-color": "Fields, buttons, slider tracks",
    "--ui-popup-color": "Menus and floating cards",
  },
  "Text and lines": {
    "--ui-foreground-color": "Text and icons",
    "--ui-muted-color": "Secondary text, hints",
    "--ui-border-color": "Thin lines and borders",
    "--ui-strong-border-color": "Border under the mouse, scroll bars",
  },
  "Interaction": {
    "--accent-color": "What is chosen or active, main button",
    "--accent-foreground-color": "Text on the accent color",
    "--accent-soft-color": "Chosen, but quieter: tabs, table rows",
    "--ui-hover-color": "Under the mouse",
    "--ui-pressed-color": "Pressed",
  },
  "Status": {
    "--ui-ok-color": "Correct, done",
    "--ui-warning-color": "Look at this",
    "--ui-error-color": "Wrong, or can't be undone",
  },
};

section(
  "colors",
  "Colors",
  "Always use these names, never a fixed color. The values are those of the current theme.",
  ...Object.entries(COLORS).map(([title, colors]) =>
    div({ class: "group" }, [
      el("h3", {}, [title]),
      div(
        { class: "swatches" },
        Object.entries(colors).map(([name, use]) => {
          const value = el("small", { class: "value" });
          value.dataset.color = name;
          return div({ class: "swatch" }, [
            div({ class: "color", style: `--color: var(${name})` }),
            div({}, [el("code", {}, [name]), el("small", {}, [use]), value]),
          ]);
        })
      ),
    ])
  )
);

// === Shape and type ===

const sample = (style, label) =>
  div({ class: "sample" }, [div({ class: "box", style }), el("small", {}, [label])]);

section(
  "shape",
  "Shape and type",
  "Corners follow the Corners setting. Sizes are in rem or em, so that they follow the interface size and the text.",
  demo(
    "Corners",
    "fontra-core/assets/css/design.css",
    "Small for fields, medium for buttons and rows, large for cards, menus and dialogs.",
    ["s", "m", "l"].map((size) =>
      sample(`border-radius: var(--ui-radius-${size})`, `--ui-radius-${size}`)
    ),
    `border-radius: var(--ui-radius-m);`
  ),
  demo(
    "Shadows",
    "fontra-core/assets/css/design.css",
    "Only for what floats. Panels at the sides are flat.",
    ["raised", "popup"].map((name) =>
      sample(
        `border-radius: var(--ui-radius-l); box-shadow: var(--ui-shadow-${name})`,
        `--ui-shadow-${name}`
      )
    ),
    `box-shadow: var(--ui-shadow-popup);`
  ),
  demo(
    "Text",
    "fontra-core/assets/css/core.css",
    "One typeface, Inria Sans. Numbers have equal widths, so that values don't jump.",
    div({ class: "column" }, [
      div({ style: "font-size: 1.15em; font-weight: 600" }, ["Heading, 1.15 em, 600"]),
      div({ style: "font-weight: 600" }, ["Panel title, 1 em, 600"]),
      div({}, ["Normal text, 1 em, 400"]),
      div({ style: "font-size: .85em; color: var(--ui-muted-color)" }, [
        "Hint or status, .85 em, muted",
      ]),
      div({ style: "font-variant-numeric: tabular-nums" }, ["1234567890 · 1111111111"]),
    ])
  )
);

// === Icons ===

const ICON_GROUPS = {
  Tools: /\/(tool-|brush-)/,
  Panels: /\/panel-/,
  Workspace: /\/studio-/,
  Actions:
    /\/(plus|minus|folder|gear|info|sliders|layers|magnifyingglass|bullseye|fullscreen)/,
};

section(
  "icons",
  "Icons",
  "Drawn on a grid of 24, with lines of 1.5, round ends, areas of 18% and solid points. They take the color of the text.",
  ...Object.entries(ICON_GROUPS).map(([title, pattern]) =>
    div({ class: "group" }, [
      el("h3", {}, [title]),
      div(
        { class: "icons" },
        icons
          .filter((path) => pattern.test(path))
          .map((path) =>
            div({ title: path }, [
              icon(path),
              el("small", {}, [path.replace(/^.*\/|\.svg$/g, "")]),
            ])
          )
      ),
    ])
  )
);

// === Controls ===

function toggleGroup(className, names, attribute, isSingle = true) {
  const buttons = names.map((content, index) =>
    button(
      {
        type: "button",
        [attribute]: `${index === 0}`,
        onclick: ({ currentTarget }) => {
          for (const other of isSingle ? buttons : [currentTarget]) {
            other[attribute] =
              `${isSingle ? other === currentTarget : other[attribute] !== "true"}`;
          }
        },
      },
      [content].flat()
    )
  );
  return div({ class: className }, buttons);
}

const slider = new RangeSlider();
Object.assign(slider, { minValue: 100, maxValue: 900, defaultValue: 400, value: 550 });
const sliderAtDefault = new RangeSlider();
Object.assign(sliderAtDefault, { minValue: 0, maxValue: 100, defaultValue: 50 });
sliderAtDefault.value = 50;

const rotary = new RotaryControl();
rotary.value = 30;

let popupValue = "Automatic";
const popup = new PopupMenu(popupValue, () =>
  ["Automatic", "Latin", "Greek"].map((title) => ({
    title,
    checked: title === popupValue,
    callback: () => (popup.valueLabel = popupValue = title),
  }))
);

section(
  "controls",
  "Controls",
  "Plain HTML controls already have the right look: shared.css takes care of that. Only add a style if there is a reason.",
  demo(
    "Buttons",
    "fontra-core/assets/css/shared.css",
    "At most one main button in a view: the thing that most people want to do next.",
    [
      button({ class: "fontra-button" }, ["Normal"]),
      button({ class: "fontra-button primary" }, ["Main"]),
      button({ class: "fontra-button", disabled: true }, ["Not now"]),
    ],
    `
html.button({ class: "fontra-button", onclick }, [title])

/* the main button */
color: var(--accent-foreground-color);
background-color: var(--accent-color);
font-weight: 600;`
  ),
  demo(
    "Icon button",
    "fontra-webcomponents/src/icon-button.js",
    "Always with a tooltip, which is also its name for screen readers.",
    [
      el("icon-button", { src: "/images/gear.svg", title: "Settings" }),
      el("icon-button", { src: "/images/info.svg", title: "Info" }),
      el("add-remove-buttons"),
    ],
    `html.createDomElement("icon-button", { src: "/images/gear.svg", title, onclick })`
  ),
  demo(
    "Group of choices",
    "views-editor/assets/studio.css",
    "One of a few. For more than about five choices, use a menu.",
    toggleGroup(
      "studio-workspace-group",
      [
        [icon("/images/tool-pen.svg"), "Draw"],
        [icon("/images/tool-sidebearing.svg"), "Space"],
        [icon("/images/studio-focus.svg"), "Focus"],
      ],
      "ariaPressed"
    ),
    `
html.div({ class: "studio-workspace-group" }, [
  html.button({ type: "button", ariaPressed: "true" }, [icon, "Draw"]),
])`
  ),
  demo(
    "Fields",
    "fontra-core/assets/css/shared.css",
    "The label stands before the field, and the unit is in the label or after the field.",
    [
      input({ type: "text", value: "Regular" }),
      input({ type: "number", value: 80, style: "width: 5em" }),
      input({ type: "search", placeholder: "Search glyphs" }),
      el("select", {}, [el("option", {}, ["Automatic"]), el("option", {}, ["Latin"])]),
      input({ type: "text", value: "Not now", disabled: true }),
    ],
    `html.input({ type: "number", value, onchange })`
  ),
  demo(
    "Menu button",
    "fontra-webcomponents/src/popup-menu.js",
    "Shows the current choice, and all of them in a menu.",
    popup,
    `new PopupMenu(label, () => [{ title, checked, callback }])`
  ),
  demo(
    "Checkbox and radio button",
    "fontra-webcomponents/src/simple-settings.js",
    "Connected to a controller: the setting is stored and all views follow.",
    (() => {
      const settings = new SimpleSettings();
      settings.controller = new ObservableController({ grid: true, view: "a" });
      settings.descriptions = [
        { key: "grid", displayName: "Units-per-em grid", ui: "checkbox" },
        {
          key: "view",
          displayName: "",
          ui: "radio",
          options: [
            { key: "a", displayName: "Outline" },
            { key: "b", displayName: "Filled" },
          ],
        },
      ];
      return settings;
    })(),
    `
settings.controller = controller; // an ObservableController
settings.descriptions = [{ key: "grid", displayName, ui: "checkbox" }];`
  ),
  demo(
    "Slider",
    "fontra-webcomponents/src/range-slider.js",
    "With a field to type an exact value. Gray while at its default; Alt-click goes back to it.",
    div({ class: "column wide" }, [slider, sliderAtDefault]),
    `
const slider = new RangeSlider();
Object.assign(slider, { minValue, maxValue, defaultValue, value, onChangeCallback });`
  ),
  demo(
    "Dial",
    "fontra-webcomponents/src/rotary-control.js",
    "For angles.",
    rotary,
    `new RotaryControl()`
  )
);

// === Menus and dialogs ===

const menuItems = [
  { title: "Draw", icon: "/images/tool-pen.svg", checked: true, callback() {} },
  { title: "Space", icon: "/images/tool-sidebearing.svg", callback() {} },
  MenuItemDivider,
  { title: "More", getItems: () => [{ title: "Save as new…", callback() {} }] },
  { title: "Not now", enabled: () => false, callback() {} },
];

section(
  "menus",
  "Menus and dialogs",
  "Menus are for actions, dialogs only for a question that has to be answered first.",
  demo(
    "Menu bar",
    "fontra-webcomponents/src/menu-bar.js",
    "In a tab of the desktop app, the names are in the title bar of the window, and the menus are the same.",
    new MenuBar([
      { title: "Home", icon: homeIcon, callback() {} },
      { title: "File", getItems: () => menuItems },
      { title: "Edit", getItems: () => menuItems.slice(0, 2) },
    ]),
    `new MenuBar([{ title: "File", getItems: () => items }])`
  ),
  demo(
    "Menu",
    "fontra-webcomponents/src/menu-panel.js",
    "Also for the right mouse button. An item that is an action shows its shortcut by itself.",
    button(
      {
        class: "fontra-button",
        onclick: ({ currentTarget }) => {
          const { left, bottom } = currentTarget.getBoundingClientRect();
          showMenu(menuItems, { x: left, y: bottom });
        },
      },
      ["Open a menu"]
    ),
    `
showMenu(
  [
    { title, callback, checked, enabled: () => true },
    { actionIdentifier: "action.undo" }, // title and shortcut come with it
    MenuItemDivider,
    { title, getItems: () => submenuItems },
  ],
  { x, y }
);`
  ),
  demo(
    "Dialog",
    "fontra-webcomponents/src/modal-dialog.js",
    "Say what will happen, and name the buttons after it. Enter is the main button, Escape cancels.",
    [
      button(
        {
          class: "fontra-button",
          onclick: () =>
            dialog("Delete 3 glyphs?", "You can undo this.", [
              { title: "Cancel", isCancelButton: true },
              { title: "Delete", isDefaultButton: true, resultValue: "ok" },
            ]),
        },
        ["Ask"]
      ),
      button(
        {
          class: "fontra-button",
          onclick: () => askString("Name of the workspace", "Mine"),
        },
        ["Ask for a name"]
      ),
      button(
        {
          class: "fontra-button",
          onclick: () => message("Done", "The font was exported."),
        },
        ["Tell"]
      ),
    ],
    `
const result = await dialog(headline, message, [
  { title: "Cancel", isCancelButton: true },
  { title: "Delete", isDefaultButton: true, resultValue: "ok" },
]);
const name = await askString(headline, initialString); // null if canceled`
  )
);

// === Panels ===

const form = new Form();
form.setFieldDescriptions([
  { type: "header", label: "Glyph info" },
  { type: "text", key: "name", label: "Glyph name", value: "A" },
  { type: "edit-number", key: "advance", label: "Advance width", value: 396 },
  {
    type: "edit-number-x-y",
    key: "sidebearings",
    label: "Sidebearings",
    fieldX: { key: "left", value: 20 },
    fieldY: { key: "right", value: 20 },
  },
  { type: "divider" },
  {
    type: "edit-number-slider",
    key: "weight",
    label: "Weight",
    value: 400,
    defaultValue: 400,
    minValue: 100,
    maxValue: 900,
  },
]);

const list = new UIList();
list.columnDescriptions = [
  { key: "name", title: "Source name", width: "10em" },
  { key: "weight", title: "Weight", width: "5em", align: "right" },
];
list.showHeader = true;
list.setItems([
  { name: "Light", weight: 300 },
  { name: "Regular", weight: 400 },
  { name: "Bold", weight: 700 },
]);
list.setSelectedItemIndex(1);
list.style.height = "7em";

const accordion = new Accordion();
accordion.items = [
  { label: "Text layout", open: true, content: text("Align, size and line height") },
  { label: "Text shaping", open: false, content: text("Script and language") },
];

function card(title, iconPath, content) {
  const fold = button(
    {
      type: "button",
      class: "studio-fold-button",
      ariaExpanded: "true",
      ariaLabel: title,
      onclick: () => {
        const isOpen = element.classList.toggle("open");
        fold.ariaExpanded = `${isOpen}`;
      },
    },
    [icon("/tabler-icons/chevron-right.svg")]
  );
  const element = div({ class: "studio-panel open" }, [
    div({ class: "studio-panel-header" }, [
      div({ class: "sidebar-tab selected" }, [icon(iconPath)]),
      span({ class: "studio-panel-title" }, [title]),
      button({ type: "button", ariaLabel: "Options" }, ["⋯"]),
      fold,
    ]),
    div({ class: "sidebar-content" }, [
      div({ style: "padding: .4em 1em .9em" }, [content]),
    ]),
  ]);
  return element;
}

section(
  "panels",
  "Panels",
  "A side of the window has tabs, a tab has cards, and a card holds one panel. The studio makes the card: a panel only makes its content.",
  demo(
    "Side with tabs and cards",
    "views-editor/src/studio.js, assets/studio.css",
    "The header of the card has the icon and the name, so the panel doesn't repeat its name.",
    div({ class: "studio-layout side" }, [
      div({ class: "studio-tabs" }, [
        (() => {
          const tabs = toggleGroup(
            "studio-tab-list",
            ["Draw", "Space", "Check"],
            "ariaSelected"
          );
          tabs.role = "tablist";
          tabs.querySelectorAll("button").forEach((tab) => (tab.role = "tab"));
          return tabs;
        })(),
        button({ type: "button", class: "studio-add-tab", ariaLabel: "New tab" }, [
          "+",
        ]),
      ]),
      div({ class: "studio-stack" }, [
        card("Selection Info", "/images/info.svg", form),
        card("Sources", "/images/panel-designspace.svg", list),
      ]),
    ]),
    `
export default class MyPanel extends Panel {
  identifier = "my-panel";
  iconPath = "/images/panel-my-panel.svg";
  static styles = \`…\`;

  getContentElement() {
    return html.div({ class: "panel" }, [
      html.div({ class: "panel-section panel-section--flex panel-section--scrollable" }, [
        html.div({ class: "title panel-title" }, [title]), // hidden inside a card
      ]),
    ]);
  }
}`
  ),
  demo(
    "Form",
    "fontra-webcomponents/src/ui-form.js",
    "Labels at the left, values at the right, all lined up. See the card above.",
    [],
    `
const form = new Form();
form.setFieldDescriptions([
  { type: "header", label: "Glyph info" },
  { type: "edit-number", key: "advance", label: "Advance width", value: 396 },
  { type: "edit-number-slider", key: "weight", label, value, defaultValue, minValue, maxValue },
  { type: "divider" },
]);
form.onFieldChange = (fieldItem, value, valueStream) => {}; // a stream while dragging`
  ),
  demo(
    "List",
    "fontra-webcomponents/src/ui-list.js",
    "For rows with columns. The arrow keys move the selection. See the card above.",
    [],
    `
const list = new UIList();
list.columnDescriptions = [{ key: "name", title: "Source name", width: "10em" }];
list.setItems([{ name: "Light" }]);`
  ),
  demo(
    "Foldable groups",
    "fontra-webcomponents/src/ui-accordion.js",
    "Inside a panel that has a lot to show. Alt-click folds all groups at once.",
    div({ class: "column wide" }, [accordion]),
    `accordion.items = [{ label, open: true, content: element }];`
  )
);

// === Status ===

const status = (kind, string) =>
  div({ class: "status", style: `--status: var(--ui-${kind}-color)` }, [string]);

section(
  "status",
  "Status and hints",
  "Say what is going on in words. A color only helps.",
  demo(
    "Hints in the status bar",
    "views-editor/src/studio-hint-line.js, src/tool-hints.js",
    "What the current tool does and which keys change it. A key lights up while it is held down.",
    div({ class: "studio-layout studio-status" }, [
      span({ class: "studio-hint-tool" }, ["Pointer Tool"]),
      span({ class: "studio-hint" }, [el("kbd", {}, ["Click"]), "select a glyph"]),
      span({ class: "studio-hint" }, [
        el("kbd", { class: "held" }, ["Shift"]),
        "add to the selection",
      ]),
    ]),
    `
// In a tool, or in src/tool-hints.js for a text that is translated
getToolHints({ isEditing }) {
  return [{ keys: ["Shift", "Drag"], text: "keep the angle" }];
}`
  ),
  demo(
    "Result of a check",
    "fontra-core/assets/css/design.css",
    "A line at the side in the color of the status, and a sentence.",
    div({ class: "column wide" }, [
      status("ok", "The curve is smooth."),
      status("warning", "This point is 2 units above the baseline."),
      status("error", "The contour is not closed."),
    ]),
    `border-left: 3px solid var(--ui-warning-color);`
  ),
  demo(
    "Progress",
    "design.css: --ui-field-color, --accent-color",
    "With the numbers next to it.",
    div({ class: "column wide" }, [
      div({ class: "progress" }, [div({ style: "width: 40%" })]),
      el("small", {}, ["4 of 10 lessons done"]),
    ])
  )
);

// === The values of the colors ===

function showValues() {
  const context = el("canvas", { width: 1, height: 1 }).getContext("2d", {
    willReadFrequently: true,
  });
  const probe = document.body.appendChild(div({ hidden: true }));
  for (const element of document.querySelectorAll("[data-color]")) {
    context.clearRect(0, 0, 1, 1);
    probe.style.color = `var(${element.dataset.color})`;
    context.fillStyle = getComputedStyle(probe).color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    const hex = [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
    element.textContent = `#${hex}${a < 255 ? `, ${Math.round((a / 255) * 100)}%` : ""}`;
  }
  probe.remove();
}

themeController.addListener(() => requestAnimationFrame(showValues));
showValues();
