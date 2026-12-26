import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSpaceViewer } from "@hatch/space-sdk/client";
import { api } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { Game, DEFAULT_BINDS, type HudState, type Keybinds } from "./game/engine";

const FIELDS = actionFields<typeof Actions>();
import { BARK_CLIPS } from "./game/barks";

const BIND_LABELS: Array<{ key: keyof Keybinds; label: string }> = [
  { key: "liftUp", label: "Lift forks" },
  { key: "liftDown", label: "Lower forks" },
  { key: "tiltBack", label: "Tilt back" },
  { key: "tiltFwd", label: "Tilt forward" },
  { key: "sideLeft", label: "Side shift left" },
  { key: "sideRight", label: "Side shift right" },
  { key: "mount", label: "Get on / off lift" },
];

function loadBinds(): Keybinds {
  try {
    const raw = localStorage.getItem("forklift-keybinds");
    if (raw) return { ...DEFAULT_BINDS, ...(JSON.parse(raw) as Partial<Keybinds>) };
  } catch { /* fresh binds */ }
  return { ...DEFAULT_BINDS };
}

const GOAL_FALLBACK = 14;

/** A keyboard key shown as a keycap, e.g. [R] Lift forks. */
function Keycap({ k }: { k: string }) {
  return (
    <kbd className="inline-block min-w-[1.7em] border border-white/45 border-b-2 bg-white/15 px-1 py-px text-center font-mono text-[11px] leading-tight font-bold text-white">
      {k}
    </kbd>
  );
}

function ControlItem({ keys, label }: { keys: string[]; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {keys.map((k) => <Keycap key={k} k={k} />)}
      <span className="text-[11px] font-semibold text-white/90">{label}</span>
    </span>
  );
}

/** Every action with its current key right next to it. Remappable binds
 *  come from live state, so rebinding updates this bar immediately. */
function ControlsList({ binds, compact }: { binds: Keybinds; compact?: boolean }) {
  const up = (k: string) => k.toUpperCase();
  return (
    <div className={`flex flex-wrap items-center ${compact ? "gap-x-2.5 gap-y-1" : "gap-x-3.5 gap-y-1.5"}`}>
      <ControlItem keys={["W", "A", "S", "D"]} label="Drive / steer / walk" />
      <ControlItem keys={["S"]} label="Brake / reverse" />
      <ControlItem keys={[up(binds.liftUp)]} label="Lift forks" />
      <ControlItem keys={[up(binds.liftDown)]} label="Lower forks" />
      <ControlItem keys={["LMB", "WHEEL"]} label="Hold left + wheel: lift ↑ / lower ↓" />
      <ControlItem keys={[up(binds.tiltBack)]} label="Tilt back" />
      <ControlItem keys={[up(binds.tiltFwd)]} label="Tilt forward" />
      <ControlItem keys={["RMB", "WHEEL"]} label="Right-drag: camera angle · hold right + wheel: tilt" />
      <ControlItem keys={[up(binds.sideLeft)]} label="Side shift left" />
      <ControlItem keys={[up(binds.sideRight)]} label="Side shift right" />
      <ControlItem keys={[up(binds.mount)]} label="Get off / on lift" />
      <ControlItem keys={["SPACE"]} label="Interact: dock lock / deck bars / board / strap hazmat" />
      <ControlItem keys={["H"]} label="Horn" />
      <ControlItem keys={["C"]} label="Camera (incl. Terminal overhead)" />
      <ControlItem keys={["←", "→", "↑", "↓"]} label="Arrows: camera orbit / height" />
      <ControlItem keys={["V"]} label="Reset camera" />
      <ControlItem keys={["B"]} label="Seatbelt" />
      <ControlItem keys={["SHIFT"]} label="Hurry on foot" />
      <ControlItem keys={["SPACE"]} label="Hostler: couple / glad hands / uncouple" />
      <ControlItem keys={[up(binds.mount)]} label="Hostler: get out / in cab" />
      <span className="text-[11px] font-semibold text-white/70">
        Drag = orbit camera · scroll / pinch = zoom · hold LMB/RMB + wheel = lift / tilt
      </span>
    </div>
  );
}

