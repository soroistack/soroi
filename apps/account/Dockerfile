# Builds Soroi Account. The context is the repository root:
# docker build -f apps/account/Dockerfile .
# Release command: node .output/release.cjs
# First owner without e-mail: node .output/create-user.cjs <email>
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
WORKDIR /repo/apps/account
COPY apps/account/package.json apps/account/pnpm-lock.yaml apps/account/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/account ./
ARG VITE_APP_ENV=production
ENV VITE_APP_ENV=$VITE_APP_ENV
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm exec vite build
RUN pnpm exec esbuild scripts/release.ts --bundle --platform=node --format=cjs --external:pg-native --outfile=.output/release.cjs
RUN pnpm exec esbuild scripts/create-user.ts --bundle --platform=node --format=cjs --external:pg-native --outfile=.output/create-user.cjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /repo/apps/account/.output ./.output
ENV NODE_ENV=production APP_ENV=production VITE_APP_ENV=production PORT=3000
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
