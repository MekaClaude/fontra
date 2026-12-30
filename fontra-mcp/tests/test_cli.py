"""Tests for the CLI formatting helpers."""

from fontra_mcp.cli import _formatGlyphNotes


def test_formatGlyphNotes_tsv_flattens_whitespace():
    result = {
        "font": "Test.fontra",
        "count": 1,
        "truncated": False,
        "notes": [{"glyph": "A", "note": "line 1\nline\t2"}],
    }
    text = _formatGlyphNotes(result, "tsv")
    assert text == "glyph\tnote\nA\tline 1 line 2"


def test_formatGlyphNotes_markdown_acceptsNonStringNotes():
    result = {
        "font": "Test.fontra",
        "count": 1,
        "truncated": True,
        "notes": [{"glyph": "A", "note": 42}],
    }
    text = _formatGlyphNotes(result, "markdown")
    assert "## A" in text
    assert "42" in text
    assert "_Truncated" in text


def test_cli_draw_change_and_undo(tmp_path, capsys, monkeypatch):
    import json
    import pathlib
    import shutil

    import pytest

    from fontra_mcp.cli import main

    repoRoot = pathlib.Path(__file__).resolve().parents[2]
    shutil.copytree(
        repoRoot / "test-common" / "fonts" / "MutatorSans.fontra", tmp_path / "F.fontra"
    )
    monkeypatch.setenv("FONTRA_MCP_ALLOW_WRITES", "1")

    def run(*args):
        with pytest.raises(SystemExit) as excinfo:
            main(["--root", str(tmp_path), "--compact", *args])
        assert not excinfo.value.code
        return json.loads(capsys.readouterr().out)

    picture = tmp_path / "out.png"
    run("font", "draw", "F.fontra", "--text", "HA", "--output", str(picture))
    assert picture.read_bytes().startswith(b"\x89PNG")
    run("glyph", "copy", "F.fontra", "H", "H.new", "--write")
    assert run("font", "changes", "F.fontra")["count"] == 1
    assert run("font", "undo", "F.fontra", "--write")["written"]
    assert "H.new" not in run("font", "glyphs", "F.fontra")["codepoints"]
