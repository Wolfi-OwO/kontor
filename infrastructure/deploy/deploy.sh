#!/usr/bin/env bash
# Forced-command deploy for business-os. CI's SSH key is installed as
#   command="/opt/business-os/deploy.sh",restrict ssh-ed25519 AAAA...
# so the only thing it can run is this script. Contract (validated before any docker call):
#   deploy <release tag>      e.g. v0.4.0, pulls that image, restarts, waits for /readyz, rolls back if it never answers
#   status                    prints the deployed tag
set -euo pipefail
cd /opt/business-os
CMD="${SSH_ORIGINAL_COMMAND:-${*:-}}"
COMPOSE=(docker compose -f docker-compose.prod.yml --env-file .env)
RELEASE_RE='^v[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$'
get() { grep -E "^$1=" .env | cut -d= -f2- || true; }

if [ "$CMD" = "status" ]; then echo "DEPLOYED $(get BOS_TAG)"; exit 0; fi
TAG="${CMD#deploy }"
[[ "$CMD" == deploy\ * && "$TAG" =~ $RELEASE_RE ]] || { echo "refusing to deploy: '${CMD}' is not 'deploy vX.Y.Z'" >&2; exit 64; }

PREV="$(get BOS_TAG)"
set_tag() { local t; t="$(mktemp .env.XXXXXX)"; { grep -v '^BOS_TAG=' .env || true; echo "BOS_TAG=$1"; } >"$t"; cat "$t" >.env; rm -f "$t"; }
ready() {
    local ok=0
    for _ in $(seq 1 45); do
        if "${COMPOSE[@]}" exec -T app node -e "fetch('http://127.0.0.1:8080/readyz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" 2>/dev/null; then
            ok=$((ok + 1)); [ "$ok" -ge 3 ] && return 0
        else ok=0; fi
        sleep 2
    done
    return 1
}

set_tag "$TAG"
for attempt in 1 2 3 4 5; do "${COMPOSE[@]}" pull app && break; echo "pull failed (${attempt}/5)" >&2; sleep $((attempt * 8)); done
"${COMPOSE[@]}" up -d --remove-orphans
if ready; then echo "business-os ${TAG} is ready"; docker image prune -f >/dev/null; echo "DEPLOYED ${TAG}"; exit 0; fi

echo "business-os ${TAG} never became ready" >&2
"${COMPOSE[@]}" logs --tail 60 app >&2 || true
if [ -n "$PREV" ]; then echo "rolling back to ${PREV}" >&2; set_tag "$PREV"; "${COMPOSE[@]}" up -d --remove-orphans; fi
exit 1
