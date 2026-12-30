import {
  explainStatement,
  findFeatureBlocks,
  formatFeature,
  getFeatureTags,
  getLanguageSystems,
  getMessageHint,
  getStatementAt,
  parseSimpleFeature,
  removeFeature,
  setFeature,
} from "@fontra/core/feature-text.js";
import { expect } from "chai";

const LIGA = formatFeature("liga", [
  { from: ["f", "i"], to: "f_i" },
  { from: ["f", "f", "i"], to: "f_f_i" },
]);
const SMCP = formatFeature("smcp", [{ from: ["a"], to: "a.sc" }]);

const bodyOf = (code) => {
  const [{ bodyFrom, bodyTo }] = findFeatureBlocks(code);
  return code.slice(bodyFrom, bodyTo);
};

const explain = (code, position = 0) => {
  const { key, args } = explainStatement(getStatementAt(code, position));
  return [key.replace("feature-code.explain.", ""), ...args];
};

describe("feature-text tests", () => {
  it("finds features, but not in comments and strings", () => {
    const code = `# feature aalt { } aalt;
languagesystem latn dflt;
feature ss01 { featureNames { name "feature liga { }"; }; sub a by a.ss01; } ss01;
feature kern useExtension { lookup A { pos A V -10; } A; } kern;
# Automatic Features

feature liga { sub f i by f_i; } liga;`;
    const blocks = findFeatureBlocks(code);
    expect(blocks.map(({ tag }) => tag)).to.deep.equal(["ss01", "kern", "liga"]);
    expect(blocks.map((block) => block.isGenerated)).to.deep.equal([
      false,
      false,
      true,
    ]);
    expect(code.slice(blocks[1].from, blocks[1].to)).to.match(
      /^feature kern.*\} kern;$/
    );
    expect(getLanguageSystems(code)).to.deep.equal(["latn dflt"]);
    expect(getFeatureTags("feature liga {")).to.deep.equal(["liga"]);
  });

  it("writes rules, and reads back what it wrote", () => {
    const rules = [
      { from: ["f"], to: "f.alt", before: ["a", "b"], after: [] },
      { from: ["f"], to: "f.alt", before: [], after: ["h", "k"] },
      { from: ["f", "i"], to: "f_i" },
    ];
    const name = 'Été "2" \\ ü';
    const code = formatFeature("ss01", rules, name);
    const read = parseSimpleFeature(bodyOf(code));
    expect(read.name).to.equal(name);
    expect(read.rules).to.have.deep.members(rules);
    expect(formatFeature("ss01", read.rules, read.name)).to.equal(code);
  });

  it("puts long ligatures first", () => {
    expect(LIGA.indexOf("f f i")).to.be.lessThan(LIGA.indexOf("sub f i"));
  });

  for (const body of [
    " sub a by b; # why ",
    " sub [a b] by [c d]; ",
    " lookup X { sub a by b; } X; ",
    " sub a by b ",
    " sub a from [b c]; ",
    " script latn; sub a by b; ",
    " sub @A f' by g; ",
    " pos a b -10; ",
    " sub a by b c; ",
  ]) {
    it(`leaves other people's code alone: ${body.trim()}`, () => {
      expect(parseSimpleFeature(body)).to.equal(null);
    });
  }

  it("puts features in an order that works", () => {
    let code = setFeature("languagesystem DFLT dflt;\n", "liga", LIGA, "Ligatures");
    code = setFeature(code, "smcp", SMCP, "Small capitals");
    expect(getFeatureTags(code)).to.deep.equal(["smcp", "liga"]);
    expect(code).to.equal(
      `languagesystem DFLT dflt;\n\n# Small capitals\n${SMCP}\n\n# Ligatures\n${LIGA}\n`
    );
  });

  it("adds above the generated part, and replaces in place", () => {
    const generated =
      "# Automatic Features\n\nfeature zero { sub zero by zero.zero; } zero;\n";
    let code = setFeature(`# Mine\n\n${generated}`, "liga", LIGA, "Ligatures");
    expect(code).to.equal(`# Mine\n\n# Ligatures\n${LIGA}\n\n${generated}`);
    expect(setFeature(generated, "liga", LIGA)).to.equal(`${LIGA}\n\n${generated}`);
    const shorter = formatFeature("liga", [{ from: ["f", "i"], to: "f_i" }]);
    code = setFeature(code, "liga", shorter, "Ligatures");
    expect(code).to.equal(`# Mine\n\n# Ligatures\n${shorter}\n\n${generated}`);
  });

  it("takes a feature out without a trace", () => {
    const before = `languagesystem DFLT dflt;\n\n# Note\n${SMCP}\n`;
    const code = setFeature(before, "liga", LIGA, "Ligatures");
    expect(removeFeature(code, "liga", "Ligatures")).to.equal(before);
    expect(removeFeature(before, "smcp", "Other")).to.equal(
      "languagesystem DFLT dflt;\n\n# Note\n"
    );
    expect(removeFeature(`${LIGA}\n`, "liga")).to.equal("");
  });

  it("refuses to choose between two features with one tag", () => {
    expect(() => setFeature(`${LIGA}\n${LIGA}`, "liga", LIGA)).to.throw(
      "more than one"
    );
  });

  it("explains statements", () => {
    const cases = [
      ["feature liga {", "feature", "liga"],
      ["sub f i by f_i;", "sub-ligature", "f, i", "f_i"],
      ["sub a by a.sc;", "sub-one", "a", "a.sc"],
      ["sub [a b] by [a.sc b.sc];", "sub-group", "a, b", "a.sc, b.sc"],
      ["sub [a b c d e] by x;", "sub-group-one", "a, b, c … e", "x"],
      ["sub @LC by @SC;", "sub-group", "@LC", "@SC"],
      ["sub a from [a.1 a.2];", "sub-choice", "a", "a.1, a.2"],
      ["sub eacute by e acutecomb;", "sub-many", "eacute", "e, acutecomb"],
      ["sub [b h] f' by f.alt;", "sub-context", "f", "f.alt"],
      ["sub f' lookup X h;", "sub-context-lookup", "f"],
      ["ignore sub a b' c;", "ignore"],
      ["pos A V -80;", "pos-closer", "A", "V", "80"],
      ["pos [A B] V 20;", "pos-apart", "A, B", "V", "20"],
      ["pos A <10 0 20 0>;", "pos", "A"],
      ["@SC = [a.sc b.sc];", "class", "@SC", "a.sc, b.sc"],
      ["languagesystem latn TRK;", "languagesystem", "latn", "TRK"],
      ["script latn;", "script", "latn"],
      ["language TRK;", "language", "TRK"],
      ["lookup X {", "lookup", "X"],
      ["lookup X;", "lookup-use", "X"],
      ['name "Round a";', "name", "Round a"],
      ["# hello", "comment"],
      ["", "empty", null],
      ["table OS/2 {", "unknown"],
    ];
    for (const [code, ...expected] of cases) {
      expect(explain(code), code).to.deep.equal(expected);
      expect(explain(code, code.length), `end of ${code}`).to.deep.equal(expected);
    }
    expect(explain(LIGA, LIGA.length)).to.deep.equal(["end", "liga"]);
    expect(explain("feature liga {\n\n} liga;", 15)).to.deep.equal([
      "empty-inside",
      "liga",
    ]);
    // A statement on several lines
    const long = "sub [a\n  b]\n  by [c d];";
    expect(explain(long, 8)).to.deep.equal(["sub-group", "a, b", "c, d"]);
  });

  it("says what to do about a mistake", () => {
    const hint = getMessageHint(
      { text: "glyph not in font", span: [4, 7] },
      "sub f_x by b;"
    );
    expect(hint).to.deep.equal({ key: "feature-code.hint.no-glyph", args: ["f_x"] });
    expect(getMessageHint({ text: "whatever", span: [0, 0] }, "")).to.equal(null);
  });
});
