import { translate } from "./texts.js";
// cadence-engine.js
//
// The measurement and spacing math for the Cadence Spacer plugin.
//
// This file has NO dependency on the DOM and NO import of any Fontra
// module: it only uses the public surface of the `editor.fontController` /
// `editor.sceneController` objects that are handed to the plugin at
// registration time. Everything above the "editor access" line is pure and
// can be unit-tested in plain Node (see tests/cadence-engine.test.mjs).
//
// --- Concept recap ------------------------------------------------------
//
// - A "Spacing Table" (CUST, for Cadence Unit Spacing Table) lists, per
//   glyph, a side definition and two integers: how many "cadence units"
//   of sidebearing to put on the left and right.
// - A side definition is two characters, one per side:
//     X = "extreme"  -> measured from the outermost point of the shape
//     S = "stem"     -> measured at a fixed height (the "beam"), i.e.
//                        where a vertical stem crosses that height
//   e.g. "SS" (H, I, N...), "XX" (O, C, G...), "SX" / "XS" (mixed).
// - The "m/n-Beam" is a horizontal line, at a height the user picks so
//   that it crosses the stems of the lowercase "n" (or "m"). The
//   distance between the stems at that height, divided by "grid-steps"
//   (default 32), gives one "grid-step unit" in font units. Multiplying
//   a glyph's cadence units by that unit gives its sidebearing.
//
// The method follows Frank Blokland's LS Cadencer / Cadenculator.

export class CadenceError extends Error {
  constructor(message, details = undefined) {
    super(message);
    this.name = "CadenceError";
    this.details = details;
  }
}

export const SIDE_DEFS = ["XX", "SX", "XS", "SS"];
export const DEFAULT_GRID_STEPS = 32;
export const DEFAULT_REF_GLYPHS = ["n", "m"];

// "R-alt" style alternate entries share the base glyph's sidebearing
// definition; see baseGlyphName() / isAltKey().
const ALT_SUFFIX_RE = /-alt[1-4]?$/;

// Metrics keys are stored in the glyph's customData under this key, the same
// place Selection Info keeps them (see src-js/fontra-core/src/metrics-keys.js).
// This plugin is loaded with a native import, so it cannot import that module;
// the tiny bit of format knowledge it needs lives here.
export const METRICS_KEYS_CUSTOM_DATA_KEY = "fontra.metricsKeys";

function isNumericExpression(expression) {
  if (typeof expression !== "string") {
    return false;
  }
  const trimmed = expression.trim();
  return trimmed !== "" && Number.isFinite(Number(trimmed));
}

// True when one of the sidebearings follows an expression (such as "n" or
// "H+10"), i.e. the glyph is a derived glyph whose sidebearings are carried by
// a key glyph. Numeric keys ("80") are fixed values and can be updated.
export function hasExpressionSidebearingKeys(varGlyph) {
  const keys = varGlyph?.glyph?.customData?.[METRICS_KEYS_CUSTOM_DATA_KEY];
  if (!keys || typeof keys !== "object") {
    return false;
  }
  for (const property of ["leftMargin", "rightMargin"]) {
    const expression = keys[property];
    if (
      typeof expression === "string" &&
      expression.trim() &&
      !isNumericExpression(expression)
    ) {
      return true;
    }
  }
  return false;
}

// True when the advance width follows a metrics key. Cadence must not change
// such a glyph's advance: the next "Update Metrics" would revert it.
export function hasAdvanceWidthKey(varGlyph) {
  const keys = varGlyph?.glyph?.customData?.[METRICS_KEYS_CUSTOM_DATA_KEY];
  return typeof keys?.xAdvance === "string" && keys.xAdvance.trim() !== "";
}

export function formatMetricsKeyNumber(value) {
  const rounded = Math.round(value * 100) / 100;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

export function baseGlyphName(key) {
  return key.replace(ALT_SUFFIX_RE, "");
}

export function isAltKey(key) {
  return ALT_SUFFIX_RE.test(key);
}

// ---------------------------------------------------------------------
// CUST parsing / serialization
//
// Text format (one directive or entry per line, close to the original
// LS Cadencer .csv syntax so existing tables are easy to port by hand):
//
//   nBeam=200            (beam height; only nBeam is used — mBeam/fBeam/gBeam
//                         are accepted for backward compatibility but ignored)
//   tabular=zero.tf,one.tf,two.tf     (optional, glyphs to fix-width)
//   tabularWidth=600     (required if `tabular` is present)
//   # a comment
//   H=SS,14,14,Beam
//   O=XX,7,7,Beam
//   R-alt=SX,14,3,Beam   (alternate value-set for glyph "R")
// ---------------------------------------------------------------------

export function parseCust(text) {
  const lines = (text || "").split(/\r\n|\r|\n/);
  const meta = {
    // Only nBeam is used as the beam height. mBeam/fBeam/gBeam are accepted
    // by the parser (backward compat) but not stored or serialized.
    nBeam: null,
    tabular: [],
    tabularWidth: null,
  };
  const entries = new Map();
  const order = [];
  const errors = [];

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    const lineNo = index + 1;
    if (!line || line.startsWith("#")) {
      return;
    }

    let m;
    if ((m = /^([mnfg]Beam)\s*=\s*(-?\d+(?:\.\d+)?)$/i.exec(line))) {
      // Backward compatibility: accept mBeam/fBeam/gBeam lines but only nBeam
      // is used as the beam height.
      if (m[1].toLowerCase() === "nbeam") {
        meta.nBeam = parseFloat(m[2]);
      }
      return;
    }
    if ((m = /^tabularWidth\s*=\s*(-?\d+(?:\.\d+)?)$/i.exec(line))) {
      meta.tabularWidth = parseFloat(m[1]);
      return;
    }
    if ((m = /^tabular\s*=\s*(.+)$/i.exec(line))) {
      meta.tabular = m[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      return;
    }

    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) {
      errors.push(
        translate(
          'Line %0: expected "GlyphName=SIDEDEF,left,right,beam" — no "=" found.',
          lineNo
        )
      );
      return;
    }
    const glyphKey = line.slice(0, eqIndex).trim();
    const fields = line
      .slice(eqIndex + 1)
      .split(",")
      .map((s) => s.trim());

    if (!glyphKey) {
      errors.push(translate('Line %0: missing glyph name before "=".', lineNo));
      return;
    }
    if (fields.length !== 4) {
      errors.push(
        translate(
          "Line %0: expected 4 comma-separated fields (SIDEDEF,left,right,beam), got %1.",
          lineNo,
          fields.length
        )
      );
      return;
    }

    const [sideDefRaw, leftStr, rightStr, beamStr] = fields;
    const sideDef = sideDefRaw.toUpperCase();
    if (!SIDE_DEFS.includes(sideDef)) {
      errors.push(
        translate(
          'Line %0: unknown side definition "%1" (expected one of %2).',
          lineNo,
          sideDefRaw,
          SIDE_DEFS.join(", ")
        )
      );
      return;
    }
    const left = parseFloat(leftStr);
    const right = parseFloat(rightStr);
    if (!Number.isFinite(left) || !Number.isFinite(right)) {
      errors.push(translate('Line %0: "left" and "right" must be numbers.', lineNo));
      return;
    }
    let beam;
    if (/^beam$/i.test(beamStr)) {
      beam = "Beam";
    } else {
      beam = parseFloat(beamStr);
      if (!Number.isFinite(beam)) {
        errors.push(
          translate('Line %0: "beam" must be the word "Beam" or a number.', lineNo)
        );
        return;
      }
    }

    if (entries.has(glyphKey)) {
      errors.push(
        translate(
          'Line %0: duplicate entry for "%1" — later entry wins.',
          lineNo,
          glyphKey
        )
      );
    } else {
      order.push(glyphKey);
    }
    entries.set(glyphKey, { key: glyphKey, sideDef, left, right, beam });
  });

  // Enforce the documented contract: `tabular` requires `tabularWidth`.
  if (meta.tabular.length && meta.tabularWidth == null) {
    errors.push(
      translate("tabular= is present but tabularWidth= is missing (required).")
    );
  }
  return { meta, entries, order, errors, activeVariant: {} };
}

