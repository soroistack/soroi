# Builds Soroi Games. The context is the repository root:
# docker build -f apps/games/Dockerfile .
FROM node:24-bookworm-slim AS build
ENV CI=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY packages/suite packages/suite
COPY packages/sdk/src packages/sdk/src
COPY packages/ui packages/ui
RUN cd packages/suite && pnpm install --frozen-lockfile
RUN cd packages/ui && pnpm install --frozen-lockfile
WORKDIR /repo/apps/games
COPY apps/games/package.json apps/games/pnpm-lock.yaml apps/games/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/games ./
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm exec vite build

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /repo/apps/games/.output ./.output
ENV NODE_ENV=production PORT=3000
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
