// snapshot.js — read the facts the checks need out of the open font.
//
// Reading only: nothing in this plug-in changes the font.

export function characterToGlyphName(glyphMap) {
  const names = new Map();
  for (const [glyphName, codePoints] of Object.entries(glyphMap || {})) {
    for (const codePoint of codePoints || []) {
      if (!names.has(codePoint)) names.set(codePoint, glyphName);
    }
  }
  return names;
}

const isDrawn = (glyph) =>
  !!(glyph?.path?.pointTypes?.length || glyph?.components?.length);

// Two outlines interpolate when they have the same contours, the same kinds
// of points in the same order, and the same components.
function structure(glyph) {
  return JSON.stringify([
    glyph.path.contourInfo.map((contour) => [contour.endPoint, contour.isClosed]),
    // The low bits say on-curve or off-curve; a smooth flag does not matter.
    Array.from(glyph.path.pointTypes, (type) => type & 0x07),
    glyph.components.map((component) => component.name),
  ]);
}

// The bounds of the outline follow the curves. If they go past the on-curve
// points, the outermost point of some curve has no point on it.
export function missesExtremes(path, bounds) {
  if (!path?.pointTypes?.length || !bounds) return false;
  let [xMin, yMin, xMax, yMax] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const point of path.iterPoints()) {
    // Quadratic outlines imply on-curve points, so they cannot be judged so.
    if (point.type === "quad") return false;
    if (point.type) continue;
    xMin = Math.min(xMin, point.x);
    yMin = Math.min(yMin, point.y);
    xMax = Math.max(xMax, point.x);
    yMax = Math.max(yMax, point.y);
  }
  return (
    bounds.xMin < xMin - 1 ||
    bounds.yMin < yMin - 1 ||
    bounds.xMax > xMax + 1 ||
    bounds.yMax > yMax + 1
  );
}

async function readGlyph(fontController, glyphName) {
  const variable = await fontController.getGlyph(glyphName);
  const instance = await fontController.getGlyphInstance(glyphName, {});
  if (!variable || !instance) return null;

  const layers = Object.values(variable.layers || {});
  const sourceGlyphs = (variable.sources || [])
    .filter((source) => !source.inactive)
    .map((source) => variable.layers[source.layerName]?.glyph)
    .filter(isDrawn);
  const bounds = instance.bounds;
  const path = instance.path;
  const drawn = !!bounds && isDrawn(instance.instance ?? instance);

  return {
    name: glyphName,
    drawn,
    lsb: instance.leftMargin ?? 0,
    rsb: instance.rightMargin ?? 0,
    yMin: bounds?.yMin ?? 0,
    yMax: bounds?.yMax ?? 0,
    openContours: (path?.contourInfo || []).filter((c) => !c.isClosed).length,
    missingExtremes: !instance.components?.length && missesExtremes(path, bounds),
    hasImage: layers.some((layer) => layer.glyph?.backgroundImage),
    drawnSources: sourceGlyphs.length,
    compatible: new Set(sourceGlyphs.map(structure)).size <= 1,
  };
}

function countKerningPairs(kerning) {
  let count = 0;
  for (const rights of Object.values(kerning?.kern?.values || {})) {
    for (const values of Object.values(rights)) {
      if (values.some((value) => value)) count++;
    }
  }
  return count;
}

export async function takeSnapshot(fontController, characters) {
  const names = characterToGlyphName(fontController.glyphMap);
  const wanted = characters
    .map((char) => [char, names.get(char.codePointAt(0))])
    .filter(([, name]) => name);

  // One request for all of them, rather than one for each.
  await fontController.loadGlyphs?.(wanted.map(([, name]) => name));
  const glyphs = await Promise.all(
    wanted.map(async ([char, name]) => [char, await readGlyph(fontController, name)])
  );
  const [info, kerning] = await Promise.all([
    fontController.getFontInfo(),
    fontController.getKerning(),
  ]);

  const sources = fontController.sources || {};
  const main =
    sources[fontController.defaultSourceIdentifier] || Object.values(sources)[0];
  const metrics = Object.fromEntries(
    Object.entries(main?.lineMetricsHorizontalLayout || {}).map(([name, metric]) => [
      name,
      metric.value,
    ])
  );

  return {
    upm: fontController.unitsPerEm || 1000,
    metrics,
    info: info || {},
    kerningPairs: countKerningPairs(kerning),
    sourceCount: Object.values(sources).filter((source) => !source.isSparse).length,
    chars: Object.fromEntries(glyphs),
  };
}
