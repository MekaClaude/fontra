"""The way back: every change the server makes is kept, so it can be undone.

Before the server writes to a font, it saves what was there in a history
folder *outside* the font. If that is not possible, the write does not happen.
The history survives a restart of the server.

The folder is `FONTRA_MCP_HISTORY`, or a per-user folder of the system.
"""

from __future__ import annotations

import hashlib
import json
import os
import pathlib
import time

from .access import userDataFolder

MAX_CHANGES_PER_FONT = 500


def defaultHistoryRoot() -> pathlib.Path:
    configured = os.environ.get("FONTRA_MCP_HISTORY")
    if configured:
        return pathlib.Path(configured).expanduser()
    return userDataFolder() / "history"


class Change:
    """One tool call that changes a font. Saved to disk before each write."""

    def __init__(self, folder: pathlib.Path, tool: str, fontPath: pathlib.Path):
        self.folder = folder
        self.path: pathlib.Path | None = None
        self.data = {
            "id": None,
            "tool": tool,
            "font": str(fontPath),
            "time": time.strftime("%Y-%m-%d %H:%M:%S"),
            "items": [],
        }

    def add(self, item: dict) -> dict:
        """Keep `item` (what was there before). Call this *before* writing."""
        self.data["items"].append(item)
        self.save()
        return item

    def save(self) -> None:
        if self.path is None:
            self._reserve()
        _writeJSON(self.path, self.data)

    def _reserve(self) -> None:
        self.folder.mkdir(parents=True, exist_ok=True)
        numbers = _numbers(self.folder)
        number = (numbers[-1] if numbers else 0) + 1
        while True:
            path = self.folder / f"{number:08d}.json"
            try:
                # "x": two servers can work on the same font
                with path.open("x", encoding="utf-8") as file:
                    file.write("{}")
                break
            except FileExistsError:
                number += 1
        self.path = path
        self.data["id"] = number
        for old in numbers[: max(0, len(numbers) + 1 - MAX_CHANGES_PER_FONT)]:
            (self.folder / f"{old:08d}.json").unlink(missing_ok=True)


class History:
    def __init__(self, root: str | pathlib.Path | None = None):
        self.root = pathlib.Path(root) if root is not None else defaultHistoryRoot()

    def folder(self, fontPath: pathlib.Path) -> pathlib.Path:
        digest = hashlib.sha256(os.path.normcase(str(fontPath)).encode()).hexdigest()
        return self.root / f"{fontPath.stem}-{digest[:12]}"

    def newChange(self, tool: str, fontPath: pathlib.Path) -> Change:
        return Change(self.folder(fontPath), tool, fontPath)

    def changes(self, fontPath: pathlib.Path) -> list[dict]:
        """All changes that were kept, oldest first."""
        folder = self.folder(fontPath)
        result = []
        for number in _numbers(folder):
            data = self.load(fontPath, number)
            if data is not None:
                result.append(data)
        return result

    def load(self, fontPath: pathlib.Path, number: int) -> dict | None:
        path = self.folder(fontPath) / f"{int(number):08d}.json"
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        return data if data.get("items") else None

    def markUndone(self, fontPath: pathlib.Path, number: int, by: int | None) -> None:
        data = self.load(fontPath, number)
        if data is not None:
            data["undoneBy"] = by
            _writeJSON(self.folder(fontPath) / f"{int(number):08d}.json", data)


def _numbers(folder: pathlib.Path) -> list[int]:
    if not folder.is_dir():
        return []
    return sorted(int(p.stem) for p in folder.glob("*.json") if p.stem.isdigit())


def _writeJSON(path: pathlib.Path, data: dict) -> None:
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    os.replace(temporary, path)
