"""The export QA gate.

fontTools reads and writes fonts; it is not a conformance checker. This module
combines three checks before a font is allowed to ship:

1. ``TTFont(checkChecksums=2)`` with every table forced to load, so a bad
   checksum fails instead of logging a warning;
2. a TTX XML round-trip (saveXML → importXML → binary → re-open) so tables that
   cannot survive the round-trip are caught;
3. Font Bakery's generic ``check-universal`` profile, whose JSON report gives
   a machine-readable PASS/FAIL/ERROR summary.

The Font Bakery check is a subprocess with a timeout and ``--skip-network``:
a slow or hung check must not stall the workflow or reach out to the network.
"""

from __future__ import annotations

import json
import logging
import os
import pathlib
import shutil
import subprocess
from dataclasses import dataclass, field
from io import BytesIO
from typing import Any

from fontTools.ttLib import TTFont, TTLibError

logger = logging.getLogger(__name__)

coreTables = frozenset({"cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post"})
outlineTables = frozenset({"glyf", "loca", "CFF ", "CFF2"})
layoutTables = frozenset({"GSUB", "GPOS", "GDEF"})
variableTables = frozenset({"fvar", "STAT"})


@dataclass
class QAResult:
    fontPath: pathlib.Path
    ok: bool
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    tableCount: int = 0
    fontBakeryResult: dict[str, int] | None = None
    reportPath: pathlib.Path | None = None


def _readAllTables(font: TTFont) -> None:
    """SFNTReader validates checksums lazily, on table access."""
    for tag in list(font.reader.keys()):
        _ = font.reader[tag]


def checkFontFile(
    fontPath: os.PathLike | str,
    *,
    profile: str = "universal",
    runFontBakery: bool = True,
    requireLayout: bool = True,
    reportPath: os.PathLike | str | None = None,
    timeout: int = 300,
    fontbakeryExecutable: str = "fontbakery",
) -> QAResult:
    """Check one binary font; return a structured result, never raise on QA failures."""
    fontPath = pathlib.Path(fontPath)
    result = QAResult(fontPath=fontPath, ok=False)

    if not fontPath.is_file():
        result.errors.append(f"font file not found: {fontPath}")
        return result

    try:
        font = TTFont(fontPath, checkChecksums=2)
        _readAllTables(font)
        tags = set(font.keys()) - {"GlyphOrder"}
        result.tableCount = len(tags)
    except (AssertionError, TTLibError, OSError, ValueError) as e:
        result.errors.append(f"TTFont(checkChecksums=2) failed: {e}")
        return result

    missing = sorted(coreTables - tags)
    if missing:
        result.errors.append("missing required tables: " + ", ".join(missing))
    if not (tags & outlineTables):
        result.errors.append("no outline tables (expected glyf/loca or CFF/CFF2)")
    if requireLayout:
        missing = sorted(layoutTables - tags)
        if missing:
            result.errors.append(
                "missing OpenType layout tables: " + ", ".join(missing)
            )
    if "fvar" in tags:
        missing = sorted(variableTables - tags)
        if missing:
            result.errors.append("variable font missing tables: " + ", ".join(missing))
        if not ({"gvar", "CFF2"} & tags):
            result.errors.append("variable font has no outline variation table")
        if "HVAR" not in tags:
            result.warnings.append("variable font has no HVAR table")
    if font.flavor == "woff2" and "DSIG" in tags:
        result.errors.append("WOFF2 font must not contain a DSIG table")

    # TTX round-trip: decompile to XML, recompile, then check the binary again.
    try:
        xml = BytesIO()
        font.saveXML(xml)
        xml.seek(0)
        roundTripped = TTFont()
        roundTripped.importXML(xml)
        binary = BytesIO()
        roundTripped.save(binary)
        binary.seek(0)
        reopened = TTFont(binary, checkChecksums=2)
        _readAllTables(reopened)
        if set(reopened.keys()) - {"GlyphOrder"} != tags:
            result.errors.append("TTX round-trip changed the table set")
    except (AssertionError, TTLibError, OSError, ValueError) as e:
        result.errors.append(f"TTX round-trip failed: {e}")
    finally:
        font.close()

    if result.errors:
        # No point running a slow external checker on a font we already know
        # is broken; the report would be long and the failure is already clear.
        return result

    if not runFontBakery:
        result.ok = True
        return result

    if shutil.which(fontbakeryExecutable) is None:
        result.errors.append(
            f"{fontbakeryExecutable} not found on PATH; install fontbakery to run the QA gate"
        )
        return result

    if reportPath is None:
        reportPath = fontPath.with_suffix(fontPath.suffix + ".fontbakery.json")
    reportPath = pathlib.Path(reportPath)
    reportPath.parent.mkdir(parents=True, exist_ok=True)

    command = [
        fontbakeryExecutable,
        f"check-{profile}",
        str(fontPath),
        "--json",
        str(reportPath),
        "--skip-network",
        "-q",
        "-e",
        "FAIL",
    ]
    try:
        completed = subprocess.run(
            command,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired:
        result.errors.append(f"fontbakery timed out after {timeout}s")
        return result
    except OSError as e:
        result.errors.append(f"could not run fontbakery: {e}")
        return result

    result.reportPath = reportPath
    try:
        report = json.loads(reportPath.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        result.errors.append(
            f"could not read fontbakery report: {e}; stdout: {completed.stdout!r}"
        )
        return result

    summary = report.get("result", {}) if isinstance(report, dict) else {}
    result.fontBakeryResult = {str(k): int(v) for k, v in summary.items()}
    failures = result.fontBakeryResult.get("FAIL", 0) + result.fontBakeryResult.get(
        "ERROR", 0
    )
    if failures or completed.returncode != 0:
        result.errors.append(
            f"fontbakery {profile} profile reported {failures} failure(s) "
            f"(exit code {completed.returncode}); see {reportPath}"
        )
    warnings = result.fontBakeryResult.get("WARN", 0)
    if warnings:
        result.warnings.append(f"fontbakery reported {warnings} warning(s)")
    result.ok = not result.errors
    return result
