"""Export a font to another source format, without leaving incomplete files behind and
without losing data silently.

The export is written to a work folder next to the destination, checked, and only then
moved into place. If anything goes wrong, the destination is as it was before.
"""

from __future__ import annotations

import logging
import os
import pathlib
import shutil
import tempfile
from collections.abc import Iterator
from contextlib import aclosing, contextmanager
from copy import deepcopy
from dataclasses import dataclass, field, replace

from fontTools.designspaceLib import DesignSpaceDocument

from ..core.classes import VariableGlyph
from ..core.protocols import ReadableFontBackend
from ..core.strokeexpand import convertGlyphStrokesToShapes
from . import getFileSystemBackend, newFileSystemBackend
from .copy import copyFont
from .designspace import DesignspaceBackend

logger = logging.getLogger(__name__)

WORK_FOLDER_PREFIX = ".fontra-export-"


@dataclass(kw_only=True)
class ExportResult:
    path: pathlib.Path
    # What the user should know about the result, in plain language
    notes: list[str] = field(default_factory=list)


async def exportFont(
    sourceBackend: ReadableFontBackend,
    destPath: os.PathLike | str,
    workFolder: os.PathLike | str | None = None,
) -> ExportResult:
    destPath = pathlib.Path(destPath)
    notes: list[str] = []

    if destPath.suffix.lower() == ".ufo" and await _needsMultipleUFOs(sourceBackend):
        folderPath = _makeUniquePath(destPath.with_name(f"{destPath.stem} UFO"))
        with safeDestination(folderPath, workFolder) as tmpFolder:
            tmpFolder.mkdir()
            tmpPath = tmpFolder / f"{destPath.stem}.designspace"
            await _writeAndCheck(sourceBackend, tmpPath, notes)
            numUFOs = len(list(tmpFolder.glob("*.ufo")))
        notes.insert(
            0,
            "A UFO file holds a single style, and this is a variable font. It was "
            f"exported as the folder “{folderPath.name}” instead, with "
            f"{_plural(numUFOs, 'UFO file')} and a Designspace file that connects "
            "them. To get the whole variable font, open the Designspace file, or drop "
            "the folder on the home screen. Keep the files together.",
        )
        return ExportResult(path=folderPath, notes=notes)

    with safeDestination(destPath, workFolder) as tmpPath:
        await _writeAndCheck(sourceBackend, tmpPath, notes)

    return ExportResult(path=destPath, notes=notes)


async def _needsMultipleUFOs(sourceBackend: ReadableFontBackend) -> bool:
    axes = await sourceBackend.getAxes()
    return bool(axes.axes or axes.mappings)


async def _writeAndCheck(
    sourceBackend: ReadableFontBackend, path: pathlib.Path, notes: list[str]
) -> None:
    numConvertedStrokes = 0

    def processGlyph(glyph: VariableGlyph) -> VariableGlyph:
        nonlocal numConvertedStrokes
        glyph, numConverted = convertGlyphStrokesToShapes(splitSharedLayers(glyph))
        numConvertedStrokes += numConverted
        return glyph

    async with aclosing(newFileSystemBackend(path)) as destBackend:
        # A .fontra project can store anything the source has
        isFontraProject = path.suffix.lower() == ".fontra"
        await copyFont(
            sourceBackend,
            destBackend,
            notes=notes,
            processGlyph=None if isFontraProject else processGlyph,
        )
        if numConvertedStrokes:
            notes.append(
                "Other software doesn't know stroke weights, so "
                f"{_plural(numConvertedStrokes, 'line')} with a stroke weight became "
                "shapes in the exported file. Your own font still has the lines."
            )
        if path.suffix.lower() == ".designspace":
            # The UFOs only exist now, and new UFOs don't get all of the font info
            await destBackend.putFontInfo(await sourceBackend.getFontInfo())
        if isinstance(sourceBackend, DesignspaceBackend) and isinstance(
            destBackend, DesignspaceBackend
        ):
            destBackend.copyUnmodeledData(sourceBackend)
        nonStandardData = sorted(getattr(destBackend, "nonStandardData", ()))
        if nonStandardData:
            notes.append(
                "This format has no standard place for some of the data in this font: "
                f"{', '.join(nonStandardData)}. It is all in the exported file and "
                "Fontra reads it back, but other software will not see it."
                + (
                    " To use this font in other software, export it as Designspace or "
                    "UFO, too."
                    if path.suffix.lower() == ".rcjk"
                    else ""
                )
            )

    # Read the result from disk, to see what really was written
    async with aclosing(getFileSystemBackend(path)) as writtenBackend:
        notes.extend(await findMissingData(sourceBackend, writtenBackend))


def splitSharedLayers(glyph: VariableGlyph) -> VariableGlyph:
    """Give each source a layer of its own. Sources that share a layer can't be
    written to separate UFOs: all but one would end up without the glyph.
    """
    layers = dict(glyph.layers)
    sources = []
    usedLayerNames = set()
    for source in glyph.sources:
        if source.layerName in usedLayerNames:
            count = 1
            while (layerName := f"{source.layerName}#{count}") in layers:
                count += 1
            layers[layerName] = deepcopy(layers[source.layerName])
            source = replace(source, layerName=layerName)
        usedLayerNames.add(source.layerName)
        sources.append(source)
    return replace(glyph, sources=sources, layers=layers)


