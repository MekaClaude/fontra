import errno
import json
import pathlib
import re

import pytest

from fontra.core import writeerrors
from fontra.core.writeerrors import describeWriteError, writeErrorTexts

langFolder = (
    pathlib.Path(__file__).parents[1] / "src-js" / "fontra-core" / "assets" / "lang"
)


@pytest.mark.parametrize(
    "platform, number, expectedKey",
    [
        ("darwin", errno.EPERM, "no-access-mac"),
        ("darwin", errno.EACCES, "no-access"),
        ("linux", errno.EPERM, "no-access"),
        ("win32", errno.EACCES, "no-access-windows"),
        ("linux", errno.EROFS, "read-only"),
        ("linux", errno.ENOSPC, "disk-full"),
        ("linux", errno.EIO, "other"),
    ],
)
def test_key(tmp_path, monkeypatch, platform, number, expectedKey):
    monkeypatch.setattr(writeerrors.sys, "platform", platform)
    fontPath = tmp_path / "Font.fontra"
    # Without a file name, inside the font, and in a folder that can't be made
    for path in [None, fontPath / "glyphs" / "A.json", tmp_path / "New" / "Font.ufo"]:
        error = OSError(number, "the reason", *([str(path)] if path else []))
        description = describeWriteError(error, fontPath)
        assert description.key == expectedKey
        assert description.arguments[0] == str(tmp_path)
        assert str(tmp_path) in str(description)
        assert "%" not in str(description)


def test_missingFolder(tmp_path):
    fontPath = tmp_path / "gone" / "Font.fontra"
    error = FileNotFoundError(errno.ENOENT, "not found", str(fontPath))
    description = describeWriteError(error, fontPath)
    assert (description.key, description.arguments) == ("missing", [str(fontPath.parent)])


def test_fileInUse(tmp_path):
    error = PermissionError(errno.EACCES, "in use", str(tmp_path / "Other.ttf"))
    error.winerror = 32
    description = describeWriteError(error, tmp_path / "Font.fontra")
    assert description.key == "in-use"
    assert description.arguments == [str(tmp_path / "Other.ttf")]


def test_otherErrors(tmp_path):
    assert str(describeWriteError(ValueError("x"), tmp_path)) == "ValueError('x')"
    assert "disk full" in str(describeWriteError(OSError("disk full"), tmp_path / "F"))


@pytest.mark.parametrize("language", ["en", "fr"])
def test_clientHasTheTexts(language):
    source = (langFolder / f"{language}.js").read_text(encoding="utf-8")
    texts = {
        key: json.loads(text)
        for key, text in re.findall(r'"write-error\.([\w.-]+)":\s+("(?:[^"\\]|\\.)*")', source)
    }
    for key, text in writeErrorTexts.items():
        assert re.findall(r"%\d", texts[key]) == re.findall(r"%\d", text)
        if language == "en":
            assert texts[key] == text
    assert {"edit", "edit.title", "automatic", "automatic.title"} <= texts.keys()
