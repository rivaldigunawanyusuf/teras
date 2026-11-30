#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
git pull --ff-only origin main
npm install --omit=dev --no-audit --no-fund
pm2 restart ecosystem.config.cjs --update-env || pm2 start ecosystem.config.cjs
pm2 save

for i in 1 2 3 4 5; do
  if curl -fsS "http://127.0.0.1:${PORT:-27419}/healthz"; then
    echo ""
    exit 0
  fi
  sleep 1
done

echo "Health check failed on port ${PORT:-27419}" >&2
exit 1
