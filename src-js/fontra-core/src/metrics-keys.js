// Persistent metrics keys: a glyph can store expressions for its advance width
// and sidebearings in its customData under "fontra.metricsKeys". The syntax is
// the same expression syntax that Selection Info already accepts, with the
// Glyphs-style leading "=" and "|" (opposite sidebearing) made optional.

import { compute, nameCapture } from "./simple-compute.js";

export const METRICS_KEYS_KEY = "fontra.metricsKeys";

export const METRIC_PROPERTIES = ["xAdvance", "leftMargin", "rightMargin"];

const SIDEBEARING_OPPOSITES = {
  leftMargin: "rightMargin",
  rightMargin: "leftMargin",
};

// Strip a leading "=" and surrounding whitespace. This is the form that is
// stored in the glyph's customData.
export function normalizeMetricsKeyInput(input) {
  if (typeof input !== "string") {
    return "";
  }
  let expression = input.trim();
  if (expression.startsWith("=")) {
    expression = expression.slice(1).trim();
  }
  return expression;
}

// Convert a stored key to the expression understood by simple-compute:
// Glyphs-style "|o" becomes "o!" for sidebearing metrics.
export function normalizeMetricsExpression(expression, metricProperty) {
  expression = normalizeMetricsKeyInput(expression);
  if (SIDEBEARING_OPPOSITES[metricProperty]) {
    expression = expression.replace(/\|([A-Za-z0-9_.]+)/g, "$1!");
  }
  return expression;
}

export function getMetricsKeys(varGlyph) {
  const keys = varGlyph?.customData?.[METRICS_KEYS_KEY];
  const result = {};
  if (!keys || typeof keys !== "object") {
    return result;
  }
  for (const metricProperty of METRIC_PROPERTIES) {
    const value = keys[metricProperty];
    if (typeof value === "string" && value.trim()) {
      result[metricProperty] = value;
    }
  }
  return result;
}

export function setMetricsKey(varGlyph, metricProperty, expression) {
  if (!METRIC_PROPERTIES.includes(metricProperty)) {
    throw new Error("unknown metric property: " + metricProperty);
  }
  const normalized = normalizeMetricsKeyInput(expression);
  const existingKeys = varGlyph.customData?.[METRICS_KEYS_KEY];
  const keys = { ...(existingKeys || {}) };
  if (normalized) {
    keys[metricProperty] = normalized;
  } else {
    delete keys[metricProperty];
  }
  if (
    METRIC_PROPERTIES.every(
      (property) => (keys[property] || "") === (existingKeys?.[property] || "")
    )
  ) {
    // The key did not change: don't record a no-op change.
    return;
  }
  if (Object.keys(keys).length) {
    varGlyph.customData[METRICS_KEYS_KEY] = keys;
  } else if (existingKeys !== undefined) {
    delete varGlyph.customData[METRICS_KEYS_KEY];
  }
}

export function formatMetricsKey(expression) {
  if (!expression) {
    return "";
  }
  return "=" + expression;
}

function makeNameValidator(metricProperty) {
  return (nameObject, name) =>
    nameObject[name] ||
    (SIDEBEARING_OPPOSITES[metricProperty] &&
      name.endsWith("!") &&
      nameObject[name.slice(0, -1)])
      ? 1
      : undefined;
}

// Parse an expression into its referenced glyph names, taking care of the
// sidebearing "!" suffix. Returns null if the expression is not parseable.
export function getMetricsKeyReferences(expression, metricProperty, glyphMap) {
  const normalized = normalizeMetricsExpression(expression, metricProperty);
  if (!normalized) {
    return [];
  }
  const { names, namespace } = nameCapture(glyphMap, makeNameValidator(metricProperty));
  const referenced = new Set();
  try {
    compute(normalized, undefined, namespace);
    for (const name of names) {
      referenced.add(name.endsWith("!") ? name.slice(0, -1) : name);
    }
  } catch (e) {
    // Not a valid expression; fall back to a token scan so we can still
    // report the dependency, and let evaluation surface the error.
    for (const match of normalized.matchAll(/[A-Za-z_][A-Za-z0-9_.]*!?/g)) {
      const name = match[0];
      referenced.add(name.endsWith("!") ? name.slice(0, -1) : name);
    }
  }
  return [...referenced];
}

function ensureFiniteNumber(value, fallback = 0) {
  if (isNaN(value) || Math.abs(value) === Infinity) {
    console.log("bad expression result: " + value + ", fall back to " + fallback);
    value = fallback;
  }
  return value;
}

