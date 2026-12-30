import * as shaperController from "@fontra/core/shaper-controller.js";
import * as shaper from "@fontra/core/shaper.js";
import { getFeatureTags, setFeature } from "@fontra/core/feature-text.js";
import { expect } from "chai";
import { DEMO_FONT } from "../../../src/fontra/localplugins/opentype-course/demo-font.js";
import { createLab } from "../../../src/fontra/localplugins/opentype-course/lab.js";
import { LESSONS } from "../../../src/fontra/localplugins/opentype-course/course.js";
import {
  getPicture,
  getRecipes,
  getRecipeState,
  getSampleText,
  readTypedGlyphs,
  RECIPE_GROUPS,
  suggestGlyphName,
  writeRecipe,
} from "../src/feature-recipes.js";

const lab = createLab({ shaperController, shaper });
const recipes = getRecipes({}, "");

const font = (names, characters = {}) => ({
  ...Object.fromEntries(names.split(" ").map((name) => [name, []])),
  ...Object.fromEntries(
    Object.entries(characters).map(([name, char]) => [name, [char.codePointAt(0)]])
  ),
});

const getRecipe = (tag, glyphMap = {}, code = "") =>
  getRecipes(glyphMap, code).find((recipe) => recipe.tag === tag);

const describeRules = (rules) =>
  rules.map(({ from, to }) => `${from.join(" ")} > ${to}`).sort();

