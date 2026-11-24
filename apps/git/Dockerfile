# The web app compiles to one Bun executable, gitd embeds it, and the runtime image needs only git.

FROM node:22.21.1-bookworm-slim AS web
COPY --from=oven/bun:1.4.4 /usr/local/bin/bun /usr/local/bin/bun
RUN npm install -g pnpm@10.19.0
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/web/package.json apps/web/
COPY tests/acceptance/package.json tests/acceptance/
RUN pnpm install --frozen-lockfile --filter plaingit-web
COPY apps/web apps/web
RUN pnpm --filter plaingit-web build

FROM rust:1-bookworm AS rust
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY crates crates
COPY --from=web /src/apps/web/dist/plaingit-web.zst apps/web/dist/plaingit-web.zst
RUN cargo build --release -j 2 -p gitd -p pgit

FROM debian:bookworm-slim
# Links the GHCR package to the repository.
LABEL org.opencontainers.image.source=https://github.com/kaareloun/plaingit
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --create-home --home-dir /data plaingit
# A pgit file next to plaingit is offered at /download/pgit.
COPY --from=rust /src/target/release/plaingit /src/target/release/pgit /usr/local/bin/
USER plaingit
VOLUME /data
EXPOSE 3000 2222
ENTRYPOINT ["plaingit", "serve", "--data", "/data"]
