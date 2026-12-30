import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))

import updater

fileNames = {
    "win32": "Fontra-Pak-Desktop-Setup-v{}.exe",
    "intel": "Fontra-Pak-Desktop-v{}-macOS-Intel.dmg",
    "apple": "Fontra-Pak-Desktop-v{}-macOS-Apple-Silicon.dmg",
    "linux": "fontra-pak-desktop_{}_amd64.deb",
}

patterns = {
    "win32": updater.getFileNamePattern("win32", "AMD64"),
    "intel": updater.getFileNamePattern("darwin", "x86_64"),
    "apple": updater.getFileNamePattern("darwin", "arm64"),
    "linux": updater.getFileNamePattern("linux", "x86_64"),
}


def makeRelease(version, systems=tuple(fileNames), **kwargs):
    return {
        "body": f"About {version}",
        "html_url": "https://github.com/",
        "prerelease": True,
        "assets": [
            {
                "name": fileNames[system].format(version),
                "browser_download_url": updater.downloadPrefix + "tag/file",
                "size": 3,
                "digest": "sha256:00",
            }
            for system in systems
        ],
    } | kwargs


@pytest.mark.parametrize(
    "version, thanVersion, expected",
    [
        ("2026.12.28.03", "2026.12.28.02", True),
        ("2026.12.28.10", "2026.12.28.9", True),
        ("2027.01.01.00", "2026.12.31.23", True),
        ("2026.12.28.03", "2026.12.28.03", False),
        ("2026.12.28.02", "2026.12.28.03", False),
        ("2026.12.28.03", "2026.12.28.03.dev1+g123", False),
        ("nonsense", "2026.12.28.03", False),
    ],
)
def test_isNewer(version, thanVersion, expected):
    assert updater.isNewer(version, thanVersion) is expected


@pytest.mark.parametrize("system", fileNames)
def test_findUpdate(system):
    releases = [
        makeRelease("2026.12.28.03"),
        makeRelease("2026.12.30.01"),
        makeRelease("2026.12.31.01", draft=True),
        makeRelease("2026.12.29.01"),
    ]
    update = updater.findUpdate(releases, "2026.12.28.03", patterns[system])
    assert update.version == "2026.12.30.01"
    assert update.fileName == fileNames[system].format("2026.12.30.01")
    assert update.notes == "About 2026.12.30.01"
    assert not updater.findUpdate(releases, "2026.12.30.01", patterns[system])


def test_findUpdate_other_systems():
    # A release that is only for Macs is not an update for Windows
    releases = [
        makeRelease("2026.12.30.02", ["intel", "apple"]),
        makeRelease("2026.12.30.01", ["win32"]),
    ]
    found = {
        system: updater.findUpdate(releases, "2026.12.28.03", pattern)
        for system, pattern in patterns.items()
    }
    assert found["win32"].version == "2026.12.30.01"
    assert found["apple"].version == "2026.12.30.02"
    assert found["linux"] is None
    assert updater.findUpdate(releases, "2026.12.28.03", None) is None


@pytest.mark.parametrize("name", ["../x.exe", "Fontra-Pak-Desktop-Setup-v1/../x.exe"])
def test_findUpdate_ignores_other_names(name):
    release = makeRelease("2026.12.30.01", ["win32"])
    release["assets"][0]["name"] = name
    assert updater.findUpdate([release], "2026.12.28.03", patterns["win32"]) is None


def test_names_of_the_build():
    # The app finds a new version by the names that the build gives to the files
    root = pathlib.Path(__file__).resolve().parent.parent
    iss = (root / "windows" / "FontraPakDesktop.iss").read_text(encoding="utf-8")
    assert "OutputBaseFilename=Fontra-Pak-Desktop-Setup-v{#AppVersion}" in iss
    deb = (root / "linux" / "build_deb.sh").read_text(encoding="utf-8")
    assert "fontra-pak-desktop_${VERSION}_${ARCH}.deb" in deb
    workflow = root.parent / ".github" / "workflows" / "build-desktop.yml"
    if workflow.exists():
        text = workflow.read_text(encoding="utf-8")
        assert "Fontra-Pak-Desktop-v$VERSION-macOS-${{ matrix.name }}.dmg" in text
        assert "name: Intel }" in text and "name: Apple-Silicon }" in text


content = os.urandom(1_000_000)
requestedRanges = []


