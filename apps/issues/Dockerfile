# Builds Soroi Issues. The context is the repository root:
# docker build -f apps/issues/Dockerfile .
# Release command: node .output/release.cjs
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
WORKDIR /repo/apps/issues
COPY apps/issues/package.json apps/issues/pnpm-lock.yaml apps/issues/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/issues ./
ARG VITE_APP_ENV=production
ENV VITE_APP_ENV=$VITE_APP_ENV
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm exec vite build
RUN pnpm exec esbuild scripts/release.ts --bundle --platform=node --format=cjs --external:pg-native --outfile=.output/release.cjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /repo/apps/issues/.output ./.output
COPY --from=build /repo/apps/issues/drizzle ./drizzle
ENV NODE_ENV=production APP_ENV=production VITE_APP_ENV=production PORT=3000
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
