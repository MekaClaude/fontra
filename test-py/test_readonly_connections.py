from types import SimpleNamespace

import pytest
from aiohttp.test_utils import TestClient, TestServer

from fontra.backends import newFileSystemBackend
from fontra.core.server import FontraServer
from fontra.filesystem.projectmanager import FileSystemProjectManager


class FakeProxy:
    def __init__(self):
        self.changes = []

    async def externalChange(self, change, isLiveChange):
        self.changes.append(change)


def makeConnection(name, readOnly):
    return SimpleNamespace(
        clientUUID=name, readOnly=readOnly, authorizationToken="", proxy=FakeProxy()
    )


change = {"f": "=", "a": ["unitsPerEm", 2048]}
rollback = {"f": "=", "a": ["unitsPerEm", 1000]}


@pytest.fixture
async def manager(tmp_path):
    font = newFileSystemBackend(tmp_path / "Test.fontra")
    await font.putUnitsPerEm(1000)
    await font.aclose()
    manager = FileSystemProjectManager(rootPath=tmp_path)
    yield manager
    await manager.aclose()


@pytest.mark.asyncio
@pytest.mark.parametrize("readOnlyFirst", [True, False])
async def test_read_only_is_per_connection(manager, readOnlyFirst):
    reader = makeConnection("reader", True)
    writer = makeConnection("writer", False)
    handler = await manager.getRemoteSubject("Test.fontra", "", readOnlyFirst)
    assert handler is await manager.getRemoteSubject(
        "Test.fontra", "", not readOnlyFirst
    )
    assert await handler.isReadOnly(connection=reader)
    assert not await handler.isReadOnly(connection=writer)

    # A refused edit must not end up in the data shared with the writer
    with pytest.raises(PermissionError):
        await handler.editFinal(change, rollback, "edit", True, connection=reader)
    with pytest.raises(PermissionError):
        await handler.editIncremental(change, connection=reader)
    assert await handler.getUnitsPerEm(connection=writer) == 1000

    await handler.editFinal(change, rollback, "edit", True, connection=writer)
    await handler.finishWriting()
    assert await handler.getUnitsPerEm(connection=reader) == 2048


@pytest.mark.asyncio
async def test_read_only_manager_applies_to_all_connections(tmp_path, manager):
    readOnlyManager = FileSystemProjectManager(rootPath=tmp_path, readOnly=True)
    handler = await readOnlyManager.getRemoteSubject("Test.fontra", "")
    assert await handler.isReadOnly(connection=makeConnection("writer", False))
    await readOnlyManager.aclose()


@pytest.mark.asyncio
async def test_read_only_websocket_connections(manager):
    server = FontraServer(host="localhost", httpPort=0, projectManager=manager)
    server.setup()
    async with TestClient(TestServer(server.httpApp)) as client:
        for query, expectedReadOnly in [("&read-only=true", True), ("", False)]:
            websocket = await client.ws_connect(
                f"/websocket?project=Test.fontra{query}"
            )
            await websocket.send_json({"client-uuid": f"client{query}"})
            await websocket.send_json({"client-call-id": 1, "method-name": "isReadOnly"})
            response = await websocket.receive_json()
            assert response["return-value"] is expectedReadOnly
            await websocket.close()
