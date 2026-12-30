import { scheduleCalls } from "@fontra/core/utils.ts";
import {
  changedPieceIds,
  cleanPieces,
  combineWithPieces,
  getKeptPieces,
  updateFramesFromPieces,
} from "./text-frame-data.js";

const KEY = "fontra.canvasTexts";
const SAVE_DELAY = 800; // milliseconds

// Saves the pieces of text on the canvas in the font, and shows the changes that were
// made elsewhere: in another window, or by going back to an older version of the font.
//
// In the font it is { version: 1, pieces: { id: { x, y, text } } }. Two windows can
// change two pieces at the same time, so only the pieces that changed are written.
export class TextFrameStorage {
  constructor(sceneController) {
    this.textFrames = sceneController.textFrames;
    this.sceneModel = sceneController.sceneModel;
    this.fontController = sceneController.fontController;
    this.known = null; // The pieces in the font, as far as we know

    const saveWithDelay = scheduleCalls(() => this.save(), SAVE_DELAY);
    sceneController.sceneSettingsController.addKeyListener(
      ["textFrames", "activeTextFrame", "text"],
      () => {
        if (this.known) {
          saveWithDelay();
        }
      }
    );
    this.fontController.addChangeListener({ customData: null }, () =>
      this.updateFromFont()
    );
    window.addEventListener("pagehide", () => this.save());
  }

  getPiecesInFont() {
    return cleanPieces(this.fontController.customData[KEY]?.pieces);
  }

  // Return the view info of the editor with the pieces that are in the font
  setupViewInfo(viewInfo) {
    let pieces = this.getPiecesInFont();
    if (this.known) {
      // We were set up before: this is the back button of the browser. What is on
      // the canvas is as new as what is in the font, or newer.
      pieces = getKeptPieces(this.textFrames.state);
    } else {
      this.known = pieces;
    }
    return {
      ...viewInfo,
      ...combineWithPieces(viewInfo, pieces, {
        lineHeight: this.sceneModel.lineHeight,
        isSaved: this.fontController.canStoreCustomData,
      }),
    };
  }

  async save() {
    if (!this.known || !this.fontController.canStoreCustomData) {
      return;
    }
    const pieces = getKeptPieces(this.textFrames.state);
    const changedIds = changedPieceIds(this.known, pieces);
    if (!changedIds.length) {
      return;
    }
    const previous = this.known;
    this.known = pieces;
    try {
      await this.fontController.editCustomDataItem(
        KEY,
        (data) => {
          const newPieces = { ...data.pieces };
          for (const id of changedIds) {
            if (pieces[id]) {
              newPieces[id] = pieces[id];
            } else {
              delete newPieces[id];
            }
          }
          return Object.keys(newPieces).length ? { version: 1, pieces: newPieces } : {};
        },
        "edit text on the canvas",
        this
      );
    } catch (error) {
      // Try again with the next change
      this.known = previous;
      console.error("could not save the text on the canvas", error);
    }
  }

  updateFromFont() {
    if (!this.known) {
      return;
    }
    const pieces = this.getPiecesInFont();
    const { state } = this.textFrames;
    // What was changed here, and is about to be saved, is newer
    const unsavedIds = new Set(changedPieceIds(this.known, getKeptPieces(state)));
    const changedIds = changedPieceIds(this.known, pieces);
    if (!changedIds.length) {
      return;
    }
    this.known = pieces;
    const newState = updateFramesFromPieces(
      state,
      pieces,
      changedIds.filter((id) => !unsavedIds.has(id))
    );
    if (newState !== state) {
      this.textFrames.setState(newState);
    }
  }
}