describe("feature-recipes tests", () => {
  it("has an example for everything that is always there", () => {
    for (const recipe of recipes) {
      expect(!!recipe.example || recipe.onlyWhenFound, recipe.tag).to.equal(true);
    }
  });

  for (const recipe of recipes.filter(({ example }) => example)) {
    it(`${recipe.tag}: the example works in the practice font`, async () => {
      const code = writeRecipe(recipe, recipe.example, "Name");
      const { messages, shape } = await lab.compile(DEMO_FONT, code);
      expect(messages).to.deep.equal([]);
      const text =
        recipe.exampleText ?? getSampleText(recipe, recipe.example, DEMO_FONT.glyphMap);
      const plain = await shape(text, { [recipe.tag]: 0 });
      const changed = await shape(text, { [recipe.tag]: 1 });
      const names = (glyphs) => glyphs.map(({ name }) => name);
      expect(names(changed), text).to.not.deep.equal(names(plain));
      expect(names(changed)).to.not.include(".notdef");
    });

    it(`${recipe.tag}: has a group and a lesson, and reads what it writes`, () => {
      expect(RECIPE_GROUPS).to.include(recipe.group);
      expect(LESSONS.map(({ id }) => id)).to.include(recipe.lesson);
      const code = setFeature("", recipe.tag, writeRecipe(recipe, recipe.example));
      const state = getRecipeState(recipe, DEMO_FONT.glyphMap, code);
      expect(state.status).to.equal("added");
      expect(describeRules(state.added)).to.deep.equal(describeRules(recipe.example));
    });
  }

  it("has a picture for every feature, with glyphs of the practice font", () => {
    for (const recipe of recipes.filter(({ example }) => example)) {
      const { before, after } = getPicture(recipe, recipe.example);
      expect(before).to.not.deep.equal(after);
      expect(DEMO_FONT.glyphMap).to.include.all.keys(...before, ...after);
    }
  });

  it("makes fractions of any length", async () => {
    const recipe = getRecipe("frac");
    const { shape } = await lab.compile(DEMO_FONT, writeRecipe(recipe, recipe.example));
    const glyphs = await shape("13/24", { frac: 1 });
    expect(glyphs.map(({ name }) => name)).to.deep.equal([
      "one.numr",
      "three.numr",
      "fraction",
      "two.dnom",
      "four.dnom",
    ]);
  });

  it("finds glyphs by their names, or by their characters", () => {
    const glyphMap = font("f i l f_i f_l.liga c_t.dlig x_y", {
      uniFB01: "\ufb01",
      f: "f",
    });
    const { found, status } = getRecipeState(getRecipe("liga"), glyphMap, "");
    expect(status).to.equal("ready");
    expect(describeRules(found)).to.deep.equal(["f i > uniFB01", "f l > f_l.liga"]);
  });

  it("suggests only what can be made", () => {
    const { ideas, status } = getRecipeState(getRecipe("liga"), font("f i"), "");
    expect(status).to.equal("glyphs");
    expect(describeRules(ideas)).to.deep.equal([
      "f f > f_f",
      "f f i > f_f_i",
      "f i > f_i",
    ]);
    // Small capitals start from the capitals
    const small = getRecipeState(getRecipe("smcp"), font("a b A"), "");
    expect(describeRules(small.ideas)).to.deep.equal(["a > a.sc"]);
  });

  it("uses the small capitals for the capitals too", () => {
    const glyphMap = font("a.sc", { a: "a", A: "A" });
    const rules = (tag) =>
      describeRules(getRecipeState(getRecipe(tag), glyphMap, "").found);
    expect(rules("smcp")).to.deep.equal(["a > a.sc"]);
    expect(rules("c2sc")).to.deep.equal(["A > a.sc"]);
  });

  it("offers one stylistic set more than there are", () => {
    const tags = getRecipes(font("a a.ss02"), "feature ss01 { sub a by b; } ss01;")
      .filter(({ id }) => id === "set")
      .map(({ tag }) => tag);
    expect(tags).to.deep.equal(["ss01", "ss02", "ss03"]);
  });

  it("does not claim code that somebody else wrote", () => {
    const liga = getRecipe("liga");
    const status = (code) => getRecipeState(liga, font("f i f_i"), code).status;
    expect(status("feature liga { sub [f] i by f_i; } liga;")).to.equal("code");
    expect(status("feature liga { sub f i by f_i; # x\n } liga;")).to.equal("code");
    expect(status("feature liga { sub f i by f_i; } liga;")).to.equal("added");
    const frac = "feature frac { sub [one] by [one.numr]; } frac;";
    expect(getRecipeState(getRecipe("frac"), font("one"), frac).status).to.equal(
      "code"
    );
  });

  it("reads what people type", () => {
    const glyphMap = font("hyphen", { f: "f", i: "i", fi: "\ufb01" });
    const characterMap = { 102: "f", 105: "i", 0xfb01: "fi" };
    const read = (text, letters) =>
      readTypedGlyphs(text, glyphMap, characterMap, letters);
    expect(read("fi", true)).to.deep.equal({ names: ["f", "i"] });
    expect(read("fi")).to.deep.equal({ names: ["fi"] });
    expect(read(" f  hyphen ")).to.deep.equal({ names: ["f", "hyphen"] });
    expect(read("f zz")).to.deep.equal({ unknown: "zz" });
    expect(read("")).to.deep.equal({ names: [] });
  });

  it("suggests names that it can find again", () => {
    for (const [tag, from, characters] of [
      ["liga", ["t", "t"], { t: "t" }],
      ["dlig", ["s", "t"], { s: "s", t: "t" }],
      ["smcp", ["a"], { a: "a" }],
      ["onum", ["one"], { one: "1" }],
      ["swsh", ["A"], { A: "A" }],
      ["ss01", ["g"], { g: "g" }],
    ]) {
      const recipe = getRecipe(tag);
      const to = suggestGlyphName(recipe, from);
      const { found } = getRecipeState(recipe, font(to, characters), "");
      expect(describeRules(found)).to.deep.equal([`${from.join(" ")} > ${to}`]);
    }
  });

  it("only uses characters of the font in a sample", () => {
    const glyphMap = font("f_i", { f: "f", i: "i" });
    const recipe = getRecipe("liga");
    const { found } = getRecipeState(recipe, glyphMap, "");
    expect(getSampleText(recipe, found, glyphMap)).to.equal("fi");
    expect(getFeatureTags(writeRecipe(recipe, found))).to.deep.equal(["liga"]);
  });
});
