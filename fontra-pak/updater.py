"""Finds, downloads and installs new versions of Fontra Pak Desktop.

New versions are the releases of this fork on GitHub, including the ones marked as
"pre-release". See UPDATES.md for what a release needs. This module doesn't use Qt;
the windows are in updatedialog.py.

An app can't replace itself while it runs. So prepareUpdate() does everything that can
be done, and can go wrong, while the app is still open, and launchInstaller() starts a
process that waits until the app is closed, installs the new version, and opens it.
"""

import hashlib
import json
import os
import pathlib
import platform
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass, field
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

repository = "MekaClaude/fontra"
releasesURL = f"https://api.github.com/repos/{repository}/releases?per_page=30"
releasesPageURL = f"https://github.com/{repository}/releases"
downloadPrefix = f"https://github.com/{repository}/releases/download/"

macBundleIdentifier = "xyz.fontra.fontra-pak-desktop"
linuxFolder = pathlib.Path("/opt/fontra-pak-desktop")

versionPattern = r"(?P<version>\d{4}\.\d+\.\d+(?:\.\d+)?)"

maxDownloadFailures = 5  # in a row, without receiving anything new
retryDelay = 2  # seconds
incompleteMessage = "The download is not complete. Please try again."


class UpdateError(Exception):
    """The message is for the user"""


class UpdateCancelled(Exception):
    pass


@dataclass(frozen=True)
class Update:
    version: str
    notes: str
    pageURL: str
    fileName: str
    downloadURL: str
    size: int
    digest: str | None


@dataclass
class PreparedUpdate:
    version: str
    folder: pathlib.Path  # of the download; can be deleted after the update
    path: pathlib.Path  # of the download
    command: list[str] | None  # None: the user has to install it
    leftovers: list[str] = field(default_factory=list)


def parseVersion(version: str) -> tuple[int, ...] | None:
    # Versions of the source code can have a suffix, such as ".dev3"
    if not re.fullmatch(versionPattern, version):
        return None
    return tuple(int(part) for part in version.split("."))


def isNewer(version: str, thanVersion: str) -> bool:
    a, b = parseVersion(version), parseVersion(thanVersion)
    return a is not None and b is not None and a > b


def getFileNamePattern(platformName=None, machine=None) -> str | None:
    """Matches the name of the file for this computer, as the build names it"""
    platformName = platformName or sys.platform
    machine = (machine or platform.machine()).lower()
    if platformName == "win32":
        # The installer is for 64 bit Windows, also on ARM
        return rf"Fontra-Pak-Desktop-Setup-v{versionPattern}\.exe"
    if platformName == "darwin":
        name = "Apple-Silicon" if machine == "arm64" else "Intel"
        return rf"Fontra-Pak-Desktop-v{versionPattern}-macOS-{name}\.dmg"
    if platformName == "linux" and machine in {"x86_64", "amd64"}:
        return rf"fontra-pak-desktop_{versionPattern}_amd64\.deb"
    return None


def findUpdate(releases: list, currentVersion: str, fileNamePattern) -> Update | None:
    """The newest version that has a file for this computer, if it is newer than the
    current version. Not every release has files for every system."""
    best = None
    if fileNamePattern is None:
        return None
    for release in releases:
        if release.get("draft"):
            continue
        for asset in release.get("assets", []):
            match = re.fullmatch(fileNamePattern, asset["name"])
            if match is None or asset.get("state", "uploaded") != "uploaded":
                continue
            version = match["version"]
            if not isNewer(version, best.version if best else currentVersion):
                continue
            best = Update(
                version=version,
                notes=release.get("body") or "",
                pageURL=release.get("html_url") or releasesPageURL,
                fileName=asset["name"],
                downloadURL=asset["browser_download_url"],
                size=asset["size"],
                digest=asset.get("digest"),
            )
    return best


def openRequest(url, timeout, accept="*/*", headers=None):
    headers = {"User-Agent": "Fontra-Pak-Desktop", "Accept": accept} | (headers or {})
    return urlopen(Request(url, headers=headers), timeout=timeout)


def checkForUpdate(currentVersion: str, timeout=15) -> Update | None:
    with openRequest(releasesURL, timeout, "application/vnd.github+json") as response:
        releases = json.loads(response.read().decode("utf-8"))
    return findUpdate(releases, currentVersion, getFileNamePattern())


