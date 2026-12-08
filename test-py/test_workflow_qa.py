import pathlib
import shutil
import tempfile

import pytest
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib import TTFont

from fontra.workflow.qa import checkFontFile

fontPath = pathlib.Path(__file__).parent / "data" / "mutatorsans" / "MutatorSans.ttf"


def makeMinimalFont(path):
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder([".notdef", "A"])
    fb.setupCharacterMap({65: "A"})
    fb.setupHorizontalMetrics({".notdef": (500, 0), "A": (500, 0)})
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupNameTable({"familyName": "QA Test", "styleName": "Regular"})
    fb.setupOS2()
    fb.setupPost()
    from fontTools.pens.ttGlyphPen import TTGlyphPen

    pen = TTGlyphPen(None)
    pen.moveTo((0, 0))
    pen.lineTo((500, 0))
    pen.lineTo((500, 700))
    pen.closePath()
    fb.setupGlyf({".notdef": pen.glyph(), "A": pen.glyph()})
    fb.save(path)


def test_qa_accepts_a_complete_font():
    result = checkFontFile(fontPath, runFontBakery=False)
    assert result.ok
    assert result.errors == []


def test_qa_detects_bad_checksum(tmp_path):
    brokenPath = tmp_path / "broken.ttf"
    source = TTFont(fontPath, checkChecksums=2)
    offset = source.reader.tables["glyf"].offset
    data = bytearray(fontPath.read_bytes())
    data[offset + 20] ^= 0xFF
    brokenPath.write_bytes(data)
    result = checkFontFile(brokenPath, runFontBakery=False)
    assert not result.ok
    assert any("checksum" in message for message in result.errors)


def test_qa_requires_layout_tables(tmp_path):
    minimalPath = tmp_path / "minimal.ttf"
    makeMinimalFont(minimalPath)
    result = checkFontFile(minimalPath, runFontBakery=False)
    assert not result.ok
    assert any("GSUB" in message for message in result.errors)
    assert any("GPOS" in message for message in result.errors)


def test_qa_ttx_round_trip_preserves_tables():
    result = checkFontFile(fontPath, runFontBakery=False)
    assert result.tableCount > 0
    assert "TTX round-trip" not in " ".join(result.errors)


@pytest.mark.asyncio
@pytest.mark.skipif(
    shutil.which("fontbakery") is None, reason="fontbakery CLI not installed"
)
async def test_qa_output_action_fails_the_workflow(tmp_path):
    from fontra.workflow.actions import ActionError
    from fontra.workflow.workflow import Workflow

    shutil.copy(fontPath, tmp_path / "Font.ttf")
    config = {
        "steps": [
            {"output": "qa-check", "files": ["Font.ttf"], "reportDir": "qa-reports"}
        ]
    }
    workflow = Workflow(config=config, parentDir=tmp_path)
    async with workflow.endPoints() as endPoints:
        with pytest.raises(ActionError, match="QA gate failed"):
            for output in endPoints.outputs:
                await output.process(tmp_path)
    assert (tmp_path / "qa-reports" / "Font.ttf.json").is_file()


@pytest.mark.asyncio
@pytest.mark.skipif(
    shutil.which("fontbakery") is None, reason="fontbakery CLI not installed"
)
async def test_qa_output_action_expands_file_patterns(tmp_path):
    from fontra.workflow.actions import ActionError
    from fontra.workflow.workflow import Workflow

    shutil.copy(fontPath, tmp_path / "Font.ttf")
    config = {
        "steps": [{"output": "qa-check", "files": ["*.ttf"], "reportDir": "qa-reports"}]
    }
    workflow = Workflow(config=config, parentDir=tmp_path)
    async with workflow.endPoints() as endPoints:
        with pytest.raises(ActionError, match="QA gate failed"):
            for output in endPoints.outputs:
                await output.process(tmp_path)
    assert (tmp_path / "qa-reports" / "Font.ttf.json").is_file()


@pytest.mark.skipif(
    shutil.which("fontbakery") is None, reason="fontbakery CLI not installed"
)
def test_qa_runs_font_bakery_gate(tmp_path):
    # MutatorSans has the required tables but fails several Font Bakery checks.
    result = checkFontFile(fontPath, reportPath=tmp_path / "report.json")
    assert not result.ok
    assert result.fontBakeryResult is not None
    assert result.fontBakeryResult.get("FAIL", 0) > 0
    assert (tmp_path / "report.json").is_file()
