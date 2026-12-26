// The look of buttons, menus and fields in the plug-in panels: the same as in the
// editor's own panels, and small enough to fit side by side in a sidebar.
//
// Use it at the start of the `styles` of a panel, so that the panel can override it.
export const controlStyles = `
  button, select,
  input:is([type="number"], [type="text"], [type="search"]) {
    box-sizing: border-box;
    min-width: 0;
    height: 24px;
    padding: 0 6px;
    font: inherit;
    color: var(--text-input-foreground-color);
    background-color: var(--text-input-background-color);
    border: none;
    border-radius: var(--ui-radius-m);
  }
  button { padding: 0 10px; cursor: pointer; }
  button:hover:not(:disabled) { box-shadow: inset 0 0 0 1px #8888; }
  button:disabled { opacity: .4; cursor: default; }
  :is(button, select, input):focus-visible { outline: 2px solid var(--accent-color); outline-offset: -1px; }
  input[type="number"] { width: 64px; flex: none; }
  input[type="checkbox"] { flex: none; margin: 0; }
  input[type="range"] { flex: 1; min-width: 0; margin: 0; }
`;
