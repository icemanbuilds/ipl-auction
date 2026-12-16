#!/usr/bin/env bash
# Runs a Cloudflare quick tunnel to the auction server and, whenever the tunnel
# gets a new address, writes it into docs/server.json and pushes. Used by the
# ipl-auction-tunnel systemd service.
set -uo pipefail
REPO_DIR="${REPO_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
PORT="${PORT:-8788}"
LOG="$REPO_DIR/server/data/tunnel.log"
mkdir -p "$(dirname "$LOG")"
: > "$LOG"
cloudflared tunnel --no-autoupdate --url "http://localhost:$PORT" >> "$LOG" 2>&1 &
CF=$!
trap 'kill $CF 2>/dev/null' EXIT
trap 'exit 0' TERM
HOST=""
for i in $(seq 1 180); do
  HOST=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" | head -1 || true)
  [ -n "$HOST" ] && break; sleep 1
done
if [ -n "$HOST" ]; then
  NEW="{\"url\":\"wss://${HOST#https://}\"}"
  cd "$REPO_DIR"
  if [ "$(cat docs/server.json 2>/dev/null)" != "$NEW" ]; then
    for try in 1 2 3 4 5; do
      git pull --rebase --autostash -q || true
      echo "$NEW" > docs/server.json; echo "$NEW" > client/public/server.json
      git add docs/server.json client/public/server.json
      git commit -qm "Point the page at the live server" || true
      git push -q && break
      sleep $((try * 5))
    done
  fi
  echo "Live at $NEW"
else
  echo "No tunnel address after 180 s, restarting"; exit 1
fi
wait $CF
