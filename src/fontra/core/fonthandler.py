import asyncio
import base64
import functools
import itertools
import logging
import os
import traceback
from collections import UserDict, defaultdict
from contextlib import asynccontextmanager
from copy import deepcopy
from dataclasses import dataclass
from functools import cached_property
from typing import Any, AsyncGenerator, Awaitable, Callable, Optional

from .changes import (
    applyChange,
    collectChangePaths,
    filterChangePattern,
    matchChangePattern,
    patternDifference,
    patternFromPath,
    patternIntersect,
    patternUnion,
)
from .classes import Font, FontInfo, FontSource, ImageData, ImageType, VariableGlyph
from .fontversionhandler import FontVersionHandler
from .lrucache import LRUCache
from .protocols import (
    ExportManager,
    MetaInfoProvider,
    ReadableFontBackend,
    WatchableFontBackend,
    WritableFontBackend,
)
from .security import validateImageIdentifier
from .writeerrors import WriteErrorDescription, describeWriteError

logger = logging.getLogger(__name__)


CHANGES_PATTERN_KEY = "changes-match-pattern"
LIVE_CHANGES_PATTERN_KEY = "live-changes-match-pattern"


def remoteMethod(method):
    method.fontraRemoteMethod = True
    return method


@dataclass(kw_only=True)
class FontHandler:
    backend: ReadableFontBackend
    projectIdentifier: str
    metaInfoProvider: MetaInfoProvider
    exportManager: ExportManager | None = None
    readOnly: bool = False
    dummyEditor: bool = False  # allow editing in read-only mode, don't write to backend
    allConnectionsClosedCallback: Optional[Callable[[], Awaitable[Any]]] = None
    versionHandler: FontVersionHandler | None = None

    def __post_init__(self):
        if self.writableBackend is None:
            self.readOnly = True
        self.connections = set()
        self.clientData = defaultdict(dict)
        self.localData = LRUCache()
        self._localDataChangeCount = 0  # Counts when data gets dropped
        self._dataScheduledForWriting = {}
        self.glyphMap = {}
        if self.versionHandler is not None:
            if self.readOnly:
                self.versionHandler = None
            else:
                self.versionHandler.fontHandler = self

    @cached_property
    def writableBackend(self) -> WritableFontBackend | None:
        return self.backend if isinstance(self.backend, WritableFontBackend) else None

    async def startTasks(self) -> None:
        if hasattr(self.backend, "startOptionalBackgroundTasks"):
            self.backend.startOptionalBackgroundTasks()

        if isinstance(self.backend, WatchableFontBackend):
            await self.backend.watchExternalChanges(self.processExternalChanges)

        self._processWritesError: Exception | None = None
        self._processWritesEvent = asyncio.Event()
        self._processWritesTask = scheduleTaskAndLogException(self.processWrites())
        self._processWritesTask.add_done_callback(self._processWritesTaskDone)
        self._writingInProgressEvent = asyncio.Event()
        self._writingInProgressEvent.set()

    async def aclose(self) -> None:
        try:
            if hasattr(self, "_processWritesTask"):
                # Before closing the backend, because that writes what is left. This can
                # take a while, if the first edit is waiting for an automatic version.
                await self.finishWriting()  # shield for cancel?
                self._processWritesTask.cancel()
        finally:
            if hasattr(self, "_watcherTask"):
                self._watcherTask.cancel()
            await self.backend.aclose()
            if self.versionHandler is not None:
                await self.versionHandler.aclose()

    async def _finishWritingBeforeReload(self) -> None:
        # Reloading reads the font from disk. If an edit isn't there yet, it would
        # disappear from the screen, and the next edit would be based on old data.
        if asyncio.current_task() is getattr(self, "_processWritesTask", None):
            # A backend can report a change while it writes, such as DesignspaceBackend
            # in putSources(). Waiting for ourselves would stop all writing.
            return
        if hasattr(self, "_writingInProgressEvent"):
            try:
                await self.finishWriting()
            except Exception as e:
                logger.error("can't write before reloading: %r", e)

    async def processExternalChanges(self, reloadPattern) -> None:
        await self._finishWritingBeforeReload()
        if reloadPattern is not None and "glyphMap" in reloadPattern:
            del reloadPattern["glyphMap"]
            glyphMapChange = computeGlyphMapChange(
                self.glyphMap, await self.backend.getGlyphMap()
            )
            if glyphMapChange:
                await self.updateLocalDataWithExternalChange(glyphMapChange)
                await self.broadcastChange(glyphMapChange, None, False, False)

        if reloadPattern or reloadPattern is None:
            await self._finishWritingBeforeReload()
            await self.reloadData(reloadPattern)

    def _processWritesTaskDone(self, task) -> None:
        # Signal that the write-"thread" is no longer running
        self._dataScheduledForWriting = None

    async def finishWriting(self) -> None:
        if self._processWritesError is not None:
            raise self._processWritesError
        await self._writingInProgressEvent.wait()
        if self._processWritesError is not None:
            raise self._processWritesError

    async def processWrites(self) -> None:
        while True:
            await self._processWritesEvent.wait()
            try:
                await self._processWritesOneCycle()
            except Exception as e:
                self._processWritesError = e
                raise
            finally:
                self._processWritesEvent.clear()
                self._writingInProgressEvent.set()

    async def _processWritesOneCycle(self) -> None:
        # processWrites() clears its event when we return, so whatever was scheduled
        # before that has to be written here. Don't await anything after the last
        # check, or edits could stay behind.
        while self._dataScheduledForWriting:
            connection, isWritten = await self._writeScheduledData()
            if self.versionHandler is not None:
                # Edits can arrive while this saves a version
                await self.versionHandler.afterEdits()
                # If an edit failed too, there was a message about that already
                if connection is not None and isWritten:
                    self._reportAutomaticVersionError(connection)

    def _reportAutomaticVersionError(self, connection) -> None:
        assert self.versionHandler is not None
        error = self.versionHandler.takeAutomaticError()
        if error is None:
            return
        # Don't wait for the client: the next edits have to be written
        scheduleTaskAndLogException(
            sendWriteErrorMessage(
                connection,
                "Fontra can’t save versions of this font",
                "automatic",
                "Your edits are saved in the font, so you can keep working. Fontra "
                "will try again later.",
                error,
            )
        )

    async def _writeScheduledData(self) -> tuple[Any, bool]:
        """Return the connection of the last edit, and whether all edits were written"""
        lastConnection = None
        isWritten = True
        writeFunc: Callable[
            [], Awaitable[None]
        ]  # inferencing with partial() goes wrong
        while self._dataScheduledForWriting:
            writeKey, (writeFunc, connection, reloadPattern) = popFirstItem(
                self._dataScheduledForWriting
            )
            logger.info(f"write to backend -- {funcName(writeFunc)} {writeKey}")
            isEdit = not isExclusiveKey(writeKey)
            lastConnection = connection or lastConnection
            if self.versionHandler is not None and isEdit:
                await self.versionHandler.beforeEdit()
            try:
                await writeFunc()
            except Exception as e:
                isWritten = False
                logger.error("exception while writing data: %r", e)
                traceback.print_exc()
                if connection is None:
                    # No connection to inform, let's error
                    await self.reloadData(reloadPattern)
                    raise
                try:
                    await self.reloadData(reloadPattern)
                    await sendWriteErrorMessage(
                        connection,
                        "The edit could not be saved",
                        "edit",
                        "It has been undone.",
                        describeWriteError(e, self._getFontPath()),
                    )
                except Exception as messageError:
                    # The connection may be closed. The other edits must be written.
                    logger.error("can't report the error: %r", messageError)
            await asyncio.sleep(0)
        return lastConnection, isWritten

    def _getFontPath(self) -> str:
        if self.versionHandler is not None:
            return os.fspath(self.versionHandler.versions.fontPath)
        return self.projectIdentifier

    async def runExclusively(self, func: Callable[[], Awaitable[Any]]) -> Any:
        """Await `func()` in between writes, when all earlier edits are on disk."""
        future = asyncio.get_running_loop().create_future()

        async def exclusiveFunc():
            try:
                if hasattr(self.backend, "flush"):
                    self.backend.flush()
                result = await func()
            except Exception as e:
                if not future.done():
                    future.set_exception(e)
            else:
                if not future.done():
                    future.set_result(result)

        if self._dataScheduledForWriting is None:
            raise RuntimeError("the font can't be saved")
        shouldSignal = not self._dataScheduledForWriting
        key = (EXCLUSIVE_KEY, next(_exclusiveCounter))
        self._dataScheduledForWriting[key] = (exclusiveFunc, None, {})
        if shouldSignal:
            self._processWritesEvent.set()
            self._writingInProgressEvent.clear()
        return await future

    async def replaceBackend(self, backend) -> None:
        """Continue with a new backend, because all files of the font were changed.

        Only call this from a function that was passed to `runExclusively()`. After
        that, `reloadData(None)` tells the clients about it. That waits for an answer
        of each client, so it must not be in the way of writing.
        """
        # What is waiting to be written was based on data that is no longer there
        for key in list(self._dataScheduledForWriting):
            if not isExclusiveKey(key):
                del self._dataScheduledForWriting[key]
        oldBackend = self.backend
        self.backend = backend
        self.__dict__.pop("writableBackend", None)
        if hasattr(backend, "startOptionalBackgroundTasks"):
            backend.startOptionalBackgroundTasks()
        if isinstance(backend, WatchableFontBackend):
            await backend.watchExternalChanges(self.processExternalChanges)
        await oldBackend.aclose()
        self.glyphMap = await backend.getGlyphMap()
        self._localDataChangeCount += 1
        self.localData.clear()

    @asynccontextmanager
    async def useConnection(self, connection) -> AsyncGenerator[None, None]:
        self.connections.add(connection)
        try:
            yield
        finally:
            self.connections.remove(connection)
            if not self.connections and self.allConnectionsClosedCallback is not None:
                await self.allConnectionsClosedCallback()

    @remoteMethod
    async def isReadOnly(self, *, connection=None) -> bool:
        return _isReadOnlyConnection(connection) or (
            self.readOnly and not self.dummyEditor
        )

    @remoteMethod
    async def getBackEndInfo(self, *, connection=None) -> dict:
        features = {}
        for key, methodName in [
            ("find-glyphs-that-use-glyph", "findGlyphsThatUseGlyph"),
            ("background-image", "putBackgroundImage"),
            ("source-image", "putSourceImage"),
        ]:
            features[key] = hasattr(self.backend, methodName)
        features["custom-data"] = getattr(self.backend, "canStoreCustomData", False)
        features["versions"] = self.versionHandler is not None
        projectManagerFeatures = {}
        if self.exportManager is not None:
            projectManagerFeatures["export-as"] = (
                self.exportManager.getSupportedExportFormats()
            )
        return dict(
            name=self.backend.__class__.__name__,
            features=features,
            projectManagerFeatures=projectManagerFeatures,
        )

    @remoteMethod
    async def getGlyph(
        self, glyphName: str, *, connection=None
    ) -> VariableGlyph | None:
        return await self._getLocalData(
            ("glyphs", glyphName), functools.partial(self._getGlyph, glyphName)
        )

    async def _getLocalData(self, key, readFunc: Callable[[], Awaitable[Any]]) -> Any:
        data = self.localData.get(key)
        while data is None:
            changeCount = self._localDataChangeCount
            newData = await readFunc()
            # While we were reading, an edit may have arrived. Then what we read is
            # old, and the next edit would be based on it.
            data = self.localData.get(key)
            if data is None and changeCount == self._localDataChangeCount:
                self.localData[key] = newData
                return newData
        return data

    def _getGlyph(self, glyphName) -> Awaitable[VariableGlyph | None]:
        return asyncio.create_task(self._getGlyphFromBackend(glyphName))

    async def _getGlyphFromBackend(self, glyphName) -> VariableGlyph | None:
        return await self.backend.getGlyph(glyphName)

    async def getData(self, key: str, connection=None) -> Any:
        return await self._getLocalData(
            key, functools.partial(self._getData, key, connection)
        )

    async def _getData(self, key: str, connection=None) -> Any:
        value: Any

        match key:
            case "fontInfo":
                value = await self.backend.getFontInfo()
            case "sources":
                value = await self.backend.getSources()
            case "axes":
                value = await self.backend.getAxes()
            case "glyphMap":
                value = await self.backend.getGlyphMap()
            case "glyphInfos":
                value = await self.backend.getGlyphInfos()
            case "customData":
                value = await self.backend.getCustomData()
            case "conditionalSubstitutions":
                value = await self.backend.getConditionalSubstitutions()
            case "unitsPerEm":
                value = await self.backend.getUnitsPerEm()
            case "features":
                value = await self.backend.getFeatures()
            case "kerning":
                value = await self.backend.getKerning()
            case "metaInfo":
                value = await self.metaInfoProvider.getMetaInfo(
                    self.projectIdentifier, connection.authorizationToken
                )
            case _:
                raise KeyError(key)

        return value

    async def _putData(self, key: str, value: Any, connection=None) -> None:
        assert self.writableBackend is not None
        match key:
            case "fontInfo":
                await self.writableBackend.putFontInfo(value)
            case "sources":
                await self.writableBackend.putSources(value)
            case "axes":
                await self.writableBackend.putAxes(value)
            case "glyphMap":
                await self.writableBackend.putGlyphMap(value)
            case "customData":
                await self.writableBackend.putCustomData(value)
            case "conditionalSubstitutions":
                await self.writableBackend.putConditionalSubstitutions(value)
            case "unitsPerEm":
                await self.writableBackend.putUnitsPerEm(value)
            case "features":
                await self.writableBackend.putFeatures(value)
            case "kerning":
                await self.writableBackend.putKerning(value)
            case "metaInfo":
                await self.metaInfoProvider.putMetaInfo(
                    self.projectIdentifier, value, connection.authorizationToken
                )
            case _:
                raise KeyError(key)

    @remoteMethod
    async def getGlyphMap(self, *, connection=None):
        self.glyphMap = await self.getData("glyphMap")
        return self.glyphMap

    @remoteMethod
    async def getGlyphInfos(self, *, connection=None):
        return await self.getData("glyphInfos")

    @remoteMethod
    async def getFontInfo(self, *, connection=None) -> FontInfo:
        return await self.getData("fontInfo")

    @remoteMethod
    async def getSources(self, *, connection=None) -> dict[str, FontSource]:
        return await self.getData("sources")

    @remoteMethod
    async def getAxes(self, *, connection=None):
        return await self.getData("axes")

    @remoteMethod
    async def getUnitsPerEm(self, *, connection=None):
        return await self.getData("unitsPerEm")

    @remoteMethod
    async def getFeatures(self, *, connection=None):
        return await self.getData("features")

    @remoteMethod
    async def getKerning(self, *, connection=None):
        return await self.getData("kerning")

    @remoteMethod
    async def getCustomData(self, *, connection=None):
        return await self.getData("customData")

    @remoteMethod
    async def getConditionalSubstitutions(self, *, connection=None):
        return await self.getData("conditionalSubstitutions")

    @remoteMethod
    async def getMetaInfo(self, *, connection=None):
        return await self.getData("metaInfo", connection=connection)

    @remoteMethod
    async def getBackgroundImage(
        self, imageIdentifier: str, *, connection=None
    ) -> dict | None:
        if not hasattr(self.backend, "getBackgroundImage"):
            return None
        validateImageIdentifier(imageIdentifier)
        imageData = await self.backend.getBackgroundImage(imageIdentifier)
        if imageData is None:
            return None
        return dict(
            type=imageData.type, data=base64.b64encode(imageData.data).decode("ascii")
        )

    @remoteMethod
    async def getSourceImage(
        self, imageIdentifier: str, *, connection=None
    ) -> dict | None:
        if not hasattr(self.backend, "getSourceImage"):
            return None
        validateImageIdentifier(imageIdentifier)
        imageData = await self.backend.getSourceImage(imageIdentifier)
        if imageData is None:
            return None
        return dict(
            type=imageData.type, data=base64.b64encode(imageData.data).decode("ascii")
        )

    @remoteMethod
    async def putSourceImage(
        self, imageIdentifier: str, data: dict, *, connection
    ) -> None:
        validateImageIdentifier(imageIdentifier)
        imageType = ImageType(data["type"])
        if not self._canWriteSourceImages(connection):
            return
        await self.backend.putSourceImage(
            imageIdentifier,
            ImageData(type=imageType, data=base64.b64decode(data["data"])),
        )

    @remoteMethod
    async def deleteSourceImage(self, imageIdentifier: str, *, connection) -> None:
        validateImageIdentifier(imageIdentifier)
        if self._canWriteSourceImages(connection):
            await self.backend.deleteSourceImage(imageIdentifier)

    def _canWriteSourceImages(self, connection) -> bool:
        if not hasattr(self.backend, "putSourceImage"):
            logger.warning("Backend doesn't support source images")
            return False
        if self.readOnly or _isReadOnlyConnection(connection):
            logger.warning("Skip writing source image: read-only")
            return False
        return True

    @remoteMethod
    async def getShaperFontData(self, *, connection=None) -> dict | None:
        shaperFontData = await self.backend.getShaperFontData()
        if shaperFontData is None:
            return None
        return dict(
            type=shaperFontData.glyphOrderSorting,
            data=base64.b64encode(shaperFontData.data).decode("ascii"),
        )

    def _getClientData(self, connection, key, default=None):
        return self.clientData[connection.clientUUID].get(key, default)

    def _setClientData(self, connection, key, value):
        self.clientData[connection.clientUUID][key] = value

    @remoteMethod
    async def putBackgroundImage(
        self, imageIdentifier: str, data: dict, *, connection
    ) -> None:
        if not hasattr(self.backend, "putBackgroundImage"):
            logger.warning("Backend doesn't support writing of background images")
            return
        # Both values become part of a file name on disk: validate them before
        # any write is scheduled, so a hostile remote call cannot escape the
        # project's background-images directory.
        validateImageIdentifier(imageIdentifier)
        imageType = ImageType(data["type"])
        if self.readOnly or _isReadOnlyConnection(connection):
            logger.warning("Skip writing background image: read-only")
            return
        await self.backend.putBackgroundImage(
            imageIdentifier,
            ImageData(type=imageType, data=base64.b64decode(data["data"])),
        )

    @remoteMethod
    async def findGlyphsThatUseGlyph(self, glyphName: str, *, connection) -> list[str]:
        if hasattr(self.backend, "findGlyphsThatUseGlyph"):
            return await self.backend.findGlyphsThatUseGlyph(glyphName)
        return []

    @remoteMethod
    async def subscribeChanges(self, pathOrPattern, wantLiveChanges, *, connection):
        pattern = _ensurePattern(pathOrPattern)
        self._adjustMatchPattern(patternUnion, pattern, wantLiveChanges, connection)

    @remoteMethod
    async def unsubscribeChanges(self, pathOrPattern, wantLiveChanges, *, connection):
        pattern = _ensurePattern(pathOrPattern)
        self._adjustMatchPattern(
            patternDifference, pattern, wantLiveChanges, connection
        )

    def _adjustMatchPattern(self, func, pathOrPattern, wantLiveChanges, connection):
        key = LIVE_CHANGES_PATTERN_KEY if wantLiveChanges else CHANGES_PATTERN_KEY
        matchPattern = self._getClientData(connection, key, {})
        self._setClientData(connection, key, func(matchPattern, pathOrPattern))

    @remoteMethod
    async def editIncremental(self, liveChange, *, connection) -> None:
        _ensureWritableConnection(connection)
        await self.broadcastChange(liveChange, connection, True, False)

    @remoteMethod
    async def editFinal(
        self, finalChange, rollbackChange, editLabel, broadcast=False, *, connection
    ) -> None:
        _ensureWritableConnection(connection)
        # TODO: use finalChange, rollbackChange, editLabel for history recording
        # TODO: locking/checking
        await self.updateLocalDataAndWriteToBackend(finalChange, connection)
        # return {"error": "computer says no"}
        await self.broadcastChange(finalChange, connection, False, not broadcast)

    async def broadcastChange(
        self, change, sourceConnection, isLiveChange, finishesLiveChange
    ):
        # If `finishesLiveChange` is True, the same change has already been sent as a live
        # change, therefore we must *only* send it to the non-live observers.
        if finishesLiveChange:
            assert not isLiveChange
            matchPatternKeys = [CHANGES_PATTERN_KEY]
        elif isLiveChange:
            matchPatternKeys = [LIVE_CHANGES_PATTERN_KEY]
        else:
            matchPatternKeys = [LIVE_CHANGES_PATTERN_KEY, CHANGES_PATTERN_KEY]

        connections = [
            connection
            for connection in self.connections
            if connection != sourceConnection
            and any(
                matchChangePattern(change, self._getClientData(connection, k, {}))
                for k in matchPatternKeys
            )
        ]

        for connection in connections:
            scheduleTaskAndLogException(
                connection.proxy.externalChange(change, isLiveChange)
            )

    async def updateLocalDataWithExternalChange(self, change):
        await self._updateLocalDataAndWriteToBackend(change, None, True)

    async def updateLocalDataAndWriteToBackend(self, change, sourceConnection):
        await self._updateLocalDataAndWriteToBackend(change, sourceConnection, False)

    async def _updateLocalDataAndWriteToBackend(
        self, change, sourceConnection, isExternalChange
    ):
        if isExternalChange:
            # The change is coming from the backend:
            # - Only apply the change to data we already have
            # - Loading it from the backend would give as the already
            #   changed data, for which the change isn't valid
            # So: filter the change based on the data we have
            localPattern = self._getLocalDataPattern()
            change = filterChangePattern(change, localPattern)
            if change is None:
                return

        rootKeys, rootObject = await self._prepareRootObject(change)
        applyChange(rootObject, change)
        await self._updateLocalData(
            rootKeys,
            rootObject,
            sourceConnection,
            not isExternalChange and not self.readOnly,
        )

    def _getLocalDataPattern(self):
        localPattern = {}
        for key in self.localData:
            if isinstance(key, tuple):
                rootKey, subKey = key
                subPattern = localPattern.setdefault(rootKey, {})
                subPattern[subKey] = None
            else:
                localPattern[key] = None
        return localPattern

    async def _prepareRootObject(self, change):
        rootObject = Font()
        rootKeys = [p[0] for p in collectChangePaths(change, 1)]
        for rootKey in rootKeys:
            if rootKey == "glyphs":
                glyphNames = [
                    glyphName
                    for key, glyphName in collectChangePaths(change, 2)
                    if key == "glyphs"
                ]
                glyphSet = {
                    glyphName: await self.getGlyph(glyphName)
                    for glyphName in glyphNames
                }
                glyphSet = DictSetDelTracker(glyphSet)
                rootObject.glyphs = glyphSet
            else:
                setattr(rootObject, rootKey, await self.getData(rootKey))

        rootObject._trackAssignedAttributeNames()
        return rootKeys, rootObject

    async def _updateLocalData(
        self, rootKeys, rootObject, sourceConnection, writeToBackEnd
    ) -> None:
        writeFunc: Callable[
            [], Awaitable[None]
        ]  # inferencing with partial() goes wrong
        for rootKey in rootKeys + sorted(rootObject._assignedAttributeNames):
            if rootKey == "glyphs":
                glyphSet = rootObject.glyphs
                glyphMap = await self.getData("glyphMap")
                for glyphName in sorted(glyphSet.keys()):
                    writeKey = ("glyphs", glyphName)
                    if glyphName in glyphSet.newKeys:
                        self.localData[writeKey] = glyphSet[glyphName]
                    if not writeToBackEnd:
                        continue
                    assert self.writableBackend is not None
                    writeFunc = functools.partial(
                        self.writableBackend.putGlyph,
                        glyphName,
                        deepcopy(glyphSet[glyphName]),
                        glyphMap.get(glyphName, []),
                    )
                    await self.scheduleDataWrite(writeKey, writeFunc, sourceConnection)
                for glyphName in sorted(glyphSet.deletedKeys):
                    writeKey = ("glyphs", glyphName)
                    self._localDataChangeCount += 1
                    _ = self.localData.pop(writeKey, None)
                    if not writeToBackEnd:
                        continue
                    assert self.writableBackend is not None
                    writeFunc = functools.partial(
                        self.writableBackend.deleteGlyph, glyphName
                    )
                    # When deleting a glyph goes wrong, the glyphMap should *also* be reloaded
                    reloadPattern = {"glyphMap": None} | _writeKeyToPattern(writeKey)
                    await self.scheduleDataWrite(
                        writeKey,
                        writeFunc,
                        sourceConnection,
                        reloadPattern=reloadPattern,
                    )
            else:
                if rootKey in rootObject._assignedAttributeNames:
                    self.localData[rootKey] = getattr(rootObject, rootKey)
                if not writeToBackEnd:
                    continue
                assert self.writableBackend is not None
                writeFunc = functools.partial(
                    self._putData,
                    rootKey,
                    deepcopy(self.localData[rootKey]),
                    sourceConnection,
                )
                await self.scheduleDataWrite(rootKey, writeFunc, sourceConnection)

    async def scheduleDataWrite(
        self, writeKey, writeFunc, connection, reloadPattern=None
    ):
        if self._dataScheduledForWriting is None:
            # The write-"thread" is no longer running
            await self.reloadData(_writeKeyToPattern(writeKey))
            await connection.proxy.messageFromServer(
                "The data could not be saved.",
                "The edit has been reverted.\n\n"  # no trailing comma
                "The Fontra server got itself into trouble, please contact an admin.",
            )
            return
        shouldSignal = not self._dataScheduledForWriting
        if reloadPattern is None:
            reloadPattern = _writeKeyToPattern(writeKey)
        self._dataScheduledForWriting[writeKey] = (writeFunc, connection, reloadPattern)
        if shouldSignal:
            self._processWritesEvent.set()  # write: go!
            self._writingInProgressEvent.clear()

    async def reloadData(self, reloadPattern):
        self._localDataChangeCount += 1
        if reloadPattern is None:
            # A reloadPattern being None means: reload everything
            self.localData.clear()
        else:
            # Drop local data to ensure it gets reloaded from the backend
            for rootKey, value in reloadPattern.items():
                if rootKey == "glyphs":
                    if value is None:
                        value = sorted(self.glyphMap)
                    for glyphName in value:
                        self.localData.pop(("glyphs", glyphName), None)
                else:
                    self.localData.pop(rootKey, None)

        connections = []
        for connection in self.connections:
            subscribePattern = self._getCombinedSubscribePattern(connection)
            connReloadPattern = (
                patternIntersect(subscribePattern, reloadPattern)
                if reloadPattern
                else None
            )
            if connReloadPattern or connReloadPattern is None:
                connections.append((connection, connReloadPattern))

        if not connections:
            return

        logger.info(
            f"broadcasting external changes to {len(connections)} "
            f"clients: {reloadPattern if reloadPattern is not None else 'reload everything'}"
        )

        await asyncio.gather(
            *[
                connection.proxy.reloadData(connReloadPattern)
                for connection, connReloadPattern in connections
            ]
        )

    def _getCombinedSubscribePattern(self, connection):
        patternA, patternB = [
            self._getClientData(connection, key, {})
            for key in [LIVE_CHANGES_PATTERN_KEY, CHANGES_PATTERN_KEY]
        ]
        return patternUnion(patternA, patternB)

    @remoteMethod
    async def exportAs(self, options: dict, *, connection):
        if self.exportManager is not None and hasattr(self.exportManager, "exportAs"):
            # The export reads the font from disk
            await self.finishWriting()
            if hasattr(self.backend, "flush"):
                self.backend.flush()
            return await self.exportManager.exportAs(self.projectIdentifier, options)

    @remoteMethod
    async def versionCommand(
        self, command: str, arguments: dict | None = None, *, connection
    ):
        """See the methods of FontVersionHandler that start with `command_`."""
        _ensureWritableConnection(connection)
        if self.versionHandler is None:
            raise PermissionError("this font can't have versions")
        return await self.versionHandler.runCommand(command, arguments or {})