@pytest.fixture
def server(monkeypatch):
    requestedRanges.clear()
    monkeypatch.setattr(updater, "retryDelay", 0)

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            data = content
            requestedRanges.append(self.headers["Range"])
            if self.path.endswith("missing"):
                self.send_error(404)
                return
            if self.path.endswith("unstable") and self.headers["Range"]:
                start = int(self.headers["Range"][len("bytes=") : -1])
                data = data[start:]
                self.send_response(206)
                self.send_header(
                    "Content-Range", f"bytes {start}-{len(content) - 1}/{len(content)}"
                )
            else:
                self.send_response(200)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if self.path.endswith("cut-off"):
                data = data[:5000]
            elif self.path.endswith("unstable"):
                data = data[:300_000]
            elif self.path.endswith("damaged"):
                data = data[:-1] + bytes([data[-1] ^ 1])
            self.wfile.write(data)
            self.close_connection = True

        def log_message(self, *args):
            pass

    httpServer = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=httpServer.serve_forever, daemon=True).start()
    prefix = f"http://127.0.0.1:{httpServer.server_port}/"
    monkeypatch.setattr(updater, "downloadPrefix", prefix)
    monkeypatch.setenv("NO_PROXY", "127.0.0.1")
    yield prefix
    httpServer.shutdown()


def makeUpdate(url, **kwargs):
    values = dict(
        version="2026.12.30.01",
        notes="",
        pageURL="",
        fileName="file.bin",
        downloadURL=url,
        size=len(content),
        digest="sha256:" + hashlib.sha256(content).hexdigest(),
    )
    return updater.Update(**(values | kwargs))


def test_download(server, tmp_path):
    progress = []
    update = makeUpdate(server + "fine")
    path = updater.downloadUpdate(update, tmp_path, lambda *args: progress.append(args))
    assert path.read_bytes() == content
    assert progress


@pytest.mark.parametrize(
    "name, changes, message",
    [
        ("cut-off", {}, "not complete"),
        ("damaged", {}, "damaged"),
        ("fine", {"size": 10}, "not complete"),
        ("fine", {"digest": None}, "no checksum"),
        ("fine", {"digest": "md5:123"}, "no checksum"),
        ("fine", {"downloadURL": "https://example.com/x"}, "not in the place"),
    ],
)
def test_download_errors(server, tmp_path, monkeypatch, name, changes, message):
    monkeypatch.setattr(updater.tempfile, "tempdir", str(tmp_path))
    with pytest.raises(updater.UpdateError, match=message):
        updater.prepareUpdate(makeUpdate(server + name, **changes))
    assert not list(tmp_path.iterdir())


def test_download_continues(server, tmp_path):
    # Each connection ends after 300 000 bytes
    path = updater.downloadUpdate(makeUpdate(server + "unstable"), tmp_path)
    assert path.read_bytes() == content
    assert requestedRanges == [None, "bytes=300000-", "bytes=600000-", "bytes=900000-"]


def test_download_starts_again(server, tmp_path, monkeypatch):
    # The server can't continue a download, so it sends the whole file again
    class Interrupted:
        def __init__(self, response):
            self.response = response
            self.url = response.url
            self.numReads = 0

        def __enter__(self):
            return self

        def __exit__(self, *args):
            self.response.close()

        def read1(self, size):
            self.numReads += 1
            if self.numReads > 1:
                raise TimeoutError("The read operation timed out")
            return self.response.read(1000)

    openRequest = updater.openRequest
    responses = []

    def interruptedOnce(*args, **kwargs):
        response = openRequest(*args, **kwargs)
        responses.append(response)
        return Interrupted(response) if len(responses) == 1 else response

    monkeypatch.setattr(updater, "openRequest", interruptedOnce)
    path = updater.downloadUpdate(makeUpdate(server + "fine"), tmp_path)
    assert path.read_bytes() == content
    assert requestedRanges == [None, "bytes=1000-"]


def test_download_missing(server, tmp_path):
    with pytest.raises(OSError, match="404"):
        updater.downloadUpdate(makeUpdate(server + "missing"), tmp_path)
    assert len(requestedRanges) == 1


def test_download_cancel(server, tmp_path, monkeypatch):
    monkeypatch.setattr(updater.tempfile, "tempdir", str(tmp_path))
    with pytest.raises(updater.UpdateCancelled):
        updater.prepareUpdate(makeUpdate(server + "fine"), None, lambda: True)
    assert not list(tmp_path.iterdir())


def test_getInstallation_windows(tmp_path):
    exe = tmp_path / "Fontra Pak Desktop.exe"
    assert updater.getInstallation(exe, "win32") is None
    (tmp_path / "unins000.exe").touch()
    assert updater.getInstallation(exe, "win32") == tmp_path
    command = updater.getWindowsCommand(tmp_path / "Setup.exe", tmp_path)
    assert f"/DIR={tmp_path}" in command and "/relaunch=1" in command


