import { translate } from "./texts.js";
// checks.js — what the path can tell from the font itself.
//
// Every check takes a snapshot (see snapshot.js) and answers with a status:
//
//   pass  it is there, or it is right
//   todo  something is missing; the stage is not finished yet
//   look  worth a look. Type design has few hard rules, so anything that may
//         be a decision is a "look" and never holds the learner back.

const pass = (message) => ({ status: "pass", message });
const todo = (message) => ({ status: "todo", message });
const look = (message) => ({ status: "look", message });

const list = (items, limit = 12) =>
  items.slice(0, limit).join(" ") +
  (items.length > limit ? translate(" and %0 more", items.length - limit) : "");

const plural = (count, word) =>
  translate(count === 1 ? `%0 ${word}` : `%0 ${word}s`, count);

const chars = (check) => [...new Set(check.chars)];

const drawnGlyphs = (check, font) =>
  chars(check)
    .map((char) => [char, font.chars[char]])
    .filter(([, glyph]) => glyph?.drawn);

const round = (value) => Math.round(value);

const CHECKS = {
  drawn(check, font) {
    const missing = chars(check).filter((char) => !font.chars[char]?.drawn);
    const total = chars(check).length;
    return missing.length
      ? todo(
          translate(
            "%0 of %1 drawn. Still to do: %2",
            total - missing.length,
            total,
            list(missing)
          )
        )
      : pass(translate("All %0 drawn.", total));
  },

  image(check, font) {
    const found = chars(check).filter((char) => font.chars[char]?.hasImage);
    return found.length
      ? pass(translate("Sketch placed behind: %0", list(found)))
      : todo(translate("No sketch is placed behind these letters yet."));
  },

  metrics(check, font) {
    const names = ["descender", "baseline", "xHeight", "capHeight", "ascender"];
    const m = { baseline: 0, ...font.metrics };
    const missing = names.filter((name) => !Number.isFinite(m[name]));
    if (missing.length) return todo(translate("Not set: %0", missing.join(", ")));
    if (!(m.descender < m.baseline && m.baseline < m.xHeight)) {
      return todo(
        translate("The descender should be below the baseline, and the x-height above.")
      );
    }
    if (!(m.xHeight < m.capHeight && m.xHeight < m.ascender)) {
      return todo(
        translate("The x-height should be below the cap height and the ascender.")
      );
    }
    const ratio = round((m.xHeight / m.capHeight) * 100);
    return pass(translate("In order. The x-height is %0% of the cap height.", ratio));
  },

  closed(check, font) {
    const drawn = drawnGlyphs(check, font);
    if (!drawn.length) return todo(translate("Nothing drawn to check yet."));
    const open = drawn.filter(([, glyph]) => glyph.openContours).map(([char]) => char);
    return open.length
      ? todo(translate("Open outlines will not fill. Close them in: %0", list(open)))
      : pass(translate("Every outline is closed."));
  },

  extremes(check, font) {
    const drawn = drawnGlyphs(check, font);
    if (!drawn.length) return todo(translate("Nothing drawn to check yet."));
    const bad = drawn.filter(([, g]) => g.missingExtremes).map(([char]) => char);
    return bad.length
      ? look(
          translate(
            "A curve bulges past its last point. Add an extreme point in: %0",
            list(bad)
          )
        )
      : pass(translate("The outermost curves have points at their extremes."));
  },

  overshoot(check, font) {
    const top = font.metrics[check.line];
    const drawn = drawnGlyphs(check, font);
    if (!drawn.length || !Number.isFinite(top))
      return todo(translate("Nothing drawn to check yet."));
    const flat = drawn
      .filter(([, g]) => g.yMin > -1 || g.yMax < top + 1)
      .map(([char]) => char);
    return flat.length
      ? look(
          translate(
            "No overshoot at top and bottom, so these may look small: %0",
            list(flat)
          )
        )
      : pass(translate("Round letters pass the lines a little, top and bottom."));
  },

  sidebearings(check, font) {
    const drawn = drawnGlyphs(check, font);
    if (!drawn.length) return todo(translate("Nothing drawn to check yet."));
    const unset = drawn
      .filter(([, g]) => round(g.lsb) === 0 && round(g.rsb) === 0)
      .map(([char]) => char);
    return unset.length
      ? todo(translate("No space on either side yet: %0", list(unset)))
      : pass(translate("Every drawn letter has space around it."));
  },

  roundTighter(check, font) {
    const straight = font.chars[check.straight];
    const curved = font.chars[check.round];
    if (!straight?.drawn || !curved?.drawn) {
      return todo(translate("Draw %0 and %1 first.", check.straight, check.round));
    }
    const [s, r] = [round(straight.lsb), round(curved.lsb)];
    return r < s
      ? pass(
          translate(
            "%0 has %1 on the left, %2 has %3.",
            check.straight,
            s,
            check.round,
            r
          )
        )
      : look(
          translate(
            "%0 has %1 on the left and %2 has %3. Round sides usually need less space than straight ones.",
            check.round,
            r,
            check.straight,
            s
          )
        );
  },

  symmetric(check, font) {
    const drawn = drawnGlyphs(check, font);
    if (!drawn.length) return todo(translate("Nothing drawn to check yet."));
    const uneven = drawn
      .filter(([, g]) => Math.abs(g.lsb - g.rsb) > font.upm * 0.01)
      .map(([char, g]) => `${char} (${round(g.lsb)} / ${round(g.rsb)})`);
    return uneven.length
      ? look(translate("The two sides differ: %0", list(uneven)))
      : pass(translate("The same space on both sides."));
  },

  kerning(check, font) {
    if (font.kerningPairs === null) {
      return look(translate("The kerning of this file could not be read here."));
    }
    return font.kerningPairs >= check.min
      ? pass(`${plural(font.kerningPairs, "kerning pair")}.`)
      : todo(translate("No kerning yet."));
  },

  info(check, font) {
    const missing = Object.entries(check.fields)
      .filter(([key]) => {
        const value = font.info[key];
        return value === undefined || value === null || value === "";
      })
      .map(([, label]) => label);
    return missing.length
      ? todo(translate("Empty: %0", missing.join(", ")))
      : pass(translate("Filled in."));
  },

  sources(check, font) {
    return font.sourceCount >= check.min
      ? pass(plural(font.sourceCount, "source"))
      : todo(
          translate("%0; this needs %1.", plural(font.sourceCount, "source"), check.min)
        );
  },

  compatible(check, font) {
    const drawn = drawnGlyphs(check, font);
    const single = drawn.filter(([, g]) => g.drawnSources < 2).map(([char]) => char);
    if (!drawn.length || single.length) {
      return todo(
        translate(
          "Not drawn in a second source yet: %0",
          list(single) || translate("any letter")
        )
      );
    }
    const bad = drawn.filter(([, g]) => !g.compatible).map(([char]) => char);
    return bad.length
      ? todo(translate("The outlines do not match between sources: %0", list(bad)))
      : pass(translate("The outlines match, so the weights between them will work."));
  },
};

export const CHECK_TYPES = Object.freeze(Object.keys(CHECKS));

export function runChecks(stage, font) {
  return (stage.checks || []).map((check) => ({
    label: check.label,
    ...CHECKS[check.type](check, font),
  }));
}

/** The characters the checks of a stage look at. */
export function charsForStage(stage) {
  const found = new Set();
  for (const check of stage.checks || []) {
    for (const char of (check.chars || "") +
      (check.straight || "") +
      (check.round || "")) {
      found.add(char);
    }
  }
  return [...found];
}