// Evaluate a metrics expression for a set of target layers.
//
// locations maps layer names to design-space locations at which the
// referenced glyphs are instantiated. Returns a number, an object
// { error }, or an object { value, getValue(layerName) } in which
// value belongs to the first layer.
export async function evaluateMetricsExpression(
  fontController,
  expression,
  metricProperty,
  locations,
  layerOrder = null
) {
  const normalized = normalizeMetricsExpression(expression, metricProperty);
  if (!normalized) {
    return { error: "empty expression" };
  }

  const value = Number(normalized);
  if (!isNaN(value)) {
    return value;
  }

  const { names, namespace } = nameCapture(
    fontController.glyphMap,
    makeNameValidator(metricProperty)
  );

  try {
    compute(normalized, undefined, namespace);
  } catch (e) {
    return { error: e.message };
  }

  const layerNames = layerOrder || Object.keys(locations);
  if (!layerNames.length) {
    return { error: "no layers to evaluate for" };
  }

  const layerVariables = {};
  for (const name of names) {
    const referencedGlyphName = name.endsWith("!") ? name.slice(0, -1) : name;
    let referencedGlyph = null;
    try {
      referencedGlyph = await fontController.getGlyph(referencedGlyphName);
    } catch (e) {
      // fall through: reported below
    }
    if (!referencedGlyph) {
      return { error: "unknown glyph: " + referencedGlyphName };
    }
    for (const layerName of layerNames) {
      const location = locations[layerName];
      if (!location) {
        continue;
      }
      const instanceController = await referencedGlyph.instantiateController(
        location,
        layerName
      );
      if (!layerVariables[layerName]) {
        layerVariables[layerName] = {};
      }
      layerVariables[layerName][referencedGlyphName] =
        instanceController[metricProperty];
      if (name.endsWith("!") && SIDEBEARING_OPPOSITES[metricProperty]) {
        layerVariables[layerName][referencedGlyphName + "!"] =
          instanceController[SIDEBEARING_OPPOSITES[metricProperty]];
      }
    }
  }

  for (const layerName of layerNames) {
    try {
      compute(normalized, undefined, layerVariables[layerName]);
    } catch (e) {
      return { error: e.message };
    }
  }

  const mainLayerName = layerNames[0];
  return {
    getValue: (layerName) => {
      try {
        return ensureFiniteNumber(
          compute(normalized, undefined, layerVariables[layerName])
        );
      } catch (e) {
        console.error(e);
      }
      return 0;
    },
    value: ensureFiniteNumber(
      compute(normalized, undefined, layerVariables[mainLayerName])
    ),
  };
}

// Return the layers that carry data for the glyph, with their source
// locations. Inactive sources are skipped.
export function getActiveGlyphLayers(varGlyphController) {
  const glyph = varGlyphController.glyph;
  const seen = new Set();
  const layers = [];
  for (const [sourceIndex, source] of varGlyphController.sources.entries()) {
    if (source.inactive) {
      continue;
    }
    const layerName = source.layerName;
    if (!layerName || seen.has(layerName) || !glyph.layers[layerName]) {
      continue;
    }
    seen.add(layerName);
    layers.push({
      layerName,
      sourceIndex,
      location: varGlyphController.getSourceLocation(source),
    });
  }
  return layers;
}

// Collect the metrics keys of the given glyph names (or the whole font when
// glyphNames is null), together with a dependency order. Glyphs in a
// reference cycle are returned separately and not applied.
export async function collectMetricsKeys(fontController, glyphNames = null) {
  const allNames = glyphNames || Object.keys(fontController.glyphMap);
  const keysByGlyph = {};
  for (let i = 0; i < allNames.length; i += 100) {
    const chunk = allNames.slice(i, i + 100);
    const glyphs = await Promise.all(
      chunk.map((glyphName) => fontController.getGlyph(glyphName).catch(() => null))
    );
    for (let j = 0; j < chunk.length; j++) {
      const keys = getMetricsKeys(glyphs[j]?.glyph);
      if (Object.keys(keys).length) {
        keysByGlyph[chunk[j]] = keys;
      }
    }
  }

  const deps = new Map();
  for (const [glyphName, keys] of Object.entries(keysByGlyph)) {
    const glyphDeps = new Set();
    for (const [metricProperty, expression] of Object.entries(keys)) {
      if (expression === undefined) {
        continue;
      }
      for (const ref of getMetricsKeyReferences(
        expression,
        metricProperty,
        fontController.glyphMap
      )) {
        if (ref !== glyphName && keysByGlyph[ref]) {
          glyphDeps.add(ref);
        }
      }
    }
    deps.set(glyphName, glyphDeps);
  }

  // Kahn topological sort; anything left over is part of a cycle.
  const inDegree = new Map();
  const dependents = new Map();
  for (const [glyphName, glyphDeps] of deps) {
    inDegree.set(glyphName, glyphDeps.size);
    for (const dep of glyphDeps) {
      if (!dependents.has(dep)) {
        dependents.set(dep, []);
      }
      dependents.get(dep).push(glyphName);
    }
  }
  const queue = [...inDegree.entries()]
    .filter(([, degree]) => degree === 0)
    .map(([glyphName]) => glyphName);
  const order = [];
  while (queue.length) {
    const glyphName = queue.shift();
    order.push(glyphName);
    for (const dependent of dependents.get(glyphName) || []) {
      inDegree.set(dependent, inDegree.get(dependent) - 1);
      if (inDegree.get(dependent) === 0) {
        queue.push(dependent);
      }
    }
  }
  const cycles = [...inDegree.entries()]
    .filter(([, degree]) => degree > 0)
    .map(([glyphName]) => glyphName);

  return { keysByGlyph, order, cycles };
}