export function serializeCust(cust) {
  const lines = [];
  const { meta, entries, order } = cust;
  if (meta.nBeam != null) lines.push(`nBeam=${meta.nBeam}`);
  if (meta.tabular?.length) lines.push(`tabular=${meta.tabular.join(",")}`);
  if (meta.tabularWidth != null) lines.push(`tabularWidth=${meta.tabularWidth}`);
  for (const key of order) {
    const e = entries.get(key);
    if (!e) continue;
    lines.push(`${key}=${e.sideDef},${e.left},${e.right},${e.beam}`);
  }
  return lines.join("\n") + "\n";
}

// --- helpers used by the CUST table editor -------------------------------

// Parse a spacing table and refuse to continue when it contains errors.
// Used by the panel when the user loads a .txt/.csv file.
export function loadCustText(text, sourceName = "table") {
  const cust = parseCust(text);
  if (cust.errors.length) {
    throw new CadenceError(
      translate(
        "Could not read the spacing table (%0):\n%1",
        sourceName,
        cust.errors.join("\n")
      )
    );
  }
  return cust;
}

export function setCustEntry(cust, key, values) {
  const trimmed = String(key || "").trim();
  if (!trimmed) {
    throw new CadenceError(translate("A spacing-table entry needs a glyph name."));
  }
  const sideDef = String(values.sideDef || "").toUpperCase();
  if (!SIDE_DEFS.includes(sideDef)) {
    throw new CadenceError(
      translate(
        'Unknown side definition "%0" (expected one of %1).',
        values.sideDef,
        SIDE_DEFS.join(", ")
      )
    );
  }
  const left = Number(values.left);
  const right = Number(values.right);
  if (!Number.isFinite(left) || !Number.isFinite(right)) {
    throw new CadenceError(translate("Left and right cadence units must be numbers."));
  }
  let beam = values.beam;
  if (typeof beam === "string" && /^beam$/i.test(beam.trim())) {
    beam = "Beam";
  } else {
    beam = Number(beam);
    if (!Number.isFinite(beam)) {
      beam = "Beam";
    }
  }
  if (!cust.entries.has(trimmed)) {
    cust.order.push(trimmed);
  }
  cust.entries.set(trimmed, { key: trimmed, sideDef, left, right, beam });
  return cust;
}

export function deleteCustEntry(cust, key) {
  if (!cust.entries.has(key)) {
    return false;
  }
  cust.entries.delete(key);
  cust.order = cust.order.filter((k) => k !== key);
  return true;
}

// ---------------------------------------------------------------------
// Beam / stem measurement
//
// These functions are duck-typed: they only need a `StaticGlyphController`
// (or anything exposing `flattenedPathHitTester`, `bounds`, `xAdvance`,
// `leftMargin` and `rightMargin`), which keeps them unit-testable.
// ---------------------------------------------------------------------

// Cast a horizontal ray through the glyph at y === beamY and return the
// x positions where it crosses the (component-flattened) outline,
// sorted left to right. This is the Fontra equivalent of the LS
// Cadencer "m/n-Beam": a virtual horizontal line used to locate stems.
//
// `flattenedPathHitTester` is the hit tester of the *flattened* path
// (outline + components) — see the representation factory at
// src-js/fontra-core/src/glyph-controller.js:886-897. `rayIntersections`
// takes a pivot point, a NORMALIZED direction and an optional list of
// extra lines (src-js/fontra-core/src/path-hit-tester.js:70-87); each hit
// carries `.x` / `.y` (path-hit-tester.js:147-171).
// Cache of the beam crossings, keyed by the glyph controller.
//
// The controller object is replaced whenever the glyph changes (the font
// controller purges its instance cache in glyphChanged()), so a controller
// that is still the same object still describes the same outline. The
// crossings only depend on the outline and on the beam height, so the
// cache is invalidated by a change of beam height.
//
// This matters because the canvas layer asks for the crossings of EVERY
// glyph on EVERY repaint, and each miss walks every contour and every
// segment of the (flattened) outline.
const beamCrossingsCache = new WeakMap();

export function beamCrossings(glyphController, beamY) {
  if (!glyphController) {
    return [];
  }
  const hitTester = glyphController.flattenedPathHitTester;
  if (!hitTester) {
    return [];
  }
  const cached = beamCrossingsCache.get(glyphController);
  if (cached && cached.beamY === beamY) {
    return cached.xs.slice();
  }
  const hits = hitTester.rayIntersections({ x: 0, y: beamY }, { x: 1, y: 0 });
  const xs = hits
    .map((h) => h.x)
    .filter((x) => Number.isFinite(x))
    .sort((a, b) => a - b);
  beamCrossingsCache.set(glyphController, { beamY, xs });
  return xs.slice();
}

