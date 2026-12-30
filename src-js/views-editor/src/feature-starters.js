// Make a first version of a glyph that a feature needs, from glyphs that are there.
// It works right away, and is meant to be drawn over.

import { VariableGlyph } from "@fontra/core/var-glyph.js";
import { VarPackedPath } from "@fontra/core/var-path.js";
import { Transform } from "@fontra/core/transform.js";

const FIGURES = "zero one two three four five six seven eight nine".split(" ");

// kind -> function of what is known about one master, that returns
// { scale, y, width, narrower }
const STARTERS = {
  copy: () => ({}),
  // The figures of a fraction reach over and under the bar
  bar: () => ({ narrower: 0.6 }),
  join: () => ({}),
  // As tall as the lowercase, and a little more
  smallcap: ({ capHeight, xHeight }) => ({
    scale: Math.min(1, (xHeight * 1.05) / capHeight),
  }),
  raise: ({ capHeight, xHeight }) => ({ y: Math.round((capHeight - xHeight) / 2) }),
  tabular: ({ figureWidth }) => ({ width: figureWidth }),
  numerator: ({ capHeight }) => ({ scale: 0.6, y: Math.round(capHeight * 0.4) }),
  denominator: () => ({ scale: 0.6 }),
  superior: ({ capHeight }) => ({ scale: 0.6, y: Math.round(capHeight * 0.45) }),
  inferior: ({ capHeight }) => ({ scale: 0.6, y: Math.round(capHeight * -0.15) }),
};

export const canStart = ({ starter }) => !!starter && starter.kind in STARTERS;

// `parts` are glyph names: one, or the letters of a ligature. The new glyph gets the
// masters of the first one, and an outline of its own in each of them.
export async function makeStarterGlyph(fontController, glyphName, starter, parts) {
  if (fontController.hasGlyph(glyphName)) {
    return false;
  }
  const names = starter.kind === "join" ? parts : [starter.base ?? parts[0]];
  const first = await fontController.getGlyph(names[0]);
  const sources = first.sources.filter((source) => !source.inactive);
  const layers = {};
  const newSources = [];

  for (const source of sources) {
    const location = first.getDenseSourceLocationForSource(source);
    const { fontLocation } = first.splitLocation(location);
    if (newSources.length && !isAtGlyphDefault(first, location)) {
      continue; // A master of an axis that only that glyph has
    }
    const transform = STARTERS[starter.kind](
      await getMeasures(fontController, starter.kind, fontLocation, source)
    );
    layers[source.layerName] = {
      glyph: await drawParts(fontController, names, fontLocation, transform),
    };
    newSources.push({
      name: source.name,
      layerName: source.layerName,
      location: filterLocation(source.location, first.glyphAxisNames),
      locationBase: source.locationBase,
    });
  }

  const glyph = VariableGlyph.fromObject({
    name: glyphName,
    sources: newSources,
    layers,
  });
  const { codePoint = null } = starter;
  await fontController.newGlyph(
    glyphName,
    codePoint in fontController.characterMap ? null : codePoint,
    glyph,
    null,
    `make glyph "${glyphName}"`
  );
  return true;
}

const filterLocation = (location, withoutNames) =>
  Object.fromEntries(
    Object.entries(location ?? {}).filter(([name]) => !withoutNames.has(name))
  );

const isAtGlyphDefault = (glyph, location) =>
  glyph.axes.every((axis) => location[axis.name] === axis.defaultValue);

async function drawParts(fontController, names, location, transform) {
  const { scale = 1, y = 0, narrower } = transform;
  let { width } = transform;
  const path = new VarPackedPath();
  let xAdvance = 0;
  for (const name of names) {
    const part = await fontController.getGlyphInstance(name, location);
    const partWidth = Math.round(part.xAdvance * scale);
    width ??= narrower && Math.round(partWidth * narrower);
    const x =
      xAdvance + (width === undefined ? 0 : Math.round((width - partWidth) / 2));
    path.appendPath(
      part.flattenedPath
        .transformed(new Transform().translate(x, y).scale(scale))
        .roundCoordinates()
    );
    xAdvance += partWidth;
  }
  return { xAdvance: width ?? xAdvance, path };
}

async function getMeasures(fontController, kind, location, source) {
  const upm = fontController.unitsPerEm || 1000;
  const metrics =
    fontController.sources[
      source.locationBase ?? fontController.defaultSourceIdentifier
    ]?.lineMetricsHorizontalLayout ?? {};
  const top = async (glyphName) =>
    fontController.hasGlyph(glyphName)
      ? (await fontController.getGlyphInstance(glyphName, location))?.controlBounds
          ?.yMax
      : undefined;
  const measures = {
    // What is drawn says more than what is written down
    capHeight: (await top("H")) || metrics.capHeight?.value || upm * 0.7,
    xHeight: (await top("x")) || metrics.xHeight?.value || upm * 0.5,
  };
  if (kind === "tabular") {
    const widths = await Promise.all(
      FIGURES.filter((name) => fontController.hasGlyph(name)).map(
        async (name) => (await fontController.getGlyphInstance(name, location)).xAdvance
      )
    );
    measures.figureWidth = Math.round(Math.max(...widths));
  }
  return measures;
}
