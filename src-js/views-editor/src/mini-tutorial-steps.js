// When is a mini tutorial step done? See the list of `done` conditions in
// feature-tutorials.js. No DOM here, so that it can be tested: the card hands
// over a small description of the editor's state.

export const DONE_CONDITIONS = [
  "panel",
  "tool",
  "editing",
  "selection",
  "edited",
  "layer",
  "changed",
];

export function asList(value) {
  return Array.isArray(value) ? value : [value];
}

// What a step has to remember from the moment it came up.
export function snapshotForStep(step, state) {
  const key = step.done?.changed;
  return {
    editCount: state.editCount,
    setting: key ? JSON.stringify(state.settings[key]) : undefined,
  };
}

export function isStepDone(step, state, snapshot) {
  const { done } = step;
  if (!done) {
    return false;
  }
  if (done.panel) {
    return state.isPanelOpen(done.panel);
  }
  if (done.tool) {
    return asList(done.tool).includes(state.tool);
  }
  if (done.editing) {
    return !!state.settings.selectedGlyph?.isEditing;
  }
  if (done.selection) {
    return !!state.settings.selection?.size;
  }
  if (done.edited) {
    return state.editCount - snapshot.editCount >= done.edited;
  }
  if (done.layer) {
    return !!state.layers[done.layer];
  }
  if (done.changed) {
    return JSON.stringify(state.settings[done.changed]) !== snapshot.setting;
  }
  return false;
}
