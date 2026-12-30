"""The Fontra server process of Fontra Pak.

This is a module of its own, so the server process doesn't have to load Qt. The
main process imports it as well, but doesn't need the server itself.
"""

import _thread
import logging
import multiprocessing
import pathlib
import secrets
import threading
from dataclasses import dataclass, field


@dataclass
class FontraPakExportManager:
    appQueue: multiprocessing.Queue
    exportFormats: list[str] = field(default_factory=list)

    def getSupportedExportFormats(self):
        return self.exportFormats

    async def exportAs(self, projectIdentifier, options):
        self.appQueue.put(("exportAs", (projectIdentifier, options)))


@dataclass
class ProjectOpenListener:
    appQueue: multiprocessing.Queue

    def projectOpened(self, projectIdentifier: str) -> None:
        self.appQueue.put(("projectOpened", (projectIdentifier,)))

    def projectClosed(self, projectIdentifier: str) -> None:
        self.appQueue.put(("projectClosed", (projectIdentifier,)))


def watchParentProcess(pipe):
    # Wait until the launcher closes the pipe (either on quit or crash).
    try:
        pipe.recv_bytes()
    except (EOFError, OSError):
        print("Fontra Pak process exited, shutting down the Fontra server...")
        # Trigger KeyboardInterrupt so FontraServer.run() shuts down gracefully.
        _thread.interrupt_main()
    finally:
        pipe.close()


def runFontraServer(
    host,
    port,
    pluginsDirectory,
    queue,
    exportFormats,
    parentWatchRead,
    parentWatchWrite,
    fontsAreSaved,
):
    from fontra.core.server import FontraServer
    from fontra.filesystem.projectmanager import FileSystemProjectManager

    # Close the inherited write end so the server can detect launcher exit.
    parentWatchWrite.close()

    logging.basicConfig(
        format="%(asctime)s %(name)-17s %(levelname)-8s %(message)s",
        level=logging.INFO,
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    class ProjectManager(FileSystemProjectManager):
        async def aclose(self):
            try:
                await super().aclose()
            finally:
                fontsAreSaved.set()

    projectManager = ProjectManager(
        None,
        exportManager=FontraPakExportManager(queue, exportFormats),
        projectOpenListener=ProjectOpenListener(queue),
    )

    server = FontraServer(
        host=host,
        httpPort=port,
        projectManager=projectManager,
        versionToken=secrets.token_hex(4),
        pluginsDirectory=(
            pathlib.Path(pluginsDirectory) if pluginsDirectory is not None else None
        ),
    )
    server.setup()

    threading.Thread(
        target=watchParentProcess, args=(parentWatchRead,), daemon=True
    ).start()

    server.run(showLaunchBanner=False)
