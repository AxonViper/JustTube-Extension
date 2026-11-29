#!/usr/bin/env bash
# Builds the zip of the extension into dist/.
# The same zip works for Chrome and Firefox. Chrome shows a harmless warning
# about background.scripts.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
version="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$root/extension/manifest.json" | head -n1)"
out="$root/dist/justtube-$version.zip"

mkdir -p "$root/dist"
rm -f "$out"
(cd "$root/extension" && zip -qr -X "$out" . -x '*.DS_Store' -x 'icons/icon.svg' -x 'icons/logo.svg')
echo "Built $out"
