#!/usr/bin/env bash
# Builds and starts the checked-out commit on Deploy's app server, as root, from /root/soroi/apps/deploy.
# The deploy-release workflow (repo root, release=true) checks out the commit and runs this with DOKKR_PREBUILT.
set -euo pipefail
cd "$(dirname "$0")/../.."

# pm2 lives on the server's default PATH (/usr/local/bin).
PM2="$(command -v pm2)"
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh"
nvm install >/dev/null # reads .nvmrc
nvm use >/dev/null
export DOKKR_NODE
DOKKR_NODE="$(nvm which current)"
export PATH="$HOME/.bun/bin:$PATH" CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0
# pnpm comes from package.json "packageManager" through corepack.
pnpm() { corepack pnpm "$@"; }

echo "Deploying $(git rev-parse --short HEAD): $(git log -1 --format=%s)"
# Deploy links @soroi/auth, @soroi/mcp, @soroi/suite and @soroi/ui from the monorepo's packages folder.
# @soroi/auth exports only dist/, which git does not hold. The build and the ops scripts
# (pnpm identity:import, pnpm workspace:enable) import it, so build it on every deploy.
(cd ../../packages/auth && bun x bun@1.4.4 install --frozen-lockfile && bun x bun@1.4.4 run --filter @soroi/auth build)
(cd ../../packages/mcp && pnpm install --frozen-lockfile)
(cd ../../packages/suite && pnpm install --frozen-lockfile)
(cd ../../packages/ui && pnpm install --frozen-lockfile)
pnpm install --frozen-lockfile

# Build next to the live build, then swap. The running process keeps loading lazy chunks from .output.
rm -rf .output-next
if [ -n "${DOKKR_PREBUILT:-}" ]; then
  # A build needs over 1 GB, which this server cannot spare. Build elsewhere and upload a tar of
  # .output-next (with COMMIT) and agent/dist, made from apps/deploy.
  tar -xzf "$DOKKR_PREBUILT"
  rm -f "$DOKKR_PREBUILT"
  if [ "$(cat .output-next/COMMIT)" != "$(git rev-parse HEAD)" ]; then
    echo "The uploaded build is for $(cat .output-next/COMMIT), not $(git rev-parse HEAD)." >&2
    exit 1
  fi
else
  DOKKR_BUILD_DIR=.output-next nice -n 10 corepack pnpm build
  git rev-parse HEAD >.output-next/COMMIT
  # bun x pins the bun version the agent build needs.
  BUN="bun x bun@1.4.4" bash ops/build-agent.sh
fi
pnpm db:migrate

rm -rf .output-prev
if [ -d .output ]; then mv .output .output-prev; fi
mv .output-next .output

"$PM2" startOrReload ops/mvp/pm2.config.cjs --only dokkr --update-env
"$PM2" save >/dev/null

for _ in $(seq 1 45); do
  if curl -fsS --max-time 3 http://127.0.0.1:3009/api/health >/dev/null; then
    echo "Dokkr is up: $(curl -fsS http://127.0.0.1:3009/api/health)"
    # Dokkr reads this file to mark its own deploys on its server's charts.
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $(git rev-parse --short=7 HEAD)" >>deploy-history.log
    exit 0
  fi
  sleep 2
done
echo "Dokkr did not become healthy in 90 s. Previous build: .output-prev" >&2
"$PM2" logs dokkr --lines 80 --nostream >&2 || true
exit 1
