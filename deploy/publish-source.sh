#!/usr/bin/env bash
# Publish this repository's source after tests/build, following HVAC's commit/push workflow.
set -euo pipefail
cd "$(dirname "$0")/.."
MESSAGE="${1:?Supply a commit message as the first argument}"
BRANCH="${2:-main}"
[[ "$(git branch --show-current)" == "$BRANCH" ]] || { echo "Expected $BRANCH branch"; exit 1; }
[[ "$(git remote get-url origin)" == https://github.com/chazhenry/Enersys-Synova.git ]] || { echo 'Unexpected origin'; exit 1; }
[[ -n "$(git config --get user.name || true)" ]] || git config user.name 'Chaz Henry'
[[ -n "$(git config --get user.email || true)" ]] || { echo 'Configure your Git author email first'; exit 1; }
git add -A
if [[ -x backend/.venv/Scripts/python.exe ]]; then PY=backend/.venv/Scripts/python.exe
elif [[ -x backend/.venv/bin/python ]]; then PY=backend/.venv/bin/python
else PY=python; fi
"$PY" - <<'PY'
import pathlib,re,subprocess
files=subprocess.check_output(['git','diff','--cached','--name-only','-z']).decode().split('\0')
blocked=[]
pattern=re.compile(rb'-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[A-Za-z0-9_-]{24,}|\bgh[pousr]_[A-Za-z0-9]{24,}')
for name in filter(None,files):
    p=pathlib.PurePosixPath(name)
    if p.name=='.env' or name=='deploy/deploy.env' or p.suffix.lower() in ('.pem','.db','.sqlite3') or '.venv' in p.parts or 'node_modules' in p.parts:
        blocked.append(name); continue
    result=subprocess.run(['git','show',':'+name],capture_output=True)
    if result.returncode==0 and b'\0' not in result.stdout and pattern.search(result.stdout): blocked.append(name)
if blocked: raise SystemExit('Sensitive files blocked from publication: '+', '.join(blocked))
print('Staged source checked: no private environment files, keys, databases or recognized key literals.')
PY
git diff --cached --check
if ! git diff --cached --quiet; then git commit -m "$MESSAGE"; fi
echo "Pushing to origin $BRANCH..."
git push -u origin "$BRANCH"
