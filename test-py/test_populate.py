import pytest

from fontra.backends import getFileSystemBackend
from fontra.backends.populate import createNewFontAndPopulate


@pytest.mark.parametrize("extension", ["fontra", "designspace", "ufo", "rcjk"])
async def test_newFontIsNamedAfterItsFile(tmp_path, extension):
    path = tmp_path / f"Été 2.0.{extension}"
    await createNewFontAndPopulate(path)
    backend = getFileSystemBackend(path)
    try:
        assert (await backend.getFontInfo()).familyName == "Été 2.0"
        assert len(await backend.getSources()) == 1
        assert (await backend.getCustomData())["fontra.projectGlyphSets"]
    finally:
        await backend.aclose()
