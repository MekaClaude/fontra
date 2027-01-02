"""Explain to the user why something could not be written: which folder it is about, and
what to do. Clients translate the text with the key and the arguments.
"""

from __future__ import annotations

import errno
import os
import pathlib
import sys
from dataclasses import dataclass

# The same texts are in the language files of the client (`write-error.<key>`), and in
# translations.py of Fontra Pak
writeErrorTexts = {
    "no-access": (
        "Fontra isn’t allowed to write in the folder “%0”.\n\n"
        "Check the permissions of the folder, or use another one."
    ),
    "no-access-mac": (
        "Fontra isn’t allowed to write in the folder “%0”.\n\n"
        "You can allow it in System Settings > Privacy & Security > Files & Folders, "
        "or use another folder."
    ),
    "no-access-windows": (
        "Fontra isn’t allowed to write in the folder “%0”.\n\n"
        "Check the permissions of the folder, or use another one. If Windows protects "
        "this folder, allow Fontra in Windows Security > Ransomware protection."
    ),
    "read-only": (
        "The disk with the folder “%0” can only be read.\n\n"
        "Use a folder on another disk."
    ),
    "disk-full": (
        "The disk with the folder “%0” is full.\n\nMake some space, and try again."
    ),
    "in-use": "Another program is using “%0”.\n\nClose it there, and try again.",
    "missing": (
        "The folder “%0” can’t be found.\n\n"
        "It may have been moved or renamed, or its disk may not be connected."
    ),
    "other": "Fontra can’t write in the folder “%0”.\n\n%1",
    "unknown": "%0",
}


@dataclass(kw_only=True, frozen=True)
class WriteErrorDescription:
    key: str
    arguments: list[str]

    def __str__(self) -> str:
        text = writeErrorTexts[self.key]
        for index, argument in enumerate(self.arguments):
            text = text.replace(f"%{index}", argument)
        return text


def describeWriteError(
    error: BaseException, fontPath: os.PathLike | str
) -> WriteErrorDescription:
    if not isinstance(error, OSError):
        return WriteErrorDescription(key="unknown", arguments=[repr(error)])

    fontPath = pathlib.Path(fontPath)
    path = _getErrorPath(error)
    if path is None or path == fontPath or fontPath in path.parents:
        # The files inside a font are of no interest to the user
        path = fontPath
        folder = fontPath.parent
    else:
        folder = path if path.is_dir() else path.parent

    key = _getKey(error)
    if key == "in-use":
        return WriteErrorDescription(key=key, arguments=[str(path)])

    existingFolder = folder
    while not existingFolder.is_dir() and existingFolder != existingFolder.parent:
        existingFolder = existingFolder.parent

    if error.errno == errno.ENOENT and existingFolder != folder:
        key = "missing"
    else:
        # A new folder can't be made in the one that does exist
        folder = existingFolder
    arguments = [str(folder)]
    if key == "other":
        arguments.append(error.strerror or str(error) or repr(error))
    return WriteErrorDescription(key=key, arguments=arguments)


def _getErrorPath(error: OSError) -> pathlib.Path | None:
    # When moving or copying, the second one is the destination
    for name in [error.filename2, error.filename]:
        if isinstance(name, (str, os.PathLike)) and os.path.isabs(name):
            return pathlib.Path(name)
    return None


def _getKey(error: OSError) -> str:
    if getattr(error, "winerror", None) in {32, 33}:  # sharing or lock violation
        return "in-use"
    if error.errno == errno.EPERM and sys.platform == "darwin":
        # What macOS answers for a folder that an app has no access to. When it is
        # about the permissions of the folder itself, it is EACCES.
        return "no-access-mac"
    if error.errno in {errno.EPERM, errno.EACCES}:
        return "no-access-windows" if sys.platform == "win32" else "no-access"
    if error.errno == errno.EROFS:
        return "read-only"
    if error.errno in {errno.ENOSPC, getattr(errno, "EDQUOT", errno.ENOSPC)}:
        return "disk-full"
    return "other"
