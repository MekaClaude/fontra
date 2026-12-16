from fontra.backends.base import ReadableBaseBackend
from fontra.core.classes import OpenTypeFeatures
from fontra.workflow.actions.features import GenerateFeaturesFromNames
from fontra.workflow.auto_features import (
    AUTO_FEATURE_MARKER,
    applyAutoFeatures,
    extractAutoFeatures,
    generateAutoFeatures,
)


def makeGlyphMap(glyphs):
    return {name: codePoints for name, codePoints in glyphs.items()}


def test_generateAutoFeatures_basic():
    glyphMap = makeGlyphMap(
        {
            "a": [0x61],
            "a.sc": [],
            "A": [0x41],
            "A.sc": [],
            "one": [0x31],
            "one.osf": [],
            "one.lf": [],
            "one.tf": [],
            "one.pnum": [],
            "one.numr": [],
            "one.dnom": [],
            "one.sups": [],
            "one.subs": [],
            "one.ordn": [],
            "comma": [0x2C],
            "comma.case": [],
            "a.ss01": [],
            "a.salt": [],
            "f": [0x66],
            "i": [0x69],
            "f_i": [],
            "f_f_i": [],
            "f_i.dlig": [],
            "x.sc": [],  # missing base glyph: must be skipped
            "a.unknown": [],  # unknown suffix: must be skipped
            "_part.o": [],  # internal part: must be skipped
        }
    )

    text = generateAutoFeatures(glyphMap)

    assert (
        text
        == """\
feature liga {
    sub f f i by f_f_i;
    sub f i by f_i;
} liga;

feature dlig {
    sub f i by f_i.dlig;
} dlig;

feature smcp {
    sub a by a.sc;
} smcp;

feature c2sc {
    sub A by A.sc;
} c2sc;

feature onum {
    sub one by one.osf;
} onum;

feature lnum {
    sub one by one.lf;
} lnum;

feature tnum {
    sub one by one.tf;
} tnum;

feature pnum {
    sub one by one.pnum;
} pnum;

feature numr {
    sub one by one.numr;
} numr;

feature dnom {
    sub one by one.dnom;
} dnom;

feature sups {
    sub one by one.sups;
} sups;

feature subs {
    sub one by one.subs;
} subs;

feature ordn {
    sub one by one.ordn;
} ordn;

feature case {
    sub comma by comma.case;
} case;

feature salt {
    sub a by a.salt;
} salt;

feature ss01 {
    sub a by a.ss01;
} ss01;
"""
    )


def test_generateAutoFeatures_noSuffixes():
    assert generateAutoFeatures({"a": [0x61], "b": [0x62]}) == ""


def test_applyAutoFeatures_appendsWhenNoMarker():
    existing = "feature calt {\n    sub a by b;\n} calt;"
    generated = "feature smcp {\n    sub a by a.sc;\n} smcp;\n"
    result = applyAutoFeatures(existing, generated)
    assert result == (
        "feature calt {\n    sub a by b;\n} calt;\n\n" + AUTO_FEATURE_MARKER + "\n\n"
        "feature smcp {\n    sub a by a.sc;\n} smcp;\n"
    )


def test_applyAutoFeatures_replacesBelowMarker():
    existing = (
        "feature calt {\n    sub a by b;\n} calt;\n\n" + AUTO_FEATURE_MARKER + "\n\n"
        "feature smcp {\n    sub old by old.sc;\n} smcp;\n"
    )
    generated = "feature smcp {\n    sub a by a.sc;\n} smcp;\n"
    result = applyAutoFeatures(existing, generated)
    assert result == (
        "feature calt {\n    sub a by b;\n} calt;\n\n" + AUTO_FEATURE_MARKER + "\n\n"
        "feature smcp {\n    sub a by a.sc;\n} smcp;\n"
    )
    assert extractAutoFeatures(result) == generated.strip()


