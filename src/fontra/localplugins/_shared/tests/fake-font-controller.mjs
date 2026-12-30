// For tests: the part of the FontController that saves data of a plug-in in the font.

export class FakeFontController {
  constructor({ glyphs = {}, customData = {}, canStoreCustomData = true } = {}) {
    this.glyphs = Object.fromEntries(
      Object.entries(glyphs).map(([name, customData]) => [name, { name, customData }])
    );
    this.customData = customData;
    this.canStoreCustomData = canStoreCustomData;
    this.font = { getGlyph: async (name) => structuredClone(this.glyphs[name]) };
    this.listeners = [];
    this.writes = [];
  }

  get glyphMap() {
    return Object.fromEntries(Object.keys(this.glyphs).map((name) => [name, []]));
  }

  async getGlyph(name) {
    return this.glyphs[name] ? { glyph: this.glyphs[name] } : null;
  }

  addChangeListener(pattern, listener) {
    this.listeners.push(listener);
  }

  notify() {
    this.listeners.forEach((listener) => listener(null, true));
  }

  async editCustomDataItem(key, editFunc) {
    await this._edit(this.customData, "", key, editFunc);
    this.notify();
  }

  async editGlyphCustomDataItem(glyphName, key, editFunc) {
    await this._edit(this.glyphs[glyphName].customData, glyphName, key, editFunc);
  }

  async _edit(customData, name, key, editFunc) {
    if (this.error) {
      throw this.error;
    }
    const value = editFunc(structuredClone(customData[key] ?? {}));
    if (Object.keys(value).length) {
      customData[key] = structuredClone(value);
    } else {
      delete customData[key];
    }
    this.writes.push(name);
    await null;
  }
}
