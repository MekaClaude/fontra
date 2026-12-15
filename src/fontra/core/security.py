"""Small, dependency-free guards for values that cross the server boundary.

These helpers exist so the same containment rules are applied at every seam:
project identifiers (``?project=``), background-image identifiers, and the
WebSocket handshake's Origin header. They intentionally raise ``ValueError``
rather than returning a sanitized value: silently rewriting a client-supplied
path hides attempts to escape the project root.
"""

from __future__ import annotations

import re
from pathlib import Path
from urllib.parse import urlsplit

_imageIdentifierPattern = re.compile(r"[A-Za-z0-9_][A-Za-z0-9._-]*\Z")
_maxImageIdentifierLength = 128


def ensurePathContained(root: Path, candidate: Path) -> Path:
    """Resolve ``candidate`` and require it to live inside ``root``."""
    resolvedRoot = root.resolve()
    resolvedCandidate = candidate.resolve()
    if not resolvedCandidate.is_relative_to(resolvedRoot):
        raise ValueError(f"path outside root: {candidate!r}")
    return resolvedCandidate


def validateProjectIdentifier(rootPath: Path, identifier: str) -> Path:
    """Join a client-supplied project identifier onto ``rootPath`` safely.

    Rejects empty, dot, parent, absolute, backslash and colon-containing
    segments before joining, then verifies the resolved result is contained.
    """
    segments = identifier.split("/")
    if not segments or any(
        segment in ("", ".", "..")
        or "\\" in segment
        or ":" in segment
        or "\x00" in segment
        for segment in segments
    ):
        raise ValueError(f"invalid project identifier: {identifier!r}")
    return ensurePathContained(rootPath, rootPath.joinpath(*segments))


def validateImageIdentifier(identifier: str) -> str:
    """Background-image identifiers become file names; keep them single-segment."""
    if (
        not isinstance(identifier, str)
        or len(identifier) > _maxImageIdentifierLength
        or not _imageIdentifierPattern.fullmatch(identifier)
    ):
        raise ValueError(f"invalid image identifier: {identifier!r}")
    return identifier


def websocketOriginIsAllowed(origin: str | None, host: str) -> bool:
    """A browser WebSocket Origin must name the server that served the page.

    Non-browser clients (CLI, MCP, embedded clients) send no Origin and keep
    working. A browser always sends one, so this blocks drive-by connections
    from other sites even when cookies would be attached to the handshake.
    """
    if origin is None:
        return True
    if "," in origin:
        return False
    parts = urlsplit(origin.strip())
    return (
        parts.scheme in ("http", "https")
        and not parts.username
        and not parts.password
        and not parts.path.rstrip("/")
        and not parts.query
        and not parts.fragment
        and parts.netloc.lower() == host.lower()
    )
