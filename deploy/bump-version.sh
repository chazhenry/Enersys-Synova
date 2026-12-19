#!/usr/bin/env bash
# HVAC release convention, using the user's America/New_York date.
set -euo pipefail
cd "$(dirname "$0")/.."
# Git Bash can silently use GMT for IANA zone names. Use Eastern DST rules.
DATE="$(TZ='EST5EDT,M3.2.0/2,M11.1.0/2' date +%y.%m.%d)"
if [[ -x backend/.venv/Scripts/python.exe ]]; then PY=backend/.venv/Scripts/python.exe
elif [[ -x backend/.venv/bin/python ]]; then PY=backend/.venv/bin/python
else PY=python; fi
"$PY" - "$DATE" <<'PY'
from pathlib import Path
import re,sys
p=Path('frontend/src/version.ts'); text=p.read_text(); old=re.search(r"APP_VERSION = '([^']+)'",text)[1]; today=sys.argv[1]
suffix=old[len(today):] if old.startswith(today) else ''
if not old.startswith(today): suffix='a'
elif not suffix: suffix='a'
else:
    digits=list(suffix); i=len(digits)-1
    while i>=0 and digits[i]=='z': digits[i]='a'; i-=1
    if i<0: digits.insert(0,'a')
    else: digits[i]=chr(ord(digits[i])+1)
    suffix=''.join(digits)
version=today+suffix
p.write_text(re.sub(r"APP_VERSION = '[^']+'",f"APP_VERSION = '{version}'",text),encoding='utf-8')
p=Path('backend/main.py'); text=p.read_text(); p.write_text(re.sub(r"VERSION = '[^']+'",f"VERSION = '{version}'",text),encoding='utf-8')
print(version)
PY
