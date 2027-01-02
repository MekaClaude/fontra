// The studio layout: the tabs at both sides of the window, the modules (panels)
// that each tab holds, which of them are unfolded, and which tools and extra bars
// are shown. Everything in this module is plain data in, plain data out, so it can
// be tested without a browser. The DOM side lives in studio.js.
//
// A layout never drops a panel identifier it does not recognize: plug-in
// panels are registered late, and a disabled plug-in should come back to the
// same place when it is enabled again.

export const STUDIO_STORAGE_KEY = "fontra-studio-layout";

// Raise this when the built-in workspaces change in a way everyone should see.
// The workspaces that people saved are kept.
export const STATE_VERSION = 5;

const MIN_FLOATING_WIDTH = 220;
const MIN_FLOATING_HEIGHT = 80;

export const SIDES = ["left", "right"];

export const otherSide = (side) => (side === "left" ? "right" : "left");

// The bar with the tools: next to the workspaces, above the status bar, or in a
// column of its own at the left side
export const TOOLS_PLACES = ["top", "bottom", "left"];

// The status bar, with the options of the tool and the key hints, is at the bottom
// of the window for as long as this panel is not in a tab.
export const STATUS_PANEL = "tool-hints";

// There is always a way back to selecting things
export const REQUIRED_TOOL = "pointer-tool";

// These have a workspace of their own. In a layout that doesn't mention them, they are
// hidden, and not added to a tab: nobody's own layout changes because they exist.
const OPTIONAL_PANELS = ["feature-builder", "feature-code"];

// The tab that a panel belongs to when a layout does not say anything about it
const HOME_TABS = {
  "glyph-search": "glyphs",
  "glyph-categories": "glyphs",
  "designspace-navigation": "glyphs",
  "preview": "glyphs",
  "settings": "glyphs",
  "type-design-course": "learn",
  "sketch-to-release": "learn",
  "opentype-course": "learn",
  "feature-builder": "features",
  "feature-code": "features",
  "type-revival": "learn",
  "fontra-tutorials": "learn",
  "pro-advice": "learn",
  "glyph-note": "notes",
  "reference-font": "notes",
  "sketch-layer-plugin": "notes",
  "selection-info": "draw",
  "selection-transformation": "draw",
  "brush-settings": "draw",
  "stroke-weight": "draw",
  "smart-shapes": "draw",
  "curve-harmonizer": "draw",
  "shape-effects": "draw",
  "variable-components": "draw",
  "commonform-panel-plugin": "draw",
  "control-grid-plugin": "draw",
  "text-entry": "space",
  "kerning-manager": "space",
  "cadence-spacer-panel-plugin": "space",
  "characters-glyphs": "space",
  "shape-coach": "check",
  "speedpunk-panel": "check",
  "curve-trajectory-panel": "check",
  "triangle-guardian-panel": "check",
  "triangle-guardian-panel-plugin": "check",
  "related-glyphs": "check",
};

const makeTabs = (tabs) =>
  Object.entries(tabs).map(([id, panels]) => ({ id, name: null, panels }));

