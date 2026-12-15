"""Workflow output action for the pinned fontmake/ufo2ft export path."""

from __future__ import annotations

import logging
import os
import pathlib
import re
import shutil
from contextlib import aclosing, asynccontextmanager
from dataclasses import dataclass, field
from typing import AsyncGenerator

from ...backends import newFileSystemBackend
from ...backends.copy import copyFont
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
    When it is left out, the build uses the workflow's own input instead: the
    font as the previous steps left it (after the automation filters, for
    instance) is written to ``<destination>-source/`` as a designspace first,
    and that is what fontmake builds. Without this the filters in front of an
    export step had no effect on the binaries.
    ``destination`` is a folder inside the workflow's ``--output-dir``.
    """

    source: str | None = None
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
        if self.source is not None:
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
        sourcePath = (
            self.sourcePath
            if self.source is not None
            else await self._writeInputAsDesignspace(
                outputPath, continueOnError=continueOnError
            )
        )
        result = buildFontBundle(
            sourcePath,
            outputPath,
            instances=self.instances,
            familyName=self.familyName if self.source is not None else None,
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

    async def _writeInputAsDesignspace(
        self, outputPath: pathlib.Path, *, continueOnError: bool
    ) -> pathlib.Path:
        stem = re.sub(r"[^A-Za-z0-9._-]+", "-", self.familyName or "") or "Font"
        sourcePath = (
            outputPath.parent / f"{outputPath.name}-source" / f"{stem}.designspace"
        )
        # The folder is this step's own scratch output: start it empty so an
        # earlier run's designspace cannot be reused or block the write.
        if sourcePath.parent.exists():
            shutil.rmtree(sourcePath.parent)
        sourcePath.parent.mkdir(parents=True)
        output = newFileSystemBackend(sourcePath)
        async with aclosing(output):
            await copyFont(self.input, output, continueOnError=continueOnError)
            if self.familyName:
                # Without a `source` the family name can be applied to the
                # font the build reads, which fontmake cannot do itself.
                fontInfo = await output.getFontInfo()
                fontInfo.familyName = self.familyName
                await output.putFontInfo(fontInfo)
        logger.info("wrote the workflow input to %s for fontmake", sourcePath)
        return sourcePath
