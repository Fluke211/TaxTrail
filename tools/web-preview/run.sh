#!/usr/bin/env bash
# Render the app's screens in a browser and screenshot them, to SEE a layout
# change before it reaches Tyler's phone. There is no iOS simulator in a cloud
# session; this is the next best thing. About two minutes, free, nothing leaves
# the machine.
#
#   tools/web-preview/run.sh [outdir]        (from the repo root)
#
# It works on a throwaway copy of mobile/: installs react-native-web there,
# replaces native-only modules with stubs (stub-native.js), lets the harness
# open Capture in its review state, and builds a web bundle. The app itself is
# never touched. It is a LAYOUT check: no camera, no database, no purchases,
# and react-native-web is not iOS, so fonts and switches differ in detail.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
HERE="$ROOT/tools/web-preview"
OUT=${1:-$HERE/out}
mkdir -p "$OUT"
W=$(mktemp -d)
trap 'kill $SERVER 2>/dev/null || true; rm -rf "$W"' EXIT

tar -C "$ROOT/mobile" --exclude=./ios --exclude=./android --exclude=./node_modules -cf - . | tar -C "$W" -xf -
cp "$HERE/stub-native.js" "$HERE/metro.config.js" "$HERE/harness.tsx" "$W/"
cd "$W"
npm ci --no-audit --no-fund >/dev/null
npx expo install react-dom react-native-web @expo/metro-runtime >/dev/null
# The harness opens the review form directly, which only a real scan reaches.
node -e '
  const fs = require("fs"); const p = "src/screens/CaptureScreen.tsx"; let s = fs.readFileSync(p, "utf8");
  const sig = "export default function CaptureScreen({ onSaved, onSeeAll, receipts, pro, onProChanged }: {";
  if (!s.includes(sig)) { console.error("CaptureScreen signature changed: update run.sh"); process.exit(1); }
  s = s.replace(sig, "export default function CaptureScreen({ onSaved, onSeeAll, receipts, pro, onProChanged, initialPending }: { initialPending?: any;");
  s = s.replace("useState<Pending | null>(null);", "useState<Pending | null>(initialPending ?? null);");
  fs.writeFileSync(p, s);'
node -e 'const fs=require("fs");const p=JSON.parse(fs.readFileSync("package.json"));p.main="harness.tsx";fs.writeFileSync("package.json",JSON.stringify(p,null,2))'
npx expo export --platform web --output-dir dist >/dev/null
(cd dist && python3 -m http.server 8765 >/dev/null 2>&1) & SERVER=$!
sleep 1
node "$HERE/shoot.js" http://localhost:8765 "$OUT"
echo "Screenshots in $OUT"
