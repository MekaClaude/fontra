// Shared helpers that put glyphs on the editor canvas.
//
// `sceneSettings.selectedGlyphName` is derived from `selectedGlyph`: writing
// to it does not open anything. A glyph is opened by selecting its position
// in the scene, and it has to be added to the text first when it is not there.

function findOnCanvas(editor, glyphName) {
  const lines = editor.sceneController?.sceneModel?.positionedLines || [];
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const glyphIndex = (lines[lineIndex].glyphs || []).findIndex(
      (glyph) => glyph.glyphName === glyphName
    );
    if (glyphIndex >= 0) {
      return { lineIndex, glyphIndex };
    }
  }
  return null;
}

/**
 * Add glyphs to the text, on a line of their own, without touching what is
 * already there. Returns the names that were added.
 */
export async function addGlyphsToText(editor, glyphNames) {
  const sceneController = editor.sceneController;
  const controller = sceneController?.sceneSettingsController;
  const known = glyphNames.filter((name) => editor.fontController.glyphMap?.[name]);
  if (!known.length || !controller || !sceneController.glyphInfoFromGlyphName) {
    return [];
  }
  const lines = [...(sceneController.sceneSettings.characterLines || [])];
  while (lines.length && !lines.at(-1).length) {
    lines.pop();
  }
  lines.push(known.map((name) => sceneController.glyphInfoFromGlyphName(name)));
  const positioned = controller.waitForKeyChange?.("positionedLines");
  sceneController.sceneSettings.characterLines = lines;
  await positioned;
  return known;
}

/** Open a glyph for editing, adding it to the text when needed. */
export async function openGlyph(editor, glyphName) {
  let position = findOnCanvas(editor, glyphName);
  if (!position) {
    await addGlyphsToText(editor, [glyphName]);
    position = findOnCanvas(editor, glyphName);
  }
  if (!position) {
    return false;
  }
  editor.sceneController.sceneSettings.selectedGlyph = {
    ...position,
    isEditing: true,
  };
  return true;
}

const LOAD_BATCH = 200;

/**
 * Call `visit(glyphName, instance)` for every glyph, at the location the user
 * is looking at. Glyphs are loaded in parallel batches ahead of the loop.
 * `isCancelled()` is asked before every glyph; the function returns false when
 * it was cancelled. A glyph that cannot be loaded is visited with `null`.
 */
export async function visitGlyphs(
  editor,
  glyphNames,
  visit,
  { isCancelled = () => false, onProgress } = {}
) {
  const { fontController } = editor;
  const sceneModel = editor.sceneController.sceneModel;
  let lastPause = Date.now();
  for (let i = 0; i < glyphNames.length; i++) {
    if (isCancelled()) {
      return false;
    }
    if (i % LOAD_BATCH === 0) {
      await fontController.loadGlyphs?.(glyphNames.slice(i, i + LOAD_BATCH));
    }
    let instance = null;
    try {
      instance = await sceneModel.getGlyphInstance(glyphNames[i]);
    } catch (e) {
      console.warn(`Could not load the glyph "${glyphNames[i]}"`, e);
    }
    visit(glyphNames[i], instance);
    onProgress?.(i + 1, glyphNames.length);
    // Awaiting cached glyphs never leaves the microtask queue. Let the
    // browser paint and handle clicks (such as Cancel) now and then.
    if (Date.now() - lastPause > 30) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      lastPause = Date.now();
    }
  }
  return !isCancelled();
}
