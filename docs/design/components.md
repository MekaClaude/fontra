# Components

See them at work, with code to copy, in [component-library.html](component-library.html). They are in `src-js/fontra-webcomponents/src` unless another place is named.

## Which one?

| I need                                  | Use                                                                            |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| A button                                | `<button>` gets the look by itself. In a view or dialog: class `fontra-button` |
| The one main button                     | The same, in `--accent-color` with `--accent-foreground-color`, weight 600     |
| A button with only an icon              | `icon-button`, with a `title`                                                  |
| Add and remove under a list             | `add-remove-buttons`                                                           |
| One of 2 to 5                           | A group of buttons with `aria-pressed`, see `.studio-workspace-group`          |
| One of many                             | `<select>`, or `PopupMenu` if the items need icons or groups                   |
| On or off                               | A checkbox. For a list of settings: `simple-settings` or `grouped-settings`    |
| A number                                | `<input type="number">`                                                        |
| A number to play with                   | `range-slider`; `range-range-slider` for a range                               |
| An angle                                | `rotary-control`                                                               |
| Labels with values, lined up            | `ui-form`                                                                      |
| Rows with columns                       | `ui-list`                                                                      |
| Groups that fold                        | `ui-accordion`                                                                 |
| A menu, also for the right mouse button | `showMenu()` in `menu-panel.js`                                                |
| A question                              | `dialog()`, `askString()`, `message()` in `modal-dialog.js`                    |
| An icon                                 | `inline-svg`                                                                   |
| Theme, accent, corners, size            | `appearance-settings`                                                          |
| OpenType feature code                   | `feature-code-editor`                                                          |
| Glyphs to search or choose              | `glyph-search-list`, `glyph-cell-view`                                         |
| Designspace sliders                     | `designspace-location`                                                         |
| Options of a tool                       | `getToolOptions()` in the tool, see `views-editor/src/tool-options.js`         |
| Hints for keys                          | `getToolHints()` in the tool, see `views-editor/src/tool-hints.js`             |

Look here first. If something almost fits, improve it for everyone instead of making a second one.

## States

| State           | Look                                                                         |
| --------------- | ---------------------------------------------------------------------------- |
| Normal          | `--ui-field-color`, or nothing for a button in a bar                         |
| Under the mouse | `--ui-hover-color`, or a stronger border                                     |
| Pressed         | `--ui-pressed-color`                                                         |
| Chosen          | Accent, or soft accent. From `aria-pressed`, `aria-selected`, `aria-checked` |
| Focus           | 2 px line in the accent color                                                |
| Off             | Opacity 0.4 to 0.45, normal cursor                                           |

## A panel

```js
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import Panel from "./panel.js";

export default class MyPanel extends Panel {
  identifier = "my-panel";
  iconPath = "/images/panel-my-panel.svg";

  static styles = `
    .row { display: grid; grid-template-columns: 7em minmax(0, 1fr) auto; gap: 0.6em; align-items: center; }
  `;

  getContentElement() {
    return html.div({ class: "panel" }, [
      html.div(
        { class: "panel-section panel-section--flex panel-section--scrollable" },
        [
          // Hidden inside a card, which shows the name already
          html.div({ class: "title panel-title" }, [translate("sidebar.my-panel")]),
        ]
      ),
    ]);
  }

  async toggle(on, focus) {
    // Do no work while nobody sees the panel
  }
}
```

- Say where it belongs in `HOME_TABS` in `studio-layout.js`: glyphs, learn, notes, draw, space or check.
- The studio moves panels around, which disconnects and connects them. Add listeners in `connectedCallback`, remove them in `disconnectedCallback`.
- The contents are only about 250 px wide. Use `minmax(0, 1fr)` and `min-width: 0`, or a slider makes the panel too wide.
- Check it in a card, taken out as a floating panel, and in the classic layout.

## A plug-in panel

Plug-ins (`src/fontra/localplugins`) can't import from the app. Use `_shared/panel.js` for the base class and `_shared/controls.js` at the start of the `styles`. The colors and sizes are there already:

```css
button[aria-pressed="true"],
button.primary {
  color: var(--accent-foreground-color);
  background: var(--accent-color);
  border-color: transparent;
  font-weight: 600;
}
```

## A tool

- An icon `tool-….svg`, an action with a shortcut, hints, and options if it has any.
- Options go in the status bar. Only what doesn't fit there needs a panel.
- Marks on the canvas have a light and a dark color, and stay the same size on screen when zooming.

## A new component

1. Extend `SimpleElement`, or `UnlitElement` if it draws itself again when a property changes.
2. Only use names from the [design system](design-system.md) in its `static styles`.
3. Keyboard, focus, `aria-…` and a disabled state are part of it from the start.
4. Add it to `docs/design/component-library/library.js`, build the library, and look at it in all themes.
5. Add it to the table above.
