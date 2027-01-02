// Edit the outlines of the current glyph while a slider moves: every step is shown,
// and the whole gesture is one undo step.

import { recordChanges } from "@fontra/core/change-recorder.js";
import { applyChange } from "@fontra/core/changes.js";
import { getSelectionByContour } from "@fontra/core/path-functions.js";
import { QueueIterator } from "@fontra/core/queue-iterator.js";
import { parseSelection } from "@fontra/core/utils.ts";

/** The path of the glyph that is being edited, or undefined */
export function getEditedPath(sceneModel) {
  return getEditedGlyph(sceneModel)?.instance?.path;
}

export function getEditedGlyph(sceneModel) {
  return sceneModel.selectedGlyph?.isEditing
    ? sceneModel.getSelectedPositionedGlyph()?.glyph
    : undefined;
}

export function getSelectedPoints(sceneController, path) {
  const { point } = parseSelection(sceneController.selection);
  return path && point ? point.filter((i) => i < path.numPoints) : [];
}

/** The contours with selected points. Without a selection: all contours. */
export function getTargetContours(sceneController, path) {
  const selected = getSelectedPoints(sceneController, path);
  return selected.length
    ? [...getSelectionByContour(path, selected).keys()].sort((a, b) => a - b)
    : path.contourInfo.map((_, i) => i);
}

/** A selection of all on-curve points of these contours */
export function selectContours(path, contourIndices) {
  const selection = new Set();
  for (const contourIndex of contourIndices) {
    for (let i = 0; i < path.getNumPointsOfContour(contourIndex); i++) {
      const pointIndex = path.getAbsolutePointIndex(contourIndex, i);
      if (!path.getPoint(pointIndex).type) {
        selection.add(`point/${pointIndex}`);
      }
    }
  }
  return selection;
}

export class LiveEdit {
  /**
   * `editPaths(paths, value)` gets the original path of each layer that is being
   * edited, the one on the canvas first. It returns the new paths, or nothing to leave
   * them as they are. It may return { paths, selection }, too.
   */
  constructor(sceneController) {
    this.sceneController = sceneController;
  }

  get isBusy() {
    return !!this._queue;
  }

  /** The next value of a gesture. The first one starts it. */
  update(value, editPaths, undoLabel) {
    if (!this._queue) {
      this._queue = new QueueIterator(1, true); // only the latest value counts
      this._done = this._run(this._queue, editPaths, undoLabel);
    }
    this._queue.put(value);
  }

  /** The end of a gesture */
  async finish() {
    const done = this._done;
    this._queue?.done();
    this._queue = undefined;
    this._done = undefined;
    await done;
  }

  /** One edit without a gesture */
  async apply(value, editPaths, undoLabel) {
    await this.finish();
    this.update(value, editPaths, undoLabel);
    await this.finish();
  }

  async _run(values, editPaths, undoLabel) {
    await this.sceneController.editGlyph(async (sendIncrementalChange, glyph) => {
      const getLayers = (subject) =>
        Object.values(
          this.sceneController.getEditingLayerFromGlyphLayers(subject.layers)
        );
      const originals = getLayers(glyph).map(({ path }) => path.copy());
      let changes;
      for await (const value of values) {
        const result = editPaths(originals, value);
        const newPaths = result?.paths ?? result ?? originals;
        if (changes) {
          applyChange(glyph, changes.rollbackChange); // undo must lead to the original
        }
        changes = recordChanges(glyph, (subject) => {
          getLayers(subject).forEach((layerGlyph, i) => {
            layerGlyph.path = newPaths[i].copy();
          });
        });
        if (result?.selection) {
          this.sceneController.selection = result.selection;
        }
        await sendIncrementalChange(changes.change, true); // true: "may drop"
      }
      return { changes, undoLabel, broadcast: true };
    });
  }
}
