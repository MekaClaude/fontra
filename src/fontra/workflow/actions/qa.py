"""Workflow output action that gates a build on font QA."""

from __future__ import annotations

import glob
import logging
import os
import pathlib
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import AsyncGenerator

from ...backends.null import NullBackend
from ...core.protocols import ReadableFontBackend
from ...core.security import ensurePathContained
from ..qa import checkFontFile
from . import ActionError, OutputProcessorProtocol, registerOutputAction

logger = logging.getLogger(__name__)


@registerOutputAction("qa-check")
@dataclass(kw_only=True)
class QACheck:
    """Run the QA gate over the binaries produced earlier in the workflow.

    ``files`` are relative to the workflow's ``--output-dir`` and may contain
    ``*`` patterns, so one step can gate a whole bundle. The step fails the
    workflow (unless ``--continue-on-error``) when any font does not pass.
    """

    files: list[str]
    profile: str = "universal"
    reportDir: str = "qa-reports"
    requireLayout: bool = True
    input: ReadableFontBackend = field(init=False, default=NullBackend())

    @asynccontextmanager
    async def connect(
        self, input: ReadableFontBackend
    ) -> AsyncGenerator[OutputProcessorProtocol, None]:
        self.input = input
        try:
            yield self
        finally:
            self.input = NullBackend()
            await input.aclose()

    async def process(
        self, outputDir: os.PathLike = pathlib.Path(), *, continueOnError=False
    ) -> None:
        outputDir = pathlib.Path(outputDir).resolve()
        reportDir = outputDir / self.reportDir
        failures = []
        checked: set[pathlib.Path] = set()
        for fileName in self.files:
            try:
                pattern = ensurePathContained(outputDir, outputDir / fileName)
                matches = [pathlib.Path(p) for p in sorted(glob.glob(str(pattern)))]
                if not matches:
                    raise ValueError(f"no font files matched: {fileName}")
                fontPaths = [ensurePathContained(outputDir, match) for match in matches]
            except ValueError as e:
                failures.append(str(e))
                continue
            for fontPath in fontPaths:
                if not fontPath.is_file() or fontPath in checked:
                    continue
                checked.add(fontPath)
                result = checkFontFile(
                    fontPath,
                    profile=self.profile,
                    requireLayout=self.requireLayout,
                    reportPath=reportDir / (fontPath.name + ".json"),
                )
                if result.ok:
                    logger.info("QA passed: %s", fontPath)
                else:
                    logger.error(
                        "QA failed: %s: %s", fontPath, "; ".join(result.errors)
                    )
                    failures.append(f"{fontPath.name}: {'; '.join(result.errors)}")
        if failures and not continueOnError:
            raise ActionError("QA gate failed: " + " | ".join(failures))
