import json
import pathlib
from copy import deepcopy

import pytest

from fontra.core.classes import GlyphSource, Layer, StaticGlyph, VariableGlyph
from fontra.core.path import InterpolationError, PackedPath
from fontra.core.strokeexpand import (
    STROKE_ATTR,
    convertGlyphStrokesToShapes,
    expandContours,
    normalizeStroke,
)

testDataPath = (
    pathlib.Path(__file__).parent.parent
    / "test-common"
    / "stroke-expand-test-data.json"
)
testData = json.loads(testDataPath.read_text(encoding="utf-8"))


@pytest.mark.parametrize("caseIndex", range(len(testData)))
def test_same_as_javascript(caseIndex):
    case = testData[caseIndex]
    strokes = [normalizeStroke(stroke) for stroke in case["strokes"]]
    assert expandContours(case["contours"], strokes) == case["expected"]


def makeContour(*coordinates, weight=None, isClosed=False):
    points = [dict(x=x, y=y) for x, y in coordinates]
    if weight is not None:
        for point in points:
            point["attrs"] = {STROKE_ATTR: dict(weight=weight, cap="butt")}
    return dict(points=points, isClosed=isClosed)


def makeGlyph(inactive=(), **layers):
    return VariableGlyph(
        name="A",
        sources=[
            GlyphSource(name=name, layerName=name, inactive=name in inactive)
            for name in layers
            if name != "background"
        ],
        layers={
            name: Layer(
                glyph=StaticGlyph(path=PackedPath.fromUnpackedContours(contours))
            )
            for name, contours in layers.items()
        },
    )


def getBounds(glyph, layerName):
    return glyph.layers[layerName].glyph.path.getControlBounds()


def getStrokedLayerNames(glyph):
    return {
        name
        for name, layer in glyph.layers.items()
        if any(
            STROKE_ATTR in (attrs or {})
            for attrs in layer.glyph.path.pointAttributes or []
        )
    }


square = makeContour((200, 0), (300, 0), (300, 100), (200, 100), isClosed=True)


def test_glyph_with_different_weights():
    glyph = makeGlyph(
        light=[makeContour((0, 0), (0, 700), weight=20), square],
        bold=[makeContour((0, 0), (0, 700), weight=200), square],
        background=[makeContour((0, 0), (0, 700), weight=50)],
    )
    original = deepcopy(glyph)
    newGlyph, numConverted = convertGlyphStrokesToShapes(glyph)
    assert numConverted == 1
    assert glyph == original
    assert getBounds(newGlyph, "light") == (-10, 0, 300, 700)
    assert getBounds(newGlyph, "bold") == (-100, 0, 300, 700)
    # Layers without a source don't get exported to fonts, so are left alone
    assert getStrokedLayerNames(newGlyph) == {"background"}
    paths = [newGlyph.layers[name].glyph.path for name in ["light", "bold"]]
    assert paths[0].unpackedContours()[1] == square
    paths[0] - paths[1]  # raises an exception if they don't interpolate


@pytest.mark.parametrize("weights", [(20, None), (None, 20)])
def test_weight_in_one_source_only(weights):
    glyph = makeGlyph(
        light=[makeContour((0, 0), (0, 700), weight=weights[0])],
        bold=[makeContour((0, 0), (0, 700), weight=weights[1])],
    )
    newGlyph, _ = convertGlyphStrokesToShapes(glyph)
    assert getBounds(newGlyph, "light") == (-10, 0, 10, 700)
    assert getBounds(newGlyph, "bold") == (-10, 0, 10, 700)


def test_incompatible_sources():
    # The square is not the line of the other source, so it should not get a weight
    glyph = makeGlyph(
        light=[makeContour((0, 0), (0, 700), weight=20), square],
        bold=[square, makeContour((0, 0), (0, 700), weight=200)],
    )
    newGlyph, _ = convertGlyphStrokesToShapes(glyph)
    light, bold = [
        newGlyph.layers[name].glyph.path.unpackedContours()
        for name in ["light", "bold"]
    ]
    assert light[1] == square
    assert bold[0] == square
    assert len(light) == len(bold) == 2

    glyph = makeGlyph(
        light=[makeContour((0, 0), (0, 700), weight=20)],
        bold=[makeContour((0, 0), (0, 700), (50, 700), weight=200)],
    )
    newGlyph, _ = convertGlyphStrokesToShapes(glyph)
    assert getStrokedLayerNames(newGlyph) == set()
    with pytest.raises(InterpolationError):
        newGlyph.layers["light"].glyph.path - newGlyph.layers["bold"].glyph.path


def test_inactive_source_is_converted_separately():
    glyph = makeGlyph(
        light=[makeContour((0, 0), (0, 700))],
        bold=[makeContour((0, 0), (0, 700), weight=200)],
        inactive=["bold"],
    )
    newGlyph, _ = convertGlyphStrokesToShapes(glyph)
    assert newGlyph.layers["light"] == glyph.layers["light"]
    assert getBounds(newGlyph, "bold") == (-100, 0, 100, 700)


def test_nothing_to_convert():
    for contours in [
        [],
        [square],
        [makeContour((0, 0), (0, 700))],
        [makeContour((0, 0), weight=20)],  # a lone point
        [makeContour((0, 0), (0, 700), weight="nonsense")],
    ]:
        glyph = makeGlyph(light=contours)
        assert convertGlyphStrokesToShapes(glyph) == (glyph, 0)