export const BUILTIN_WORKSPACES = {
  draw: {
    left: makeTabs({
      glyphs: ["glyph-search", "designspace-navigation", "preview", "glyph-categories"],
      learn: ["type-design-course", "sketch-to-release", "pro-advice"],
      notes: ["glyph-note", "reference-font"],
    }),
    right: makeTabs({
      draw: [
        "selection-info",
        "selection-transformation",
        "smart-shapes",
        "curve-harmonizer",
        "shape-effects",
        "brush-settings",
        "stroke-weight",
      ],
      space: ["text-entry", "cadence-spacer-panel-plugin", "kerning-manager"],
      check: ["shape-coach", "speedpunk-panel"],
    }),
    open: [
      "glyph-search",
      "preview",
      "type-design-course",
      "glyph-note",
      "selection-info",
      "selection-transformation",
      "text-entry",
      "cadence-spacer-panel-plugin",
      "shape-coach",
    ],
  },
  space: {
    left: makeTabs({
      glyphs: ["text-entry", "glyph-search", "designspace-navigation"],
      learn: ["type-design-course", "sketch-to-release", "pro-advice"],
    }),
    right: makeTabs({
      space: [
        "preview",
        "selection-info",
        "kerning-manager",
        "cadence-spacer-panel-plugin",
        "characters-glyphs",
      ],
      check: ["shape-coach", "speedpunk-panel"],
    }),
    open: [
      "text-entry",
      "glyph-search",
      "type-design-course",
      "preview",
      "selection-info",
      "kerning-manager",
      "shape-coach",
    ],
  },
  features: {
    left: makeTabs({
      features: ["feature-builder"],
      glyphs: ["glyph-search", "designspace-navigation"],
    }),
    right: makeTabs({
      code: ["feature-code"],
      try: ["text-entry", "characters-glyphs"],
      learn: ["opentype-course"],
    }),
    open: [
      "feature-builder",
      "feature-code",
      "text-entry",
      "opentype-course",
      "glyph-search",
    ],
    hideOthers: true,
  },
  learn: {
    left: makeTabs({
      learn: [
        "type-design-course",
        "sketch-to-release",
        "opentype-course",
        "type-revival",
        "fontra-tutorials",
      ],
      glyphs: ["glyph-search", "designspace-navigation", "glyph-categories"],
    }),
    right: makeTabs({
      check: ["preview", "pro-advice", "shape-coach"],
      draw: ["selection-info", "selection-transformation"],
    }),
    open: [
      "type-design-course",
      "glyph-search",
      "preview",
      "pro-advice",
      "selection-info",
      "selection-transformation",
    ],
  },
  focus: {
    left: [],
    right: makeTabs({ draw: ["selection-info", "selection-transformation"] }),
    open: ["selection-info", "selection-transformation"],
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
  // In older layouts, panels that were turned off kept their place
  const seenPanels = new Set(identifierList(source.off));
  const seenTabs = new Set();
  const unique = (items) =>
    identifierList(items).filter(
      (item) => !seenPanels.has(item) && seenPanels.add(item)
    );

  const [left, right] = SIDES.map((side) =>
    getSourceTabs(source[side], side)
      .filter(({ id }) => !seenTabs.has(id) && seenTabs.add(id))
      .map(({ id, name, panels }) => ({
        id,
        name: typeof name === "string" && name.trim() ? name.trim() : null,
        panels: unique(panels),
      }))
  );

  return {
    left,
    right,
    active: Object.fromEntries(
      SIDES.map((side) => {
        const tabs = { left, right }[side];
        const active = isObject(source.active) ? source.active[side] : null;
        return [
          side,
          tabs.some(({ id }) => id === active) ? active : (tabs[0]?.id ?? null),
        ];
      })
    ),
    closed: SIDES.filter((side) => identifierList(source.closed).includes(side)),
    hidden: [...identifierList(source.off), ...unique(source.hidden)],
    open: [...new Set(identifierList(source.open))],
    floating: normalizeFloating(source.floating),
    toolsPlace: TOOLS_PLACES.includes(source.toolsPlace) ? source.toolsPlace : "left",
    hiddenTools: [...new Set(identifierList(source.hiddenTools))].filter(
      (identifier) => identifier !== REQUIRED_TOOL
    ),
    toolOptions: source.toolOptions !== false,
    hints: source.hints !== false,
    infoBox: source.infoBox !== false,
    hideOthers: source.hideOthers === true,
  };
}

// A side used to be a plain list of panels. They become one tab.
function getSourceTabs(value, side) {
  const panels = identifierList(value);
  if (panels.length) {
    return [{ id: `panels:${side}`, name: null, panels }];
  }
  return Array.isArray(value)
    ? value.filter((tab) => isObject(tab) && typeof tab.id === "string" && tab.id)
    : [];
}

// Panels that float over the canvas keep their place in their tab: that is where
// they go when they are docked again.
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
  "feature-builder": 380,
  "feature-code": 420,
  "glyph-search": 340,
  "kerning-manager": 420,
  "opentype-course": 480,
  "related-glyphs": 340,
  "settings": 340,
  "sketch-to-release": 480,
  "tool-hints": 340,
  "type-design-course": 420,
  "type-revival": 480,
  "variable-components": 480,
};

