#!/usr/bin/env bash
# Makes a Debian package of the app that FontraPakDesktop.spec built:
#   linux/build_deb.sh <version>      writes dist/fontra-pak-desktop_<version>_<arch>.deb
set -euo pipefail

VERSION="$1"
cd "$(dirname -- "${BASH_SOURCE[0]}")/.."
APP="dist/Fontra Pak Desktop"
ID="xyz.fontra.FontraPakDesktop"
ARCH="$(dpkg --print-architecture)"
ROOT="build/deb"
LIB="$ROOT/opt/fontra-pak-desktop"

rm -rf "$ROOT"
mkdir -p "$ROOT/DEBIAN" "$ROOT/opt" "$ROOT/usr/bin" "$ROOT/usr/share/applications" \
    "$ROOT/usr/share/icons/hicolor/scalable/apps" "$ROOT/usr/share/mime/packages" \
    "$ROOT/usr/share/doc/fontra-pak-desktop" "$ROOT/usr/share/fontra-pak-desktop"
cp -a "$APP" "$LIB"

# The graphics drivers of the system load these too, and may need a newer one
rm -f "$LIB"/_internal/libstdc++.so.6 "$LIB"/_internal/libgcc_s.so.1

ln -s "/opt/fontra-pak-desktop/Fontra Pak Desktop" "$ROOT/usr/bin/fontra-pak-desktop"
install -m 644 "linux/$ID.desktop" "$ROOT/usr/share/applications/"
install -m 644 icon/FontraIcon.svg "$ROOT/usr/share/icons/hicolor/scalable/apps/$ID.svg"
install -m 644 linux/xyz.fontra.FontraPak.Native.xml "$ROOT/usr/share/mime/packages/$ID.xml"
install -m 644 LICENSE "$ROOT/usr/share/doc/fontra-pak-desktop/copyright"
install -m 644 linux/apparmor-profile "$ROOT/usr/share/fontra-pak-desktop/"

cat > "$ROOT/DEBIAN/control" <<EOF
Package: fontra-pak-desktop
Version: $VERSION
Architecture: $ARCH
Maintainer: MekaClaude <20024130+MekaClaude@users.noreply.github.com>
Installed-Size: $(du -sk "$ROOT" | cut -f1)
Section: graphics
Priority: optional
Homepage: https://github.com/MekaClaude/fontra
Depends: libc6 (>= 2.35), libstdc++6 (>= 12), libgcc-s1, libgl1, libegl1, libopengl0, libgbm1, libdrm2, libfontconfig1, libfreetype6, libx11-6, libx11-xcb1, libxcb1, libxcb-dri3-0, libasound2t64 | libasound2, libnss3, libnspr4, libdbus-1-3, libglib2.0-0t64 | libglib2.0-0, libwayland-client0, libwayland-cursor0, libwayland-egl1, libwayland-server0, libatomic1, libpulse0, ca-certificates, xdg-utils
Description: font editor for type designers
 Fontra with its own window: draw glyphs, space and kern them, learn type design
 with the built-in courses, and export fonts. No browser is needed.
EOF

cat > "$ROOT/DEBIAN/postinst" <<'EOF'
#!/bin/sh
set -e
# Older versions of AppArmor don't need this profile, and can't read it
if [ "$1" = configure ] && [ -e /etc/apparmor.d/abi/4.0 ]; then
    cp /usr/share/fontra-pak-desktop/apparmor-profile /etc/apparmor.d/fontra-pak-desktop
    if command -v apparmor_parser >/dev/null && [ -d /sys/kernel/security/apparmor ]; then
        apparmor_parser -r -T -W /etc/apparmor.d/fontra-pak-desktop || true
    fi
fi
EOF
cat > "$ROOT/DEBIAN/prerm" <<'EOF'
#!/bin/sh
set -e
if [ "$1" = remove ] && [ -e /etc/apparmor.d/fontra-pak-desktop ]; then
    if command -v apparmor_parser >/dev/null && [ -d /sys/kernel/security/apparmor ]; then
        apparmor_parser -R /etc/apparmor.d/fontra-pak-desktop || true
    fi
    rm -f /etc/apparmor.d/fontra-pak-desktop
fi
EOF
chmod 755 "$ROOT/DEBIAN/postinst" "$ROOT/DEBIAN/prerm"
chmod -R u=rwX,go=rX "$ROOT/opt" "$ROOT/usr"

dpkg-deb --root-owner-group -Zxz --build "$ROOT" "dist/fontra-pak-desktop_${VERSION}_${ARCH}.deb"
