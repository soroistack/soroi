# Builds Soroi Git for soroi.dev (suite mode). The context is the repository root:
# docker build -f apps/git/suite.Dockerfile .
# apps/git/Dockerfile builds the self-hosted image.
FROM oven/bun:1.4.4 AS auth
WORKDIR /repo/packages/auth
COPY packages/auth ./
RUN bun install --frozen-lockfile
RUN bun run --filter @soroi/auth build

FROM node:22.21.1-bookworm-slim AS web
COPY --from=oven/bun:1.4.4 /usr/local/bin/bun /usr/local/bin/bun
RUN npm install -g pnpm@10.19.0
ENV CI=1
WORKDIR /repo
COPY packages/suite packages/suite
COPY apps/errors/sdk/js/src apps/errors/sdk/js/src
COPY packages/ui packages/ui
COPY packages/mcp packages/mcp
COPY --from=auth /repo/packages/auth/packages/auth packages/auth/packages/auth
RUN cd packages/suite && pnpm install --frozen-lockfile
RUN cd packages/ui && pnpm install --frozen-lockfile
WORKDIR /repo/apps/git
COPY apps/git/package.json apps/git/pnpm-lock.yaml apps/git/pnpm-workspace.yaml apps/git/.npmrc ./
COPY apps/git/apps/web/package.json apps/web/
COPY apps/git/tests/acceptance/package.json tests/acceptance/
RUN pnpm install --frozen-lockfile --filter plaingit-web
COPY apps/git/apps/web apps/web
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm --filter plaingit-web build

FROM rust:1-bookworm AS rust
WORKDIR /src
COPY apps/git/Cargo.toml apps/git/Cargo.lock ./
COPY apps/git/crates crates
COPY --from=web /repo/apps/git/apps/web/dist/plaingit-web.zst apps/web/dist/plaingit-web.zst
RUN cargo build --release -j 2 -p gitd -p pgit

FROM debian:bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --create-home --home-dir /data plaingit
COPY --from=rust /src/target/release/plaingit /src/target/release/pgit /usr/local/bin/
USER plaingit
VOLUME /data
EXPOSE 3000
# The host sets DATABASE_URL for Git's own database.
ENTRYPOINT ["sh", "-c", "PLAINGIT_DATABASE_URL=${PLAINGIT_DATABASE_URL:-$DATABASE_URL} exec plaingit serve --data /data"]
