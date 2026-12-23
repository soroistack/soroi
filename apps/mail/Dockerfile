# Builds Soroi Mail. The context is the repository root:
# docker build -f apps/mail/Dockerfile .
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
WORKDIR /repo/apps/mail
COPY apps/mail/package.json apps/mail/pnpm-lock.yaml apps/mail/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/mail ./
ARG VITE_APP_ENV=production
ENV VITE_APP_ENV=$VITE_APP_ENV
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm exec vite build
RUN pnpm exec esbuild scripts/release.ts scripts/reseal.ts --bundle --platform=node --format=cjs --external:pg-native --outdir=.output --out-extension:.js=.cjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /repo/apps/mail/.output ./.output
COPY --from=build /repo/apps/mail/drizzle ./drizzle
ENV NODE_ENV=production APP_ENV=production VITE_APP_ENV=production PORT=3000 SMTP_PORT=2525 FILES_DIR=/data/files
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 3000 2525
CMD ["node", ".output/server/index.mjs"]
