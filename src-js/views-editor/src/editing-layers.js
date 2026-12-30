// Which layers of a glyph an edit applies to. `glyphController` is the glyph on the
// canvas.

export function getEditingLayerNames(editingLayers, glyphController) {
  const primaryLayerName = glyphController?.layerName;
  const layerNames = Object.keys(editingLayers);
  if (!layerNames.length && primaryLayerName && glyphController.canEdit) {
    // The list can be empty at an editable position, for example after the font was
    // reloaded because another program changed it
    return [primaryLayerName];
  }
  if (primaryLayerName) {
    // Ensure the primary editing layer name is first in the list
    const i = layerNames.indexOf(primaryLayerName);
    if (i > 0) {
      layerNames.splice(i, 1);
      layerNames.unshift(primaryLayerName);
    }
  }
  return layerNames;
}

export function getEditingLayerGlyphs(layers, layerNames, glyphController) {
  const layerArray = layerNames
    .map((layerName) => [layerName, layers[layerName]?.glyph])
    .filter((layer) => layer[1]);
  if (!layerArray.length && glyphController?.canEdit) {
    // The list can also hold only layers that no longer exist. Use the layer that is
    // on the canvas, but always take it from `layers`: that may be a proxy that
    // records changes. An edit of the original object would not be saved.
    const layerGlyph = layers[glyphController.layerName]?.glyph;
    if (layerGlyph) {
      layerArray.push([glyphController.layerName, layerGlyph]);
    }
  }
  return Object.fromEntries(layerArray);
}