export function beamDiagnostics(glyphController, beamY) {
  const xs = beamCrossings(glyphController, beamY);
  return {
    crossingXs: xs,
    crossingCount: xs.length,
    stemCount: Math.floor(xs.length / 2),
    isUsable: xs.length >= 4 && xs.length % 2 === 0,
  };
}

// A reasonable starting point for the beam: the vertical middle of the
// glyph. The user should still nudge it so it actually crosses full
// stems without clipping a serif or a curved shoulder.
export function suggestBeamY(glyphController) {
  const b = glyphController?.bounds;
  if (!b) return 0;
  return Math.round((b.yMin + b.yMax) / 2);
}

// Measure the "stem interval" of a reference glyph ("n" or "m") at a
// given beam height: the rhythmic repeat distance between consecutive
// stems (left edge of one stem to the left edge of the next). For "n"
// there is exactly one interval; for "m" there are two, and they are
// averaged.
//
// The beam must cut the stems and nothing else, so the number of
// crossings has to be even and >= 4 (2 per stem).
export function measureStemInterval(glyphController, beamY) {
  const xs = beamCrossings(glyphController, beamY);
  if (xs.length < 4 || xs.length % 2 !== 0) {
    throw new CadenceError(
      translate(
        "The beam at y=%0 does not cleanly cross full stems in the reference glyph (found %1 crossing%2, expected an even number ≥ 4). Raise or lower the beam so it cuts through the stem body, not a serif, curve, or dot above it.",
        beamY,
        xs.length,
        xs.length === 1 ? "" : "s"
      )
    );
  }
  const leftEdges = [];
  for (let i = 0; i < xs.length; i += 2) {
    leftEdges.push(xs[i]);
  }
  let total = 0;
  for (let i = 1; i < leftEdges.length; i++) {
    total += leftEdges[i] - leftEdges[i - 1];
  }
  const interval = total / (leftEdges.length - 1);
  return { interval, leftEdges, stemCount: leftEdges.length };
}

export function computeGridStepUnit(glyphController, beamY, gridSteps) {
  const { interval } = measureStemInterval(glyphController, beamY);
  if (!gridSteps || gridSteps <= 0) {
    throw new CadenceError(translate("grid-steps must be a positive number."));
  }
  return interval / gridSteps;
}

// Measure one side of a glyph, per its side-definition character:
//   "X" -> the extreme (outermost point of the outline), i.e. the
//          glyph's own current left/right margin.
//   "S" -> the stem position at the beam height.
//
// `leftMargin` / `rightMargin` are getters on StaticGlyphController:
// leftMargin === bounds.xMin, rightMargin === xAdvance - bounds.xMax
// (src-js/fontra-core/src/glyph-controller.js:678-684).
export function measureSide(glyphController, sideChar, isRight, beamY) {
  if (sideChar === "X") {
    return isRight ? glyphController.rightMargin : glyphController.leftMargin;
  }
  const xs = beamCrossings(glyphController, beamY);
  if (!xs.length) {
    // The beam doesn't cross this glyph at all (e.g. a low-profile
    // mark). Fall back to the extreme measurement rather than failing
    // the whole batch.
    return isRight ? glyphController.rightMargin : glyphController.leftMargin;
  }
  return isRight ? glyphController.xAdvance - xs[xs.length - 1] : xs[0];
}

// Measure both sides of one layer, and report what looked suspicious.
export function measureLayerSides(glyphController, leftChar, rightChar, beamY) {
  const warnings = [];
  const left = measureSide(glyphController, leftChar, false, beamY);
  const right = measureSide(glyphController, rightChar, true, beamY);
  if (
    left == null ||
    right == null ||
    !Number.isFinite(left) ||
    !Number.isFinite(right)
  ) {
    warnings.push(translate("The glyph has no outline to measure."));
  }
  if ((leftChar === "S" || rightChar === "S") && glyphController?.bounds) {
    const xs = beamCrossings(glyphController, beamY);
    if (!xs.length) {
      warnings.push(
        translate(
          "The beam (y=%0) does not cross this glyph; the stem side was measured at the extreme instead.",
          beamY
        )
      );
    } else if (xs.length % 2 !== 0) {
      warnings.push(
        translate(
          "The beam (y=%0) crosses this glyph an odd number of times (%1); one side may be measured at the wrong edge.",
          beamY,
          xs.length
        )
      );
    }
  }
  return { left, right, warnings };
}

// ---------------------------------------------------------------------
// Editor access — the only part of this module that talks to Fontra.
//
// Everything below uses the public surface of the objects that the editor
// hands to the plugin (`editor.fontController`, `editor.sceneController`).
// No Fontra module is imported, so this file stays loadable in plain Node.
// ---------------------------------------------------------------------

// Get the controller of ONE layer of a glyph.
//
// Preferred path: `sceneModel.getGlyphInstance(glyphName, layerName)`
// (src-js/views-editor/src/scene-model.js:606-612) — it is scene aware
// (it uses the font location the user is currently editing at) and, when
// the layer exists, the controller it returns is built directly on the
// layer's own StaticGlyph (src-js/fontra-core/src/glyph-controller.js:387-415),
// i.e. on exactly the object that the edit will mutate.
export async function getLayerGlyphController(editor, glyphName, layerName) {
  const sceneModel = editor.sceneController?.sceneModel;
  if (sceneModel?.getGlyphInstance) {
    const controller = await sceneModel.getGlyphInstance(glyphName, layerName);
    if (layerName == null) {
      return controller;
    }
    // The font controller silently falls back to the interpolated instance
    // when the requested layer does not exist on this glyph
    // (glyph-controller.js:450-457) — detect that and report "no layer".
    if (!controller || controller.layerName !== layerName) {
      return null;
    }
    return controller;
  }
  // Fallback: ask the font controller directly.
  // FontController.getGlyphInstance(glyphName, sourceLocation, layerName)
  // REQUIRES a source location: it builds its cache key with
  // locationToString(sourceLocation), and locationToString(undefined) runs
  // Object.keys(undefined) -> "TypeError: Cannot convert undefined or null
  // to object" (font-controller.js:636-641 -> var-model.js:285-292).
  // That is why the recovered draft's one-argument calls blew up.
  const fontController = editor.fontController;
  const varGlyph = await fontController.getGlyph(glyphName);
  const sourceIndex = varGlyph?.getSourceIndexForLayerName?.(layerName);
  return await fontController.getLayerGlyphController(
    glyphName,
    layerName,
    sourceIndex
  );
}

