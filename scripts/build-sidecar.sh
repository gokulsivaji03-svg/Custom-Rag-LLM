#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
VENV_DIR="${SIDECAR_VENV_DIR:-$BACKEND_DIR/.venv-sidecar}"
DIST_DIR="$BACKEND_DIR/dist"
BUILD_DIR="$BACKEND_DIR/build/pyinstaller"
BINARIES_DIR="$ROOT_DIR/frontend/src-tauri/binaries"
PYTHON_BIN="${PYTHON_BIN:-python3}"

if [[ ! -x "$VENV_DIR/bin/python" ]]; then
  echo "Creating sidecar virtual environment at $VENV_DIR"
  "$PYTHON_BIN" -m venv "$VENV_DIR"
fi

echo "Installing backend and PyInstaller dependencies"
"$VENV_DIR/bin/python" -m pip install --disable-pip-version-check -r "$BACKEND_DIR/requirements.txt" pyinstaller

if [[ -n "${TAURI_TARGET_TRIPLE:-}" ]]; then
  TARGET_TRIPLE="$TAURI_TARGET_TRIPLE"
elif [[ "$(uname -s)" == "Darwin" && "$(uname -m)" == "arm64" ]]; then
  TARGET_TRIPLE="aarch64-apple-darwin"
elif [[ "$(uname -s)" == "Darwin" && "$(uname -m)" == "x86_64" ]]; then
  TARGET_TRIPLE="x86_64-apple-darwin"
else
  echo "Unable to infer the Tauri target triple. Set TAURI_TARGET_TRIPLE explicitly." >&2
  exit 1
fi

mkdir -p "$DIST_DIR" "$BUILD_DIR" "$BINARIES_DIR"

echo "Building reflection-coach-backend for $TARGET_TRIPLE"
(
  cd "$BACKEND_DIR"
  PYINSTALLER_CONFIG_DIR="$BUILD_DIR/config" "$VENV_DIR/bin/pyinstaller" \
    --clean \
    --noconfirm \
    --onefile \
    --name reflection-coach-backend \
    --collect-submodules uvicorn \
    --distpath "$DIST_DIR" \
    --workpath "$BUILD_DIR/work" \
    --specpath "$BUILD_DIR" \
    main.py
)

OUTPUT="$BINARIES_DIR/reflection-coach-backend-$TARGET_TRIPLE"
install -m 755 "$DIST_DIR/reflection-coach-backend" "$OUTPUT"
echo "Sidecar ready: $OUTPUT"
