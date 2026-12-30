"""Source images: the scans and sketches that letters are drawn from.

These are pictures of the whole project, unlike background images, which belong to a
glyph. They are written once and never changed: what the user does with them (crops,
rotation, contrast) is described in the custom data of the font, so that it can always
be changed again: `{"version": 1, "images": [{"id": ..., ...}]}`, where "id" is the identifier
of the image here.
"""

import logging
import os
import pathlib
from typing import Any

from ..core.classes import ImageData, ImageType
from ..core.security import validateImageIdentifier

logger = logging.getLogger(__name__)

SOURCE_IMAGES_CUSTOM_DATA_KEY = "fontra.sourceImages"
SOURCE_IMAGES_FOLDER_NAME = "source-images"
UFO_SOURCE_IMAGES_FOLDER_NAME = "xyz.fontra.source-images"  # inside "data"


class SourceImagesMixin:
    """The source images of a backend that is a folder, or has one.

    A backend needs to say where they are, with the main place first.
    """

    def _getSourceImageFolders(self) -> list[pathlib.Path]:
        raise NotImplementedError

    def _findSourceImage(
        self, imageIdentifier: str
    ) -> tuple[pathlib.Path, ImageType] | None:
        validateImageIdentifier(imageIdentifier)
        for folder in self._getSourceImageFolders():
            for imageType in ImageType:
                path = folder / f"{imageIdentifier}.{imageType.lower()}"
                if path.is_file():
                    return path, imageType
        return None

    async def getSourceImage(self, imageIdentifier: str) -> ImageData | None:
        found = self._findSourceImage(imageIdentifier)
        if found is None:
            return None
        path, imageType = found
        return ImageData(type=imageType, data=path.read_bytes())

    async def putSourceImage(self, imageIdentifier: str, data: ImageData) -> None:
        validateImageIdentifier(imageIdentifier)
        imageType = ImageType(data.type.lower())
        await self.deleteSourceImage(imageIdentifier)
        folder = self._getSourceImageFolders()[0]
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"{imageIdentifier}.{imageType.lower()}"
        path.write_bytes(data.data)
        self._ignoreSourceImageChange(path)

    async def deleteSourceImage(self, imageIdentifier: str) -> None:
        while (found := self._findSourceImage(imageIdentifier)) is not None:
            path, _ = found
            path.unlink()
            self._ignoreSourceImageChange(path)

    def _ignoreSourceImageChange(self, path: pathlib.Path) -> None:
        ignoreNextChange = getattr(self, "fileWatcherIgnoreNextChange", None)
        if ignoreNextChange is not None:
            # A new file also changes the folder, and a new folder changes its parent
            for changedPath in [path, *list(path.parents)[:3]]:
                ignoreNextChange(os.fspath(changedPath))


def getSourceImageIdentifiers(customData: dict[str, Any]) -> list[str]:
    sourceImages = customData.get(SOURCE_IMAGES_CUSTOM_DATA_KEY)
    items = sourceImages.get("images") if isinstance(sourceImages, dict) else None
    if not isinstance(items, list):
        return []
    return [item["id"] for item in items if isinstance(item, dict) and "id" in item]


async def copySourceImages(
    sourceBackend: Any,
    destBackend: Any,
    customData: dict[str, Any],
    notes: list[str] | None = None,
) -> None:
    identifiers = getSourceImageIdentifiers(customData)
    if not identifiers or not hasattr(sourceBackend, "getSourceImage"):
        return

    if not hasattr(destBackend, "putSourceImage"):
        if notes is not None:
            notes.append(
                "This format has no place for source images: "
                f"{len(identifiers)} left out."
            )
        return

    for imageIdentifier in identifiers:
        try:
            imageData = await sourceBackend.getSourceImage(imageIdentifier)
        except ValueError as e:
            logger.error(f"skipping source image: {e!r}")
            continue
        if imageData is not None:
            await destBackend.putSourceImage(imageIdentifier, imageData)
