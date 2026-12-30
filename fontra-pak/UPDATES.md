# Updates of Fontra Pak Desktop

The app looks for new versions in the
[releases of this repository](https://github.com/MekaClaude/fontra/releases): a few
seconds after it starts, and then about once a day. If there is one, the home screen
shows a button. Nothing is downloaded or installed until the user asks for it.
**Help > Check for Updates...** looks right away, and "Look for new versions
automatically" in the preferences turns the daily check off.

The code is in `updater.py` (finding, downloading, installing) and `updatedialog.py`
(the window). The original Fontra Pak, without tabs, still looks for the releases of
`fontra/fontra-pak`.

## Publishing a version that the app finds

1. Set a higher version in `src/fontra/_version.py`, and let GitHub build the apps.
2. Make a release, and add the files **with the names that the build gave them**:

   | System | File |
   |---|---|
   | Windows | `Fontra-Pak-Desktop-Setup-v2026.12.30.01.exe` |
   | Mac, Apple Silicon | `Fontra-Pak-Desktop-v2026.12.30.01-macOS-Apple-Silicon.dmg` |
   | Mac, Intel | `Fontra-Pak-Desktop-v2026.12.30.01-macOS-Intel.dmg` |
   | Debian, Ubuntu | `fontra-pak-desktop_2026.12.30.01_amd64.deb` |

The version is read from the file names, not from the tag. The app offers the highest
version that has a file for its system, so a release can be for some systems only.
Releases that are marked as "pre-release" count, too; drafts don't. The text of the
release is shown to the user.

To withdraw a version, delete its files or its release. Apps that already have it stay
on it until there is a higher version.

## How it installs

The app checks the size and the SHA-256 checksum that GitHub reports for the file. Then
it closes, and opens again with the same fonts:

- **Windows**: runs the installer, which only shows its progress. It installs in the
  same folder.
- **macOS**: copies the app from the disk image next to the installed one, checks it,
  and exchanges the two. If the app isn't in a folder that the user can write to, or
  copying fails, it opens the disk image instead.
- **Debian and Ubuntu**: installs the package with `apt-get`. The system asks for the
  password of an administrator.

If the new version was not installed, the app says so the next time it starts, and shows
the log.

## Limits

The apps are not signed with a certificate:

- The checksum proves that the file is the one on GitHub, not who made it. Whoever can
  publish releases here can update the app of every user.
- On Windows, Smart App Control or a virus scanner can block the installer.
- On macOS, the system sees every version as a different app. It can ask again for access
  to folders, or ask to allow the new version in Privacy & Security.
- The versions up to 2026.12.28.03 can't update themselves. They need one more update by
  hand.
