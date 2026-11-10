#!/usr/bin/env bash
# Builds the on-server agent that /api/agent/binary serves (AGENT_BINARY_PATH, default agent/dist/orbit-agent).
# New servers check the binary's sha256 during bootstrap, so the file changes only when the agent's code does.
# The flags repeat package.json "agent:build". Keep them in sync.
set -euo pipefail
cd "$(dirname "$0")/.."
# BUN may name another bun, e.g. BUN="bun x bun@1.4.4" on a box with an older bun.
read -ra bun <<<"${BUN:-bun}"

out=agent/dist/orbit-agent
stamp=agent/dist/orbit-agent.inputs
mkdir -p agent/dist
work="$(mktemp -d agent/dist/.build-XXXXXX)"
trap 'rm -rf "$work"' EXIT

# A plain bundle is a stable fingerprint of the agent's code, including what it imports from src/.
"${bun[@]}" build agent/src/main.ts --target=bun --outfile "$work/bundle.js" >/dev/null
inputs="bun $("${bun[@]}" --version) $(sha256sum "$work/bundle.js" | cut -d' ' -f1)"
if [ -f "$out" ] && [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$inputs" ]; then
  echo "Agent unchanged: $(sha256sum "$out" | cut -c1-16)…"
  exit 0
fi

"${bun[@]}" build agent/src/main.ts --compile --target=bun-linux-x64 --outfile "$work/orbit-agent"
chmod 0755 "$work/orbit-agent"
# Rename on the same filesystem: a download never sees a half-written file.
mv -f "$work/orbit-agent" "$out"
echo "$inputs" >"$stamp"
echo "Agent built: $(sha256sum "$out" | cut -c1-16)…"