def downloadUpdate(
    update: Update, folder: pathlib.Path, progress=None, isCancelled=None, timeout=30
) -> pathlib.Path:
    """Download the file, and check that it is complete and the one GitHub has"""
    algorithm, _, expectedDigest = (update.digest or "").partition(":")
    if algorithm != "sha256" or not expectedDigest:
        raise UpdateError(
            "GitHub has no checksum for this file, so it can't be checked."
        )
    if not update.downloadURL.startswith(downloadPrefix):
        raise UpdateError("The file is not in the place where our releases are.")

    path = folder / update.fileName
    received = mostReceived = failures = 0
    digest = hashlib.sha256()
    lastProgress = 0.0

    def checkCancelled():
        if isCancelled is not None and isCancelled():
            raise UpdateCancelled()

    with open(path, "wb") as file:
        # On a slow or unstable connection, continue where the download stopped. Give up
        # when that brings nothing new a few times in a row.
        while received < update.size:
            checkCancelled()
            headers = {"Range": f"bytes={received}-"} if received else None
            try:
                with openRequest(
                    update.downloadURL, timeout, headers=headers
                ) as response:
                    if urlsplit(response.url).scheme != urlsplit(downloadPrefix).scheme:
                        raise UpdateError(
                            "The download was sent to an address that is not safe."
                        )
                    if received and not isContinuedAt(response, received):
                        # We get the whole file again
                        received = 0
                        digest = hashlib.sha256()
                        file.seek(0)
                        file.truncate()
                    while chunk := response.read1(1 << 18):
                        checkCancelled()
                        received += len(chunk)
                        if received > update.size:
                            raise UpdateError(incompleteMessage)
                        digest.update(chunk)
                        try:
                            file.write(chunk)
                        except OSError as e:
                            # Such as a full disk. Trying again doesn't help.
                            raise UpdateError(f"The file could not be saved: {e}")
                        now = time.monotonic()
                        if progress is not None and now - lastProgress > 0.1:
                            lastProgress = now
                            progress(received, update.size)
            except HTTPError as e:
                if e.code < 500 and e.code not in {408, 429}:
                    raise
                print("the download was interrupted:", repr(e))
            except (OSError, HTTPException) as e:
                print("the download was interrupted:", repr(e))

            if received > mostReceived:
                mostReceived = received
                failures = 0
            elif received < update.size:
                failures += 1
                if failures >= maxDownloadFailures:
                    raise UpdateError(incompleteMessage)
            if received < update.size:
                time.sleep(retryDelay)

    if progress is not None:
        progress(received, update.size)
    if digest.hexdigest() != expectedDigest.lower():
        raise UpdateError("The download is damaged. Please try again.")
    return path


def isContinuedAt(response, position: int) -> bool:
    return response.status == 206 and response.headers.get(
        "Content-Range", ""
    ).startswith(f"bytes {position}-")


def getInstallation(executable=None, platformName=None) -> pathlib.Path | None:
    """The folder (or the .app) to replace, or None if we can't replace this copy"""
    platformName = platformName or sys.platform
    executable = pathlib.Path(executable or sys.executable)
    if platformName == "win32":
        # Only the installer makes this file
        folder = executable.parent
        return folder if (folder / "unins000.exe").exists() else None
    if platformName == "darwin":
        bundle = next((p for p in executable.parents if p.suffix == ".app"), None)
        if (
            bundle is None
            # macOS runs a downloaded app from a read-only copy until it is moved
            or "AppTranslocation" in bundle.parts
            or bundle.parts[:2] == ("/", "Volumes")
            or not os.access(bundle, os.W_OK)
            or not os.access(bundle.parent, os.W_OK)
        ):
            return None
        return bundle
    if platformName == "linux":
        if (
            linuxFolder not in executable.parents
            or shutil.which("pkexec") is None
            or shutil.which("apt-get") is None
        ):
            return None
        return linuxFolder
    return None


def canUpdate() -> bool:
    """Only a built app can be updated, not one that runs from the source code"""
    return bool(getattr(sys, "frozen", False)) and getFileNamePattern() is not None


def prepareUpdate(update: Update, progress=None, isCancelled=None) -> PreparedUpdate:
    folder = pathlib.Path(tempfile.mkdtemp(prefix="fontra-pak-update-"))
    try:
        path = downloadUpdate(update, folder, progress, isCancelled)
        prepared = PreparedUpdate(update.version, folder, path, None)
        installation = getInstallation()
        if installation is None:
            return prepared
        if sys.platform == "win32":
            prepared.command = getWindowsCommand(path, installation)
        elif sys.platform == "darwin":
            try:
                staged = stageMacApp(path, installation, update.version)
            except (OSError, subprocess.SubprocessError) as e:
                # The user can still do it with the disk image
                print("can't replace the app:", e)
                return prepared
            prepared.leftovers.append(str(staged.parent))
            prepared.command = getMacCommand(folder, staged, installation)
        else:
            prepared.command = getLinuxCommand(folder, path)
        return prepared
    except BaseException:
        shutil.rmtree(folder, ignore_errors=True)
        raise


# Windows: the installer waits for us, see PrepareToInstall in FontraPakDesktop.iss