// Which layers of a glyph should be spaced?
//
//   "editing" (default) — the layer(s) the user is currently editing.
//       This mirrors what Fontra's own Selection Info panel does: it
//       iterates `sceneController.getEditingLayerFromGlyphLayers(glyph.layers)`
//       (src-js/views-editor/src/panel-selection-info.js:811-828) instead of
//       touching every layer of a variable font.
//   "all" — every layer of the glyph (the old "apply to all masters"
//       behaviour). Offered as an explicit opt-in, because silently
//       re-spacing every master of a variable font is rarely what the
//       user wants.
export async function resolveLayerNames(editor, glyphName, layerMode = "editing") {
  const fontController = editor.fontController;
  const sceneController = editor.sceneController;
  const varGlyph = await fontController.getGlyph(glyphName);
  const layers = varGlyph?.glyph?.layers || {};
  const allNames = Object.keys(layers).filter((name) => layers[name]?.glyph);
  if (layerMode === "all") {
    return { layerNames: allNames, fallback: false };
  }
  let editing = {};
  try {
    // scene-controller.js:1252-1267 — throws if nothing is selected, hence
    // the try/catch.
    editing = sceneController?.getEditingLayerFromGlyphLayers?.(layers) || {};
  } catch (e) {
    editing = {};
  }
  const editingNames = Object.keys(editing).filter((name) => allNames.includes(name));
  if (editingNames.length) {
    return { layerNames: editingNames, fallback: false };
  }
  if (allNames.length === 1) {
    // Nothing is being edited, but the glyph has a single layer: it is
    // unambiguous, so use it (and say so in the report).
    return { layerNames: allNames, fallback: true };
  }
  return { layerNames: [], fallback: false };
}

// Measure the cadence unit: the distance between the stems of the
// reference glyph at the beam height, divided by the number of grid steps.
export async function measureCadenceUnit({
  editor,
  refGlyphName = "n",
  beamY,
  gridSteps = DEFAULT_GRID_STEPS,
  layerName = null,
}) {
  const fontController = editor.fontController;
  const wanted = refGlyphName || "n";
  const candidates = [wanted];
  for (const name of DEFAULT_REF_GLYPHS) {
    if (!candidates.includes(name)) {
      candidates.push(name);
    }
  }
  const tried = [];
  for (const name of candidates) {
    if (!fontController.hasGlyph(name)) {
      tried.push(translate('"%0" is not in the font', name));
      continue;
    }
    const controller = await getLayerGlyphController(editor, name, layerName);
    if (!controller) {
      const message = layerName
        ? translate('"%0" could not be loaded in layer "%1".', name, layerName)
        : translate('"%0" could not be loaded.', name);
      if (name === wanted) {
        // Do not silently switch to another reference glyph: the user asked
        // for this one.
        throw new CadenceError(message);
      }
      tried.push(message);
      continue;
    }
    try {
      const { interval, leftEdges, stemCount } = measureStemInterval(controller, beamY);
      if (!gridSteps || gridSteps <= 0) {
        throw new CadenceError(translate("grid-steps must be a positive number."));
      }
      return {
        refGlyphName: name,
        interval,
        leftEdges,
        stemCount,
        crossingCount: leftEdges.length * 2,
        gridSteps,
        cadenceUnit: interval / gridSteps,
        beamY,
        warnings: tried,
      };
    } catch (e) {
      tried.push(e.message);
      if (name === wanted) {
        // The requested reference glyph exists, but the beam does not work
        // on it: that is something the user has to fix — do not silently
        // switch to a different reference glyph.
        throw e;
      }
    }
  }
  throw new CadenceError(
    translate(
      'Could not measure the reference glyph "%0". %1',
      wanted,
      tried.join(" ")
    ).trim()
  );
}

// ---------------------------------------------------------------------
// Planning (read-only)
// ---------------------------------------------------------------------

// Compute, for one glyph, what its sidebearings *would* become.
// Nothing is written here.
//
// `unitForLayer(layerName)` may give every layer its own cadence unit: the
// stems of a bold master are not as far apart as those of a light one.
export async function planGlyphSpacing({
  editor,
  glyphName,
  entry,
  defaultBeamY,
  gridStepUnit,
  layerMode = "editing",
  unitForLayer = () => gridStepUnit,
}) {
  const fontController = editor.fontController;
  if (!fontController.hasGlyph(glyphName)) {
    return {
      glyphName,
      status: "missing",
      message: translate('Glyph "%0" is not in the font.', glyphName),
    };
  }

  const varGlyph = await fontController.getGlyph(glyphName);
  // scene-controller.js:1359 — glyphs can be locked individually.
  if (varGlyph?.glyph?.customData?.["fontra.glyph.locked"]) {
    return {
      glyphName,
      status: "locked",
      message: translate("Glyph is locked; skipped."),
    };
  }

  const { layerNames, fallback } = await resolveLayerNames(
    editor,
    glyphName,
    layerMode
  );
  if (!layerNames.length) {
    return {
      glyphName,
      status: "error",
      message: translate(
        "No editable layer for this glyph. Open a glyph (or pick a layer) before running the spacer."
      ),
    };
  }

  const beamY = entry.beam === "Beam" ? defaultBeamY : entry.beam;
  const leftChar = entry.sideDef[0];
  const rightChar = entry.sideDef[1];

  const layers = [];
  for (const layerName of layerNames) {
    const controller = await getLayerGlyphController(editor, glyphName, layerName);
    if (!controller || !controller.bounds) {
      layers.push({
        layerName,
        status: "error",
        message: translate("No outline to measure."),
      });
      continue;
    }
    const unit = await unitForLayer(layerName);
    const desiredLeft = entry.left * unit;
    const desiredRight = entry.right * unit;
    let measured;
    try {
      measured = measureLayerSides(controller, leftChar, rightChar, beamY);
    } catch (e) {
      layers.push({ layerName, status: "error", message: e.message });
      continue;
    }
    layers.push({
      layerName,
      status: "ok",
      currentLeft: measured.left,
      currentRight: measured.right,
      // The actual sidebearings (bounds based), as opposed to the stem-based
      // measurement above; used when saving the result as metrics keys.
      leftMarginBefore: controller.leftMargin,
      rightMarginBefore: controller.rightMargin,
      desiredLeft,
      desiredRight,
      deltaLeft: desiredLeft - measured.left,
      deltaRight: desiredRight - measured.right,
      xAdvanceBefore: controller.xAdvance,
      warnings: measured.warnings,
    });
  }

  const okLayers = layers.filter((l) => l.status === "ok");
  if (!okLayers.length) {
    return {
      glyphName,
      status: "error",
      sideDef: entry.sideDef,
      beamY,
      desiredLeft: entry.left * gridStepUnit,
      desiredRight: entry.right * gridStepUnit,
      layers,
      message: layers[0]?.message || translate("Could not measure the glyph."),
    };
  }

  const primary = okLayers[0];
  return {
    glyphName,
    status: "ok",
    kind: "spacing",
    sideDef: entry.sideDef,
    beamY,
    layerNames: okLayers.map((l) => l.layerName),
    currentLeft: primary.currentLeft,
    currentRight: primary.currentRight,
    desiredLeft: primary.desiredLeft,
    desiredRight: primary.desiredRight,
    deltaLeft: primary.deltaLeft,
    deltaRight: primary.deltaRight,
    xAdvanceBefore: primary.xAdvanceBefore,
    layers,
    warnings: [
      ...(fallback
        ? [translate("No layer was being edited; the glyph's only layer was used.")]
        : []),
      ...okLayers.flatMap((l) => l.warnings || []),
    ],
  };
}

