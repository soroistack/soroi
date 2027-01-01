# Builds Soroi PDF. The context is the repository root:
# docker build -f apps/pdf/Dockerfile .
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
COPY --from=auth /repo/packages/auth/packages/auth packages/auth/packages/auth
RUN cd packages/suite && pnpm install --frozen-lockfile
RUN cd packages/ui && pnpm install --frozen-lockfile
WORKDIR /repo/apps/pdf
COPY apps/pdf/package.json apps/pdf/pnpm-lock.yaml apps/pdf/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/pdf ./
ARG VITE_APP_ENV=production
ENV VITE_APP_ENV=$VITE_APP_ENV
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
# The heap cap keeps the build near 1.5 GB. The Dokkr builder has 2 GB for all builds.
RUN node scripts/copy-pdfjs-assets.mjs && NODE_OPTIONS=--max-old-space-size=1280 pnpm exec vite build
RUN pnpm exec esbuild scripts/release.ts --bundle --platform=node --format=cjs --external:pg-native --outfile=.output/release.cjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /repo/apps/pdf/.output ./.output
COPY --from=build /repo/apps/pdf/drizzle ./drizzle
# Without a bucket, PDF bytes go here. Soroi Deploy keeps it as the app's persistent folder.
RUN mkdir /data && chown node:node /data
ENV NODE_ENV=production APP_ENV=production VITE_APP_ENV=production PORT=3000 PDF_DIR=/data/pdf
VOLUME /data
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
