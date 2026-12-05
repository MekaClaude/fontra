import io
import pathlib

import pytest
from fontTools.misc.transform import Transform
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

from fontra.core.varc import convertCompositesToVARC, drawVarCompositeGlyph

dataDir = pathlib.Path(__file__).resolve().parent / "data"
mutatorSansPath = dataDir / "mutatorsans" / "MutatorSans.ttf"
mutatorSansVARCPath = dataDir / "mutatorsans" / "MutatorSans-VARC.ttf"

locations = [
    {},
    {"wght": 900},
    {"wdth": 1000},
    {"wght": 900, "wdth": 1000},
    {"wght": 500, "wdth": 500},
]


def drawComponentsRecursively(font, glyphName, pen, location):
    """Reference expansion: recurse through glyf composites at a location."""
    glyphSet = font.getGlyphSet(location=location)

    def draw(name, pen, stack=()):
        assert name not in stack, f"component cycle at {name}"
        recorder = RecordingPen()
        glyphSet[name].draw(recorder)
        for op, args in recorder.value:
            if op == "addComponent":
                baseName, transformation = args
                draw(
                    baseName,
                    TransformPen(pen, Transform(*transformation)),
                    stack + (name,),
                )
            else:
                getattr(pen, op)(*args)

    draw(glyphName, pen)


def flattenRecording(value, digits=3):
    """Round coordinates so quantised VARC values compare with glyf values."""
    out = []
    for op, args in value:
        if op in ("closePath", "endPath"):
            out.append((op,))
        else:
            out.append(
                (op, tuple(tuple(round(c, digits) for c in point) for point in args))
            )
    return out


def assertOutlinesMatch(expected, actual, tolerance=1.0):
    assert len(expected) == len(actual), (len(expected), len(actual))
    for index, (opA, opB) in enumerate(zip(expected, actual)):
        assert opA[0] == opB[0], (index, opA, opB)
        if opA[0] in ("moveTo", "lineTo", "curveTo", "qCurveTo"):
            for pointA, pointB in zip(opA[1], opB[1]):
                for a, b in zip(pointA, pointB):
                    assert abs(a - b) <= tolerance, (index, pointA, pointB)


def contourSignature(value, digits=2):
    """Order-independent contour fingerprint (start point and contour order vary)."""
    return sorted(_contoursOf(value), key=len)


def _contoursOf(value):
    contours = []
    current = []
    for op, args in value:
        if op in ("moveTo", "lineTo", "curveTo", "qCurveTo"):
            for point in args:
                if point is None:
                    continue
                current.append((op, point[0], point[1]))
        elif op in ("closePath", "endPath"):
            if current:
                contours.append(tuple(current))
            current = []
    if current:
        contours.append(tuple(current))
    return contours


def assertContoursClose(signatureA, signatureB, tolerance=1.0):
    """Compare contour fingerprints allowing sub-unit quantisation differences."""
    assert len(signatureA) == len(signatureB)
    for contourA, contourB in zip(signatureA, signatureB):
        assert len(contourA) == len(contourB)
        pointsA = sorted(contourA, key=lambda p: (p[1], p[2]))
        pointsB = sorted(contourB, key=lambda p: (p[1], p[2]))
        for (opA, xA, yA), (opB, xB, yB) in zip(pointsA, pointsB):
            assert opA == opB, (opA, opB)
            assert abs(xA - xB) <= tolerance and abs(yA - yB) <= tolerance, (
                (opA, xA, yA),
                (opB, xB, yB),
            )


def test_convert_composites_to_varc_roundtrip(tmp_path):
    font = TTFont(mutatorSansPath)
    report = convertCompositesToVARC(font)
    assert report["converted"], "expected composite glyphs to convert"
    assert report["skipped"] == {}
    assert report["hasVariations"] is True

    outPath = tmp_path / "varc.ttf"
    font.save(outPath)
    converted = TTFont(outPath)
    assert "VARC" in converted
    # Converted glyphs are emptied in glyf.
    for glyphName in report["converted"]:
        assert not converted["glyf"][glyphName].isComposite()
        assert converted["glyf"][glyphName].numberOfContours == 0

    original = TTFont(mutatorSansPath)
    for glyphName in report["converted"]:
        for location in locations:
            penA = RecordingPen()
            drawComponentsRecursively(original, glyphName, penA, location)
            penB = RecordingPen()
            drawVarCompositeGlyph(converted, glyphName, penB, location)
            assertOutlinesMatch(
                flattenRecording(penA.value), flattenRecording(penB.value)
            )


def test_convert_is_idempotent_on_simple_glyphs():
    font = TTFont(mutatorSansPath)
    report = convertCompositesToVARC(font, glyphNames=["A", "B", "H"])
    assert report["converted"] == []
    assert report["skipped"] == {}


def test_varc_table_rejects_cff_font():
    cffPath = dataDir / "sourcesans" / "SourceSans3-Regular.subset.otf"
    font = TTFont(cffPath)
    with pytest.raises(ValueError, match="TrueType"):
        convertCompositesToVARC(font)


@pytest.mark.parametrize(
    "glyphName", ["Aacute", "Adieresis", "colon", "dieresis", "quotedblleft"]
)
def test_expand_existing_varc_font(glyphName):
    """The expander handles the reference VARC font (varStore, internal axes)."""
    varcFont = TTFont(mutatorSansVARCPath)
    original = TTFont(mutatorSansPath)
    for location in locations:
        penA = RecordingPen()
        drawComponentsRecursively(original, glyphName, penA, location)
        penB = RecordingPen()
        drawVarCompositeGlyph(varcFont, glyphName, penB, location)
        # Contour order and start points differ between the two sources, and
        # VARC stores quantised integer deltas, so compare with tolerance.
        assertContoursClose(contourSignature(penA.value), contourSignature(penB.value))


def test_varc_save_and_reload_keeps_components():
    font = TTFont(mutatorSansPath)
    report = convertCompositesToVARC(font)
    buffer = io.BytesIO()
    font.save(buffer)
    buffer.seek(0)
    reloaded = TTFont(buffer)
    table = reloaded["VARC"].table
    assert list(table.Coverage.glyphs) == report["converted"]
    assert table.VarCompositeGlyphs.VarCompositeGlyph
    assert table.MultiVarStore is not None