def getWindowsCommand(path, installation) -> list[str]:
    return [
        str(path),
        "/SILENT",  # shows only the progress, and errors
        "/SP-",
        "/NORESTART",
        f"/DIR={installation}",
        f"/LOG={path.parent / 'update.log'}",
        "/relaunch=1",
    ]


# macOS and Linux: a script waits for us. $1 is our process, $2 the log file.

waitScript = """#!/bin/sh
pid=$1; log=$2; shift 2
exec >"$log" 2>&1 </dev/null
n=0
while kill -0 "$pid" 2>/dev/null; do
    n=$((n + 1))
    if [ $n -gt 600 ]; then echo "Fontra Pak did not close."; exit 1; fi
    sleep 0.2
done
"""

macScript = waitScript + """
staged=$1; app=$2
old="$(dirname "$staged")/previous.app"
if mv "$app" "$old"; then
    if mv "$staged" "$app"; then
        rm -rf "$(dirname "$staged")"
    else
        mv "$old" "$app"
    fi
fi
open -n "$app"
"""

linuxScript = waitScript + """
package=$1; app=$2
pkexec apt-get install -y "$package"
echo "apt-get ended with $?"
"$app" >/dev/null 2>&1 &
"""


def writeScript(folder, script, *args) -> list[str]:
    path = folder / "install.sh"
    path.write_text(script, encoding="utf-8")
    log = folder / "update.log"
    return ["/bin/sh", str(path), str(os.getpid()), str(log), *map(str, args)]


def getLinuxCommand(folder, path) -> list[str]:
    return writeScript(folder, linuxScript, path, sys.executable)


def getMacCommand(folder, staged, installation) -> list[str]:
    return writeScript(folder, macScript, staged, installation)


def stageMacApp(imagePath, installation, version) -> pathlib.Path:
    """Copy the app from the disk image to a folder next to the installed one, so that
    replacing it is only a matter of renaming"""

    def run(*command):
        subprocess.run(command, check=True, capture_output=True, timeout=300)

    folder = pathlib.Path(
        tempfile.mkdtemp(prefix=".fontra-pak-", dir=installation.parent)
    )
    staged = folder / installation.name
    mountPoint = imagePath.parent / "image"
    mountPoint.mkdir()
    try:
        run(
            *("hdiutil", "attach", "-nobrowse", "-readonly", "-noautoopen"),
            *("-mountpoint", str(mountPoint), str(imagePath)),
        )
        try:
            source = next(mountPoint.glob("*.app"), None)
            if source is None:
                raise UpdateError("The app is missing in the disk image.")
            run("ditto", str(source), str(staged))
        finally:
            subprocess.run(
                ["hdiutil", "detach", "-force", str(mountPoint)], capture_output=True
            )
        info = plistlib.loads((staged / "Contents" / "Info.plist").read_bytes())
        if (
            info.get("CFBundleIdentifier") != macBundleIdentifier
            or info.get("CFBundleShortVersionString") != version
        ):
            raise UpdateError("The disk image has a different app or version.")
        run("codesign", "--verify", "--deep", "--strict", str(staged))
    except BaseException:
        shutil.rmtree(folder, ignore_errors=True)
        raise
    return staged


def getCleanEnvironment(environment=None) -> dict[str, str]:
    """Without the variables that PyInstaller and Qt set for our own process"""
    environment = dict(os.environ if environment is None else environment)
    for name in list(environment):
        if name.startswith("_PYI") or name in {
            "SSL_CERT_FILE",
            "QT_PLUGIN_PATH",
            "QML2_IMPORT_PATH",
        }:
            del environment[name]
    for name in ["LD_LIBRARY_PATH", "DYLD_LIBRARY_PATH"]:
        original = environment.pop(f"{name}_ORIG", None)
        environment.pop(name, None)
        if original is not None:
            environment[name] = original
    return environment


def launchInstaller(prepared: PreparedUpdate) -> None:
    """Call this as the last thing before the process ends"""
    assert prepared.command is not None
    options = {}
    if sys.platform == "win32":
        import ctypes

        # Otherwise the installer would look for libraries in our folder first
        ctypes.windll.kernel32.SetDllDirectoryW(None)
        options["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        options["start_new_session"] = True
    subprocess.Popen(
        prepared.command,
        # Not our own folder, as that would be in use
        cwd=prepared.folder,
        env=getCleanEnvironment(),
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        **options,
    )


def readLog(folder) -> str:
    try:
        text = (pathlib.Path(folder) / "update.log").read_text("utf-8", "replace")
    except OSError:
        return ""
    return "\n".join(text.splitlines()[-200:])


def deleteLeftovers(paths) -> None:
    """Delete our own temporary folders of an update"""
    for path in map(pathlib.Path, paths):
        if path.name.startswith(("fontra-pak-update-", ".fontra-pak-")):
            # An app that couldn't be put back must not be deleted
            if not (path / "previous.app").exists():
                shutil.rmtree(path, ignore_errors=True)
