#!/usr/bin/env bash
# Renders listing/hero/hero.html to listing/assets/hero-{connector,agent}.png (1200x1200)
# with headless Chrome, so the RoundHog woff2 fonts and SVG hoggies render as on the web.
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
for v in connector agent; do
  out="listing/assets/hero-$v.png"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --allow-file-access-from-files --virtual-time-budget=3000 --window-size=1200,1200 \
    --screenshot="$PWD/$out" "file://$PWD/listing/hero/hero.html?v=$v" >/dev/null 2>&1
  echo "$out"
done
