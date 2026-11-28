#!/bin/sh
# Runs a browser script from this folder in Microsoft's Playwright container
# (headless Chromium), from the repository root:
#
#   test/frontend/run.sh visual.cjs orig/public dist/web test/frontend/out
set -eu
PLAYWRIGHT=1.65.1
exec docker run --rm --ipc=host -v "$PWD":/work -w /work "mcr.microsoft.com/playwright:v$PLAYWRIGHT-noble" sh -c '
    mkdir -p /tmp/pw && cd /tmp/pw && npm init -y >/dev/null &&
    npm install --no-audit --no-fund playwright@'"$PLAYWRIGHT"' pngjs@7 pixelmatch@8 >/dev/null 2>&1 &&
    cd /work && NODE_PATH=/tmp/pw/node_modules exec node test/frontend/"$@"' sh "$@"
