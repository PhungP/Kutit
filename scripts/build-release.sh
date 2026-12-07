#!/bin/bash
# Build a signed KutitPlay .wgt from app/ using a clean staging copy (no stale signatures, samples or dev files).
# Usage: scripts/build-release.sh <certificate-profile-name> [output-dir]
set -euo pipefail
VERSION="$(sed -n 's/.*<widget[^>]* version="\([^"]*\)".*/\1/p' "$(cd "$(dirname "$0")/.." && pwd)/app/config.xml" | head -1)"
PROFILE="${1:?usage: build-release.sh <certificate-profile-name> [output-dir]}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="${2:-$ROOT/release}"; STAGE="$(mktemp -d)/KutitPlay"
export PATH="$HOME/tizen-studio/tools:$HOME/tizen-studio/tools/ide/bin:$PATH"
cd "$ROOT" && node scripts/check-syntax.js || { echo "syntax check failed (Node 12 / Chromium 85) - not building"; exit 1; }
cd "$ROOT" && node --test test/ >/tmp/kutit-test.log 2>&1 || { tail -40 /tmp/kutit-test.log; echo "unit tests failed - not building"; exit 1; }
mkdir -p "$STAGE" "$OUT" && rsync -a --exclude 'author-signature.xml' --exclude 'signature1.xml' --exclude '.manifest.tmp' --exclude '*.wgt' --exclude '.DS_Store' --exclude 'lang/*.json' "$ROOT/app/" "$STAGE/"
# the shared core lives in src/core; make sure the packaged copy is identical
rm -rf "$STAGE/core" && cp -R "$ROOT/src/core" "$STAGE/core"
grep -q 'devSha: false' "$STAGE/service/service.js" || { echo "service.js must have devSha: false"; exit 1; }
! grep -rn "192\.168\.1\.73\|DEBUG_URL\|REPORT_URL" "$STAGE" --include='*.js' --include='*.html' --include='*.xml' || { echo "dev hook left in package"; exit 1; }
rm -f "$OUT"/*.wgt; tizen package -t wgt -s "$PROFILE" -o "$OUT" -- "$STAGE"
cd "$OUT" && mv ./*.wgt "KutitPlay-$VERSION.wgt" && shasum -a 256 "KutitPlay-$VERSION.wgt" | tee "KutitPlay-$VERSION.wgt.sha256" && ls -l "KutitPlay-$VERSION.wgt"
