from __future__ import annotations

import errno
import json
import logging
import pathlib
import secrets
import socket
import sys
import traceback
from dataclasses import dataclass
from datetime import datetime, timezone
from functools import partial
from importlib import resources
from importlib.metadata import entry_points
from importlib.resources.abc import Traversable
from typing import Any, Optional

from aiohttp import WSCloseCode, web

from .protocols import ProjectManager
from .remote import RemoteObjectConnection, RemoteObjectConnectionException
from .security import (
    ensurePathContained,
    hostIsAllowed,
    websocketOriginIsAllowed,
)
from .serverutils import apiFunctions
from .workers import shutdownWorkerPool

logger = logging.getLogger(__name__)


# mimetypes.guess_type() is unreliable as it depends on system configuration
mimeTypes = {
    "css": "text/css",
    "csv": "text/csv",
    "html": "text/html",
    "ico": "image/x-icon",
    "gif": "image/gif",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "js": "application/javascript",
    "png": "image/png",
    "json": "application/json",
    "svg": "image/svg+xml",
    "txt": "text/plain",
    "woff2": "font/woff2",
    "wasm": "application/wasm",
}


@dataclass(kw_only=True)
class FontraServer:
    host: str
    httpPort: int
    projectManager: ProjectManager
    launchWebBrowser: bool = False
    versionToken: Optional[str] = None
    cookieMaxAge: int = 7 * 24 * 60 * 60
    allowedFileExtensions: frozenset[str] = frozenset(mimeTypes.keys())
    contentRoot: Traversable | None = None
    pluginsDirectory: Traversable | None = None
    sessionCookieName: str = "fontra-session-token"
    # Host names to accept in addition to localhost, IP addresses, `host` and the
    # name of this machine. "*" accepts any host name.
    allowedHosts: frozenset[str] = frozenset()

    def setup(self) -> None:
        # A browser must prove it loaded a page from this server before it may
        # open a WebSocket. The token is readable by page scripts (so they can
        # echo it in the first WS message) but not by a drive-by site.
        self.sessionToken = secrets.token_urlsafe(32)
        self.startupTime = datetime.now(timezone.utc).replace(microsecond=0)
        machineName = socket.gethostname()
        self._allowedHosts = self.allowedHosts | {
            self.host,
            machineName,
            f"{machineName}.local",
        }
        self.httpApp = web.Application(middlewares=[self.checkHostMiddleware])
        self.projectManager.setupWebRoutes(self)
        routes = []
        routes.append(web.get("/", self.rootDocumentHandler))
        routes.append(web.get("/websocket", self.websocketHandler))
        routes.append(web.get("/projectlist", self.projectListHandler))
        routes.append(web.get("/serverinfo", self.serverInfoHandler))
        routes.append(web.get("/bundledplugins", self.bundledPluginsHandler))
        routes.append(web.get("/plugininfo", self.pluginInfoHandler))
        routes.append(web.post("/api/{function:.*}", self.webAPIHandler))

        # Deduplicate entry points to avoid duplicate route registration
        seenEntryPoints = {}
        for ep in entry_points(group="fontra.webcontent"):
            if ep.name in seenEntryPoints:
                logger.warning(
                    "duplicate fontra.webcontent entry point %r; keeping first", ep.name
                )
                continue
            seenEntryPoints[ep.name] = ep.value
        for epName, epValue in seenEntryPoints.items():
            routes.append(
                web.get(
                    f"/{epName}/{{path:.*}}",
                    partial(
                        self.staticContentHandler,
                        contentRoot=getPackageResourcePath(epValue),
                        pathPrefix=f"/{epName}",
                    ),
                )
            )

        # The plug-ins that are built into the application. The editor uses
        # this list to enable them on the first run: a fresh installation
        # would otherwise show none of them, and look like plain Fontra.
        self.bundledPlugins = []
        for epName, epValue in seenEntryPoints.items():
            try:
                contentRoot = getPackageResourcePath(epValue)
                for item in sorted(contentRoot.iterdir(), key=lambda i: i.name):
                    if not item.is_dir():
                        continue
                    if not (item / "plugin.json").is_file():
                        continue
                    self.bundledPlugins.append(
                        {"name": item.name, "address": f"/{epName}/{item.name}/"}
                    )
            except Exception as e:
                logger.warning("could not list the plug-ins of %r: %s", epName, e)

        if self.pluginsDirectory is not None:
            routes.append(
                web.get(
                    "/plugins/{path:.*}",
                    partial(
                        self.staticContentHandler,
                        contentRoot=self.pluginsDirectory.resolve(),
                        pathPrefix="/plugins",
                    ),
                )
            )

        contentRoot = (
            (
                self.projectManager.getContentRoot()
                if hasattr(self.projectManager, "getContentRoot")
                else getPackageResourcePath("fontra.client")
            )
            if self.contentRoot is None
            else self.contentRoot.resolve()
        )

        routes.append(
            web.get(
                "/{path:.*}",
                partial(self.staticContentHandler, contentRoot=contentRoot),
            )
        )

        self.httpApp.add_routes(routes)

        if self.launchWebBrowser:
            self.httpApp.on_startup.append(self.launchWebBrowserCallback)
        self.httpApp.on_shutdown.append(self.closeActiveWebsockets)
        self.httpApp.on_shutdown.append(self.closeProjectManager)
        self.httpApp.on_shutdown.append(self.shutdownWorkerPool)
        self._activeWebsockets: set = set()

    @web.middleware
    async def checkHostMiddleware(self, request: web.Request, handler):
        hostHeader = request.headers.get("Host")
        if not hostIsAllowed(hostHeader, self._allowedHosts):
            logger.warning("refusing request for unknown host %r", hostHeader)
            raise web.HTTPForbidden(
                text="Unknown host name. Use --allowed-host to allow it."
            )
        return await handler(request)

    def run(self, showLaunchBanner: bool = True) -> None:
        host = self.host
        httpPort = self.httpPort
        if showLaunchBanner:
            navigating = "Navigating to:" if self.launchWebBrowser else "Navigate to:  "
            pad = " " * (22 - len(str(httpPort)) - len(host))
            print("+---------------------------------------------------+")
            print("|                                                   |")
            print("|      Fontra!                                      |")
            print("|                                                   |")
            print(f"|      {navigating}                               |")
            print(f"|      http://{host}:{httpPort}/{pad}              |")
            print("|                                                   |")
            print("+---------------------------------------------------+")
        web.run_app(self.httpApp, host=host, port=httpPort)

    async def launchWebBrowserCallback(self, httpApp: web.Application) -> None:
        import asyncio
        import webbrowser

        # Create async task with a delay, so the aiohttp startup won't
        # wait for this, and gets a chance to fail before the browser
        # is launched.

        async def _launcher():
            await asyncio.sleep(0.1)
            webbrowser.open(f"http://{self.host}:{self.httpPort}/")

        asyncio.create_task(_launcher())

    async def closeActiveWebsockets(self, httpApp: web.Application) -> None:
        for websocket in list(self._activeWebsockets):
            await websocket.close(
                code=WSCloseCode.GOING_AWAY, message="Server shutdown"
            )

    async def closeProjectManager(self, httpApp: web.Application) -> None:
        await self.projectManager.aclose()

    async def shutdownWorkerPool(self, httpApp: web.Application) -> None:
        shutdownWorkerPool()

    async def websocketHandler(self, request: web.Request) -> web.WebSocketResponse:
        projectIdentifier = request.query.get("project")
        if projectIdentifier is None:
            raise web.HTTPNotFound()

        origin = request.headers.get("Origin")
        if not websocketOriginIsAllowed(origin, request.host):
            logger.warning("refusing WebSocket from origin %r for host %r", origin, request.host)
            raise web.HTTPForbidden()
        if origin is not None and request.cookies.get(self.sessionCookieName) != self.sessionToken:
            # A browser from another site cannot read this cookie, and cannot
            # forge a request with a matching Origin header.
            raise web.HTTPForbidden()

        readOnly = request.query.get("read-only", "").lower() == "true"

        remote = request.headers.get("X-FORWARDED-FOR", request.remote)
        logger.info(f"incoming connection from {remote} for {projectIdentifier!r}")

        token = await self.projectManager.authorize(request) or ""

        websocket = web.WebSocketResponse(heartbeat=55, max_msg_size=0x2000000)
        await websocket.prepare(request)
        self._activeWebsockets.add(websocket)
        try:
            subject = await self.getSubject(
                websocket, projectIdentifier, token, readOnly
            )
        except RemoteObjectConnectionException as e:
            logger.info("refused websocket request: %s", e)
            await websocket.close()
        except Exception as e:
            logger.error("error while handling incoming websocket messages: %r", e)
            traceback.print_exc()
            await websocket.send_json({"initialization-error": repr(e)})
            await websocket.close()
        else:
            connection = RemoteObjectConnection(
                websocket,
                projectIdentifier,
                subject,
                True,
                authorizationToken=token,
                requiredToken=self.sessionToken if origin is not None else None,
                readOnly=readOnly,
            )
            async with subject.useConnection(connection):
                await connection.handleConnection()
        finally:
            self._activeWebsockets.discard(websocket)

        return websocket

    async def getSubject(
        self,
        websocket: web.WebSocketResponse,
        projectIdentifier: str,
        token: str,
        readOnly: bool = False,
    ) -> Any:
        subject = await self.projectManager.getRemoteSubject(
            projectIdentifier, token, readOnly
        )
        if subject is None:
            raise RemoteObjectConnectionException("unauthorized")
        return subject

    async def projectListHandler(self, request: web.Request) -> web.Response:
        authToken = await self.projectManager.authorize(request)
        if not authToken:
            raise web.HTTPUnauthorized()
        projectList = await self.projectManager.getProjectList(authToken)
        return web.Response(
            text=json.dumps(projectList), content_type="application/json"
        )

    async def bundledPluginsHandler(self, request: web.Request) -> web.Response:
        """The plug-ins that are built into the application.

        The editor enables them on the first run, so that a fresh
        installation is not missing the plug-ins that ship with it.
        """
        authToken = await self.projectManager.authorize(request)
        if not authToken:
            raise web.HTTPUnauthorized()

        return web.json_response({"plugins": getattr(self, "bundledPlugins", [])})

    async def serverInfoHandler(self, request: web.Request) -> web.Response:
        from .. import __version__ as fontraVersion

        authToken = await self.projectManager.authorize(request)
        if not authToken:
            raise web.HTTPUnauthorized()

        isFreeThreaded = hasattr(sys, "_is_gil_enabled") and not sys._is_gil_enabled()
        info = sys.version_info

        pythonVersion = f"{info.major}.{info.minor}.{info.micro}" + (
            " free-threading" if isFreeThreaded else ""
        )

        if info.releaselevel != "final":
            pythonVersion += info.releaselevel

        serverInfo = {
            "Fontra version": fontraVersion,
            "Python version": pythonVersion,
            "Startup time": self.startupTime.isoformat(),
            "View plugins": ", ".join(
                ep.name for ep in entry_points(group="fontra.views")
            ),
            "Project manager": self.projectManager.__class__.__name__,
        }

        filesystemBackends = "\n".join(
            f".{ep.name} ({ep.value})"
            for ep in sorted(entry_points(group="fontra.filesystem.backends"))
        )
        if filesystemBackends:
            serverInfo["Filesystem backends"] = filesystemBackends

        extensions = sorted(getattr(self.projectManager, "extensions", ()))
        if extensions:
            serverInfo["Supported file extensions"] = ", ".join(extensions)

        return web.Response(
            text=json.dumps(serverInfo), content_type="application/json"
        )

    async def pluginInfoHandler(self, request: web.Request) -> web.Response:
        plugins = []

        if self.pluginsDirectory is not None:
            pluginsDirectory = self.pluginsDirectory.resolve()
            for p in pluginsDirectory.glob("*/plugin.json"):
                pluginDirName = p.parent.parts[-1]
                try:
                    pluginInfo = json.loads(p.read_text(encoding="utf-8"))
                except json.JSONDecodeError as e:
                    logger.error(
                        f"error while reading plugin info for {pluginDirName}: {e!r}",
                    )
                    continue

                plugins.append(
                    {"address": f"/plugins/{pluginDirName}", "info": pluginInfo}
                )

        return web.Response(
            text=json.dumps({"plugins": plugins}), content_type="application/json"
        )

    async def webAPIHandler(self, request: web.Request) -> web.Response:
        authToken = await self.projectManager.authorize(request)
        if not authToken:
            raise web.HTTPUnauthorized()

        functionName = request.match_info["function"]
        function = apiFunctions.get(functionName)
        if function is None:
            raise web.HTTPNotFound()
        kwargs = await request.json()
        try:
            returnValue = function(**kwargs)
        except Exception as e:
            traceback.print_exc()
            result = {"error": repr(e)}
        else:
            result = {"returnValue": returnValue}
        return web.Response(text=json.dumps(result), content_type="application/json")

    async def staticContentHandler(
        self, request: web.Request, *, contentRoot: Traversable, pathPrefix: str = ""
    ) -> web.Response:
        path = request.path
        if pathPrefix and path.startswith(pathPrefix):
            path = path[len(pathPrefix) :]

        # Guard against path traversal: reject any segment that escapes the
        # content root (including URL-encoded variants).
        from urllib.parse import unquote

        decoded = unquote(path)
        segments = decoded.split("/")
        # Block traversal segments, backslashes, drive-letter/colon segments
        # (Windows path splice) and null bytes.
        if (
            any(seg in (".", "..") for seg in segments)
            or any("\\" in seg or ":" in seg or "\x00" in seg for seg in segments)
        ):
            raise web.HTTPNotFound()
        if isinstance(contentRoot, pathlib.Path):
            try:
                ensurePathContained(contentRoot, contentRoot.joinpath(*segments))
            except ValueError:
                raise web.HTTPNotFound()

        ifModSince = request.if_modified_since
        if ifModSince is not None and ifModSince >= self.startupTime:
            raise web.HTTPNotModified()

        resourcePath = contentRoot.joinpath(*segments)

        resourceName = resourcePath.name
        ext = resourceName.rsplit(".", 1)[-1].lower()
        if ext not in self.allowedFileExtensions:
            raise web.HTTPNotFound()

        try:
            data = resourcePath.read_bytes()
        except (FileNotFoundError, IsADirectoryError, ModuleNotFoundError):
            raise web.HTTPNotFound()
        # Use the lower-cased extension for the MIME lookup as well: the
        # extension is case-insensitive, so "EN.JS" must resolve to
        # "application/javascript" just like "en.js".
        contentType = mimeTypes.get(ext, "")
        response = web.Response(body=data, content_type=contentType)
        if ext == "html":
            self._setSessionCookie(response, request)
        response.last_modified = self.startupTime
        # Force revalidation on every load: the content root is versioned by
        # the server's startup time, and plugin assets change between builds.
        response.headers["Cache-Control"] = "no-cache"
        return response

    async def notFoundHandler(self, request: web.Request) -> web.Response:
        return web.HTTPNotFound()

    def _setSessionCookie(self, response: web.Response, request: web.Request) -> None:
        response.set_cookie(
            self.sessionCookieName,
            self.sessionToken,
            max_age=self.cookieMaxAge,
            path="/",
            httponly=False,  # the client must echo it in the first WS message
            samesite="Strict",
            secure=request.scheme == "https",
        )

    async def rootDocumentHandler(self, request: web.Request) -> web.Response:
        response = await self.projectManager.rootDocumentHandler(request)
        self._setSessionCookie(response, request)
        return response


def getPackageResourcePath(packageName: str) -> Traversable:
    rootPart, *children = packageName.split(".")
    path = resources.files(rootPart).joinpath(*children)
    # Resolve the path if possible, so later containment checks can
    # work consistently, even if the original path is a symlink.
    return path.resolve() if isinstance(path, pathlib.Path) else path


def splitVersionToken(fileName: str) -> tuple[str, str | None]:
    parts = fileName.rsplit(".", 2)
    if len(parts) == 3:
        fileName, versionToken, ext = parts
        return f"{fileName}.{ext}", versionToken
    return fileName, None


def findFreeTCPPort(startPort: int = 8000, host: str = "localhost") -> int:
    port = startPort
    while True:
        tcp = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            tcp.bind((host, port))
        except OSError as e:
            if e.errno != errno.EADDRINUSE:
                raise
            port += 1
        else:
            break
        finally:
            tcp.close()
    return port
