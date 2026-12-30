"""Write a font that has a bit of everything to each source format, and check that
reading it back gives the same font.
"""

import io
import pathlib
import plistlib
from contextlib import aclosing
from dataclasses import replace

import pytest
from fontTools.designspaceLib import DesignSpaceDocument
from fontTools.misc.transform import DecomposedTransform
from PIL import Image

from fontra.backends import getFileSystemBackend, newFileSystemBackend
from fontra.backends.export import exportFont
from fontra.core.classes import (
    Anchor,
    Axes,
    AxisValueLabel,
    BackgroundImage,
    Component,
    ConditionalSubstitutions,
    CrossAxisMapping,
    DiscreteFontAxis,
    Font,
    FontAxis,
    FontInfo,
    FontSource,
    GlyphAxis,
    GlyphSource,
    Guideline,
    ImageData,
    ImageType,
    Kerning,
    Layer,
    LineMetric,
    OpenTypeFeatures,
    RGBAColor,
    StaticGlyph,
    SubstitutionCondition,
    SubstitutionConditionSet,
    SubstitutionRule,
    VariableGlyph,
    unstructure,
)
from fontra.core.path import Contour, Path

PNG_ID = "11111111-1111-4111-8111-111111111111"
JPEG_ID = "22222222-2222-4222-8222-222222222222"

# None can't be in a property list, so this checks that we work around that
customData = {"my.key": {"a": [1, None], "b": "x"}}
STATUS_KEY = "fontra.development.status"


def makePath(x):
    points = [{"x": x, "y": 0}, {"x": x + 100, "y": 0}, {"x": x + 100, "y": 100.5}]
    return Path(
        contours=[
            Contour(points=points, isClosed=True),
            Contour(points=points, isClosed=False),
        ]
    ).asPackedPath()


def makeGlyph(x=0, **kwargs):
    return StaticGlyph(path=makePath(x), xAdvance=500 + x, **kwargs)


def makeFontSource(name, location, **kwargs):
    return FontSource(
        name=name,
        location=location,
        lineMetricsHorizontalLayout={
            "ascender": LineMetric(value=800, zone=10),
            "descender": LineMetric(value=-200.5, zone=0),
            "xHeight": LineMetric(value=510, zone=12, customData=customData),
            "capHeight": LineMetric(value=700, zone=16),
            "baseline": LineMetric(value=0, zone=-14),
            "smallCaps": LineMetric(value=550, zone=8),
        },
        lineMetricsVerticalLayout={
            "ascender": LineMetric(value=500.5, zone=5),
            "center": LineMetric(value=3),
        },
        italicAngle=-5.5,
        guidelines=[
            Guideline(
                name="g", x=1, y=20, angle=30, locked=True, customData=customData
            ),
            Guideline(y=5),
        ],
        customData={"openTypeOS2TypoAscender": 777} | customData,
        **kwargs,
    )