async def findMissingData(
    sourceBackend: ReadableFontBackend, writtenBackend: ReadableFontBackend
) -> list[str]:
    """Return a description of each kind of font data that `sourceBackend` has and
    `writtenBackend` has not, or has less of. The glyphs are only checked by name.
    """
    sourceCounts = await _countFontData(sourceBackend)
    writtenCounts = await _countFontData(writtenBackend)

    notes = []
    for name, sourceCount in sourceCounts.items():
        numMissing = sourceCount - writtenCounts.get(name, 0)
        if numMissing > 0:
            notes.append(
                f"Not everything could be stored in this format: {numMissing} of "
                f"{sourceCount} {name} left out."
            )

    if (await sourceBackend.getFeatures()).text.strip() and not (
        await writtenBackend.getFeatures()
    ).text.strip():
        notes.append(
            "Not everything could be stored in this format: the OpenType features "
            "were left out."
        )
    return notes


async def _countFontData(backend: ReadableFontBackend) -> dict[str, int]:
    axes = await backend.getAxes()
    substitutions = await backend.getConditionalSubstitutions()
    counts = {
        "glyphs": len(await backend.getGlyphMap()),
        "axes": len(axes.axes),
        "axis mappings": len(axes.mappings),
        "font sources": len(await backend.getSources()),
        "conditional substitution rules": len(substitutions.rules),
    }
    for kernType, kerning in (await backend.getKerning()).items():
        counts[f"kerning pairs ({kernType})"] = sum(
            any(value is not None for value in values)
            for rightDict in kerning.values.values()
            for values in rightDict.values()
        )
    return counts


#
# Moving the result into place
#


@contextmanager
def safeDestination(
    destPath: os.PathLike | str, workFolder: os.PathLike | str | None = None
) -> Iterator[pathlib.Path]:
    """Context manager that returns a temporary path to write to, with the same name
    as `destPath`. When the block ends without an error, what was written replaces
    `destPath`. Otherwise `destPath` stays as it is, and nothing is left behind.

    Pass `workFolder`, a not yet existing folder next to `destPath`, if this process
    may get killed, so another process can call `cleanUpWorkFolder()`.
    """
    destPath = pathlib.Path(destPath)
    if workFolder is None:
        workFolder = tempfile.mkdtemp(prefix=WORK_FOLDER_PREFIX, dir=destPath.parent)
    workFolder = pathlib.Path(workFolder)
    newFolder = workFolder / "new"
    newFolder.mkdir(parents=True)

    try:
        tmpPath = newFolder / destPath.name
        yield tmpPath
        if destPath.suffix.lower() == ".designspace":
            _moveDesignspace(tmpPath, destPath, workFolder)
        else:
            _replacePath(tmpPath, destPath, workFolder)
    finally:
        cleanUpWorkFolder(workFolder, destPath)


def cleanUpWorkFolder(
    workFolder: os.PathLike | str, destPath: os.PathLike | str
) -> None:
    """Delete the work folder. If the export was interrupted just when it was
    replacing an existing `destPath`, put that one back first.
    """
    workFolder = pathlib.Path(workFolder)
    destPath = pathlib.Path(destPath)
    previousPath = _getPreviousPath(workFolder, destPath)
    if previousPath.exists() and not destPath.exists():
        # If this fails, the exception makes us keep the work folder
        os.replace(previousPath, destPath)
    shutil.rmtree(workFolder, ignore_errors=True)


def _getPreviousPath(workFolder: pathlib.Path, destPath: pathlib.Path) -> pathlib.Path:
    return workFolder / "previous" / destPath.name


def _replacePath(
    tmpPath: pathlib.Path, destPath: pathlib.Path, workFolder: pathlib.Path
) -> None:
    if destPath.is_dir() or (tmpPath.is_dir() and destPath.exists()):
        # A folder can't be replaced in one step
        previousPath = _getPreviousPath(workFolder, destPath)
        previousPath.parent.mkdir()
        os.replace(destPath, previousPath)
    os.replace(tmpPath, destPath)


def _moveDesignspace(
    tmpPath: pathlib.Path, destPath: pathlib.Path, workFolder: pathlib.Path
) -> None:
    # The UFOs get a new name if there already is a UFO with that name, as it may
    # belong to another font.
    newPaths = {
        ufoPath.name: _makeUniquePath(destPath.with_name(ufoPath.name), "#")
        for ufoPath in sorted(tmpPath.parent.glob("*.ufo"))
    }

    if any(name != path.name for name, path in newPaths.items()):
        dsDoc = DesignSpaceDocument.fromfile(tmpPath)
        for source in dsDoc.sources:
            newName = newPaths[source.filename].name
            source.filename = newName
            source.path = os.fspath(tmpPath.with_name(newName))
        dsDoc.write(tmpPath)

    movedPaths: list[pathlib.Path] = []
    try:
        for name, newPath in newPaths.items():
            os.replace(tmpPath.with_name(name), newPath)
            movedPaths.append(newPath)
        _replacePath(tmpPath, destPath, workFolder)
    except BaseException:
        for path in movedPaths:
            shutil.rmtree(path, ignore_errors=True)
        raise


def _makeUniquePath(path: pathlib.Path, joiner: str = " ") -> pathlib.Path:
    uniquePath = path
    count = 1
    while uniquePath.exists():
        uniquePath = path.with_name(f"{path.stem}{joiner}{count}{path.suffix}")
        count += 1
    return uniquePath


def _plural(count: int, noun: str) -> str:
    return f"{count} {noun}" if count == 1 else f"{count} {noun}s"
