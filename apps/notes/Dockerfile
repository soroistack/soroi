# Builds Soroi Notes. The context is the repository root:
# docker build -f apps/notes/Dockerfile .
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
COPY packages/sdk/src packages/sdk/src
COPY packages/ui packages/ui
COPY packages/mcp packages/mcp
COPY packages/encryption packages/encryption
COPY --from=auth /repo/packages/auth/packages/auth packages/auth/packages/auth
RUN cd packages/suite && pnpm install --frozen-lockfile
RUN cd packages/ui && pnpm install --frozen-lockfile
WORKDIR /repo/apps/notes
COPY apps/notes/package.json apps/notes/pnpm-lock.yaml apps/notes/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/notes ./
ARG VITE_APP_ENV=production
ENV VITE_APP_ENV=$VITE_APP_ENV
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm exec vite build
RUN pnpm exec esbuild scripts/release.ts scripts/encrypt.ts scripts/decrypt.ts --bundle --platform=node --format=cjs --external:pg-native --outdir=.output --out-extension:.js=.cjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /repo/apps/notes/.output ./.output
COPY --from=build /repo/apps/notes/drizzle ./drizzle
ENV NODE_ENV=production APP_ENV=production VITE_APP_ENV=production PORT=3000
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
