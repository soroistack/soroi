#!/usr/bin/env bash
# Builds and starts the commit that is checked out. Run it as the orbit user from the clone,
# after `git fetch origin && git reset --hard origin/main` (the GitHub deploy workflow does both).
# The reset happens outside this script, because bash reads a script while it runs.
set -euo pipefail
cd "$(dirname "$0")/.."

export PATH="$HOME/.local/share/fnm:$HOME/.bun/bin:$PATH"
eval "$(fnm env --shell bash)"
fnm use --install-if-missing >/dev/null # reads .nvmrc
export CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0

echo "Deploying $(git rev-parse --short HEAD): $(git log -1 --format=%s)"
pnpm install --frozen-lockfile

# Build next to the live build, then swap. The running process keeps loading lazy chunks from .output.
rm -rf .output-next
ORBIT_BUILD_DIR=.output-next nice -n 10 pnpm build
git rev-parse HEAD >.output-next/COMMIT

bash ops/build-agent.sh
pnpm db:migrate

rm -rf .output-prev
if [ -d .output ]; then mv .output .output-prev; fi
mv .output-next .output

pm2 startOrReload ops/pm2.config.cjs --only orbit
pm2 save >/dev/null

for _ in $(seq 1 45); do
  if curl -fsS --max-time 3 http://127.0.0.1:3020/api/health >/dev/null; then
    echo "Orbit is up: $(curl -fsS http://127.0.0.1:3020/api/health)"
    exit 0
  fi
  sleep 2
done
echo "Orbit did not become healthy in 90 s. Roll back with: bash ops/rollback.sh" >&2
pm2 logs orbit --lines 80 --nostream >&2 || true
exit 1
