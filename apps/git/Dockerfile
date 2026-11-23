FROM oven/bun:1 AS web
WORKDIR /src/web
COPY web/package.json web/bun.lock ./
RUN bun install --frozen-lockfile
COPY web ./
RUN mkdir -p ../internal/web/dist && bun run build

FROM golang:1.27-alpine AS go
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/internal/web/dist ./internal/web/dist
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /plaingit ./cmd/plaingit

FROM alpine:3.22
RUN apk add --no-cache git && adduser -D -h /data plaingit
COPY --from=go /plaingit /usr/local/bin/plaingit
USER plaingit
VOLUME /data
EXPOSE 3000 2222
ENTRYPOINT ["plaingit", "serve", "--data", "/data"]
