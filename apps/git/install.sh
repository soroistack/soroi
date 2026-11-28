#!/bin/sh
# Installs the plaingit server, or the pgit CLI, from a PlainGit GitHub release.
#
#   curl -fsSL https://raw.githubusercontent.com/kaareloun/plaingit/main/install.sh | sh
#   curl -fsSL https://raw.githubusercontent.com/kaareloun/plaingit/main/install.sh | sh -s pgit
#
# Environment:
#   PLAINGIT_VERSION      release tag, like v0.2.0 (default: the latest release)
#   PLAINGIT_INSTALL_DIR  target folder (default: /usr/local/bin if writable, else ~/.local/bin)
#   PLAINGIT_RELEASE_URL  folder URL that holds the release files and SHA256SUMS, for a mirror
set -eu

repo=kaareloun/plaingit

fail() {
  echo "install.sh: $*" >&2
  exit 1
}

name=${1:-plaingit}
case $name in
  plaingit | pgit) ;;
  *) fail "usage: install.sh [plaingit|pgit]" ;;
esac

case $(uname -s) in
  Linux) os=linux ;;
  Darwin) os=darwin ;;
  *) fail "no $name build for $(uname -s)" ;;
esac
case $(uname -m) in
  x86_64 | amd64) arch=x86_64 ;;
  aarch64 | arm64) arch=aarch64 ;;
  *) fail "no $name build for $(uname -m)" ;;
esac
if [ "$name" = plaingit ] && [ "$os" != linux ]; then
  fail "the plaingit server runs on Linux. On macOS, use the Docker image ghcr.io/$repo"
fi
asset=$name-$os-$arch

if [ -n "${PLAINGIT_INSTALL_DIR:-}" ]; then
  dir=$PLAINGIT_INSTALL_DIR
elif [ -w /usr/local/bin ]; then
  dir=/usr/local/bin
else
  dir=$HOME/.local/bin
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

version=${PLAINGIT_VERSION:-}
if [ -n "${PLAINGIT_RELEASE_URL:-}" ]; then
  base=$PLAINGIT_RELEASE_URL
elif [ -n "$version" ]; then
  base=https://github.com/$repo/releases/download/$version
else
  base=https://github.com/$repo/releases/latest/download
fi

echo "Downloading $asset from $base"
if ! curl -fsSL -o "$tmp/$asset" "$base/$asset" || ! curl -fsSL -o "$tmp/SHA256SUMS" "$base/SHA256SUMS"; then
  # A private repository answers 404 to anonymous downloads. The GitHub CLI downloads with the user's login.
  if [ -n "${PLAINGIT_RELEASE_URL:-}" ] || ! command -v gh >/dev/null 2>&1; then
    fail "download failed. While $repo is private, install the GitHub CLI and run 'gh auth login'"
  fi
  echo "Retrying with the GitHub CLI"
  rm -f "$tmp/$asset" "$tmp/SHA256SUMS"
  # Without a version, gh picks the latest release.
  gh release download ${version:+"$version"} --repo "$repo" --dir "$tmp" --pattern "$asset" --pattern SHA256SUMS \
    || fail "gh could not download $asset from $repo"
fi

expected=$(awk -v f="$asset" '$2 == f || $2 == "*" f { print $1 }' "$tmp/SHA256SUMS")
[ -n "$expected" ] || fail "SHA256SUMS has no line for $asset"
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$tmp/$asset" | awk '{ print $1 }')
else
  actual=$(shasum -a 256 "$tmp/$asset" | awk '{ print $1 }')
fi
[ "$actual" = "$expected" ] || fail "checksum mismatch for $asset: expected $expected, got $actual"

mkdir -p "$dir"
chmod +x "$tmp/$asset"
mv "$tmp/$asset" "$dir/$name"
echo "Installed $dir/$name"

case :$PATH: in
  *:"$dir":*) ;;
  *) echo "$dir is not in PATH. Add it, or run $dir/$name" ;;
esac
