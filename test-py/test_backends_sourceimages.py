import pytest

from fontra.backends import getFileSystemBackend, newFileSystemBackend
from fontra.backends.copy import copyFont
from fontra.backends.sourceimages import SOURCE_IMAGES_CUSTOM_DATA_KEY
from fontra.core.classes import FontSource, ImageData, ImageType
from fontra.core.fonthandler import FontHandler

IMAGE = ImageData(type=ImageType.JPEG, data=b"not really a jpeg")
CROPS = {
    "version": 1,
    "images": [
        {
            "id": "scan-1",
            "name": "Specimen",
            "width": 200,
            "height": 100,
            "adjustments": {"rotation": 1.5, "blackAndWhite": True},
            "crops": [
                {
                    "id": "crop-1",
                    "name": "a",
                    "shape": {"type": "rectangle", "x": 10, "y": 20.5},
                }
            ],
        }
    ],
}


async def makeFont(path):
    font = newFileSystemBackend(path)
    await font.putSources({"regular": FontSource(name="Regular")})
    await font.putCustomData({SOURCE_IMAGES_CUSTOM_DATA_KEY: CROPS})
    await font.putSourceImage("scan-1", IMAGE)
    return font


@pytest.mark.parametrize("suffix", ["fontra", "designspace", "ufo", "rcjk"])
async def test_sourceImages_roundtrip(tmp_path, suffix):
    path = tmp_path / f"test.{suffix}"
    font = await makeFont(path)
    await font.aclose()

    font = getFileSystemBackend(path)
    assert await font.getSourceImage("scan-1") == IMAGE
    assert await font.getSourceImage("scan-2") is None
    assert (await font.getCustomData())[SOURCE_IMAGES_CUSTOM_DATA_KEY] == CROPS

    # A different type replaces the previous image
    png = ImageData(type=ImageType.PNG, data=b"not really a png")
    await font.putSourceImage("scan-1", png)
    assert await font.getSourceImage("scan-1") == png

    await font.deleteSourceImage("scan-1")
    assert await font.getSourceImage("scan-1") is None
    await font.deleteSourceImage("scan-1")
    await font.aclose()


@pytest.mark.parametrize("identifier", ["../x", "a/b", "", "c:x", ".hidden"])
async def test_sourceImages_rejects_unsafe_identifiers(tmp_path, identifier):
    font = await makeFont(tmp_path / "test.fontra")
    with pytest.raises(ValueError):
        await font.getSourceImage(identifier)
    with pytest.raises(ValueError):
        await font.putSourceImage(identifier, IMAGE)
    with pytest.raises(ValueError):
        await font.deleteSourceImage(identifier)
    await font.aclose()


@pytest.mark.parametrize("sourceSuffix", ["fontra", "designspace"])
@pytest.mark.parametrize("destSuffix", ["fontra", "designspace", "ufo", "rcjk"])
async def test_sourceImages_copy(tmp_path, sourceSuffix, destSuffix):
    source = await makeFont(tmp_path / f"source.{sourceSuffix}")
    dest = newFileSystemBackend(tmp_path / f"dest.{destSuffix}")
    await copyFont(source, dest)
    assert await dest.getSourceImage("scan-1") == IMAGE
    await source.aclose()
    await dest.aclose()


async def test_sourceImages_fontHandler(tmp_path):
    font = await makeFont(tmp_path / "test.fontra")
    handler = FontHandler(
        backend=font, projectIdentifier="test", metaInfoProvider=None
    )
    assert (await handler.getBackEndInfo(connection=None))["features"]["source-image"]
    data = {"type": "png", "data": "AAEC"}
    await handler.putSourceImage("scan-2", data, connection=None)
    assert await handler.getSourceImage("scan-2") == data

    handler.readOnly = True
    await handler.deleteSourceImage("scan-2", connection=None)
    assert await handler.getSourceImage("scan-2") == data
    await font.aclose()
