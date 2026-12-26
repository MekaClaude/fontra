# Design system

Everything here is defined in `src-js/fontra-core/assets/css/design.css`, unless another file is named. See it live in [component-library.html](component-library.html).

## How the look is made

```
theme (6)  +  accent  +  corners  +  interface size      theme-settings.js: what people choose
      \          |          |             |
       design.css: named colors, radii, shadows           the design system
             |                       |
   shared.css, components, panels    window.fontraPak.setAppearance
                                     |
                                     appearance.py, style.qss, titlebar.py: the desktop window
```

- A theme (`core.css`, `*-theme.css`) sets only a handful of base colors. The rest is mixed from those.
- The names are inherited by shadow roots, so components and plug-ins can use them directly.
- `applyAppearance()` puts the choices on `<html>`: a class for the theme, `data-corners`, and the accent as custom properties.

## Colors

Use these names. Never write a fixed color for a part of the interface.

| Name                                                      | Use                                                              |
| --------------------------------------------------------- | ---------------------------------------------------------------- |
| `--background-color`                                      | Canvas and page, behind everything                               |
| `--top-bar-background-color`                              | Title bar and top bar                                            |
| `--ui-surface-color`                                      | Panels, cards, status bar                                        |
| `--ui-sunken-color`                                       | An area lower than its panel                                     |
| `--ui-field-color`                                        | Fields, normal buttons, tracks                                   |
| `--ui-popup-color`                                        | Menus and floating cards                                         |
| `--ui-foreground-color`                                   | Text and icons                                                   |
| `--ui-muted-color`                                        | Secondary text. `--ui-muted-solid-color` where it lies on a line |
| `--ui-border-color`                                       | Lines and borders                                                |
| `--ui-strong-border-color`                                | Border under the mouse                                           |
| `--ui-hover-color`, `--ui-pressed-color`                  | Laid over any surface                                            |
| `--accent-color` + `--accent-foreground-color`            | Chosen, active, main button. Always as a pair                    |
| `--accent-soft-color`                                     | Chosen, but quieter: a tab, a row in a list                      |
| `--ui-ok-color`, `--ui-warning-color`, `--ui-error-color` | Status, always with words                                        |
| `--ui-cell-…`                                             | Glyph cells in the font overview                                 |

**How strong should "chosen" be?** Full accent for the current tool, workspace, master and choice in a group. Soft accent for the current tab or row, because there are more of those in view. Only the icon in accent for an unfolded card.

**Exceptions**, where a fixed color is right:

- Things drawn on the canvas (visualization layers, handles, marks) and in a printed proof. These have their own colors for light and dark, in `visualization-layer-definitions.js` and in the tools.
- Colors that are data: a glyph's status color, the curvature scale, the pens of the sketch layer.

### The themes

|                                    | Light          | Dark            | Figma            | Deep Dark        | Clean Light      |
| ---------------------------------- | -------------- | --------------- | ---------------- | ---------------- | ---------------- |
| Background                         | `#f6f6f6`      | `#333333`       | `#ffffff`        | `#0f0f12`        | `#f7f7f8`        |
| Bar                                | `#eeeeee`      | `#3c3c3c`       | `#f0f0f0`        | `#16161b`        | `#ececee`        |
| Surface                            | `#ffffff`      | `#484848`       | `#f5f5f5`        | `#1a1a1f`        | `#ffffff`        |
| Field                              | `#ededed`      | `#555555`       | `#e6e6e6`        | `#28282d`        | `#efefef`        |
| Popup                              | `#f5f5f5`      | `#4f4f4f`       | `#ececec`        | `#222227`        | `#f6f6f6`        |
| Text                               | `#000000`      | `#ffffff`       | `#1e1e1e`        | `#e8e8ec`        | `#18181b`        |
| Muted text                         | `#525252`      | `#c4c4c4`       | `#636363`        | `#a5a5aa`        | `#626264`        |
| Accent                             | `#d0104c`      | `#ff5c85`       | `#0a6bc2`        | `#5c9dff`        | `#2563eb`        |
| Text on accent                     | `#ffffff`      | `#2b0610`       | `#ffffff`        | `#0a1629`        | `#ffffff`        |
| Contrast: text / muted / on accent | 21 / 7.8 / 5.4 | 9.1 / 5.2 / 6.3 | 15.3 / 5.5 / 5.4 | 14.2 / 7.1 / 6.7 | 17.7 / 6.1 / 5.2 |

The sixth, Automatic, is Light or Dark, like Windows. Measured on 26 December 2026, with muted text on the surface and Windows in the matching light or dark mode.

Light or dark is decided by one trick: a value that starts with `var(--fontra-theme-marker)` only counts in a light theme.

```css
--my-color-light: var(--fontra-theme-marker) #187a4b;
--my-color-dark: #3ecf8e;
--my-color: var(--my-color-light, var(--my-color-dark));
```

**A new theme** needs: a CSS file like `deep-dark-theme.css` that sets the marker and the base colors, a line in each HTML page (before `design.css`), its name in `THEMES` and in `DARK_THEMES` or `LIGHT_THEMES` in `theme-settings.js`, a sample and a title in `appearance-settings.js`, and a translated name.

