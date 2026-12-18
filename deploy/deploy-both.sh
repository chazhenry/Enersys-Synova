#!/usr/bin/env bash
# Test/build/deploy to Koufax, then stage the identical release on Marconi.
set -euo pipefail
cd "$(dirname "$0")/.."
source deploy/common.sh
SKIP_MARCONI=0
SKIP_BUILD=0
for arg in "$@"; do
  case "$arg" in
    --skip-marconi) SKIP_MARCONI=1 ;;
    --skip-build) SKIP_BUILD=1 ;;
    *) echo "Unknown option: $arg"; exit 1 ;;
  esac
done
(cd backend; "$PY" -m pytest -q)
if [[ "$SKIP_BUILD" == 0 ]]; then build_frontend; fi
[[ -f frontend/dist/index.html ]] || { echo 'Build the frontend before deploying'; exit 1; }
TEMP_ROOT="$(cd "${TMPDIR:-/tmp}" && pwd -P)"
BUNDLE="$(mktemp "$TEMP_ROOT/synova-release-XXXXXXXX.tgz")"
trap 'rm -f -- "$BUNDLE"' EXIT
# Repack into the shared frontend/backend/deploy layout without credentials or runtime data.
STAGE="$(mktemp -d "$TEMP_ROOT/synova-stage-XXXXXXXX")"
STAGE="$(cd "$STAGE" && pwd -P)"
cleanup(){
  rm -f -- "$BUNDLE"
  if [[ "$(dirname "$STAGE")" == "$TEMP_ROOT" && "$(basename "$STAGE")" == synova-stage-* ]]; then rm -rf -- "$STAGE"; fi
}
trap cleanup EXIT
mkdir -p "$STAGE/backend" "$STAGE/frontend" "$STAGE/deploy"
cp backend/*.py backend/requirements.txt backend/pytest.ini "$STAGE/backend/"
cp -R backend/tests "$STAGE/backend/"
cp -R frontend/dist/. "$STAGE/frontend/"
cp deploy/synova.service deploy/synova.location.conf deploy/remote-install.sh deploy/import-accounts.py "$STAGE/deploy/"
tar -czf "$BUNDLE" --exclude=__pycache__ --exclude='*.pyc' -C "$STAGE" .
TARGET="$DEPLOY_USER@$DEPLOY_HOST"
OPTS=(-i "$DEPLOY_KEY" "${SSH_OPTS[@]}")
REMOTE="$(ssh "${OPTS[@]}" "$TARGET" 'umask 077; mktemp -u /tmp/synova-XXXXXXXX')"
[[ "$REMOTE" =~ ^/tmp/synova-[a-zA-Z0-9]+$ ]] || exit 1
scp -q "${OPTS[@]}" "$BUNDLE" "$TARGET:$REMOTE.tgz"
scp -q "${OPTS[@]}" deploy/remote-install.sh "$TARGET:$REMOTE.sh"
if [[ -f backend/.env ]]; then
  ssh "${OPTS[@]}" "$TARGET" "umask 077; cat > '$REMOTE.env'" < <(sed 's/\r$//' backend/.env)
fi
ssh "${OPTS[@]}" "$TARGET" "sudo bash '$REMOTE.sh' '$REMOTE.tgz' '$REMOTE.env'; rc=\$?; rm -f '$REMOTE.sh' '$REMOTE.env'; exit \$rc"
if [[ "$SKIP_MARCONI" == 0 ]]; then
  bash deploy/stage-marconi.sh "$BUNDLE"
fi
curl -fsS "https://$API_DOMAIN/synova/api/health"
echo; echo "Live: https://$API_DOMAIN/synova/"