// Compute the new metric values for one glyph from its stored metrics keys.
// Returns { layerValues, layerControllers, errors } or null if the glyph has
// no keys.
export async function computeMetricsKeyValues(fontController, glyphName) {
  const varGlyphController = await fontController.getGlyph(glyphName);
  if (!varGlyphController) {
    return null;
  }
  const keys = getMetricsKeys(varGlyphController.glyph);
  const metricProperties = Object.keys(keys);
  if (!metricProperties.length) {
    return null;
  }

  const layers = getActiveGlyphLayers(varGlyphController);
  if (!layers.length) {
    return null;
  }
  const layerNames = layers.map((layer) => layer.layerName);
  const locations = Object.fromEntries(
    layers.map(({ layerName, location }) => [layerName, location])
  );

  const layerValues = Object.fromEntries(layerNames.map((name) => [name, {}]));
  const errors = [];

  for (const metricProperty of metricProperties) {
    const result = await evaluateMetricsExpression(
      fontController,
      keys[metricProperty],
      metricProperty,
      locations,
      layerNames
    );
    if (typeof result === "number") {
      for (const layerName of layerNames) {
        layerValues[layerName][metricProperty] = result;
      }
    } else if (result.error) {
      errors.push({
        metricProperty,
        expression: keys[metricProperty],
        error: result.error,
      });
    } else {
      for (const layerName of layerNames) {
        const newValue = result.getValue(layerName);
        if (!isNaN(newValue) && Math.abs(newValue) !== Infinity) {
          layerValues[layerName][metricProperty] = newValue;
        }
      }
    }
  }

  const layerControllers = {};
  for (const { layerName, sourceIndex } of layers) {
    layerControllers[layerName] = await varGlyphController.getLayerGlyphController(
      layerName,
      sourceIndex
    );
  }

  return { layerValues, layerControllers, errors };
}

// Compute the metric deltas that applying a glyph's metrics keys would cause.
// Returns { deltas, errors } or null if the glyph has no keys. Deltas are
// expressed relative to the glyph's current metrics, in the given layer order.
export async function computeMetricsKeyDeltas(fontController, glyphName) {
  const result = await computeMetricsKeyValues(fontController, glyphName);
  if (!result) {
    return null;
  }
  const deltas = {};
  for (const [layerName, layerValues] of Object.entries(result.layerValues)) {
    const layerController = result.layerControllers[layerName];
    if (!layerController) {
      continue;
    }
    const currentLeft = layerController.leftMargin;
    const currentRight = layerController.rightMargin;
    const delta = {};
    if (
      layerValues.leftMargin != null &&
      currentLeft != null &&
      Math.abs(layerValues.leftMargin - currentLeft) > 1e-6
    ) {
      delta.leftMarginDelta = layerValues.leftMargin - currentLeft;
      delta.leftMargin = layerValues.leftMargin;
    }
    if (
      layerValues.rightMargin != null &&
      currentRight != null &&
      Math.abs(layerValues.rightMargin - currentRight) > 1e-6
    ) {
      delta.rightMarginDelta = layerValues.rightMargin - currentRight;
      delta.rightMargin = layerValues.rightMargin;
    }
    if (
      layerValues.xAdvance != null &&
      Math.abs(layerValues.xAdvance - layerController.xAdvance) > 1e-6
    ) {
      delta.xAdvance = Math.max(0, layerValues.xAdvance);
    }
    if (Object.keys(delta).length) {
      deltas[layerName] = delta;
    }
  }
  return { deltas, errors: result.errors };
}

// Apply precomputed deltas to a layer glyph. Mutates layerGlyph.
export function applyMetricsKeyDelta(layerGlyph, delta) {
  if (delta.leftMarginDelta) {
    layerGlyph.move(delta.leftMarginDelta, 0);
    layerGlyph.xAdvance += delta.leftMarginDelta;
  }
  if (delta.rightMarginDelta) {
    layerGlyph.xAdvance += delta.rightMarginDelta;
  }
  if (delta.xAdvance != null) {
    layerGlyph.xAdvance = delta.xAdvance;
  }
}

// Compute the updates for the given glyphs (or the whole font when glyphNames
// is null). Returns { updates, errors, cycles } where updates maps glyph names
// to { layerName: delta } ready for applyMetricsKeyDelta.
export async function collectMetricsKeyUpdates(fontController, glyphNames = null) {
  const { order, cycles } = await collectMetricsKeys(fontController, glyphNames);
  const targetSet = glyphNames ? new Set(glyphNames) : null;
  const updates = {};
  const errors = [];

  for (const glyphName of order) {
    if (targetSet && !targetSet.has(glyphName)) {
      continue;
    }
    const result = await computeMetricsKeyDeltas(fontController, glyphName);
    if (!result) {
      continue;
    }
    for (const error of result.errors) {
      errors.push({ glyphName, ...error });
    }
    if (Object.keys(result.deltas).length) {
      updates[glyphName] = result.deltas;
    }
  }
  return { updates, errors, cycles };
}
