// FreightLife standalone server (Render): serves the built client and
// the multiplayer actions API. State is in-memory (rooms/shift/scores
// reset on restart — fine for a game night; swap in Postgres via
// DATABASE_URL later if persistence is wanted). No Muse dependencies.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomUUID } from "node:crypto";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const distDir = join(root, "client", "dist");
const port = Number(process.env.PORT || 10000);

// ---------- in-memory state (mirrors server/src/actions.ts) ----------
const shift = { teamLoads: 0, goal: 14, updatedAt: Date.now() };
const players = new Map(); // id -> presence row
const scores = [];
const rooms = new Map(); // code -> room
const playerLog = new Map(); // logId -> who plays / played recently
const playerSettings = new Map(); // logId -> saved settings profile
let eventSeq = 0;

const GRADE_RANK = { "A+": 6, A: 5, B: 4, C: 3, D: 2, F: 1 };
function touchPlayerLog(id, name, character, activity, opts = {}) {
  if (!id) return;
  const existing = playerLog.get(id);
  const newVisit = opts.clockIn && existing &&
    now() - existing.lastSeenMs > 30 * 60 * 1000;
  playerLog.set(id, {
    id,
    name: String(name || existing?.name || "Operator").slice(0, 24),
    character: character || existing?.character || "",
    activity,
    visits: existing ? existing.visits + (newVisit ? 1 : 0) : 1,
    shifts: (existing?.shifts ?? 0) + (opts.shiftStarted ? 1 : 0),
    lastLoads: opts.loads ?? existing?.lastLoads ?? -1,
    bestGrade: opts.grade &&
        (GRADE_RANK[opts.grade] ?? 0) > (GRADE_RANK[existing?.bestGrade ?? ""] ?? 0)
      ? opts.grade
      : existing?.bestGrade ?? "",
    firstSeenMs: existing?.firstSeenMs ?? now(),
    lastSeenMs: now(),
  });
  if (opts.clockIn) {
    const cutoff = now() - 90 * 24 * 60 * 60 * 1000;
    for (const [k, v] of playerLog) {
      if (v.lastSeenMs < cutoff) playerLog.delete(k);
    }
  }
}

const now = () => Date.now();
// lift paint index; 99 = admin troll lift, honoured only with a
// server-issued admin token (code verified in adminUnlock below —
// the hash lives server-side, never in the client bundle)
const ADMIN_CODE_HASH =
  "29b8b2a6bbddfa90ef7939a74f6837a2192356f8184d9ab197bcdb0e66b78cc0";
const adminTokens = new Set();
const liftFor = (a) => {
  const n = Math.round(Number(a?.lift) || 0);
  if (n === 99) {
    return a?.adminToken && adminTokens.has(a.adminToken) ? 99 : 0;
  }
  return Math.min(9, Math.max(0, n));
};
function roomOrNull(code) {
  return rooms.get(String(code || "").toUpperCase()) ?? null;
}
// per-player secret: issued at create/join, never listed, required
// for every player/host mutation so a room code alone can't be used
// to impersonate the host or another player
function verifyPlayer(room, a) {
  const p = room?.players.get(a?.clientId);
  return !!p && !!a?.token && p.secret === a.token;
}
function pushEvent(room, playerId, name, kind, text) {
  room.events.push({ id: ++eventSeq, playerId, name, kind, text });
  if (room.events.length > 60) room.events.splice(0, room.events.length - 60);
}

