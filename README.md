# IPL Auction Room

A live IPL auction for a group of friends, with a rotation round and a full season simulation.

- `client/` is the phone first web page (React, Tailwind, EasyUI parts). `npm run build` writes static files that GitHub Pages serves from `docs/`.
- `server/` is the live room server (Node and WebSockets). Rooms are saved as JSON files in `server/data/`, so they survive a restart.
- `tools/` holds the player list source (`players.txt`), the script that turns it into `server/players.json`, and an end to end test.

## Run the server

```
cd server
npm ci
PORT=8787 node server.js
```

Settings: `PORT`, `HOST`, `DATA_DIR`, `ALLOWED_ORIGINS` (comma separated, defaults to the GitHub Pages site and localhost).

## Point the page at the server

`docs/server.json` holds the public WebSocket address, for example `{"url":"wss://example.com"}`. The page reads it on every load, so changing that file is enough. For testing, add `?server=ws://localhost:8787` to the page address.

## Player ratings

The 249 players come from the IPL 2026 squads after the mini auction. Batting and bowling ratings are estimates of each player's T20 standing, made for this game. They are not official. The auctioneer can change them in the room.

## Going live on Instabox

Run `bash deploy/instabox.sh` on Instabox. It installs the server's packages, starts the server on port 8787,
opens a public address through Tailscale Funnel (or a Cloudflare quick tunnel if Tailscale isn't set up),
writes that address into `docs/server.json` and pushes. Run it again after a reboot.
The GitHub Pages site serves the `docs` folder of `main`.

### Current setup (box-21102f)

The server runs as the systemd service `ipl-auction` on port 8788, because 8787 is taken on this machine.
The `ipl-auction-tunnel` service runs `deploy/tunnel.sh`. It opens a Cloudflare quick tunnel and pushes
the new address into `docs/server.json` each time the tunnel restarts. Both start at boot, so there's no
need to run `deploy/instabox.sh` here.
