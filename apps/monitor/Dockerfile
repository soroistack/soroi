# Builds Soroi Monitor (errors, uptime checks and status pages). The context is the repository root:
# docker build -f apps/monitor/Dockerfile .
FROM oven/bun:1.4.4 AS auth
WORKDIR /repo/packages/auth
COPY packages/auth ./
RUN bun install --frozen-lockfile
RUN bun run --filter @soroi/auth build

FROM node:24-bookworm-slim AS build
ENV CI=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY packages/suite packages/suite
COPY packages/ui packages/ui
COPY packages/mcp packages/mcp
COPY packages/sdk packages/sdk
COPY --from=auth /repo/packages/auth/packages/auth packages/auth/packages/auth
RUN cd packages/suite && pnpm install --frozen-lockfile
RUN cd packages/ui && pnpm install --frozen-lockfile
RUN cd packages/sdk && pnpm install --frozen-lockfile
WORKDIR /repo/apps/monitor
COPY apps/monitor/package.json apps/monitor/pnpm-lock.yaml apps/monitor/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/monitor ./
ARG VITE_APP_ENV=production
ENV VITE_APP_ENV=$VITE_APP_ENV
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm sdk:build
RUN pnpm exec vite build
RUN pnpm exec esbuild scripts/release.ts --bundle --platform=node --format=cjs --external:pg-native --outfile=.output/release.cjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /repo/apps/monitor/.output ./.output
COPY --from=build /repo/apps/monitor/drizzle ./drizzle
COPY --from=build /repo/apps/monitor/drizzle-status ./drizzle-status
ENV NODE_ENV=production APP_ENV=production VITE_APP_ENV=production PORT=3000
# The SQLite file. Mount a volume at /data. Its name stays: a new name would start an empty database.
RUN mkdir /data && chown node /data
ENV DATABASE_PATH=/data/errors.db
VOLUME /data
USER node
EXPOSE 3000
# The "status" schema in Postgres migrates before the server starts. The SQLite file migrates on start.
CMD ["sh", "-c", "node .output/release.cjs && exec node .output/server/index.mjs"]