def test_applyAutoFeatures_recognizesLegacyTopLevelMarker():
    existing = (
        "feature calt {\n    sub a by b;\n} calt;\n\n"
        "# Automatic Code\n\n"
        "feature smcp {\n    sub old by old.sc;\n} smcp;\n"
    )
    generated = "feature smcp {\n    sub a by a.sc;\n} smcp;\n"
    result = applyAutoFeatures(existing, generated)
    assert result == (
        "feature calt {\n    sub a by b;\n} calt;\n\n" + AUTO_FEATURE_MARKER + "\n\n"
        "feature smcp {\n    sub a by a.sc;\n} smcp;\n"
    )


def test_applyAutoFeatures_ignoresMarkersInsideFeatureBlocks():
    existing = (
        "feature curs {\n"
        "    # Automatic Code\n"
        "} curs;\n\n"
        "feature kern {\n"
        "    # Automatic Code\n"
        "    pos A V -80;\n"
        "    # Automatic Code\n"
        "} kern;\n"
    )
    generated = "feature smcp {\n    sub a by a.sc;\n} smcp;\n"
    result = applyAutoFeatures(existing, generated)
    assert result.startswith(existing)
    assert result.count("# Automatic Code") == 3
    assert extractAutoFeatures(result) == generated.strip()


def test_applyAutoFeatures_emptyGeneratedKeepsText():
    assert applyAutoFeatures("feature calt {} calt;", "") == "feature calt {} calt;"
    existing = (
        "feature calt {} calt;\n\n"
        + AUTO_FEATURE_MARKER
        + "\n\nfeature smcp {} smcp;\n"
    )
    assert applyAutoFeatures(existing, "") == existing


def test_generateAutoFeatures_deduplicatesAliasSuffixes():
    glyphMap = makeGlyphMap(
        {
            "a": [0x61],
            "a.sc": [],
            "a.smcp": [],
            "f": [0x66],
            "i": [0x69],
            "f_i": [],
            "f_i.liga": [],
        }
    )
    text = generateAutoFeatures(glyphMap)
    assert text.count("sub a by ") == 1
    assert text.count("sub f i by ") == 1


def test_generateAutoFeatures_skipsInvalidFeaGlyphNames():
    glyphMap = makeGlyphMap(
        {
            "1": [],
            "1.sc": [],
            "a b": [],
            "a b.sc": [],
            "x": [0x78],
            "x.sc": [],
        }
    )
    text = generateAutoFeatures(glyphMap)
    assert "sub 1 " not in text
    assert "sub a b " not in text
    assert "sub x by x.sc;" in text


class FakeBackend(ReadableBaseBackend):
    def __init__(self, glyphMap, featuresText=""):
        self.glyphMap = glyphMap
        self.features = OpenTypeFeatures(text=featuresText)

    async def getGlyphMap(self):
        return self.glyphMap

    async def getFeatures(self):
        return self.features

    async def aclose(self):
        pass


async def test_GenerateFeaturesFromNames_filter():
    glyphMap = {
        "a": [0x61],
        "a.sc": [],
        "one": [0x31],
        "one.osf": [],
    }
    backend = FakeBackend(glyphMap, "feature calt {\n    sub a by a.sc;\n} calt;\n")
    action = GenerateFeaturesFromNames()
    async with action.connect(backend) as filtered:
        features = await filtered.getFeatures()

    assert features.text.startswith("feature calt {\n    sub a by a.sc;\n} calt;")
    assert AUTO_FEATURE_MARKER in features.text
    assert (
        extractAutoFeatures(features.text)
        == (
            "feature smcp {\n    sub a by a.sc;\n} smcp;\n\n"
            "feature onum {\n    sub one by one.osf;\n} onum;\n"
        ).strip()
    )


async def test_GenerateFeaturesFromNames_keepsFeatureMetadata():
    glyphMap = {"a": [0x61], "a.sc": []}
    backend = FakeBackend(glyphMap)
    backend.features = OpenTypeFeatures(
        text="feature calt {\n    sub a by a.sc;\n} calt;\n",
        customData={"fontra.test.key": True},
    )
    action = GenerateFeaturesFromNames()
    async with action.connect(backend) as filtered:
        features = await filtered.getFeatures()

    # Regenerating the text must not drop the language or custom data.
    assert features.language == "fea"
    assert features.customData == {"fontra.test.key": True}
    assert AUTO_FEATURE_MARKER in features.text
