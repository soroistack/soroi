# Builds Soroi Analytics. The context is the repository root:
# docker build -f apps/analytics/Dockerfile .
# Release command: node .output/release.mjs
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
COPY apps/errors/sdk/js/src apps/errors/sdk/js/src
COPY packages/ui packages/ui
COPY packages/mcp packages/mcp
COPY --from=auth /repo/packages/auth/packages/auth packages/auth/packages/auth
RUN cd packages/suite && pnpm install --frozen-lockfile
RUN cd packages/ui && pnpm install --frozen-lockfile
WORKDIR /repo/apps/analytics
COPY apps/analytics/package.json apps/analytics/pnpm-lock.yaml apps/analytics/pnpm-workspace.yaml apps/analytics/.npmrc ./
RUN pnpm install --frozen-lockfile
COPY apps/analytics ./
ARG VITE_APP_ENV=production
ENV VITE_APP_ENV=$VITE_APP_ENV
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm exec vite build
RUN pnpm exec esbuild scripts/migrate.mjs --bundle --platform=node --format=esm --external:pg-native --banner:js="import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" --outfile=.output/release.mjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /repo/apps/analytics/.output ./.output
COPY --from=build /repo/apps/analytics/drizzle ./drizzle
ENV NODE_ENV=production APP_ENV=production PORT=3000
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
