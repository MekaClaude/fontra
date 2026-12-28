#!/usr/bin/env bash
# Installs what a build of the desktop app needs, with the fontra of this repository.
# Run it in an empty Python environment. It resets the client and the version file.
set -euo pipefail
cd "$(dirname -- "${BASH_SOURCE[0]}")/../.."

# The same versions as in the Windows app
sed -e '/fontra\/fontra\.git/d' \
    -e 's|fontra-compile\.git|&@cd8ec2019e74e06ab2efa81e22cddbc2d81602d7|' \
    -e 's|fontra-glyphs\.git|&@a307b0b5d4cb6c32d44f7e1a46d4026672091750|' \
    -e 's|fontra-rcjk\.git|&@9078afe71a24c2b549c04517d1b8671cbc38562d|' \
    fontra-pak/requirements.txt > fontra-pak/build-requirements.txt
python -m pip install --upgrade pip
python -m pip install . -r fontra-pak/build-requirements.txt \
    -r fontra-pak/requirements-desktop.txt -r fontra-pak/requirements-dev.txt \
    | tee fontra-pak/pip_log.txt
rm fontra-pak/build-requirements.txt

# An app for the other kind of Mac needs libraries that have both kinds of code
if [ "$(uname)" = Darwin ] && [ "${FONTRA_MAC_ARCH:-universal2}" != "$(uname -m)" ]; then
    (
        cd fontra-pak
        python -m pip install delocate
        python macos/ensure_universal_wheels.py pip_log.txt
        python -m pip install --force-reinstall --no-deps build/universal_wheels/*.whl
    )
fi
rm fontra-pak/pip_log.txt

# Installing fontra bundles the client again and writes a version of its own. The app
# gets the client and the version that are in the repository.
git checkout -- src/fontra/client src/fontra/_version.py
git clean -fdq src/fontra/client
cd fontra-pak
python - <<'EOF'
import pathlib
import shutil

import fontra

source = pathlib.Path("../src/fontra").resolve()
package = pathlib.Path(fontra.__file__).parent
assert package != source, "fontra is installed in editable mode"
shutil.rmtree(package / "client")
shutil.copytree(source / "client", package / "client")
shutil.copy(source / "_version.py", package / "_version.py")
EOF
python -c "import fontra; print('fontra', fontra.__version__, fontra.__file__)"
