# -*- mode: python ; coding: utf-8 -*-
"""Fontra Pak with its own window for fonts (Qt WebEngine), for Windows, macOS
and Linux.

This is an addition to FontraPak.spec, which upstream owns. The differences:

- it starts with FontraPakDesktopMain.py, and includes fontwindow.py, and therefore Qt WebEngine (requirements-desktop.txt);
- on Windows, it builds a folder instead of a single file. A single file would have
  to unpack the whole web engine to a temporary folder at every launch;
- it has a name of its own, so it can be installed next to Fontra Pak.

Build with: pyinstaller FontraPakDesktop.spec -y

On macOS this makes an app for both kinds of Mac, which needs universal wheels (see
macos/ensure_universal_wheels.py). Set FONTRA_MAC_ARCH to x86_64 or arm64 to make an
app for one kind. On a Mac of that kind, the wheels that pip installs are enough.

On Linux, linux/build_deb.sh makes a Debian package of the result.
"""

import os
import shutil
import sys
from importlib.metadata import PackageNotFoundError

from fontra import __version__ as fontraVersion
from PyInstaller.utils.hooks import collect_all, copy_metadata

appName = "Fontra Pak Desktop"


def buildWindowsVersionResource():
    from PyInstaller.utils.win32.versioninfo import (
        FixedFileInfo,
        StringFileInfo,
        StringStruct,
        StringTable,
        VarFileInfo,
        VarStruct,
        VSVersionInfo,
    )

    versionNumbers = tuple(int(v) for v in fontraVersion.split(".")[:3]) + (0,)
    return VSVersionInfo(
        ffi=FixedFileInfo(filevers=versionNumbers, prodvers=versionNumbers),
        kids=[
            StringFileInfo(
                [
                    StringTable(
                        "040904B0",
                        [
                            StringStruct("CompanyName", "Fontra.xyz"),
                            StringStruct("FileDescription", appName),
                            StringStruct("FileVersion", fontraVersion),
                            StringStruct("InternalName", appName),
                            StringStruct("LegalCopyright", "© Google LLC, Just van Rossum"),
                            StringStruct("OriginalFilename", f"{appName}.exe"),
                            StringStruct("ProductName", appName),
                            StringStruct("ProductVersion", fontraVersion),
                        ],
                    )
                ]
            ),
            VarFileInfo([VarStruct("Translation", [1033, 1200])]),
        ],
    )


datas = [("icon/FontraIcon.ico", "icon"), ("style/*.qss", "style"), ("LICENSE", ".")]
binaries = [(shutil.which("sr-aef"), ".")]
hiddenimports = ["appearance", "titlebar", "fontwindow", "FontraPakMain"]

for moduleName in [
    "fontra",
    "fontra_compile",
    "fontra_glyphs",
    "fontra_rcjk",
    "cffsubr",
    "openstep_plist",
    "glyphsLib.data",
]:
    moduleDatas, moduleBinaries, moduleImports = collect_all(moduleName)
    datas += moduleDatas
    binaries += moduleBinaries
    hiddenimports += moduleImports
    try:
        datas += copy_metadata(moduleName)
    except PackageNotFoundError:
        print("no metadata for", moduleName)

a = Analysis(
    ["FontraPakDesktopMain.py"],
    pathex=[],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
)
# pip notes there in which folder the app was built
a.datas = [entry for entry in a.datas if os.path.basename(entry[0]) != "direct_url.json"]
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name=appName,
    console=False,
    icon="icon/FontraIcon.ico",
    target_arch=(
        os.environ.get("FONTRA_MAC_ARCH", "universal2")
        if sys.platform == "darwin"
        else None
    ),
    version=buildWindowsVersionResource() if sys.platform == "win32" else None,
)
coll = COLLECT(exe, a.binaries, a.datas, name=appName)

if sys.platform == "darwin":

    def documentType(extensions, **kwargs):
        return dict(
            CFBundleTypeExtensions=extensions, CFBundleTypeRole="Editor", **kwargs
        )

    app = BUNDLE(
        coll,
        name=f"{appName}.app",
        icon="icon/FontraIcon.icns",
        bundle_identifier="xyz.fontra.fontra-pak-desktop",
        version=fontraVersion,
        info_plist={
            "CFBundleDocumentTypes": [
                documentType(
                    "ttf otf woff woff2 ttx designspace glyphs yaml".split()
                ),
                documentType(
                    "ufo glyphspackage fontra rcjk".split(), LSTypeIsPackage=True
                ),
            ],
        },
    )
