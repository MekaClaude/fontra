"""Workflow output action for the pinned fontmake/ufo2ft export path."""

from __future__ import annotations

import logging
import os
import pathlib
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import AsyncGenerator

from ...backends.null import NullBackend
from ...core.protocols import ReadableFontBackend
from ..export import buildFontBundle
from . import ActionError, OutputProcessorProtocol, registerOutputAction

logger = logging.getLogger(__name__)


@registerOutputAction("fontmake-build")
@dataclass(kw_only=True)
class FontmakeBuild:
    """Build static + variable binaries, WOFF2 and editable sources.

    ``source`` is a designspace path, relative to the workflow config file.
    ``destination`` is a folder inside the workflow's ``--output-dir``.
    """

    source: str
    destination: str = "bundle"
    instances: bool = False
    familyName: str | None = None
    requireLayout: bool = True
    includeSource: bool = True
    input: ReadableFontBackend = field(init=False, default=NullBackend())
    sourcePath: pathlib.Path = field(init=False, default_factory=pathlib.Path)

    @asynccontextmanager
    async def connect(
        self, input: ReadableFontBackend
    ) -> AsyncGenerator[OutputProcessorProtocol, None]:
        # Workflow setup runs inside the config's parent directory.
        self.sourcePath = pathlib.Path(self.source).resolve()
        self.input = input
        try:
            yield self
        finally:
            self.input = NullBackend()
            await input.aclose()

    async def process(
        self, outputDir: os.PathLike = pathlib.Path(), *, continueOnError=False
    ) -> None:
        outputPath = pathlib.Path(outputDir).resolve() / self.destination
        result = buildFontBundle(
            self.sourcePath,
            outputPath,
            instances=self.instances,
            familyName=self.familyName,
            requireLayout=self.requireLayout,
            includeSource=self.includeSource,
        )
        if not result.ok:
            message = "fontmake export failed: " + " | ".join(result.errors)
            if continueOnError:
                logger.error(message)
            else:
                raise ActionError(message)
        else:
            logger.info(
                "exported %d binaries and %d WOFF2 files to %s",
                len(result.binaries),
                len(result.woff2Files),
                outputPath,
            )