const actions = {
  adminUnlock(a) {
    const norm = String(a?.code || "").toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const hash = createHash("sha256").update(norm).digest("hex");
    if (!norm || hash !== ADMIN_CODE_HASH) return { ok: false, token: "" };
    const token = randomUUID();
    adminTokens.add(token);
    return { ok: true, token };
  },
  adminVerify(a) {
    return { ok: !!a?.token && adminTokens.has(a.token) };
  },
  getSettings(a) {
    const row = playerSettings.get(String(a?.logId || ""));
    return {
      settings: row?.settings ?? "",
      updatedAtMs: row?.updatedAtMs ?? 0,
    };
  },
  saveSettings(a) {
    const id = String(a?.logId || "");
    const updatedAtMs = Math.max(0, Math.floor(Number(a?.updatedAtMs) || 0));
    const row = playerSettings.get(id);
    if (!id || (row && row.updatedAtMs > updatedAtMs)) {
      return { ok: false, updatedAtMs: row?.updatedAtMs ?? 0 };
    }
    playerSettings.set(id, {
      settings: String(a?.settings || "").slice(0, 16000), updatedAtMs,
    });
    return { ok: true, updatedAtMs };
  },
  getShift() {
    const since = now() - 20000;
    return {
      players: [...players.values()]
        .filter((p) => p.updatedAt >= since)
        .map(({ updatedAt, ...p }) => ({ ...p, stamp: updatedAt })),
      teamLoads: shift.teamLoads,
      goal: shift.goal,
      scores: scores.slice(-8).reverse(),
    };
  },
  syncPlayer(a) {
    players.set(a.clientId, {
      id: a.clientId, name: a.name, x: a.x, z: a.z, heading: a.heading,
      forkH: a.forkH, carrying: a.carrying, loads: a.loads,
      mode: a.mode ?? "drive", tilt: a.tilt ?? 0,
      sideShift: a.sideShift ?? 0,
      carryingKind: a.carryingKind ?? "",
      updatedAt: now(),
    });
    const since = now() - 20000;
    return {
      id: a.clientId,
      players: [...players.values()]
        .filter((p) => p.id !== a.clientId && p.updatedAt >= since)
        .map(({ updatedAt, ...p }) => ({ ...p, stamp: updatedAt })),
    };
  },
  completeLoad() {
    shift.teamLoads += 1;
    shift.updatedAt = now();
    return { teamLoads: shift.teamLoads, goal: shift.goal };
  },
  resetShift(a) {
    const since = now() - 25000;
    const teammates = [...players.values()].some(
      (p) => p.id !== a.clientId && p.updatedAt >= since);
    const stale = now() - shift.updatedAt > 10 * 60 * 1000;
    const finished = shift.teamLoads >= shift.goal;
    if (teammates && !finished && !stale) {
      return { teamLoads: shift.teamLoads, goal: shift.goal, reset: false };
    }
    shift.teamLoads = 0;
    shift.updatedAt = now();
    return { teamLoads: 0, goal: shift.goal, reset: true };
  },
  saveScore(a) {
    scores.push({
      name: a.name, loads: a.loads, safety: a.safety, grade: a.grade,
      createdAt: new Date().toISOString(),
    });
    touchPlayerLog(a.logId, a.name, a.character, "finished",
      { loads: a.loads, grade: a.grade });
    return { ok: true };
  },
  logPresence(a) {
    touchPlayerLog(a.logId, a.name, a.character, a.activity, {
      clockIn: a.clockIn, shiftStarted: a.shiftStarted,
    });
    return { ok: true };
  },
  getPlayerLog(a) {
    const rows = [...playerLog.values()]
      .sort((x, y) => y.lastSeenMs - x.lastSeenMs)
      .slice(0, 50);
    return {
      serverNowMs: now(),
      onlineCount: [...playerLog.values()]
        .filter((p) => now() - p.lastSeenMs < 45000).length,
      totalPlayers: playerLog.size,
      players: rows.map(({ id, ...p }) => ({
        ...p,
        online: now() - p.lastSeenMs < 45000,
        isYou: !!a.logId && id === a.logId,
      })),
    };
  },
  createRoom(a) {
    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let code = "";
    do {
      code = Array.from({ length: 5 }, () =>
        alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
    } while (rooms.has(code));
    const mode = a.mode === "rc" ? "rc" : "shift";
    const room = {
      code, hostId: a.clientId, state: "lobby", mode, goal: a.goal,
      shiftMins: a.shiftMins, teamLoads: 0, startedAtMs: 0,
      players: new Map(), pallets: new Map(), doors: new Map(),
      events: [],
    };
    room.players.set(a.clientId, {
      playerId: a.clientId, name: a.name, character: a.character,
      role: mode === "rc" ? "rc" : a.role, vest: a.vest,
      lift: liftFor(a), ready: true, isHost: true,
      // RC pilots start airborne at centre dock (no forklift flash)
      x: 0, z: mode === "rc" ? 10 : 0, heading: 0,
      forkH: mode === "rc" ? 4.2 : 0, tilt: 0,
      mode: mode === "rc" ? "drone" : "drive",
      carrying: "", emote: "", emoteAt: 0, loads: 0, flips: 0,
      decks: 0, straps: 0, scans: 0, hostlerMoves: 0, brendonHits: 0,
      safety: 100, worldState: "", sideShift: 0, carryingH: 0,
      updatedAt: now(), secret: randomUUID(),
    });
    rooms.set(code, room);
    touchPlayerLog(a.logId || a.clientId, a.name, a.character, "coop-lobby");
    return {
      code, playerId: a.clientId, mode,
      token: room.players.get(a.clientId).secret,
    };
  },
  joinRoom(a) {
    const room = roomOrNull(a.code);
    if (!room) {
      return {
        ok: false, playerId: a.clientId, state: "", mode: "",
        error: "No room with that code — check it and try again.",
      };
    }
    let existing = room.players.get(a.clientId);
    // never re-issue an existing player's secret: rejoining under an
    // existing clientId requires its token, otherwise this is a new
    // identity with a fresh server-assigned id
    if (existing && existing.secret !== a.token) {
      a = { ...a, clientId: randomUUID() };
      existing = undefined;
    }
    // the room's mode decides: RC room = pilot, shift = dock/hostler
    const role = room.mode === "rc" ? "rc"
      : a.role === "hostler" ? "hostler" : "dock";
    room.players.set(a.clientId, {
      ...(existing ?? {
        x: 0, z: room.mode === "rc" ? 10 : 0, heading: 0,
        forkH: room.mode === "rc" ? 4.2 : 0, tilt: 0,
        mode: room.mode === "rc" ? "drone" : "drive",
        carrying: "", emote: "", emoteAt: 0, loads: 0, flips: 0,
        decks: 0, straps: 0, scans: 0, hostlerMoves: 0, brendonHits: 0,
        safety: 100, worldState: "", sideShift: 0, carryingH: 0,
      }),
      playerId: a.clientId, name: a.name, character: a.character,
      role, vest: a.vest, lift: liftFor(a), ready: existing?.ready ?? false,
      isHost: room.hostId === a.clientId, updatedAt: now(),
      secret: existing?.secret ?? randomUUID(),
    });
    pushEvent(room, a.clientId, a.name, "join",
      room.mode === "rc"
        ? `${a.name} joined the RC session 🛸`
        : `${a.name} clocked in (${role})`);
    touchPlayerLog(a.logId || a.clientId, a.name, a.character,
      room.state === "running"
        ? (room.mode === "rc" ? "coop-rc"
          : role === "hostler" ? "coop-hostler" : "coop-dock")
        : "coop-lobby");
    return {
      ok: true, playerId: a.clientId, state: room.state,
      mode: room.mode ?? "shift", error: "",
      token: room.players.get(a.clientId).secret,
    };
  },
  getRoom(a) {
    const room = roomOrNull(a.code);
    if (!room) {
      return {
        found: false, state: "", mode: "shift", hostId: "",
        goal: 14, shiftMins: 12,
        teamLoads: 0, startedAtMs: 0, serverNowMs: now(),
        players: [], pallets: [], doors: [], events: [],
      };
    }
    return {
      found: true, state: room.state, mode: room.mode ?? "shift",
      hostId: room.hostId,
      goal: room.goal, shiftMins: room.shiftMins,
      teamLoads: room.teamLoads, startedAtMs: room.startedAtMs,
      serverNowMs: now(),
      players: [...room.players.values()].map(
        ({ updatedAt, secret, ...p }) => ({
          ...p, active: now() - updatedAt < 15000, stamp: updatedAt,
        })),
      pallets: [...room.pallets.values()].map(
        ({ updatedAt, ...p }) => p),
      doors: [...room.doors.values()],
      events: room.events.slice(-14),
    };
  },
  updateRoomPlayer(a) {
    const room = roomOrNull(a.code);
    if (!verifyPlayer(room, a)) return { ok: true };
    const p = room?.players.get(a.clientId);
    if (p) {
      Object.assign(p, {
        name: a.name, character: a.character,
        role: room.mode === "rc" ? "rc"
          : a.role === "hostler" ? "hostler" : "dock",
        vest: a.vest, lift: liftFor(a), ready: a.ready, updatedAt: now(),
      });
    }
    return { ok: true };
  },
  startRoom(a) {
    const room = roomOrNull(a.code);
    if (!room) return { ok: false, error: "Room not found." };
    if (room.hostId !== a.clientId || !verifyPlayer(room, a)) {
      return { ok: false, error: "Only the host can start the session." };
    }
    room.state = "running";
    room.goal = a.goal;
    room.shiftMins = a.shiftMins;
    room.teamLoads = 0;
    room.startedAtMs = now();
    room.pallets.clear();
    room.doors.clear();
    pushEvent(room, a.clientId, "Host", "start",
      room.mode === "rc"
        ? "RC session started — clear dock, everybody fly! 🛸"
        : "Shift started — clock's ticking, team!");
    return { ok: true, error: "" };
  },
  syncRoomPlayer(a) {
    const room = roomOrNull(a.code);
    if (!verifyPlayer(room, a)) return { ok: true };
    const p = room?.players.get(a.clientId);
    if (p) {
      const { code, clientId, token, adminToken, lift, ...rest } = a;
      // lift never rides the sync spread: 99 only with a verified
      // admin token, anything else clamps like create/join
      Object.assign(p, rest, {
        lift: lift === undefined ? p.lift : liftFor({ lift, adminToken }),
        updatedAt: now(),
      });
    }
    return { ok: true };
  },
  // Fast lane (mirrors server/src/actions.ts syncRoomFast): publish
  // my transform + return everyone's in one round trip.
  syncRoomFast(a) {
    const room = roomOrNull(a.code);
    if (!room) {
      return {
        found: false, state: "", mode: "shift", hostId: "",
        teamLoads: 0, serverNowMs: now(), players: [], world: [],
      };
    }
    if (verifyPlayer(room, a)) {
      const p = room.players.get(a.clientId);
      if (p) {
        const { code, clientId, token, adminToken, lift, wantWorld,
          ...rest } = a;
        if (rest.worldState === undefined) delete rest.worldState;
        Object.assign(p, rest, { updatedAt: now() });
      }
    }
    const all = [...room.players.values()];
    return {
      found: true, state: room.state, mode: room.mode ?? "shift",
      hostId: room.hostId, teamLoads: room.teamLoads,
      serverNowMs: now(),
      players: all.map((p) => ({
        playerId: p.playerId, name: p.name, character: p.character,
        role: p.role, vest: p.vest, lift: p.lift ?? 0,
        x: p.x, z: p.z, heading: p.heading, forkH: p.forkH,
        tilt: p.tilt, sideShift: p.sideShift ?? 0, mode: p.mode,
        carrying: p.carrying, carryingH: p.carryingH ?? 0,
        emote: p.emote, emoteAt: p.emoteAt,
        active: now() - p.updatedAt < 15000, stamp: p.updatedAt,
      })),
      world: a.wantWorld
        ? all.filter((p) => p.worldState)
          .map((p) => ({ playerId: p.playerId, worldState: p.worldState }))
        : [],
    };
  },
  claimPallet(a) {
    const room = roomOrNull(a.code);
    if (!room || !verifyPlayer(room, a)) return { ok: false, ownerId: "" };
    const existing = room.pallets.get(a.palletKey);
    const stale = existing && now() - existing.updatedAt > 20000;
    if (existing && existing.ownerId && existing.ownerId !== a.clientId &&
        !stale && existing.state !== "loaded" &&
        existing.state !== "done") {
      return { ok: false, ownerId: existing.ownerId };
    }
    room.pallets.set(a.palletKey, {
      ...(existing ?? {
        x: 0, z: 0, heading: 0, dest: 0, scanned: false,
      }),
      palletKey: a.palletKey, ownerId: a.clientId, state: "claimed",
      updatedAt: now(),
    });
    return { ok: true, ownerId: a.clientId };
  },
  updateRoomPallet(a) {
    const room = roomOrNull(a.code);
    if (!room || !verifyPlayer(room, a)) {
      return { teamLoads: room?.teamLoads ?? 0 };
    }
    const existing = room.pallets.get(a.palletKey);
    const counts = a.state === "loaded" &&
      (!existing || existing.state !== "loaded");
    room.pallets.set(a.palletKey, {
      palletKey: a.palletKey,
      ownerId: a.state === "staging" ? "" : a.clientId,
      state: a.state, x: a.x, z: a.z, heading: a.heading,
      dest: a.dest, scanned: a.scanned,
      // full freight identity (mirrors server/src/actions.ts)
      kind: a.kind ?? existing?.kind ?? "",
      height: a.height ?? existing?.height ?? 0,
      weight: a.weight ?? existing?.weight ?? 0,
      deck: a.deck ?? existing?.deck ?? false,
      overweight: a.overweight ?? existing?.overweight ?? false,
      hazmat: a.hazmat ?? existing?.hazmat ?? "",
      fromTrap: a.fromTrap ?? existing?.fromTrap ?? false,
      fromInbound: a.fromInbound ?? existing?.fromInbound ?? -1,
      y: a.y ?? existing?.y ?? 0,
      strapped: a.strapped ?? existing?.strapped ?? false,
      needsStrap: a.needsStrap ?? existing?.needsStrap ?? false,
      updatedAt: now(),
    });
    if (counts) room.teamLoads += 1;
    return { teamLoads: room.teamLoads };
  },
  updateRoomDoor(a) {
    const room = roomOrNull(a.code);
    if (room && verifyPlayer(room, a)) {
      room.doors.set(a.doorNum, {
        doorNum: a.doorNum, lock: a.lock, bars: a.bars,
        board: a.board, strapped: a.strapped, status: a.status,
        barsJson: a.barsJson ?? "",
      });
    }
    return { ok: true };
  },
  roomEvent(a) {
    const room = roomOrNull(a.code);
    if (room && verifyPlayer(room, a)) {
      pushEvent(room, a.clientId, a.name, a.kind, a.text);
    }
    return { ok: true };
  },
  endRoom(a) {
    const room = roomOrNull(a.code);
    if (room && verifyPlayer(room, a)) room.state = "ended";
    return { ok: true };
  },
};

// ---------- HTTP ----------
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp",
  ".mp3": "audio/mpeg", ".glb": "model/gltf-binary",
  ".svg": "image/svg+xml", ".woff2": "font/woff2",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ok: true, game: "FreightLife", rooms: rooms.size,
      players: players.size,
      onlineNow: [...playerLog.values()]
        .filter((p) => now() - p.lastSeenMs < 45000).length,
      loggedPlayers: playerLog.size,
    }));
    return;
  }
  if (url.pathname === "/actions" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 1_000_000) break;
    }
    try {
      const { action, args } = JSON.parse(body || "{}");
      const fn = actions[action];
      if (!fn) throw new Error(`Unknown action ${action}`);
      const result = fn(args ?? {});
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ result }));
    } catch (err) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: String(err?.message ?? err) }));
    }
    return;
  }
  // static client (SPA fallback to index.html)
  const rel = url.pathname === "/" ? "index.html"
    : normalize(url.pathname).replace(/^\/+/, "");
  try {
    const file = await readFile(join(distDir, rel));
    res.writeHead(200, {
      "content-type": MIME[extname(rel)] ?? "application/octet-stream",
      "cache-control": rel === "index.html"
        ? "no-cache" : "public, max-age=86400",
    });
    res.end(file);
  } catch {
    try {
      const index = await readFile(join(distDir, "index.html"));
      res.writeHead(200, { "content-type": MIME[".html"] });
      res.end(index);
    } catch {
      res.writeHead(503, { "content-type": "text/plain" });
      res.end("FreightLife client not built yet — run the build first.");
    }
  }
});

server.listen(port, () => {
  console.log(`FreightLife listening on :${port}`);
});
