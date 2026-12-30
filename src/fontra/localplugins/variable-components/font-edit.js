// font-edit.js — the only place that changes the open font. It adds new
// glyphs for practice. It never replaces a glyph that exists.

import { letterGlyph, strokeGlyph } from "./stroke.js";
import { translate } from "./texts.js";

export const STROKE_NAME = "_vc.stroke";
export const letterName = (letter) => `_vc.${letter}`;

const fingerprint = (glyph) =>
  JSON.stringify([glyph.axes, glyph.sources, glyph.layers]);

/**
 * Add the practice stroke, and a letter built from it when one is given as
 * { name, letter }. Resolves to { added, existing, records }.
 */
export async function addPractice(fontController, letter = null) {
  await fontController.ensureInitialized;
  const options = {
    scale: (fontController.unitsPerEm || 1000) / 1000,
    sourceIdentifier: fontController.defaultSourceIdentifier || null,
  };
  const wanted = [strokeGlyph(STROKE_NAME, options)];
  if (letter) {
    wanted.push(
      letterGlyph(letterName(letter.name), letter.letter, STROKE_NAME, options)
    );
  }
  const result = { added: [], existing: [], records: [] };
  for (const glyph of wanted) {
    if (fontController.hasGlyph(glyph.name)) {
      result.existing.push(glyph.name);
      continue;
    }
    await fontController.newGlyph(
      glyph.name,
      null,
      glyph,
      null,
      translate('add practice glyph "%0"', glyph.name)
    );
    const { glyph: made } = await fontController.getGlyph(glyph.name);
    result.added.push(glyph.name);
    result.records.push({ name: glyph.name, fingerprint: fingerprint(made) });
  }
  return result;
}

/**
 * Take practice glyphs out again, but only those nobody has worked on or used
 * since. Resolves to { removed, kept }.
 */
export async function removePractice(fontController, records) {
  const result = { removed: [], kept: [] };
  // The letter goes first, because it uses the stroke.
  for (const { name, fingerprint: before } of [...records].reverse()) {
    if (!fontController.hasGlyph(name)) continue;
    const { glyph } = await fontController.getGlyph(name);
    const users = await fontController.findGlyphsThatUseGlyph(name);
    if (fingerprint(glyph) !== before || users.length) {
      result.kept.push(name);
      continue;
    }
    await fontController.deleteGlyph(
      name,
      translate('remove practice glyph "%0"', name)
    );
    result.removed.push(name);
  }
  return result;
}