### The accents

Theme, graphite, red, orange, green, teal, blue, violet, pink, or any color of your own. Each has a version for light and dark surfaces and a text color that can be read on it (`ACCENT_COLORS`). For a color of your own, the text is black or white, whichever is easier to read.

## Shape

| Name            | Soft  | Square | Round   | Use                             |
| --------------- | ----- | ------ | ------- | ------------------------------- |
| `--ui-radius-s` | 4 px  | 1 px   | 6.8 px  | Fields                          |
| `--ui-radius-m` | 6 px  | 1.5 px | 10.2 px | Buttons, tabs, rows, menu items |
| `--ui-radius-l` | 10 px | 2.5 px | 17 px   | Cards, menus, dialogs           |

- A shape inside another one has a radius that is smaller by the space between them: `calc(var(--ui-radius-m) + 3px)` for the outside.
- `--ui-shadow-raised` for tools over the canvas, `--ui-shadow-popup` for menus and dialogs. What is fixed to a side has a line, not a shadow.

## Sizes

- Use `rem` or `em`, so that everything grows with the interface size. `px` is for lines and radii.
- At 100%, 1 rem is 14.4 px, and the normal text (1 em) is 13 px. Bars use rem, the contents of panels em.

| What                                  | Size                           |
| ------------------------------------- | ------------------------------ |
| Title bar of the window               | 36 px                          |
| Bar of the editor                     | 40 px                          |
| Status bar                            | 2.5 rem                        |
| Header of a card                      | 2.1 rem                        |
| Tab, button in a bar                  | 1.8 rem                        |
| Field, select (`--ui-control-height`) | 26 px; 24 px in plug-in panels |
| Panel at the left, at the right       | 20.8 em, 22.8 em               |
| Space inside a card                   | 0.4 em 1 em 0.7 em             |
| Between things that belong together   | 0.2 to 0.4 em                  |
| Between groups                        | 0.8 to 1 em                    |

The interface size goes from 70% to 160% in steps of 5. The desktop app zooms the pages and its own bar together. In a browser, that is up to the browser.

## Type

- Inria Sans, as `fontra-ui-regular`. Weight 400 for text, 600 for titles and the main button.
- One size for nearly everything. 1.15 em for a heading in a panel, 0.85 em for hints and the status bar.
- Difference comes from weight and `--ui-muted-color`, not from more sizes.
- Numbers have equal widths (`tnum`), so that values don't jump.
- The desktop bar and Home use the font of Windows.

## Motion

100 to 150 ms, for hover, pressing and folding. Nothing moves by itself.

## Icons

In `src-js/fontra-core/assets/images`, named `tool-…`, `panel-…` or `studio-…`.

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <rect x="3.5" y="4.8" width="17" height="14.4" rx="2.5" fill="currentColor" fill-opacity=".18"/>
  <path d="M3.5 9.5h17M9.5 9.5v9.7"/>
</svg>
```

- A square of 24 with about 3 units free around the drawing. Lines of 1.5 with round ends and corners.
- `currentColor` only. An area that matters is filled at 18%.
- **Points of an outline are solid**: square on the curve, round for a handle. This is what makes them icons of a font editor.
- Show the thing or the action, not a letter or a symbol that has to be learned. An existing tool stays recognizable.
- Look at it at 20 px, in light and in dark, next to its neighbors.
- For general actions (align, flip, lock, chevron), use the Tabler icons at `/tabler-icons/…`. They are drawn on the same grid.
- Icons that belong to a plug-in are in its own folder, drawn the same way.

## The desktop window

The window is made with Qt and has no CSS of ours, so the page tells it how to look:

1. `theme-settings.js` calls `window.fontraPak.setAppearance()` with the final colors, corners and size.
2. `appearance.py` checks and remembers them, for the next start.
3. `style/style.qss` uses them: `@accent` is a color, `@radius` a corner, `@13px` a length that grows with the interface size.
4. `titlebar.py` draws the bar and its icons, in a square of 16.

`SHELL_COLORS` in `theme-settings.js` and `DEFAULT_COLORS` in `appearance.py` must have the same names.

In a tab, `<html>` has the class `in-tab`: the page hides its own menu bar, and the title bar shows the names of its menus. In a window of its own, and in a browser, the page has the bar itself. So check a change to the bar in all three.

## Known gaps

These don't follow the rules yet. Fix them when you work there.

- **Figma theme while Windows is dark:** ok, warning and error keep their versions for dark surfaces, and are hard to read on its light panels (contrast 1.7 to 2.4). `figma-theme.css` doesn't set the marker, and `isDarkTheme()` then says "dark" too.
- **Dark theme:** the error color has a contrast of 3.5 with a panel, which is low for small text.
- **Screenshot window** (`studio.css`): the main button has a fixed red instead of the accent.
- **Pro Advice, Shape Coach, mini tutorial card, kerning labels:** some fixed colors that could be status or accent colors.
- Some corners in `studio.css` and in the Stroke Weight panel are fixed, so they ignore the Corners setting.
- A tour text of `fontra-tutorials` still mentions the "Fontra menu", which is now Settings. That plug-in is not ours to change.
