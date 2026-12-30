// Shared visualization-layer registration for the local plugins.
//
// Plug-ins load after the editor was constructed, so a plug-in layer is put
// into the live `visualizationLayers.definitions` array, sorted by zIndex.
// The visibility setting is only initialized when there is none yet: a layer
// the user switched off must stay off after a reload.

export function installLayer(editor, layerDef, pluginName) {
  const visualizationLayers = editor.visualizationLayers;
  if (!visualizationLayers) {
    console.warn(`[${pluginName}] editor.visualizationLayers not available`);
    return false;
  }

  const definitions = visualizationLayers.definitions;
  const existing = definitions.findIndex(
    (def) => def.identifier === layerDef.identifier
  );
  if (existing >= 0) {
    definitions.splice(existing, 1, layerDef);
  } else {
    const index = definitions.findIndex((def) => def.zIndex > layerDef.zIndex);
    definitions.splice(index < 0 ? definitions.length : index, 0, layerDef);
  }

  const model = editor.visualizationLayersSettings?.model;
  if (model && model[layerDef.identifier] === undefined) {
    model[layerDef.identifier] = true;
  }
  visualizationLayers.toggle(
    layerDef.identifier,
    model?.[layerDef.identifier] !== false
  );
  editor.canvasController?.requestUpdate?.();
  return true;
}

/**
 * Selects the glyphs that are in a selection mode, like `glyphSelector` in the
 * editor's visualization-layer-definitions.js.
 */
export function glyphSelector(selectionMode) {
  return (visContext, layer) => {
    const glyphs = visContext.glyphsBySelectionMode[selectionMode] || [];
    return layer.selectionFilter ? glyphs.filter(layer.selectionFilter) : glyphs;
  };
}
