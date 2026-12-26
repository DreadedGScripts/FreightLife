# FreightLife — Render deploy

Standalone deploy of FreightLife (DG-Scripts), no Muse dependencies.

## What's here
- `server.mjs` — Node HTTP server: serves `client/dist`, `POST /actions`
  (multiplayer rooms/shift/scores, in-memory), `GET /health`.
- `build.mjs` — Bun client build; aliases `@hatch/space-sdk/*` to
  `sdk-shim.ts` / `fields-shim.ts` (same action wire shape).
- `package.json` — registry-only deps for the standalone build.
- `../render.yaml` — Render blueprint (free web service).

## Deploy
1. Push this repo to GitHub (repo choice is David's).
2. Render → New → Blueprint → pick the repo (`render.yaml` is read).
   Or manual Web Service: build command and start command from
   `render.yaml`, health check `/health`.
3. No env vars required; Render provides `PORT`. Free tier sleeps
   after ~15 min idle (~1 min wake); in-memory rooms reset on restart.

## Local check
```
bun install --cwd standalone
ln -sfn standalone/node_modules node_modules   # if root has none
bun standalone/build.mjs
PORT=10000 node standalone/server.mjs
curl localhost:10000/health
```
