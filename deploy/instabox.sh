#!/usr/bin/env bash
# Starts the auction server on this machine, gives it a public https address,
# and points the GitHub Pages site at it. Safe to run again after a reboot.
set -euo pipefail
REPO_DIR="${REPO_DIR:-$HOME/ipl-auction}"
PORT="${PORT:-8787}"
LOG_DIR="$REPO_DIR/server/data"

[ -d "$REPO_DIR/.git" ] || git clone https://github.com/icemanbuilds/ipl-auction "$REPO_DIR"
cd "$REPO_DIR" && git pull --ff-only
(cd server && npm ci --omit=dev)
mkdir -p "$LOG_DIR"

# 1. The server, restarted by a small loop if it ever stops.
pkill -f "ipl-auction-loop" 2>/dev/null || true
setsid nohup bash -c "exec -a ipl-auction-loop bash -c 'cd \"$REPO_DIR/server\"; while true; do PORT=$PORT node server.js; sleep 2; done'" >> "$LOG_DIR/server.log" 2>&1 < /dev/null &
for i in $(seq 1 20); do curl -fs "http://127.0.0.1:$PORT/health" >/dev/null && break; sleep 0.5; done
curl -fs "http://127.0.0.1:$PORT/health" >/dev/null || { echo "Server did not start. See $LOG_DIR/server.log"; exit 1; }

# 2. A public address. Tailscale Funnel gives a fixed one; a Cloudflare quick tunnel changes on restart.
URL=""
if command -v tailscale >/dev/null && tailscale status >/dev/null 2>&1; then
  tailscale funnel --bg "$PORT"
  HOST=$(tailscale status --json | sed -n 's/.*"DNSName": *"\([^"]*\)\.".*/\1/p' | head -1)
  URL="wss://$HOST"
elif command -v cloudflared >/dev/null; then
  pkill -f "cloudflared tunnel --url http://localhost:$PORT" 2>/dev/null || true
  setsid nohup cloudflared tunnel --url "http://localhost:$PORT" > "$LOG_DIR/tunnel.log" 2>&1 < /dev/null &
  for i in $(seq 1 60); do HOST=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG_DIR/tunnel.log" | head -1 || true); [ -n "$HOST" ] && break; sleep 1; done
  [ -n "${HOST:-}" ] && URL="wss://${HOST#https://}"
else
  echo "Neither Tailscale nor cloudflared is set up here. Install one, then run this again."; exit 1
fi
[ -n "$URL" ] || { echo "Could not get a public address. See $LOG_DIR/tunnel.log"; exit 1; }

# 3. Point the page at it.
NEW="{\"url\":\"$URL\"}"
if [ "$(cat docs/server.json 2>/dev/null)" != "$NEW" ]; then
  echo "$NEW" > docs/server.json; echo "$NEW" > client/public/server.json
  git add docs/server.json client/public/server.json
  git commit -m "Point the page at the live server" && git push
fi
echo "Live at $URL"
