import {
  FEATURE_SNIPPETS,
  getMissingSnippetGlyphs,
  getPlainSnippet,
} from "@fontra/core/feature-snippets.js";
import {
  addLanguageSystems,
  explainStatement,
  getLanguageSystems,
  getStatementAt,
  getTopPosition,
} from "@fontra/core/feature-text.js";
import { strings as en } from "../assets/lang/en.js";
import { strings as fr } from "../assets/lang/fr.js";
import { expect } from "chai";

describe("feature-snippets", () => {
  it("has a name and an explanation for each snippet, in both languages", () => {
    for (const { id } of FEATURE_SNIPPETS) {
      for (const key of [
        `feature-code.snippet.${id}`,
        `feature-code.snippet.${id}.what`,
      ]) {
        expect(en, key).to.have.property(key);
        expect(fr, key).to.have.property(key);
      }
    }
  });

  it("shows snippets without the places to fill in", () => {
    for (const snippet of FEATURE_SNIPPETS) {
      expect(getPlainSnippet(snippet)).to.not.match(/\$|\d:/);
    }
  });

  it("knows which example glyphs a font doesn't have", () => {
    const ligature = FEATURE_SNIPPETS.find(({ id }) => id === "ligature");
    expect(getMissingSnippetGlyphs(ligature, { f: [], i: [] })).to.deep.equal(["f_i"]);
    expect(getMissingSnippetGlyphs(ligature, { f: [], i: [], f_i: [] })).to.be.empty;
  });

  it("explains the rules of its own snippets", () => {
    for (const snippet of FEATURE_SNIPPETS) {
      const code = getPlainSnippet(snippet);
      const { key } = explainStatement(getStatementAt(code, 0));
      expect(key, snippet.id).to.not.equal("feature-code.explain.unknown");
      expect(en, snippet.id).to.have.property(key);
    }
  });
});

describe("language systems", () => {
  it("adds the ones that are missing at the top, and keeps the others", () => {
    const code =
      "languagesystem DFLT dflt;\n\nfeature liga {\n  sub f i by f_i;\n} liga;\n";
    const systems = ["DFLT dflt", "latn ROM"];
    const result = addLanguageSystems(code, systems);
    expect(getLanguageSystems(result).length).to.equal(2);
    expect(result.indexOf("latn")).to.be.below(result.indexOf("feature liga"));
    expect(addLanguageSystems(result, systems)).to.equal(result);
  });

  it("finds a place for classes above the features and below the language systems", () => {
    const code = "languagesystem DFLT dflt;\nfeature liga {\n} liga;\n";
    const position = getTopPosition(code);
    expect(position).to.be.within(code.indexOf(";") + 1, code.indexOf("feature"));
  });
});
