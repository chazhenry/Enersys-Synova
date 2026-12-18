#!/usr/bin/env bash
# Keep a matching credential-free release on the same Marconi host as HVAC/AirSim.
set -euo pipefail
cd "$(dirname "$0")/.."
source deploy/common.sh
BUNDLE="${1:?Pass the built Synova release archive}"
[[ -f "$BUNDLE" ]] || exit 1
[[ "$MARCONI_ROOT" == /home/azureuser/synova ]] || { echo 'Unexpected staging path'; exit 1; }
TARGET="$MARCONI_USER@$MARCONI_HOST"
OPTS=(-i "$MARCONI_KEY" "${SSH_OPTS[@]}")
ID="$(date -u +%Y%m%dT%H%M%SZ)-$$"
ssh "${OPTS[@]}" "$TARGET" 'if [ -e /home/azureuser/synova ] && [ ! -f /home/azureuser/synova/.synova-owned ]; then echo "Unowned Synova staging path"; exit 1; fi; mkdir -p /home/azureuser/synova/releases; touch /home/azureuser/synova/.synova-owned'
scp -q "${OPTS[@]}" "$BUNDLE" "$TARGET:$MARCONI_ROOT/releases/$ID.tgz"
ssh "${OPTS[@]}" "$TARGET" "mkdir -p '$MARCONI_ROOT/releases/$ID'; tar -xzf '$MARCONI_ROOT/releases/$ID.tgz' -C '$MARCONI_ROOT/releases/$ID'; ln -sfn '$MARCONI_ROOT/releases/$ID' '$MARCONI_ROOT/current'"
echo "Matching release staged on Marconi: $MARCONI_ROOT/current/"
