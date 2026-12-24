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