// ---------------------------------------------------------------------
// Applying a plan (writing)
// ---------------------------------------------------------------------

const undoLabel = (glyphName) => translate("Auto-space %0 (Cadence Spacer)", glyphName);

/**
 * Undo a run that was applied. Every glyph has its own undo history, so a run
 * is one undo step per glyph. A glyph that was edited after the run is left
 * alone: undoing there would take back that edit instead.
 */
export async function revertRun(editor, glyphNames) {
  const { fontController } = editor;
  const reverted = [];
  const skipped = [];
  for (const glyphName of glyphNames) {
    const info = fontController.getUndoRedoInfo(glyphName, false);
    if (info?.label === undoLabel(glyphName)) {
      await fontController.undoRedoGlyph(glyphName, false);
      reverted.push(glyphName);
    } else {
      skipped.push(glyphName);
    }
  }
  return { reverted, skipped };
}

/**
 * Wait until the edits of a run are in the undo history. The editor adds an
 * undo step only after the server has confirmed the edit, which is later than
 * the moment the edit function returns.
 */
export async function waitForUndoSteps(editor, glyphNames, timeout = 5000) {
  const { fontController } = editor;
  const deadline = Date.now() + timeout;
  const isPending = (glyphName) =>
    fontController.getUndoRedoInfo?.(glyphName, false)?.label !== undoLabel(glyphName);
  let pending = glyphNames.filter(isPending);
  while (pending.length && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    pending = pending.filter(isPending);
  }
}

/** The glyphs of a run whose outlines or widths were really changed. */
export function changedGlyphs(results) {
  return results
    .filter((r) => r.status === "ok" && r.applied !== undefined && !r.skippedNoOp)
    .map((r) => r.glyphName);
}

// Await this in a long loop: it lets the browser paint, and handle a click on
// Cancel, about thirty times a second.
function makePause() {
  let last = Date.now();
  return async () => {
    if (Date.now() - last > 30) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      last = Date.now();
    }
  };
}

