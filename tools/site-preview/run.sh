#!/usr/bin/env bash
# Look at the website before it is deployed (D-127). Serves a site directory
# the way Cloudflare Pages does, then renders every page at phone width
# (390 pt, 2x) and desktop width (1440 px), light and dark, and reports page
# errors, Content-Security-Policy violations, failed requests, sideways
# scrolling, broken images, em or en dashes, and axe-core accessibility
# findings (WCAG 2 A and AA). Free, about a minute, nothing leaves the machine.
#
#   tools/site-preview/run.sh [sitedir] [outdir]     default: site-next/, tools/site-preview/out
#   PAGES=/,/privacy tools/site-preview/run.sh       only those pages
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
HERE="$ROOT/tools/site-preview"
DEF="$ROOT/site-next"; [ -d "$DEF" ] || DEF="$ROOT/site"
DIR=$(cd "${1:-$DEF}" && pwd)
OUT=${2:-$HERE/out}
mkdir -p "$OUT"
W=$(mktemp -d)
trap 'kill $SERVER 2>/dev/null || true; rm -rf "$W"' EXIT
npm i --prefix "$W" --no-audit --no-fund axe-core@4.10.2 >/dev/null
PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')
node "$HERE/serve.js" "$DIR" "$PORT" >/dev/null 2>&1 & SERVER=$!
sleep 1
node "$HERE/check.js" "http://127.0.0.1:$PORT" "$OUT" "$W/node_modules/axe-core/axe.min.js"
echo "Screenshots in $OUT"
