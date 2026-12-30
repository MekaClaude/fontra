"""What the parts of the font service share."""

from __future__ import annotations

import asyncio
import contextvars
import functools
import hashlib
import json

from fontra.core.classes import VariableGlyph, unstructure

from .history import Change


class FontServiceError(RuntimeError):
    """Raised for any service-level error (bad path, unknown font, ...)."""


# The font the current call works on, and the change it is making to it
_currentFont: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "currentFont", default=None
)
_currentChange: contextvars.ContextVar[Change | None] = contextvars.ContextVar(
    "currentChange", default=None
)


def fontCall(method):
    """A method of FontService that works on one font: `method(self, font, ...)`.

    AI clients send calls at the same time. A write reads, changes and writes
    back, so two at once would lose one of them: calls on the same font wait
    for each other. Calls that a fontCall makes itself go straight through.
    """

    @functools.wraps(method)
    async def wrapper(self, font, *args, **kwargs):
        fontPath = self._resolveFontPath(font)
        key = str(fontPath)
        if _currentFont.get() == key:
            return await method(self, font, *args, **kwargs)
        async with self._locks.setdefault(key, asyncio.Lock()):
            fontToken = _currentFont.set(key)
            changeToken = _currentChange.set(
                self.history.newChange(method.__name__, fontPath)
            )
            try:
                await self._refresh(fontPath)
                result = await method(self, font, *args, **kwargs)
                change = _currentChange.get()
                if change.data["id"] is not None and isinstance(result, dict):
                    result["changeId"] = change.data["id"]
                return result
            finally:
                _currentChange.reset(changeToken)
                _currentFont.reset(fontToken)

    return wrapper


def _glyphToJSON(glyph: VariableGlyph) -> dict:
    return unstructure(glyph.convertToPaths())


def _hashGlyph(glyph: VariableGlyph | None, codepoints=None) -> str | None:
    if glyph is None:
        return None
    data = json.dumps([_glyphToJSON(glyph), list(codepoints or [])], sort_keys=True)
    return hashlib.sha256(data.encode()).hexdigest()[:16]