async def sendWriteErrorMessage(
    connection, headline: str, key: str, message: str, error: WriteErrorDescription
) -> None:
    await connection.proxy.messageFromServer(
        headline,
        f"{error}\n\n{message}",
        {
            "headline": f"write-error.{key}.title",
            "message": [
                [f"write-error.{error.key}", *error.arguments],
                [f"write-error.{key}"],
            ],
        },
    )


def _isReadOnlyConnection(connection) -> bool:
    return getattr(connection, "readOnly", False)


def _ensureWritableConnection(connection) -> None:
    # Edits are applied to data that is shared with other connections, which may
    # be writable, so we must refuse them instead of merely not writing them.
    if _isReadOnlyConnection(connection):
        raise PermissionError("the font is opened in read-only mode")


EXCLUSIVE_KEY = "exclusive"
_exclusiveCounter = itertools.count()


def isExclusiveKey(writeKey) -> bool:
    return isinstance(writeKey, tuple) and writeKey[0] == EXCLUSIVE_KEY


def popFirstItem(d):
    key = next(iter(d))
    return (key, d.pop(key))


_tasks: set[asyncio.Task] = set()


def taskDoneCallback(task):
    if not task.cancelled() and task.exception() is not None:
        logger.error(f"exception in asyncio task {task}", exc_info=task.exception())
    _tasks.discard(task)


