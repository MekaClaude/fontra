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
