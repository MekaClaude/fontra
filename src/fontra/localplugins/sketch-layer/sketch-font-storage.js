// Keeps the sketches in the font, so that they go wherever the font goes.
//
// The sketch of a glyph is in the custom data of that glyph. People also sketch letters
// that the font doesn't have yet: those sketches are in the custom data of the font,
// until the sketch is changed after the glyph was made.
//
// sketch-store.js has the sketches in memory. This module fills it with what is in the
// font, and writes the glyphs that were changed. No DOM in here.

import {
  STORAGE_KEY_PREFIX,
  changedGlyphsFor,
  listStoredProjects,
  loadProject,
  packSketch,
  setLoadedStrokes,
  strokesFor,
  strokesNotIn,
  unpackSketch,
} from "./sketch-store.js";

export const GLYPH_KEY = "fontra.sketch";
export const FONT_KEY = "fontra.sketches"; // of glyphs that don't exist yet

// Says that the sketches this computer had for a font were copied into it. The key ends
// with the project, so "Duplicate font" copies it with the other data of the project.
export const MOVED_KEY_PREFIX = "fontra.sketchesInFont.";

// A message to the server can't be larger than 32 MB
const MAX_SKETCH_SIZE = 8_000_000;

const LOAD_BATCH_SIZE = 20;

// The font may have been read-only for a while, after its sketches were moved in: then
// there are new ones on this computer.
const localSketchesState = (projectId) =>
  `moved ${(localStorage.getItem(STORAGE_KEY_PREFIX + projectId) ?? "").length}`;

const isMovedIn = (projectId) =>
  localStorage.getItem(MOVED_KEY_PREFIX + projectId) === localSketchesState(projectId);

export class SketchFontStorage {
  constructor(fontController, projectId) {
    this.fontController = fontController;
    this.projectId = projectId;
    this.changed = changedGlyphsFor(projectId);
    this.seen = new Map(); // glyph name -> what the font has
  }

  get canSave() {
    return !!this.fontController.canStoreCustomData;
  }

  _getUnplaced(glyphName) {
    return this.fontController.customData?.[FONT_KEY]?.glyphs?.[glyphName];
  }

  /**
   * Take over the sketch from the font, if it is another one than before. This is called
   * for each glyph that is about to be drawn, so it is quick if nothing changed.
   */
  resolve(glyphName, glyphCustomData) {
    if (this.changed.has(glyphName) && this.canSave) {
      return false; // Ours is newer, and about to be written
    }
    const inGlyph = glyphCustomData?.[GLYPH_KEY];
    const unplaced = this._getUnplaced(glyphName);
    const seen = this.seen.get(glyphName);
    if (
      seen
        ? seen.inGlyph === inGlyph && seen.unplaced === unplaced
        : !inGlyph && !unplaced
    ) {
      return false;
    }
    let strokes = this._see(glyphName, inGlyph, unplaced);
    if (!this.canSave) {
      // What is drawn on a font that can't be changed is on this computer
      const local = strokesFor(this.projectId, glyphName);
      strokes = [...strokes, ...strokesNotIn(local, strokes)];
    }
    return setLoadedStrokes(this.projectId, glyphName, strokes);
  }

  _see(glyphName, inGlyph, unplaced) {
    const strokes = [...unpackSketch(unplaced), ...unpackSketch(inGlyph)];
    this.seen.set(glyphName, { inGlyph, unplaced, strokes });
    return strokes;
  }

  /** Make sure that the sketches of these glyphs (default: all) are in memory. */
  async load(glyphNames = null) {
    const { glyphMap, font, customData } = this.fontController;
    const names = glyphNames ?? [
      ...new Set([
        ...Object.keys(glyphMap),
        ...Object.keys(customData?.[FONT_KEY]?.glyphs ?? {}),
      ]),
    ];
    for (let i = 0; i < names.length; i += LOAD_BATCH_SIZE) {
      await Promise.all(
        names.slice(i, i + LOAD_BATCH_SIZE).map(async (glyphName) => {
          // Not with fontController.getGlyph(): with all glyphs, that would push the ones
          // on the canvas out of its cache
          const glyph = glyphMap[glyphName] ? await font.getGlyph(glyphName) : null;
          this.resolve(glyphName, glyph?.customData);
        })
      );
    }
  }

