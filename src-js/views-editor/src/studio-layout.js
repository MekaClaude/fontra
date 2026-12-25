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
export const STATE_VERSION = 4;

const MIN_FLOATING_WIDTH = 220;
const MIN_FLOATING_HEIGHT = 80;

export const SIDES = ["left", "right"];

// The bar with the tools: next to the workspaces, above the hint line, or in a
// column of its own at the left side
export const TOOLS_PLACES = ["top", "bottom", "left"];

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
    off: [...new Set(identifierList(source.off))],
    open: [...new Set(identifierList(source.open))],
    floating: normalizeFloating(source.floating),
    toolsPlace: TOOLS_PLACES.includes(source.toolsPlace) ? source.toolsPlace : "top",
    toolOptions: source.toolOptions !== false,
    hints: source.hints !== false,
    infoBox: source.infoBox !== false,
    hideOthers: source.hideOthers === true,
  };
}

// Panels that float over the canvas keep their place in `left` or `right`: that
// is where their tab is, and where they go when they are docked again.
// `floating` maps their identifiers to { x, y, width, height }, in pixels from
// the top left of the window. A height of null means: as tall as needed.
function normalizeFloating(value) {
  const result = {};
  for (const [identifier, rect] of Object.entries(isObject(value) ? value : {})) {
    if (
      !isObject(rect) ||
      !["x", "y", "width"].every((k) => Number.isFinite(rect[k]))
    ) {
      continue;
    }
    result[identifier] = {
      x: rect.x,
      y: rect.y,
      width: Math.max(MIN_FLOATING_WIDTH, rect.width),
      height: Number.isFinite(rect.height)
        ? Math.max(MIN_FLOATING_HEIGHT, rect.height)
        : null,
    };
  }
  return result;
}

export const isFloating = (layout, identifier) =>
  Object.hasOwn(layout.floating, identifier);

// The width at which nothing in a panel is cut off or needs to be scrolled
// sideways. A docked panel can be narrower.
const COMFORTABLE_WIDTHS = {
  "cadence-spacer-panel-plugin": 340,
  "characters-glyphs": 460,
  "designspace-navigation": 340,
  "glyph-search": 340,
  "kerning-manager": 420,
  "opentype-course": 480,
  "related-glyphs": 340,
  "settings": 340,
  "sketch-to-release": 480,
  "type-design-course": 420,
  "variable-components": 480,
};

export function getComfortableWidth(identifier) {
  return COMFORTABLE_WIDTHS[identifier] ?? 300;
}

// Take a panel out of its stack, or move it when it floats already
export function floatPanel(layout, identifier, rect) {
  return {
    ...layout,
    floating: normalizeFloating({ ...layout.floating, [identifier]: rect }),
  };
}

export function dockPanel(layout, identifier) {
  const { [identifier]: _, ...floating } = layout.floating;
  return { ...layout, floating };
}

// Where to put panels to have them all in view, side by side: columns that
// start at the left or right edge of `area` and grow towards the middle.
// `panels` is a list of { identifier, side, width, height }.
export function explodePanels(panels, area, gap = 12) {
  const result = {};
  const bottom = area.y + area.height;
  for (const side of SIDES) {
    const column = { inset: gap, y: area.y + gap, width: 0 };
    for (const { identifier, width, height } of panels.filter((p) => p.side === side)) {
      const fittingHeight = Math.min(height, area.height - 2 * gap);
      if (column.width && column.y + fittingHeight + gap > bottom) {
        column.inset += column.width + gap;
        column.y = area.y + gap;
        column.width = 0;
      }
      result[identifier] = {
        x:
          side === "left"
            ? area.x + column.inset
            : area.x + area.width - column.inset - width,
        y: column.y,
        width,
        height: fittingHeight,
      };
      column.y += fittingHeight + gap;
      column.width = Math.max(column.width, width);
    }
  }
  return result;
}

// Keep a floating panel inside `area`, or at least its top left when it is larger
export function keepInView(rect, area) {
  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  return {
    ...rect,
    x: clamp(rect.x, area.x, area.x + area.width - rect.width),
    y: clamp(rect.y, area.y, area.y + area.height - (rect.height ?? 0)),
    height: rect.height && Math.min(rect.height, area.height),
  };
}

// The place for the tools that is closest to where they are dropped
export function getToolsPlaceAtPoint({ x, y }, { width, height }) {
  if (x < 100 && y > 100 && y < height - 100) {
    return "left";
  }
  return y < height / 2 ? "top" : "bottom";
}

// Let a moving panel stick to the edges of `others`, and leave a gap next to them
export function snapRect(rect, others, { distance = 8, gap = 8 } = {}) {
  const snap = (position, size, start, end) => {
    let best = null;
    for (const other of others) {
      const [from, to] = [other[start], other[start] + other[end]];
      for (const target of [from, to - size, to + gap, from - gap - size]) {
        const delta = target - position;
        if (
          Math.abs(delta) <= distance &&
          Math.abs(delta) < Math.abs(best ?? Infinity)
        ) {
          best = delta;
        }
      }
    }
    return position + (best ?? 0);
  };
  return {
    ...rect,
    x: snap(rect.x, rect.width, "x", "width"),
    y: snap(rect.y, rect.height ?? 0, "y", "height"),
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
    off: without(layout.off),
  };
}

// A panel is not shown when it is in none of the stacks (`hidden`), or when it
// was turned off (`off`). In the latter case it keeps its place.
export const isPanelShown = (layout, identifier) =>
  SIDES.includes(findPanel(layout, identifier)) && !layout.off.includes(identifier);

export function showPanel(layout, identifier, defaultSide = "right") {
  return SIDES.includes(findPanel(layout, identifier))
    ? { ...layout, off: layout.off.filter((item) => item !== identifier) }
    : movePanel(layout, identifier, defaultSide);
}

// Move a panel without turning it on when it is off
export function arrangePanel(layout, identifier, side, beforeIdentifier) {
  const result = movePanel(layout, identifier, side, beforeIdentifier);
  return isPanelShown(layout, identifier) ? result : hidePanel(result, identifier);
}

// All panels in the order in which they are listed to arrange them.
// `defaultSides` maps the panels that exist to the side they belong to when they
// have no place yet.
export function getPanelListRows(layout, defaultSides) {
  return SIDES.flatMap((side) =>
    [
      ...layout[side],
      ...layout.hidden.filter((item) => defaultSides.get(item) === side),
    ]
      .filter((identifier) => defaultSides.has(identifier))
      .map((identifier) => ({
        identifier,
        side,
        isShown: isPanelShown(layout, identifier),
      }))
  );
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
  if (SIDES.includes(findPanel(layout, identifier))) {
    return { ...layout, off: [...new Set([...layout.off, identifier])] };
  }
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