def makeFont(isVariable):
    default = {"weight": 300, "width": 100, "italic": 0} if isVariable else {}
    sources = {"reg-id": makeFontSource("Regular", default)}
    axes = []
    mappings = []
    rules = []
    if isVariable:
        for identifier, name, location, isSparse in [
            ("bold-id", "Bold", {"weight": 1000}, False),
            ("ital-id", "Italic", {"italic": 1}, False),
            ("mid-id", "Mid", {"weight": 600}, True),
        ]:
            sources[identifier] = makeFontSource(
                name, default | location, isSparse=isSparse
            )
        axes = [
            FontAxis(
                name="weight",
                label="Weight Label",
                tag="wght",
                minValue=100,
                defaultValue=400,
                maxValue=900,
                mapping=[[100, 0], [400, 300], [900, 1000]],
                valueLabels=[AxisValueLabel(name="Bold", value=700, elidable=True)],
                customData=customData,
            ),
            FontAxis(
                name="width",
                label="width",
                tag="wdth",
                minValue=50,
                defaultValue=100,
                maxValue=100,
                hidden=True,
            ),
            DiscreteFontAxis(
                name="italic",
                label="Slope",
                tag="ital",
                values=[0, 1],
                defaultValue=0,
                customData=customData,
            ),
        ]
        mappings = [
            CrossAxisMapping(
                inputLocation={"weight": 1000}, outputLocation={"weight": 900}
            ),
            CrossAxisMapping(
                inputLocation={"width": 50}, outputLocation={"width": 60}, inactive=True
            ),
        ]
        conditions = [SubstitutionCondition(name="weight", minValue=600)]
        rules = [
            SubstitutionRule(
                name="r",
                conditionSets=[SubstitutionConditionSet(conditions=conditions)],
                substitutions={"A": "A.alt"},
            )
        ]

    glyphs = {
        "A": VariableGlyph(
            name="A",
            customData={STATUS_KEY: 3, "fontra.glyph.note": "note!"} | customData,
            sources=[
                GlyphSource(
                    name="",
                    locationBase="reg-id",
                    layerName="reg",
                    customData={STATUS_KEY: 2},
                )
            ],
            layers={
                "reg": Layer(
                    glyph=makeGlyph(
                        yAdvance=1000,
                        verticalOrigin=880,
                        anchors=[
                            Anchor(name="top", x=50, y=100, customData=customData),
                            Anchor(name=None, x=1, y=2),
                        ],
                        guidelines=[
                            Guideline(
                                name="gg", x=3, locked=True, customData=customData
                            )
                        ],
                        backgroundImage=BackgroundImage(
                            identifier=PNG_ID,
                            transformation=DecomposedTransform(translateX=10, scaleX=2),
                            opacity=0.4,
                            color=RGBAColor(1, 0, 0, 1),
                            customData=customData,
                        ),
                    ),
                    customData=customData,
                ),
                "reg^sketch": Layer(
                    glyph=makeGlyph(
                        7, backgroundImage=BackgroundImage(identifier=JPEG_ID)
                    )
                ),
                # Has the same name as the previous one in the UFO
                "sketch": Layer(glyph=makeGlyph(8)),
                "loose layer": Layer(glyph=makeGlyph(9), customData=customData),
            },
        ),
        "B": VariableGlyph(
            name="B",
            sources=[GlyphSource(name="", locationBase="reg-id", layerName="reg-id")],
            layers={
                "reg-id": Layer(
                    glyph=StaticGlyph(
                        xAdvance=600,
                        components=[
                            Component(
                                name="A",
                                transformation=DecomposedTransform(
                                    rotation=200, scaleX=-1, scaleY=2, skewX=5
                                ),
                                customData=customData,
                            ),
                            Component(name="A"),
                        ],
                    )
                ),
                "loose layer": Layer(glyph=makeGlyph(9)),
            },
        ),
        "V": VariableGlyph(
            name="V",
            axes=[
                GlyphAxis(
                    name="local",
                    minValue=0,
                    defaultValue=0,
                    maxValue=1,
                    customData=customData,
                )
            ],
            sources=[
                GlyphSource(name="", locationBase="reg-id", layerName="reg-id"),
                GlyphSource(
                    name="local=1",
                    locationBase="reg-id",
                    location={"local": 1},
                    layerName="local1",
                    customData={STATUS_KEY: 1},
                    inactive=True,
                ),
            ],
            layers={
                "reg-id": Layer(glyph=makeGlyph()),
                "local1": Layer(glyph=makeGlyph(50, yAdvance=0), customData=customData),
            },
        ),
        "W": VariableGlyph(
            name="W",
            sources=[GlyphSource(name="", locationBase="reg-id", layerName="reg-id")],
            layers={
                "reg-id": Layer(
                    glyph=StaticGlyph(
                        xAdvance=600,
                        components=[
                            Component(
                                name="V",
                                location={"local": 0.5},
                                transformation=DecomposedTransform(tCenterX=9, skewY=4),
                                customData=customData,
                            )
                        ],
                    )
                )
            },
        ),
        "A.alt": VariableGlyph(
            name="A.alt",
            sources=[
                GlyphSource(name="own name", locationBase="reg-id", layerName="reg-id")
            ],
            layers={"reg-id": Layer(glyph=StaticGlyph(xAdvance=0))},
        ),
    }

    identifiers = ["reg-id"]
    if isVariable:
        glyphs["A"].sources += [
            GlyphSource(
                name="switched off",
                locationBase="bold-id",
                layerName="bold",
                inactive=True,
            ),
            GlyphSource(name="", locationBase="mid-id", layerName="mid"),
        ]
        glyphs["A"].layers |= {
            # The same image as in the regular, so in more than one UFO
            "bold": Layer(
                glyph=makeGlyph(
                    40, yAdvance=0, backgroundImage=BackgroundImage(identifier=PNG_ID)
                )
            ),
            "bold^sketch": Layer(glyph=makeGlyph(41)),
            "mid": Layer(glyph=makeGlyph(20)),
        }
        # A layer with the name of a font source, but without a glyph source
        glyphs["B"].layers["bold-id"] = Layer(glyph=makeGlyph(11))
        identifiers += ["bold-id", "mid-id"]

    def values(*items):
        return list(items[: len(identifiers)])

    return Font(
        fontInfo=FontInfo(
            familyName="Everything",
            versionMajor=1,
            designer="D",
            customData={"openTypeOS2WeightClass": 400} | customData,
        ),
        glyphs=glyphs,
        glyphMap={"A": [65, 97], "B": [66], "V": [], "W": [87], "A.alt": []},
        glyphInfos={
            "A": {"category": "Letter", "x": None},
            "B": {"category": "Mark", "subcategory": "Nonspacing"},
            "V": {"subcategory": "Ligature"},
        },
        axes=Axes(
            axes=axes,
            mappings=mappings,
            elidedFallBackname="Reg",
            customData=customData,
        ),
        sources=sources,
        kerning={
            "kern": Kerning(
                groupsSide1={"A": ["A", "A.alt"]},
                groupsSide2={"A": ["A"], "unused": ["V"]},
                sourceIdentifiers=identifiers,
                values={
                    "@A": {"@A": values(-10.5, None, None), "B": values(5, 6, 7)},
                    "B": {"A": values(1, None, 3)},
                },
            ),
            "vkrn": Kerning(
                groupsSide1={"T": ["A"]},
                groupsSide2={},
                sourceIdentifiers=identifiers,
                values={"@T": {"B": values(-20, -30, None)}},
            ),
        },
        features=OpenTypeFeatures(
            text="feature liga {\n  sub A by B;\n} liga;\n", customData=customData
        ),
        conditionalSubstitutions=ConditionalSubstitutions(
            featureTags=["rclt", "rvrn"], rules=rules
        ),
        customData=customData | {"public.glyphOrder": ["B", "A", "V", "W", "A.alt"]},
    )


