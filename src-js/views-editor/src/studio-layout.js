// The studio layout: which panels sit where, which are open, and which extra
// bars are shown. Everything in this module is plain data in, plain data out,
// so it can be tested without a browser. The DOM side lives in studio.js.
//
// A layout never drops a panel identifier it does not recognize: plug-in
// panels are registered late, and a disabled plug-in should come back to the
// same place when it is enabled again.

export const STUDIO_STORAGE_KEY = "fontra-studio-layout";

// Raise this when the built-in workspaces change in a way everyone should see.
// The workspaces that people saved are kept.
const STATE_VERSION = 2;

export const SIDES = ["left", "right"];

export const BUILTIN_WORKSPACES = {
  draw: {
    left: ["glyph-categories", "glyph-search", "text-entry"],
    right: [
      "preview",
      "selection-info",
      "selection-transformation",
      "designspace-navigation",
      "brush-settings",
      "speedpunk-panel",
      "related-glyphs",
      "reference-font",
      "glyph-note",
      "kerning-manager",
      "pro-advice",
      "characters-glyphs",
      "settings",
    ],
    hidden: [],
    open: [
      "preview",
      "glyph-categories",
      "glyph-search",
      "selection-info",
      "selection-transformation",
    ],
    infoBox: true,
  },
  space: {
    left: ["text-entry", "glyph-categories", "glyph-search"],
    right: [
      "preview",
      "selection-info",
      "kerning-manager",
      "cadence-spacer-panel-plugin",
      "characters-glyphs",
      "designspace-navigation",
      "reference-font",
      "settings",
    ],
    hidden: ["brush-settings", "speedpunk-panel", "selection-transformation"],
    open: [
      "preview",
      "text-entry",
      "glyph-search",
      "selection-info",
      "kerning-manager",
    ],
    infoBox: true,
  },
  learn: {
    left: [
      "type-design-course",
      "fontra-tutorials",
      "glyph-search",
      "glyph-categories",
    ],
    right: [
      "preview",
      "pro-advice",
      "selection-info",
      "selection-transformation",
      "designspace-navigation",
      "text-entry",
      "settings",
    ],
    hidden: [
      "kerning-manager",
      "characters-glyphs",
      "speedpunk-panel",
      "related-glyphs",
    ],
    open: [
      "preview",
      "type-design-course",
      "glyph-search",
      "pro-advice",
      "selection-info",
    ],
    infoBox: true,
  },
  focus: {
    left: [],
    right: ["selection-info", "selection-transformation"],
    hidden: [],
    open: ["selection-info", "selection-transformation"],
    infoBox: true,
    hideOthers: true,
  },
};

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const identifierList = (value) =>
  Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];

// Turn anything (such as hand-edited or outdated local storage contents) into
// a valid layout. A panel that is listed twice keeps its first place.
export function normalizeLayout(value) {
  const source = isObject(value) ? value : {};
  const seen = new Set();
  const unique = (items) =>
    identifierList(items).filter((item) => !seen.has(item) && seen.add(item));

  return {
    left: unique(source.left),
    right: unique(source.right),
    hidden: unique(source.hidden),
    open: [...new Set(identifierList(source.open))],
    toolsOnTop: source.toolsOnTop === true,
    infoBox: source.infoBox !== false,
    hideOthers: source.hideOthers === true,
  };
}

export function findPanel(layout, identifier) {
  return (
    ["left", "right", "hidden"].find((place) => layout[place].includes(identifier)) ??
    null
  );
}

function withoutPanel(layout, identifier) {
  const without = (items) => items.filter((item) => item !== identifier);
  return {
    ...layout,
    left: without(layout.left),
    right: without(layout.right),
    hidden: without(layout.hidden),
  };
}

