// Persisted settings for the Control Grid plugin.
//
// Settings are per project (two projects may want different grids) and live
// in localStorage, like the sketch layer does. `glyphStates` only keeps an
// explicit entry for glyphs the user toggled: an absent entry means the grid
// is shown on that glyph.

const STORAGE_PREFIX = "fontra.controlGrid.";

export function defaultSettings() {
  return {
    // Letter box mode: the grid is confined to the glyph's advance width
    // and the font's em space, and the line counts set the number of lines.
    letterBox: true,
    columnLines: 7,
    rowLines: 7,
    // Padding around the line-metrics box, in font units.
    padding: 50,
    // Magnetize grid lines onto the font's metric lines (baseline,
    // x-height, cap height, ascender, descender) when they are close.
    snap: false,
    // Canvas mode: the grid covers the whole view, spaced in font units.
    columnSpacing: 100,
    rowSpacing: 100,
    offsetX: 0,
    offsetY: 0,
    // 0 disables the emphasis on every nth line.
    majorEvery: 5,
    showColumns: true,
    showRows: true,
    // Grid colors, deliberately distinct from the Line metrics layer (gray
    // lines, blue zones).
    boxColor: "#FF9F43",
    columnColor: "#B388FF",
    rowColor: "#66BB6A",
    majorColor: "#FF5252",
    glyphStates: {},
  };
}

export const state = {
  projectId: null,
  settings: defaultSettings(),
};

function storageKey(projectId) {
  return STORAGE_PREFIX + projectId;
}

export function setProject(projectId) {
  state.projectId = projectId || "default";
  state.settings = loadSettings(state.projectId);
}

function loadSettings(projectId) {
  const settings = defaultSettings();
  try {
    const stored = localStorage.getItem(storageKey(projectId));
    if (stored) {
      Object.assign(settings, JSON.parse(stored));
    }
  } catch (e) {
    console.warn("[Control Grid] could not read stored settings", e);
  }
  return settings;
}

export function persist() {
  try {
    localStorage.setItem(
      storageKey(state.projectId),
      JSON.stringify(state.settings)
    );
  } catch (e) {
    console.warn("[Control Grid] could not store settings", e);
  }
}

export function glyphEnabled(glyphName) {
  return state.settings.glyphStates[glyphName] !== false;
}

export function setGlyphEnabled(glyphName, enabled) {
  // Drop the entry when it is the default, so the map stays small.
  if (enabled) {
    delete state.settings.glyphStates[glyphName];
  } else {
    state.settings.glyphStates[glyphName] = false;
  }
}

export function toggleGlyph(glyphName) {
  const enabled = !glyphEnabled(glyphName);
  setGlyphEnabled(glyphName, enabled);
  return enabled;
}

export function clearGlyphStates() {
  state.settings.glyphStates = {};
}

export function resetSettings() {
  state.settings = defaultSettings();
}