function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function gradeFor(hud: HudState, goalMet: boolean): string {
  const pts =
    hud.myLoads * 16 + hud.safety * 0.55 - hud.damage * 0.8 + (goalMet ? 22 : 0);
  if (hud.ended === "incident") return "F";
  if (pts >= 118) return "A+";
  if (pts >= 102) return "A";
  if (pts >= 88) return "B";
  if (pts >= 72) return "C";
  if (pts >= 55) return "D";
  return "F";
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const queryClient = useQueryClient();
  const viewer = useSpaceViewer();
  const [hud, setHud] = useState<HudState | null>(null);
  // DG-Scripts splash -> loading -> menu
  const [boot, setBoot] = useState<"splash" | "loading" | "done">("splash");
  const [loadPct, setLoadPct] = useState(0);
  useEffect(() => {
    if (boot === "splash") {
      const t = setTimeout(() => setBoot("loading"), 2300);
      return () => clearTimeout(t);
    }
    if (boot === "loading") {
      const iv = setInterval(() => {
        setLoadPct((v) => {
          const next = v + 4 + Math.random() * 9;
          if (next >= 100) {
            clearInterval(iv);
            setTimeout(() => setBoot("done"), 250);
            return 100;
          }
          return next;
        });
      }, 110);
      return () => clearInterval(iv);
    }
  }, [boot]);
  const [name, setName] = useState("");
  const [inspection, setInspection] = useState([false, false, false, false]);
  const [muted, setMuted] = useState(false);
  // v2 keys: the old voice's saved off/low settings must not silently
  // carry over — Brendon's new AI voice defaults ON at full volume.
  const [voiceOn, setVoiceOn] = useState(() => {
    try { return localStorage.getItem("forklift-voice-on-v2") !== "off"; }
    catch { return true; }
  });
  const [voiceVol, setVoiceVol] = useState(() => {
    try {
      const v = Number(localStorage.getItem("forklift-voice-vol-v2"));
      return Number.isFinite(v) && v > 0 ? Math.min(1, v) : 1;
    } catch { return 1; }
  });
  const [voiceStatus, setVoiceStatus] = useState(
    "Tap Test Brendon's voice to hear the new AI voiceover.",
  );
  // secondary HUD info lives in one collapsible panel at a time,
  // closed by default so the top of the screen stays clear
  const [scorePop, setScorePop] = useState<{ delta: number; id: number } | null>(null);
  const lastScoreRef = useRef(0);
  const [hudPanel, setHudPanel] = useState<"none" | "doors" | "radio" | "controls" | "crew">("none");
  const [autoFp, setAutoFp] = useState(() => {
    try { return localStorage.getItem("forklift-auto-fp") !== "off"; }
    catch { return true; }
  });
  const [mastGhost, setMastGhost] = useState(() => {
    try { return localStorage.getItem("forklift-mast-ghost") !== "off"; }
    catch { return true; }
  });
  const [forkHl, setForkHl] = useState(() => {
    try { return localStorage.getItem("forklift-fork-highlights") !== "off"; }
    catch { return true; }
  });
  const [osha, setOsha] = useState(() => {
    try { return localStorage.getItem("forklift-osha") !== "off"; }
    catch { return true; }
  });
  const [reverseLook, setReverseLook] = useState(() => {
    try { return localStorage.getItem("forklift-reverse-look") !== "off"; }
    catch { return true; }
  });
  const [localTeam, setLocalTeam] = useState(0);
  // co-op room lobby
  const [character, setCharacter] = useState(() => {
    try {
      const c = localStorage.getItem("forklift-character");
      return c && ["noah", "bryant", "marcus", "brendon", "david"].includes(c)
        ? c : "noah";
    } catch { return "noah"; }
  });
  const [role, setRole] = useState("dock");
  const [vest, setVest] = useState(() => {
    try {
      const v = Number(localStorage.getItem("forklift-vest"));
      return Number.isInteger(v) && v >= 0 && v < 6 ? v : 0;
    } catch { return 0; }
  });
  const characterLabel =
    character[0]?.toUpperCase() + character.slice(1);
  const characterRef = useRef(character);
  const vestRef = useRef(vest);
  characterRef.current = character;
  vestRef.current = vest;
  const [roomCode, setRoomCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [ready, setReady] = useState(false);
  const [goalSel, setGoalSel] = useState(14);
  const [minsSel, setMinsSel] = useState(12);
  const [roomError, setRoomError] = useState("");
  const [myPlayerId, setMyPlayerId] = useState("");
  const roomCodeRef = useRef("");
  const myPlayerIdRef = useRef("");
  const roleRef = useRef("dock");
  const emoteRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const roomStartedRef = useRef(0);
  const roomEndedRef = useRef("");
  const doorSigRef = useRef(new Map<number, string>());
  roomCodeRef.current = roomCode;
  myPlayerIdRef.current = myPlayerId;
  roleRef.current = role;
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [pauseSettings, setPauseSettings] = useState(false);
  const lastModeRef = useRef<"dock" | "hostler">("dock");
  const [binds, setBinds] = useState<Keybinds>(loadBinds);
  const [bindingKey, setBindingKey] = useState<keyof Keybinds | null>(null);
  const barkAudioRef = useRef<HTMLAudioElement | null>(null);
  const clientIdRef = useRef(
    `op-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
  );
  const nameRef = useRef("");
  const mutedRef = useRef(false);
  const voiceOnRef = useRef(true);
  const voiceVolRef = useRef(1);
  const savedForShiftRef = useRef(false);
  const barkSeenRef = useRef(0);
  const playVoiceRef = useRef<(clipId: string, who: string, force?: boolean) => void>(
    () => {},
  );

  // One persistent audio element for every voice clip, created/unlocked
  // inside a user gesture (Start Shift / test buttons). The old code
  // made a fresh Audio() per bark and swallowed play() rejections —
  // that's how Brendon's voice went missing. Now failures retry with a
  // fallback clip and say so on screen; the banner always shows too.
  const ensureVoiceEl = () => {
    if (!barkAudioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      el.addEventListener("playing", () =>
        setVoiceStatus("Voice playing ✓ — Brendon is audible."));
      el.addEventListener("error", () =>
        setVoiceStatus("Voice clip failed to load — banner still shows. Tap Test Brendon's voice."));
      barkAudioRef.current = el;
    }
    return barkAudioRef.current;
  };
  const playVoice = (clipId: string, who: string, force = false) => {
    if (!force && (mutedRef.current || !voiceOnRef.current)) return;
    const clip = BARK_CLIPS[clipId] ?? BARK_CLIPS["voiceTest-0"];
    if (!clip) {
      setVoiceStatus("Voice clip missing from the build — banner still shows.");
      return;
    }
    const el = ensureVoiceEl();
    el.pause();
    el.src = clip;
    el.volume = Math.max(0.05, voiceVolRef.current);
    el.currentTime = 0;
    void el.play().then(
      () => setVoiceStatus(`${who}'s voice playing ✓`),
      () => {
        // one retry after the clip can play, then the fallback clip
        const retry = () => {
          void el.play().then(
            () => setVoiceStatus(`${who}'s voice playing ✓`),
            () => {
              const fallback = BARK_CLIPS["voiceTest-0"];
              if (fallback && el.src !== fallback) {
                el.src = fallback;
                void el.play().then(
                  () => setVoiceStatus("Voice recovered via fallback clip ✓"),
                  () => setVoiceStatus(
                    "Playback blocked by the browser — tap Test Brendon's voice, then check volume.",
                  ),
                );
              } else {
                setVoiceStatus(
                  "Playback blocked by the browser — tap Test Brendon's voice, then check volume.",
                );
              }
            },
          );
        };
        if (el.readyState >= 2) retry();
        else el.addEventListener("canplay", retry, { once: true });
      },
    );
  };
  playVoiceRef.current = playVoice;
  const testVoice = (clipId: string, who: string) => {
    // Tapping test always makes sound: voice on, unmuted, audible volume.
    setVoiceOn(true);
    voiceOnRef.current = true;
    try { localStorage.setItem("forklift-voice-on-v2", "on"); } catch { /* noop */ }
    if (muted) {
      setMuted(false);
      mutedRef.current = false;
      gameRef.current?.setMuted(false);
    }
    if (voiceVol < 0.4) {
      setVoiceVol(0.95);
      voiceVolRef.current = 0.95;
    }
    gameRef.current?.unlockAudio();
    setVoiceStatus(`Playing ${who}…`);
    playVoice(clipId, who, true);
  };

  const shift = useQuery({
    queryKey: ["shift"],
    queryFn: () => api.getShift({}),
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["shift"] });
  const completeLoad = useMutation({
    mutationFn: () => api.completeLoad({ clientId: clientIdRef.current }),
    onSettled: invalidate,
    onError: () => {},
  });
  const resetShift = useMutation({
    mutationFn: () => api.resetShift({ clientId: clientIdRef.current }),
    onSettled: invalidate,
    onError: () => {},
  });
  const saveScore = useMutation({
    mutationFn: (args: { name: string; loads: number; safety: number; grade: string }) =>
      api.saveScore(args),
    onSettled: invalidate,
    onError: () => {},
  });
  const syncPlayer = useMutation({
    mutationFn: (args: {
      clientId: string; name: string; x: number; z: number;
      heading: number; forkH: number; carrying: boolean; loads: number;
    }) => api.syncPlayer(args),
    onError: () => {},
  });
  const room = useQuery({
    queryKey: ["room", roomCode],
    queryFn: () => api.getRoom({ code: roomCode }),
    enabled: roomCode.length >= 4,
    refetchInterval: 700,
  });
  const roomName = () =>
    (nameRef.current || characterRef.current).slice(0, 24);
  const pushLobby = (ch: string, ro: string, ve: number, re: boolean) => {
    if (!roomCodeRef.current) return;
    void api.updateRoomPlayer({
      code: roomCodeRef.current, clientId: clientIdRef.current,
      name: (nameRef.current || characterRef.current).slice(0, 24),
      character: ch, role: ro, vest: ve, ready: re,
    }).catch(() => {});
  };
  const createRoom = async () => {
    setRoomError("");
    try {
      const r = await api.createRoom({
        clientId: clientIdRef.current, name: roomName(),
        character, role, vest, goal: goalSel, shiftMins: minsSel,
      });
      setMyPlayerId(r.playerId);
      setRoomCode(r.code);
      setReady(true);
    } catch {
      setRoomError("Couldn't create the room — try again.");
    }
  };
  const joinRoom = async () => {
    setRoomError("");
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) { setRoomError("Type the room code first."); return; }
    try {
      const r = await api.joinRoom({
        code, clientId: clientIdRef.current, name: roomName(),
        character, role, vest,
      });
      if (!r.ok) { setRoomError(r.error); return; }
      setMyPlayerId(r.playerId);
      setRoomCode(code);
    } catch {
      setRoomError("Couldn't join — check the code and try again.");
    }
  };
  const hostStart = async () => {
    if (!roomCode) return;
    gameRef.current?.unlockAudio();
    ensureVoiceEl();
    const r = await api.startRoom({
      code: roomCode, clientId: clientIdRef.current,
      goal: goalSel, shiftMins: minsSel,
    }).catch(() => null);
    if (!r?.ok) setRoomError(r?.error ?? "Couldn't start the shift.");
  };
  const sendRadio = (text: string) => {
    emoteRef.current = { text, at: Date.now() };
    if (text.toLowerCase().includes("vanilla")) testVoice("jon-0", "Jon");
    if (text.toLowerCase().includes("honk")) gameRef.current?.horn();
    if (roomCodeRef.current) {
      void api.roomEvent({
        code: roomCodeRef.current, clientId: clientIdRef.current,
        name: roomName(), kind: "radio", text,
      }).catch(() => {});
    }
  };
  const completeLoadRef = useRef(completeLoad.mutate);
  completeLoadRef.current = completeLoad.mutate;

  // keybinds: persist + push into the engine
  useEffect(() => {
    try { localStorage.setItem("forklift-keybinds", JSON.stringify(binds)); } catch { /* noop */ }
    gameRef.current?.setKeybinds(binds);
  }, [binds]);

  // capture the next keypress when rebinding
  useEffect(() => {
    if (!bindingKey) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const k = e.key.toLowerCase();
      if (k !== "escape") {
        setBinds((prev) => ({ ...prev, [bindingKey]: k }));
      }
      setBindingKey(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [bindingKey]);

  // Escape / pause button: pause menu (resume, settings, reset, leave)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || bindingKey) return;
      setStarted((s) => {
        if (!s) return s;
        setPaused((p) => {
          gameRef.current?.setPaused(!p);
          if (!p) setPauseSettings(false);
          return !p;
        });
        return s;
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bindingKey]);

  const displayName = name.trim() || characterLabel;
  nameRef.current = displayName;
  mutedRef.current = muted;
  voiceOnRef.current = voiceOn;
  voiceVolRef.current = voiceVol;

  const inRoom = roomCode.length >= 4 && (room.data?.found ?? false);
  const goal = inRoom ? (room.data?.goal ?? goalSel) : (shift.data?.goal ?? GOAL_FALLBACK);
  const teamLoads = inRoom
    ? (room.data?.teamLoads ?? 0)
    : Math.max(shift.data?.teamLoads ?? 0, localTeam);
  const goalMet = teamLoads >= goal;

  // create the game once
  useEffect(() => {
    if (!canvasRef.current || gameRef.current) return;
    const game = new Game(canvasRef.current, {
      onHud: (h) => setHud(h),
      onTeamLoad: (source) => {
        if (roomCodeRef.current) {
          // my loads count via the pallet-state sync; AI loads count here
          if (source === "ai") {
            void api.updateRoomPallet({
              code: roomCodeRef.current, clientId: clientIdRef.current,
              palletKey: `ai-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
              state: "loaded", x: 0, z: 0, heading: 0, dest: 0, scanned: true,
            }).catch(() => {});
          }
          return;
        }
        setLocalTeam((n) => n + 1);
        completeLoadRef.current();
      },
      onPalletState: (key, state, x, z, heading, dest, scanned) => {
        const code = roomCodeRef.current;
        if (!code) return;
        const send = () => api.updateRoomPallet({
          code, clientId: clientIdRef.current, palletKey: key,
          state, x, z, heading, dest, scanned,
        }).catch(() => {});
        if (state === "carried") {
          void api.claimPallet({
            code, clientId: clientIdRef.current, palletKey: key,
          }).then(send).catch(() => {});
        } else void send();
      },
      onDoorState: (num, lock, bars, board, strapped, status) => {
        const code = roomCodeRef.current;
        if (!code) return;
        void api.updateRoomDoor({
          code, doorNum: num, lock, bars, board, strapped, status,
        }).catch(() => {});
      },
      onRadio: (text) => {
        const code = roomCodeRef.current;
        if (!code) return;
        void api.roomEvent({
          code, clientId: clientIdRef.current,
          name: nameRef.current || "Noah",
          kind: "radio", text,
        }).catch(() => {});
      },
      onBark: (_text, clipId) => {
        // FedEx Brendon's AI voiceover only — no computer voice, ever.
        playVoiceRef.current(clipId, "Brendon");
      },
      onJon: (clipId) => {
        playVoiceRef.current(clipId, "Jon");
      },
    });
    game.setKeybinds(loadBinds());
    game.setCharacter(characterRef.current, vestRef.current);
    try {
      game.setAutoFirstPerson(localStorage.getItem("forklift-auto-fp") !== "off");
      game.setMastGhost(localStorage.getItem("forklift-mast-ghost") !== "off");
      game.setForkHighlights(localStorage.getItem("forklift-fork-highlights") !== "off");
      game.setReverseLook(localStorage.getItem("forklift-reverse-look") !== "off");
      game.setOsha(localStorage.getItem("forklift-osha") !== "off");
    } catch {
      game.setAutoFirstPerson(true); game.setMastGhost(true);
      game.setReverseLook(true);
    }
    gameRef.current = game;
    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  // remote teammates -> 3D (legacy shared dock when not in a room)
  const myIds = useMemo(
    () => new Set([clientIdRef.current, viewer?.you?.id ?? ""]),
    [viewer?.you?.id],
  );
  useEffect(() => {
    if (roomCode) return;
    const players = (shift.data?.players ?? []).filter((p) => !myIds.has(p.id));
    gameRef.current?.setRemotePlayers(players);
  }, [shift.data, myIds, roomCode]);

  const isHost = !!room.data && room.data.hostId === myPlayerId && myPlayerId !== "";

  // co-op room: apply shared state, humans first / AI fills gaps
  useEffect(() => {
    const game = gameRef.current;
    const data = room.data;
    if (!game || !roomCode) return;
    if (!data?.found) return;
    const others = data.players.filter(
      (p) => p.playerId !== myPlayerId && p.active,
    );
    game.setRemotePlayers(others.map((p) => ({
      id: p.playerId, name: p.name, x: p.x, z: p.z,
      heading: p.heading, forkH: p.forkH,
      carrying: p.carrying !== "", character: p.character,
      vest: p.vest, mode: p.mode,
      emote: Date.now() - p.emoteAt < 6000 ? p.emote : "",
    })));
    // AI dockhands drop out as humans join; AI David only with no human hostler
    game.setAiCount(Math.max(0, 2 - others.length));
    const humanHostler = data.players.some(
      (p) => p.active && p.role === "hostler",
    );
    game.setAiHostler(!humanHostler);
    const owners = new Map(data.pallets.map((p) => [p.palletKey, p]));
    game.setClaimCheck((key) => {
      const p = owners.get(key);
      return !p || !p.ownerId || p.ownerId === myPlayerId ||
        p.state === "loaded" || p.state === "done";
    });
    for (const p of data.pallets) {
      if (p.ownerId !== myPlayerId) game.applyRemotePallet(p);
    }
    for (const d of data.doors) {
      const sig = `${d.lock}|${d.bars}|${d.board}|${d.status}`;
      if (doorSigRef.current.get(d.doorNum) !== sig) {
        doorSigRef.current.set(d.doorNum, sig);
        game.applyRemoteDoor(d);
      }
    }
    if (data.state === "running" && data.startedAtMs !== roomStartedRef.current) {
      roomStartedRef.current = data.startedAtMs;
      savedForShiftRef.current = false;
      setStarted(true);
      game.unlockAudio();
      const elapsed = Math.max(0, (data.serverNowMs - data.startedAtMs) / 1000);
      game.setCharacter(characterRef.current, vestRef.current);
      const dockCrew = data.players.filter((p) => p.role !== "hostler");
      const mySlot = Math.max(0, dockCrew.findIndex(
        (p) => p.playerId === myPlayerId,
      ));
      game.startShift({
        mode: roleRef.current === "hostler" ? "hostler" : "dock",
        seconds: Math.max(30, data.shiftMins * 60 - Math.max(0, elapsed - 3.2)),
        seed: Math.floor(data.startedAtMs / 1000) % 2000000000 + 11,
        spawnSlot: mySlot,
        countdownSecs: Math.max(0, 3.2 - elapsed),
      });
    }
    if (data.state === "ended" && roomEndedRef.current !== roomCode + data.startedAtMs) {
      roomEndedRef.current = roomCode + data.startedAtMs;
      game.endShift(data.teamLoads >= data.goal ? "goal" : "time");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.data, roomCode, myPlayerId]);

  // room presence + position sync (~1.5x/sec polling sync)
  useEffect(() => {
    if (!roomCode) return;
    const id = window.setInterval(() => {
      const game = gameRef.current;
      if (!game) return;
      const st = game.syncState();
      const emote = Date.now() - emoteRef.current.at < 6000
        ? emoteRef.current.text : "";
      void api.syncRoomPlayer({
        code: roomCode, clientId: clientIdRef.current,
        x: st.x, z: st.z, heading: st.heading, forkH: st.forkH,
        tilt: st.tilt, mode: st.mode, carrying: st.carryingKind,
        emote, emoteAt: emoteRef.current.at,
        loads: st.loads, flips: st.flips, decks: st.decks,
        straps: st.straps, scans: st.scans,
        hostlerMoves: st.hostlerMoves, brendonHits: st.brendonHits,
        safety: st.safety,
      }).catch(() => {});
    }, 650);
    return () => window.clearInterval(id);
  }, [roomCode]);

  // publish my position while on shift
  const running = hud?.running ?? false;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const game = gameRef.current;
      if (!game) return;
      const s = game.syncState();
      syncPlayer.mutate({
        clientId: clientIdRef.current,
        name: nameRef.current.slice(0, 24),
        x: s.x, z: s.z, heading: s.heading,
        forkH: s.forkH, carrying: s.carrying, loads: s.loads,
      });
    }, 850);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // team goal reached -> end shift (and close the room for everyone)
  useEffect(() => {
    if (running && goalMet) {
      gameRef.current?.endShift("goal");
      if (roomCode) {
        void api.endRoom({
          code: roomCode, clientId: clientIdRef.current,
        }).catch(() => {});
      }
    }
  }, [running, goalMet, roomCode]);

  // save report card once per shift
  const ended = hud?.ended ?? "";
  useEffect(() => {
    if (!ended || !hud || savedForShiftRef.current) return;
    savedForShiftRef.current = true;
    saveScore.mutate({
      name: displayName.slice(0, 24),
      loads: hud.myLoads,
      safety: hud.safety,
      grade: gradeFor(hud, goalMet),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended]);

  // auto-dismiss bark/toast visuals via key change + timeout state
  const [barkVisible, setBarkVisible] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  useEffect(() => {
    if (hud && hud.score > lastScoreRef.current && hud.running) {
      setScorePop({ delta: hud.score - lastScoreRef.current, id: Date.now() });
      const t = window.setTimeout(() => setScorePop(null), 1400);
      lastScoreRef.current = hud.score;
      return () => window.clearTimeout(t);
    }
    if (hud) lastScoreRef.current = hud.score;
  }, [hud?.score, hud?.running]);
  useEffect(() => {
    if (hud?.bark && hud.bark.id !== barkSeenRef.current) {
      barkSeenRef.current = hud.bark.id;
      setBarkVisible(true);
      const t = window.setTimeout(() => setBarkVisible(false), 5200);
      return () => window.clearTimeout(t);
    }
  }, [hud?.bark]);
  useEffect(() => {
    if (hud?.toast) {
      setToastVisible(true);
      const t = window.setTimeout(() => setToastVisible(false), 3800);
      return () => window.clearTimeout(t);
    }
  }, [hud?.toast]);

  const inspectionDone = inspection.every(Boolean);
  const startShift = (mode: "dock" | "hostler" = "dock") => {
    const game = gameRef.current;
    if (!game) return;
    lastModeRef.current = mode;
    setPaused(false);
    game.setPaused(false);
    savedForShiftRef.current = false;
    setLocalTeam(0);
    if (!roomCode) resetShift.mutate();
    setStarted(true);
    game.unlockAudio();
    ensureVoiceEl();
    game.setCharacter(character, vest); // any crew member can hostle
    game.setAiHostler(mode !== "hostler");
    game.startShift({ mode });
  };

  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    try { localStorage.setItem("forklift-voice-on-v2", next ? "on" : "off"); } catch { /* noop */ }
    if (!next) barkAudioRef.current?.pause();
  };
  const changeVoiceVol = (v: number) => {
    setVoiceVol(v);
    try { localStorage.setItem("forklift-voice-vol-v2", String(v)); } catch { /* noop */ }
    if (barkAudioRef.current) barkAudioRef.current.volume = v;
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameRef.current?.setMuted(next);
    if (next) barkAudioRef.current?.pause();
  };

  const presentNames = useMemo(() => {
    if (roomCode && room.data?.found) {
      const names = room.data.players
        .filter((p) => p.active)
        .map((p) => p.playerId === myPlayerId ? `${p.name} (you · ${p.role})` : `${p.name} (${p.role})`);
      if (!room.data.players.some((p) => p.active && p.role === "hostler")) {
        names.push("David (AI hostler)");
      }
      names.push("Brendon", "Chantelle", "Bryant", "Jon");
      return names;
    }
    const names = new Set<string>([`${characterLabel} (you)`, "Marcus (AI)", "Sam (AI)", "David (AI hostler)", "Bryant", "Chantelle", "Brendon", "Jon"]);
    for (const p of shift.data?.players ?? []) {
      if (!myIds.has(p.id)) names.add(p.name);
    }
    return [...names];
  }, [shift.data, myIds, roomCode, room.data, myPlayerId, characterLabel]);

  const phase = !started || (!running && !ended)
    ? "menu"
    : running
      ? "playing"
      : "ended";

  return (
    <div className="font-body relative h-[100dvh] w-full overflow-hidden bg-black text-[var(--text)] select-none">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="3D cross-dock warehouse" />

      {paused && phase !== "menu" && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="plate hud-panel panel-in w-full max-w-sm p-5">
            <div className="font-cond text-3xl font-extrabold tracking-wide text-white">
              PAUSED
            </div>
            <div className="mt-1 text-[13px] text-[var(--dim)]">
              Shift clock held. Freight isn't going anywhere.
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                className="plate-sm bg-[#ff6200] px-4 py-3 text-left font-cond text-xl font-bold text-white"
                onClick={() => { setPaused(false); gameRef.current?.setPaused(false); }}
              >
                ▶ RESUME [ESC]
              </button>
              <button
                type="button"
                aria-expanded={pauseSettings}
                className="plate-sm bg-white/10 px-4 py-3 text-left font-cond text-xl font-bold text-white"
                onClick={() => setPauseSettings((v) => !v)}
              >
                ⚙ SETTINGS {pauseSettings ? "▾" : "▸"}
              </button>
              {pauseSettings && (
                <div className="flex flex-col gap-1.5 px-1 py-1 text-[13px] text-white">
                  {([
                    ["OSHA warnings", osha, () => {
                      const next = !osha; setOsha(next);
                      try { localStorage.setItem("forklift-osha", next ? "on" : "off"); } catch { /* noop */ }
                      gameRef.current?.setOsha(next);
                    }],
                    ["Auto first-person", autoFp, () => {
                      const next = !autoFp; setAutoFp(next);
                      try { localStorage.setItem("forklift-auto-fp", next ? "on" : "off"); } catch { /* noop */ }
                      gameRef.current?.setAutoFirstPerson(next);
                    }],
                    ["Ghost mast", mastGhost, () => {
                      const next = !mastGhost; setMastGhost(next);
                      try { localStorage.setItem("forklift-mast-ghost", next ? "on" : "off"); } catch { /* noop */ }
                      gameRef.current?.setMastGhost(next);
                    }],
                    ["Sound", !muted, toggleMute],
                  ] as Array<[string, boolean, () => void]>).map(([label, on, fn]) => (
                    <button
                      key={label}
                      type="button"
                      aria-label={`Toggle ${label}`}
                      onClick={fn}
                      className="flex items-center justify-between bg-white/5 px-3 py-2 font-semibold"
                    >
                      <span>{label}</span>
                      <span className={on ? "text-emerald-300" : "text-red-300"}>{on ? "✓ ON" : "OFF"}</span>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="plate-sm bg-white/10 px-4 py-3 text-left font-cond text-xl font-bold text-white"
                onClick={() => startShift(lastModeRef.current)}
              >
                ⟲ RESET SHIFT
              </button>
              <button
                type="button"
                className="plate-sm bg-[#4d148c] px-4 py-3 text-left font-cond text-xl font-bold text-white"
                onClick={() => {
                  setPaused(false);
                  setStarted(false);
                  setRoomCode("");
                  gameRef.current?.leaveToMenu();
                }}
              >
                ⌂ LEAVE TO MENU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- top HUD: one compact bar + objective line.
          Everything secondary (door board, dispatch stats, radio,
          controls, crew) sits in a single collapsible panel. ------- */}
      <div className="pt-safe pointer-events-none absolute inset-x-0 top-0 z-20">
        {phase !== "menu" && (
          <div className="flex items-center gap-1.5 px-2 pt-2 sm:px-3">
            <div className="plate-sm flex items-baseline gap-1.5 bg-black/70 px-2.5 py-1 backdrop-blur-sm">
              <span className="font-cond text-[10px] font-semibold tracking-[0.16em] text-orange-400">CUTOFF</span>
              <span className={`font-cond tnum text-2xl leading-none font-bold ${hud && hud.timeLeft < 60 && running ? "text-red-400" : "text-white"}`}>
                {hud ? fmtTime(hud.timeLeft) : "12:00"}
              </span>
            </div>
            <div className="plate-sm min-w-0 flex-1 bg-black/70 px-2.5 py-1 backdrop-blur-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-cond text-[10px] font-semibold tracking-[0.16em] text-orange-400">TEAM LOADS</span>
                <span className="font-cond tnum text-lg leading-none font-bold text-white">
                  {teamLoads}<span className="text-[var(--dim)]"> / {goal}</span>
                </span>
              </div>
              <div className="mt-1 h-2 w-full bg-white/15">
                <div
                  className="h-full bg-gradient-to-r from-[#4d148c] to-[#ff6200] transition-all duration-500"
                  style={{ width: `${Math.min(100, (teamLoads / goal) * 100)}%` }}
                />
              </div>
            </div>
            <div className="plate-sm flex items-baseline gap-1.5 bg-black/70 px-2.5 py-1 backdrop-blur-sm">
              <span className="font-cond text-[10px] font-semibold tracking-[0.16em] text-orange-400">{hud && !hud.osha ? "OSHA OFF" : "SAFETY"}</span>
              <span className={`font-cond tnum text-2xl leading-none font-bold ${(hud?.safety ?? 100) < 70 ? "text-red-400" : (hud?.safety ?? 100) < 90 ? "text-amber-300" : "text-emerald-300"}`}>
                {hud?.safety ?? 100}
              </span>
            </div>
            <div className="plate-sm relative hidden items-baseline gap-1.5 bg-black/70 px-2.5 py-1 backdrop-blur-sm sm:flex">
              <span className="font-cond text-[10px] font-semibold tracking-[0.16em] text-orange-400">SCORE</span>
              <span className="font-cond tnum text-2xl leading-none font-bold text-white">{hud?.score ?? 0}</span>
              {scorePop && (
                <span key={scorePop.id} className="score-pop font-cond absolute -bottom-5 right-1 text-lg font-extrabold text-emerald-300">
                  +{scorePop.delta}
                </span>
              )}
            </div>
            <div
              className="plate-sm hidden items-baseline gap-1.5 bg-black/70 px-2.5 py-1 backdrop-blur-sm md:flex"
              title={hud ? `${hud.perf.drawCalls} draw calls · ${(hud.perf.tris / 1000).toFixed(0)}k tris · quality ${hud.perf.quality} (auto)` : ""}
            >
              <span className="font-cond text-[10px] font-semibold tracking-[0.16em] text-orange-400">FPS</span>
              <span className={`font-cond tnum text-2xl leading-none font-bold ${(hud?.perf.fps ?? 60) >= 50 ? "text-emerald-300" : (hud?.perf.fps ?? 60) >= 30 ? "text-amber-300" : "text-red-400"}`}>
                {hud?.perf.fps ?? "—"}
              </span>
            </div>
            <button
              type="button"
              aria-label={muted ? "Unmute sound and supervisor voice" : "Mute sound and supervisor voice"}
              onClick={toggleMute}
              className="plate-sm pointer-events-auto bg-black/70 px-2.5 py-1.5 text-base text-white backdrop-blur-sm"
            >
              {muted ? "🔇" : "🔊"}
            </button>
            <button
              type="button"
              aria-label="Pause menu"
              onClick={() => { setPaused(true); setPauseSettings(false); gameRef.current?.setPaused(true); }}
              className="plate-sm pointer-events-auto bg-black/70 px-2.5 py-1.5 text-base text-white backdrop-blur-sm"
            >
              ⏸
            </button>
          </div>
        )}

        {/* objective: single line, truncates instead of stacking */}
        {phase === "playing" && hud?.objective && (
          <div className="mx-2 mt-1.5 sm:mx-3">
            <div className="plate-sm flex max-w-full items-baseline gap-2 bg-[#4d148c]/85 px-2.5 py-1 backdrop-blur-sm sm:inline-flex">
              <span className="font-cond shrink-0 text-[10px] font-bold tracking-[0.16em] text-orange-300">NEXT</span>
              <span className="truncate text-[13px] font-semibold text-white">{hud.objective}</span>
            </div>
          </div>
        )}

        {/* panel toggles: small chips, one panel open at a time */}
        {phase === "playing" && (
          <div className="pointer-events-auto mx-2 mt-1.5 flex flex-wrap gap-1.5 sm:mx-3">
            {([
              ["doors", hud?.hostler ? "🚛 DISPATCH" : "🚪 DOORS"],
              ["radio", "📻 RADIO"],
              ["controls", "⌨ CONTROLS"],
              ["crew", "👥 CREW"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-label={`${hudPanel === id ? "Hide" : "Show"} ${label.replace(/^\S+\s/, "").toLowerCase()} panel`}
                aria-expanded={hudPanel === id}
                onClick={() => setHudPanel((v) => (v === id ? "none" : id))}
                className={`plate-sm px-2 py-1 font-cond text-[11px] font-bold tracking-[0.12em] backdrop-blur-sm ${
                  hudPanel === id ? "bg-[#ff6200] text-white" : "bg-black/60 text-orange-300"}`}
              >
                {label} {hudPanel === id ? "▾" : "▸"}
              </button>
            ))}
            {/* urgent door alerts stay visible even with panels closed */}
            {hud?.doors.filter((d) => d.status.includes("waiting") || d.status.includes("ready to pull")).map((d) => (
              <span
                key={d.num}
                className={`self-center px-1.5 py-0.5 text-[11px] font-bold backdrop-blur-sm ${
                  d.status.includes("waiting") ? "bg-amber-500/90 text-black" : "bg-sky-500/90 text-white"}`}
              >
                D{d.num} {d.status}
              </span>
            ))}
          </div>
        )}

        {phase === "playing" && hudPanel !== "none" && (
          <div className="pointer-events-auto mx-2 mt-1.5 sm:mx-3">
            <div className="plate-sm hud-panel panel-in inline-block max-w-full px-2.5 py-2">
              {hudPanel === "doors" && hud && (
                <div className="flex max-w-xl flex-wrap items-center gap-1.5">
                  {hud.doors.map((d) => (
                    <span
                      key={d.num}
                      className={`px-2 py-1 text-[11px] font-bold ${
                        d.status.includes("waiting") ? "bg-amber-500/90 text-black"
                        : d.status.includes("ready to pull") ? "bg-sky-500/90 text-white"
                        : "bg-white/10 text-white/90"}`}
                    >
                      D{d.num} {d.status}
                    </span>
                  ))}
                  {hud.hostler && (
                    <span className="bg-[#4d148c] px-2 py-1 text-[11px] font-bold text-white">
                      🚛 {hud.hostler.jobLabel} · {hud.hostler.step} · gear {hud.hostler.gear} · {hud.hostler.rpm} rpm · {hud.hostler.mph} mph · moves {hud.hostler.moves} · pull-ups {hud.hostler.pullUps} · square {hud.hostler.square}
                      {hud.hostler.nextLabel ? ` · ${hud.hostler.nextLabel}` : ""}
                    </span>
                  )}
                  <div className="mt-1.5 w-full">
                    <div className="font-cond text-[11px] font-bold tracking-[0.18em] text-amber-300">
                      YARD BOARD — JXN · 200 ANDREW PARK DR
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {hud.yard.map((y, i) => (
                        <span
                          key={`${y.spot}-${i}`}
                          className={`px-1.5 py-0.5 text-[11px] font-bold ${
                            y.trailer.includes("empty")
                              ? "bg-white/5 text-white/50"
                              : y.spot === "Coupled"
                                ? "bg-[#ff6200] text-white"
                                : "bg-white/12 text-white"}`}
                        >
                          {y.spot}: {y.trailer}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {hudPanel === "radio" && (
                <div className="max-w-xl">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Coming through!", "Brendon's coming!", "Vanilla baby!",
                      "📯 Honk!", "🕺 Dance with Jon", "Door ready to pull!",
                      "Need an empty trailer!", "Spot it straight this time!",
                      "Where's my trailer?",
                    ].map((t) => (
                      <button
                        key={t}
                        type="button"
                        aria-label={`Radio: ${t}`}
                        onClick={() => sendRadio(t)}
                        className="plate-sm bg-white/10 px-2.5 py-1.5 text-[12px] font-bold text-white active:bg-[#ff6200]"
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  {(room.data?.events ?? []).slice(-3).map((e) => (
                    <div key={e.id} className="mt-1 text-[12px] font-semibold text-sky-200">
                      📻 {e.name}: {e.text}
                    </div>
                  ))}
                </div>
              )}
              {hudPanel === "controls" && <ControlsList binds={binds} compact />}
              {hudPanel === "crew" && (
                <div className="max-w-xl text-[12px] text-white/90">
                  <div>On the dock: {presentNames.join(" · ")}</div>
                  {hud && (
                    <div className="mt-0.5 text-[var(--dim)]">
                      Unloaded {hud.unloaded} · Sorted {hud.sorted}
                      {hud.inboundLeft > 0 ? ` · ${hud.inboundLeft} in inbound` : ""}
                      {" "}· Chantelle {hud.chantelle} · Bryant {hud.bryant}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {phase === "playing" && hud?.prompt && (
          <div className="mx-2 mt-1.5 flex justify-center sm:mx-3">
            <div className="plate-sm flex items-center gap-2 bg-black/80 px-3 py-1 backdrop-blur-sm">
              <span className="text-[12px] font-semibold text-white/85">Press</span>
              <Keycap k={hud.prompt.key} />
              <span className="text-[13px] font-bold text-white">{hud.prompt.text}</span>
            </div>
          </div>
        )}

        {hud?.jonBanner && phase !== "menu" && (
          <div key={hud.jonBanner.id} className="bark-in mx-2 mt-1.5 flex justify-center sm:mx-3">
            <div className="plate max-w-xl bg-sky-300 px-4 py-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.55)]">
              <div className="font-cond text-lg leading-tight font-bold text-[#0b2a3d]">
                {hud.jonBanner.text}
              </div>
            </div>
          </div>
        )}
        {/* supervisor bark */}
        {barkVisible && hud?.bark && phase !== "menu" && (
          <div key={hud.bark.id} className="bark-in mx-2 mt-1.5 flex justify-center sm:mx-3">
            <div className="plate max-w-xl bg-amber-400 px-4 py-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.55)]">
              <div className="font-cond text-[10px] font-bold tracking-[0.2em] text-[#7a2d00]">
                FEDEX BRENDON
              </div>
              <div className="font-cond text-lg leading-tight font-bold text-[#231300]">
                “{hud.bark.text}”
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ---------- load / scanner readout ---------- */}
      {phase === "playing" && hud?.carrying && (
        <div className="absolute top-[34%] right-2 z-20 sm:right-3">
          <div className={`plate-sm w-44 px-3 py-2 backdrop-blur-sm ${hud.carrying.overweight && hud.carrying.scanned ? "bg-red-950/85" : "bg-black/75"}`}>
            <div className="font-cond text-[11px] font-semibold tracking-[0.18em] text-orange-400">
              {hud.carrying.scanned ? "DWS SCAN ✓" : "NOT SCANNED"}
            </div>
            {hud.carrying.scanned ? (
              <>
                <div className="font-cond tnum text-2xl leading-tight font-bold text-white">
                  {hud.carrying.weight.toLocaleString()} lb
                </div>
                <div className="tnum text-xs text-[var(--dim)]">
                  {hud.carrying.dims} · Class {hud.carrying.freightClass}
                </div>
                {hud.carrying.hazmat && (
                  <div className="mt-1 bg-amber-400 px-1.5 py-0.5 text-[11px] font-bold text-[#231300]">
                    ◆ {hud.carrying.hazmat}
                  </div>
                )}
                <div className="mt-1 flex gap-1.5">
                  <span className="bg-[#4d148c] px-1.5 py-0.5 text-[11px] font-bold text-white">
                    {hud.carrying.dest === 99 ? "WILL CALL" : `DOOR ${hud.carrying.dest}`}
                  </span>
                  {hud.carrying.deck && (
                    <span className="bg-[#ff6200] px-1.5 py-0.5 text-[11px] font-bold text-white">
                      DECK
                    </span>
                  )}
                  {hud.carrying.overweight && (
                    <span className="bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                      OVER CAPACITY
                    </span>
                  )}
                </div>
              </>
            ) : (
              <div className="text-xs text-[var(--dim)]">
                {hud.carrying.kind} freight — run it through the dimensioner before loading.
              </div>
            )}
          </div>
        </div>
      )}

      {/* tip risk */}
      {phase === "playing" && hud && hud.tipRisk > 0.38 && (
        <div className="absolute top-[58%] left-1/2 z-20 -translate-x-1/2">
          <div className="plate-sm bg-red-700/90 px-4 py-1.5 text-center">
            <span className="font-cond text-lg font-bold tracking-wider text-white">
              ⚠ TIP RISK — SLOW DOWN, LOWER LOAD
            </span>
          </div>
        </div>
      )}

      {/* fork engagement meter */}
      {phase === "playing" && hud?.engagement && hud.mode === "drive" && (
        <div className="absolute top-[34%] left-2 z-20 sm:left-3">
          <div className="plate-sm w-44 bg-black/75 px-3 py-2 backdrop-blur-sm">
            <div className="font-cond text-[11px] font-semibold tracking-[0.18em] text-orange-400">
              FORKS IN SKID
            </div>
            <div className="mt-1 h-2.5 w-full bg-white/15">
              <div
                className={`h-full transition-all duration-150 ${
                  hud.engagement.quality === "clean" ? "bg-emerald-400"
                  : hud.engagement.quality === "sketchy" ? "bg-amber-400" : "bg-red-500"
                }`}
                style={{ width: `${hud.engagement.depth * 100}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] font-semibold">
              <span className={hud.engagement.quality === "clean" ? "text-emerald-300" : hud.engagement.quality === "sketchy" ? "text-amber-300" : "text-red-300"}>
                {hud.engagement.blocked === "high" ? "FORKS TOO HIGH — LOWER FULLY"
                  : hud.engagement.blocked === "low" ? "FORKS TOO LOW — RAISE A TOUCH"
                  : hud.engagement.blocked === "stringer" ? "BLADE ON THE STRINGER"
                  : hud.engagement.blocked === "side" ? "WRONG SIDE OF THE SKID"
                  : hud.engagement.blocked === "angle" ? "SQUARE UP TO THE SKID"
                  : hud.engagement.blocked === "deep" ? "FORKS ARE HOME"
                  : hud.engagement.quality === "clean" ? "LINED UP ✓"
                  : hud.engagement.quality === "sketchy" ? "CROOKED PICK"
                  : "WILL FLIP IF YOU LIFT"}
              </span>
              <span className="tnum text-[var(--dim)]">
                {Math.round(hud.engagement.depth * 100)}%
              </span>
            </div>
            <div className="relative mt-1 h-1.5 w-full bg-white/10">
              <span className="absolute top-0 left-1/2 h-full w-px bg-white/50" />
              <span
                className="absolute top-[-2px] h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-orange-400"
                style={{ left: `${50 + Math.max(-48, Math.min(48, hud.engagement.offset * 160))}%` }}
              />
            </div>
            <div className="mt-0.5 flex justify-between text-[9px] font-bold tracking-wider text-[var(--dim)]">
              <span>◀ OFF-CENTRE</span><span>CENTRE</span><span>OFF-CENTRE ▶</span>
            </div>
          </div>
        </div>
      )}

      {/* crooked load lean warning */}
      {phase === "playing" && hud && hud.loadTilt > 0.14 && (
        <div className="absolute top-[52%] left-1/2 z-20 -translate-x-1/2">
          <div className="plate-sm bg-amber-500/95 px-4 py-1.5 text-center">
            <span className="font-cond text-lg font-bold tracking-wider text-[#231300]">
              ⚠ LOAD LEANING — SLOW, LOW, TILT BACK
            </span>
          </div>
        </div>
      )}

      {/* toast */}
      {toastVisible && hud?.toast && phase === "playing" && (
        <div key={hud.toast.id} className="toast-in pointer-events-none absolute inset-x-0 bottom-44 z-20 flex justify-center px-3 sm:bottom-40">
          <div className={`plate-sm px-4 py-2 text-center text-sm font-semibold backdrop-blur-sm ${hud.toast.bad ? "bg-red-900/90 text-red-50" : "bg-emerald-900/90 text-emerald-50"}`}>
            {hud.toast.text}
          </div>
        </div>
      )}

      {phase === "playing" && hud && hud.countdown > 0 && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
          <div className="plate bg-black/70 px-8 py-5 text-center backdrop-blur-sm">
            <div className="font-cond text-sm font-bold tracking-[0.25em] text-orange-300">
              CREW AT THE WALL — {hud.character.toUpperCase()}, GET ON {hud.gameMode === "hostler" ? "IN THE SEMI" : "YOUR LIFT"} [{binds.mount.toUpperCase()}]
            </div>
            <div className="font-cond tnum text-8xl leading-none font-extrabold text-white">
              {Math.ceil(hud.countdown)}
            </div>
            <div className="text-sm font-semibold text-[var(--dim)]">
              Shift clock starts for everyone at GO
            </div>
          </div>
        </div>
      )}

      {/* ---------- touch / mouse controls ---------- */}
      {phase === "playing" && hud && (
        <div className="pb-safe absolute inset-x-0 bottom-0 z-20">
          {/* deck height slot picker while carrying bars */}
          {hud.deckChoice && (
            <div className="mb-2 flex items-center justify-center gap-2 px-3">
              <div className="plate-sm bg-black/75 px-3 py-2 text-center backdrop-blur-sm">
                <span className="font-cond text-[11px] font-bold tracking-[0.18em] text-orange-400">
                  RAIL SLOT&nbsp;&nbsp;
                </span>
                <span className="tnum text-sm font-bold text-white">
                  {hud.deckChoice.zOff.toFixed(1)}m in · {hud.deckChoice.heightIn}″ high
                </span>
                {hud.deckChoice.warn && (
                  <span className="block text-[11px] font-semibold text-amber-300">
                    ⚠ {hud.deckChoice.warn}
                  </span>
                )}
              </div>
              <button
                type="button"
                aria-label={`Lower deck bar height slot (${binds.liftDown.toUpperCase()})`}
                onClick={() => gameRef.current?.adjustDeckSlot(-1)}
                className="plate-sm flex h-11 min-w-11 flex-col items-center justify-center bg-black/75 px-1 text-lg leading-none font-bold text-white backdrop-blur-sm"
              >
                −<span className="text-[9px] font-bold tracking-wider">{binds.liftDown.toUpperCase()} LOWER</span>
              </button>
              <button
                type="button"
                aria-label={`Raise deck bar height slot (${binds.liftUp.toUpperCase()})`}
                onClick={() => gameRef.current?.adjustDeckSlot(1)}
                className="plate-sm flex h-11 min-w-11 flex-col items-center justify-center bg-black/75 px-1 text-lg leading-none font-bold text-white backdrop-blur-sm"
              >
                +<span className="text-[9px] font-bold tracking-wider">{binds.liftUp.toUpperCase()} RAISE</span>
              </button>
            </div>
          )}
          {/* contextual action */}
          {hud.actionLabel && (
            <div className="mb-2 flex justify-center px-3">
              <button
                type="button"
                aria-label={hud.actionLabel}
                onClick={() => gameRef.current?.pressAction()}
                className="plate relative overflow-hidden bg-[#ff6200] px-6 py-3 shadow-[0_6px_20px_rgba(0,0,0,0.5)] active:bg-[#e05500]"
              >
                {hud.actionProgress > 0 && (
                  <span
                    className="absolute inset-y-0 left-0 bg-white/35"
                    style={{ width: `${hud.actionProgress * 100}%` }}
                  />
                )}
                <span className="font-cond relative flex items-center gap-2 text-xl font-bold tracking-wide text-white">
                  <Keycap k="SPACE" />
                  {hud.actionLabel}
                </span>
              </button>
            </div>
          )}
          {hud.mode === "drive" && hud.gameMode === "dock" && (
            <div className="mb-1.5 flex items-center justify-center gap-2 px-3">
              <HoldButton
                label={`Side shift left (${binds.sideLeft.toUpperCase()})`}
                small
                onHold={(v) => { if (gameRef.current) gameRef.current.touch.side = v ? -1 : 0; }}
              >
                <span className="leading-none">◀◀<span className="block text-[9px] font-bold tracking-wider">SIDE SHIFT [{binds.sideLeft.toUpperCase()}]</span></span>
              </HoldButton>
              <span className="plate-sm bg-black/70 px-2.5 py-2 text-center backdrop-blur-sm">
                <span className="font-cond tnum block text-lg leading-none font-bold text-emerald-200">
                  {hud.sideShiftInches >= 0 ? "+" : ""}{hud.sideShiftInches.toFixed(1)}″
                </span>
                <span className="text-[9px] font-bold tracking-wider text-[var(--dim)]">SIDE SHIFT</span>
              </span>
              <HoldButton
                label={`Side shift right (${binds.sideRight.toUpperCase()})`}
                small
                onHold={(v) => { if (gameRef.current) gameRef.current.touch.side = v ? 1 : 0; }}
              >
                <span className="leading-none">▶▶<span className="block text-[9px] font-bold tracking-wider">SIDE SHIFT [{binds.sideRight.toUpperCase()}]</span></span>
              </HoldButton>
            </div>
          )}
          <div className="flex items-end justify-between gap-2 px-2 pb-2 sm:px-3">
            {/* steer + horn */}
            <div className="flex flex-col items-start gap-2">
              <Gauges hud={hud} />
              <div className="flex gap-2">
                <HoldButton
                  label="Steer left"
                  onHold={(v) => { if (gameRef.current) gameRef.current.touch.steer = v ? -1 : 0; }}
                >
                  <span className="leading-none">◀<span className="block text-[9px] font-bold tracking-wider">STEER LEFT</span></span>
                </HoldButton>
                <HoldButton
                  label="Steer right"
                  onHold={(v) => { if (gameRef.current) gameRef.current.touch.steer = v ? 1 : 0; }}
                >
                  <span className="leading-none">▶<span className="block text-[9px] font-bold tracking-wider">STEER RIGHT</span></span>
                </HoldButton>
                {hud.mode === "drive" ? (
                  <button
                    type="button"
                    aria-label="Horn"
                    onPointerDown={() => gameRef.current?.horn()}
                    className="plate-sm h-16 w-14 bg-black/70 text-xl text-amber-300 backdrop-blur-sm active:bg-amber-400/40"
                  >
                    <span className="leading-none">📯<span className="block text-[9px] font-bold tracking-wider">HORN [H]</span></span>
                  </button>
                ) : (
                  <div className="plate-sm flex h-16 w-14 items-center justify-center bg-black/70 text-center text-[10px] font-bold text-amber-200 backdrop-blur-sm">
                    {hud.carryingBoard ? "🪵 BOARD" : "🚶 ON FOOT"}
                  </div>
                )}
              </div>
            </div>

            {/* middle toggles */}
            <div className="mb-1 hidden flex-col gap-2 min-[560px]:flex">
              <button
                type="button"
                aria-label={`Camera: ${hud.camera}. Tap to change camera`}
                onClick={() => gameRef.current?.toggleCamera()}
                className="plate-sm bg-black/70 px-3 py-2 text-xs font-bold text-white backdrop-blur-sm"
              >
                🎥 CAMERA [C]: {hud.camera}
              </button>
              {hud.mode === "drive" && (
                <button
                  type="button"
                  aria-label={hud.seatbelt ? "Seatbelt on. Tap to unbuckle" : "Seatbelt off. Tap to buckle"}
                  onClick={() => gameRef.current?.toggleSeatbelt()}
                  className={`plate-sm px-3 py-2 text-xs font-bold backdrop-blur-sm ${hud.seatbelt ? "bg-emerald-900/80 text-emerald-100" : "bg-red-800/90 text-red-50"}`}
                >
                  {hud.seatbelt ? "✓ SEATBELT [B]" : "✗ SEATBELT [B]"}
                </button>
              )}
              <button
                type="button"
                aria-label={hud.mode === "drive" ? "Get off the lift" : "Get back on the lift"}
                onClick={() => gameRef.current?.toggleMount()}
                className="plate-sm bg-[#4d148c]/85 px-3 py-2 text-xs font-bold text-white backdrop-blur-sm"
              >
                {hud.mode === "drive" ? `🚶 GET OFF [${binds.mount.toUpperCase()}]` : `🚜 GET ON [${binds.mount.toUpperCase()}]`}
              </button>
              <button
                type="button"
                aria-label="Reset camera view"
                onClick={() => gameRef.current?.resetCamera()}
                className="plate-sm bg-black/70 px-3 py-2 text-xs font-bold text-white backdrop-blur-sm"
              >
                ⟲ RESET CAMERA [V]
              </button>
            </div>

            {/* hydraulics + drive */}
            <div className="flex items-end gap-2">
              {hud.mode === "drive" && (
              <>
              <div className="flex flex-col gap-2">
                <HoldButton
                  label="Raise forks"
                  small
                  onHold={(v) => { if (gameRef.current) gameRef.current.touch.fork = v ? 1 : 0; }}
                >
                  <span className="leading-none">⬆<span className="block text-[9px] font-bold tracking-wider">LIFT [{binds.liftUp.toUpperCase()}]</span></span>
                </HoldButton>
                <HoldButton
                  label="Lower forks"
                  small
                  onHold={(v) => { if (gameRef.current) gameRef.current.touch.fork = v ? -1 : 0; }}
                >
                  <span className="leading-none">⬇<span className="block text-[9px] font-bold tracking-wider">LOWER [{binds.liftDown.toUpperCase()}]</span></span>
                </HoldButton>
              </div>
              <div className="flex flex-col gap-2">
                <HoldButton
                  label="Tilt mast back"
                  small
                  onHold={(v) => { if (gameRef.current) gameRef.current.touch.tilt = v ? 1 : 0; }}
                >
                  <span className="leading-none">⟲<span className="block text-[9px] font-bold tracking-wider">TILT BACK [{binds.tiltBack.toUpperCase()}]</span></span>
                </HoldButton>
                <HoldButton
                  label="Tilt mast forward"
                  small
                  onHold={(v) => { if (gameRef.current) gameRef.current.touch.tilt = v ? -1 : 0; }}
                >
                  <span className="leading-none">⟳<span className="block text-[9px] font-bold tracking-wider">TILT FWD [{binds.tiltFwd.toUpperCase()}]</span></span>
                </HoldButton>
              </div>
              </>
              )}
              <div className="flex flex-col gap-2">
                <HoldButton
                  label={hud.mode === "foot" ? "Walk forward" : "Drive forward"}
                  tall
                  accent
                  onHold={(v) => { if (gameRef.current) gameRef.current.touch.drive = v ? 1 : 0; }}
                >
                  <span className="leading-none">▲<span className="block text-[9px] font-bold tracking-wider">{hud.mode === "foot" ? "WALK [W]" : "DRIVE [W]"}</span></span>
                </HoldButton>
                <HoldButton
                  label={hud.mode === "foot" ? "Walk backward" : "Brake and reverse"}
                  tall
                  onHold={(v) => { if (gameRef.current) gameRef.current.touch.drive = v ? -1 : 0; }}
                >
                  <span className="leading-none">▼<span className="block text-[9px] font-bold tracking-wider">{hud.mode === "foot" ? "BACK [S]" : "REVERSE [S]"}</span></span>
                </HoldButton>
              </div>
            </div>
          </div>
          {/* phone-only toggles row */}
          <div className="flex justify-center gap-2 pb-1 min-[560px]:hidden">
            <button
              type="button"
              aria-label={`Camera: ${hud.camera}. Tap to change camera`}
              onClick={() => gameRef.current?.toggleCamera()}
              className="plate-sm bg-black/60 px-3 py-1.5 text-[11px] font-bold text-white"
            >
              🎥 CAMERA [C]: {hud.camera}
            </button>
            {hud.mode === "drive" && (
              <button
                type="button"
                aria-label={hud.seatbelt ? "Seatbelt on. Tap to unbuckle" : "Seatbelt off. Tap to buckle"}
                onClick={() => gameRef.current?.toggleSeatbelt()}
                className={`plate-sm px-3 py-1.5 text-[11px] font-bold ${hud.seatbelt ? "bg-emerald-900/80 text-emerald-100" : "bg-red-800/90 text-red-50"}`}
              >
                {hud.seatbelt ? "✓ SEATBELT [B]" : "✗ SEATBELT [B]"}
              </button>
            )}
            <button
              type="button"
              aria-label={hud.mode === "drive" ? "Get off the lift" : "Get back on the lift"}
              onClick={() => gameRef.current?.toggleMount()}
              className="plate-sm bg-[#4d148c]/85 px-3 py-1.5 text-[11px] font-bold text-white"
            >
              {hud.mode === "drive" ? `🚶 GET OFF [${binds.mount.toUpperCase()}]` : `🚜 GET ON [${binds.mount.toUpperCase()}]`}
            </button>
            <button
              type="button"
              aria-label="Reset camera view"
              onClick={() => gameRef.current?.resetCamera()}
              className="plate-sm bg-black/60 px-3 py-1.5 text-[11px] font-bold text-white"
            >
              ⟲ RESET CAM [V]
            </button>
          </div>
        </div>
      )}

      {/* ---------- menu ---------- */}
      {boot !== "done" && (
        <button
          type="button"
          aria-label={boot === "splash" ? "Skip DG-Scripts splash" : "Skip loading"}
          onClick={() => setBoot(boot === "splash" ? "loading" : "done")}
          className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#0b0c10]/96 px-6 text-center"
        >
          {boot === "splash" ? (
            <>
              <div className="hazard h-2.5 w-56" />
              <div className="fl-logo-in font-cond mt-5 text-6xl font-extrabold text-white sm:text-7xl">
                DG<span className="text-[#ff6200]">-</span>SCRIPTS
              </div>
              <div className="font-cond mt-2 text-sm font-semibold tracking-[0.4em] text-[#b78bff]">
                FREIGHTLIFE
              </div>
              <div className="hazard mt-5 h-2.5 w-56" />
              <div className="fl-blink mt-8 text-[11px] font-bold tracking-[0.25em] text-white/60">
                TAP TO SKIP
              </div>
            </>
          ) : (
            <>
              <div className="font-cond text-4xl font-extrabold text-white">
                FREIGHT<span className="text-[#ff6200]">LIFE</span>
              </div>
              <div className="mt-6 w-full max-w-sm">
                <div className="relative h-4 overflow-hidden border border-white/25 bg-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-[#4d148c] to-[#ff6200] transition-all duration-150"
                    style={{ width: `${loadPct}%` }}
                  />
                  <div className="fl-sweep absolute top-0 h-full w-10 bg-white/40" />
                </div>
                <div className="font-cond tnum mt-2 text-lg font-bold text-amber-300">
                  {Math.floor(loadPct)}% — {loadPct < 35
                    ? "Spotting trailers…"
                    : loadPct < 65
                      ? "Warming up the dimensioner…"
                      : loadPct < 90
                        ? "Brendon is clocking in…"
                        : "Crew at the wall…"}
                </div>
                <p className="mt-3 text-[13px] text-white/70">
                  {loadPct < 50
                    ? "Dock tip: tap a skid to nudge it square — only a hard ram dumps freight."
                    : "Dock tip: side-shift the carriage to place tight without re-spotting the truck."}
                </p>
              </div>
            </>
          )}
        </button>
      )}
      {phase === "menu" && boot === "done" && (
        <div className="pb-safe absolute inset-x-0 bottom-0 z-30 flex justify-center px-2 pb-2 sm:px-4 sm:pb-4">
          <div className="plate fl-door-glow rise-in w-full max-w-2xl bg-[#14161c]/92 shadow-[0_18px_50px_rgba(0,0,0,0.65)] backdrop-blur-md">
            <div className="hazard h-2.5" />
            <div className="relative h-1 overflow-hidden bg-[#4d148c]">
              <div className="fl-sweep absolute top-0 h-full w-16 bg-gradient-to-r from-transparent via-[#ff6200] to-transparent" />
            </div>
            <div className="max-h-[86dvh] overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
              <div className="font-cond text-[11px] font-bold tracking-[0.35em] text-[#b78bff]">
                DG-SCRIPTS PRESENTS
              </div>
              <h1 className="font-cond text-5xl leading-none font-extrabold tracking-wide text-white sm:text-6xl">
                FREIGHT<span className="text-[#ff6200]">LIFE</span>
              </h1>
              <div className="mt-3 border border-[#ff6200]/40 bg-white/5 px-3 py-2.5">
                <div className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  CHOOSE YOUR CHARACTER — SOLO + CO-OP
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-white/80">CHARACTER</span>
                  {([
                    ["noah", "Noah"], ["bryant", "Bryant"], ["marcus", "Marcus"],
                    ["brendon", "Brendon"], ["david", "David"],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-label={`Play as ${label}`}
                      onClick={() => {
                        setCharacter(id);
                        try { localStorage.setItem("forklift-character", id); } catch { /* noop */ }
                        gameRef.current?.setCharacter(id, vest);
                        pushLobby(id, role, vest, ready);
                      }}
                      className={`px-2.5 py-1.5 text-[12px] font-bold ${character === id ? "bg-[#ff6200] text-white" : "bg-white/8 text-white"}`}
                    >
                      {label}
                    </button>
                  ))}
                  <span className="ml-1 flex items-center gap-1" aria-label="Vest colour">
                    {["#d7e021", "#ff6200", "#2ecc71", "#38b6ff", "#ff5fa2", "#f5c518"].map((c, i) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Vest colour ${i + 1}`}
                        onClick={() => {
                          setVest(i);
                          try { localStorage.setItem("forklift-vest", String(i)); } catch { /* noop */ }
                          gameRef.current?.setCharacter(character, i);
                          pushLobby(character, role, i, ready);
                        }}
                        className={`h-6 w-6 rounded-full border-2 ${vest === i ? "border-white" : "border-transparent"}`}
                        style={{ background: c }}
                      />
                    ))}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[var(--dim)]">
                  👀 Previewing <b className="text-white">{characterLabel}</b> —
                  full body beside the lift, turning slowly; drag the scene
                  to spin them, vest colours update live. This is who you
                  play in single player AND co-op, dock or hostler.
                  (Pick Brendon and Jon runs the dock as supervisor. Chantelle stays manager.)
                </p>
              </div>

              <div className="mt-3">
                <div className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  PRE-SHIFT INSPECTION — OSHA 1910.178
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {[
                    "Forks, chains & mast OK",
                    "Horn + beacon tested",
                    "Tires & hydraulics OK",
                    "Data plate: 5,000 lb",
                  ].map((label, i) => (
                    <label
                      key={label}
                      className={`flex cursor-pointer items-center gap-2 px-2.5 py-2 text-[13px] font-semibold ${inspection[i] ? "bg-emerald-900/70 text-emerald-100" : "bg-white/8 text-white"}`}
                    >
                      <input
                        type="checkbox"
                        aria-label={label}
                        checked={inspection[i] ?? false}
                        onChange={(e) =>
                          setInspection((prev) =>
                            prev.map((v, j) => (j === i ? e.target.checked : v)),
                          )
                        }
                        className="h-5 w-5 shrink-0 accent-emerald-500"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  {...FIELDS.createRoom.name}
                  aria-label="Your name on the dock"
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 24))}
                  placeholder={characterLabel}
                  className="min-w-0 flex-1 bg-white/10 px-3 py-3 text-base font-semibold text-white placeholder:text-[var(--dim)] focus:outline-2 focus:outline-[#ff6200]"
                />
                <button
                  type="button"
                  aria-label={`Start shift as ${characterLabel}`}
                  disabled={!inspectionDone}
                  onClick={() => startShift()}
                  className="plate-sm shrink-0 bg-[#ff6200] px-5 py-3 disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-[var(--dim)]"
                >
                  <span className="font-cond text-2xl font-extrabold tracking-wide text-white">
                    {inspectionDone ? `START AS ${characterLabel.toUpperCase()} ▸` : "INSPECT FIRST"}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Start solo hostler shift as ${characterLabel}`}
                  disabled={!inspectionDone}
                  onClick={() => startShift("hostler")}
                  className="plate-sm shrink-0 bg-[#4d148c] px-4 py-3 disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-[var(--dim)]"
                >
                  <span className="font-cond text-2xl font-extrabold tracking-wide text-white">
                    🛻 HOSTLER
                  </span>
                </button>
              </div>
              <p className="mt-1.5 text-[12px] text-[var(--dim)]">
                Solo hostler job: your chosen crew member in a day-cab
                semi — dispatch
                queue from Chantelle, back 53' vans square into doors and
                yard spots. Real procedure: tug test, crank the gear,
                glad hands, chocks, seal check. Or take the Hostler role
                in a co-op room and keep the dock supplied.
              </p>

              {/* ---------- co-op lobby ---------- */}
              <div className="mt-3 border border-white/12 bg-white/5 px-3 py-2.5">
                <div className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  CO-OP TEAM SHIFT — REAL MULTIPLAYER
                </div>
                <p className="mt-1 text-[12px] text-[var(--dim)]">
                  Create a room, share the code, friends join from their own
                  phone/browser. Host starts; joining mid-shift keeps the
                  team's progress. Humans first — AI Marcus/Sam and AI David
                  the hostler fill empty roles and drop out as people join.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-white/80">ROLE</span>
                  {([
                    ["dock", "🚜 Dock Worker"], ["hostler", "🛻 Hostler"],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-label={`Role: ${label}`}
                      onClick={() => {
                        setRole(id);
                        pushLobby(character, id, vest, ready);
                      }}
                      className={`px-2.5 py-1.5 text-[12px] font-bold ${role === id ? "bg-[#4d148c] text-white" : "bg-white/8 text-white"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {!roomCode ? (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1 text-[12px] font-semibold text-[var(--dim)]">
                      Goal
                      <select
                        aria-label="Team goal in pallets"
                        value={goalSel}
                        onChange={(e) => setGoalSel(Number(e.target.value))}
                        className="bg-white/10 px-2 py-2 text-white"
                      >
                        {[8, 14, 20, 28].map((n) => <option key={n} value={n}>{n} pallets</option>)}
                      </select>
                    </label>
                    <label className="flex items-center gap-1 text-[12px] font-semibold text-[var(--dim)]">
                      Shift
                      <select
                        aria-label="Shift length in minutes"
                        value={minsSel}
                        onChange={(e) => setMinsSel(Number(e.target.value))}
                        className="bg-white/10 px-2 py-2 text-white"
                      >
                        {[8, 12, 16, 20].map((n) => <option key={n} value={n}>{n} min</option>)}
                      </select>
                    </label>
                    <button
                      type="button"
                      aria-label="Create co-op room"
                      onClick={createRoom}
                      className="plate-sm bg-emerald-700 px-4 py-2.5 text-[13px] font-extrabold text-white"
                    >
                      CREATE ROOM
                    </button>
                    <input
                      {...FIELDS.joinRoom.code}
                      aria-label="Room code to join"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 8))}
                      placeholder="CODE"
                      className="w-24 bg-white/10 px-3 py-2.5 text-center font-mono text-base font-bold tracking-[0.2em] text-white placeholder:text-[var(--dim)]"
                    />
                    <button
                      type="button"
                      aria-label="Join co-op room by code"
                      onClick={joinRoom}
                      className="plate-sm bg-sky-700 px-4 py-2.5 text-[13px] font-extrabold text-white"
                    >
                      JOIN ROOM
                    </button>
                  </div>
                ) : (
                  <div className="mt-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] font-semibold text-[var(--dim)]">ROOM CODE</span>
                      <span className="bg-black/60 px-3 py-1 font-mono text-2xl font-extrabold tracking-[0.3em] text-amber-300">
                        {roomCode}
                      </span>
                      <span className="text-[12px] text-[var(--dim)]">
                        Share the code — friends join from their own device.
                        {room?.data?.state === "running" ? " Shift is live!" : " Waiting in lobby."}
                      </span>
                      <button
                        type="button"
                        aria-label="Leave room"
                        onClick={() => { setRoomCode(""); setStarted(false); }}
                        className="bg-white/8 px-2.5 py-1.5 text-[12px] font-bold text-white"
                      >
                        Leave
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(room?.data?.players ?? []).map((p) => (
                        <span
                          key={p.playerId}
                          className={`px-2.5 py-1.5 text-[12px] font-semibold ${p.active ? "bg-white/10 text-white" : "bg-white/5 text-[var(--dim)]"}`}
                        >
                          {p.isHost ? "👑 " : ""}{p.name} · {p.character} · {p.role}
                          {p.ready ? " ✓ ready" : " …"}
                          {p.playerId === myPlayerId ? " (you)" : ""}
                        </span>
                      ))}
                      {!room?.data?.players.some((p) => p.role === "hostler" && p.active) && (
                        <span className="bg-white/5 px-2.5 py-1.5 text-[12px] font-semibold text-[var(--dim)]">
                          David (AI) · hostler — fills in until a human takes it
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        aria-label={ready ? "Not ready" : "Ready up"}
                        onClick={() => {
                          const next = !ready;
                          setReady(next);
                          pushLobby(character, role, vest, next);
                        }}
                        className={`px-3 py-2 text-[12px] font-extrabold ${ready ? "bg-emerald-700 text-white" : "bg-white/10 text-white"}`}
                      >
                        {ready ? "✓ READY" : "READY UP"}
                      </button>
                      {isHost && room?.data?.state !== "running" && (
                        <button
                          type="button"
                          aria-label="Host: start team shift"
                          onClick={hostStart}
                          className="plate-sm bg-[#ff6200] px-4 py-2 text-[13px] font-extrabold text-white"
                        >
                          HOST: START TEAM SHIFT ▸
                        </button>
                      )}
                      {!isHost && room?.data?.state !== "running" && (
                        <span className="self-center text-[12px] text-[var(--dim)]">
                          Waiting for the host to start…
                        </span>
                      )}
                    </div>
                  </div>
                )}
                {roomError && (
                  <p role="alert" className="mt-1.5 text-[12px] font-semibold text-red-300">
                    {roomError}
                  </p>
                )}
              </div>

              <div className="mt-3">
                <div className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  KEYBINDS — TAP ONE, THEN PRESS A KEY
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {BIND_LABELS.map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      aria-label={`Rebind ${label}, currently ${binds[key].toUpperCase()}`}
                      onClick={() => setBindingKey(key)}
                      className={`px-2.5 py-2 text-[12px] font-semibold ${
                        bindingKey === key
                          ? "bg-[#ff6200] text-white"
                          : "bg-white/8 text-white"
                      }`}
                    >
                      {label}{" "}
                      {bindingKey === key
                        ? <span className="ml-1 font-bold">press a key…</span>
                        : <Keycap k={binds[key].toUpperCase()} />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  BRENDON'S VOICE
                </span>
                <button
                  type="button"
                  aria-label={voiceOn ? "Turn Brendon's voice off" : "Turn Brendon's voice on"}
                  onClick={toggleVoice}
                  className={`px-2.5 py-2 text-[12px] font-bold ${voiceOn ? "bg-emerald-900/70 text-emerald-100" : "bg-white/8 text-white"}`}
                >
                  {voiceOn ? "🔊 ON" : "🔇 OFF"}
                </button>
                <label className="flex items-center gap-2 text-[12px] font-semibold text-[var(--dim)]">
                  Volume
                  <input
                    type="range"
                    aria-label="Brendon's voice volume"
                    min={0}
                    max={100}
                    value={Math.round(voiceVol * 100)}
                    disabled={!voiceOn}
                    onChange={(e) => changeVoiceVol(Number(e.target.value) / 100)}
                    className="w-28 accent-[#ff6200] disabled:opacity-40"
                  />
                </label>
                <button
                  type="button"
                  aria-label="Test Brendon's voice"
                  onClick={() => testVoice("voiceTest-0", "Brendon")}
                  className="plate-sm bg-[#ff6200] px-3 py-2 text-[12px] font-bold text-white"
                >
                  ▶ TEST BRENDON'S VOICE
                </button>
                <span className="text-[12px] text-[var(--dim)]">
                  {voiceOn
                    ? "New AI voiceover — younger, wiry, barking orders. Banner shows either way."
                    : "Silent. His banner still shows."}
                </span>
                <span role="status" className="w-full text-[12px] font-semibold text-emerald-300">
                  {voiceStatus}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  OSHA WARNINGS
                </span>
                <button
                  type="button"
                  aria-label={osha ? "Turn OSHA warnings off" : "Turn OSHA warnings on"}
                  onClick={() => {
                    const next = !osha;
                    setOsha(next);
                    try {
                      localStorage.setItem("forklift-osha", next ? "on" : "off");
                    } catch { /* noop */ }
                    gameRef.current?.setOsha(next);
                  }}
                  className={`px-2.5 py-2 text-[12px] font-bold ${osha ? "bg-emerald-900/70 text-emerald-100" : "bg-[#ff6200] text-white"}`}
                >
                  {osha ? "✓ ON" : "OFF — JUST LOAD"}
                </button>
                <span className="text-[12px] text-[var(--dim)]">
                  ON: Brendon barks violations and safety points count.
                  OFF: no warnings, no penalties — straight freight
                  loading against the cutoff clock. Tip a coworker's
                  lift either way; it resets in 5 seconds.
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  AUTO FIRST-PERSON
                </span>
                <button
                  type="button"
                  aria-label={autoFp ? "Turn auto first-person camera off" : "Turn auto first-person camera on"}
                  onClick={() => {
                    const next = !autoFp;
                    setAutoFp(next);
                    try {
                      localStorage.setItem("forklift-auto-fp", next ? "on" : "off");
                    } catch { /* noop */ }
                    gameRef.current?.setAutoFirstPerson(next);
                  }}
                  className={`px-2.5 py-2 text-[12px] font-bold ${autoFp ? "bg-emerald-900/70 text-emerald-100" : "bg-white/8 text-white"}`}
                >
                  {autoFp ? "✓ ON" : "OFF"}
                </button>
                <span className="text-[12px] text-[var(--dim)]">
                  Lining up on freight swaps to the operator view as you
                  approach — both fork tips and both skid openings framed,
                  mast ghosted. Once the skid is on your forks the camera
                  is free again. C or drag overrides.
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  GHOST MAST
                </span>
                <button
                  type="button"
                  aria-label={mastGhost ? "Turn ghost mast off" : "Turn ghost mast on"}
                  onClick={() => {
                    const next = !mastGhost;
                    setMastGhost(next);
                    try {
                      localStorage.setItem("forklift-mast-ghost", next ? "on" : "off");
                    } catch { /* noop */ }
                    gameRef.current?.setMastGhost(next);
                  }}
                  className={`px-2.5 py-2 text-[12px] font-bold ${mastGhost ? "bg-emerald-900/70 text-emerald-100" : "bg-white/8 text-white"}`}
                >
                  {mastGhost ? "✓ ON" : "OFF"}
                </button>
                <span className="text-[12px] text-[var(--dim)]">
                  In operator view the mast, carriage and backrest go
                  slightly transparent so you can see fork tips and skid
                  openings. Other cameras keep a solid mast.
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  FORK-ENTRY HIGHLIGHTS
                </span>
                <button
                  type="button"
                  aria-label={forkHl ? "Turn fork-entry highlights off" : "Turn fork-entry highlights on"}
                  onClick={() => {
                    const next = !forkHl;
                    setForkHl(next);
                    try {
                      localStorage.setItem("forklift-fork-highlights", next ? "on" : "off");
                    } catch { /* noop */ }
                    gameRef.current?.setForkHighlights(next);
                  }}
                  className={`px-2.5 py-2 text-[12px] font-bold ${forkHl ? "bg-emerald-900/70 text-emerald-100" : "bg-white/8 text-white"}`}
                >
                  {forkHl ? "✓ ON" : "OFF"}
                </button>
                <span className="text-[12px] text-[var(--dim)]">
                  Glowing frames around the skid fork openings you're
                  lining up on — amber while you're off, green when both
                  blades will go straight in.
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  REVERSE LOOK-BACK
                </span>
                <button
                  type="button"
                  aria-label={reverseLook ? "Turn reverse look-back off" : "Turn reverse look-back on"}
                  onClick={() => {
                    const next = !reverseLook;
                    setReverseLook(next);
                    try {
                      localStorage.setItem("forklift-reverse-look", next ? "on" : "off");
                    } catch { /* noop */ }
                    gameRef.current?.setReverseLook(next);
                  }}
                  className={`px-2.5 py-2 text-[12px] font-bold ${reverseLook ? "bg-emerald-900/70 text-emerald-100" : "bg-white/8 text-white"}`}
                >
                  {reverseLook ? "✓ ON" : "OFF"}
                </button>
                <span className="text-[12px] text-[var(--dim)]">
                  Reversing swings the camera behind the lift, panning
                  left-right like you're checking around you, and you
                  twist in the seat to look back. Drag or arrows override.
                </span>
              </div>

              <div className="mt-3">
                <div className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                  CONTROLS — ACTION NEXT TO ITS KEY
                </div>
                <div className="mt-1.5 bg-white/5 px-2.5 py-2">
                  <ControlsList binds={binds} />
                </div>
                <p className="mt-1.5 text-[12px] text-[var(--dim)]">
                  On screen prompts always show the key to press, like
                  “Press <Keycap k={binds.mount.toUpperCase()} /> to get off the lift” and
                  “<Keycap k="SPACE" /> Grab decking bars”. Space is interact
                  (dock lock, bars, board, hazmat straps) — braking/reverse
                  is <Keycap k="S" />. Touch buttons are labelled with the
                  action name and key too. Rebind lift/tilt/get-off above
                  and every label updates live.
                </p>
              </div>

              {(shift.data?.scores.length ?? 0) > 0 && (
                <div className="mt-2.5 border-t border-white/10 pt-2">
                  <div className="font-cond text-xs font-bold tracking-[0.2em] text-[var(--dim)]">
                    RECENT SHIFT REPORTS
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px]">
                    {shift.data?.scores.slice(0, 4).map((s, i) => (
                      <span key={i} className="text-[var(--dim)]">
                        <b className="text-white">{s.name}</b> · {s.loads} loads · safety {s.safety} ·{" "}
                        <b className="text-amber-300">{s.grade}</b>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---------- end of shift report ---------- */}
      {phase === "ended" && hud && (
        <div className="pb-safe absolute inset-x-0 bottom-0 z-30 flex justify-center px-2 pb-2 sm:px-4 sm:pb-4">
          <div className="plate w-full max-w-2xl bg-[#14161c]/94 shadow-[0_18px_50px_rgba(0,0,0,0.65)] backdrop-blur-md">
            <div className={`h-1.5 ${hud.ended === "goal" ? "bg-emerald-500" : hud.ended === "incident" ? "bg-red-600" : "bg-amber-400"}`} />
            <div className="px-4 py-3 sm:px-6 sm:py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-cond text-4xl leading-none font-extrabold tracking-wide text-white">
                    {hud.ended === "goal"
                      ? "CUTOFF MADE ✓"
                      : hud.ended === "incident"
                        ? "INCIDENT REPORT"
                        : "CUTOFF MISSED"}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    {hud.ended === "goal"
                      ? "Every trailer loaded and sealed. Brendon almost smiled."
                      : hud.ended === "incident"
                        ? "The truck tipped. Safety stand-down, paperwork, and a long talk with Brendon."
                        : "Trailers pulled short. The freight — and Brendon — will remember this."}
                  </p>
                </div>
                <div className="plate-sm shrink-0 bg-[#4d148c] px-4 py-2 text-center">
                  <div className="font-cond text-[11px] font-bold tracking-[0.2em] text-orange-300">
                    GRADE
                  </div>
                  <div className="font-cond text-5xl leading-none font-extrabold text-white">
                    {gradeFor(hud, goalMet)}
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5 text-center sm:grid-cols-9">
                {[
                  ["Your loads", String(hud.myLoads)],
                  ["Team loads", `${teamLoads}/${goal}`],
                  ["Unloaded", String(hud.unloaded)],
                  ["Sorted", String(hud.sorted)],
                  ["Safety", String(hud.safety)],
                  ["Violations", String(hud.violations)],
                  ["Damage", `${hud.damage}%`],
                  ["Brendon hits", String(hud.supHits)],
                  ["Hazmat secured", String(hud.hazmatSecured)],
                  ["Score", String(hud.score)],
                ].map(([label, value]) => (
                  <div key={label} className="bg-white/8 px-2 py-2">
                    <div className="font-cond tnum text-2xl leading-none font-bold text-white">{value}</div>
                    <div className="mt-0.5 text-[11px] font-semibold tracking-wide text-[var(--dim)] uppercase">
                      {label}
                    </div>
                  </div>
                ))}
              </div>
              {(() => {
                const ps = (room.data?.players ?? []).filter((p) => p.active);
                const mine = {
                  name: displayName, loads: hud.myLoads,
                  flips: hud.stats.flips, decks: hud.stats.decks,
                  straps: hud.stats.straps, scans: hud.stats.scans,
                  hostlerMoves: hud.stats.hostlerMoves,
                  brendonHits: hud.supHits, safety: hud.safety,
                };
                const all = ps.length > 0 ? ps : [mine];
                const top = (k: keyof typeof mine) =>
                  [...all].sort((a, b) => Number(b[k]) - Number(a[k]))[0];
                const awards: Array<[string, string]> = [
                  ["🚜 Fastest Forks", `${top("loads")?.name} · ${top("loads")?.loads} loads`],
                  ["🤸 Most Pallets Flipped", `${top("flips")?.name} · ${top("flips")?.flips}`],
                  ["💥 Brendon Bumper", `${top("brendonHits")?.name} · ${top("brendonHits")?.brendonHits} hits`],
                  ["🦺 Safety Saint", `${top("safety")?.name} · ${top("safety")?.safety}`],
                  ["🪵 Deck Builder", `${top("decks")?.name} · ${top("decks")?.decks} decks`],
                  ["◆ Hazmat Hero", `${top("straps")?.name} · ${top("straps")?.straps} strapped`],
                  ["🛻 Hostler Hero", `${top("hostlerMoves")?.name} · ${top("hostlerMoves")?.hostlerMoves} moves`],
                ];
                return (
                  <div className="mt-3">
                    <div className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                      END-OF-SHIFT AWARDS
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {awards.map(([label, value]) => (
                        <span key={label} className="bg-white/8 px-2.5 py-1.5 text-[12px] font-semibold text-white">
                          {label}: <b className="text-amber-300">{value}</b>
                        </span>
                      ))}
                    </div>
                    {ps.length > 0 && (
                      <div className="mt-1.5 text-[12px] text-[var(--dim)]">
                        Team: {ps.map((p) => `${p.name} (${p.role}) ${p.loads} loads · safety ${p.safety}`).join(" · ")}
                      </div>
                    )}
                  </div>
                );
              })()}
              <button
                type="button"
                aria-label="Work another shift"
                onClick={() => {
                  setInspection([true, true, true, true]);
                  startShift();
                }}
                className="plate-sm mt-3 w-full bg-[#ff6200] px-5 py-3"
              >
                <span className="font-cond text-2xl font-extrabold tracking-wide text-white">
                  WORK ANOTHER SHIFT ▸
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Gauges({ hud }: { hud: HudState }) {
  const overLimit = hud.speedMph > 7.4;
  return (
    <div className="plate-sm bg-black/70 px-3 py-1.5 backdrop-blur-sm">
      <div className="flex items-baseline gap-3">
        <span className="font-cond tnum text-2xl leading-none font-bold text-white">
          {hud.speedMph.toFixed(0)}
          <span className="ml-0.5 text-[11px] font-semibold text-[var(--dim)]">MPH</span>
        </span>
        <span className="font-cond tnum text-lg leading-none font-semibold text-amber-200">
          {hud.forkInches.toFixed(0)}″
          <span className="ml-0.5 text-[10px] font-semibold text-[var(--dim)]">FORK</span>
        </span>
        <span className="font-cond tnum text-lg leading-none font-semibold text-sky-200">
          {hud.tiltDeg >= 0 ? "+" : ""}{hud.tiltDeg.toFixed(0)}°
          <span className="ml-0.5 text-[10px] font-semibold text-[var(--dim)]">TILT</span>
        </span>
        <span className="font-cond tnum text-lg leading-none font-semibold text-emerald-200">
          {hud.sideShiftInches >= 0 ? "+" : ""}{hud.sideShiftInches.toFixed(1)}″
          <span className="ml-0.5 text-[10px] font-semibold text-[var(--dim)]">SHIFT</span>
        </span>
      </div>
      <div className="mt-1 h-1.5 w-full bg-white/15">
        <div
          className={`h-full ${overLimit ? "bg-amber-400" : "bg-emerald-400"}`}
          style={{ width: `${Math.min(100, (hud.speedMph / 8) * 100)}%` }}
        />
      </div>
      <div className="mt-0.5 flex justify-between text-[9px] font-bold tracking-wider text-[var(--dim)]">
        <span>0</span>
        <span className="text-amber-300">GOVERNED 8</span>
        <span>8</span>
      </div>
    </div>
  );
}

function HoldButton({
  label, onHold, children, small, tall, accent,
}: {
  label: string;
  onHold: (held: boolean) => void;
  children: ReactNode;
  small?: boolean;
  tall?: boolean;
  accent?: boolean;
}) {
  const size = tall
    ? "h-[76px] w-16 text-2xl"
    : small
      ? "h-[52px] w-14 text-xl"
      : "h-16 w-16 text-2xl";
  return (
    <button
      type="button"
      aria-label={label}
      className={`plate-sm ${size} backdrop-blur-sm ${
        accent
          ? "bg-[#ff6200]/85 text-white active:bg-[#ff6200]"
          : "bg-black/70 text-white active:bg-white/30"
      }`}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        onHold(true);
      }}
      onPointerUp={() => onHold(false)}
      onPointerCancel={() => onHold(false)}
      onPointerLeave={() => onHold(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}