// Apply a previously computed plan.
//
// The margin mechanics are the ones Fontra's own Selection Info panel uses
// (src-js/views-editor/src/panel-selection-info.js:248-281):
//   * the left margin IS bounds.xMin, so the *outline* has to move;
//     the advance width follows, keeping the right margin unchanged.
//   * the right margin IS xAdvance - bounds.xMax, so only the advance
//     width changes; the outline must not move.
//
// Only the layers that were planned are touched: the editing layer(s) by
// default (scene-controller.js:1252-1267), or all layers when explicitly
// asked for.
export async function applyPlan(
  editor,
  plan,
  { senderID, roundToInt = true, applyAsMetricsKeys = false } = {}
) {
  if (plan.status !== "ok") {
    return plan;
  }
  const fontController = editor.fontController;
  const sceneController = editor.sceneController;

  // A read-only font silently ignores edits: scene-controller.js:1349-1352
  // dispatches "glyphEditCannotEditReadOnly" and returns without touching
  // the glyph. Bailing out here keeps the report honest.
  if (fontController.readOnly) {
    return {
      ...plan,
      status: "read-only",
      applied: false,
      message: translate("The font is read-only — nothing was changed."),
    };
  }

  const round = (v) => (roundToInt ? Math.round(v) : v);
  const targets = (plan.layers || []).filter((l) => l.status === "ok");
  if (!targets.length) {
    return { ...plan, applied: false, message: translate("Nothing to apply.") };
  }
  if (
    !applyAsMetricsKeys &&
    !targets.some((t) => round(t.deltaLeft) || round(t.deltaRight))
  ) {
    return {
      ...plan,
      applied: true,
      skippedNoOp: true,
      appliedLeft: 0,
      appliedRight: 0,
      message: translate("Already at the desired sidebearings — nothing to do."),
    };
  }

  // Numeric metrics keys are stored on the glyph and broadcast to *all*
  // layers, so a key may only be written when the sidebearings agree across
  // the whole designspace, not just across the planned layers.
  let metricsKeyMargins = null;
  if (applyAsMetricsKeys) {
    metricsKeyMargins = {};
    const { layerNames } = await resolveLayerNames(editor, plan.glyphName, "all");
    for (const layerName of layerNames) {
      const controller = await getLayerGlyphController(
        editor,
        plan.glyphName,
        layerName
      );
      if (controller?.leftMargin != null && controller?.rightMargin != null) {
        metricsKeyMargins[layerName] = {
          leftMargin: controller.leftMargin,
          rightMargin: controller.rightMargin,
        };
      } else {
        // A layer we cannot measure: don't risk flattening it with a key.
        metricsKeyMargins = null;
        break;
      }
    }
  }

  // scene-controller.js:1222-1237:
  //   editNamedGlyphAndRecordChanges(glyphName, editFunc, senderID,
  //                                  requireSelectedLayer, ignoreGlyphLock)
  // `editFunc` receives the VariableGlyph and MUST return an undo label.
  await sceneController.editNamedGlyphAndRecordChanges(
    plan.glyphName,
    (glyph) => {
      for (const target of targets) {
        const layerGlyph = glyph.layers?.[target.layerName]?.glyph;
        if (!layerGlyph) {
          continue;
        }
        let dLeft = round(target.deltaLeft);
        let dRight = round(target.deltaRight);
        // Clamp, exactly like Fontra's own margin editor does:
        //   maybeClampValue(value, -layerGlyph.xAdvance, undefined)
        //     (panel-selection-info.js:251-255, :275-279)
        //   Math.max(xAdvance, 0)  (edit-tools-metrics.js:755-758)
        // The advance width may never become negative.
        if (dLeft) {
          dLeft = Math.max(dLeft, -layerGlyph.xAdvance);
          layerGlyph.move(dLeft, 0); // moves path, components, anchors, ...
          layerGlyph.xAdvance += dLeft;
        }
        if (dRight) {
          dRight = Math.max(dRight, -layerGlyph.xAdvance);
          layerGlyph.xAdvance = Math.max(layerGlyph.xAdvance + dRight, 0);
        }
        target.appliedLeft = dLeft;
        target.appliedRight = dRight;
        target.xAdvanceAfter = layerGlyph.xAdvance;
        target.leftMarginAfter =
          target.leftMarginBefore != null ? target.leftMarginBefore + dLeft : undefined;
        target.rightMarginAfter =
          target.rightMarginBefore != null
            ? target.rightMarginBefore + dRight
            : undefined;
        target.clamped =
          Math.abs(dLeft - round(target.deltaLeft)) > 0.0001 ||
          Math.abs(dRight - round(target.deltaRight)) > 0.0001;
      }
      if (applyAsMetricsKeys) {
        glyph.customData = glyph.customData || {};
        const keys = {
          ...(glyph.customData[METRICS_KEYS_CUSTOM_DATA_KEY] || {}),
        };
        const okTargets = targets.filter(
          (t) => t.leftMarginAfter != null || t.rightMarginAfter != null
        );
        const sideValuesAgree = (values) => {
          if (!values.length) {
            return null;
          }
          const first = values[0];
          if (values.some((v) => Math.abs(v - first) > 0.01)) {
            return null;
          }
          return first;
        };
        // Collect the resulting sidebearings of every layer: the planned ones
        // got their new values above, the others are unchanged.
        const plannedTargets = new Map(targets.map((t) => [t.layerName, t]));
        const sideValues = { leftMargin: [], rightMargin: [] };
        let sideValuesComplete = !!metricsKeyMargins;
        for (const target of targets) {
          if (!metricsKeyMargins?.[target.layerName]) {
            sideValuesComplete = false;
          }
        }
        for (const [layerName, margins] of Object.entries(metricsKeyMargins || {})) {
          const target = plannedTargets.get(layerName);
          for (const property of ["leftMargin", "rightMargin"]) {
            const value = target ? target[property + "After"] : margins[property];
            if (value == null) {
              sideValuesComplete = false;
            } else {
              sideValues[property].push(value);
            }
          }
        }
        const leftValue = sideValuesComplete
          ? sideValuesAgree(sideValues.leftMargin)
          : null;
        const rightValue = sideValuesComplete
          ? sideValuesAgree(sideValues.rightMargin)
          : null;
        if (leftValue != null) {
          keys.leftMargin = formatMetricsKeyNumber(leftValue);
        }
        if (rightValue != null) {
          keys.rightMargin = formatMetricsKeyNumber(rightValue);
        }
        if (Object.keys(keys).length) {
          glyph.customData[METRICS_KEYS_CUSTOM_DATA_KEY] = keys;
        } else if (METRICS_KEYS_CUSTOM_DATA_KEY in glyph.customData) {
          delete glyph.customData[METRICS_KEYS_CUSTOM_DATA_KEY];
        }
        plan.metricsKeysWritten = {
          leftMargin: leftValue != null ? keys.leftMargin : undefined,
          rightMargin: rightValue != null ? keys.rightMargin : undefined,
        };
        plan.metricsKeysSkipped =
          okTargets.some((t) => t.leftMarginAfter != null) && leftValue == null
            ? "leftMargin"
            : okTargets.some((t) => t.rightMarginAfter != null) && rightValue == null
              ? "rightMargin"
              : undefined;
      }
      return undoLabel(plan.glyphName);
    },
    senderID,
    false, // requireSelectedLayer: the layers were resolved up-front
    false // ignoreGlyphLock: locked glyphs were filtered out while planning
  );

  // Verify that the edit actually landed. `editNamedGlyphAndRecordChanges`
  // returns undefined when it bailed out (read-only font, locked glyph),
  // so the plan entries would have no `xAdvanceAfter` — and if something
  // else went wrong, the model's advance width would differ.
  const varGlyph = await fontController.getGlyph(plan.glyphName);
  const appliedLayers = [];
  let allApplied = true;
  for (const target of targets) {
    const liveGlyph = varGlyph?.glyph?.layers?.[target.layerName]?.glyph;
    const liveAdvance = liveGlyph?.xAdvance;
    if (target.xAdvanceAfter === undefined) {
      allApplied = false;
      appliedLayers.push({
        layerName: target.layerName,
        status: "not-applied",
        message: translate("The edit did not reach the font."),
      });
    } else if (liveAdvance !== target.xAdvanceAfter) {
      allApplied = false;
      appliedLayers.push({
        layerName: target.layerName,
        status: "mismatch",
        message: translate(
          "Expected an advance width of %0, found %1.",
          target.xAdvanceAfter,
          liveAdvance
        ),
      });
    } else {
      appliedLayers.push({
        layerName: target.layerName,
        status: "ok",
        appliedLeft: target.appliedLeft,
        appliedRight: target.appliedRight,
        xAdvanceAfter: liveAdvance,
        clamped: !!target.clamped,
      });
    }
  }

  const primary = appliedLayers.find((l) => l.status === "ok");
  // The plan's currentLeft/currentRight are the values measured BEFORE the
  // edit. Reporting them after the edit makes the overlay (and the preview
  // table) contradict the glyph that is actually on the canvas. The applied
  // deltas tell us where the sidebearings ended up: moving the outline by
  // dLeft grows the left sidebearing by dLeft, and growing the advance
  // width by dRight grows the right sidebearing by dRight.
  const newCurrentLeft = primary
    ? plan.currentLeft + primary.appliedLeft
    : plan.currentLeft;
  const newCurrentRight = primary
    ? plan.currentRight + primary.appliedRight
    : plan.currentRight;
  const metricsKeysWritten = applyAsMetricsKeys ? plan.metricsKeysWritten : null;
  const metricsKeysSkipped = applyAsMetricsKeys ? plan.metricsKeysSkipped : undefined;
  let message = allApplied
    ? primary?.clamped
      ? translate("Applied (the advance width was clamped to stay positive).")
      : translate("Applied.")
    : translate("The edit could not be verified — nothing may have changed.");
  if (allApplied && metricsKeysWritten) {
    const sides = ["leftMargin", "rightMargin"].filter(
      (side) => metricsKeysWritten[side] !== undefined
    );
    if (sides.length) {
      message += translate(
        " Saved sidebearings as metrics keys (%0).",
        sides.map((side) => `${side} = ${metricsKeysWritten[side]}`).join(", ")
      );
    }
    if (metricsKeysSkipped) {
      message += translate(
        " The %0 could not be stored as a metrics key because the layers have different sidebearings.",
        metricsKeysSkipped
      );
    }
  }
  return {
    ...plan,
    currentLeft: newCurrentLeft,
    currentRight: newCurrentRight,
    applied: allApplied,
    appliedLayers,
    appliedLeft: primary?.appliedLeft ?? 0,
    appliedRight: primary?.appliedRight ?? 0,
    metricsKeysWritten,
    message,
  };
}

