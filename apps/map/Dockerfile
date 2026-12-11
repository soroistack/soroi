# Builds Soroi Map. The context is the repository root:
# docker build -f apps/map/Dockerfile .
# Release command: node .output/release.cjs
FROM oven/bun:1.4.4 AS auth
WORKDIR /repo/packages/auth
COPY packages/auth ./
RUN bun install --frozen-lockfile
RUN bun run --filter @soroi/auth build

# The Rust builder that makes the road graph from the OSM extract.
FROM rust:1-slim-bookworm AS builder
WORKDIR /builder
COPY apps/map/builder ./
RUN cargo build --release --locked

FROM node:24-bookworm-slim AS build
ENV CI=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY packages/suite packages/suite
COPY packages/sdk/src packages/sdk/src
COPY packages/ui packages/ui
COPY packages/mcp packages/mcp
COPY packages/map-nav packages/map-nav
COPY --from=auth /repo/packages/auth/packages/auth packages/auth/packages/auth
RUN cd packages/suite && pnpm install --frozen-lockfile
RUN cd packages/ui && pnpm install --frozen-lockfile
WORKDIR /repo/apps/map
COPY apps/map/package.json apps/map/pnpm-lock.yaml apps/map/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/map ./
ARG VITE_APP_ENV=production
ENV VITE_APP_ENV=$VITE_APP_ENV
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm exec vite build
# The data the server reads: fonts, the Estonian road graph and the places files that the
# release command loads. Made here because the build machine has the memory for it
# (places take about 1.7 GB); the server only reads the results. The extract is not kept.
RUN apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*
COPY --from=builder /builder/target/release/map-builder /usr/local/bin/map-builder
ARG MAP_OSM_MIRROR=https://github.com/soroistack/soroi/releases/download/map-data/estonia-latest.osm.pbf
RUN MAP_OSM_MIRROR=$MAP_OSM_MIRROR pnpm exec tsx scripts/data/download.ts \
  && MAP_BUILDER=map-builder pnpm exec tsx scripts/data/routing.ts \
  && pnpm exec tsx scripts/data/places.ts --files-only \
  && rm data/*.osm.pbf
RUN pnpm exec esbuild scripts/release.ts --bundle --platform=node --format=cjs --external:pg-native --outfile=.output/release.cjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /repo/apps/map/.output ./.output
COPY --from=build /repo/apps/map/drizzle ./drizzle
COPY --from=build /repo/apps/map/data ./data
ENV NODE_ENV=production APP_ENV=production VITE_APP_ENV=production PORT=3000
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
