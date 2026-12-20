# Persistent staging for Kontor

A staging stack that stays up so a build from main can be opened and tried before it is released. It is separate from production
(own database, fictional demo data only) and noindex.

## How a build gets here
Label a pull request `deploy-staging` before merging it. When it lands on main, `.github/workflows/staging-main.yml` builds the commit
as `ghcr.io/wolfi-owo/kontor:main-<sha7>` and deploys it here. Any commit can also be deployed by hand: Actions, "Staging from main",
Run workflow. The workflow does nothing until the repository variable `STAGING_FROM_MAIN` is `true`.

## One-time setup on the VPS (needs the owner's approval, nothing here has been applied)
1. `mkdir /opt/kontor-staging`, copy `docker-compose.yml` and `deploy.sh` into it, `chmod +x deploy.sh`.
2. Create `/opt/kontor-staging/.env` with one line, `POSTGRES_PASSWORD=<new random value>`.
3. Replace the key line for the staging deploy key in `~/.ssh/authorized_keys` so its forced command is `/opt/kontor-staging/deploy.sh`
   (the old `/opt/business-os-staging/deploy.sh` only accepts release tags and tears its stack down again).
4. Add the DNS record and the Caddy block from `Caddyfile.snippet`, restart the caddy container, `curl` every host.
5. Set the repository variable: `gh variable set STAGING_FROM_MAIN --body true -R Wolfi-OwO/kontor`.
