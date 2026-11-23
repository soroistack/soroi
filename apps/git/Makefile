.PHONY: web build test dev clean

web:
	cd web && bun install --frozen-lockfile && bun run build

build: web
	CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/plaingit ./cmd/plaingit

test:
	go test ./...

# Rebuilds the frontend on change. The server reads it from disk, so a browser reload shows the change.
dev:
	cd web && bun run watch & go run ./cmd/plaingit serve --data ./data --dev-assets internal/web/dist

clean:
	rm -rf bin internal/web/dist/assets internal/web/dist/index.html internal/web/dist/favicon.svg
