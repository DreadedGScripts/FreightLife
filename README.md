<div align="center">

# 🚛 FreightLife

### Break it. Scan it. Load it. Beat cutoff.

**The cross-dock forklift game built from a real night sort.**

![DG-Scripts](https://img.shields.io/badge/DG--Scripts-presents-4d148c?style=for-the-badge)
![Co-op](https://img.shields.io/badge/Co--op-team%20shift-ff6600?style=for-the-badge)
![Browser](https://img.shields.io/badge/Plays%20in-your%20browser-111111?style=for-the-badge)

</div>

---

> The inbound trailer's full, the outbound doors are empty, the clock is bleeding,
> and your supervisor is already yelling. Welcome to the dock.

**FreightLife** drops you onto a working cross-dock at cutoff o'clock. Break down
inbound trailers, run every skid through the dimensioner, sort it across the dock,
and load it out the other side — properly. Deck it high, strap the hazmat, mind
the long freight, and don't flip a pallet in front of Brendon.

## 🦺 The job

- **Real forklift skills** — no auto-pickup. Slide both blades into the skid,
  lift square, side-shift to place tight. Come in crooked and the freight lets
  you know. Tap a skid to nudge it; ram it and it dumps.
- **A living cross-dock** — randomized inbound, trap, and outbound doors every
  shift. Freight crosses the dock from the inbound side to doors like 45 on the
  other side, through a drive-through dimensioner that scans weight, dims, and
  class on the pass.
- **Proper loading** — clip decking bars into the trailer's E-track rails, lay
  the board, load the high deck. Barrels never ride up top. Flat skids
  double-stack. Long loads move from the side.
- **Hazmat done right** — placards, UN numbers, on-foot strapping, incompatible
  classes kept apart, leaking drums to the containment pad.
- **Will-call ramp** — customers waiting at the bottom of the ramp. Load their
  trailer centred, don't ding the truck.

## 🚚 Two ways to work the shift

| Role | The work |
| --- | --- |
| **Dock Worker** | Break, scan, sort, deck, strap, load — beat the cutoff |
| **Hostler** | Spot and pull trailers with a day-cab semi: slide under, lock the kingpin, tug test, crank the gear, glad hands, back it square to the door |

The dock depends on the hostler. A finished trailer blocks its door until
somebody pulls it. Radio it in.

## 👷 The crew

- **FedEx Brendon** — your supervisor. Long hair, short fuse, vape in hand.
  Hit him and it costs you. Or pick him in character select and Plant Manager
  **Jon** takes over the barking.
- **Noah** — heavier, long brown hair and beard, all business.
- **Bryant** — dishevelled, Bud Light in hand, still outworks everybody.
- **Marcus, Sam, and David** round out the crew. AI fills the empty slots;
  friends drop in with a room code and take their place.

## 🎮 Team shift, real co-op

Create a room, share the code, and work the same dock together — dock crew,
deck builders, and a hostler keeping doors spotted. Door claiming keeps
everybody spread out instead of piling onto the same trailer. End-of-shift
awards call out the Fastest Forks, the Safety Saint… and whoever tipped a lift.

OSHA warnings on for the full write-up experience — or toggle them off and
just load freight against the clock.

## 🏭 The terminal

Modelled on a real freight center: long cross-dock with doors on both sides,
walk-in office at the southwest end, employee parking, numbered yard spots,
trailer rows, retention pond, and woods on the horizon. Honk and people move.
Mostly.

---

<div align="center">

**FreightLife** · a **DG-Scripts** game

*Forks low. Tilt back. Beat cutoff.*

</div>

<details>
<summary>Deploy / run it yourself</summary>

Render: **New → Blueprint** → connect this repo (`render.yaml` defines the
free web service, health check `/health`, no env vars needed).

Manual Web Service build command:
`npm install -g bun && bun install --cwd standalone && ln -sfn standalone/node_modules node_modules && bun standalone/build.mjs`
Start command: `node standalone/server.mjs`

Local: `bun install && bun run build && PORT=10000 npm start`

Free tier sleeps after ~15 min idle. Multiplayer state is in-memory;
rooms/scores reset on restart.

</details>
