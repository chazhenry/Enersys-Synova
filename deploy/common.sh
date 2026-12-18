#!/usr/bin/env bash
set -euo pipefail
ENV_FILE="${SYNOVA_DEPLOY_ENV:-deploy/deploy.env}"
[[ -f "$ENV_FILE" ]] || { echo "Copy deploy/deploy.env.example to $ENV_FILE first"; exit 1; }
set -a
source <(sed 's/\r$//' "$ENV_FILE")
set +a
[[ "$SERVICE_NAME" == synova && "$APP_PORT" == 8033 && "$SITE_PATH" == /synova/ ]] || { echo 'Use Synova service, port 8033, and /synova/ route'; exit 1; }
[[ "$API_DOMAIN" == hvac-tools.hypercardai.com ]] || { echo 'Expected the existing HVAC API host'; exit 1; }
SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=15 -o ServerAliveInterval=15 -o StrictHostKeyChecking=accept-new)
if [[ -x backend/.venv/Scripts/python.exe ]]; then PY="$PWD/backend/.venv/Scripts/python.exe"
else PY="$PWD/backend/.venv/bin/python"; fi
build_frontend(){
  (cd frontend; [[ -d node_modules ]] || npm ci
    MSYS_NO_PATHCONV=1 VITE_API_BASE=/synova/api npm run build -- --base=/synova/)
}
