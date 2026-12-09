#!/bin/bash
# Vybra Stage: downloads the latest version, puts it in Applications and opens it.
# Downloaded this way (curl, not a browser) the app carries no quarantine flag, so macOS opens it without the "unidentified developer" block.
set -euo pipefail
URL=https://github.com/stearde/vybra-stage/releases/latest/download/Vybra-Stage-mac-arm64.zip
APP="Vybra Stage.app"
[ "$(uname -m)" = arm64 ] || { echo "Vybra Stage needs a Mac with Apple silicon (M1 or later)."; exit 1; }
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
echo "Downloading Vybra Stage…"
curl -fL --progress-bar "$URL" -o "$TMP/vybra.zip"
ditto -x -k "$TMP/vybra.zip" "$TMP"
# an open copy is closed first (it asks if it is on air)
if pgrep -xq "Vybra Stage"; then osascript -e 'quit app "Vybra Stage"' >/dev/null 2>&1 || true; sleep 2; fi
pgrep -xq "Vybra Stage" && { echo "Vybra Stage is still open: quit it and run this again."; exit 1; }
DEST=/Applications; [ -w "$DEST" ] || DEST="$HOME/Applications"; mkdir -p "$DEST"
rm -rf "${DEST:?}/$APP"; ditto "$TMP/$APP" "$DEST/$APP"
xattr -dr com.apple.quarantine "$DEST/$APP" 2>/dev/null || true
echo "Vybra Stage is in $DEST. Opening it…"
open "$DEST/$APP"
