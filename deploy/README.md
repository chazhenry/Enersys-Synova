# Deployment using the HVAC infrastructure

Live route: **https://hvac-tools.hypercardai.com/synova/**.
API: **https://hvac-tools.hypercardai.com/synova/api/health**.

Koufax hosts the isolated `synova` service at 127.0.0.1:8033 (Python 3.11).
The existing HVAC nginx hostname includes one new `/synova/` route snippet,
serving the static frontend and forwarding API/WebSocket traffic. Existing
HVAC and AirSim routes remain in their own namespaces. This provides a working
deployment using the existing TLS/Cloudflare routing without a new DNS record.

Marconi retains a matching release under `/home/azureuser/synova/current/`,
with the frontend in `frontend/`. The original Hypercard homepage checkout is
not configured on Marconi; this workflow does not republish unrelated website
content. If a future homepage deployment imports these files at `/synova/`,
build with the absolute API base
`https://hvac-tools.hypercardai.com/synova/api` instead of `/synova/api`.

## Deploy from Git Bash

Copy `deploy.env.example` to ignored `deploy.env`. Point both key settings at
the same existing HVAC key files or restricted copies of them. The originals
remain outside this repository. Then:

```bash
bash deploy/deploy-both.sh
```

To publish source changes to the existing GitHub repository after verification:

```bash
bash deploy/publish-source.sh "Describe the release"
```

This checks staged source for private environment files, keys, and databases,
then commits and pushes `main`. Use separate lines for separate Git commands.
`bash deploy/bump-version.sh` updates the frontend and backend version stamps
using the HVAC date/letter convention before a new release.

The script tests locally, builds with `/synova/` asset paths, packages source
and frontend, uploads to Koufax, installs into an isolated venv, tests on Linux,
imports HVAC account hashes into the independent Synova database, restarts the
Synova service and checks health. Keys are never bundled. Provider environment
values travel in SSH stdin and install as `/etc/synova.env` with mode 640.
The source environment is ignored `backend/.env`.

The installer backs up the existing nginx configuration, verifies it with
`nginx -t`, and reloads only after validation. API startup failure restores
the prior release when present. Static files and backend use the same release
symlink, and previous releases stay under `/opt/synova/releases/`.

Owned paths:

- `/opt/synova/` — release source, static frontend, venv and backups
- `/var/lib/synova/` — independent accounts, chat feedback and settings
- `/etc/synova.env` — provider environment, readable by root/service user
- `/etc/systemd/system/synova.service`
- `/etc/nginx/synova.location.conf`
- One include line inside `/etc/nginx/sites-available/hvac_tools`
- `/home/azureuser/synova/` on Marconi — staged release copies without secrets

Modbus is bound only to 127.0.0.1:5020 on Koufax. For a remote test client:

```bash
ssh -i <existing-key.pem> -L 15020:127.0.0.1:5020 koufax32@192.168.86.30
```

Then connect the PLC client to localhost:15020, unit 1. Use another local port
when the local simulator already owns 5020.

## Inspect SQLite with DBeaver

There is no database username or password. Create a SQLite connection and select
`backend/synova.db` to inspect local development. For a consistent copy of the
live Koufax database:

```bash
bash deploy/db-snapshot.sh
```

Select `tmp/synova-live-snapshot.db` as DBeaver's SQLite database file. This is
a snapshot; rerun the script to refresh it. The live source remains
`/var/lib/synova/synova.db` on Koufax. It has independent Synova data and stores
account password/session hashes rather than plaintext passwords. SQLite has no
TCP database port to tunnel. The snapshot is ignored by Git.

## Roll back

On Koufax, after verifying `/opt/synova/previous` points into its release directory:

```bash
sudo systemctl stop synova
sudo ln -sfn "$(readlink -f /opt/synova/previous)" /opt/synova/current.next
sudo mv -Tf /opt/synova/current.next /opt/synova/current
sudo systemctl start synova
```

The separate database survives releases. Nginx/environment/service backups are
kept under `/opt/synova/backups/` if a deployment configuration rollback is needed.