  /** Write everything that changed. Throws if that isn't possible. */
  async save() {
    // One at a time: what is being written now may be older than what we have
    const previous = this._saving;
    const saving = (async () => {
      await previous?.catch(() => {});
      while (this.changed.size) {
        const [glyphName] = this.changed;
        this.changed.delete(glyphName);
        try {
          await this._write(glyphName);
        } catch (error) {
          this.changed.add(glyphName);
          throw error;
        }
      }
    })();
    this._saving = saving;
    await saving;
  }

  async _write(glyphName) {
    const { fontController } = this;
    const glyph = fontController.glyphMap[glyphName]
      ? (await fontController.getGlyph(glyphName))?.glyph
      : null;

    const seen = this.seen.get(glyphName);
    const inFont = this._see(
      glyphName,
      glyph?.customData[GLYPH_KEY],
      this._getUnplaced(glyphName)
    );
    // The font can have changes we haven't seen, from another window or a program: keep
    // what was added there, and don't bring back what was removed there.
    const before = seen?.strokes ?? [];
    const removed = strokesNotIn(before, inFont);
    const added = strokesNotIn(inFont, before);
    let strokes = strokesFor(this.projectId, glyphName);
    if (removed.length || added.length) {
      strokes = strokesNotIn(strokes, removed);
      strokes = [...strokes, ...strokesNotIn(added, strokes)];
      setLoadedStrokes(this.projectId, glyphName, strokes);
    }

    const sketch = strokes.length ? packSketch(strokes) : {};
    if (JSON.stringify(sketch).length > MAX_SKETCH_SIZE) {
      throw new Error(`the sketch on "${glyphName}" is too big`);
    }
    if (glyph) {
      await fontController.editGlyphCustomDataItem(
        glyphName,
        GLYPH_KEY,
        () => sketch,
        "sketch",
        this
      );
    }
    if (!glyph || this._getUnplaced(glyphName)) {
      await fontController.editCustomDataItem(
        FONT_KEY,
        (data) => {
          const glyphs = { ...data.glyphs };
          delete glyphs[glyphName];
          if (!glyph && strokes.length) {
            glyphs[glyphName] = sketch;
          }
          return Object.keys(glyphs).length ? { version: 1, glyphs } : {};
        },
        "sketch",
        this
      );
    }
    this._see(glyphName, glyph?.customData[GLYPH_KEY], this._getUnplaced(glyphName));
  }

  // -------------------------------------------------------------------
  // Sketches from before they were saved in the font

  /**
   * Copy the sketches this computer has for this font into the font, once. The ones on
   * this computer stay there. Returns the number of glyphs that got something.
   */
  async moveIn() {
    if (!this.canSave || isMovedIn(this.projectId)) {
      return 0;
    }
    const state = localSketchesState(this.projectId);
    const count = await this.addFrom(this.projectId);
    localStorage.setItem(MOVED_KEY_PREFIX + this.projectId, state);
    return count;
  }

  /**
   * Add the sketches this computer has for a font, which may be another one, without the
   * strokes that this font has already.
   */
  async addFrom(projectId) {
    const sketches = loadProject(projectId);
    await this.load([...sketches.keys()]);
    let count = 0;
    for (const [glyphName, strokes] of sketches) {
      const present = strokesFor(this.projectId, glyphName);
      const missing = strokesNotIn(strokes, present);
      if (missing.length) {
        setLoadedStrokes(this.projectId, glyphName, [...missing, ...present]);
        this.changed.add(glyphName);
        count++;
      }
    }
    await this.save();
    return count;
  }

  /**
   * Sketches that are on this computer only, of other fonts. If a font was renamed or
   * moved, its own sketches are among them: they were saved with the path of the font.
   */
  findOthers() {
    return listStoredProjects()
      .filter(({ projectId }) => projectId !== this.projectId && !isMovedIn(projectId))
      .sort((a, b) => (a.projectId < b.projectId ? -1 : 1));
  }
}
