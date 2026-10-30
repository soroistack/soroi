#!/usr/bin/env bash
# Puts the previous build back (.output-prev) and restarts. It does not undo database migrations,
# so it is safe only when the failed deploy's migrations were additive.
set -euo pipefail
cd "$(dirname "$0")/.."

export PATH="$HOME/.local/share/fnm:$HOME/.bun/bin:$PATH"
eval "$(fnm env --shell bash)"
fnm use --install-if-missing >/dev/null

if [ ! -f .output-prev/COMMIT ]; then
  echo "No previous build in .output-prev. Deploy an older commit instead:" >&2
  echo "  git reset --hard <sha> && bash ops/deploy.sh" >&2
  exit 1
fi
previous="$(cat .output-prev/COMMIT)"
rm -rf .output-failed
mv .output .output-failed
mv .output-prev .output
# Keep the clone on the commit that runs, so a later migrate or agent build matches it.
git reset --hard "$previous"
pm2 startOrReload ops/pm2.config.cjs --only orbit
echo "Rolled back to $(git rev-parse --short HEAD). The failed build is in .output-failed."
