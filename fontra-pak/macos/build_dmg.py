import os
import subprocess
import sys
import tempfile

appPath = os.path.abspath(sys.argv[1])
appFileName = os.path.basename(appPath)
appName, _ = os.path.splitext(appFileName)

dmgPath = os.path.abspath(sys.argv[2])
if os.path.exists(dmgPath):
    os.remove(dmgPath)


def directory_size(path):
    """Total size of the files in a directory tree, following no symlinks."""
    total = 0
    for root, _dirs, files in os.walk(path):
        for name in files:
            file_path = os.path.join(root, name)
            if os.path.islink(file_path):
                continue
            total += os.path.getsize(file_path)
    return total


# A universal2 build is much larger than the old fixed 300 MB image allowed.
# Size the image from the app itself, with a generous HFS+ slack factor.
app_bytes = directory_size(appPath)
image_size_mb = max(300, (app_bytes * 5 // 4) // (1024 * 1024) + 32)
print(f"app size: {app_bytes / (1024 * 1024):.1f} MB; image size: {image_size_mb} MB")


def run_quietly(command):
    """Run hdiutil, but show its output if it fails (-quiet hides it otherwise)."""
    result = subprocess.run(command, text=True, capture_output=True)
    if result.returncode:
        print("command failed:", " ".join(command))
        print(result.stdout)
        print(result.stderr, file=sys.stderr)
        result.check_returncode()


with tempfile.TemporaryDirectory() as imgPath:
    appOnImagePath = os.path.join(imgPath, appFileName)
    # We temporarily _move_ the app, as shutil.copytree() apparently
    # invalidates a couple of the app's code signatures :(
    os.rename(appPath, appOnImagePath)
    try:
        os.symlink("/Applications", os.path.join(imgPath, "Applications"))

        _, tmpImagePath = tempfile.mkstemp(suffix=".dmg")
        try:
            createCommand = [
                "hdiutil",
                "create",
                "-fs",
                "HFS+",
                "-size",
                f"{image_size_mb}m",
                "-srcfolder",
                imgPath,
                "-volname",
                appName,
                "-format",
                "UDZO",
                "-quiet",
                "-ov",  # allow overwrite
                tmpImagePath,
            ]
            run_quietly(createCommand)

            convertCommand = [
                "hdiutil",
                "convert",
                "-format",
                "UDZO",
                "-imagekey",
                "zlib-level=9",
                "-quiet",
                "-o",
                dmgPath,
                tmpImagePath,
            ]
            run_quietly(convertCommand)
        finally:
            if os.path.exists(tmpImagePath):
                os.remove(tmpImagePath)
    finally:
        os.rename(appOnImagePath, appPath)
