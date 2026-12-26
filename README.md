# FreightLife — by DG-Scripts

Team cross-dock forklift game: break inbound trailers, drive through
the dimensioner, load outbound, hostle the yard in a day-cab semi.
Solo or co-op rooms (share the code, friends join from any browser).

## Render setup (recommended)
1. Render dashboard → **New → Blueprint** → connect this repo.
   `render.yaml` defines one free web service (`freightlife`) with
   health check `/health`. No env vars needed (Render sets `PORT`).
2. Wait for the first build, open the service URL. Done.

Manual alternative — Web Service with:
- Build command:
  `npm install -g bun && bun install --cwd standalone && ln -sfn standalone/node_modules node_modules && bun standalone/build.mjs`
- Start command: `node standalone/server.mjs`
- Health check path: `/health`

Notes: free tier sleeps after ~15 min idle (~1 min wake). Multiplayer
state is in-memory, so rooms/scores reset when the service restarts.

## Local run
```
bun install
bun run build
PORT=10000 npm start
# open http://localhost:10000  ·  health: /health
```

## Layout
- `client/` — game client source (React + Three.js)
- `standalone/server.mjs` — Node server: static client + `POST /actions`
  multiplayer API + `GET /health`
- `standalone/build.mjs` — Bun client build (SDK shims in `standalone/`)
- `render.yaml` — Render blueprint
