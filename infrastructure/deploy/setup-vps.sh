#!/usr/bin/env bash
# One-time setup of /opt/business-os on the VPS. Run it ON the VPS as `deploy`; it reads the secrets from stdin as
# KEY=VALUE lines (never from argv, so they stay out of `ps` and shell history) and writes them only to /opt/business-os/.env (0600).
#   ssh deploy@VPS 'bash -s' < infrastructure/deploy/setup-vps.sh   with the env lines prepended by the caller.
set -euo pipefail
umask 077
D=/opt/business-os
mkdir -p "$D"; cd "$D"

# 1. .env from stdin, plus generated secrets that never existed anywhere else
cat > .env.new
grep -q '^POSTGRES_PASSWORD=' .env.new || echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" >> .env.new
grep -q '^APP_ENCRYPTION_KEY=' .env.new || echo "APP_ENCRYPTION_KEY=$(openssl rand -hex 32)" >> .env.new
grep -q '^BOS_TAG=' .env.new || echo "BOS_TAG=v0.0.0" >> .env.new
[ -f .env ] && cp .env ".env.bak-$(date +%Y%m%d%H%M%S)"
mv .env.new .env; chmod 600 .env
echo "env written: $(grep -c . .env) lines"
