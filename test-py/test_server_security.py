import pathlib

import pytest
from aiohttp import WSServerHandshakeError, web
from aiohttp.test_utils import TestClient, TestServer

from fontra.core.server import FontraServer


class FakeSubject:
    pass


class FakeProjectManager:
    def __init__(self):
        self.subject = FakeSubject()
        self.remoteSubjects = []

    async def authorize(self, request):
        return "yes"

    def setupWebRoutes(self, server):
        pass

    async def rootDocumentHandler(self, request):
        return web.Response(text="", content_type="text/html")

    async def getRemoteSubject(self, projectIdentifier, token, readOnly=False):
        self.remoteSubjects.append((projectIdentifier, token, readOnly))
        return self.subject

    async def aclose(self):
        pass

    async def getProjectList(self, token):
        return []


@pytest.fixture
async def secureServer(tmp_path):
    projectManager = FakeProjectManager()
    server = FontraServer(
        host="localhost",
        httpPort=0,
        projectManager=projectManager,
        contentRoot=pathlib.Path(tmp_path),
    )
    server.setup()
    async with TestClient(TestServer(server.httpApp)) as client:
        yield server, client, projectManager


@pytest.mark.asyncio
async def test_websocket_rejects_cross_origin(secureServer):
    _, client, projectManager = secureServer
    with pytest.raises(WSServerHandshakeError) as excInfo:
        await client.ws_connect(
            "/websocket?project=test.ufo", headers={"Origin": "https://evil.example"}
        )
    assert excInfo.value.status == 403
    assert projectManager.remoteSubjects == []


@pytest.mark.asyncio
async def test_websocket_rejects_same_origin_without_token_cookie(secureServer):
    _, client, projectManager = secureServer
    host = client.make_url("/").host
    port = client.make_url("/").port
    with pytest.raises(WSServerHandshakeError) as excInfo:
        await client.ws_connect(
            "/websocket?project=test.ufo",
            headers={"Origin": f"http://{host}:{port}"},
        )
    assert excInfo.value.status == 403
    assert projectManager.remoteSubjects == []


@pytest.mark.asyncio
async def test_websocket_allows_non_browser_client_without_origin(secureServer):
    _, client, projectManager = secureServer
    ws = await client.ws_connect("/websocket?project=test.ufo")
    await ws.send_json({"client-uuid": "non-browser"})
    assert projectManager.remoteSubjects == [("test.ufo", "yes", False)]
    await ws.close()


@pytest.mark.asyncio
async def test_websocket_rejects_browser_first_message_without_token(secureServer):
    server, client, _ = secureServer
    client.session.cookie_jar.update_cookies({"fontra-token": server.sessionToken})
    ws = await client.ws_connect("/websocket?project=test.ufo")
    await ws.send_json({"client-uuid": "browser"})
    message = await ws.receive()
    assert message.type.name == "CLOSED"


@pytest.mark.asyncio
async def test_websocket_accepts_browser_first_message_with_token(secureServer):
    server, client, projectManager = secureServer
    client.session.cookie_jar.update_cookies({"fontra-token": server.sessionToken})
    ws = await client.ws_connect("/websocket?project=test.ufo")
    await ws.send_json(
        {"client-uuid": "browser", "authorization-token": server.sessionToken}
    )
    assert projectManager.remoteSubjects == [("test.ufo", "yes", False)]
    await ws.close()


@pytest.mark.asyncio
@pytest.mark.parametrize("path", ["/", "/projectlist", "/websocket?project=test.ufo"])
async def test_foreign_host_is_refused(secureServer, path):
    # DNS rebinding: a foreign domain name that points to this server
    server, client, projectManager = secureServer
    response = await client.get(path, headers={"Host": "evil.example:8000"})
    assert response.status == 403
    assert server.sessionToken not in str(response.headers)
    assert projectManager.remoteSubjects == []


@pytest.mark.asyncio
async def test_local_host_is_accepted(secureServer):
    _, client, _ = secureServer
    for host in ["localhost:8000", "127.0.0.1:8000"]:
        response = await client.get("/", headers={"Host": host})
        assert response.status == 200
