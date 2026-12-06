#!/usr/bin/env bash
# Zips the extension as focus-<version>.zip, the file attached to a GitHub
# release (and the one the Chrome Web Store takes). There is no build step:
# the zip holds the same files you load unpacked, minus the repo's own files.
set -euo pipefail
cd "$(dirname "$0")/.."

node scripts/check.mjs
version=$(node -p "require('./manifest.json').version")
out="focus-${version}.zip"
rm -f "$out"
zip -qr "$out" manifest.json ./*.html ./*.js ./*.css fonts icons -x "*.DS_Store"
echo "Wrote $out ($(du -h "$out" | cut -f1))"
