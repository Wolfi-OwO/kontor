# Persistent staging for Kontor

A staging stack that stays up so a build from main can be opened and tried before it is released. It is separate from production
(own database, fictional demo data only) and noindex.

## How a build gets here
Every merge to main that passes CI (including the `testing` environment) is deployed: `.github/workflows/staging-main.yml` builds the commit
as `ghcr.io/wolfi-owo/kontor:main-<sha7>` and deploys it here. Any commit can also be deployed by hand: Actions, "Staging from main", Run workflow. Production is only ever a release.

## One-time setup on the VPS (needs the owner's approval, nothing here has been applied)
1. `mkdir /opt/kontor-staging`, copy `docker-compose.yml` and `deploy.sh` into it, `chmod +x deploy.sh`.
2. Create `/opt/kontor-staging/.env` with one line, `POSTGRES_PASSWORD=<new random value>`.
3. Replace the key line for the staging deploy key in `~/.ssh/authorized_keys` so its forced command is `/opt/kontor-staging/deploy.sh`
   (the old `/opt/business-os-staging/deploy.sh` only accepts release tags and tears its stack down again).
4. Add the DNS record and the Caddy block from `Caddyfile.snippet`, restart the caddy container, `curl` every host.
