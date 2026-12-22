#!/usr/bin/env bash
# One-time switch: the new LCL website (built in _newsite/) becomes the main address.
# The old site is kept as classic.html; /v2/ links forward to the main address. Safe to run twice.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f classic.html ]; then echo "Already switched."; exit 0; fi
[ -f _newsite/index.html ] || { echo "_newsite/ is missing"; exit 1; }
git mv index.html classic.html
python3 - <<'PY'
import re
p = 'classic.html'; s = open(p, encoding='utf-8').read()
s = re.sub(r'<script>/\* From 22 Dec 2026 8:30 PM IST.*?</script>', '', s, count=1, flags=re.S)
open(p, 'w', encoding='utf-8').write(s)
PY
cp _newsite/index.html index.html
rm -rf assets && cp -r _newsite/assets assets
cat > v2/index.html <<'HTML'
<!doctype html><html><head><meta charset="utf-8"><title>LCL</title>
<script>location.replace('../' + location.hash);</script>
<meta http-equiv="refresh" content="0; url=../"></head><body><a href="../">Open the LCL website</a></body></html>
HTML
sed -i "s|index.html?classic|classic.html|" tools/status_json.py
echo "Switched."
