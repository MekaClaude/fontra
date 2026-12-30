// Persisted settings for the Control Grid plugin.
//
// Settings are per project (two projects may want different grids) and are saved
// in the font. If the font can't hold them, they are in localStorage. `glyphStates` only keeps an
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
    // Let points snap to the grid lines while drawing and dragging.
    snapPoints: false,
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
    // Percent.
    opacity: 100,
    glyphStates: {},
  };
}

export const state = {
  projectId: null,
  settings: defaultSettings(),
};

const MINIMUMS = {
  columnLines: 2,
  rowLines: 2,
  padding: 0,
  columnSpacing: 1,
  rowSpacing: 1,
  majorEvery: 0,
  opacity: 5,
};

// Keep only the values that have the right type and range. Stored settings
// can be damaged or come from another version, and one bad value would make
// the layer throw on every frame.
export function sanitizeSettings(stored) {
  const result = {};
  if (!stored || typeof stored !== "object") {
    return result;
  }
  for (const [key, fallback] of Object.entries(defaultSettings())) {
    const value = stored[key];
    if (key === "glyphStates") {
      if (value && typeof value === "object") {
        result.glyphStates = Object.fromEntries(
          Object.entries(value).filter(([, enabled]) => enabled === false)
        );
      }
    } else if (typeof fallback === "number") {
      if (Number.isFinite(value)) {
        const atLeast = Math.max(value, MINIMUMS[key] ?? -Infinity);
        result[key] = key === "opacity" ? Math.min(atLeast, 100) : atLeast;
      }
    } else if (typeof fallback === "string") {
      if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) {
        result[key] = value;
      }
    } else if (typeof value === typeof fallback) {
      result[key] = value;
    }
  }
  return result;
}

function storageKey(projectId) {
  return STORAGE_PREFIX + projectId;
}

// The settings in the font, a FontItem
let fontItem = null;

export function setProject(projectId, item = null) {
  state.projectId = projectId || "default";
  fontItem = item;
  const inFont = item?.get();
  if (inFont) {
    setFromFont(inFont);
    return;
  }
  state.settings = loadSettings(state.projectId);
  if (item?.canSave && hasLocalSettings(state.projectId)) {
    persist(); // From now on they are in the font
  }
}

/** Use the settings that are in the font. Undefined if it has none. */
export function setFromFont(stored) {
  state.settings = { ...defaultSettings(), ...sanitizeSettings(stored) };
}

function hasLocalSettings(projectId) {
  try {
    return !!localStorage.getItem(storageKey(projectId));
  } catch (e) {
    return false;
  }
}

function loadSettings(projectId) {
  const settings = defaultSettings();
  try {
    const stored = localStorage.getItem(storageKey(projectId));
    if (stored) {
      Object.assign(settings, sanitizeSettings(JSON.parse(stored)));
    }
  } catch (e) {
    console.warn("[Control Grid] could not read stored settings", e);
  }
  return settings;
}

export function persist() {
  if (fontItem?.canSave) {
    fontItem.set({ version: 1, ...state.settings });
    return;
  }
  try {
    localStorage.setItem(storageKey(state.projectId), JSON.stringify(state.settings));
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

// The glyphs the grid is hidden on are not a setting: they have their own
// "Show on all glyphs" button.
export function resetSettings() {
  const { glyphStates } = state.settings;
  state.settings = { ...defaultSettings(), glyphStates };
}

// ---------------------------------------------------------------------
// Presets: the built-in ones, and the ones the user saved. They are shared
// by all projects and never contain the per-glyph on/off states.

const PRESETS_KEY = "fontra.controlGridPresets";

export const BUILT_IN_PRESETS = {
  "Letter box 7 × 7": {},
  "Thirds": { columnLines: 4, rowLines: 4, majorEvery: 0, padding: 0 },
  "Logo 13 × 13": { columnLines: 13, rowLines: 13, majorEvery: 3, padding: 0 },
  "Metrics and sidebearings": { snap: true, padding: 0, majorEvery: 0 },
  "Fine canvas grid": {
    letterBox: false,
    columnSpacing: 10,
    rowSpacing: 10,
    majorEvery: 10,
    opacity: 40,
  },
};

export function userPresets() {
  try {
    const stored = JSON.parse(localStorage.getItem(PRESETS_KEY) || "{}");
    return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  } catch (e) {
    return {};
  }
}

/** Save the current settings under a name. Returns false if that failed. */
export function savePreset(name) {
  const trimmed = String(name || "").trim();
  if (!trimmed || trimmed in BUILT_IN_PRESETS) {
    return false;
  }
  const { glyphStates, ...settings } = state.settings;
  return writePresets({ ...userPresets(), [trimmed]: settings });
}

export function deletePreset(name) {
  const presets = userPresets();
  if (!Object.hasOwn(presets, name)) {
    return false;
  }
  delete presets[name];
  return writePresets(presets);
}

function writePresets(presets) {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
    return true;
  } catch (e) {
    console.warn("[Control Grid] could not store presets", e);
    return false;
  }
}

export function applyPreset(name) {
  const user = userPresets();
  const preset = Object.hasOwn(user, name) ? user[name] : BUILT_IN_PRESETS[name];
  if (!preset) {
    return false;
  }
  const { glyphStates } = state.settings;
  state.settings = {
    ...defaultSettings(),
    ...sanitizeSettings(preset),
    glyphStates,
  };
  return true;
}
