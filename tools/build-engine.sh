#!/usr/bin/env bash
# Requires git, cmake, ninja, Python 3 and Emscripten 6.0.12 on PATH.
set -euo pipefail
project="$(cd "$(dirname "$0")/.." && pwd)"
work="${CF_BUILD_ROOT:-$project/.local/engine-build}"
src="$work/openfodder"
build="$work/build"
revision=6b2a344a53e33bf87212e3fcc96cb94bc35003d0
if [[ ! -d "$src/.git" ]]; then
    mkdir -p "$src"
    git -C "$src" init -q
    git -C "$src" remote add origin https://github.com/OpenFodder/openfodder.git
    git -C "$src" fetch --depth 1 origin "$revision"
    git -C "$src" checkout --detach FETCH_HEAD
fi
if [[ "$(git -C "$src" rev-parse HEAD)" != "$revision" ]]; then
    echo "Unexpected Open Fodder source revision at $src" >&2
    exit 1
fi
git -C "$src" submodule update --init --depth 1 Run
# The campaign patch extends several touch.patch hunks. A fully patched
# checkout therefore cannot reverse-check touch.patch on its own.
career_applied=no
if git -C "$src" apply --reverse --check "$project/engine/web-career.patch" 2>/dev/null; then
    career_applied=yes
fi
for patch in "$project"/engine/*.patch; do
    if [[ "$career_applied" == yes && "$patch" == */touch.patch ]]; then continue; fi
    if ! git -C "$src" apply --reverse --check "$patch" 2>/dev/null; then
        git -C "$src" apply "$patch"
    fi
done
emcmake cmake -S "$src" -B "$build" -G Ninja \
    -DCMAKE_BUILD_TYPE=Release -DOPENFODDER_ENABLE_NETWORK=OFF \
    -DOPENFODDER_ENABLE_FFMPEG=OFF -DOPENFODDER_AUTO_FFMPEG=OFF \
    "-DCF_WEB_PORT=$project"
cmake --build "$build" --parallel "${CMAKE_BUILD_PARALLEL_LEVEL:-6}"
dest="$project/web/engine"
mkdir -p "$dest/licenses"
cp "$src"/RunE/OpenFodder.{js,wasm,data} "$dest/"
# Do not put the builder's absolute path into the preload dependency key.
python3 - "$dest/OpenFodder.js" <<'PYTHON'
from pathlib import Path
import re, sys
path = Path(sys.argv[1])
loader = path.read_text()
match = re.search(r'PACKAGE_NAME="([^"]+/OpenFodder[.]data)"', loader)
if match:
    path.write_text(loader.replace(match.group(1), "OpenFodder.data"))
PYTHON
cp "$src"/COPYING* "$dest/licenses/"
cp "$build"/web-licenses/*.txt "$dest/licenses/"
emroot="$(em-config EMSCRIPTEN_ROOT)"
cp "$emroot/LICENSE" "$dest/licenses/Emscripten.txt"