def makeImage(format, color):
    file = io.BytesIO()
    Image.new("RGB", (4, 4), color).save(file, format)
    return file.getvalue()


async def writeFont(font, path):
    async with aclosing(newFileSystemBackend(path)) as backend:
        await backend.putUnitsPerEm(font.unitsPerEm)
        await backend.putFontInfo(font.fontInfo)
        await backend.putAxes(font.axes)
        await backend.putSources(font.sources)
        await backend.putCustomData(font.customData)
        await backend.putGlyphInfos(font.glyphInfos)
        await backend.putConditionalSubstitutions(font.conditionalSubstitutions)
        for glyphName, glyph in font.glyphs.items():
            await backend.putGlyph(glyphName, glyph, font.glyphMap[glyphName])
        for identifier, imageType, color in [
            (PNG_ID, ImageType.PNG, (255, 0, 0)),
            (JPEG_ID, ImageType.JPEG, (0, 0, 255)),
        ]:
            data = makeImage(imageType.upper(), color)
            await backend.putBackgroundImage(
                identifier, ImageData(type=imageType, data=data)
            )
        await backend.putFeatures(font.features)
        await backend.putKerning(font.kerning)


async def readFont(path):
    """Return all data as basic types, without the differences that don't matter"""
    async with aclosing(getFileSystemBackend(path)) as backend:
        data = {
            name: unstructure(await getattr(backend, f"get{name}")())
            for name in [
                "UnitsPerEm",
                "FontInfo",
                "Axes",
                "Sources",
                "CustomData",
                "GlyphInfos",
                "ConditionalSubstitutions",
                "Features",
                "GlyphMap",
            ]
        }
        # These have a place of their own as well
        for key in [
            "com.github.fonttools.varLib.featureVarsFeatureTag",
            "fontra.sourceStatusFieldDefinitions",
            "public.openTypeCategories",
        ]:
            data["CustomData"].pop(key, None)

        for kernType, table in (await backend.getKerning()).items():
            data[f"{kernType} groups"] = (table.groupsSide1, table.groupsSide2)
            data[f"{kernType} values"] = {
                (left, right, identifier): value
                for left, rightDict in table.values.items()
                for right, values in rightDict.items()
                for identifier, value in zip(table.sourceIdentifiers, values)
                if value is not None
            }

        for glyphName in data["GlyphMap"]:
            glyph = unstructure(await backend.getGlyph(glyphName))
            glyph["sources"].sort(key=lambda source: source["layerName"])
            for source in glyph["sources"]:
                if source.get("customData") == {STATUS_KEY: 0}:
                    del source["customData"]
            for layer in glyph["layers"].values():
                image = layer["glyph"].get("backgroundImage")
                if image is not None:
                    imageData = await backend.getBackgroundImage(image["identifier"])
                    assert imageData is not None, glyphName
                    pixels = Image.open(io.BytesIO(imageData.data)).convert("RGB")
                    image["identifier"] = pixels.tobytes()
            data[glyphName] = glyph
        return data