def scheduleTaskAndLogException(awaitable):
    # AKA fire-and-forget
    task = asyncio.create_task(awaitable)
    task.add_done_callback(taskDoneCallback)
    _tasks.add(task)  # Prevent task from being GC'ed before it is done
    return task


def _writeKeyToPattern(writeKey):
    if not isinstance(writeKey, tuple):
        writeKey = (writeKey,)
    return patternFromPath(writeKey)


def _ensurePattern(pathOrPattern):
    return (
        patternFromPath(pathOrPattern)
        if isinstance(pathOrPattern, list)
        else pathOrPattern
    )


class DictSetDelTracker(UserDict):
    def __init__(self, data):
        super().__init__()
        self.data = data  # no copy
        self.newKeys = set()
        self.deletedKeys = set()

    def __setitem__(self, key, value):
        isNewItem = key not in self
        super().__setitem__(key, value)
        if isNewItem:
            self.newKeys.add(key)
            self.deletedKeys.discard(key)

    def __delitem__(self, key):
        _ = self.pop(key, None)
        self.deletedKeys.add(key)
        self.newKeys.discard(key)


def computeGlyphMapChange(glyphMapA, glyphMapB):
    itemsA = sorted(glyphMapA.items())
    itemsB = sorted(glyphMapB.items())

    indexA = 0
    indexB = 0

    diffGlyphNames = set()

    while True:
        if indexA >= len(itemsA):
            diffGlyphNames.update(item[0] for item in itemsB[indexB:])
            break

        if indexB >= len(itemsB):
            diffGlyphNames.update(item[0] for item in itemsA[indexA:])
            break

        itemA = itemsA[indexA]
        itemB = itemsB[indexB]

        if itemA == itemB:
            indexA += 1
            indexB += 1
        elif itemA < itemB:
            diffGlyphNames.add(itemA[0])
            indexA += 1
        else:
            # itemA > itemB
            diffGlyphNames.add(itemB[0])
            indexB += 1

    glyphMapUpdates = {}

    for glyphName in diffGlyphNames:
        glyphMapUpdates[glyphName] = glyphMapB.get(glyphName)

    return makeGlyphMapChange(glyphMapUpdates)


def makeGlyphMapChange(glyphMapUpdates):
    if not glyphMapUpdates:
        return None

    changes = [
        {"f": "=", "a": [glyphName, codePoints]}
        for glyphName, codePoints in glyphMapUpdates.items()
        if codePoints is not None
    ] + [
        {"f": "d", "a": [glyphName]}
        for glyphName, codePoints in glyphMapUpdates.items()
        if codePoints is None
    ]

    glyphMapChange = {"p": ["glyphMap"]}
    if len(changes) == 1:
        glyphMapChange.update(changes[0])
    else:
        glyphMapChange["c"] = changes

    return glyphMapChange


def funcName(f, fallback="unknown"):
    if hasattr(f, "func"):
        f = f.func
    try:
        return f.__name__
    except AttributeError:
        return fallback
