# Builds the auth.kaarel.dev docs site. The context is packages/auth:
# docker build -f packages/auth/Dockerfile packages/auth
# The runtime bundles the SSR server into one file, so the image ships no node_modules.
FROM oven/bun:1.4.4 AS build
WORKDIR /repo
COPY . .
RUN bun install --frozen-lockfile
RUN bun run --filter site build
WORKDIR /repo/apps/site
RUN bun build dist/server/server.js --target=bun --define 'process.env.NODE_ENV="production"' --outfile=/out/dist/server/server.js \
  && cp -r dist/client /out/dist/client \
  && cp server.ts /out/server.ts

FROM oven/bun:1.4.4-slim
WORKDIR /app/apps/site
COPY --from=build /out ./
ENV NODE_ENV=production PORT=3000
USER bun
EXPOSE 3000
CMD ["bun", "server.ts"]
