// One item of a plug-in's data that is saved in the font, such as the settings of the
// control grid for that font.

export class FontItem {
  /**
   * `key` is the key in the custom data of the font. `onChange` is called with the new
   * value when it was changed elsewhere: in another window, or by going back to a saved
   * version of the font. The value is undefined if the font has none (any more).
   */
  constructor(fontController, key, onChange, delay = 500) {
    this.fontController = fontController;
    this.key = key;
    this.delay = delay;
    this._json = JSON.stringify(this.get());
    fontController?.addChangeListener?.({ customData: null }, () => {
      const value = this.get();
      const json = JSON.stringify(value);
      if (this._pending || json === this._json) {
        return;
      }
      this._json = json;
      onChange(value && structuredClone(value));
    });
    globalThis.addEventListener?.("pagehide", () => this.flush());
  }

  /** False if the font can't hold it: then it has to be saved on this computer. */
  get canSave() {
    return !!this.fontController?.canStoreCustomData;
  }

  get() {
    return this.fontController?.customData?.[this.key];
  }

  /** Save a value (an object), a moment after the last call. */
  set(value) {
    this._pending = JSON.stringify(value);
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), this.delay);
  }

  async flush() {
    clearTimeout(this._timer);
    const json = this._pending;
    if (!json) {
      return;
    }
    this._pending = null;
    if (json === JSON.stringify(this.get())) {
      return;
    }
    this._json = json;
    try {
      await this.fontController.editCustomDataItem(this.key, () => JSON.parse(json));
    } catch (error) {
      console.error(`could not save "${this.key}" in the font`, error);
    }
  }
}
