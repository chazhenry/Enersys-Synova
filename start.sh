#!/usr/bin/env bash
# Run with `bash start.sh` from Git Bash; Ctrl+C stops both child processes.
set -euo pipefail
cd "$(dirname "$0")"
API_PORT="${SYNOVA_API_PORT:-8000}"
UI_PORT="${SYNOVA_UI_PORT:-5174}"
if [[ ! -d backend/.venv ]]; then python -m venv backend/.venv; fi
if [[ -x backend/.venv/Scripts/python.exe ]]; then PY="$PWD/backend/.venv/Scripts/python.exe"
else PY="$PWD/backend/.venv/bin/python"; fi
if ! "$PY" -c 'import fastapi,pymodbus,uvicorn,httpx,httpx2' >/dev/null 2>&1; then
  "$PY" -m pip install -r backend/requirements.txt
fi
[[ -d frontend/node_modules ]] || (cd frontend; npm ci)
export SYNOVA_API_TARGET="http://127.0.0.1:$API_PORT"
cleanup(){ trap - EXIT INT TERM; kill "${API_PID:-}" "${UI_PID:-}" 2>/dev/null || true; }
trap cleanup EXIT INT TERM
(cd backend; exec "$PY" -m uvicorn main:app --host 127.0.0.1 --port "$API_PORT") & API_PID=$!
(cd frontend; exec npm run dev -- --port "$UI_PORT" --strictPort) & UI_PID=$!
echo "Synova: http://127.0.0.1:$UI_PORT/ (Ctrl+C stops both servers)"
wait -n "$API_PID" "$UI_PID"
