import { translate } from "./texts.js";
// font-check.js — what the open font says about its adjustable parts. Works on
// plain glyph data and never changes it.
//
// A "part" is a glyph with axes of its own. A "letter" here is any glyph that
// uses a part as a component.

export const isPart = (glyph) => !!glyph?.axes?.length;

const activeSources = (glyph) =>
  (glyph.sources || []).filter((source) => !source.inactive);

const layerGlyph = (glyph, source) => glyph.layers?.[source.layerName]?.glyph;

export function componentsOf(glyph) {
  return activeSources(glyph).flatMap(
    (source) => layerGlyph(glyph, source)?.components || []
  );
}

// Two drawings interpolate when they have the same contours, the same kinds of
// points in the same order, and the same components.
function structure(drawing) {
  const { path, components = [] } = drawing;
  return JSON.stringify([
    (path?.contourInfo || []).map((c) => [c.endPoint, !!c.isClosed]),
    // The low bits say on-curve or off-curve; a smooth flag does not matter.
    Array.from(path?.pointTypes || [], (type) => type & 0x07),
    components.map((component) => component.name),
  ]);
}

const list = (names) => names.join(", ");
const number = (value) => String(Math.round(value * 100) / 100);

/** Remarks about one glyph: [{ level: "problem" | "look", text }]. */
export function checkSources(glyph) {
  const sources = activeSources(glyph).filter((source) => layerGlyph(glyph, source));
  const [first, ...others] = sources;
  if (!first) return [];
  const expected = structure(layerGlyph(glyph, first));
  const odd = others.filter(
    (source) => structure(layerGlyph(glyph, source)) !== expected
  );
  return odd.length
    ? [
        {
          level: "problem",
          text: translate(
            "These sources do not have the same points or components as the first one: %0. The glyph cannot change smoothly until they match.",
            list(odd.map((source) => source.name || source.layerName))
          ),
        },
      ]
    : [];
}

export function checkPart(glyph) {
  const remarks = checkSources(glyph);
  const sources = activeSources(glyph);
  const idle = glyph.axes.filter(
    (axis) =>
      !sources.some((source) => {
        const value = source.location?.[axis.name];
        return value !== undefined && value !== axis.defaultValue;
      })
  );
  if (idle.length) {
    remarks.push({
      level: "problem",
      text: translate(
        "No source for %0 yet, so moving that slider does nothing. Add a source at the far end of the axis.",
        list(idle.map((axis) => axis.name))
      ),
    });
  }
  return remarks;
}

/** `parts` maps a name to its glyph, or to null when the font lacks it. */
export function checkLetter(glyph, parts, fontAxisNames = []) {
  const remarks = checkSources(glyph);
  const say = (level, text) => {
    if (!remarks.some((remark) => remark.text === text)) remarks.push({ level, text });
  };
  for (const component of componentsOf(glyph)) {
    const part = parts[component.name];
    if (part === null) {
      say(
        "problem",
        translate("It uses %0, which is not in the font.", component.name)
      );
    }
    if (!isPart(part)) continue;
    const axes = new Map(part.axes.map((axis) => [axis.name, axis]));
    const values = Object.entries(component.location || {});
    for (const [name, value] of values) {
      const axis = axes.get(name);
      if (!axis) {
        if (!fontAxisNames.includes(name)) {
          say(
            "look",
            translate("It sets %0, but %1 has no such axis now.", name, component.name)
          );
        }
      } else if (value < axis.minValue || value > axis.maxValue) {
        say(
          "look",
          translate(
            "%0 is set to %1, and %2 only goes from %3 to %4.",
            name,
            number(value),
            component.name,
            number(axis.minValue),
            number(axis.maxValue)
          )
        );
      }
    }
    if (!values.some(([name, value]) => axes.get(name)?.defaultValue !== value)) {
      say(
        "look",
        translate(
          "One %0 still has all its default values. That is fine if you meant it.",
          component.name
        )
      );
    }
  }
  return remarks;
}
