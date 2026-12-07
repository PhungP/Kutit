#!/bin/bash
# Read-only smoke check of the KutitPlay background service on the real TV (runs on Node 12.16.3 there), through sdb port forwarding. Needs the app open once (starts the service).
# Usage: scripts/tv-smoke.sh <tv-ip:26101>      Writes nothing on the TV. Output is meant to be pasted into docs/ as dated evidence.
set -u
TV="${1:?usage: tv-smoke.sh <tv-ip:26101>}"; export PATH="$HOME/tizen-studio/tools:$PATH"; LP=18890
sdb connect "$TV" >/dev/null 2>&1; sdb -s "$TV" forward tcp:$LP tcp:8890 >/dev/null 2>&1 || { echo "FAIL: cannot forward (is sdb connected to $TV?)"; exit 1; }
get() { curl -s -m 5 "http://127.0.0.1:$LP$1"; }
echo "== $(date -u +%FT%TZ) =="; st="$(get /api/status)"; [ -n "$st" ] || { echo "FAIL: service not answering on 8890 (open the app on the TV first)"; exit 1; }
echo "status: $st" | cut -c1-300
python3 - "$st" <<'PY'
import json,sys; j=json.loads(sys.argv[1]); assert j.get('app')=='grape2play-media', 'unexpected app'; print('version', j['version'], 'retired', j['retired'])
PY
echo "diag:"; get /api/diag | python3 -c "import sys,json; d=json.load(sys.stdin); print('  node', d.get('node'), 'service v', d.get('version'), 'lagMaxMs', d.get('lagMaxMs'), 'tokens', d.get('tokens'))"
echo "session:"; get /api/session | python3 -c "import sys,json; j=json.load(sys.stdin); print('  status', j['status'], 'desired', j['desired'], 'speaker', j['speaker'], 'pos', j['position']); [print('  ev:', e) for e in j['events']]"
echo "K-1 check (POST without X-Kutit must be refused):"; code=$(curl -s -m 5 -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: text/plain' -H 'Origin: http://evil.example' "http://127.0.0.1:$LP/api/session/cmd" -d '{}'); echo "  HTTP $code (expect 403)"; [ "$code" = 403 ] || echo "  FAIL"
echo "cast scan:"; get '/api/cast/scan?ms=3000' | python3 -c "import sys,json; d=json.load(sys.stdin); print('  devices', [(x['name'],x['kind']) for x in d['devices']])"
