import pathlib

import pytest

from fontra.core.security import (
    ensurePathContained,
    validateImageIdentifier,
    validateProjectIdentifier,
    websocketOriginIsAllowed,
)


def test_project_identifier_allows_nested_paths(tmp_path):
    (tmp_path / "Folder").mkdir()
    (tmp_path / "Folder" / "Font.ufo").mkdir()
    result = validateProjectIdentifier(tmp_path, "Folder/Font.ufo")
    assert result == tmp_path / "Folder" / "Font.ufo"


@pytest.mark.parametrize(
    "identifier",
    [
        "../secrets.ufo",
        "a/../../secrets.ufo",
        "a//Font.ufo",
        "C:/secrets.ufo",
        "a\\..\\Font.ufo",
    ],
)
def test_project_identifier_rejects_escaping_segments(tmp_path, identifier):
    with pytest.raises(ValueError):
        validateProjectIdentifier(tmp_path, identifier)


def test_ensure_path_contained_rejects_sibling(tmp_path):
    root = tmp_path / "root"
    root.mkdir()
    with pytest.raises(ValueError):
        ensurePathContained(root, tmp_path / "root-sibling" / "Font.ufo")


@pytest.mark.parametrize(
    "identifier", ["../../evil", "a/b", "C:evil", "", ".", "..", "a\\b"]
)
def test_image_identifier_rejects_unsafe_values(identifier):
    with pytest.raises(ValueError):
        validateImageIdentifier(identifier)


@pytest.mark.parametrize("identifier", ["scan", "scan-1", "reference.image_2"])
def test_image_identifier_allows_safe_values(identifier):
    assert validateImageIdentifier(identifier) == identifier


def test_websocket_origin_must_match_serving_host():
    assert websocketOriginIsAllowed("http://localhost:8000", "localhost:8000")
    assert websocketOriginIsAllowed("https://example.test", "example.test")
    assert not websocketOriginIsAllowed("https://evil.example", "localhost:8000")
    assert not websocketOriginIsAllowed("null", "localhost:8000")
    assert websocketOriginIsAllowed(None, "localhost:8000")


def test_ensure_path_contained_accepts_normalized_path(tmp_path):
    root = tmp_path / "root"
    sub = root / "sub"
    sub.mkdir(parents=True)
    target = sub / "Font.ufo"
    assert ensurePathContained(root, target) == target.resolve()
    assert isinstance(pathlib.Path(target), pathlib.Path)
