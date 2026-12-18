#!/usr/bin/env bash
# Read-only account lookup; never retrieves password hashes or session tokens.
set -euo pipefail
cd "$(dirname "$0")/.."
source deploy/common.sh
QUERY="${1:-goldfinger}"
[[ "$QUERY" =~ ^[a-zA-Z0-9.@_-]{2,100}$ ]] || { echo 'Use a name or email, 2–100 characters'; exit 1; }
ssh -i "$DEPLOY_KEY" "${SSH_OPTS[@]}" "$DEPLOY_USER@$DEPLOY_HOST" "sudo python3 - '$QUERY'" <<'PY'
import sqlite3,json,sys
query='%'+sys.argv[1].lower()+'%'
for label,path in [('Synova','/var/lib/synova/synova.db'),('HVAC','/var/lib/hvac_tools/hvac_sim.db')]:
    db=sqlite3.connect('file:'+path+'?mode=ro',uri=True)
    db.row_factory=sqlite3.Row
    rows=db.execute("SELECT fname,lname,email,login_count FROM users WHERE lower(lname) LIKE ? OR lower(fname) LIKE ? OR lower(email) LIKE ?",(query,query,query)).fetchall()
    print(label+': '+json.dumps([dict(r) for r in rows]))
    db.close()
PY
