# Builds the soroi.dev landing page. The context is the repository root:
# docker build -f apps/site/Dockerfile .
FROM node:24-bookworm-slim AS build
ENV CI=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY packages/suite packages/suite
COPY apps/errors/sdk/js/src apps/errors/sdk/js/src
COPY packages/ui packages/ui
RUN cd packages/suite && pnpm install --frozen-lockfile
RUN cd packages/ui && pnpm install --frozen-lockfile
WORKDIR /repo/apps/site
COPY apps/site/package.json apps/site/pnpm-lock.yaml apps/site/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/site ./
ARG VITE_SOROI_DOMAIN=soroi.dev
ENV VITE_SOROI_DOMAIN=$VITE_SOROI_DOMAIN
RUN pnpm exec vite build

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /repo/apps/site/.output ./.output
ENV NODE_ENV=production PORT=3000
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
