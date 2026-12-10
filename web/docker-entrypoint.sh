#!/bin/sh
set -eu

npm run db:migrate:deploy

if [ "${DEMO_MODE:-}" = "true" ]; then
  npm run db:seed:demo -- --if-empty
  if [ "${DEMO_RESET_INTERVAL_MINUTES:-0}" -gt 0 ] 2>/dev/null; then
    (
      sleep_sec=$((DEMO_RESET_INTERVAL_MINUTES * 60))
      while true; do
        sleep "$sleep_sec"
        npm run db:seed:demo || true
      done
    ) &
  fi
fi

exec "$@"
