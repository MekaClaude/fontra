import { expect } from "chai";

// The modules need a DOM and localStorage, which Node doesn't have
globalThis.HTMLElement = globalThis.HTMLElement || class HTMLElement {};
globalThis.customElements = globalThis.customElements || { define() {} };
globalThis.window = globalThis.window || { addEventListener() {} };
globalThis.localStorage = globalThis.localStorage || {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

const { choosePreviewColors } = await import("../src/preview-colors.js");
const { getFileName } = await import("../src/studio-screenshot.js");

const theme = { foreground: "#eee", background: "#111" };

describe("choosePreviewColors tests", () => {
  const testData = [
    [{ palette: "theme", swapped: false }, "#eee", "#111"],
    [{ palette: "theme", swapped: true }, "#111", "#eee"],
    [{ palette: "black-white", swapped: false }, "#000", "#fff"],
    [{ palette: "black-white", swapped: true }, "#fff", "#000"],
    [{ palette: "unknown", swapped: false }, "#eee", "#111"],
  ];
  for (const [settings, foreground, background] of testData) {
    it(JSON.stringify(settings), () => {
      expect(choosePreviewColors(settings, theme)).to.deep.equal({
        foreground,
        background,
      });
    });
  }
});

describe("getFileName tests", () => {
  const date = new Date(2026, 0, 2, 3, 4, 5);
  const testData = [
    ["My Font.fontra", "My Font 2026-01-02 03.04.05.png"],
    ["C:\\Fonts\\My.Font.designspace", "My.Font 2026-01-02 03.04.05.png"],
    ["fonts/a:b?.ufo", "ab 2026-01-02 03.04.05.png"],
    [undefined, "Fontra 2026-01-02 03.04.05.png"],
  ];
  for (const [projectIdentifier, expected] of testData) {
    it(`${projectIdentifier}`, () => {
      expect(getFileName(projectIdentifier, date)).to.equal(expected);
    });
  }
});
