"""Noticing edits that others make to a font's files, and staying in the roots.

The font can be open in the app while an agent works on it. The app saves
each edit right away, so comparing the files with the last look tells whether
something changed. This is done at the start of each call instead of with a
file watcher: a watcher reports a change a moment later, which is too late for
a write that is about to happen.
"""

from __future__ import annotations

import os
import pathlib
import re
import time
from urllib.parse import unquote
from xml.sax.saxutils import unescape

import yaml

# A file that was changed less than this many seconds ago may still be being
# written.
SETTLE_TIME = 0.15

Signature = tuple[int, int]


def scanFont(fontPath: pathlib.Path) -> dict[str, Signature]:
    """Return {path: (modification time, size)} for the files of a font."""
    files: dict[str, Signature] = {}
    if fontPath.suffix.lower() == ".designspace":
        _addFile(files, fontPath)
        for ufoPath in designspaceSources(fontPath):
            _addFolder(files, os.fspath(ufoPath))
    elif fontPath.is_dir():
        _addFolder(files, os.fspath(fontPath))
    else:
        _addFile(files, fontPath)
    return files


def _addFile(files: dict[str, Signature], path: pathlib.Path) -> None:
    try:
        st = path.stat()
    except OSError:
        return
    files[os.fspath(path)] = (st.st_mtime_ns, st.st_size)


def _addFolder(files: dict[str, Signature], folder: str) -> None:
    try:
        with os.scandir(folder) as entries:
            for entry in entries:
                try:
                    if entry.is_dir():
                        _addFolder(files, entry.path)
                    else:
                        st = entry.stat()
                        files[entry.path] = (st.st_mtime_ns, st.st_size)
                except OSError:
                    continue  # removed while we were looking
    except OSError:
        return


def changedPaths(
    old: dict[str, Signature], new: dict[str, Signature]
) -> tuple[set[str], set[str], set[str]]:
    """Return (added, modified, deleted)"""
    return (
        new.keys() - old.keys(),
        {path for path in new.keys() & old.keys() if new[path] != old[path]},
        old.keys() - new.keys(),
    )


def isSettled(paths: set[str], files: dict[str, Signature]) -> bool:
    now = time.time()
    return not any(
        0 <= now - files[path][0] / 1e9 < SETTLE_TIME for path in paths if path in files
    )


def designspaceSources(path: pathlib.Path) -> list[pathlib.Path]:
    try:
        text = path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return []
    names = re.findall(r"""<source\b[^>]*?\bfilename\s*=\s*["']([^"']*)["']""", text)
    entities = {"&quot;": '"', "&apos;": "'"}
    return sorted(
        {
            pathlib.Path(os.path.normpath(path.parent / unescape(name, entities)))
            for name in names
        }
    )


def referencedPaths(path: pathlib.Path) -> list[pathlib.Path]:
    """Files outside `path` itself that opening this font would read or write."""
    suffix = path.suffix.lower()
    if suffix == ".designspace":
        return designspaceSources(path)
    if suffix == ".yaml":
        try:
            data = yaml.safe_load(path.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError, yaml.YAMLError):
            return []
        return [
            pathlib.Path(os.path.normpath(path.parent / unquote(text)))
            for text in _strings(data)
            if len(text) < 1000
            and "\n" not in text
            and "\x00" not in text
            and ("/" in text or "\\" in text or "." in text)
        ]
    return []


def _strings(data):
    if isinstance(data, str):
        yield data
    elif isinstance(data, dict):
        for value in data.values():
            yield from _strings(value)
    elif isinstance(data, list):
        for value in data:
            yield from _strings(value)