// Sides that a built-in workspace likes to have wider than normal, in em
export const WORKSPACE_WIDTHS = {
  features: { left: 28, right: 32 },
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

// The least width that `widths` need to go in as few lines as `available` allows
export function fitLines(widths, available) {
  const countLines = (max) => {
    let lines = 1;
    let used = 0;
    for (const width of widths) {
      if (used && used + width > max) {
        lines++;
        used = 0;
      }
      used += width;
    }
    return lines;
  };
  const lines = countLines(available);
  let best = available;
  for (const start of widths.keys()) {
    let width = 0;
    for (const item of widths.slice(start)) {
      width += item;
      if (width < best && width >= Math.max(...widths) && countLines(width) === lines) {
        best = width;
      }
    }
  }
  return { lines, width: best };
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

// The tab that holds a panel, as { side, tab }, or null
export function findTabOfPanel(layout, identifier) {
  for (const side of SIDES) {
    const tab = layout[side].find(({ panels }) => panels.includes(identifier));
    if (tab) {
      return { side, tab };
    }
  }
  return null;
}

export function findTab(layout, tabId) {
  for (const side of SIDES) {
    const tab = layout[side].find(({ id }) => id === tabId);
    if (tab) {
      return { side, tab };
    }
  }
  return null;
}

export const getActiveTab = (layout, side) =>
  layout[side].find(({ id }) => id === layout.active[side]) ?? layout[side][0] ?? null;

export const isPanelShown = (layout, identifier) =>
  !!findTabOfPanel(layout, identifier);

// Whether a side takes room in the window
export const isSideVisible = (layout, side) =>
  layout[side].length > 0 && !layout.closed.includes(side);

// Whether the header of a panel can be seen
export function isPanelInView(layout, identifier) {
  const place = findTabOfPanel(layout, identifier);
  return (
    !!place &&
    (isFloating(layout, identifier) ||
      (isSideVisible(layout, place.side) &&
        getActiveTab(layout, place.side) === place.tab))
  );
}

const mapTabs = (layout, func) => ({
  ...layout,
  left: layout.left.map(func),
  right: layout.right.map(func),
});

function withoutPanel(layout, identifier) {
  const without = (items) => items.filter((item) => item !== identifier);
  return {
    ...mapTabs(layout, (tab) =>
      tab.panels.includes(identifier) ? { ...tab, panels: without(tab.panels) } : tab
    ),
    hidden: without(layout.hidden),
  };
}

// Place a panel in a tab, before the panel `beforeIdentifier`, or last.
export function movePanel(layout, identifier, tabId, beforeIdentifier = null) {
  if (!findTab(layout, tabId)) {
    throw new Error(`Not a studio tab: ${tabId}`);
  }
  if (identifier === beforeIdentifier) {
    return layout;
  }
  return mapTabs(withoutPanel(layout, identifier), (tab) => {
    if (tab.id !== tabId) {
      return tab;
    }
    const panels = [...tab.panels];
    const index = panels.indexOf(beforeIdentifier);
    panels.splice(index < 0 ? panels.length : index, 0, identifier);
    return { ...tab, panels };
  });
}

// Move a panel one step up or down among `visibleIdentifiers`: the panels of
// its tab that are really on screen, in order.
export function stepPanel(layout, identifier, delta, visibleIdentifiers) {
  const place = findTabOfPanel(layout, identifier);
  const index = visibleIdentifiers.indexOf(identifier);
  const newIndex = index + delta;
  if (!place || index < 0 || newIndex < 0 || newIndex >= visibleIdentifiers.length) {
    return layout;
  }
  const beforeIdentifier = visibleIdentifiers[delta < 0 ? newIndex : newIndex + 1];
  return movePanel(layout, identifier, place.tab.id, beforeIdentifier ?? null);
}

export function hidePanel(layout, identifier) {
  const result = withoutPanel(layout, identifier);
  return {
    ...dockPanel(result, identifier),
    hidden: [...result.hidden, identifier],
  };
}

// Give a panel a place if it has none: in the tab it belongs to, or else in the
// tab that is in view at its side.
export function showPanel(layout, identifier, defaultSide = "right") {
  if (findTabOfPanel(layout, identifier)) {
    return layout;
  }
  const homeTab = HOME_TABS[identifier];
  const tabId =
    findTab(layout, homeTab)?.tab.id ??
    getActiveTab(layout, defaultSide)?.id ??
    getActiveTab(layout, otherSide(defaultSide))?.id;
  if (tabId) {
    return movePanel(layout, identifier, tabId);
  }
  const { layout: result, tabId: newTabId } = addTab(
    layout,
    defaultSide,
    null,
    homeTab
  );
  return movePanel(result, identifier, newTabId);
}

// Do what it takes to have a panel in view, and unfolded
export function revealPanel(layout, identifier, defaultSide) {
  let result = setPanelOpen(
    showPanel(layout, identifier, defaultSide),
    identifier,
    true
  );
  if (!isFloating(result, identifier)) {
    result = setActiveTab(result, findTabOfPanel(result, identifier).tab.id);
  }
  return result;
}

// Tabs

// The new tab is in view. Returns { layout, tabId }.
export function addTab(layout, side, name = null, preferredId = null) {
  let tabId = preferredId;
  for (let number = 1; !tabId || findTab(layout, tabId); number++) {
    tabId = `tab:${number}`;
  }
  const result = {
    ...layout,
    [side]: [...layout[side], { id: tabId, name, panels: [] }],
  };
  return { layout: setActiveTab(result, tabId), tabId };
}

export const renameTab = (layout, tabId, name) =>
  mapTabs(layout, (tab) =>
    tab.id === tabId ? { ...tab, name: name?.trim() || null } : tab
  );

// The panels of the tab are not shown anymore
export function removeTab(layout, tabId) {
  const place = findTab(layout, tabId);
  if (!place) {
    return layout;
  }
  let result = layout;
  for (const identifier of place.tab.panels) {
    result = hidePanel(result, identifier);
  }
  return takeTabOut(result, tabId);
}

function takeTabOut(layout, tabId) {
  const { side } = findTab(layout, tabId);
  const index = layout[side].findIndex(({ id }) => id === tabId);
  const tabs = layout[side].filter(({ id }) => id !== tabId);
  const active =
    layout.active[side] === tabId
      ? ((tabs[index] ?? tabs[index - 1])?.id ?? null)
      : layout.active[side];
  return { ...layout, [side]: tabs, active: { ...layout.active, [side]: active } };
}

// Place a tab at a side, before the tab `beforeTabId`, or last. It is in view then.
export function moveTab(layout, tabId, side, beforeTabId = null) {
  const place = findTab(layout, tabId);
  if (!place || tabId === beforeTabId) {
    return layout;
  }
  const result = takeTabOut(layout, tabId);
  const tabs = [...result[side]];
  const index = tabs.findIndex(({ id }) => id === beforeTabId);
  tabs.splice(index < 0 ? tabs.length : index, 0, place.tab);
  return setActiveTab({ ...result, [side]: tabs }, tabId);
}

// Have everything at one side, and nothing at the other
export function moveAllTabs(layout, side) {
  const other = otherSide(side);
  return setSideOpen(
    {
      ...layout,
      [side]: [...layout[side], ...layout[other]],
      [other]: [],
      active: {
        [side]: layout.active[side] ?? layout.active[other],
        [other]: null,
      },
    },
    side,
    true
  );
}

export function setActiveTab(layout, tabId) {
  const place = findTab(layout, tabId);
  return place
    ? setSideOpen(
        { ...layout, active: { ...layout.active, [place.side]: tabId } },
        place.side,
        true
      )
    : layout;
}

export function setSideOpen(layout, side, open) {
  const closed = layout.closed.filter((item) => item !== side);
  return { ...layout, closed: open ? closed : [...closed, side] };
}

// Tools

export function setToolShown(layout, identifier, shown) {
  const hiddenTools = layout.hiddenTools.filter((item) => item !== identifier);
  return {
    ...layout,
    hiddenTools:
      shown || identifier === REQUIRED_TOOL
        ? hiddenTools
        : [...hiddenTools, identifier],
  };
}

export function setPanelOpen(layout, identifier, open) {
  const others = layout.open.filter((item) => item !== identifier);
  return { ...layout, open: open ? [...others, identifier] : others };
}

// Make sure a newly registered panel has a place. Known panels keep theirs.
export function adoptPanel(layout, identifier, defaultSide = "right") {
  if (findTabOfPanel(layout, identifier) || layout.hidden.includes(identifier)) {
    return layout;
  }
  return layout.hideOthers ||
    identifier === STATUS_PANEL ||
    OPTIONAL_PANELS.includes(identifier)
    ? hidePanel(layout, identifier)
    : showPanel(layout, identifier, defaultSide);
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
    const state = defaultStudioState();
    const { toolsPlace, toolOptions, hints, infoBox } = normalizeLayout(value.current);
    if (toolsPlace === "bottom") {
      state.current.toolsPlace = toolsPlace;
    }
    return {
      ...state,
      current: { ...state.current, toolOptions, hints, infoBox },
      custom,
    };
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

export const getCustomWorkspaceName = (workspace) =>
  workspace?.startsWith("custom:") ? workspace.slice(7) : undefined;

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

// Keep its place. The name must not be in use, see getUnusedWorkspaceName().
export function renameWorkspace(state, name, newName) {
  const isCurrent = state.workspace === customWorkspaceKey(name);
  return {
    ...state,
    custom: Object.fromEntries(
      Object.entries(state.custom).map(([key, layout]) => [
        key === name ? newName : key,
        layout,
      ])
    ),
    workspace: isCurrent ? customWorkspaceKey(newName) : state.workspace,
  };
}

// "Name", or "Name 2" if there is one already
export function getUnusedWorkspaceName(state, name) {
  let result = name;
  for (let number = 2; Object.hasOwn(state.custom, result); number++) {
    result = `${name} ${number}`;
  }
  return result;
}

export function deleteWorkspace(state, name) {
  const { [name]: _, ...custom } = state.custom;
  return {
    ...state,
    custom,
    workspace: state.workspace === customWorkspaceKey(name) ? null : state.workspace,
  };
}
