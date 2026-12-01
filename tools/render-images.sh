#!/bin/bash
# =========================================================
# render-images.sh — SVG → JPG (headless Chrome + ffmpeg)
# Запуск из корня проекта: bash tools/render-images.sh
# =========================================================
set -e
cd "$(dirname "$0")/.."
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d)"
node tools/generate-images.mjs

render () {  # $1 имя, $2 ширина, $3 высота
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --no-first-run \
    --user-data-dir="$TMP/profile" --force-device-scale-factor=1 \
    --window-size="$2,$3" --screenshot="$TMP/$1.png" "file://$PWD/tools/svg/$1.svg" >/dev/null 2>&1
  ffmpeg -loglevel error -y -i "$TMP/$1.png" -q:v 3 "assets/img/$1.jpg"
  echo "jpg: assets/img/$1.jpg"
}

render hero 1920 1080
for i in 1 2 3 4 5 6; do render "ai$i" 1200 900; done
render poster 1280 720
rm -rf "$TMP"
