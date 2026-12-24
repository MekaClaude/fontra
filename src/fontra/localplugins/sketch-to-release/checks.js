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
  (items.length > limit ? ` and ${items.length - limit} more` : "");

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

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
          `${total - missing.length} of ${total} drawn. Still to do: ${list(missing)}`
        )
      : pass(`All ${total} drawn.`);
  },

  image(check, font) {
    const found = chars(check).filter((char) => font.chars[char]?.hasImage);
    return found.length
      ? pass(`Sketch placed behind: ${list(found)}`)
      : todo("No sketch is placed behind these letters yet.");
  },

  metrics(check, font) {
    const names = ["descender", "baseline", "xHeight", "capHeight", "ascender"];
    const m = { baseline: 0, ...font.metrics };
    const missing = names.filter((name) => !Number.isFinite(m[name]));
    if (missing.length) return todo(`Not set: ${missing.join(", ")}`);
    if (!(m.descender < m.baseline && m.baseline < m.xHeight)) {
      return todo(
        "The descender should be below the baseline, and the x-height above."
      );
    }
    if (!(m.xHeight < m.capHeight && m.xHeight < m.ascender)) {
      return todo("The x-height should be below the cap height and the ascender.");
    }
    const ratio = round((m.xHeight / m.capHeight) * 100);
    return pass(`In order. The x-height is ${ratio}% of the cap height.`);
  },

  closed(check, font) {
    const drawn = drawnGlyphs(check, font);
    if (!drawn.length) return todo("Nothing drawn to check yet.");
    const open = drawn.filter(([, glyph]) => glyph.openContours).map(([char]) => char);
    return open.length
      ? todo(`Open outlines will not fill. Close them in: ${list(open)}`)
      : pass("Every outline is closed.");
  },

  extremes(check, font) {
    const drawn = drawnGlyphs(check, font);
    if (!drawn.length) return todo("Nothing drawn to check yet.");
    const bad = drawn.filter(([, g]) => g.missingExtremes).map(([char]) => char);
    return bad.length
      ? look(
          `A curve bulges past its last point. Add an extreme point in: ${list(bad)}`
        )
      : pass("The outermost curves have points at their extremes.");
  },

  overshoot(check, font) {
    const top = font.metrics[check.line];
    const drawn = drawnGlyphs(check, font);
    if (!drawn.length || !Number.isFinite(top))
      return todo("Nothing drawn to check yet.");
    const flat = drawn
      .filter(([, g]) => g.yMin > -1 || g.yMax < top + 1)
      .map(([char]) => char);
    return flat.length
      ? look(`No overshoot at top and bottom, so these may look small: ${list(flat)}`)
      : pass("Round letters pass the lines a little, top and bottom.");
  },

  sidebearings(check, font) {
    const drawn = drawnGlyphs(check, font);
    if (!drawn.length) return todo("Nothing drawn to check yet.");
    const unset = drawn
      .filter(([, g]) => round(g.lsb) === 0 && round(g.rsb) === 0)
      .map(([char]) => char);
    return unset.length
      ? todo(`No space on either side yet: ${list(unset)}`)
      : pass("Every drawn letter has space around it.");
  },

  roundTighter(check, font) {
    const straight = font.chars[check.straight];
    const curved = font.chars[check.round];
    if (!straight?.drawn || !curved?.drawn) {
      return todo(`Draw ${check.straight} and ${check.round} first.`);
    }
    const [s, r] = [round(straight.lsb), round(curved.lsb)];
    return r < s
      ? pass(`${check.straight} has ${s} on the left, ${check.round} has ${r}.`)
      : look(
          `${check.round} has ${r} on the left and ${check.straight} has ${s}. ` +
            "Round sides usually need less space than straight ones."
        );
  },

  symmetric(check, font) {
    const drawn = drawnGlyphs(check, font);
    if (!drawn.length) return todo("Nothing drawn to check yet.");
    const uneven = drawn
      .filter(([, g]) => Math.abs(g.lsb - g.rsb) > font.upm * 0.01)
      .map(([char, g]) => `${char} (${round(g.lsb)} / ${round(g.rsb)})`);
    return uneven.length
      ? look(`The two sides differ: ${list(uneven)}`)
      : pass("The same space on both sides.");
  },

  kerning(check, font) {
    if (font.kerningPairs === null) {
      return look("The kerning of this file could not be read here.");
    }
    return font.kerningPairs >= check.min
      ? pass(`${plural(font.kerningPairs, "kerning pair")}.`)
      : todo("No kerning yet.");
  },

  info(check, font) {
    const missing = Object.entries(check.fields)
      .filter(([key]) => {
        const value = font.info[key];
        return value === undefined || value === null || value === "";
      })
      .map(([, label]) => label);
    return missing.length ? todo(`Empty: ${missing.join(", ")}`) : pass("Filled in.");
  },

  sources(check, font) {
    return font.sourceCount >= check.min
      ? pass(plural(font.sourceCount, "source"))
      : todo(`${plural(font.sourceCount, "source")}; this needs ${check.min}.`);
  },

  compatible(check, font) {
    const drawn = drawnGlyphs(check, font);
    const single = drawn.filter(([, g]) => g.drawnSources < 2).map(([char]) => char);
    if (!drawn.length || single.length) {
      return todo(`Not drawn in a second source yet: ${list(single) || "any letter"}`);
    }
    const bad = drawn.filter(([, g]) => !g.compatible).map(([char]) => char);
    return bad.length
      ? todo(`The outlines do not match between sources: ${list(bad)}`)
      : pass("The outlines match, so the weights between them will work.");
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
