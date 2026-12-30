// cadence-state.js
//
// The state shared between the sidebar panel and the canvas layer. The settings the
// user can change are remembered between sessions.

import { SimpleObservable } from "../_shared/observable.js";

// ---------------------------------------------------------------------------
// Shared runtime state (panel <-> canvas layer)
// ---------------------------------------------------------------------------

// The settings the user can change are remembered between sessions; the
// runtime state (the plugin path, the last plan) is not.
export const PERSISTED_KEYS = [
  "enabled",
  "showBeam",
  "showCrossings",
  "showSidebearings",
  "showDesired",
  "beamY",
  "gridSteps",
  "refGlyphName",
  "applyAsMetricsKeys",
];

export const settings = new SimpleObservable({
  enabled: true,
  showBeam: true,
  showCrossings: true,
  showSidebearings: true,
  showDesired: false,
  beamY: 200,
  gridSteps: 32,
  refGlyphName: "n",
  applyAsMetricsKeys: false,
});

settings.synchronizeKeysWithLocalStorage(
  "fontra.cadence-spacer.settings",
  PERSISTED_KEYS
);

// `state` *is* the settings model, plus the runtime bits. Reading or writing
// `state.beamY` therefore reads or writes the persisted value, and the panel
// and the layer keep talking to `state` exactly as before.
export const state = settings.model;

// Set by start.js
state.pluginPath = null;

// Last dry-run result, keyed by glyph name:
//   { currentLeft, currentRight, desiredLeft, desiredRight }
// The canvas layer uses this to draw the "desired" sidebearing markers.
state.plans = new Map();
