# One image: the API plus the built frontend. Postgres is a separate container (see docker-compose.prod.yml).
# Docker Hub's token endpoint failed for the CI runners on 2026-12-16, so CI builds from a private Azure mirror of the same image.
ARG NODE_IMAGE=node:22-alpine
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY application/package*.json application/tsconfig.base.json ./
COPY application/packages/shared/package.json packages/shared/
COPY application/apps/api/package.json apps/api/
COPY application/apps/frontend/package.json apps/frontend/
RUN npm ci
COPY application/ .
RUN npm run build -w @kontor/frontend
# Test tooling (vitest, jsdom, playwright, the type packages) has no business in the running image and carried CVEs into it.
RUN npm prune --omit=dev

FROM ${NODE_IMAGE}
WORKDIR /app
ARG BUILD_REVISION=dev
ARG BUILD_DATE=
ARG BUILD_VERSION=
ARG VCS_URL=https://github.com/Wolfi-OwO/kontor
# The six labels every image of this project carries, so `docker inspect` answers what it is and where it came from.
LABEL org.opencontainers.image.version="${BUILD_VERSION}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.revision="${BUILD_REVISION}" \
      org.opencontainers.image.source="${VCS_URL}" \
      org.opencontainers.image.title="Kontor" \
      org.opencontainers.image.description="A private back office for one person, from first lead to paid invoice"
# The base image lags Alpine's security repository: Trivy flagged busybox (HIGH, fixed in 1.38.0-r12) while the base still shipped -r9.
RUN apk upgrade --no-cache
# npm is only a build tool. Its bundled tar, cross-spawn and brace-expansion carried 37 HIGH/CRITICAL CVEs (Trivy) into the running image and a newer npm still ships the old tar, so the runtime starts tsx directly and npm is removed.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
ENV NODE_ENV=production BUILD_REVISION=${BUILD_REVISION} BUILD_DATE=${BUILD_DATE} BUILD_VERSION=${BUILD_VERSION}
COPY --from=build /app /app
USER node
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/livez || exit 1
# Migrations are idempotent and run on every start; the API only listens once they succeeded.
WORKDIR /app/apps/api
CMD ["sh", "-c", "/app/node_modules/.bin/tsx src/database/migrate.ts && /app/node_modules/.bin/tsx src/server.ts"]