// Place a panel on a side, before the panel `beforeIdentifier`, or last.
export function movePanel(layout, identifier, side, beforeIdentifier = null) {
  if (!SIDES.includes(side)) {
    throw new Error(`Not a studio side: ${side}`);
  }
  if (identifier === beforeIdentifier) {
    return layout;
  }
  const result = withoutPanel(layout, identifier);
  const items = [...result[side]];
  const index = items.indexOf(beforeIdentifier);
  items.splice(index < 0 ? items.length : index, 0, identifier);
  return { ...result, [side]: items };
}

// Move a panel one step up or down among `visibleIdentifiers`: the panels of
// that side that are really on screen, in order.
export function stepPanel(layout, identifier, delta, visibleIdentifiers) {
  const side = findPanel(layout, identifier);
  const index = visibleIdentifiers.indexOf(identifier);
  const newIndex = index + delta;
  if (
    !SIDES.includes(side) ||
    index < 0 ||
    newIndex < 0 ||
    newIndex >= visibleIdentifiers.length
  ) {
    return layout;
  }
  const beforeIdentifier = visibleIdentifiers[delta < 0 ? newIndex : newIndex + 1];
  return movePanel(layout, identifier, side, beforeIdentifier ?? null);
}

export function hidePanel(layout, identifier) {
  const result = withoutPanel(layout, identifier);
  return { ...result, hidden: [...result.hidden, identifier] };
}

export function setPanelOpen(layout, identifier, open) {
  const others = layout.open.filter((item) => item !== identifier);
  return { ...layout, open: open ? [...others, identifier] : others };
}

// Make sure a newly registered panel has a place. Known panels keep theirs.
export function adoptPanel(layout, identifier, defaultSide = "right") {
  if (findPanel(layout, identifier)) {
    return layout;
  }
  return layout.hideOthers
    ? hidePanel(layout, identifier)
    : movePanel(layout, identifier, defaultSide);
}

export function defaultStudioState() {
  return {
    current: normalizeLayout(BUILTIN_WORKSPACES.draw),
    workspace: "draw",
    custom: {},
    version: STATE_VERSION,
  };
}

export function parseStudioState(string) {
  let value;
  try {
    value = JSON.parse(string);
  } catch {
    // Unreadable: start afresh
  }
  if (!isObject(value) || !isObject(value.current)) {
    return defaultStudioState();
  }
  const custom = {};
  for (const [name, layout] of Object.entries(
    isObject(value.custom) ? value.custom : {}
  )) {
    custom[name] = normalizeLayout(layout);
  }
  if (value.version !== STATE_VERSION) {
    return { ...defaultStudioState(), custom };
  }
  return {
    ...defaultStudioState(),
    current: normalizeLayout(value.current),
    workspace: typeof value.workspace === "string" ? value.workspace : null,
    custom,
  };
}

// Workspaces the user saved are referred to as "custom:<name>", so they can
// never clash with a built-in one.
export const customWorkspaceKey = (name) => `custom:${name}`;

export function getWorkspaceLayout(state, workspace) {
  if (Object.hasOwn(BUILTIN_WORKSPACES, workspace ?? "")) {
    return normalizeLayout(BUILTIN_WORKSPACES[workspace]);
  }
  const name = workspace?.startsWith("custom:") ? workspace.slice(7) : null;
  return name !== null && Object.hasOwn(state.custom, name)
    ? normalizeLayout(state.custom[name])
    : null;
}

export function applyWorkspace(state, workspace) {
  const current = getWorkspaceLayout(state, workspace);
  return current ? { ...state, current, workspace } : state;
}

export function saveWorkspace(state, name) {
  return {
    ...state,
    custom: { ...state.custom, [name]: normalizeLayout(state.current) },
    workspace: customWorkspaceKey(name),
  };
}

export function deleteWorkspace(state, name) {
  const { [name]: _, ...custom } = state.custom;
  return {
    ...state,
    custom,
    workspace: state.workspace === customWorkspaceKey(name) ? null : state.workspace,
  };
}
