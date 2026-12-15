import pathlib

from fontra.filesystem.projectmanager import FileSystemProjectManager


def makeManager(tmp_path):
    root = tmp_path / "fonts"
    root.mkdir()
    (root / "Good.ufo").mkdir()
    return FileSystemProjectManager(rootPath=root), root


def test_project_path_allows_fonts_inside_root(tmp_path):
    manager, root = makeManager(tmp_path)
    assert manager._getProjectPath("Good.ufo") == root / "Good.ufo"


def test_project_path_rejects_traversal(tmp_path):
    manager, root = makeManager(tmp_path)
    (tmp_path / "Outside.ufo").mkdir()
    assert manager._getProjectPath("../Outside.ufo") is None
    assert manager._getProjectPath("sub/../../Outside.ufo") is None


def test_project_path_rejects_suspicious_segments(tmp_path):
    manager, _ = makeManager(tmp_path)
    for identifier in ["C:/Good.ufo", "a//Good.ufo", "a\\Good.ufo", "/Good.ufo"]:
        assert manager._getProjectPath(identifier) is None


def test_project_path_without_root_still_allows_absolute_paths(tmp_path):
    fontPath = tmp_path / "Font.ufo"
    fontPath.mkdir()
    manager = FileSystemProjectManager(rootPath=None)
    assert manager._getProjectPath(str(fontPath)) == pathlib.Path(fontPath)