// ---------------------------------------------------------------------
// Optional second pass: fixed-width ("tabular") glyphs
//
// Matches LS Cadencer's "tab. figures" option: every listed glyph gets
// the same advance width, and its shape is centred inside that width.
// ---------------------------------------------------------------------

// Glyphs are fetched one by one over the socket while a run plans them. Ask
// the font controller to load the next batch in parallel before the loop gets
// there (`loadGlyphs` also pulls in the components each glyph is made of).
// Batches stay well under the font controller's glyph cache (2,000 glyphs),
// so a large font does not evict the glyphs it is about to plan.
export const PREFETCH_BATCH = 200;

export async function prefetchGlyphs(fontController, glyphNames, start) {
  if (start % PREFETCH_BATCH !== 0 || typeof fontController.loadGlyphs !== "function") {
    return;
  }
  const batch = glyphNames
    .slice(start, start + PREFETCH_BATCH)
    .filter((glyphName) => fontController.hasGlyph(glyphName));
  if (batch.length) {
    await fontController.loadGlyphs(batch);
  }
}

export async function planTabularWidths({ editor, cust, layerMode = "editing" }) {
  const { tabular, tabularWidth } = cust.meta;
  if (!tabular?.length || !tabularWidth) {
    return [];
  }
  const fontController = editor.fontController;
  const plans = [];

  for (const [index, glyphName] of tabular.entries()) {
    await prefetchGlyphs(fontController, tabular, index);
    if (!fontController.hasGlyph(glyphName)) {
      plans.push({
        glyphName,
        status: "missing",
        kind: "tabular",
        message: translate("Not in the font."),
      });
      continue;
    }
    const varGlyph = await fontController.getGlyph(glyphName);
    if (varGlyph?.glyph?.customData?.["fontra.glyph.locked"]) {
      plans.push({
        glyphName,
        status: "locked",
        kind: "tabular",
        message: translate("Glyph is locked."),
      });
      continue;
    }
    const { layerNames, fallback } = await resolveLayerNames(
      editor,
      glyphName,
      layerMode
    );
    if (!layerNames.length) {
      plans.push({
        glyphName,
        status: "error",
        kind: "tabular",
        message: translate("No editable layer for this glyph."),
      });
      continue;
    }
    const layers = [];
    for (const layerName of layerNames) {
      const controller = await getLayerGlyphController(editor, glyphName, layerName);
      if (!controller || !controller.bounds) {
        layers.push({
          layerName,
          status: "error",
          message: translate("No outline to measure."),
        });
        continue;
      }
      const xAdvance = controller.xAdvance;
      const delta = tabularWidth - xAdvance;
      const shiftLeft = delta / 2;
      layers.push({
        layerName,
        status: "ok",
        currentLeft: controller.leftMargin,
        currentRight: controller.rightMargin,
        desiredLeft: controller.leftMargin + shiftLeft,
        desiredRight: controller.rightMargin + (delta - shiftLeft),
        deltaLeft: shiftLeft,
        deltaRight: delta - shiftLeft,
        xAdvanceBefore: xAdvance,
        xAdvanceDesired: tabularWidth,
      });
    }
    const okLayers = layers.filter((l) => l.status === "ok");
    if (!okLayers.length) {
      plans.push({
        glyphName,
        status: "error",
        kind: "tabular",
        layers,
        message: layers[0]?.message || translate("Could not measure the glyph."),
      });
      continue;
    }
    const primary = okLayers[0];
    plans.push({
      glyphName,
      status: "ok",
      kind: "tabular",
      currentLeft: primary.currentLeft,
      currentRight: primary.currentRight,
      desiredLeft: primary.desiredLeft,
      desiredRight: primary.desiredRight,
      deltaLeft: primary.deltaLeft,
      deltaRight: primary.deltaRight,
      xAdvanceBefore: primary.xAdvanceBefore,
      xAdvanceDesired: tabularWidth,
      layers,
      warnings: fallback
        ? [translate("No layer was being edited; the glyph's only layer was used.")]
        : [],
    });
  }
  return plans;
}

// ---------------------------------------------------------------------
// Batch orchestration
// ---------------------------------------------------------------------

// Which glyphs does the table cover?
//
// The table drives the selection (not the font): every entry in the table
// becomes a target, so a table entry for a glyph that is not in the font
// is reported as "missing" instead of silently disappearing.
export function resolveTargets(cust, glyphNames) {
  const fontGlyphNames = new Set(glyphNames || []);
  const activeVariant = cust.activeVariant || {};

  // base glyph name -> table key that should be used for it
  const effective = new Map();
  for (const key of cust.order || []) {
    if (isAltKey(key)) {
      continue; // alternates are only used when they are the active variant
    }
    if (cust.entries.has(key)) {
      effective.set(baseGlyphName(key), key);
    }
  }
  for (const [base, activeKey] of Object.entries(activeVariant)) {
    if (cust.entries.has(activeKey)) {
      effective.set(base, activeKey);
    }
  }

  // Keep the table's own order.
  const position = new Map((cust.order || []).map((key, index) => [key, index]));
  const ordered = [...effective.entries()].sort(
    (a, b) => (position.get(a[1]) ?? Infinity) - (position.get(b[1]) ?? Infinity)
  );

  const targets = [];
  for (const [base, key] of ordered) {
    const entry = cust.entries.get(key);
    if (!entry) {
      continue;
    }
    targets.push({
      glyphName: base,
      entry,
      tableKey: key,
      present: fontGlyphNames.has(base),
    });
  }
  return targets;
}

