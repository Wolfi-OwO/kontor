# One image: the API plus the built frontend. Postgres is a separate container (see docker-compose.prod.yml).
FROM node:22-alpine AS build
WORKDIR /app
COPY application/package*.json application/tsconfig.base.json ./
COPY application/packages/shared/package.json packages/shared/
COPY application/apps/api/package.json apps/api/
COPY application/apps/frontend/package.json apps/frontend/
RUN npm ci
COPY application/ .
RUN npm run build -w @bos/frontend

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
USER node
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/livez || exit 1
# Migrations are idempotent and run on every start; the API only listens once they succeeded.
CMD ["sh", "-c", "npm run migrate -w @bos/api && npm run start -w @bos/api"]
