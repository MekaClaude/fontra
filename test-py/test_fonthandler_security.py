import pytest

from fontra.core.fonthandler import FontHandler
from fontra.filesystem.projectmanager import FileSystemProjectManager


class RecordingBackend:
    def __init__(self):
        self.images = []

    async def putBackgroundImage(self, imageIdentifier, data):
        self.images.append((imageIdentifier, data))


@pytest.fixture
def fontHandlerWithBackend():
    backend = RecordingBackend()
    handler = FontHandler(
        backend=backend,
        projectIdentifier="dummy",
        metaInfoProvider=FileSystemProjectManager(),
    )
    # The recording backend is not a full WritableFontBackend; treat it as
    # writable so the read-only guard doesn't short-circuit these tests.
    handler.readOnly = False
    return handler, backend


@pytest.mark.asyncio
async def test_putBackgroundImage_rejects_traversal(fontHandlerWithBackend):
    handler, backend = fontHandlerWithBackend
    with pytest.raises(ValueError):
        await handler.putBackgroundImage(
            "../../evil", {"type": "png", "data": "AA=="}, connection=None
        )
    assert backend.images == []


@pytest.mark.asyncio
async def test_putBackgroundImage_rejects_unknown_type(fontHandlerWithBackend):
    handler, backend = fontHandlerWithBackend
    with pytest.raises(ValueError):
        await handler.putBackgroundImage(
            "scan", {"type": "exe", "data": "AA=="}, connection=None
        )
    assert backend.images == []


@pytest.mark.asyncio
async def test_putBackgroundImage_accepts_safe_values(fontHandlerWithBackend):
    handler, backend = fontHandlerWithBackend
    await handler.putBackgroundImage(
        "scan-1", {"type": "png", "data": "AA=="}, connection=None
    )
    assert len(backend.images) == 1
    identifier, imageData = backend.images[0]
    assert identifier == "scan-1"
    assert imageData.type == "png"
    assert imageData.data == b"\x00"