export function summarizeResults(results) {
  const summary = {
    "total": results.length,
    "ok": 0,
    "missing": 0,
    "locked": 0,
    "error": 0,
    "read-only": 0,
  };
  for (const r of results) {
    const key = r?.status || "error";
    summary[key] = (summary[key] || 0) + 1;
  }
  return summary;
}

// Run the whole spacing pass.
//
// `dryRun` (the default) only computes the plan; pass dryRun: false to
// write the result into the font.
//
// `onlyGlyphs` (a Set) limits the run to those glyphs. `isCancelled()` is asked
// before every glyph; a cancelled run returns what it did, with
// `cancelled: true`.
export async function runAutoSpacing({
  editor,
  cust,
  glyphNames,
  gridSteps = DEFAULT_GRID_STEPS,
  refGlyphName = "n",
  beamY,
  dryRun = true,
  senderID,
  onProgress,
  layerMode = "editing",
  roundToInt = true,
  applyAsMetricsKeys = false,
  onlyGlyphs = null,
  isCancelled = () => false,
}) {
  const fontController = editor.fontController;
  const sceneController = editor.sceneController;

  if (!dryRun && fontController.readOnly) {
    throw new CadenceError(
      translate("This font is read-only — cannot apply auto-spacing.")
    );
  }

  // Measure the cadence unit in the layer that is being edited, so the
  // rhythm matches the layer that is actually re-spaced.
  const primaryLayer = sceneController?.editingLayerNames?.[0] ?? null;
  let cadence;
  try {
    cadence = await measureCadenceUnit({
      editor,
      refGlyphName,
      beamY,
      gridSteps,
      layerName: primaryLayer,
    });
  } catch (e) {
    if (primaryLayer == null) {
      throw e;
    }
    // The reference glyph may not exist in the layer that is being edited;
    // fall back to the font's default instance and say so.
    cadence = await measureCadenceUnit({
      editor,
      refGlyphName,
      beamY,
      gridSteps,
      layerName: null,
    });
    cadence.warnings.push(
      translate(
        'The reference glyph could not be measured in layer "%0"; the default instance was used instead.',
        primaryLayer
      )
    );
  }

  const units = new Map(
    cadence.warnings.length ? [] : [[primaryLayer, cadence.cadenceUnit]]
  );
  const unitForLayer = async (layerName) => {
    if (!units.has(layerName)) {
      let unit = cadence.cadenceUnit;
      try {
        ({ cadenceUnit: unit } = await measureCadenceUnit({
          editor,
          refGlyphName: cadence.refGlyphName,
          beamY,
          gridSteps,
          layerName,
        }));
      } catch (e) {
        cadence.warnings.push(
          translate(
            'Layer "%0" was spaced with the unit of "%1": the reference glyph could not be measured in it.',
            layerName,
            primaryLayer ?? translate("the current location")
          )
        );
      }
      units.set(layerName, unit);
    }
    return units.get(layerName);
  };

  const targets = resolveTargets(cust, glyphNames).filter(
    (target) => !onlyGlyphs || onlyGlyphs.has(target.glyphName)
  );
  const pause = makePause();
  let cancelled = false;
  const targetNames = targets.map((target) => target.glyphName);
  const results = [];
  let i = 0;
  for (const { glyphName, entry } of targets) {
    await pause();
    if (isCancelled()) {
      cancelled = true;
      break;
    }
    await prefetchGlyphs(fontController, targetNames, i);
    // With "Apply as metrics keys", derived glyphs (whose sidebearings follow
    // an expression) are left to their key glyph, and the key glyphs get their
    // resulting sidebearings stored as numeric metrics keys.
    if (applyAsMetricsKeys) {
      const varGlyph = await fontController.getGlyph(glyphName);
      if (hasExpressionSidebearingKeys(varGlyph) || hasAdvanceWidthKey(varGlyph)) {
        const keyedResult = {
          glyphName,
          status: "keyed",
          kind: "spacing",
          sideDef: entry.sideDef,
          beamY: entry.beam === "Beam" ? beamY : entry.beam,
          message: translate(
            "Sidebearings or advance width follow metrics keys (carried by the key glyph); skipped."
          ),
        };
        results.push(keyedResult);
        i++;
        if (onProgress) {
          onProgress(i, targets.length, keyedResult);
        }
        continue;
      }
    }
    const plan = await planGlyphSpacing({
      editor,
      glyphName,
      entry,
      defaultBeamY: beamY,
      gridStepUnit: cadence.cadenceUnit,
      layerMode,
      unitForLayer,
    });
    const result =
      !dryRun && plan.status === "ok"
        ? await applyPlan(editor, plan, {
            senderID,
            roundToInt,
            applyAsMetricsKeys,
          })
        : plan;
    results.push(result);
    i++;
    if (onProgress) {
      onProgress(i, targets.length, result);
    }
  }

  return {
    dryRun,
    cancelled,
    cadence,
    gridStepUnit: cadence.cadenceUnit,
    referenceInterval: cadence.interval,
    targetCount: targets.length,
    results,
    summary: summarizeResults(results),
  };
}

// Run the fixed-width pass (the table's "tabular=" list).
export async function runTabularPass({
  editor,
  cust,
  dryRun = true,
  senderID,
  onProgress,
  layerMode = "editing",
  isCancelled = () => false,
}) {
  const fontController = editor.fontController;
  if (!dryRun && fontController.readOnly) {
    throw new CadenceError(
      translate("This font is read-only — cannot apply tabular widths.")
    );
  }
  const plans = await planTabularWidths({ editor, cust, layerMode });
  const results = [];
  const pause = makePause();
  let cancelled = false;
  let i = 0;
  for (const plan of plans) {
    await pause();
    if (isCancelled()) {
      cancelled = true;
      break;
    }
    const result =
      !dryRun && plan.status === "ok"
        ? await applyPlan(editor, plan, { senderID, roundToInt: false })
        : plan;
    results.push(result);
    i++;
    if (onProgress) {
      onProgress(i, plans.length, result);
    }
  }
  return {
    dryRun,
    cancelled,
    targetCount: plans.length,
    results,
    summary: summarizeResults(results),
  };
}
