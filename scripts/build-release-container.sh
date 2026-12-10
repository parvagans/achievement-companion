#!/usr/bin/env bash
# Run in the digest-pinned Rust Bookworm container declared in verify.yml.
set -euo pipefail
test "$(uname -m)" = x86_64
test "$(pwd)" != /
node_archive=node-v24.22.3-linux-x64.tar.xz
curl --fail --silent --show-error --location "https://nodejs.org/dist/v24.22.3/$node_archive" -o "/tmp/$node_archive"
echo "4f2b175a6d53a5c617a80dba2676238a0688cef28c6da4eba35c7d844e66fcfb  /tmp/$node_archive" | sha256sum --check
tar -xJf "/tmp/$node_archive" -C /usr/local --strip-components=1
npm install --global pnpm@9.4.0
pnpm install --frozen-lockfile
node scripts/version/check-version.mjs
pnpm typecheck
pnpm test
pnpm release:prepare

