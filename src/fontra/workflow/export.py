"""Export UFO/designspace sources to a shippable font bundle.

The toolchain is deliberately pinned to fontmake + ufo2ft + fontTools:

* static TTF and OTF from the designspace's masters (or its instances with
  ``instances=True``);
* a variable TTF from the designspace's variable fonts;
* WOFF2 wrappers for every binary, produced by fontTools' WOFF2 writer;
* an editable ``source/`` copy of the designspace and its UFO masters.

No fontc, avar2 or hinting is involved: those are compatibility traps for the
"works in any app" target of the first increment.
"""

from __future__ import annotations

import logging
import os
import pathlib
import shutil
import subprocess
from dataclasses import dataclass, field

from fontTools.designspaceLib import DesignSpaceDocument
from fontTools.ttLib import TTFont

from .qa import checkFontFile

logger = logging.getLogger(__name__)


@dataclass
class ExportResult:
    binaries: list[pathlib.Path] = field(default_factory=list)
    woff2Files: list[pathlib.Path] = field(default_factory=list)
    sourceFiles: list[pathlib.Path] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors


def _runFontmake(
    executable: str,
    sourcePath: pathlib.Path,
    outputDir: pathlib.Path,
    arguments: list[str],
    timeout: int,
) -> str | None:
    command = [
        executable,
        "-m",
        str(sourcePath),
        *arguments,
        "--output-dir",
        str(outputDir),
    ]
    try:
        completed = subprocess.run(
            command, capture_output=True, text=True, timeout=timeout, check=False
        )
    except (subprocess.TimeoutExpired, OSError) as e:
        return f"fontmake failed to run: {e}"
    if completed.returncode != 0:
        return f"fontmake exited {completed.returncode}: {completed.stderr[-2000:]}"
    return None


def buildFontBundle(
    source: os.PathLike | str,
    outputDir: os.PathLike | str,
    *,
    instances: bool = False,
    familyName: str | None = None,
    timeout: int = 600,
    fontmakeExecutable: str = "fontmake",
    includeSource: bool = True,
    requireLayout: bool = True,
) -> ExportResult:
    """Build static + variable binaries, WOFF2 web files and editable sources."""
    sourcePath = pathlib.Path(source).resolve()
    outputDir = pathlib.Path(outputDir).resolve()
    result = ExportResult()
    if sourcePath.suffix.lower() != ".designspace":
        result.errors.append("export source must be a .designspace file")
        return result
    if not sourcePath.is_file():
        result.errors.append(f"designspace not found: {sourcePath}")
        return result
    if familyName:
        # fontmake refuses --family-name for a designspace source, which is
        # the only kind this builds from: say so instead of running it.
        result.errors.append(
            "familyName cannot rename a designspace build; set the family name "
            "in the font info, or leave out `source` on the export step"
        )
        return result

    outputDir.mkdir(parents=True, exist_ok=True)
    staticDir = outputDir / "static"
    variableDir = outputDir / "variable"
    webDir = outputDir / "woff2"
    # The bundle is a build artifact: start from empty directories so files
    # left by an earlier build cannot be mistaken for fresh output.
    for directory in (staticDir, variableDir, webDir):
        if directory.exists():
            shutil.rmtree(directory)
        directory.mkdir(parents=True)

    commonArguments = ["-o", "ttf", "otf"]
    if instances:
        commonArguments.append("-i")

    error = _runFontmake(
        fontmakeExecutable, sourcePath, staticDir, commonArguments, timeout
    )
    if error is not None:
        result.errors.append(error)
    error = _runFontmake(
        fontmakeExecutable,
        sourcePath,
        variableDir,
        ["-o", "variable"],
        timeout,
    )
    if error is not None:
        result.errors.append(error)

    for fontPath in sorted(
        [*staticDir.glob("*.ttf"), *staticDir.glob("*.otf"), *variableDir.glob("*.ttf")]
    ):
        qa = checkFontFile(fontPath, runFontBakery=False, requireLayout=requireLayout)
        if not qa.ok:
            result.errors.append(
                f"built font failed structural QA: {fontPath}: {qa.errors}"
            )
            continue
        result.binaries.append(fontPath)
        woff2Path = webDir / (fontPath.stem + ".woff2")
        font = TTFont(fontPath)
        try:
            font.flavor = "woff2"
            font.save(woff2Path)
        except Exception as e:
            result.errors.append(f"WOFF2 conversion failed for {fontPath}: {e}")
        finally:
            font.close()
        if woff2Path.is_file():
            webQA = checkFontFile(
                woff2Path, runFontBakery=False, requireLayout=requireLayout
            )
            if webQA.ok:
                result.woff2Files.append(woff2Path)
            else:
                result.errors.append(
                    f"WOFF2 failed structural QA: {woff2Path}: {webQA.errors}"
                )
                woff2Path.unlink()

    if includeSource:
        try:
            sourceDir = outputDir / "source"
            if sourceDir.exists():
                shutil.rmtree(sourceDir)
            result.sourceFiles = _copyEditableSource(sourcePath, sourceDir)
        except (OSError, ValueError) as e:
            result.errors.append(f"could not copy editable source: {e}")

    return result


def _copyEditableSource(
    sourcePath: pathlib.Path, destination: pathlib.Path
) -> list[pathlib.Path]:
    """Copy the designspace and its UFO masters so the family stays editable."""
    document = DesignSpaceDocument.fromfile(sourcePath)
    destination.mkdir(parents=True, exist_ok=True)
    copied = [shutil.copy2(sourcePath, destination / sourcePath.name)]
    for sourceDescriptor in document.sources:
        ufoPath = (sourcePath.parent / sourceDescriptor.path).resolve()
        if not ufoPath.is_dir():
            continue
        target = destination / ufoPath.name
        if not target.exists():
            shutil.copytree(ufoPath, target)
        copied.append(target)
    for featurePath in sourcePath.parent.glob("*.fea"):
        copied.append(shutil.copy2(featurePath, destination / featurePath.name))
    return copied
