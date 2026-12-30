"""What the person allows AI agents to do, as chosen in Fontra Pak.

Fontra Pak writes a small file, and the server that comes with it reads that file
again for every call. So a choice counts at once, also for an agent that is already
connected. No file, or one that can't be read, means: not allowed.

This module is also used by the window of Fontra Pak, so it only needs Python.
"""

from __future__ import annotations

import json
import os
import pathlib
import sys
from dataclasses import dataclass, field

# Where the person finds this in Fontra Pak
ACCESS_MENU = "File > AI Agents" if sys.platform == "darwin" else "Settings > AI Agents"


def userDataFolder() -> pathlib.Path:
    """The folder of this user for data that isn't a document"""
    if sys.platform == "win32":
        base = os.environ.get("LOCALAPPDATA") or pathlib.Path.home() / "AppData/Local"
    elif sys.platform == "darwin":
        base = pathlib.Path.home() / "Library" / "Application Support"
    else:
        base = os.environ.get("XDG_STATE_HOME") or pathlib.Path.home() / ".local/state"
    return pathlib.Path(base) / "fontra-mcp"


def defaultAccessPath() -> pathlib.Path:
    configured = os.environ.get("FONTRA_MCP_ACCESS")
    if configured:
        return pathlib.Path(configured).expanduser()
    return userDataFolder() / "access.json"


@dataclass(frozen=True)
class Access:
    isAllowed: bool = False
    writesAllowed: bool = False
    folders: list[str] = field(default_factory=list)


def loadAccess(path: pathlib.Path | None = None) -> Access:
    try:
        data = json.loads((path or defaultAccessPath()).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return Access()
    if not isinstance(data, dict) or not isinstance(data.get("folders"), list):
        return Access()
    return Access(
        # Only what is exactly right counts
        isAllowed=data.get("isAllowed") is True,
        writesAllowed=data.get("writesAllowed") is True,
        folders=[
            folder
            for folder in data["folders"]
            if isinstance(folder, str) and os.path.isabs(folder)
        ],
    )


def saveAccess(access: Access, path: pathlib.Path | None = None) -> None:
    path = path or defaultAccessPath()
    path.parent.mkdir(parents=True, exist_ok=True)
    data = {
        "isAllowed": access.isAllowed,
        "writesAllowed": access.writesAllowed,
        "folders": access.folders,
    }
    # The server can read the file at any moment, so it must never be half written
    temporaryPath = path.with_name(path.name + ".new")
    temporaryPath.write_text(json.dumps(data, indent=2), encoding="utf-8")
    os.replace(temporaryPath, path)