async def exportEverything(tmpdir, extension, isVariable):
    tmpdir = pathlib.Path(tmpdir)
    if extension == "rcjk":
        pytest.importorskip("fontra_rcjk")
    sourcePath = tmpdir / "Source.fontra"
    await writeFont(makeFont(isVariable), sourcePath)
    async with aclosing(getFileSystemBackend(sourcePath)) as sourceBackend:
        result = await exportFont(sourceBackend, tmpdir / f"Test.{extension}")
    path = result.path
    if not path.suffix:
        [path] = path.glob("*.designspace")
    return sourcePath, path, result.notes


def assertSame(expected, result):
    assert expected.keys() == result.keys()
    for key in expected:
        assert expected[key] == result[key], key


formats = [
    ("designspace", True),
    ("ufo", True),
    ("rcjk", True),
    ("fontra", True),
    ("designspace", False),
    ("ufo", False),
    ("rcjk", False),
]


@pytest.mark.parametrize("extension, isVariable", formats)
async def test_export_keeps_everything(tmpdir, extension, isVariable):
    sourcePath, path, notes = await exportEverything(tmpdir, extension, isVariable)
    expected = await readFont(sourcePath)
    assertSame(expected, await readFont(path))
    assert not any("left out" in note for note in notes)

    # Saving all glyphs again doesn't change them
    async with aclosing(getFileSystemBackend(path)) as backend:
        for glyphName, codePoints in (await backend.getGlyphMap()).items():
            glyph = await backend.getGlyph(glyphName)
            await backend.putGlyph(glyphName, glyph, codePoints)
        await backend.putAxes(await backend.getAxes())
        await backend.putSources(await backend.getSources())
        await backend.putKerning(await backend.getKerning())
        await backend.putFeatures(await backend.getFeatures())
        await backend.putCustomData(await backend.getCustomData())
    assertSame(expected, await readFont(path))

    # And back to where we came from
    backPath = pathlib.Path(tmpdir) / "Back.fontra"
    async with aclosing(getFileSystemBackend(path)) as backend:
        await exportFont(backend, backPath)
    assertSame(expected, await readFont(backPath))


async def test_export_notes(tmpdir):
    _, _, notes = await exportEverything(tmpdir, "ufo", True)
    notes = " ".join(notes)
    for text in ["vertical kerning", "glyph axes", "the off switch of glyph sources"]:
        assert text in notes


