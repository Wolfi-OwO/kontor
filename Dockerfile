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

FROM ${NODE_IMAGE}
WORKDIR /app
ARG BUILD_REVISION=dev
ARG BUILD_DATE=
ENV NODE_ENV=production BUILD_REVISION=${BUILD_REVISION} BUILD_DATE=${BUILD_DATE}
COPY --from=build /app /app
USER node
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/livez || exit 1
# Migrations are idempotent and run on every start; the API only listens once they succeeded.
CMD ["sh", "-c", "npm run migrate -w @kontor/api && npm run start -w @kontor/api"]