@pytest.mark.skipif(sys.platform == "win32", reason="paths of macOS")
def test_getInstallation_mac(tmp_path):
    def find(folder):
        exe = folder / "Fontra Pak Desktop.app" / "Contents" / "MacOS" / "Fontra"
        exe.parent.mkdir(parents=True)
        return updater.getInstallation(exe, "darwin")

    assert find(tmp_path / "Apps") == tmp_path / "Apps" / "Fontra Pak Desktop.app"
    assert find(tmp_path / "AppTranslocation" / "123") is None
    assert (
        updater.getInstallation("/Volumes/X/F.app/Contents/MacOS/F", "darwin") is None
    )
    assert updater.getInstallation("/usr/bin/python3", "darwin") is None


def test_getCleanEnvironment():
    environment = {
        "_PYI_ARCHIVE_FILE": "x",
        "LD_LIBRARY_PATH": "/bundle",
        "LD_LIBRARY_PATH_ORIG": "/usr/x",
        "DYLD_LIBRARY_PATH": "/bundle",
        "SSL_CERT_FILE": "x",
        "DISPLAY": ":0",
    }
    assert updater.getCleanEnvironment(environment) == {
        "LD_LIBRARY_PATH": "/usr/x",
        "DISPLAY": ":0",
    }


def runScript(tmp_path, script, args, commands):
    """Run the script while a process runs that it has to wait for"""
    bin = tmp_path / "bin"
    bin.mkdir()
    calls = tmp_path / "calls"
    for name, code in commands.items():
        path = bin / name
        path.write_text(f'#!/bin/sh\necho {name} "$@" >> "{calls}"\n{code}\n')
        path.chmod(0o755)
    path = tmp_path / "install.sh"
    path.write_text(script)
    app = subprocess.Popen(["sleep", "1"])
    process = subprocess.Popen(
        ["/bin/sh", path, str(app.pid), tmp_path / "update.log", *args],
        env=os.environ | {"PATH": f"{bin}:{os.environ['PATH']}"},
    )
    time.sleep(0.5)
    assert not calls.exists(), "it didn't wait"
    app.wait()
    process.wait(20)
    return calls.read_text()


@pytest.mark.skipif(sys.platform == "win32", reason="needs a shell")
@pytest.mark.parametrize("works", [True, False])
def test_macScript(tmp_path, works):
    folder = tmp_path / "My Applications"
    app = folder / "Fontra Pak Desktop.app"
    staged = folder / ".fontra-pak-x" / app.name
    for path, version in [(app, "old"), (staged, "new")]:
        path.mkdir(parents=True)
        (path / "version").write_text(version)
    if not works:
        shutil.rmtree(staged)
    calls = runScript(tmp_path, updater.macScript, [staged, app], {"open": ""})
    assert (app / "version").read_text() == ("new" if works else "old")
    assert calls == f"open -n {app}\n"
    assert not (staged.parent / "previous.app").exists()


@pytest.mark.skipif(sys.platform != "linux", reason="only for Linux")
@pytest.mark.parametrize("status", [0, 126])
def test_linuxScript(tmp_path, status):
    app = tmp_path / "bin" / "app"
    calls = runScript(
        tmp_path,
        updater.linuxScript,
        [tmp_path / "x.deb", app],
        {"pkexec": f"exit {status}", "app": ""},
    )
    time.sleep(0.5)
    calls = (tmp_path / "calls").read_text()
    assert calls == f"pkexec apt-get install -y {tmp_path}/x.deb\napp\n"
    assert updater.readLog(tmp_path) == f"apt-get ended with {status}"


def test_deleteLeftovers(tmp_path):
    names = ["fontra-pak-update-1", ".fontra-pak-1", ".fontra-pak-2", "something else"]
    for name in names:
        (tmp_path / name).mkdir()
    (tmp_path / ".fontra-pak-2" / "previous.app").mkdir()
    updater.deleteLeftovers([str(tmp_path / name) for name in names])
    assert sorted(p.name for p in tmp_path.iterdir()) == names[2:]


def test_checkForUpdate(monkeypatch):
    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def read(self):
            return json.dumps([makeRelease("2099.01.01.00")]).encode("utf-8")

    monkeypatch.setattr(updater, "openRequest", lambda *args: Response())
    monkeypatch.setattr(updater, "getFileNamePattern", lambda: patterns["linux"])
    assert updater.checkForUpdate("2026.12.28.03").version == "2099.01.01.00"
