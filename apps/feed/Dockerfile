# Builds Soroi Feed. The context is the repository root:
# docker build -f apps/feed/Dockerfile .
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
COPY packages/ui packages/ui
COPY packages/mcp packages/mcp
COPY --from=auth /repo/packages/auth/packages/auth packages/auth/packages/auth
RUN cd packages/suite && pnpm install --frozen-lockfile
RUN cd packages/ui && pnpm install --frozen-lockfile
WORKDIR /repo/apps/feed
COPY apps/feed/package.json apps/feed/pnpm-lock.yaml apps/feed/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/feed ./
ARG VITE_APP_ENV=production
ENV VITE_APP_ENV=$VITE_APP_ENV
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm exec vite build
RUN pnpm exec esbuild scripts/release.ts --bundle --platform=node --format=cjs --external:pg-native --outfile=.output/release.cjs

FROM node:24-bookworm-slim
# ffmpeg makes video posters and reads the size of a video.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN mkdir /data && chown node:node /data
WORKDIR /app
COPY --from=build /repo/apps/feed/.output ./.output
COPY --from=build /repo/apps/feed/drizzle ./drizzle
ENV NODE_ENV=production APP_ENV=production VITE_APP_ENV=production PORT=3000 MEDIA_DIR=/data/media
# Mount a persistent volume here. It holds every uploaded file and link picture.
VOLUME /data
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
