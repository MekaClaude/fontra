import pathlib
import shutil

import pytest

from fontra.workflow.export import buildFontBundle
from fontra.workflow.qa import checkFontFile

sourcePath = pathlib.Path(__file__).parent / "data" / "avar2" / "DemoAvar2.designspace"


@pytest.mark.skipif(shutil.which("fontmake") is None, reason="fontmake not installed")
def test_build_font_bundle(tmp_path):
    # DemoAvar2 is a small interpolation fixture with no GSUB/GPOS features;
    # the layout requirement is relaxed here, but remains on by default for
    # the guided studio's real export.
    result = buildFontBundle(
        sourcePath, tmp_path / "bundle", timeout=300, requireLayout=False
    )
    assert result.ok, result.errors
    names = {p.name for p in result.binaries}
    assert "DemoAvar2_Regular.ttf" in names
    assert "DemoAvar2_Regular.otf" in names
    assert "DemoAvar2-VF.ttf" in names
    assert len(result.woff2Files) == len(result.binaries)
    assert (tmp_path / "bundle" / "woff2" / "DemoAvar2-VF.woff2").is_file()
    assert (tmp_path / "bundle" / "source" / sourcePath.name).is_file()
    assert any(p.suffix == ".ufo" for p in result.sourceFiles)
    # The web files must survive the same structural gate as the binaries.
    for woff2Path in result.woff2Files:
        assert checkFontFile(woff2Path, runFontBakery=False, requireLayout=False).ok


@pytest.mark.skipif(shutil.which("fontmake") is None, reason="fontmake not installed")
def test_build_font_bundle_discards_stale_outputs(tmp_path):
    bundle = tmp_path / "bundle"
    for directoryName in ("static", "variable", "woff2"):
        (bundle / directoryName).mkdir(parents=True)
    staleBinary = bundle / "static" / "Stale.ttf"
    staleWeb = bundle / "woff2" / "Stale.woff2"
    staleBinary.write_bytes(b"not a font")
    staleWeb.write_bytes(b"not a font")

    result = buildFontBundle(sourcePath, bundle, requireLayout=False)
    assert result.ok, result.errors
    assert "Stale.ttf" not in {p.name for p in result.binaries}
    assert "Stale.woff2" not in {p.name for p in result.woff2Files}
    assert not staleBinary.exists()
    assert not staleWeb.exists()


@pytest.mark.asyncio
@pytest.mark.skipif(shutil.which("fontmake") is None, reason="fontmake not installed")
async def test_export_output_action(tmp_path):
    from fontra.workflow.workflow import Workflow

    config = {
        "steps": [
            {
                "output": "fontmake-build",
                "source": str(sourcePath),
                "destination": "bundle",
                "requireLayout": False,
            }
        ]
    }
    workflow = Workflow(config=config, parentDir=tmp_path)
    async with workflow.endPoints() as endPoints:
        for output in endPoints.outputs:
            await output.process(tmp_path)
    assert (tmp_path / "bundle" / "variable" / "DemoAvar2-VF.ttf").is_file()
    assert (tmp_path / "bundle" / "woff2" / "DemoAvar2-VF.woff2").is_file()


def test_export_rejects_non_designspace_source(tmp_path):
    result = buildFontBundle(tmp_path / "Font.ufo", tmp_path / "bundle")
    assert not result.ok
    assert "designspace" in result.errors[0]


@pytest.mark.asyncio
@pytest.mark.skipif(shutil.which("fontmake") is None, reason="fontmake not installed")
async def test_export_output_action_builds_the_filtered_input(tmp_path):
    from fontTools.ttLib import TTFont

    from fontra.workflow.workflow import Workflow

    # No `source`: the export builds what the earlier steps produced, so a
    # filter in front of it changes the binaries.
    config = {
        "steps": [
            {"input": "fontra-read", "source": str(sourcePath)},
            {"filter": "set-font-info", "fontInfo": {"designer": "Filtered Step"}},
            {
                "output": "fontmake-build",
                "destination": "bundle",
                "familyName": "DemoAvar2",
                "requireLayout": False,
            },
        ]
    }
    workflow = Workflow(config=config, parentDir=tmp_path)
    async with workflow.endPoints() as endPoints:
        for output in endPoints.outputs:
            await output.process(tmp_path)
    assert (tmp_path / "bundle-source" / "DemoAvar2.designspace").is_file()
    variable = list((tmp_path / "bundle" / "variable").glob("*.ttf"))
    assert variable, "no variable font was built"
    # nameID 9 is the designer: it only exists because the filter set it.
    assert TTFont(variable[0])["name"].getDebugName(9) == "Filtered Step"


def test_export_reports_family_name_for_designspace(tmp_path):
    # fontmake rejects --family-name with a designspace; fail with a clear
    # message before running it.
    result = buildFontBundle(sourcePath, tmp_path / "bundle", familyName="Other")
    assert not result.ok
    assert "familyName" in result.errors[0]
