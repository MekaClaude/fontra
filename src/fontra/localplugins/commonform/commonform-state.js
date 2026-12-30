// commonform-state.js
//
// The shared store that the sidebar panel and the canvas layer agree on.
//
// It is a plain object, for the same reason the reference "triangle-guardian"
// plugin uses a plain object: plugins are loaded at *runtime* with a native
// dynamic import (see editor.js#initPlugins), so Fontra's internal
// `@fontra/...` path aliases — which only the bundler resolves — cannot be
// imported from here. Relative imports between files inside this plugin's own
// folder work fine, because the browser resolves them against this file's own
// URL.
//
// The panel writes to it, the layer reads from it, and the engine knows
// nothing about it.
//
// The object is backed by the store in ../_shared/observable.js, so the settings
// the user can change are remembered between sessions. The runtime state
// (the query, the matches of the last search) is not persisted.

import { SimpleObservable } from "../_shared/observable.js";
import {
  DEFAULT_NEAR_FACTOR,
  DEFAULT_NEAR_FLOOR,
  DEFAULT_TOLERANCE_FACTOR,
  DEFAULT_TOLERANCE_FLOOR,
} from "./commonform-engine.js";

// ---------------------------------------------------------------------------
// The state
// ---------------------------------------------------------------------------

// The settings the user can change are remembered between sessions; the
// runtime state is not.
export const PERSISTED_KEYS = [
  "toleranceFloor",
  "toleranceFactor",
  "nearFloor",
  "nearFactor",
  "scaleInvariant",
  "allowMirrored",
  "showIdentical",
  "showSame",
  "showNear",
];

export const settings = new SimpleObservable({
  // The "same shape" threshold: max(toleranceFloor, size * toleranceFactor),
  // in font units. The default is 2 units, or 0.2 % of the shape's size.
  toleranceFloor: DEFAULT_TOLERANCE_FLOOR,
  toleranceFactor: DEFAULT_TOLERANCE_FACTOR,
  // The "worth reporting" threshold — the band between "the same" and
  // "not the same, but look at it anyway".
  nearFloor: DEFAULT_NEAR_FLOOR,
  nearFactor: DEFAULT_NEAR_FACTOR,
  // "The same shape, drawn bigger" counts as the same shape.
  scaleInvariant: true,
  // The bowl of b against the bowl of d.
  allowMirrored: true,
  // --- what the canvas layer draws ----------------------------------------
  showIdentical: true,
  showSame: true,
  showNear: true,
});

settings.synchronizeKeysWithLocalStorage("fontra.commonform.settings", PERSISTED_KEYS);

// `state` *is* the settings model, plus the runtime bits. Reading or writing
// `state.toleranceFloor` therefore reads or writes the persisted value, and
// the panel and the layer keep talking to `state` exactly as before.
export const state = settings.model;

// Set by start.js
state.pluginPath = null;

// --- the query -----------------------------------------------------------
// The shape the designer picked: { ok, contours, glyphName, source, layerName }
state.query = null;
// Why there is no query (a human-readable sentence).
state.queryError = null;

// --- the search ----------------------------------------------------------
state.isSearching = false;
state.progress = { done: 0, total: 0 };
// The matches of the last search, best first. Each one is
//   { glyphName, contourIndex, distance, rms, tier, mirrored, orientation,
//     sameNodes, sameSize }
state.matches = [];
// The same matches, indexed by glyph name.
//
// The canvas layer draws the matches of EVERY glyph on the canvas, on every
// frame. Filtering the whole match list per glyph costs O(glyphs × matches)
// per frame; with this index it is O(glyphs).
state.matchesByGlyph = new Map();
// The summary of the last search — see `summarizeMatches()` in the engine.
state.summary = null;

settings.addKeyListener("matches", () => {
  const index = new Map();
  for (const match of state.matches || []) {
    const list = index.get(match.glyphName);
    if (list) {
      list.push(match);
    } else {
      index.set(match.glyphName, [match]);
    }
  }
  state.matchesByGlyph = index;
});

/** Is this kind of match switched on in the panel? */
export function tierEnabled(match) {
  if (match.tier.startsWith("identical")) {
    return state.showIdentical;
  }
  if (match.tier.startsWith("same")) {
    return state.showSame;
  }
  return state.showNear;
}

/** Forget the last search. */
export function clearSearch() {
  state.matches = [];
  state.summary = null;
  state.progress = { done: 0, total: 0 };
}
