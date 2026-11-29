#!/bin/bash
# Build an UNSIGNED KutitPlay package folder + zip (no certificate, no device ID, no personal data) that anyone can sign with their own Samsung certificate.
# Usage: scripts/build-unsigned.sh [output-dir]      Then, on your machine:  unzip it, and run  tizen package -t wgt -s <your-profile> -- KutitPlay   (see docs/BUILD_YOURSELF.md)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="${1:-$ROOT/release}"; VERSION="$(sed -n 's/.*<widget[^>]* version="\([^"]*\)".*/\1/p' "$ROOT/app/config.xml" | head -1)"
STAGE_PARENT="$(mktemp -d)"; STAGE="$STAGE_PARENT/KutitPlay"
cd "$ROOT" && node --test test/ >/dev/null 2>&1 || { echo "unit tests failed - not building"; exit 1; }
mkdir -p "$STAGE" "$OUT" && rsync -a --exclude 'author-signature.xml' --exclude 'signature1.xml' --exclude '.manifest.tmp' --exclude '*.wgt' --exclude '.DS_Store' --exclude 'lang/*.json' "$ROOT/app/" "$STAGE/"
rm -rf "$STAGE/core" && cp -R "$ROOT/src/core" "$STAGE/core"
grep -q 'devSha: false' "$STAGE/service/service.js" || { echo "service.js must have devSha: false"; exit 1; }
! grep -rn "192\.168\.1\.73\|DEBUG_URL\|REPORT_URL" "$STAGE" --include='*.js' --include='*.html' --include='*.xml' || { echo "dev hook left in package"; exit 1; }
# privacy guard: no signatures, certificates, device ids or e-mail addresses may be in the package
[ -z "$(find "$STAGE" \( -name '*signature*' -o -name '*.p12' -o -name '*.pem' -o -name '*.crt' -o -name '*.cer' \) -print)" ] || { echo "signature/certificate file in package"; exit 1; }
! grep -rIEn "tizen:deviceid|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}" "$STAGE" || { echo "device id or e-mail found in package"; exit 1; }
ZIP="$OUT/KutitPlay-$VERSION-unsigned.zip"; rm -f "$ZIP"; (cd "$STAGE_PARENT" && zip -qr "$ZIP" KutitPlay) && cd "$OUT" && shasum -a 256 "$(basename "$ZIP")" | tee "$(basename "$ZIP").sha256" && ls -l "$(basename "$ZIP")"