async def test_edits_by_other_software_win(tmpdir):
    _, path, _ = await exportEverything(tmpdir, "ufo", False)
    glifPath = path / "glyphs" / "A_.glif"
    glif = glifPath.read_text(encoding="utf-8")
    glif = glif.replace('name="top"', 'name="bottom"')
    glifPath.write_text(glif, encoding="utf-8")
    glifPath = path / "glyphs" / "B_.glif"
    glif = glifPath.read_text(encoding="utf-8")
    assert glif.count("<component") == 2
    start = glif.index("<component")
    end = glif.index("/>", start)
    glif = glif[:start] + '<component base="A" xOffset="33"' + glif[end:]
    glifPath.write_text(glif, encoding="utf-8")
    infoPath = path / "fontinfo.plist"
    info = plistlib.loads(infoPath.read_bytes())
    info["openTypeVheaVertTypoAscender"] = 600
    infoPath.write_bytes(plistlib.dumps(info))

    async with aclosing(getFileSystemBackend(path)) as backend:
        glyph = await backend.getGlyph("A")
        anchor = glyph.layers["reg"].glyph.anchors[0]
        assert (anchor.name, anchor.customData) == ("bottom", {})
        glyph = await backend.getGlyph("B")
        compo = glyph.layers["reg-id"].glyph.components[0]
        assert compo.transformation == DecomposedTransform(translateX=33)
        [source] = (await backend.getSources()).values()
        assert source.lineMetricsVerticalLayout["ascender"] == LineMetric(value=600)


async def test_clearing_vertical_metrics(tmpdir):
    _, path, _ = await exportEverything(tmpdir, "ufo", False)
    async with aclosing(getFileSystemBackend(path)) as backend:
        glyph = await backend.getGlyph("A")
        layer = glyph.layers["reg"]
        layer.glyph = replace(layer.glyph, yAdvance=None, verticalOrigin=None)
        await backend.putGlyph("A", glyph, [65])
        assert glyph.customData["fontra.glyph.note"] == "note!"
    async with aclosing(getFileSystemBackend(path)) as backend:
        layerGlyph = (await backend.getGlyph("A")).layers["reg"].glyph
    assert (layerGlyph.yAdvance, layerGlyph.verticalOrigin) == (None, None)


async def test_designspace_to_designspace_keeps_the_rest(tmpdir):
    # Instances and the lib and groups of the UFOs are unknown to Fontra
    _, path, _ = await exportEverything(tmpdir, "designspace", True)
    dsDoc = DesignSpaceDocument.fromfile(path)
    dsDoc.addInstanceDescriptor(styleName="Black", location={"weight": 1000})
    dsDoc.axes[0].labelNames["fr"] = "Graisse"
    dsDoc.write(path)
    ufoPath = path.with_name("Test_Bold.ufo")
    libPath = ufoPath / "lib.plist"
    lib = plistlib.loads(libPath.read_bytes()) | {"public.skipExportGlyphs": ["V"]}
    libPath.write_bytes(plistlib.dumps(lib))
    groupsPath = ufoPath / "groups.plist"
    groups = plistlib.loads(groupsPath.read_bytes()) | {"my group": ["A"]}
    groupsPath.write_bytes(plistlib.dumps(groups))

    async with aclosing(getFileSystemBackend(path)) as backend:
        await backend.putKerning(await backend.getKerning())
        result = await exportFont(backend, path.with_name("Again.designspace"))

    dsDoc = DesignSpaceDocument.fromfile(result.path)
    assert [instance.styleName for instance in dsDoc.instances] == ["Black"]
    assert dsDoc.axes[0].labelNames == {"en": "Weight Label", "fr": "Graisse"}
    ufoPath = path.with_name("Again_Bold.ufo")
    lib = plistlib.loads((ufoPath / "lib.plist").read_bytes())
    assert lib["public.skipExportGlyphs"] == ["V"]
    groups = plistlib.loads((ufoPath / "groups.plist").read_bytes())
    assert groups["my group"] == ["A"]
    assertSame(await readFont(path), await readFont(result.path))


async def test_source_names_as_file_names(tmpdir):
    # Not valid in a file name on Windows, and names that only differ in case
    font = makeFont(True)
    names = ["A: b?", "Light", "light"]
    identifiers = ["reg-id", "bold-id", "ital-id"]
    for identifier, name in zip(identifiers, names):
        font.sources[identifier].name = name
    path = pathlib.Path(tmpdir) / "Test.designspace"
    await writeFont(font, path)
    fileNames = [p.stem for p in path.parent.glob("*.ufo")]
    assert sorted(fileNames) == ["Test_A- b-", "Test_Light", "Test_light#1"]
    async with aclosing(getFileSystemBackend(path)) as backend:
        sources = await backend.getSources()
    assert [sources[identifier].name for identifier in identifiers] == names
