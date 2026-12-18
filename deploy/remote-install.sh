#!/usr/bin/env bash
# Runs as root on Koufax; isolated Synova paths with rollback on failed startup.
set -euo pipefail
[[ $(id -u) == 0 ]] || { echo 'Run as root'; exit 1; }
BUNDLE="$1"; ENVFILE="$2"
APP=/opt/synova; DATA=/var/lib/synova; SITE=/etc/nginx/sites-available/hvac_tools
[[ "$BUNDLE" == /tmp/synova-*.tgz && "$ENVFILE" == /tmp/synova-*.env ]] || exit 1
[[ -f "$SITE" ]] || { echo 'Existing HVAC nginx site missing'; exit 1; }
if [[ ! -f "$APP/.synova-owned" ]]; then
  [[ ! -e "$APP" && ! -e "$DATA" && ! -e /etc/systemd/system/synova.service && ! -e /etc/nginx/synova.location.conf ]] || { echo 'Unowned Synova paths already exist'; exit 1; }
  ! id synova >/dev/null 2>&1 || { echo 'Synova account already belongs to another install'; exit 1; }
fi
if ss -ltnH | awk '{print $4}' | grep -qE '[:.]8033$'; then
  systemctl is-active --quiet synova || { echo 'Port 8033 is occupied'; exit 1; }
fi
if ss -ltnH | awk '{print $4}' | grep -qE '[:.]5020$'; then
  systemctl is-active --quiet synova || { echo 'Modbus port 5020 is occupied'; exit 1; }
fi
python3.11 -c 'import sys; assert sys.version_info >= (3,11)'
nginx -t
id synova >/dev/null 2>&1 || useradd --system --home-dir "$APP" --shell /usr/sbin/nologin synova
install -d -m 755 "$APP" "$APP/releases" "$APP/backups" "$DATA"
touch "$APP/.synova-owned"
[[ -x "$APP/venv/bin/python" ]] || python3.11 -m venv "$APP/venv"
RELEASE="$(mktemp -d "$APP/releases/release-XXXXXXXX")"
tar -xzf "$BUNDLE" -C "$RELEASE"
"$APP/venv/bin/python" -m pip install --quiet --disable-pip-version-check -r "$RELEASE/backend/requirements.txt"
(cd "$RELEASE/backend"; "$APP/venv/bin/python" -m pytest -q)
PREVIOUS="$(readlink -f "$APP/current" 2>/dev/null || true)"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
[[ ! -f /etc/synova.env ]] || cp -p /etc/synova.env "$APP/backups/environment.$STAMP"
if [[ -f "$ENVFILE" ]]; then install -m 640 -o root -g synova "$ENVFILE" /etc/synova.env; fi
"$APP/venv/bin/python" "$RELEASE/deploy/import-accounts.py" /var/lib/hvac_tools/hvac_sim.db "$DATA/synova.db"
chown -R synova:synova "$DATA"
chmod -R a+rX "$RELEASE"
[[ ! -f /etc/systemd/system/synova.service ]] || cp -p /etc/systemd/system/synova.service "$APP/backups/service.$STAMP"
install -m 644 "$RELEASE/deploy/synova.service" /etc/systemd/system/synova.service
ln -sfn "$RELEASE" "$APP/current.next"; mv -Tf "$APP/current.next" "$APP/current"
systemctl daemon-reload; systemctl enable --quiet synova; systemctl restart synova
healthy=0
for _ in {1..30}; do
  if curl -fsS --max-time 2 http://127.0.0.1:8033/api/health >/dev/null 2>&1; then healthy=1; break; fi
  sleep .5
done
if [[ "$healthy" != 1 ]]; then
  if [[ -n "$PREVIOUS" && "$PREVIOUS" == "$APP/releases/"* ]]; then
    ln -sfn "$PREVIOUS" "$APP/current.next"; mv -Tf "$APP/current.next" "$APP/current"
    [[ ! -f "$APP/backups/environment.$STAMP" ]] || cp -p "$APP/backups/environment.$STAMP" /etc/synova.env
    [[ ! -f "$APP/backups/service.$STAMP" ]] || cp -p "$APP/backups/service.$STAMP" /etc/systemd/system/synova.service
    systemctl daemon-reload; systemctl restart synova
  else systemctl stop synova; fi
  echo 'Synova startup failed; rolled back where a previous release exists'; exit 1
fi
cp -p "$SITE" "$APP/backups/nginx.$STAMP"
HAD_SNIPPET=0
if [[ -f /etc/nginx/synova.location.conf ]]; then cp -p /etc/nginx/synova.location.conf "$APP/backups/snippet.$STAMP"; HAD_SNIPPET=1; fi
install -m 644 "$RELEASE/deploy/synova.location.conf" /etc/nginx/synova.location.conf
python3 - "$SITE" <<'PY'
from pathlib import Path
import sys,re
p=Path(sys.argv[1]); text=p.read_text(); include='    include /etc/nginx/synova.location.conf; # Synova isolated lab'
if include not in text:
    text,count=re.subn(r'(^[ \t]*server_name[ \t]+hvac-tools\.hypercardai\.com;)',lambda m:m[0]+'\n'+include,text,count=1,flags=re.M)
    assert count==1,'Expected HVAC server name not found'
    p.write_text(text)
PY
if ! nginx -t; then
  cp -p "$APP/backups/nginx.$STAMP" "$SITE"
  if [[ "$HAD_SNIPPET" == 1 ]]; then cp -p "$APP/backups/snippet.$STAMP" /etc/nginx/synova.location.conf; else rm -f /etc/nginx/synova.location.conf; fi
  echo 'Invalid nginx configuration; restored prior routing'; exit 1
fi
systemctl reload nginx
route_healthy=0
for _ in {1..20}; do
  if curl -fsS --max-time 3 -H 'Host: hvac-tools.hypercardai.com' http://127.0.0.1/synova/api/health >/dev/null 2>&1; then route_healthy=1; break; fi
  sleep .25
done
[[ "$route_healthy" == 1 ]] || { echo 'Synova route did not become healthy'; exit 1; }
curl -fsS -H 'Host: hvac-tools.hypercardai.com' http://127.0.0.1/synova/api/health
curl -fsS -o /dev/null -H 'Host: hvac-tools.hypercardai.com' http://127.0.0.1/synova/
[[ -z "$PREVIOUS" ]] || ln -sfn "$PREVIOUS" "$APP/previous"
rm -f "$BUNDLE" "$ENVFILE"
echo; echo 'Synova deployed at https://hvac-tools.hypercardai.com/synova/'
