#!/usr/bin/env bash
# Consistent live SQLite backup for local DBeaver inspection. No credentials printed.
set -euo pipefail
cd "$(dirname "$0")/.."
source deploy/common.sh
TARGET="$DEPLOY_USER@$DEPLOY_HOST"
OPTS=(-i "$DEPLOY_KEY" "${SSH_OPTS[@]}")
REMOTE="$(ssh "${OPTS[@]}" "$TARGET" 'sudo mktemp /tmp/synova-db-XXXXXXXX.db')"
[[ "$REMOTE" =~ ^/tmp/synova-db-[a-zA-Z0-9]+\.db$ ]] || exit 1
trap 'ssh "${OPTS[@]}" "$TARGET" "rm -f -- '\''$REMOTE'\''" >/dev/null 2>&1 || true' EXIT
ssh "${OPTS[@]}" "$TARGET" "sudo python3 - '$REMOTE'" <<'PY'
import os,pwd,sqlite3,sys
source=sqlite3.connect('file:/var/lib/synova/synova.db?mode=ro',uri=True)
target=sqlite3.connect(sys.argv[1]); source.backup(target); target.close(); source.close()
user=pwd.getpwnam('koufax32'); os.chown(sys.argv[1],user.pw_uid,user.pw_gid); os.chmod(sys.argv[1],0o600)
PY
mkdir -p tmp
scp -q "${OPTS[@]}" "$TARGET:$REMOTE" tmp/synova-live-snapshot.db
echo "DBeaver SQLite file: $(pwd -W 2>/dev/null || pwd)/tmp/synova-live-snapshot.db"
echo 'No database username/password. This is a snapshot; rerun to refresh.'
