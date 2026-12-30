import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSpaceViewer } from "@hatch/space-sdk/client";
import { api } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import {
  Game, ACCESSORY_SETS, AIRCRAFT_INFO, AIRCRAFT_ORDER, CUSTOM_COLORS,
  DEFAULT_BINDS, DEFAULT_CUSTOMIZATION, DEFAULT_HOTAS,
  FANCY_LIFT, LIFT_COLORS, RADIO_STATIONS, migrateHotas,
  type AircraftKind, type CustomVehicle, type Customization,
  type GraphicsMode, type HotasSettings, type HudState, type Keybinds,
} from "./game/engine";

// Build stamp shown at the top of Settings so David can tell
// exactly which build is live. The standalone/Render build injects
// "<date> · <short commit>" via a Bun define (standalone/build.mjs),
// so the live site always names the deployed push; the Muse build
// falls back to the hand-bumped date below. Bump BUILD_VERSION on
// every edit.
declare const __FREIGHTLIFE_BUILD__: string | undefined;
const BUILD_VERSION = "v44";
const BUILD_STAMP =
  typeof __FREIGHTLIFE_BUILD__ === "string" && __FREIGHTLIFE_BUILD__
    ? `${__FREIGHTLIFE_BUILD__} · ${BUILD_VERSION}`
    : `2026-12-29 · ${BUILD_VERSION}`;

const AIRCRAFT_BUTTONS: Array<{
  id: AircraftKind; label: string; bg: string; blurb: string;
}> = [
  { id: "quad", label: "🛸 RC DRONE", bg: "bg-[#0e7490]",
    blurb: "stable survey drone, Y for acro flips" },
  { id: "heli", label: "🚁 LITTLE BIRD", bg: "bg-[#9a3412]",
    blurb: "agile, WARDOGS feel" },
  { id: "bubble", label: "🫧 DG BUBBLE", bg: "bg-[#b91c1c]",
    blurb: "light + floaty glass bubble" },
  { id: "huey", label: "🚁 UH-1Y VENOM", bg: "bg-[#3f4a3a]",
    blurb: "heavy — slow rates, big inertia" },
  { id: "plane", label: "✈ TINY PLANE", bg: "bg-[#6d28d9]",
    blurb: "tiny trainer, throttle is speed" },
];
/** Garage stage (David): every ride, one fancy customize screen —
 *  vehicle big and centred on stage, controls in a side panel. */
const GARAGE_VEHICLES: Array<{
  id: CustomVehicle; label: string; blurb: string;
}> = [
  { id: "lift", label: "🏭 Forklift", blurb: "your dock ride" },
  { id: "quad", label: "🛸 Drone", blurb: "survey quad" },
  { id: "heli", label: "🚁 Little Bird", blurb: "agile scout" },
  { id: "bubble", label: "🫧 DG Bubble", blurb: "glass-nose floater" },
  { id: "huey", label: "🚁 UH-1Y", blurb: "heavy Venom" },
  { id: "plane", label: "✈ Tiny Plane", blurb: "tiny trainer" },
];
/** One-tap looks: paint combo + accessory set, applied live. */
const GARAGE_LOOKS: Array<{
  name: string; body: number; accent: number; allAccessories?: boolean;
}> = [
  { name: "🏭 Stock Dock", body: 0xe85d04, accent: 0xff6200 },
  { name: "🟣 Royal Freight", body: 0x4d148c, accent: 0xff6200 },
  { name: "🌑 Midnight", body: 0x171a20, accent: 0xb8bec8 },
  { name: "🦺 Hi-Vis Hero", body: 0xf5c518, accent: 0x171a20 },
  { name: "🌸 Bubblegum", body: 0xec4899, accent: 0xf2f0ea },
  { name: "🪖 Olive Ops", body: 0x4c5548, accent: 0xf5c518 },
  { name: "🌊 Lagoon", body: 0x0e7490, accent: 0xf2f0ea },
  { name: "🔥 Full Send", body: 0xc0272d, accent: 0xf5c518, allAccessories: true },
];
const isHeliAircraft = (a: AircraftKind) =>
  a === "heli" || a === "bubble" || a === "huey";

const GRAPHICS_OPTIONS: Array<{
  id: GraphicsMode; label: string; blurb: string;
}> = [
  { id: "auto", label: "Auto", blurb: "holds smooth frames" },
  { id: "ultra", label: "Ultra", blurb: "GTAO + bloom, 1440p" },
  { id: "high", label: "High", blurb: "GTAO + bloom, 1080p" },
  { id: "medium", label: "Medium", blurb: "bloom, 900p" },
  { id: "low", label: "Low", blurb: "weak GPUs" },
];
// Brendon has one voice: sample #1, the one David chose in chat
// ("perfect for him") — test clip is that exact recording, every
// bark plays at rate 1 through a gentle chain, no style picker.
const isGraphicsMode = (v: unknown): v is GraphicsMode =>
  v === "auto" || v === "ultra" || v === "high" ||
  v === "medium" || v === "low";

const FIELDS = actionFields<typeof Actions>();
import { BARK_CLIPS } from "./game/barks";
import menuSongUrl from "./assets/freight-life-menu.mp3";

const BIND_LABELS: Array<{ key: keyof Keybinds; label: string }> = [
  { key: "liftUp", label: "Lift forks" },
  { key: "liftDown", label: "Lower forks" },
  { key: "tiltBack", label: "Tilt back" },
  { key: "tiltFwd", label: "Tilt forward" },
  { key: "sideLeft", label: "Side shift left" },
  { key: "sideRight", label: "Side shift right" },
  { key: "mount", label: "Get on / off lift" },
  { key: "engine", label: "Heli engine on/off (autorotate)" },
  { key: "resetCraft", label: "Reset aircraft (damage/stuck)" },
];

function sanitizeBinds(partial: Partial<Keybinds>): Keybinds {
  // SPACE/ENTER are interact — a saved bind on space kills the
  // spacebar everywhere (David), so it always falls back
  const out = { ...DEFAULT_BINDS, ...partial };
  (Object.keys(out) as Array<keyof Keybinds>).forEach((key) => {
    if (out[key] === " " || out[key] === "enter" || !out[key]) {
      out[key] = DEFAULT_BINDS[key];
    }
  });
  return out;
}

function loadBinds(): Keybinds {
  try {
    const raw = localStorage.getItem("forklift-keybinds");
    if (raw) return sanitizeBinds(JSON.parse(raw) as Partial<Keybinds>);
  } catch { /* fresh binds */ }
  return { ...DEFAULT_BINDS };
}

const GOAL_FALLBACK = 14;

// ---- player log (who plays / played recently) ----
type LogActivity =
  | "menu" | "dock" | "hostler" | "rc"
  | "coop-lobby" | "coop-dock" | "coop-hostler" | "coop-rc" | "finished";

const ACTIVITY_LABEL: Record<string, string> = {
  menu: "in the menu",
  dock: "on a dock shift",
  hostler: "hostling the yard",
  "coop-lobby": "in a co-op lobby",
  "coop-dock": "co-op dock shift",
  "coop-hostler": "co-op hostler",
  rc: "RC flying",
  "coop-rc": "co-op RC flying 🛸",
  finished: "just finished a shift",
};

function characterName(id: string): string {
  if (!id) return "";
  if (id === "brock") return "Driver Brock";
  if (id === "jeremy") return "Driver Jeremy";
  return id[0]?.toUpperCase() + id.slice(1);
}

/** Stable per-device id for the player log, so the same person is one
 *  row across visits (the session clientId changes every page load). */
function loadLogId(): string {
  try {
    const saved = localStorage.getItem("forklift-player-id");
    if (saved) return saved;
    const fresh =
      `op-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    localStorage.setItem("forklift-player-id", fresh);
    return fresh;
  } catch {
    return `op-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function agoLabel(thenMs: number, nowMs: number): string {
  const s = Math.max(0, Math.floor((nowMs - thenMs) / 1000));
  if (s < 45) return "now";
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(thenMs).toLocaleDateString(undefined, {
    month: "short", day: "numeric",
  });
}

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
    <span className="inline-flex max-w-full flex-wrap items-center gap-1">
      {keys.map((k) => <Keycap key={k} k={k} />)}
      <span className="text-[11px] font-semibold text-white/90">{label}</span>
    </span>
  );
}

/** Every action with its current key right next to it. Remappable binds
 *  come from live state, so rebinding updates this bar immediately. */
function ControlsList({ binds, compact, fancy }: {
  binds: Keybinds; compact?: boolean; fancy?: boolean;
}) {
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
      <ControlItem keys={["RMB", "WHEEL"]} label="Drag: look around / orbit camera · hold right + wheel: tilt" />
      <ControlItem keys={[up(binds.sideLeft)]} label="Side shift left" />
      <ControlItem keys={[up(binds.sideRight)]} label="Side shift right" />
      <ControlItem keys={[up(binds.mount)]} label="Get off / on lift" />
      <ControlItem keys={["SPACE"]} label="Interact: dock lock / deck bars / board / strap hazmat" />
      <ControlItem keys={["H"]} label="Horn" />
      <ControlItem keys={["N"]} label="Deploy / recall aircraft (works in co-op too)" />
      <ControlItem keys={["M"]} label="Swap aircraft: drone → Little Bird → DG Bubble → UH-1Y → tiny plane" />
      <ControlItem keys={[up(binds.engine)]} label="Heli engine on/off — off = autorotation glide on collective" />
      <ControlItem keys={[up(binds.resetCraft)]} label="Reset aircraft — repaired + upright at spawn (damage/stuck)" />
      <ControlItem keys={["Y"]} label="Drone acro flips ↔ stable (helis fly WARDOGS-style)" />
      <ControlItem keys={["Q", "E"]} label="Aircraft yaw (pedals)" />
      <ControlItem keys={["R", "F"]} label="Aircraft climb / descend" />
      <ControlItem keys={["C"]} label="Camera — in a heli: cockpit seat ↔ chase (drag = look around)" />
      <ControlItem keys={["Tab"]} label="Spectate a teammate (flyers first) — Tab again for next / back to you, drag orbits, wheel zooms" />
      <ControlItem keys={["←", "→", "↑", "↓"]} label="Arrows: camera orbit / height" />
      <ControlItem keys={["V"]} label="Reset camera" />
      <ControlItem keys={["B"]} label="Seatbelt" />
      <ControlItem keys={["SHIFT"]} label="Fast hydraulics (hold + lift/lower) · hurry on foot" />
      {fancy && (
        <ControlItem keys={["SHIFT"]} label="Admin lift: drift + boost" />
      )}
      <ControlItem keys={["SPACE"]} label="Hostler: couple / glad hands / uncouple" />
      <ControlItem keys={[up(binds.mount)]} label="Hostler: get out / in cab" />
      <span className="text-[11px] font-semibold text-white/70">
        Mouse always controls the camera on the lift: drag = look/orbit · wheel = zoom · hold LMB/RMB + wheel = lift / tilt
      </span>
    </div>
  );
}

/** One compact settings row: label + one-line why + ON/OFF switch. */
function SettingToggle({
  label, desc, on, onToggle,
}: {
  label: string; desc: string; on: boolean; onToggle: () => void;
}) {
  return (
    <div className="flex items-center gap-3 bg-white/5 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-bold text-white">{label}</div>
        <div className="text-[11.5px] leading-snug text-[var(--dim)]">{desc}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={`${label}: ${on ? "on" : "off"}`}
        onClick={onToggle}
        className={`plate-sm shrink-0 px-3 py-1.5 text-[12px] font-extrabold ${
          on ? "bg-emerald-800 text-emerald-100" : "bg-white/10 text-white/70"
        }`}
      >
        {on ? "✓ ON" : "OFF"}
      </button>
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

/** Live HOTAS/gamepad axis bars for the settings section: wiggle
 *  the stick/throttle and watch which device + axis moves, then
 *  set the mapping below. Deadzone band shaded in the middle. */
/** Always-visible HOTAS status in the menu, so detection (or the
 *  lack of it) is obvious without opening Settings. */
function HotasChip({ onOpen }: { onOpen: () => void }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((v) => v + 1), 800);
    const bump = () => setTick((v) => v + 1);
    window.addEventListener("gamepadconnected", bump);
    window.addEventListener("gamepaddisconnected", bump);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("gamepadconnected", bump);
      window.removeEventListener("gamepaddisconnected", bump);
    };
  }, []);
  const pads = readPads();
  return (
    <button
      type="button"
      aria-label="HOTAS status — open HOTAS settings"
      onClick={onOpen}
      className={`plate-sm mt-2 w-full px-3 py-2 text-left text-[12px] font-bold ${
        pads.length
          ? "bg-emerald-600/80 text-white"
          : "bg-white/10 text-amber-200"
      }`}
    >
      {pads.length
        ? `🎮 HOTAS detected: ${pads.map((g) =>
            g.id.replace(/\s*\(.*\)\s*/g, "").slice(0, 26)).join(" + ")} — tap to tune/bind`
        : "🎮 No HOTAS detected — click here, then press a button on the stick + throttle"}
    </button>
  );
}

function readPads(): Gamepad[] {
  try {
    return (navigator.getGamepads?.() ?? [])
      .filter((g): g is Gamepad => !!g && g.connected);
  } catch { return []; }
}

/** Live HOTAS detection: device list, axis bars, button state, and
 *  diagnostics so a no-detect is debuggable from a screenshot.
 *  Browsers hide gamepads until a button is pressed on them. */
function HotasMonitor({ deadzone }: { deadzone: number }) {
  const [, setTick] = useState(0);
  const [lastEvent, setLastEvent] = useState("");
  useEffect(() => {
    const id = window.setInterval(() => setTick((v) => v + 1), 60);
    const onConn = (e: GamepadEvent) => {
      setLastEvent(`connected: ${e.gamepad.id.slice(0, 48)}`);
      setTick((v) => v + 1);
    };
    const onGone = (e: GamepadEvent) => {
      setLastEvent(`disconnected: ${e.gamepad.id.slice(0, 48)}`);
      setTick((v) => v + 1);
    };
    window.addEventListener("gamepadconnected", onConn);
    window.addEventListener("gamepaddisconnected", onGone);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("gamepadconnected", onConn);
      window.removeEventListener("gamepaddisconnected", onGone);
    };
  }, []);
  const pads = readPads();
  const apiOk = typeof navigator !== "undefined" &&
    typeof navigator.getGamepads === "function";
  const diag = (
    <div className="mt-1 font-mono text-[10px] text-white/45">
      gamepad API {apiOk ? "available" : "BLOCKED"} · {pads.length}{" "}
      device{pads.length === 1 ? "" : "s"}
      {lastEvent ? ` · last: ${lastEvent}` : ""}
      {window.isSecureContext ? "" : " · NOT a secure context"}
      {" · "}{document.hasFocus() ? "page focused" : "page NOT focused — click it"}
      {" · "}{/Edg\//.test(navigator.userAgent) ? "Edge"
        : /Chrome\//.test(navigator.userAgent) ? "Chrome"
        : /Firefox\//.test(navigator.userAgent) ? "Firefox" : "other browser"}
    </div>
  );
  if (!pads.length) {
    return (
      <div className="bg-black/40 px-3 py-2 text-[12px] font-semibold text-amber-200">
        No HOTAS/gamepad detected yet. Browsers hide controllers
        until you press a button on them — click this page first,
        then press any button on the stick AND the throttle (each
        wakes separately). Still nothing? Try a different USB port
        (direct, no hub) and Chrome/Edge. Keyboard flies too:
        WASD + Q/E yaw + R/F climb.
        {diag}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {pads.map((g, dev) => (
        <div key={dev} className="bg-black/40 px-3 py-2">
          <div className="text-[12px] leading-snug font-bold break-words text-emerald-300">
            🎮 Device {dev}: {g.id.replace(/\s*\(.*\)\s*/g, "")}
            <span className="text-[var(--dim)]">
              {" "}· {g.axes.length} axes · {g.buttons.length} buttons
              {g.mapping ? ` · ${g.mapping}` : ""}
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
            {g.axes.slice(0, 10).map((v, ax) => (
              <div key={ax} className="flex items-center gap-1.5">
                <span className="w-7 shrink-0 font-mono text-[10px] font-bold text-white/70">
                  ax{ax}
                </span>
                <span className="relative h-2.5 min-w-0 flex-1 bg-white/10">
                  <span
                    className="absolute top-0 bottom-0 bg-white/15"
                    style={{
                      left: `${50 - deadzone * 50}%`,
                      width: `${deadzone * 100}%`,
                    }}
                  />
                  <span
                    className="absolute top-0 bottom-0 w-1 bg-[#ff6200]"
                    style={{
                      left: `calc(${((v + 1) / 2) * 100}% - 2px)`,
                    }}
                  />
                </span>
                <span className="tnum w-9 shrink-0 text-right font-mono text-[10px] text-white/70">
                  {v.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
          {g.buttons.some((b) => b.pressed) && (
            <div className="mt-1 text-[11px] font-bold text-amber-300">
              Buttons down: {g.buttons
                .map((b, i) => (b.pressed ? i : -1))
                .filter((i) => i >= 0).join(", ")}
            </div>
          )}
        </div>
      ))}
      {diag}
    </div>
  );
}

function HotasSlider({
  label, value, min, max, step, format, onChange,
}: {
  label: string; value: number; min: number; max: number;
  step: number; format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-[12px] font-semibold text-[var(--dim)]">
      <span className="w-32 shrink-0">{label}</span>
      <input
        type="range"
        aria-label={label}
        min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-w-0 flex-1 accent-[#ff6200]"
      />
      <span className="tnum w-12 shrink-0 text-right text-white">
        {format(value)}
      </span>
    </label>
  );
}

/** WARDOGS-style flight instruments (David): altitude, speed,
 *  vertical speed, compass heading, attitude ball and a
 *  collective/throttle bar with the hover point marked — always
 *  on screen while flying, bottom-right clear of the controls. */
function FlightHud({ drone }: { drone: HudState["drone"] }) {
  const heli = isHeliAircraft(drone.aircraft);
  const collPct = Math.round(drone.collective * 100);
  const vsi = Math.round(drone.vsiFpm / 10) * 10;
  const hdg = Math.round(drone.headingDeg) % 360;
  const cardinal = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
    Math.round(hdg / 45) % 8] ?? "N";
  const sinkWarn = !drone.landed && drone.aglFt < 25 && vsi < -450;
  const cell = (label: string, value: string, unit: string,
    warn = false) => (
    <div className="min-w-0">
      <div className="font-cond text-[9px] font-bold tracking-[0.18em] text-emerald-300/80">
        {label}
      </div>
      <div className={`font-cond tnum text-[22px] leading-none font-extrabold sm:text-[26px] ${warn ? "text-red-400" : "text-white"}`}>
        {value}
        <span className="ml-0.5 text-[10px] font-bold text-emerald-200/70">
          {unit}
        </span>
      </div>
    </div>
  );
  return (
    <div
      aria-label={`Flight instruments: altitude ${Math.round(drone.aglFt)} feet, speed ${Math.round(drone.speedMph)} miles per hour, heading ${hdg} degrees`}
      className="pb-safe pointer-events-none absolute right-2 bottom-4 z-20 sm:right-4 sm:bottom-6"
    >
      <div className="plate-sm flex items-stretch gap-2.5 border border-emerald-300/25 bg-black/70 px-3 py-2 backdrop-blur-sm sm:gap-3.5">
        {/* attitude ball */}
        <div className="flex flex-col items-center gap-1">
          <div className="relative h-14 w-14 overflow-hidden rounded-full border border-emerald-300/40 sm:h-16 sm:w-16">
            <div
              className="absolute inset-[-40%]"
              style={{
                transform: `rotate(${-drone.rollDeg}deg) translateY(${Math.max(-18, Math.min(18, drone.pitchDeg * 0.55))}px)`,
                background:
                  "linear-gradient(to bottom, #1d4ed8 0%, #38bdf8 49%, #f8fafc 50%, #92400e 51%, #451a03 100%)",
              }}
            />
            <div className="absolute top-1/2 left-1/2 h-0.5 w-7 -translate-x-1/2 -translate-y-1/2 bg-amber-300" />
            <div className="absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300" />
          </div>
          <div className="font-cond tnum text-[10px] font-bold text-emerald-200/90">
            {cardinal} {String(hdg).padStart(3, "0")}°
          </div>
        </div>
        <div className="grid grid-cols-2 content-center gap-x-3 gap-y-1.5">
          {cell("ALT AGL", String(Math.round(drone.aglFt)), "FT",
            sinkWarn)}
          {cell("SPEED", String(Math.round(drone.speedMph)), "MPH")}
          {cell("VERT", `${vsi > 0 ? "▲" : vsi < 0 ? "▼" : "•"}${Math.abs(vsi)}`,
            "FPM", sinkWarn)}
          {cell(heli ? "ROTOR" : "PROP",
            drone.aircraft === "quad" ? "—" : String(drone.rotorPct),
            "%", heli && !drone.landed && drone.rotorPct < 70)}
        </div>
        {/* collective / throttle bar with hover marker */}
        <div className="flex flex-col items-center gap-1">
          <div className="font-cond text-[9px] font-bold tracking-[0.18em] text-emerald-300/80">
            {heli ? "COLL" : "THR"}
          </div>
          <div className="relative h-16 w-3.5 flex-1 bg-white/12 sm:h-[4.5rem]">
            <div
              className={`absolute right-0 bottom-0 left-0 ${heli && !drone.engineOn ? "bg-red-500" : "bg-gradient-to-t from-[#ff6200] to-amber-300"}`}
              style={{ height: `${collPct}%` }}
            />
            {drone.hover > 0 && (
              <div
                className="absolute right-[-3px] left-[-3px] h-0.5 bg-emerald-300"
                style={{ bottom: `${drone.hover * 100}%` }}
                title="Hover point"
              />
            )}
          </div>
          <div className="font-cond tnum text-[11px] font-extrabold text-white">
            {collPct}%
          </div>
        </div>
      </div>
      {(drone.landed || (heli && !drone.engineOn) || sinkWarn) && (
        <div className={`plate-sm font-cond mt-1 px-2 py-0.5 text-center text-[11px] font-extrabold tracking-[0.14em] backdrop-blur-sm ${sinkWarn || (heli && !drone.engineOn) ? "bg-red-700/85 text-white" : "bg-emerald-700/80 text-white"}`}>
          {sinkWarn ? "⚠ SINK RATE"
            : heli && !drone.engineOn ? "🪂 AUTOROTATION"
            : drone.aircraft === "plane" ? "🛬 ON GEAR" : "🛬 LANDED"}
        </div>
      )}
    </div>
  );
}

/** Full HOTAS tuning panel — same panel in menu Settings and in
 *  the escape/pause menu (David: change HOTAS settings from the
 *  escape menu). Changes apply live + save automatically. */
function HotasPanel({
  hotas, changeHotas, hotasBind, setHotasBind,
}: {
  hotas: HotasSettings;
  changeHotas: (patch: Partial<HotasSettings>) => void;
  hotasBind: {
    label: string; kind: "axis" | "button";
    devKey: keyof HotasSettings; valKey: keyof HotasSettings;
  } | null;
  setHotasBind: (b: {
    label: string; kind: "axis" | "button";
    devKey: keyof HotasSettings; valKey: keyof HotasSettings;
  } | null) => void;
}) {
  return (
    <div className="bg-white/5 px-3 py-2.5">
      <div className="text-[11.5px] leading-snug text-[var(--dim)]">
        Press <b className="text-white">N</b> in a shift
        to deploy the aircraft over wherever you are;
        N again recalls it. All three helis fly
        WARDOGS-style: the cyclic commands a lean —
        push to lean and go that way, centre the
        stick and she levels herself, bank into a
        turn and the nose follows (Q/E pedals sharpen
        it). Collective is a position that stays put —
        bottom is idle, hover is mid-travel, top is
        full power. Altitude, speed, vertical speed,
        heading and collective stay on screen while
        you fly. Little Bird is agile, the DG
        Bubble is light and floaty, the UH-1Y is
        HEAVY with slow rates and big inertia. Kill
        the engine (K, remappable) and she
        autorotates: lower collective to keep rotor
        speed, glide down, flare + pull collective
        at the bottom to cushion. The tiny plane
        flies like a plane — throttle is speed, bank
        to turn, land on any strip. C sits you in
        the cockpit (drag to look around). On keys:
        SHIFT/CTRL collective/throttle, W/S + A/D
        cyclic, Q/E pedals. Tune it here — changes
        apply live and every setting saves
        automatically, so it's the same when you
        come back.
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3"
        role="group" aria-label="Aircraft">
        {AIRCRAFT_BUTTONS.map(({ id, label, blurb }) => (
          <button
            key={id}
            type="button"
            aria-pressed={hotas.aircraft === id}
            aria-label={`Aircraft: ${label} — ${blurb}`}
            onClick={() => changeHotas({ aircraft: id })}
            className={`plate-sm px-2 py-2 text-left text-[12px] font-extrabold ${
              hotas.aircraft === id
                ? "bg-[#ff6200] text-white"
                : "bg-white/10 text-white/70"
            }`}
          >
            {label}
            <span className="block text-[10px] font-semibold opacity-80">
              {blurb}
            </span>
          </button>
        ))}
      </div>
      <div className="mt-2.5">
        <HotasMonitor deadzone={hotas.deadzone} />
      </div>
      <div className="mt-2.5 space-y-1.5">
        <HotasSlider
          label="Stick sensitivity"
          value={hotas.sensitivity} min={0.3} max={2} step={0.05}
          format={(v) => v.toFixed(2)}
          onChange={(v) => changeHotas({ sensitivity: v })}
        />
        <HotasSlider
          label="Yaw sensitivity"
          value={hotas.yawSensitivity} min={0.3} max={2} step={0.05}
          format={(v) => v.toFixed(2)}
          onChange={(v) => changeHotas({ yawSensitivity: v })}
        />
        <HotasSlider
          label="Throttle sensitivity"
          value={hotas.throttleSensitivity} min={0.3} max={2} step={0.05}
          format={(v) => v.toFixed(2)}
          onChange={(v) => changeHotas({ throttleSensitivity: v })}
        />
        <HotasSlider
          label="Deadzone"
          value={hotas.deadzone} min={0} max={0.3} step={0.01}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => changeHotas({ deadzone: v })}
        />
        <HotasSlider
          label="Expo (soft centre)"
          value={hotas.expo} min={0} max={1} step={0.05}
          format={(v) => v.toFixed(2)}
          onChange={(v) => changeHotas({ expo: v })}
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {([
          ["invertPitch", "Invert pitch"],
          ["invertRoll", "Invert roll"],
          ["invertYaw", "Invert yaw"],
          ["invertThrottle", "Invert throttle"],
          ["acro", "🤸 Drone acro flips"],
          ["cockpit", "🪟 Start in cockpit (helis)"],
        ] as Array<[keyof HotasSettings, string]>).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={hotas[key] === true}
            aria-label={label}
            onClick={() => changeHotas({
              [key]: !(hotas[key] === true),
            } as Partial<HotasSettings>)}
            className={`plate-sm px-2 py-1.5 text-[11px] font-extrabold ${
              hotas[key] === true
                ? "bg-[#4d148c] text-white"
                : "bg-white/10 text-white/70"
            }`}
          >
            {label}{hotas[key] === true ? " ✓" : ""}
          </button>
        ))}
        <button
          type="button"
          aria-label="Reset HOTAS settings"
          onClick={() => changeHotas({ ...DEFAULT_HOTAS, aircraft: hotas.aircraft, acro: hotas.acro, cockpit: hotas.cockpit })}
          className="plate-sm bg-white/10 px-2 py-1.5 text-[11px] font-extrabold text-white/70"
        >
          Reset tuning
        </button>
      </div>
      {/* WARDOGS-style flight assists — live toggles, saved */}
      <div className="mt-3 border-t border-white/10 pt-2.5">
        <div className="font-cond text-[12px] font-extrabold tracking-[0.14em] text-emerald-300">
          🛟 FLIGHT ASSISTS — WARDOGS STYLE
        </div>
        <div className="mt-1.5 space-y-1.5">
          {([
            ["assistLevel", "Self-level / lean command",
              "Cyclic leans her, centre levels her. Off = full manual rate control, loops and all"],
            ["assistTurn", "Turn coordination",
              "Bank into a turn and the nose follows on its own"],
            ["assistHover", "Hover / altitude hold",
              "Collective parked at the hover point holds altitude for you"],
            ["assistLanding", "Landing assist",
              "Cushions the sink and levels her flat for touchdown"],
          ] as Array<[keyof HotasSettings, string, string]>).map(
            ([key, label, blurb]) => {
              const on = hotas[key] === true;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${label}: ${on ? "on" : "off"} — ${blurb}`}
                  onClick={() => changeHotas({
                    [key]: !on,
                  } as Partial<HotasSettings>)}
                  className={`plate-sm flex w-full items-center gap-2.5 px-2.5 py-2 text-left ${on ? "bg-emerald-700/70" : "bg-white/8"}`}
                >
                  <span className={`font-cond shrink-0 px-1.5 py-0.5 text-[11px] font-extrabold ${on ? "bg-emerald-300 text-emerald-950" : "bg-white/15 text-white/60"}`}>
                    {on ? "ON" : "OFF"}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-extrabold text-white">
                      {label}
                    </span>
                    <span className="block text-[11px] leading-snug text-white/65">
                      {blurb}
                    </span>
                  </span>
                </button>
              );
            })}
        </div>
      </div>
      <div className="mt-2.5 text-[11px] font-bold text-white/80">
        BIND BY INPUT — TAP BIND, THEN MOVE THE STICK /
        THROTTLE OR PRESS THE BUTTON. AUTO IS FINE FOR
        MOST RIGS. Bind Camera look left/right + up/down
        to a hat switch or spare stick for HOTAS head-look
        in the cockpit (orbit in chase).
      </div>
      <div className="mt-1 space-y-1">
        {([
          ["Pitch (stick fwd/back)", "axis", "pitchDev", "pitchAxis"],
          ["Roll (stick left/right)", "axis", "rollDev", "rollAxis"],
          ["Yaw (twist/pedals)", "axis", "yawDev", "yawAxis"],
          ["Throttle / collective", "axis", "throttleDev", "throttleAxis"],
          ["Boost button", "button", "boostDev", "boostBtn"],
          ["Camera (FPV/chase) button", "button", "camDev", "camBtn"],
          ["Camera look left/right (hat/stick)", "axis", "lookYawDev", "lookYawAxis"],
          ["Camera look up/down (hat/stick)", "axis", "lookPitchDev", "lookPitchAxis"],
        ] as Array<[
          string, "axis" | "button",
          keyof HotasSettings, keyof HotasSettings,
        ]>).map(([label, kind, devKey, valKey]) => {
          const listening =
            hotasBind?.valKey === valKey;
          const bound = Number(hotas[valKey]) >= 0;
          return (
            <div key={label} className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1 text-[12px] leading-tight font-semibold break-words text-[var(--dim)]">
                {label}
              </span>
              <span className="shrink-0 font-mono text-[11px] font-bold text-white/80">
                {listening
                  ? kind === "axis"
                    ? "move it…"
                    : "press it…"
                  : bound
                    ? `dev ${Number(hotas[devKey])} · ${kind} ${Number(hotas[valKey])}`
                    : "auto"}
              </span>
              <button
                type="button"
                aria-label={`Bind ${label} by ${kind === "axis" ? "moving the axis" : "pressing a button"}`}
                aria-pressed={listening}
                onClick={() => setHotasBind(listening
                  ? null
                  : { label, kind, devKey, valKey })}
                className={`plate-sm shrink-0 px-2.5 py-1.5 text-[11px] font-extrabold ${
                  listening
                    ? "bg-[#ff6200] text-white"
                    : "bg-white/10 text-white/80"
                }`}
              >
                {listening ? "CANCEL" : "BIND"}
              </button>
              {bound && !listening && (
                <button
                  type="button"
                  aria-label={`Reset ${label} to auto`}
                  onClick={() => changeHotas({
                    [devKey]: -1, [valKey]: -1,
                  } as Partial<HotasSettings>)}
                  className="plate-sm shrink-0 bg-white/10 px-2 py-1.5 text-[11px] font-extrabold text-white/60"
                >
                  AUTO
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const queryClient = useQueryClient();
  const viewer = useSpaceViewer();
  const [hud, setHud] = useState<HudState | null>(null);
  // One boot screen: DG-Scripts presents FreightLife while it loads.
  const [boot, setBoot] = useState<"loading" | "done">("loading");
  const [loadPct, setLoadPct] = useState(0);
  useEffect(() => {
    if (boot !== "loading") return;
    const iv = setInterval(() => {
      setLoadPct((v) => {
        const next = v + 7 + Math.random() * 11;
        if (next >= 100) {
          clearInterval(iv);
          setTimeout(() => setBoot("done"), 200);
          return 100;
        }
        return next;
      });
    }, 100);
    return () => clearInterval(iv);
  }, [boot]);
  const [name, setName] = useState("");
  const [menuTab, setMenuTab] = useState<
    "play" | "garage" | "coop" | "log" | "settings" | "extras">("play");
  // garage customization (David): lift + every aircraft, saved
  const [customization, setCustomization] = useState<Customization>(() => {
    try {
      const raw = localStorage.getItem("forklift-customization");
      if (raw) {
        return {
          ...structuredClone(DEFAULT_CUSTOMIZATION),
          ...(JSON.parse(raw) as Partial<Customization>),
        };
      }
    } catch { /* stock */ }
    return structuredClone(DEFAULT_CUSTOMIZATION);
  });
  const customizationRef = useRef(customization);
  customizationRef.current = customization;
  const [garageVehicle, setGarageVehicle] =
    useState<CustomVehicle>("lift");
  const [garageCat, setGarageCat] =
    useState<"paint" | "accessories" | "looks">("paint");
  const [garageSpinOn, setGarageSpinOn] = useState(true);
  const changeCustom = (
    vehicle: CustomVehicle,
    patch: Partial<Customization[CustomVehicle]>,
  ) => {
    const next = {
      ...customizationRef.current,
      [vehicle]: { ...customizationRef.current[vehicle], ...patch },
    };
    customizationRef.current = next;
    setCustomization(next);
    try {
      localStorage.setItem("forklift-customization", JSON.stringify(next));
    } catch { /* noop */ }
    gameRef.current?.setCustomization(next);
  };
  // garage preview spins the selected vehicle in the menu scene
  useEffect(() => {
    gameRef.current?.setGaragePreview(
      menuTab === "garage" ? garageVehicle : null);
  }, [menuTab, garageVehicle]);
  const [muted, setMuted] = useState(false);
  // menu song (David's Freight Life track): loops behind the menu,
  // dock radio stays muted until the shift starts
  const menuSongRef = useRef<HTMLAudioElement | null>(null);
  const [musicMuted, setMusicMuted] = useState(() => {
    try { return localStorage.getItem("forklift-menu-music-muted") === "on"; }
    catch { return false; }
  });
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
    "Tap TEST VOICE to hear Brendon.",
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
  const [ghostLift, setGhostLift] = useState(() => {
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
  const [weather, setWeather] = useState<"clear" | "rain" | "snow">(() => {
    try {
      const w = localStorage.getItem("forklift-weather");
      return w === "rain" || w === "snow" ? w : "clear";
    } catch { return "clear"; }
  });
  const [graphics, setGraphics] = useState<GraphicsMode>(() => {
    try {
      const g = localStorage.getItem("forklift-graphics");
      return isGraphicsMode(g) ? g : "auto";
    } catch { return "auto"; }
  });
  const [localTeam, setLocalTeam] = useState(0);
  // co-op room lobby
  const [character, setCharacter] = useState(() => {
    try {
      const c = localStorage.getItem("forklift-character");
      return c && ["david", "noah", "bryant", "marcus", "brendon", "brock", "jeremy"].includes(c)
        ? c : "david";
    } catch { return "david"; }
  });
  // live dock radio (boombox at the center dock stand)
  const [radioStation, setRadioStation] = useState(() => {
    try {
      const s = localStorage.getItem("forklift-radio-station-v5");
      // menu/start station is Paradise Rock (David), 15% volume
      return s && RADIO_STATIONS.some((st) => st.id === s) || s === "off" ? s : "paradise-rock";
    } catch { return "paradise-rock"; }
  });
  const [radioVol, setRadioVol] = useState(() => {
    try {
      const raw = localStorage.getItem("forklift-radio-vol-v4");
      const v = raw === null ? NaN : Number(raw);
      // starts at 15% (David: sounds better) — boombox across the dock
      return Number.isFinite(v) && v >= 0 ? Math.min(1, v) : 0.15;
    } catch { return 0.15; }
  });
  const [role, setRole] = useState("dock");
  const [vest, setVest] = useState(() => {
    try {
      const v = Number(localStorage.getItem("forklift-vest"));
      return Number.isInteger(v) && v >= 0 && v < 6 ? v : 0;
    } catch { return 0; }
  });
  // lift paint (public picker) + the hidden admin troll lift:
  // only the Space owner sees it in Muse; on the standalone
  // deploy it's behind a code (7 taps on the logo, then enter it)
  // and never rendered for anyone else
  const [lift, setLift] = useState(() => {
    try {
      const v = Number(localStorage.getItem("forklift-lift"));
      return Number.isInteger(v) && v >= 0 && v < LIFT_COLORS.length ? v : 0;
    } catch { return 0; }
  });
  // server-issued token from adminUnlock (code checked server-side;
  // the hash never ships in the client)
  const [adminToken, setAdminToken] = useState(() => {
    try { return localStorage.getItem("forklift-admin-token") ?? ""; }
    catch { return ""; }
  });
  // a stored token counts only after the server re-validates it —
  // a forged localStorage value reveals nothing
  const [adminVerified, setAdminVerified] = useState(false);
  const adminCodeOk = adminToken.length > 0 && adminVerified;
  const adminTokenRef = useRef(adminToken);
  adminTokenRef.current = adminToken;
  const isAdmin = adminCodeOk || viewer?.you?.owner === true;
  const isAdminRef = useRef(isAdmin);
  isAdminRef.current = isAdmin;
  const liftRef = useRef(lift);
  liftRef.current = lift;
  const [hotas, setHotas] = useState<HotasSettings>(() => {
    try {
      const raw = localStorage.getItem("forklift-hotas");
      if (raw) {
        const merged = migrateHotas({
          ...DEFAULT_HOTAS,
          ...(JSON.parse(raw) as Partial<HotasSettings>),
        });
        if (!AIRCRAFT_ORDER.includes(merged.aircraft)) {
          merged.aircraft = "quad";
        }
        return merged;
      }
    } catch { /* defaults */ }
    return { ...DEFAULT_HOTAS };
  });
  const hotasRef = useRef(hotas);
  hotasRef.current = hotas;
  const changeHotas = (patch: Partial<HotasSettings>) => {
    const next = { ...hotasRef.current, ...patch };
    setHotas(next);
    hotasRef.current = next;
    try {
      localStorage.setItem("forklift-hotas", JSON.stringify(next));
    } catch { /* noop */ }
    gameRef.current?.setHotasSettings(next);
  };
  // bind-by-input: tap Bind, then move that stick/throttle axis or
  // press that button — whichever input moves most gets assigned
  // engine X-key aircraft swap reports through the HUD; persist it
  // so the menu/settings choice matches what he's actually flying
  const hudAircraft = hud?.drone.aircraft;
  useEffect(() => {
    if (!hudAircraft || hudAircraft === hotasRef.current.aircraft) return;
    const next = { ...hotasRef.current, aircraft: hudAircraft };
    hotasRef.current = next;
    setHotas(next);
    try {
      localStorage.setItem("forklift-hotas", JSON.stringify(next));
    } catch { /* noop */ }
  }, [hudAircraft]);
  const hudAcro = hud?.drone.acro;
  useEffect(() => {
    if (hudAcro === undefined || hudAcro === hotasRef.current.acro) return;
    const next = { ...hotasRef.current, acro: hudAcro };
    hotasRef.current = next;
    setHotas(next);
    try {
      localStorage.setItem("forklift-hotas", JSON.stringify(next));
    } catch { /* noop */ }
  }, [hudAcro]);
  const hudFpv = hud?.drone.active && isHeliAircraft(hud.drone.aircraft)
    ? hud.drone.fpv : undefined;
  useEffect(() => {
    if (hudFpv === undefined || hudFpv === hotasRef.current.cockpit) return;
    const next = { ...hotasRef.current, cockpit: hudFpv };
    hotasRef.current = next;
    setHotas(next);
    try {
      localStorage.setItem("forklift-hotas", JSON.stringify(next));
    } catch { /* noop */ }
  }, [hudFpv]);
  const [hotasBind, setHotasBind] = useState<{
    label: string; kind: "axis" | "button";
    devKey: keyof HotasSettings; valKey: keyof HotasSettings;
  } | null>(null);
  useEffect(() => {
    if (!hotasBind) return;
    const base = readPads().map((g) => ({
      axes: [...g.axes],
      buttons: g.buttons.map((b) => b.pressed),
    }));
    const started = Date.now();
    const id = window.setInterval(() => {
      if (Date.now() - started > 15000) { setHotasBind(null); return; }
      const pads = readPads();
      if (hotasBind.kind === "axis") {
        let best = 0.45; let hit: [number, number] | null = null;
        pads.forEach((g, dev) => {
          g.axes.forEach((v, ax) => {
            const was = base[dev]?.axes[ax] ?? v;
            const delta = Math.abs(v - was);
            if (delta > best) { best = delta; hit = [dev, ax]; }
          });
        });
        if (hit) {
          changeHotas({
            [hotasBind.devKey]: hit[0],
            [hotasBind.valKey]: hit[1],
          } as Partial<HotasSettings>);
          setHotasBind(null);
        }
      } else {
        for (let dev = 0; dev < pads.length; dev++) {
          const g = pads[dev];
          if (!g) continue;
          const bi = g.buttons.findIndex(
            (b, i) => b.pressed && !(base[dev]?.buttons[i]));
          if (bi >= 0) {
            changeHotas({
              [hotasBind.devKey]: dev,
              [hotasBind.valKey]: bi,
            } as Partial<HotasSettings>);
            setHotasBind(null);
            break;
          }
        }
      }
    }, 40);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotasBind]);
  const [logoTaps, setLogoTaps] = useState(0);
  const [codeEntry, setCodeEntry] = useState("");
  const [codeError, setCodeError] = useState("");
  const characterLabel = character === "brock" ? "Driver Brock"
    : character === "jeremy" ? "Driver Jeremy"
    : character[0]?.toUpperCase() + character.slice(1);
  const characterRef = useRef(character);
  const vestRef = useRef(vest);
  characterRef.current = character;
  vestRef.current = vest;
  const [roomCode, setRoomCode] = useState("");
  // co-op flavour picked on the Co-op tab (create); once in a room
  // the server's room mode is the truth (joining auto-detects it)
  const [coopMode, setCoopMode] = useState<"shift" | "rc">("shift");
  const [roomModeLocal, setRoomModeLocal] = useState<"shift" | "rc">("shift");
  const [joinCode, setJoinCode] = useState("");
  const [ready, setReady] = useState(false);
  const [goalSel, setGoalSel] = useState(14);
  const [minsSel, setMinsSel] = useState(12);
  const [roomError, setRoomError] = useState("");
  const [myPlayerId, setMyPlayerId] = useState("");
  const roomCodeRef = useRef("");
  const roomModeRef = useRef<"shift" | "rc">("shift");
  const myPlayerIdRef = useRef("");
  const roleRef = useRef("dock");
  const emoteRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const roomStartedRef = useRef(0);
  const roomEndedRef = useRef("");
  const doorSigRef = useRef(new Map<number, string>());
  const stationEventRef = useRef(0);
  const applyingStationRef = useRef(false);
  const authorityRef = useRef(false);
  roomCodeRef.current = roomCode;
  myPlayerIdRef.current = myPlayerId;
  roleRef.current = role;
  const [started, setStarted] = useState(false);
  const [serverSlow, setServerSlow] = useState(false);
  const [tutorial, setTutorial] = useState<
    { mode: "dock" | "hostler"; step: number } | null>(null);
  const tutorialDoneRef = useRef(false);
  try {
    if (localStorage.getItem("forklift-tutorial-done")) {
      tutorialDoneRef.current = true;
    }
  } catch { /* noop */ }
  const [paused, setPaused] = useState(false);
  const [pauseTab, setPauseTab] = useState<
    "game" | "howto" | "graphics" | "audio" | "hotas">("game");
  const lastModeRef = useRef<"dock" | "hostler">("dock");
  const [binds, setBinds] = useState<Keybinds>(loadBinds);
  const [bindingKey, setBindingKey] = useState<keyof Keybinds | null>(null);
  const barkAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceRoutedRef = useRef(false); // engine graph owns the level
  const clientIdRef = useRef(
    `op-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
  );
  const logIdRef = useRef(loadLogId());

  // ---- saved settings profile (David: consistent when they come
  // back): every setting in one profile, kept in localStorage AND
  // on the server under your player id. Newest copy wins, so a
  // cleared browser or a different device still gets your setup.
  const settingsReadyRef = useRef(false);
  const applyingSettingsRef = useRef(false);
  const settingsSaveTimer = useRef<number | null>(null);
  const collectSettings = () => ({
    v: 1,
    hotas: hotasRef.current,
    customization: customizationRef.current,
    binds, name, character, vest, lift, role,
    goalSel, minsSel, coopMode, weather, graphics,
    osha, autoFp, ghostLift, forkHl, reverseLook,
    voiceOn, voiceVol, radioStation, radioVol,
    musicMuted, tutorialDone: tutorialDoneRef.current,
    // muted is deliberately NOT saved: a one-off mute must never
    // come back as a permanently silent game (radio included)
  });
  const collectRef = useRef(collectSettings);
  collectRef.current = collectSettings;
  const persistSettings = (updatedAt: number) => {
    const profile = { ...collectRef.current(), updatedAt };
    const raw = JSON.stringify(profile);
    try { localStorage.setItem("forklift-settings-v1", raw); } catch { /* noop */ }
    void api.saveSettings({
      logId: logIdRef.current, settings: raw, updatedAtMs: updatedAt,
    }).catch(() => { /* local copy still holds */ });
  };
  const applySettings = (p: Record<string, unknown>) => {
    applyingSettingsRef.current = true;
    const game = gameRef.current;
    const bool = (v: unknown, dflt: boolean) =>
      typeof v === "boolean" ? v : dflt;
    const num = (v: unknown, dflt: number) =>
      typeof v === "number" && Number.isFinite(v) ? v : dflt;
    const str = (v: unknown, dflt: string) =>
      typeof v === "string" ? v : dflt;
    if (p.hotas && typeof p.hotas === "object") {
      const next = migrateHotas({
        ...DEFAULT_HOTAS, ...(p.hotas as Partial<HotasSettings>),
      });
      if (!AIRCRAFT_ORDER.includes(next.aircraft)) next.aircraft = "quad";
      hotasRef.current = next;
      setHotas(next);
      try {
        localStorage.setItem("forklift-hotas", JSON.stringify(next));
      } catch { /* noop */ }
      game?.setHotasSettings(next);
    }
    if (p.customization && typeof p.customization === "object") {
      const next = {
        ...structuredClone(DEFAULT_CUSTOMIZATION),
        ...(p.customization as Partial<Customization>),
      };
      customizationRef.current = next;
      setCustomization(next);
      try {
        localStorage.setItem(
          "forklift-customization", JSON.stringify(next));
      } catch { /* noop */ }
      game?.setCustomization(next);
    }
    if (p.binds && typeof p.binds === "object") {
      setBinds(sanitizeBinds(p.binds as Partial<Keybinds>));
    }
    setName(str(p.name, ""));
    const ch = str(p.character, "david");
    const vestN = Math.min(5, Math.max(0, Math.round(num(p.vest, 0))));
    if (["david", "noah", "bryant", "marcus", "brendon", "brock", "jeremy"]
      .includes(ch)) {
      setCharacter(ch);
      characterRef.current = ch;
      setVest(vestN);
      vestRef.current = vestN;
      game?.setCharacter(ch, vestN);
      try {
        localStorage.setItem("forklift-character", ch);
        localStorage.setItem("forklift-vest", String(vestN));
      } catch { /* noop */ }
    }
    const liftN = Math.round(num(p.lift, 0));
    if (liftN >= 0 && liftN < LIFT_COLORS.length) {
      setLift(liftN);
      liftRef.current = liftN;
      try { localStorage.setItem("forklift-lift", String(liftN)); } catch { /* noop */ }
      game?.setLiftStyle(liftN, isAdminRef.current);
    }
    setRole(str(p.role, "dock") === "hostler" ? "hostler" : "dock");
    if (p.tutorialDone === true) {
      tutorialDoneRef.current = true;
      try { localStorage.setItem("forklift-tutorial-done", "1"); }
      catch { /* noop */ }
    }
    setGoalSel(Math.min(40, Math.max(4, Math.round(num(p.goalSel, 14)))));
    setMinsSel(Math.min(30, Math.max(3, Math.round(num(p.minsSel, 12)))));
    setCoopMode(p.coopMode === "rc" ? "rc" : "shift");
    const w = p.weather === "rain" || p.weather === "snow"
      ? p.weather : "clear";
    setWeather(w);
    game?.setWeather(w);
    const gfx = isGraphicsMode(p.graphics) ? p.graphics : "auto";
    setGraphics(gfx);
    try { localStorage.setItem("forklift-graphics", gfx); } catch { /* noop */ }
    game?.setGraphicsMode(gfx);
    const toggles: Array<[
      string, (v: boolean) => void, string,
      ((v: boolean) => void) | undefined,
    ]> = [
      ["osha", setOsha, "forklift-osha", game?.setOsha.bind(game)],
      ["autoFp", setAutoFp, "forklift-auto-fp",
        game?.setAutoFirstPerson.bind(game)],
      ["ghostLift", setGhostLift, "forklift-mast-ghost",
        game?.setGhostLift.bind(game)],
      ["forkHl", setForkHl, "forklift-fork-highlights",
        game?.setForkHighlights.bind(game)],
      ["reverseLook", setReverseLook, "forklift-reverse-look",
        game?.setReverseLook.bind(game)],
    ];
    for (const [key, set, storageKey, apply] of toggles) {
      const v = bool(p[key], true);
      set(v);
      try {
        localStorage.setItem(storageKey, v ? "on" : "off");
      } catch { /* noop */ }
      apply?.(v);
    }
    const vOn = bool(p.voiceOn, true);
    setVoiceOn(vOn);
    const vVol = Math.min(1, Math.max(0, num(p.voiceVol, 1)));
    setVoiceVol(vVol);
    voiceVolRef.current = vVol;
    game?.setVoiceVolume(vVol);
    // validate against the current dial: a retired station id in
    // an old profile falls back to Paradise Rock, never to OFF
    const rawStation = str(p.radioStation, "paradise-rock");
    const station = rawStation === "off" ||
      RADIO_STATIONS.some((s) => s.id === rawStation)
      ? rawStation : "paradise-rock";
    setRadioStation(station);
    game?.setRadioStation(station, 0, true);
    const rVol = Math.min(1, Math.max(0, num(p.radioVol, 0.15)));
    setRadioVol(rVol);
    game?.setRadioVolume(rVol);
    setMusicMuted(bool(p.musicMuted, false));
    // p.muted from older profiles is ignored on purpose (above)
    window.setTimeout(() => { applyingSettingsRef.current = false; }, 50);
  };
  // on load: newest of local vs server profile wins; first visit
  // seeds both from whatever individual keys already exist
  useEffect(() => {
    let live = true;
    let local: { updatedAt?: number } | null = null;
    try {
      const raw = localStorage.getItem("forklift-settings-v1");
      if (raw) local = JSON.parse(raw) as { updatedAt?: number };
    } catch { local = null; }
    const localAt = typeof local?.updatedAt === "number"
      ? local.updatedAt : 0;
    void api.getSettings({ logId: logIdRef.current })
      .then((r) => {
        if (!live) return;
        if (r.settings && r.updatedAtMs > localAt) {
          try {
            applySettings(
              JSON.parse(r.settings) as Record<string, unknown>);
            localStorage.setItem("forklift-settings-v1", r.settings);
          } catch { /* keep local */ }
        } else if (local && localAt > 0) {
          // local is newest: apply it (name/role/etc only live in
          // the profile) and push it up if the server is behind
          try {
            applySettings(local as Record<string, unknown>);
          } catch { /* keep current */ }
          if (localAt > r.updatedAtMs) persistSettings(localAt);
        } else {
          // first run: seed the profile from current settings
          persistSettings(Date.now());
        }
        settingsReadyRef.current = true;
      })
      .catch(() => {
        // offline / standalone hiccup: local profile still applies
        if (local && localAt > 0) {
          try {
            applySettings(local as Record<string, unknown>);
          } catch { /* keep defaults */ }
        }
        settingsReadyRef.current = true;
      });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // any setting change re-saves the whole profile (debounced)
  useEffect(() => {
    if (!settingsReadyRef.current || applyingSettingsRef.current) return;
    if (settingsSaveTimer.current) {
      window.clearTimeout(settingsSaveTimer.current);
    }
    settingsSaveTimer.current = window.setTimeout(
      () => persistSettings(Date.now()), 600);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    hotas, binds, name, character, vest, lift, role, goalSel,
    minsSel, coopMode, weather, graphics, osha, autoFp, ghostLift,
    forkHl, reverseLook, voiceOn, voiceVol,
    radioStation, radioVol,
    musicMuted,
  ]);
  const activityRef = useRef<LogActivity>("menu");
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
        setVoiceStatus("Voice clip failed to load — banner still shows."));
      barkAudioRef.current = el;
    }
    return barkAudioRef.current;
  };
  const playVoice = (clipId: string, who: string, force = false) => {
    if (!force && (mutedRef.current || !voiceOnRef.current)) return;
    // Jon never cuts Brendon off mid-line (David: voice cuts out)
    const cur = barkAudioRef.current;
    if (!force && who !== "Brendon" && who !== "Damien" && cur && !cur.paused && !cur.ended) return;
    const clip = BARK_CLIPS[clipId] ?? BARK_CLIPS["voiceTest-0"];
    if (!clip) {
      setVoiceStatus("Voice clip missing from the build — banner still shows.");
      return;
    }
    const el = ensureVoiceEl();
    el.pause();
    // Brendon exactly as recorded; Damien says the same lines
    // deeper (David) — slowed with pitch following
    const damien = who === "Damien";
    el.playbackRate = damien ? 0.76 : 1;
    (el as HTMLAudioElement & { preservesPitch?: boolean })
      .preservesPitch = !damien;
    el.src = clip;
    // Brendon's supervisor voice comes from his character, loud
    // (David): the engine routes this element through a boosted
    // HRTF panner pinned to Brendon's head. Jon stays direct.
    // When routed, the engine gain is the volume, so the element
    // itself sits at full; unrouted (no audio context yet) the
    // element volume carries it like before.
    const routed = gameRef.current?.attachVoice(
      el, who === "Brendon" || who === "Damien", voiceVolRef.current) ?? false;
    voiceRoutedRef.current = routed;
    el.volume = routed ? 1 : Math.max(0.05, voiceVolRef.current);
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
                    "Playback blocked by the browser — tap PREVIEW, then check volume.",
                  ),
                );
              } else {
                setVoiceStatus(
                  "Playback blocked by the browser — tap PREVIEW, then check volume.",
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
    refetchInterval: () => (roomCode ? false : 500), // room poll covers it in a room
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["shift"] });
  // player log: poll slowly for the tab badge, faster while it's open
  const playerLog = useQuery({
    queryKey: ["playerLog"],
    queryFn: () => api.getPlayerLog({ logId: logIdRef.current }),
    refetchInterval: menuTab === "log" ? 8000 : 20000,
  });
  // free hosting sleeps after idle: if the first server answers
  // take ages (or error), say so instead of looking broken
  useEffect(() => {
    if (playerLog.data || shift.data) { setServerSlow(false); return; }
    const t = window.setTimeout(() => setServerSlow(true), 9000);
    return () => window.clearTimeout(t);
  }, [playerLog.data, shift.data]);
  const sendPresence = (
    activity: LogActivity,
    opts?: { clockIn?: boolean; shiftStarted?: boolean },
  ) => {
    activityRef.current = activity;
    void api.logPresence({
      logId: logIdRef.current,
      name: (nameRef.current || characterRef.current).slice(0, 24),
      character: characterRef.current,
      activity,
      clockIn: opts?.clockIn,
      shiftStarted: opts?.shiftStarted,
    }).catch(() => {});
  };
  const sendPresenceRef = useRef(sendPresence);
  sendPresenceRef.current = sendPresence;
  // clock in on open, then heartbeat so "playing now" stays true and
  // the log's last-seen time is honest when they leave
  useEffect(() => {
    sendPresenceRef.current(activityRef.current, { clockIn: true });
    const id = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      sendPresenceRef.current(activityRef.current);
    }, 15000);
    return () => window.clearInterval(id);
  }, []);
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
    mutationFn: (args: {
      name: string; loads: number; safety: number; grade: string;
      logId: string; character: string;
    }) => api.saveScore(args),
    onSettled: invalidate,
    onError: () => {},
  });
  const room = useQuery({
    queryKey: ["room", roomCode],
    queryFn: () => api.getRoom({ code: roomCode }),
    enabled: roomCode.length >= 4,
    // room state (pallets/doors/events/lobby) at 2Hz — player
    // transforms ride the fast lane below, not this poll
    refetchInterval: 500,
  });
  const roomName = () =>
    (nameRef.current || characterRef.current).slice(0, 24);
  const roomMode: "shift" | "rc" =
    room.data?.mode === "rc" ? "rc"
    : room.data?.found ? "shift" : roomModeLocal;
  roomModeRef.current = roomMode;
  const pushLobby = (ch: string, ro: string, ve: number, re: boolean) => {
    if (!roomCodeRef.current) return;
    void api.updateRoomPlayer({
      code: roomCodeRef.current, clientId: clientIdRef.current,
      name: (nameRef.current || characterRef.current).slice(0, 24),
      character: ch,
      role: roomModeRef.current === "rc" ? "rc" : ro,
      vest: ve, lift: liftRef.current,
      adminToken: adminTokenRef.current,
      ready: re,
    }).catch(() => {});
  };
  const createRoom = async () => {
    setRoomError("");
    try {
      const r = await api.createRoom({
        clientId: clientIdRef.current, name: roomName(),
        character, role: coopMode === "rc" ? "rc" : role,
        vest, lift, adminToken,
        goal: goalSel, shiftMins: minsSel, mode: coopMode,
        logId: logIdRef.current,
      });
      setMyPlayerId(r.playerId);
      setRoomModeLocal(r.mode === "rc" ? "rc" : "shift");
      roomStartedRef.current = 0;
      roomEndedRef.current = "";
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
        character, role: coopMode === "rc" ? "rc" : role,
        vest, lift, adminToken,
        logId: logIdRef.current,
      });
      if (!r.ok) { setRoomError(r.error); return; }
      // the room decides the game: an RC code drops you into RC
      // flying, a shift code into the team shift — no toggle to
      // get wrong before joining
      setMyPlayerId(r.playerId);
      setRoomModeLocal(r.mode === "rc" ? "rc" : "shift");
      setCoopMode(r.mode === "rc" ? "rc" : "shift");
      roomStartedRef.current = 0;
      roomEndedRef.current = "";
      setReady(false);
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
    if (!r?.ok) {
      setRoomError(r?.error ?? (roomMode === "rc"
        ? "Couldn't start RC flying." : "Couldn't start the shift."));
    }
  };
  const leaveRoom = () => {
    setRoomCode("");
    setStarted(false);
    setReady(false);
    roomStartedRef.current = 0;
    roomEndedRef.current = "";
    gameRef.current?.setRemotePlayers([]);
    // RC rooms hide the whole cast; put the menu lineup back
    gameRef.current?.setBrockSuppressed(false, true);
    gameRef.current?.setCharacter(characterRef.current, vestRef.current);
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
      const k = e.code === "Space" ? " " : e.key.toLowerCase();
      if (k !== "escape" && k !== " " && k !== "enter") {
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
          if (!p) setPauseTab("game");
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
      onPalletState: (key, state, x, z, heading, dest, scanned, props) => {
        const code = roomCodeRef.current;
        if (!code) return;
        const send = () => api.updateRoomPallet({
          code, clientId: clientIdRef.current, palletKey: key,
          state, x, z, heading, dest, scanned, ...props,
        }).catch(() => {});
        if (state === "carried") {
          // only publish the pick if we actually won the claim —
          // otherwise we'd steal a teammate's pallet on their screen
          void api.claimPallet({
            code, clientId: clientIdRef.current, palletKey: key,
          }).then((r) => { if (r.ok) void send(); }).catch(() => {});
        } else void send();
      },
      onDoorState: (num, lock, bars, board, strapped, status, barsJson) => {
        const code = roomCodeRef.current;
        if (!code) return;
        void api.updateRoomDoor({
          code, doorNum: num, lock, bars, board, strapped, status,
          barsJson,
        }).catch(() => {});
      },
      onRadio: (text) => {
        const code = roomCodeRef.current;
        if (!code) return;
        void api.roomEvent({
          code, clientId: clientIdRef.current,
          name: nameRef.current ||
            characterRef.current[0]?.toUpperCase() +
              characterRef.current.slice(1),
          kind: "radio", text,
        }).catch(() => {});
      },
      onBark: (_text, clipId, who) => {
        // Supervisor voiceover only — Brendon, or Damien deeper
        // when playing as Brendon. No computer voice, ever.
        playVoiceRef.current(clipId, who ?? "Brendon");
      },
      onJon: (clipId) => {
        playVoiceRef.current(clipId, "Jon");
      },
      onMusicStation: (stationId, changedAt, remote) => {
        setRadioStation(stationId);
        try { localStorage.setItem("forklift-radio-station-v5", stationId); } catch { /* noop */ }
        // the boombox + semi dash radio are shared: whoever changes
        // it, everyone hears the same station (newest change wins;
        // world-state sync also converges late joiners)
        if (roomCodeRef.current && !remote &&
            !applyingStationRef.current) {
          void api.roomEvent({
            code: roomCodeRef.current, clientId: clientIdRef.current,
            name: nameRef.current, kind: "station",
            text: `${stationId}@${changedAt}`,
          }).catch(() => {});
        }
      },
    });
    game.setKeybinds(loadBinds());
    game.setCharacter(characterRef.current, vestRef.current);
    game.setLiftStyle(liftRef.current, isAdminRef.current);
    game.setHotasSettings(hotasRef.current);
    game.setCustomization(customizationRef.current);
    game.setRadioVolume(radioVol);
    // initial saved station, stamped 0 so a crew station overrides it
    game.setRadioStation(radioStation, 0, true);
    try {
      game.setAutoFirstPerson(localStorage.getItem("forklift-auto-fp") !== "off");
      game.setGhostLift(localStorage.getItem("forklift-mast-ghost") !== "off");
      game.setForkHighlights(localStorage.getItem("forklift-fork-highlights") !== "off");
      game.setReverseLook(localStorage.getItem("forklift-reverse-look") !== "off");
      game.setOsha(localStorage.getItem("forklift-osha") !== "off");
      const w = localStorage.getItem("forklift-weather");
      game.setWeather(w === "rain" || w === "snow" ? w : "clear");
      const gfx = localStorage.getItem("forklift-graphics");
      game.setGraphicsMode(isGraphicsMode(gfx) ? gfx : "auto");
    } catch {
      game.setAutoFirstPerson(true); game.setGhostLift(true);
      game.setReverseLook(true);
    }
    gameRef.current = game;
    const unlockOnce = () => game.unlockAudio();
    window.addEventListener("pointerdown", unlockOnce);
    window.addEventListener("keydown", unlockOnce);
    return () => {
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("keydown", unlockOnce);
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
    gameRef.current?.setRemotePlayers(players.map((p, i) => ({
      ...p, door: [43, 47, 41, 49][i] ?? 0, stamp: p.stamp,
    })));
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
    if (data.mode === "rc") {
      // co-op RC flying: clear dock, no NPCs/AI/freight/clock —
      // just every pilot's aircraft, synced like co-op flight
      // already was (position, altitude, full attitude for flips)
      game.setRemotePlayers(others.map((p) => ({
        id: p.playerId, name: p.name, x: p.x, z: p.z,
        heading: p.heading, forkH: p.forkH, tilt: p.tilt,
        sideShift: p.sideShift,
        carrying: false, carryingKind: p.carrying,
        carryingH: p.carryingH, character: p.character,
        vest: p.vest, lift: p.lift, mode: p.mode,
        emote: Date.now() - p.emoteAt < 6000 ? p.emote : "",
        door: 0, stamp: p.stamp,
      })));
      game.setAiCount(0);
      game.setAiHostler(false);
      game.setPartyDoors(false, []);
      if (authorityRef.current) {
        authorityRef.current = false;
        game.setSyncAuthority(false);
      }
      game.setDamienMode(false);
      game.setBrockSuppressed(true, true);
      // shared boombox still works on the clear dock
      for (const e of data.events) {
        if (e.kind !== "station" || e.id <= stationEventRef.current) continue;
        stationEventRef.current = e.id;
        if (e.playerId === myPlayerId) continue;
        applyingStationRef.current = true;
        const [stationId = "", atRaw = "0"] = e.text.split("@");
        game.setRadioStation(stationId, Number(atRaw) || 0, true);
        applyingStationRef.current = false;
      }
      if (data.state === "running" &&
          data.startedAtMs !== roomStartedRef.current) {
        roomStartedRef.current = data.startedAtMs;
        savedForShiftRef.current = true; // no report card for flying
        setStarted(true);
        setPaused(false);
        game.setPaused(false);
        game.unlockAudio();
        ensureVoiceEl();
        game.setCharacter(characterRef.current, vestRef.current);
        // stagger spawns across the dock by lobby slot
        const mySlot = Math.max(0, data.players.findIndex(
          (p) => p.playerId === myPlayerId,
        ));
        game.startShift({ rc: true, coop: true, spawnSlot: mySlot });
        sendPresenceRef.current("coop-rc");
      }
      return;
    }
    const dockCrewAll = data.players.filter((p) => p.role !== "hostler");
    game.setRemotePlayers(others.map((p) => ({
      id: p.playerId, name: p.name, x: p.x, z: p.z,
      heading: p.heading, forkH: p.forkH, tilt: p.tilt,
      sideShift: p.sideShift,
      carrying: p.carrying !== "", carryingKind: p.carrying,
      carryingH: p.carryingH, character: p.character,
      vest: p.vest, lift: p.lift, mode: p.mode,
      emote: Date.now() - p.emoteAt < 6000 ? p.emote : "",
      // one door + drop-off area per player, by dock-crew slot
      door: p.role === "hostler" ? 0
        : [41, 43, 45, 47, 49][dockCrewAll.findIndex(
            (q) => q.playerId === p.playerId)] ?? 0,
      stamp: p.stamp,
    })));
    // AI dockhands drop out as humans join; AI Walt only with no human hostler
    game.setAiCount(Math.max(0, 2 - others.length));
    const humanHostler = data.players.some(
      (p) => p.active && p.role === "hostler",
    );
    // one authority simulates AI/NPCs/customer/respawns for everyone:
    // the host if they're on the dock, else the first dock player
    const activePlayers = data.players.filter((p) => p.active);
    const hostRow = activePlayers.find((p) => p.playerId === data.hostId);
    const authorityRow = hostRow && hostRow.role !== "hostler"
      ? hostRow
      : activePlayers.find((p) => p.role !== "hostler") ?? hostRow;
    const iAmAuthority = authorityRow?.playerId === myPlayerId;
    if (iAmAuthority !== authorityRef.current) {
      authorityRef.current = iAmAuthority;
      game.setSyncAuthority(iAmAuthority);
      // taking over mid-shift: publish the whole dock so everyone
      // converges on the same freight/doors
      if (iAmAuthority && data.state === "running") {
        window.setTimeout(() => gameRef.current?.broadcastWorld(), 400);
      }
    }
    if (iAmAuthority) game.setAiHostler(!humanHostler);
    // party mode (David): a human hostler fills the crew's doors —
    // human doors start empty until the hostler spots a van
    game.setPartyDoors(humanHostler,
      dockCrewAll.map((_, i) => [41, 43, 45, 47, 49][i] ?? 0)
        .filter((n) => n !== 0));
    // anyone playing Brendon -> Damien supervises, Jon's off (all screens)
    game.setDamienMode(characterRef.current === "brendon" ||
      data.players.some((p) => p.active && p.character === "brendon"));
    // Driver Brock selected by anyone -> his AI clocks out
    game.setBrockSuppressed(
      data.players.some((p) => p.active && p.character === "brock"),
      true);
    // authority world (AI/NPCs/customer) + hostler yard trailers
    if (authorityRow && authorityRow.playerId !== myPlayerId) {
      game.applyWorldState(authorityRow.worldState,
        { npcs: true, yard: !humanHostler, traffic: !humanHostler });
    }
    const hostlerRow = activePlayers.find((p) => p.role === "hostler");
    if (hostlerRow && hostlerRow.playerId !== myPlayerId) {
      game.applyWorldState(hostlerRow.worldState,
        { npcs: false, yard: true, traffic: true });
    }
    // dispatch queue: merge from EVERY player's row so a dock
    // chuck, hostler accept and completion all converge
    for (const p of activePlayers) {
      if (p.playerId !== myPlayerId && p.worldState) {
        game.applyWorldState(p.worldState,
          { npcs: false, yard: false, traffic: false });
      }
    }
    // shared boombox: apply station changes from teammates
    for (const e of data.events) {
      if (e.kind !== "station" || e.id <= stationEventRef.current) continue;
      stationEventRef.current = e.id;
      if (e.playerId === myPlayerId) continue;
      applyingStationRef.current = true;
      const [stationId = "", atRaw = "0"] = e.text.split("@");
      game.setRadioStation(stationId, Number(atRaw) || 0, true);
      applyingStationRef.current = false;
    }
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
      const sig = `${d.lock}|${d.bars}|${d.board}|${d.status}|${d.barsJson}`;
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
      sendPresenceRef.current(
        roleRef.current === "hostler" ? "coop-hostler" : "coop-dock",
        { shiftStarted: true },
      );
      if (authorityRef.current) {
        // publish initial freight + doors exactly as spawned
        window.setTimeout(() => gameRef.current?.broadcastWorld(), 350);
      }
    }
    if (data.state === "ended" && roomEndedRef.current !== roomCode + data.startedAtMs) {
      roomEndedRef.current = roomCode + data.startedAtMs;
      game.endShift(data.teamLoads >= data.goal ? "goal" : "time");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.data, roomCode, myPlayerId]);

  // Fast lane (David: lag between players): one self-clocked
  // round trip publishes my transform AND returns everyone
  // else's, ~11x/sec with no request pile-up on a slow link.
  // The heavy authority worldState rides every 8th tick; the
  // 2Hz room poll still owns pallets/doors/events/lobby.
  useEffect(() => {
    if (!roomCode) return;
    let stopped = false;
    let timer = 0;
    let tick = 0;
    const loop = async () => {
      if (stopped) return;
      const t0 = performance.now();
      const game = gameRef.current;
      let delay = 90;
      if (game) {
        tick++;
        const worldTick = tick % 8 === 1;
        const st = game.syncState();
        const emote = Date.now() - emoteRef.current.at < 6000
          ? emoteRef.current.text : "";
        const payload = {
          code: roomCode, clientId: clientIdRef.current,
          x: st.x, z: st.z, heading: st.heading, forkH: st.forkH,
          tilt: st.tilt, mode: st.mode, carrying: st.carryingKind,
          emote, emoteAt: emoteRef.current.at,
          loads: st.loads, flips: st.flips, decks: st.decks,
          straps: st.straps, scans: st.scans,
          hostlerMoves: st.hostlerMoves, brendonHits: st.brendonHits,
          safety: st.safety,
          sideShift: st.sideShift, carryingH: st.carryingH,
        };
        try {
          const r = await api.syncRoomFast({
            ...payload,
            ...(worldTick
              ? { worldState: st.worldState, wantWorld: true }
              : {}),
          });
          if (!stopped && r.found) {
            const me = myPlayerIdRef.current;
            const others = r.players.filter(
              (pl) => pl.playerId !== me && pl.active);
            const dockCrewAll = r.players.filter(
              (pl) => pl.role !== "hostler");
            game.setRemotePlayers(others.map((pl) => ({
              id: pl.playerId, name: pl.name, x: pl.x, z: pl.z,
              heading: pl.heading, forkH: pl.forkH, tilt: pl.tilt,
              sideShift: pl.sideShift,
              carrying: pl.carrying !== "" &&
                !pl.carrying.startsWith("q:"),
              carryingKind: pl.carrying,
              carryingH: pl.carryingH, character: pl.character,
              vest: pl.vest, lift: pl.lift, mode: pl.mode,
              emote: Date.now() - pl.emoteAt < 6000 ? pl.emote : "",
              door: r.mode === "rc" || pl.role === "hostler" ? 0
                : [41, 43, 45, 47, 49][dockCrewAll.findIndex(
                    (q) => q.playerId === pl.playerId)] ?? 0,
              stamp: pl.stamp,
            })));
            // authority world (NPCs/yard) on the slow tick
            if (worldTick && r.world.length && r.mode !== "rc") {
              const active = r.players.filter((pl) => pl.active);
              const hostRow = active.find(
                (pl) => pl.playerId === r.hostId);
              const authorityRow = hostRow && hostRow.role !== "hostler"
                ? hostRow
                : active.find((pl) => pl.role !== "hostler") ?? hostRow;
              const hostlerRow = active.find(
                (pl) => pl.role === "hostler");
              const humanHostler = !!hostlerRow;
              for (const w of r.world) {
                if (w.playerId === me) continue;
                if (authorityRow && w.playerId === authorityRow.playerId) {
                  game.applyWorldState(w.worldState, {
                    npcs: true, yard: !humanHostler,
                    traffic: !humanHostler,
                  });
                } else if (hostlerRow &&
                    w.playerId === hostlerRow.playerId) {
                  game.applyWorldState(w.worldState, {
                    npcs: false, yard: true, traffic: true,
                  });
                }
              }
            }
          }
        } catch {
          // older server without the fast lane: publish the old way
          delay = 300;
          void api.syncRoomPlayer({
            ...payload, worldState: st.worldState,
          }).catch(() => {});
        }
      }
      if (!stopped) {
        timer = window.setTimeout(
          () => void loop(),
          Math.max(0, delay - (performance.now() - t0)));
      }
    };
    void loop();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [roomCode]);

  // publish my position while on shift (legacy shared dock):
  // syncPlayer returns everyone else in the same round trip
  const running = hud?.running ?? false;
  useEffect(() => {
    if (!running || roomCode) return; // room fast lane publishes us
    let stopped = false;
    let timer = 0;
    const loop = async () => {
      if (stopped) return;
      const t0 = performance.now();
      const game = gameRef.current;
      if (game) {
        const st = game.syncState();
        try {
          const r = await api.syncPlayer({
            clientId: clientIdRef.current,
            name: nameRef.current.slice(0, 24),
            x: st.x, z: st.z, heading: st.heading,
            forkH: st.forkH, carrying: st.carrying, loads: st.loads,
            mode: st.mode, tilt: st.tilt, sideShift: st.sideShift,
            carryingKind: st.carryingKind,
          });
          if (!stopped) {
            game.setRemotePlayers(r.players.map((pl, i) => ({
              ...pl, door: [43, 47, 41, 49][i] ?? 0, stamp: pl.stamp,
            })));
          }
        } catch { /* next tick retries */ }
      }
      if (!stopped) {
        timer = window.setTimeout(
          () => void loop(),
          Math.max(0, 200 - (performance.now() - t0)));
      }
    };
    void loop();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [running, roomCode]);

  // team goal reached -> end shift (and close the room for everyone)
  useEffect(() => {
    if (running && goalMet && !hud?.rcMode) {
      gameRef.current?.endShift("goal");
      if (roomCode) {
        void api.endRoom({
          code: roomCode, clientId: clientIdRef.current,
        }).catch(() => {});
      }
    }
  }, [running, goalMet, roomCode, hud?.rcMode]);

  // save report card once per shift
  const ended = hud?.ended ?? "";
  useEffect(() => {
    if (!ended || !hud || hud.rcMode || savedForShiftRef.current) return;
    savedForShiftRef.current = true;
    saveScore.mutate({
      name: displayName.slice(0, 24),
      loads: hud.myLoads,
      safety: hud.safety,
      grade: gradeFor(hud, goalMet),
      logId: logIdRef.current,
      character: characterRef.current,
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
    // solo: this client simulates the whole dock again
    authorityRef.current = true;
    game.setSyncAuthority(true);
    game.setAiCount(2);
    game.setAiHostler(mode !== "hostler");
    if (!roomCode) game.setPartyDoors(false, []);
    game.startShift({ mode });
    // done or skipped once = never again (profile + local)
    if (!tutorialDoneRef.current) {
      try {
        if (localStorage.getItem("forklift-tutorial-done")) {
          tutorialDoneRef.current = true;
        }
      } catch { /* noop */ }
    }
    if (!tutorialDoneRef.current) setTutorial({ mode, step: 0 });
    sendPresence(
      roomCode ? (`coop-${mode}` as LogActivity) : mode,
      { shiftStarted: true },
    );
  };

  const startRc = () => {
    const game = gameRef.current;
    if (!game) return;
    setPaused(false);
    game.setPaused(false);
    savedForShiftRef.current = true; // flying earns no report card
    setStarted(true);
    game.unlockAudio();
    ensureVoiceEl();
    game.setCharacter(character, vest);
    game.setAiCount(0);
    game.setAiHostler(false);
    game.setPartyDoors(false, []);
    if (roomCode && roomModeRef.current === "rc") {
      // respawn my aircraft in the shared session — the crew and
      // their aircraft stay right where they are
      authorityRef.current = false;
      game.setSyncAuthority(false);
      const mySlot = Math.max(0, (room.data?.players ?? []).findIndex(
        (p) => p.playerId === myPlayerId,
      ));
      game.startShift({ rc: true, coop: true, spawnSlot: mySlot });
      sendPresence("coop-rc");
    } else {
      authorityRef.current = true;
      game.setSyncAuthority(true);
      game.startShift({ rc: true });
      sendPresence("rc");
    }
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
    // routed Brendon/Jon playback takes its level from the engine
    // gain (element stays at full); plain playback uses the element
    if (barkAudioRef.current) {
      barkAudioRef.current.volume = voiceRoutedRef.current ? 1 : v;
    }
    gameRef.current?.setVoiceVolume(v);
    voiceVolRef.current = v;
  };

  // one path for every persisted ON/OFF menu setting
  const flipSetting = (
    on: boolean,
    set: (v: boolean) => void,
    storageKey: string,
    apply: (v: boolean) => void,
  ) => {
    const next = !on;
    set(next);
    try { localStorage.setItem(storageKey, next ? "on" : "off"); } catch { /* noop */ }
    apply(next);
  };

  const changeWeather = (w: "clear" | "rain" | "snow") => {
    setWeather(w);
    try { localStorage.setItem("forklift-weather", w); } catch { /* noop */ }
    gameRef.current?.setWeather(w);
  };

  const changeGraphics = (g: GraphicsMode) => {
    setGraphics(g);
    try { localStorage.setItem("forklift-graphics", g); } catch { /* noop */ }
    gameRef.current?.setGraphicsMode(g);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameRef.current?.setMuted(next);
    if (next) barkAudioRef.current?.pause();
  };

  const changeRadioStation = (id: string) => {
    setRadioStation(id);
    try { localStorage.setItem("forklift-radio-station-v5", id); } catch { /* noop */ }
    gameRef.current?.unlockAudio();
    gameRef.current?.setRadioStation(id);
  };
  const changeLift = (idx: number) => {
    setLift(idx);
    liftRef.current = idx;
    try { localStorage.setItem("forklift-lift", String(idx)); } catch { /* noop */ }
    gameRef.current?.setLiftStyle(idx, isAdminRef.current);
    const def = LIFT_COLORS[idx];
    if (def) changeCustom("lift", { body: def.hex });
    pushLobby(character, role, vest, ready);
  };
  // owner identity arrives async in Muse — if the admin lift was
  // equipped last session, put it back on once we know it's him
  useEffect(() => {
    if (!isAdmin) return;
    try {
      if (localStorage.getItem("forklift-lift") === String(FANCY_LIFT) &&
          liftRef.current !== FANCY_LIFT) {
        setLift(FANCY_LIFT);
        liftRef.current = FANCY_LIFT;
        gameRef.current?.setLiftStyle(FANCY_LIFT, true);
      }
    } catch { /* noop */ }
  }, [isAdmin]);
  const tryAdminCode = async () => {
    if (!codeEntry.trim()) { setCodeError("Type the code first."); return; }
    try {
      const r = await api.adminUnlock({ code: codeEntry });
      if (r.ok && r.token) {
        setAdminToken(r.token);
        setAdminVerified(true);
        adminTokenRef.current = r.token;
        isAdminRef.current = true;
        try {
          localStorage.setItem("forklift-admin-token", r.token);
        } catch { /* noop */ }
        setCodeEntry("");
        setCodeError("");
        setLogoTaps(0);
        changeLift(FANCY_LIFT);
      } else {
        setCodeError("Nope. That's not it.");
      }
    } catch {
      setCodeError("Couldn't check that here.");
    }
  };
  useEffect(() => {
    const token = adminTokenRef.current;
    if (!token) return;
    let live = true;
    api.adminVerify({ token })
      .then((r) => {
        if (!live) return;
        if (r.ok) setAdminVerified(true);
        else {
          setAdminToken("");
          adminTokenRef.current = "";
          try { localStorage.removeItem("forklift-admin-token"); }
          catch { /* noop */ }
        }
      })
      .catch(() => { /* offline: stay unverified, code re-entry works */ });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const changeRadioVol = (v: number) => {
    setRadioVol(v);
    try { localStorage.setItem("forklift-radio-vol-v4", String(v)); } catch { /* noop */ }
    gameRef.current?.setRadioVolume(v);
  };

  const presentNames = useMemo(() => {
    if (roomCode && room.data?.found && room.data.mode === "rc") {
      // clear dock: only the pilots, nobody else is home
      return room.data.players
        .filter((p) => p.active)
        .map((p) => p.playerId === myPlayerId
          ? `${p.name} (you · pilot)` : `${p.name} (pilot)`);
    }
    if (roomCode && room.data?.found) {
      const names = room.data.players
        .filter((p) => p.active)
        .map((p) => p.playerId === myPlayerId ? `${p.name} (you · ${p.role})` : `${p.name} (${p.role})`);
      if (!room.data.players.some((p) => p.active && p.role === "hostler")) {
        // Walt is AI-only cast — never a playable character
        names.push("Walt (AI hostler)");
      }
      const anyBrendon = character === "brendon" ||
        room.data.players.some((p) => p.active && p.character === "brendon");
      if (anyBrendon) names.push("Damien (supervisor)", "Chantelle", "Bryant");
      else names.push("Brendon", "Chantelle", "Bryant", "Jon");
      if (!room.data.players.some(
        (p) => p.active && p.character === "brock")) {
        names.push("Driver Brock");
      }
      return names;
    }
    const names = new Set<string>([`${characterLabel} (you)`,
      character === "marcus" ? "Rico (AI)" : "Marcus (AI)", "Sam (AI)",
      // you're the hostler: no AI fill-in on the crew list
      ...(hud?.hostler ? [] : ["Walt (AI hostler)"]),
      ...(character === "bryant" ? [] : ["Bryant"]), "Chantelle",
      ...(character === "brock" ? [] : ["Driver Brock"]),
      ...(character === "brendon" ? ["Damien (supervisor)"] : ["Brendon", "Jon"])]);
    for (const p of shift.data?.players ?? []) {
      if (!myIds.has(p.id)) names.add(p.name);
    }
    return [...names];
  }, [shift.data, myIds, roomCode, room.data, myPlayerId, characterLabel, character, hud?.hostler]);

  const coopUiMode: "shift" | "rc" = roomCode ? roomMode : coopMode;
  const phase = !started || (!running && !ended)
    ? "menu"
    : running
      ? "playing"
      : "ended";

  // menu song: autoplays hidden behind the menu — muted autoplay
  // starts it rolling at load, unmuting at the first chance the
  // browser allows; it pauses
  // the moment a shift starts so the dock radio takes over and
  // resumes back at the menu. Only a small mute button shows.
  const [musicPlaying, setMusicPlaying] = useState(false);
  // Was the song already playing when this tap on the music button
  // began? Snapshotted on pointerdown, before the window gesture
  // listener starts playback — so the tap that starts the song
  // can't also mute it on the click that follows.
  const musicTapWasPlayingRef = useRef(false);
  useEffect(() => {
    if (!menuSongRef.current) {
      const el = new Audio(menuSongUrl);
      el.loop = true;
      el.preload = "auto";
      el.volume = 0.15; // 15% — David: full song was a bit too loud
      el.addEventListener("playing", () => setMusicPlaying(true));
      el.addEventListener("pause", () => setMusicPlaying(false));
      menuSongRef.current = el;
    }
    const el = menuSongRef.current;
    if (phase !== "menu") {
      el.pause();
      return;
    }
    const wantMuted = muted || musicMuted;
    // Autoplay as far as the browser allows (David): unmuted
    // autoplay is blocked until the page has been interacted
    // with, but MUTED autoplay is always allowed — so the song
    // starts rolling silently the moment the page loads, then
    // unmutes at the first chance: immediately where the browser
    // permits it, otherwise on the very first tap/key anywhere
    // (no hunting for the music button, no load delay).
    const tryPlay = () => {
      if (wantMuted) {
        el.muted = true;
        if (el.paused) void el.play().catch(() => {});
        return;
      }
      if (!el.paused && !el.muted) return; // already audible
      el.muted = true;
      void el.play().then(() => {
        el.muted = false;
        if (el.paused) { // browser re-blocked on unmute: keep rolling muted
          el.muted = true;
          void el.play().catch(() => {});
        }
      }).catch(() => {});
    };
    const onGesture = () => {
      el.muted = wantMuted;
      if (el.paused) void el.play().catch(() => {});
    };
    tryPlay();
    const retry = window.setInterval(tryPlay, 2000);
    // pointerdown alone doesn't count as activation in every
    // Android webview — cover the whole tap so one tap anywhere
    // (boot skip included) is enough to get the song audible.
    const gestures = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;
    for (const g of gestures) window.addEventListener(g, onGesture);
    window.addEventListener("focus", tryPlay);
    document.addEventListener("visibilitychange", tryPlay);
    return () => {
      window.clearInterval(retry);
      for (const g of gestures) window.removeEventListener(g, onGesture);
      window.removeEventListener("focus", tryPlay);
      document.removeEventListener("visibilitychange", tryPlay);
    };
  }, [phase, muted, musicMuted]);

  const toggleMusicMute = () => {
    const el = menuSongRef.current;
    // Song wasn't playing when this tap began (autoplay still
    // blocked): tapping the music button means "play it", not
    // "mute it".
    if (!musicMuted && el && !musicTapWasPlayingRef.current) {
      el.muted = muted;
      musicTapWasPlayingRef.current = true;
      void el.play().catch(() => {});
      return;
    }
    const next = !musicMuted;
    setMusicMuted(next);
    try {
      localStorage.setItem("forklift-menu-music-muted", next ? "on" : "off");
    } catch { /* noop */ }
    if (el) {
      el.muted = muted || next;
      if (!next) void el.play().catch(() => {});
    }
  };
  // what the player log says I'm doing right now
  activityRef.current = ended
    ? "finished"
    : running && hud?.rcMode
      ? (roomCode ? "coop-rc" : "rc")
      : running
        ? ((roomCode ? "coop-" : "") +
            (hud?.gameMode ?? "dock")) as LogActivity
        : roomCode
          ? "coop-lobby"
          : "menu";

  return (
    <div className="font-body relative h-[100dvh] w-full overflow-hidden bg-black text-[var(--text)] select-none">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="3D cross-dock warehouse" />

      {serverSlow && !playerLog.data && !shift.data && (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex justify-center px-3">
          <div className="plate-sm bg-amber-500/95 px-4 py-2 text-center text-[13px] font-bold text-[#231300] shadow-[0_6px_24px_rgba(0,0,0,0.5)]">
            ☕ Server's waking up — free hosting sleeps after idle, first
            load can take ~a minute. Solo play works meanwhile.
          </div>
        </div>
      )}
      {tutorial && phase === "playing" && (() => {
        const steps = tutorial.mode === "hostler"
          ? [
              ["🚛 You're the hostler", "Dispatch (top) names your trailer and where it goes. Get in the semi [E] and drive to it."],
              ["🔗 Hooking up", "Back under the trailer nose — she connects on the kingpin by herself. Pull forward for the tug test."],
              ["✅ The checklist", "Get out [E]: crank gear up [SPACE], glad hands on [G] at the nose, pull chocks [X] at the rear wheels. Next step is lit."],
              ["🎯 Spot it square", "Back her into the painted stall lines at the door, then drop: gear down, glad hands off, chock, pull kingpin [K]."],
            ]
          : [
              ["🏗 You're on the dock", "Break the inbound trailers (north), load YOUR outbound door (south) before cutoff. Your door is named up top."],
              ["🍴 Picking freight", "Line the forks up with the green skid openings, lift, tilt back, travel low. Tap the lift key to inch."],
              ["📏 Dimension + load", "Run freight through the dimensioner, scan the placard, then load your door — deck it, strap hazmat."],
              ["🦺 Don't get written up", "Seatbelt [B], forks down when parked, watch for people. Brendon is watching. Esc = pause + how-to."],
            ];
        const step = steps[tutorial.step] ?? steps[0];
        const last = tutorial.step >= steps.length - 1;
        const finish = () => {
          tutorialDoneRef.current = true;
          try { localStorage.setItem("forklift-tutorial-done", "1"); }
          catch { /* noop */ }
          persistSettings(Date.now()); // profile: never show again
          setTutorial(null);
        };
        return (
          <div className="absolute inset-x-0 bottom-36 z-40 flex justify-center px-3 sm:bottom-32">
            <div className="plate hud-panel panel-in w-full max-w-md px-4 py-3">
              <div className="font-cond text-lg leading-tight font-extrabold tracking-wide text-white">
                {step?.[0]}
                <span className="ml-2 text-[11px] font-bold tracking-[0.2em] text-amber-300">
                  {tutorial.step + 1}/{steps.length}
                </span>
              </div>
              <p className="mt-1 text-[13px] leading-snug text-white/85">
                {step?.[1]}
              </p>
              <div className="mt-2.5 flex gap-1.5">
                <button
                  type="button"
                  aria-label={last ? "Finish tutorial" : "Next tutorial step"}
                  onClick={() => last ? finish()
                    : setTutorial({ ...tutorial, step: tutorial.step + 1 })}
                  className="plate-sm flex-1 bg-[#ff6200] px-3 py-2 font-cond text-base font-bold text-white"
                >
                  {last ? "LET'S WORK ▸" : "NEXT ▸"}
                </button>
                {!last && (
                  <button
                    type="button"
                    aria-label="Skip tutorial"
                    onClick={finish}
                    className="plate-sm bg-white/10 px-3 py-2 font-cond text-base font-bold text-white/80"
                  >
                    SKIP
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      {paused && phase !== "menu" && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-4">
          <div className="plate hud-panel panel-in flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden lg:max-w-3xl">
            <div className="hazard h-2 shrink-0" />
            <div className="flex items-start justify-between gap-3 px-5 pt-4">
              <div>
                <div className="font-cond text-3xl leading-none font-extrabold tracking-wide text-white">
                  PAUSED
                </div>
                <div className="mt-1 text-[13px] text-[var(--dim)]">
                  Shift clock held. Freight isn't going anywhere.
                  {hud ? ` ${hud.perf.fps} FPS · ${hud.perf.quality}` : ""}
                </div>
              </div>
              <button
                type="button"
                aria-label="Resume"
                className="plate-sm shrink-0 bg-[#ff6200] px-4 py-2.5 font-cond text-lg font-bold text-white"
                onClick={() => { setPaused(false); gameRef.current?.setPaused(false); }}
              >
                ▶ RESUME
              </button>
            </div>
            <div className="mt-4 flex shrink-0 gap-1 px-5" role="tablist" aria-label="Pause menu sections">
              {([
                ["game", "⚙ GAME"],
                ["howto", "❓ HOW TO"],
                ["graphics", "✨ GRAPHICS"],
                ["audio", "🔊 AUDIO"],
                ["hotas", "🎮 HOTAS"],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={pauseTab === id}
                  aria-label={`${label} settings`}
                  onClick={() => setPauseTab(id)}
                  className={`plate-sm min-w-0 flex-1 px-1 py-2 font-cond text-[13px] leading-tight font-bold break-words sm:text-[15px] ${
                    pauseTab === id
                      ? "bg-[#ff6200] text-white"
                      : "bg-white/10 text-white/75"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
              {pauseTab === "game" && (
                <div className="flex flex-col gap-1.5 text-[13px] text-white">
                  {([
                    ["OSHA warnings", "Brendon barks violations, safety counts", osha, () => {
                      const next = !osha; setOsha(next);
                      try { localStorage.setItem("forklift-osha", next ? "on" : "off"); } catch { /* noop */ }
                      gameRef.current?.setOsha(next);
                    }],
                    ["Auto first-person", "Operator view when lining up on freight", autoFp, () => {
                      const next = !autoFp; setAutoFp(next);
                      try { localStorage.setItem("forklift-auto-fp", next ? "on" : "off"); } catch { /* noop */ }
                      gameRef.current?.setAutoFirstPerson(next);
                    }],
                    ["Ghost lift", "Mast near-invisible in operator view", ghostLift, () => {
                      const next = !ghostLift; setGhostLift(next);
                      try { localStorage.setItem("forklift-mast-ghost", next ? "on" : "off"); } catch { /* noop */ }
                      gameRef.current?.setGhostLift(next);
                    }],
                    ["Fork-entry highlights", "Skid glow — only while driving the forklift", forkHl, () =>
                      flipSetting(forkHl, setForkHl, "forklift-fork-highlights",
                        (v) => gameRef.current?.setForkHighlights(v))],
                    ["Reverse look-back", "Camera swings behind you in reverse", reverseLook, () =>
                      flipSetting(reverseLook, setReverseLook, "forklift-reverse-look",
                        (v) => gameRef.current?.setReverseLook(v))],
                  ] as Array<[string, string, boolean, () => void]>).map(
                    ([label, desc, on, fn]) => (
                      <button
                        key={label}
                        type="button"
                        aria-label={`Toggle ${label}`}
                        aria-pressed={on}
                        onClick={fn}
                        className="flex items-center justify-between gap-3 bg-white/5 px-3 py-2.5 text-left"
                      >
                        <span>
                          <span className="block font-semibold">{label}</span>
                          <span className="block text-[11.5px] text-[var(--dim)]">{desc}</span>
                        </span>
                        <span className={`shrink-0 font-extrabold ${on ? "text-emerald-300" : "text-red-300"}`}>
                          {on ? "✓ ON" : "OFF"}
                        </span>
                      </button>
                    ))}
                  <div className="mt-1 text-[12px] font-semibold text-[var(--dim)]">
                    Yard weather
                  </div>
                  <div className="flex gap-1.5" role="group" aria-label="Yard weather">
                    {([
                      ["clear", "🌆 Clear dusk"],
                      ["rain", "🌧 Rain"],
                      ["snow", "🌨 Snow"],
                    ] as const).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={weather === id}
                        aria-label={`Weather: ${label}`}
                        onClick={() => changeWeather(id)}
                        className={`plate-sm flex-1 px-2 py-2 font-semibold ${
                          weather === id
                            ? "bg-[#ff6200] text-white"
                            : "bg-white/10 text-white/80"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {pauseTab === "howto" && (
                <div className="flex flex-col gap-2 text-[13px] leading-snug text-white">
                  <div className="bg-white/5 px-3 py-2">
                    <b className="text-amber-300">🏗 FORKLIFT</b> — WASD drive,
                    lift/tilt/side-shift on your binds (Settings), SPACE works
                    the contextual action (dock lock, decking, straps), E gets
                    off/on, C camera, B seatbelt. Break inbound north, run
                    freight through the dimensioner, load YOUR south door
                    before cutoff. Scan placards, mind hazmat, deck heavy
                    freight properly.
                  </div>
                  <div className="bg-white/5 px-3 py-2">
                    <b className="text-amber-300">🚛 HOSTLER</b> — back under a
                    trailer nose and she connects on the kingpin by herself.
                    Tug test (pull forward), get out [E], then the checklist:
                    crank gear [SPACE], glad hands [G], chocks [X], kingpin
                    release [K] to drop. Spot trailers square in the painted
                    stall lines at the doors. C cycles chase / yard / cab —
                    mirrors work in first person, drag to look.
                  </div>
                  <div className="bg-white/5 px-3 py-2">
                    <b className="text-amber-300">🚶 ON FOOT</b> — WASD walk,
                    Shift run, drag to orbit the camera. Deck boards and
                    bars are carried on foot; the boombox at Chantelle's
                    stand changes the dock radio.
                  </div>
                  <div className="bg-white/5 px-3 py-2">
                    <b className="text-amber-300">👥 CO-OP</b> — create a room,
                    share the code. Everyone gets their own door; the hostler
                    spots and pulls trailers for the crew. Team loads count
                    toward the goal before the shift clock runs out.
                  </div>
                  <div className="bg-white/5 px-3 py-2">
                    <b className="text-amber-300">🛸 RC FLYING</b> — Extras tab.
                    HOTAS supported (Settings → HOTAS), K engine, C cockpit,
                    M swap aircraft. Co-op RC rooms too.
                  </div>
                </div>
              )}
              {pauseTab === "graphics" && (
                <div className="flex flex-col gap-1.5 text-[13px] text-white">
                  <div className="bg-white/5 px-3 py-2 text-[12px] text-[var(--dim)]">
                    {hud
                      ? `Running ${hud.perf.fps} FPS at ${hud.perf.quality} · ${hud.perf.drawCalls} draw calls · ${(hud.perf.tris / 1000).toFixed(0)}k triangles. Auto steps quality up/down to hold smooth frames; pick a fixed level to lock it.`
                      : "Auto steps quality up/down to hold smooth frames; pick a fixed level to lock it."}
                  </div>
                  {GRAPHICS_OPTIONS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      aria-pressed={graphics === o.id}
                      aria-label={`Graphics: ${o.label} — ${o.blurb}`}
                      onClick={() => changeGraphics(o.id)}
                      className={`flex items-center justify-between gap-3 px-3 py-2.5 text-left ${
                        graphics === o.id
                          ? "bg-[#ff6200] text-white"
                          : "bg-white/5 text-white"
                      }`}
                    >
                      <span className="font-cond text-lg font-bold">
                        {o.id === "auto" ? "✨ " : ""}{o.label.toUpperCase()}
                        {o.id === "auto" && hud && graphics === "auto"
                          ? ` · now ${hud.perf.quality.toUpperCase()}`
                          : ""}
                      </span>
                      <span className={graphics === o.id ? "text-white/85" : "text-[var(--dim)]"}>
                        {o.blurb}
                      </span>
                    </button>
                  ))}
                  <div className="bg-white/5 px-3 py-2 text-[12px] leading-snug text-[var(--dim)]">
                    Ultra/High add GTAO occlusion, bloom and sharper
                    rendering — best on a real GPU. Low keeps weak
                    laptops and phones smooth. Changes apply live
                    and save to your profile.
                  </div>
                </div>
              )}
              {pauseTab === "audio" && (
                <div className="flex flex-col gap-1.5 text-[13px] text-white">
                  <button
                    type="button"
                    aria-label="Toggle sound"
                    aria-pressed={!muted}
                    onClick={toggleMute}
                    className="flex items-center justify-between bg-white/5 px-3 py-2.5 font-semibold"
                  >
                    <span>Sound</span>
                    <span className={!muted ? "text-emerald-300" : "text-red-300"}>
                      {!muted ? "✓ ON" : "OFF"}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Toggle Brendon's voice"
                    aria-pressed={voiceOn}
                    onClick={toggleVoice}
                    className="flex items-center justify-between bg-white/5 px-3 py-2.5 font-semibold"
                  >
                    <span>Brendon's voice</span>
                    <span className={voiceOn ? "text-emerald-300" : "text-red-300"}>
                      {voiceOn ? "✓ ON" : "OFF"}
                    </span>
                  </button>
                  <label className="flex items-center justify-between gap-3 bg-white/5 px-3 py-2.5 font-semibold">
                    Voice volume
                    <input
                      type="range"
                      aria-label="Brendon's voice volume"
                      min={0}
                      max={100}
                      value={Math.round(voiceVol * 100)}
                      disabled={!voiceOn}
                      onChange={(e) => changeVoiceVol(Number(e.target.value) / 100)}
                      className="w-36 accent-[#ff6200] disabled:opacity-40"
                    />
                  </label>
                  <label className="mt-1 flex items-center justify-between gap-3 bg-white/5 px-3 py-2.5 font-semibold">
                    Dock radio volume
                    <input
                      type="range"
                      aria-label="Dock radio volume"
                      min={0}
                      max={100}
                      value={Math.round(radioVol * 100)}
                      onChange={(e) => changeRadioVol(Number(e.target.value) / 100)}
                      className="w-36 accent-[#ff6200]"
                    />
                  </label>
                </div>
              )}
              {pauseTab === "hotas" && (
                <HotasPanel
                  hotas={hotas} changeHotas={changeHotas}
                  hotasBind={hotasBind} setHotasBind={setHotasBind}
                />
              )}
            </div>
            <div className="flex shrink-0 gap-2 px-5 pb-5">
              <button
                type="button"
                className="plate-sm flex-1 bg-white/10 px-3 py-3 font-cond text-lg font-bold text-white"
                onClick={() => (hud?.rcMode ? startRc() : startShift(lastModeRef.current))}
              >
                {hud?.rcMode
                  ? (roomCode ? "⟲ RESPAWN AIRCRAFT" : "⟲ RESET RC")
                  : "⟲ RESET SHIFT"}
              </button>
              <button
                type="button"
                className="plate-sm flex-1 bg-[#4d148c] px-3 py-3 font-cond text-lg font-bold text-white"
                onClick={() => {
                  setPaused(false);
                  leaveRoom();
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
          <div className="flex items-center gap-1 px-1.5 pt-2 sm:gap-1.5 sm:px-3">
            {hud?.rcMode ? (
              <div className="plate-sm flex items-baseline gap-1.5 bg-[#0e7490]/85 px-2.5 py-1 backdrop-blur-sm">
                <span className="font-cond text-[15px] leading-none font-extrabold tracking-wide whitespace-nowrap text-white sm:text-lg">
                  {roomCode
                    ? `🛸 CO-OP RC · ${roomCode} · ${
                        (room.data?.players ?? []).filter((p) => p.active).length
                      } PILOT${(room.data?.players ?? []).filter((p) => p.active).length === 1 ? "" : "S"}`
                    : "🛸 RC MODE — CLEAR DOCK"}
                </span>
              </div>
            ) : (<>
            <div className="plate-sm flex shrink-0 items-baseline gap-1 bg-black/70 px-2 py-1 backdrop-blur-sm sm:gap-1.5 sm:px-2.5">
              <span className="font-cond hidden text-[10px] font-semibold tracking-[0.16em] text-orange-400 min-[420px]:inline">CUTOFF</span>
              <span className={`font-cond tnum text-xl leading-none font-bold sm:text-2xl ${hud && hud.timeLeft < 60 && running ? "text-red-400" : "text-white"}`}>
                {hud ? fmtTime(hud.timeLeft) : "12:00"}
              </span>
            </div>
            <div className="plate-sm min-w-0 flex-1 bg-black/70 px-2 py-1 backdrop-blur-sm sm:px-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-cond truncate text-[10px] font-semibold tracking-[0.16em] text-orange-400">TEAM LOADS</span>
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
            <div className="plate-sm flex shrink-0 items-baseline gap-1 bg-black/70 px-2 py-1 backdrop-blur-sm sm:gap-1.5 sm:px-2.5">
              <span className="font-cond hidden text-[10px] font-semibold tracking-[0.16em] text-orange-400 min-[420px]:inline">{hud && !hud.osha ? "OSHA OFF" : "SAFETY"}</span>
              <span className={`font-cond tnum text-xl leading-none font-bold sm:text-2xl ${(hud?.safety ?? 100) < 70 ? "text-red-400" : (hud?.safety ?? 100) < 90 ? "text-amber-300" : "text-emerald-300"}`}>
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
            </>)}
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
              onClick={() => { setPaused(true); setPauseTab("game"); gameRef.current?.setPaused(true); }}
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

        {/* destination banner (David): after dimensioning, where
            this skid goes is the biggest thing on screen — door,
            distance and a live arrow to it. Top-centre, clear of
            the centre view and the marker. */}
        {phase === "playing" && hud?.dest && (
          <div className="pointer-events-none mt-1.5 flex justify-center px-2">
            <div className="plate-sm flex items-center gap-2.5 bg-[#ff6200]/92 px-3.5 py-1.5 shadow-[0_6px_24px_rgba(255,98,0,0.45)] backdrop-blur-sm">
              <span
                aria-hidden="true"
                className="inline-block text-2xl leading-none text-white transition-transform duration-150"
                style={{ transform: `rotate(${hud.dest.bearingDeg}deg)` }}
              >
                ⬆
              </span>
              <span className="font-cond text-[clamp(1.35rem,4.5vw,2rem)] leading-none font-extrabold tracking-wide text-white">
                {hud.dest.label}
              </span>
              <span className="font-cond tnum text-lg leading-none font-bold text-white/90">
                {hud.dest.distM}m
              </span>
              {hud.carrying?.deck && (
                <span className="bg-[#4d148c] px-1.5 py-0.5 text-[11px] font-extrabold text-white">
                  DECK
                </span>
              )}
            </div>
          </div>
        )}

        {/* aircraft banner: altitude, HOTAS status, recall */}
        {phase === "playing" && hud?.drone.active && (
          <div className="pointer-events-auto mx-2 mt-1.5 flex flex-wrap items-center gap-1.5 sm:mx-3">
            <span className="plate-sm bg-black/75 px-2.5 py-1 text-[12px] font-bold text-white backdrop-blur-sm">
              {AIRCRAFT_INFO[hud.drone.aircraft].icon}{" "}
              {AIRCRAFT_INFO[hud.drone.aircraft].name.toUpperCase()}
              {" · "}{isHeliAircraft(hud.drone.aircraft)
                ? hud.drone.engineOn ? "WARDOGS FLIGHT" : "🪂 ENGINE OFF"
                : hud.drone.aircraft === "plane" ? "THROTTLE = SPEED"
                : hud.drone.acro ? "🤸 ACRO" : "🧭 STABLE"}
              {/* alt/speed/collective live in the WARDOGS
                  instrument cluster, bottom-right */}
              {hud.drone.gate && <>{" · "}🏁 {hud.drone.gate}</>}
              {" · "}{hud.drone.fpv
                ? isHeliAircraft(hud.drone.aircraft)
                  ? "🪟 COCKPIT" : "FPV"
                : "CHASE"}
              {" · "}{hud.drone.padName
                ? `🎮 ${hud.drone.padName}`
                : "⌨ WASD/QE/RF"}
            </span>
            <button
              type="button"
              aria-label="Recall aircraft"
              onClick={() => gameRef.current?.toggleDrone()}
              className="plate-sm bg-[#ff6200] px-2.5 py-1 text-[12px] font-extrabold text-white"
            >
              RECALL [N]
            </button>
            <button
              type="button"
              aria-label="Reset aircraft: repaired and upright at spawn"
              onClick={() => gameRef.current?.resetAircraft()}
              className="plate-sm bg-black/75 px-2.5 py-1 text-[12px] font-extrabold text-amber-300 backdrop-blur-sm"
            >
              ↺ RESET [{binds.resetCraft.toUpperCase()}]
            </button>
            {isHeliAircraft(hud.drone.aircraft) && (
              <button
                type="button"
                aria-label={hud.drone.engineOn
                  ? "Turn heli engine off and autorotate down"
                  : "Restart heli engine"}
                aria-pressed={!hud.drone.engineOn}
                onClick={() => gameRef.current?.toggleHeliEngine()}
                className={`plate-sm px-2.5 py-1 text-[12px] font-extrabold backdrop-blur-sm ${hud.drone.engineOn ? "bg-black/75 text-orange-300" : "bg-[#b91c1c] text-white"}`}
              >
                {hud.drone.engineOn
                  ? `🔑 ENGINE OFF [${binds.engine.toUpperCase()}]`
                  : `🪂 AUTOROTATING — RESTART [${binds.engine.toUpperCase()}]`}
              </button>
            )}
            {hud.drone.aircraft === "quad" ? (
              <button
                type="button"
                aria-label={hotas.acro
                  ? "Turn acro flips off, back to stable flight"
                  : "Turn acro flips on for full manual control"}
                aria-pressed={hotas.acro}
                onClick={() => changeHotas({ acro: !hotas.acro })}
                className={`plate-sm px-2.5 py-1 text-[12px] font-extrabold backdrop-blur-sm ${hotas.acro ? "bg-[#ff2fd6] text-white" : "bg-black/75 text-orange-300"}`}
              >
                {hotas.acro ? "🤸 ACRO ON" : "🤸 ACRO [Y]"}
              </button>
            ) : (
              <button
                type="button"
                aria-label={hud.drone.fpv
                  ? "Leave the cockpit for chase camera"
                  : "Sit in the cockpit, first person through the windshield"}
                aria-pressed={hud.drone.fpv}
                onClick={() => changeHotas({ cockpit: !hotas.cockpit })}
                className={`plate-sm px-2.5 py-1 text-[12px] font-extrabold backdrop-blur-sm ${hud.drone.fpv ? "bg-[#0e7490] text-white" : "bg-black/75 text-orange-300"}`}
              >
                {isHeliAircraft(hud.drone.aircraft)
                  ? "🪟 COCKPIT [C]" : "🎥 NOSE CAM [C]"}
              </button>
            )}
            <button
              type="button"
              aria-label="Swap aircraft"
              onClick={() => changeHotas({
                aircraft: AIRCRAFT_ORDER[
                  (AIRCRAFT_ORDER.indexOf(hotas.aircraft) + 1) %
                  AIRCRAFT_ORDER.length] ?? "quad",
              })}
              className="plate-sm bg-black/75 px-2.5 py-1 text-[12px] font-extrabold text-orange-300 backdrop-blur-sm"
            >
              {(() => {
                const next = AIRCRAFT_ORDER[
                  (AIRCRAFT_ORDER.indexOf(hotas.aircraft) + 1) %
                  AIRCRAFT_ORDER.length] ?? "quad";
                return `${AIRCRAFT_INFO[next].icon} ${AIRCRAFT_INFO[next].name.toUpperCase()} [M]`;
              })()}
            </button>
          </div>
        )}

        {/* spectating a teammate (Tab cycles, drag orbits) */}
        {phase === "playing" && hud?.spectate && (
          <div className="pointer-events-auto mx-2 mt-1.5 flex flex-wrap items-center gap-1.5 sm:mx-3">
            <span className="plate-sm bg-[#0e7490]/90 px-2.5 py-1 text-[12px] font-extrabold text-white backdrop-blur-sm">
              👁 SPECTATING {hud.spectate.name.toUpperCase()}
              {hud.spectate.mode ? ` · ${hud.spectate.mode.toUpperCase()}` : ""}
              {" — drag to orbit · wheel zooms"}
            </span>
            <button
              type="button"
              aria-label="Spectate next player"
              onClick={() => gameRef.current?.cycleSpectate(1)}
              className="plate-sm bg-black/75 px-2.5 py-1 text-[12px] font-extrabold text-cyan-300 backdrop-blur-sm"
            >
              NEXT [Tab]
            </button>
            <button
              type="button"
              aria-label="Stop spectating, back to your own view"
              onClick={() => gameRef.current?.spectatePlayer(null)}
              className="plate-sm bg-[#ff6200] px-2.5 py-1 text-[12px] font-extrabold text-white"
            >
              ✕ BACK TO ME
            </button>
          </div>
        )}

        {/* panel toggles: small chips, one panel open at a time */}
        {phase === "playing" && (
          <div className="pointer-events-auto mx-2 mt-1.5 flex flex-wrap gap-1.5 sm:mx-3">
            {([
              ...(hud?.rcMode ? [] : [[
                "doors", hud?.hostler ? "🚛 DISPATCH" : "🚪 DOORS",
              ]] as const),
              ["radio", "📻 RADIO"],
              ["controls", "⌨ CONTROLS"],
              ["crew", hud?.rcMode ? "👥 PILOTS" : "👥 CREW"],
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
            {(hud?.flyers ?? 0) > 0 && !hud?.spectate && (
              <button
                type="button"
                aria-label="Spectate another flyer"
                onClick={() => gameRef.current?.cycleSpectate(1)}
                className="plate-sm bg-black/60 px-2 py-1 font-cond text-[11px] font-bold tracking-[0.12em] text-cyan-300 backdrop-blur-sm"
              >
                👁 SPECTATE [Tab]
              </button>
            )}
            {!hud?.drone.active && (
              <button
                type="button"
                aria-label="Deploy RC aircraft"
                onClick={() => gameRef.current?.toggleDrone()}
                className="plate-sm bg-black/60 px-2 py-1 font-cond text-[11px] font-bold tracking-[0.12em] text-orange-300 backdrop-blur-sm"
              >
                {AIRCRAFT_INFO[hotas.aircraft].icon}{" "}
                {AIRCRAFT_INFO[hotas.aircraft].name.toUpperCase()} [N]
              </button>
            )}
            {hud && hud.gameMode === "dock" && hud.myDoor > 0 && !hud.rcMode && (
              <button
                type="button"
                aria-label={`Chuck trailer at door ${hud.myDoor} and call the hostler`}
                onClick={() => gameRef.current?.chuckTrailer()}
                className="plate-sm bg-sky-600 px-2 py-1 font-cond text-[11px] font-bold tracking-[0.12em] text-white backdrop-blur-sm"
              >
                🚛 CHUCK TRAILER — CALL HOSTLER
              </button>
            )}
            {/* urgent door alerts stay visible even with panels closed */}
            {!hud?.rcMode && hud?.doors.filter((d) => d.status.includes("waiting") || d.status.includes("ready to pull")).map((d) => (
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
            <div className="plate-sm hud-panel panel-in inline-block max-h-[46dvh] max-w-full overflow-y-auto px-2.5 py-2">
              {hudPanel === "doors" && hud && (
                <div className="flex max-w-xl flex-wrap items-center gap-1.5">
                  {hud.myDoor > 0 && (
                    <span className="bg-[#ff6200] px-2 py-1 text-[11px] font-extrabold text-white">
                      YOUR DOOR {hud.myDoor} · DROP-OFF BOX OUT FRONT
                    </span>
                  )}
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
                  <div className="mt-2 w-full">
                    <div className="font-cond text-[11px] font-bold tracking-[0.18em] text-sky-300">
                      🚛 DISPATCH QUEUE — HOSTLER ACCEPTS / SKIPS
                    </div>
                    {hud.dispatch.length === 0 ? (
                      <div className="mt-1 text-[11px] font-bold text-white/60">
                        Queue clear — chuck a finished trailer to call the hostler.
                      </div>
                    ) : (
                      <div className="mt-1 flex flex-col gap-1">
                        {hud.dispatch.map((j) => (
                          <div
                            key={j.id}
                            className={`flex flex-wrap items-center gap-1.5 px-2 py-1 text-[11px] font-bold ${
                              j.status === "accepted"
                                ? "bg-[#ff6200] text-white"
                                : "bg-white/10 text-white/90"}`}
                          >
                            <span>
                              {j.kind === "pull" ? "⬆ PULL" : "⬇ SPOT"}{" "}
                              {j.trailerNum} · {j.fromLabel} → {j.toLabel} ·{" "}
                              {j.full ? "FULL" : "EMPTY"}{" "}
                              {j.weightLb.toLocaleString()} lb
                              {j.status === "accepted"
                                ? ` · ✓ ${j.acceptedBy}` : ""}
                            </span>
                            {hud.gameMode === "hostler" &&
                              j.status === "queued" && (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Accept dispatch ${j.trailerNum} ${j.fromLabel} to ${j.toLabel}`}
                                  onClick={() =>
                                    gameRef.current?.acceptDispatch(j.id)}
                                  className="bg-emerald-500 px-2 py-0.5 font-extrabold text-black"
                                >
                                  ✓ ACCEPT
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Skip dispatch ${j.trailerNum}`}
                                  onClick={() =>
                                    gameRef.current?.skipDispatch(j.id)}
                                  className="bg-white/20 px-2 py-0.5 font-extrabold text-white"
                                >
                                  SKIP ▸
                                </button>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
              {hudPanel === "radio" && (
                <div className="max-w-xl">
                  <div className="flex flex-wrap gap-1.5">
                    {(hud?.rcMode
                      ? [
                          "On your wing!", "Watch my loop! 🤸",
                          "Race you to the yard!", "Coming in low!",
                          "🛸 Nice flying!", "Vanilla baby!",
                        ]
                      : [
                          "Coming through!", "Brendon's coming!", "Vanilla baby!",
                          "📯 Honk!", "🕺 Dance with Jon", "Door ready to pull!",
                          "Need an empty trailer!", "Spot it straight this time!",
                          "Where's my trailer?",
                        ]).map((t) => (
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
              {hudPanel === "controls" && (
                <ControlsList binds={binds} compact fancy={hud?.fancyLift} />
              )}
              {hudPanel === "crew" && (
                <div className="max-w-xl text-[12px] text-white/90">
                  <div>
                    {hud?.rcMode ? "In the air: " : "On the dock: "}
                    {presentNames.join(" · ")}
                  </div>
                  {roomCode && room.data?.found && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {room.data.players
                        .filter((pl) => pl.active &&
                          pl.playerId !== myPlayerId)
                        .map((pl) => (
                          <button
                            key={pl.playerId}
                            type="button"
                            aria-label={`Spectate ${pl.name}`}
                            onClick={() =>
                              gameRef.current?.spectatePlayer(pl.playerId)}
                            className="plate-sm bg-black/70 px-2 py-1 text-[11px] font-extrabold text-cyan-300"
                          >
                            👁 {pl.name.toUpperCase()}
                            {["drone", "heli", "bubble", "huey", "plane"]
                              .includes(pl.mode) ? " ✈" : ""}
                          </button>
                        ))}
                    </div>
                  )}
                  {hud?.rcMode && roomCode && (
                    <div className="mt-0.5 text-[var(--dim)]">
                      Room code <b className="text-amber-300">{roomCode}</b> —
                      friends join from Co-op → RC Flying with that code,
                      even mid-flight.
                    </div>
                  )}
                  {hud && !hud.rcMode && (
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
          // action prompt sits LOW, separate from the green toast
          // above it (David) — not up in the top HUD stack
          <div className="pointer-events-none fixed inset-x-0 bottom-28 z-20 flex justify-center px-3 sm:bottom-24">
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
                {hud.bark.who === "Damien" ? "SUPERVISOR DAMIEN" : "FEDEX BRENDON"}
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
        <div className="absolute bottom-40 left-2 z-20 sm:left-3">
          <div className={`plate-sm w-40 px-2.5 py-1.5 backdrop-blur-sm ${hud.carrying.overweight && hud.carrying.scanned ? "bg-red-950/85" : "bg-black/70"}`}>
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
                    {hud.carrying.dest === 99 ? "WILL CALL · CUSTOMER PICKUP" : `DOOR ${hud.carrying.dest}`}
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

      {/* toast: green info bar at the TOP (David) — it was
          sitting over the bottom controls/options */}
      {toastVisible && hud?.toast && phase === "playing" && (
        <div key={hud.toast.id} className="toast-in pointer-events-none absolute inset-x-0 top-28 z-20 flex justify-center px-3 sm:top-24">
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

      {/* camera / seatbelt / get off / reset camera: right-side
          rail (David) — out of the middle, thumb-reachable */}
      {phase === "playing" && hud && (
        <div className="absolute top-[30%] right-1.5 z-20 flex w-14 flex-col gap-1 sm:right-2">
          <button
            type="button"
            aria-label={`Camera: ${hud.camera}. Tap to change camera`}
            onClick={() => gameRef.current?.toggleCamera()}
            className="plate-sm bg-black/60 px-1 py-1.5 text-[10px] leading-tight font-bold text-white backdrop-blur-sm"
          >
            🎥 CAM
            <span className="block text-[8.5px] leading-tight font-semibold break-words text-amber-300">{hud.camera}</span>
          </button>
          {hud.mode === "drive" && hud.gameMode === "dock" && (
            <button
              type="button"
              aria-label={hud.seatbelt ? "Seatbelt on. Tap to unbuckle" : "Seatbelt off. Tap to buckle"}
              onClick={() => gameRef.current?.toggleSeatbelt()}
              className={`plate-sm px-1 py-1.5 text-[10px] leading-tight font-bold backdrop-blur-sm ${hud.seatbelt ? "bg-emerald-900/80 text-emerald-100" : "bg-red-800/90 text-red-50"}`}
            >
              {hud.seatbelt ? "✓ BELT" : "✗ BELT"}
            </button>
          )}
          <button
            type="button"
            aria-label={hud.mode === "drive"
              ? (hud.gameMode === "hostler" ? "Get out of the semi" : "Get off the lift")
              : (hud.gameMode === "hostler" ? "Get back in the semi" : "Get back on the lift")}
            onClick={() => gameRef.current?.toggleMount()}
            className="plate-sm bg-[#4d148c]/85 px-1 py-1.5 text-[10px] leading-tight font-bold text-white backdrop-blur-sm"
          >
            {hud.mode === "drive"
              ? `🚶 OFF [${binds.mount.toUpperCase()}]`
              : `🚜 ON [${binds.mount.toUpperCase()}]`}
          </button>
          <button
            type="button"
            aria-label="Reset camera view"
            onClick={() => gameRef.current?.resetCamera()}
            className="plate-sm bg-black/60 px-1 py-1.5 text-[10px] leading-tight font-bold text-white backdrop-blur-sm"
          >
            ⟲ CAM [V]
          </button>
        </div>
      )}

      {/* WARDOGS flight instruments while flying */}
      {phase === "playing" && hud?.drone.active && (
        <FlightHud drone={hud.drone} />
      )}

      {/* ---------- touch / mouse controls (hidden while flying:
          forklift buttons don't fly the aircraft and they buried
          the flight instruments) ---------- */}
      {phase === "playing" && hud && !hud.drone.active && (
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
          {/* dock radio: station switcher at the center dock stand */}
          {hud.radio.nearStand && (
            <div className="mb-2 flex justify-center px-3">
              <div className="plate hud-panel panel-in px-3 py-2">
                <div className="font-cond text-center text-[11px] font-bold tracking-[0.18em] text-orange-400">
                  📻 DOCK RADIO — {hud.radio.station === "off"
                    ? "OFF"
                    : `${hud.radio.label.toUpperCase()} · ${
                      hud.radio.playing ? "LIVE" : "CONNECTING…"}`}
                </div>
                <div className="mt-1.5 flex max-w-[92vw] flex-wrap justify-center gap-1.5">
                  {RADIO_STATIONS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`Radio station ${s.genre}: ${s.label}`}
                      aria-pressed={hud.radio.station === s.id}
                      onClick={() => changeRadioStation(s.id)}
                      className={`plate-sm px-3 py-2 text-[13px] font-extrabold ${
                        hud.radio.station === s.id
                          ? "bg-[#ff6200] text-white"
                          : "bg-white/10 text-white"
                      }`}
                    >
                      {s.genre.toUpperCase()}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="Radio off"
                    aria-pressed={hud.radio.station === "off"}
                    onClick={() => changeRadioStation("off")}
                    className={`plate-sm px-3 py-2 text-[13px] font-extrabold ${
                      hud.radio.station === "off"
                        ? "bg-[#ff6200] text-white"
                        : "bg-white/10 text-white"
                    }`}
                  >
                    OFF
                  </button>
                  <button
                    type="button"
                    aria-label="Restart dock radio"
                    onClick={() => changeRadioStation(
                      hud.radio.station === "off"
                        ? "paradise-rock" : hud.radio.station)}
                    className="plate-sm bg-white/10 px-3 py-2 text-[13px] font-extrabold text-white"
                  >
                    ↻ RESTART
                  </button>
                </div>
                <label className="mt-2 flex items-center justify-center gap-2 text-[12px] font-semibold text-white/85">
                  🔊 Volume
                  <input
                    type="range"
                    aria-label="Dock radio volume"
                    min={0}
                    max={100}
                    value={Math.round(radioVol * 100)}
                    onChange={(e) => changeRadioVol(Number(e.target.value) / 100)}
                    className="w-36 accent-[#ff6200]"
                  />
                  <span className="tnum w-9">{Math.round(radioVol * 100)}%</span>
                </label>
              </div>
            </div>
          )}
          {/* hostler procedure: separate labelled options, each
              with its own key — glad hands / chocks / kingpin are
              never one confused prompt (David) */}
          {hud.hostlerOptions.length > 0 && (
            <div className="mb-2 flex flex-wrap items-stretch justify-center gap-1.5 px-3">
              {hud.hostlerOptions.map((opt, i) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-label={`${opt.label} — ${opt.sub}`}
                  onClick={(e) => { e.currentTarget.blur(); gameRef.current?.pressHostlerOption(opt.id); }}
                  className={`plate-sm px-3 py-1.5 text-left shadow-[0_6px_20px_rgba(0,0,0,0.5)] ${
                    opt.next
                      ? "bg-[#ff6200] active:bg-[#e05500]"
                      : opt.done
                        ? "bg-emerald-900/85 active:bg-emerald-800"
                        : "bg-black/75 backdrop-blur-sm active:bg-black/60"
                  }`}
                >
                  <span className="font-cond flex items-center gap-1.5 text-base leading-tight font-bold tracking-wide text-white">
                    <span className={opt.done ? "text-emerald-300" : "text-white/50"}>
                      {opt.done ? "✓" : `${i + 1}.`}
                    </span>
                    {opt.label}
                    <Keycap k={opt.key} />
                  </span>
                  <span className="block pl-5 text-[10px] font-semibold tracking-wider text-white/60 uppercase">
                    {opt.done ? "done" : opt.sub}
                  </span>
                </button>
              ))}
            </div>
          )}
          {/* contextual action */}
          {hud.actionLabel && (
            <div className="mb-2 flex justify-center px-3">
              <button
                type="button"
                aria-label={hud.actionLabel}
                onClick={(e) => { e.currentTarget.blur(); gameRef.current?.pressAction(); }}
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
                {hud.mode === "drive" && hud.fancyLift && (
                  <HoldButton
                    label="Drift and boost"
                    onHold={(v) => {
                      if (gameRef.current) {
                        gameRef.current.touch.drift = v ? 1 : 0;
                      }
                    }}
                  >
                    <span className="leading-none">👑<span className="block text-[9px] font-bold tracking-wider">DRIFT</span></span>
                  </HoldButton>
                )}
                {hud.mode === "drive" ? (
                  <button
                    type="button"
                    aria-label="Horn"
                    onPointerDown={() => gameRef.current?.horn()}
                    className="plate-sm h-14 w-12 bg-black/70 text-xl text-amber-300 backdrop-blur-sm active:bg-amber-400/40 sm:h-16 sm:w-14"
                  >
                    <span className="leading-none">📯<span className="block text-[9px] font-bold tracking-wider">HORN [H]</span></span>
                  </button>
                ) : (
                  <div className="plate-sm flex h-14 w-12 items-center justify-center bg-black/70 text-center text-[10px] font-bold text-amber-200 backdrop-blur-sm sm:h-16 sm:w-14">
                    {hud.carryingBoard ? "🪵 BOARD" : "🚶 ON FOOT"}
                  </div>
                )}
              </div>
            </div>

            {/* hydraulics + drive */}
            <div className="flex items-end gap-2">
              {hud.mode === "drive" && hud.gameMode === "dock" && (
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
        </div>
      )}

      {/* ---------- boot / loading: one screen, fits any resolution ---------- */}
      {boot !== "done" && (
        <button
          type="button"
          aria-label="Skip loading"
          onClick={() => setBoot("done")}
          className="boot-door absolute inset-0 z-50 flex flex-col items-center justify-center px-4 py-6 text-center"
        >
          <div className="w-full max-w-[34rem]">
            <div className="hazard mx-auto h-2 w-[min(70vw,18rem)]" />
            <div className="font-cond mt-5 text-[clamp(0.7rem,2.6vw,0.85rem)] font-bold tracking-[0.45em] text-[#b78bff]">
              DG-SCRIPTS PRESENTS
            </div>
            <div className="fl-logo-in font-cond mt-1 text-[clamp(2.6rem,11.5vw,6rem)] whitespace-nowrap leading-[0.95] font-extrabold tracking-wide text-white">
              FREIGHT<span className="text-[#ff6200]">LIFE</span>
            </div>
            <p className="mx-auto mt-2 max-w-[26rem] text-[clamp(0.8rem,3vw,0.95rem)] text-white/70">
              Team cross-dock shift — break the inbound, run the
              dimensioner, load the outbound before cutoff.
            </p>
            <div className="mx-auto mt-7 w-full max-w-[26rem]">
              <div className="relative h-3.5 overflow-hidden border border-white/25 bg-white/10">
                <div
                  className="h-full bg-gradient-to-r from-[#4d148c] to-[#ff6200] transition-all duration-150"
                  style={{ width: `${loadPct}%` }}
                />
                <div className="fl-sweep absolute top-0 h-full w-10 bg-white/40" />
              </div>
              <div className="font-cond tnum mt-2 flex items-baseline justify-between text-[clamp(0.95rem,3.6vw,1.15rem)] font-bold">
                <span className="text-white/85">
                  {loadPct < 35
                    ? "Spotting trailers…"
                    : loadPct < 65
                      ? "Warming up the dimensioner…"
                      : loadPct < 90
                        ? "Brendon is clocking in…"
                        : "Crew at the wall…"}
                </span>
                <span className="text-amber-300">{Math.floor(loadPct)}%</span>
              </div>
              <p className="mt-3 text-[12.5px] leading-snug text-white/55">
                {[
                  "Dock tip: tap the lift key to inch the forks — hold to travel. Small taps make smooth pickups and set-downs.",
                  "Dock tip: skid highlights show while you're driving the lift — line the blades up with the green openings.",
                  "Hostler tip: just back under the trailer nose — she connects on the kingpin by herself. Then tug test, crank gear up, glad hands on, pull chocks.",
                  "Hostler tip: unhooking is a checklist — gear down, glad hands off, chock wheels, then pull the kingpin on the driver side.",
                  "Dock tip: Brendon barks from wherever he's standing — turn toward him to hear where he is.",
                  "Crew tip: co-op is a room code — create one, share the code, everybody loads their own door. Esc opens Graphics, Audio and Controls.",
                ][Math.min(5, Math.floor(loadPct / 17))] ?? ""}
              </p>
            </div>
            <div className="hazard mx-auto mt-7 h-2 w-[min(70vw,18rem)]" />
            <div className="fl-blink mt-4 text-[11px] font-bold tracking-[0.25em] text-white/50">
              TAP TO SKIP
            </div>
          </div>
        </button>
      )}

      {/* ---------- menu: compact tabbed panel. Bottom sheet on phones,
          docked left on wide screens so the character preview beside
          the lift stays visible; content scrolls inside the panel,
          never the page, at any resolution. ---------- */}
      {phase === "menu" && boot === "done" && menuTab !== "garage" && (
        <div className="pt-safe pb-safe absolute inset-0 z-30">
          <div className="flex h-full items-end justify-center p-2 sm:items-center sm:p-4 lg:justify-start lg:p-6">
            <div className={`plate fl-door-glow rise-in flex w-full max-w-[36rem] flex-col bg-[#14161c]/97 shadow-[0_18px_50px_rgba(0,0,0,0.65)] lg:w-[min(56rem,52vw)] lg:max-w-none xl:w-[min(58rem,50vw)] max-h-full`}>
              <div className="hazard h-2 shrink-0" />
              <div className="shrink-0 px-4 pt-3 sm:px-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <div className="font-cond text-[10px] font-bold tracking-[0.35em] text-[#b78bff]">
                    DG-SCRIPTS
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      aria-label={`${playerLog.data?.onlineCount ?? 0} players online`}
                      className="plate-sm flex shrink-0 items-center gap-1.5 bg-white/10 px-2 py-1 text-[12px] font-extrabold text-white"
                    >
                      <span className={`inline-block h-2 w-2 rounded-full ${(playerLog.data?.onlineCount ?? 0) > 0 ? "bg-emerald-400" : "bg-zinc-500"}`} />
                      {playerLog.data?.onlineCount ?? 0} ONLINE
                    </span>
                    <button
                      type="button"
                      aria-label={musicMuted
                        ? "Unmute menu music"
                        : musicPlaying
                          ? "Mute menu music"
                          : "Play menu music"}
                      aria-pressed={musicMuted}
                      onPointerDown={() => {
                        musicTapWasPlayingRef.current = musicPlaying;
                      }}
                      onKeyDown={() => {
                        musicTapWasPlayingRef.current = musicPlaying;
                      }}
                      onClick={toggleMusicMute}
                      className="plate-sm shrink-0 bg-white/10 px-2 py-1 text-[13px] leading-none text-white"
                    >
                      {musicMuted ? "🔇" : "🎵"}
                    </button>
                  </div>
                </div>
                <h1
                  className="font-cond text-[clamp(2.4rem,9vw,3.6rem)] lg:text-[4.4rem] leading-none font-extrabold tracking-wide text-white"
                  onClick={() => setLogoTaps((v) => Math.min(v + 1, 7))}
                >
                  FREIGHT<span className="text-[#ff6200]">LIFE</span>
                </h1>
                {logoTaps >= 7 && !isAdmin && (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      {...FIELDS.adminUnlock.code}
                      aria-label="Admin code"
                      value={codeEntry}
                      onChange={(e) => setCodeEntry(e.target.value.slice(0, 32))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void tryAdminCode();
                      }}
                      placeholder="code"
                      className="min-w-0 flex-1 bg-white/10 px-3 py-2 font-mono text-sm font-bold text-white placeholder:text-[var(--dim)] focus:outline-2 focus:outline-[#ff6200]"
                    />
                    <button
                      type="button"
                      aria-label="Unlock admin lift"
                      onClick={() => void tryAdminCode()}
                      className="plate-sm shrink-0 bg-[#4d148c] px-3 py-2 text-[12px] font-extrabold text-white"
                    >
                      UNLOCK
                    </button>
                    {codeError && (
                      <span className="text-[11px] font-bold text-red-300">
                        {codeError}
                      </span>
                    )}
                  </div>
                )}
                <div
                  className="mt-3 flex gap-1"
                  role="tablist"
                  aria-label="Menu sections"
                >
                  {([
                    ["play", "▶ PLAY"],
                    ["coop", roomCode
                      ? `👥 CO-OP · ${roomCode}`
                      : "👥 CO-OP"],
                    ["settings", "⚙ SETTINGS"],
                    ["extras", "✦ EXTRAS"],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={menuTab === id || (id === "extras" && (menuTab as string) !== "play" && (menuTab as string) !== "coop" && (menuTab as string) !== "settings")}
                      aria-label={`Menu: ${label}`}
                      onClick={() => {
                        setMenuTab(id);
                      }}
                      className={`font-cond plate-sm flex min-h-12 min-w-0 flex-1 items-center justify-center px-1 py-2.5 text-center text-[clamp(0.85rem,3.6vw,1.15rem)] leading-tight font-extrabold tracking-wide break-words ${
                        menuTab === id || (id === "extras" && (menuTab as string) !== "play" && (menuTab as string) !== "coop" && (menuTab as string) !== "settings")
                          ? "bg-[#ff6200] text-white"
                          : "bg-white/8 text-white/75"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div key={menuTab} className="panel-in min-h-0 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
                {menuTab === "play" && (
                  <div className="lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start lg:gap-x-5 xl:gap-x-6">
                    <div className="min-w-0">
                    <div className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                      CHARACTER
                    </div>
                    <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                      {([
                        ["david", "David"], ["noah", "Noah"], ["bryant", "Bryant"],
                        ["marcus", "Marcus"], ["brendon", "Brendon"],
                        ["brock", "Driver Brock"], ["jeremy", "Driver Jeremy"],
                      ] as const).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-label={`Play as ${label}`}
                          aria-pressed={character === id}
                          onClick={() => {
                            setCharacter(id);
                            try { localStorage.setItem("forklift-character", id); } catch { /* noop */ }
                            gameRef.current?.setCharacter(id, vest);
                            pushLobby(id, role, vest, ready);
                          }}
                          className={`flex min-h-11 min-w-0 items-center justify-center px-1 py-2 text-center text-[11px] leading-tight font-bold break-words sm:text-[13px] lg:min-h-12 lg:text-[13px] xl:text-sm ${
                            character === id ? "bg-[#ff6200] text-white" : "bg-white/8 text-white"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="flex items-center gap-1.5" aria-label="Vest colour">
                        <span className="text-[11px] font-bold text-white/80">VEST</span>
                        {["#d7e021", "#ff6200", "#2ecc71", "#38b6ff", "#ff5fa2", "#f5c518"].map((c, i) => (
                          <button
                            key={c}
                            type="button"
                            aria-label={`Vest colour ${i + 1}`}
                            aria-pressed={vest === i}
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
                      <span className="text-[11.5px] text-[var(--dim)]">
                        {character === "brendon"
                          ? "You run the dock — Damien supervises."
                          : character === "brock"
                            ? "Sheesh."
                            : character === "jeremy"
                              ? "Camo bucket hat, tattoo sleeve."
                              : ""}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      <span className="text-[11px] font-bold text-white/80">
                        LIFT
                      </span>
                      {LIFT_COLORS.map((c, i) => (
                        <button
                          key={c.name}
                          type="button"
                          aria-label={`Lift colour: ${c.name}`}
                          aria-pressed={lift === i}
                          onClick={() => changeLift(i)}
                          className={`h-6 w-6 rounded-full border-2 ${lift === i ? "border-white" : "border-white/25"}`}
                          style={{ background: c.css }}
                        />
                      ))}
                      {isAdmin && (
                        <button
                          type="button"
                          aria-label="Admin lift"
                          aria-pressed={lift === FANCY_LIFT}
                          onClick={() => changeLift(FANCY_LIFT)}
                          className={`plate-sm px-2 py-1 text-[11px] font-extrabold text-white ${lift === FANCY_LIFT ? "bg-[#ff2fd6]" : "bg-[#4d148c]"}`}
                          style={{
                            backgroundImage: lift === FANCY_LIFT
                              ? "linear-gradient(90deg,#ff2fd6,#7a2fd0,#22d3ee)"
                              : undefined,
                          }}
                        >
                          👑 ADMIN
                        </button>
                      )}
                      <span className="text-[11.5px] text-[var(--dim)]">
                        {lift === FANCY_LIFT && isAdmin
                          ? "Rainbow paint, light trails, 24 mph. SHIFT drifts + boosts."
                          : (LIFT_COLORS[lift]?.name ?? "")}
                      </span>
                    </div>


                    <input
                      {...FIELDS.createRoom.name}
                      aria-label="Your name on the dock"
                      value={name}
                      onChange={(e) => setName(e.target.value.slice(0, 24))}
                      placeholder={`Name on the dock (default: ${characterLabel})`}
                      className="mt-3 w-full bg-white/10 px-3 py-2.5 text-base font-semibold text-white placeholder:text-[var(--dim)] focus:outline-2 focus:outline-[#ff6200]"
                    />
                    <button
                      type="button"
                      aria-label="Open the garage to customize your lift and aircraft"
                      onClick={() => setMenuTab("garage")}
                      className="plate-sm mt-2 w-full bg-[#4d148c] px-5 py-2.5 text-left"
                    >
                      <span className="font-cond block text-[clamp(1rem,4.6vw,1.25rem)] leading-tight font-extrabold tracking-wide text-white">
                        🎨 GARAGE — CUSTOMIZE
                      </span>
                      <span className="block text-[12px] font-semibold text-white/85">
                        Paint, accessories and looks for your lift and every aircraft.
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Start shift as ${characterLabel}`}
                      onClick={() => startShift()}
                      className="plate-sm mt-2 w-full bg-[#ff6200] px-5 py-3.5"
                    >
                      <span className="font-cond block text-[clamp(1.2rem,5.6vw,1.7rem)] leading-tight font-extrabold tracking-wide break-words text-white lg:text-[1.5rem] xl:text-[1.65rem]">
                        🏗 FORKLIFT — DOCK WORKER ▸
                      </span>
                    </button>
                    </div>
                    <div className="min-w-0">
                    <button
                      type="button"
                      aria-label={`Start solo hostler shift as ${characterLabel}`}
                      onClick={() => startShift("hostler")}
                      className="plate-sm mt-2 w-full bg-[#4d148c] px-5 py-3"
                    >
                      <span className="font-cond block text-[clamp(1rem,4.6vw,1.35rem)] leading-tight font-extrabold tracking-wide break-words text-white lg:text-[1.15rem] xl:text-[1.3rem]">
                        🚛 HOSTLER — DAY-CAB SEMI ▸
                      </span>
                    </button>
                    <p className="mt-2 text-[12px] leading-snug text-[var(--dim)]">
                      Break inbound, dimension every skid, load your
                      door before cutoff. Team game?{" "}
                      <button
                        type="button"
                        aria-label="Open co-op menu"
                        onClick={() => setMenuTab("coop")}
                        className="font-bold text-amber-300 underline"
                      >
                        Create or join a co-op room
                      </button>
                      .
                    </p>
                    {(shift.data?.scores.length ?? 0) > 0 && (
                      <div className="mt-3 border-t border-white/10 pt-2">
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
                )}


                {menuTab === "coop" && (
                  <div>
                    <div className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                      {coopUiMode === "rc"
                        ? "CO-OP — RC FLYING 🛸"
                        : "CO-OP — FORKLIFT JOB"}
                    </div>
                    {!roomCode && (
                      <div className="mt-2 grid grid-cols-2 gap-1.5" role="group" aria-label="Co-op game type">
                        {([
                          ["shift", "🏗 FORKLIFT JOB"],
                          ["rc", "🛸 RC FLYING"],
                        ] as const).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            aria-label={`Co-op type: ${label}`}
                            aria-pressed={coopMode === id}
                            onClick={() => setCoopMode(id)}
                            className={`plate-sm min-w-0 px-2.5 py-2.5 text-[13px] leading-tight font-extrabold break-words ${
                              coopMode === id
                                ? (id === "rc" ? "bg-[#0e7490] text-white" : "bg-[#4d148c] text-white")
                                : "bg-white/8 text-white"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="mt-1.5 text-[12px] leading-snug text-[var(--dim)]">
                      {coopUiMode === "rc" ? (
                        <>
                          Everyone flies together — no clock. Share
                          the code; joining mid-flight drops you in
                          with the crew. You're{" "}
                          <b className="text-white">{characterLabel}</b>.
                        </>
                      ) : (
                        <>
                          Create a room, share the code, host starts.
                          AI fills empty roles. You're{" "}
                          <b className="text-white">{characterLabel}</b> —
                          change character on the Play tab.
                        </>
                      )}
                    </p>
                    {coopUiMode === "rc" ? (
                      <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {AIRCRAFT_BUTTONS.map(({ id, label }) => (
                          <button
                            key={id}
                            type="button"
                            aria-label={`Fly the ${label.replace(/^\S+\s/, "")}`}
                            aria-pressed={hotas.aircraft === id}
                            onClick={() => changeHotas({ aircraft: id })}
                            className={`min-w-0 px-2.5 py-2.5 text-[13px] leading-tight font-bold break-words ${
                              hotas.aircraft === id
                                ? "bg-[#0e7490] text-white"
                                : "bg-white/8 text-white"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                        {([
                          ["dock", "Dock Worker"], ["hostler", "Hostler"],
                        ] as const).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            aria-label={`Role: ${label}`}
                            aria-pressed={role === id}
                            onClick={() => {
                              setRole(id);
                              pushLobby(character, id, vest, ready);
                            }}
                            className={`min-w-0 px-2.5 py-2.5 text-[13px] leading-tight font-bold break-words ${
                              role === id ? "bg-[#4d148c] text-white" : "bg-white/8 text-white"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                    {!roomCode ? (
                      <div className="mt-3">
                        {coopMode === "shift" && (
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--dim)]">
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
                          <label className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--dim)]">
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
                        </div>
                        )}
                        <button
                          type="button"
                          aria-label={coopMode === "rc"
                            ? "Create co-op RC flying room"
                            : "Create co-op room"}
                          onClick={createRoom}
                          className={`plate-sm mt-2 w-full px-4 py-3 text-[14px] font-extrabold text-white ${
                            coopMode === "rc" ? "bg-[#0e7490]" : "bg-emerald-700"
                          }`}
                        >
                          {coopMode === "rc"
                            ? "🛸 CREATE RC ROOM"
                            : "CREATE ROOM"}
                        </button>
                        <div className="mt-2 flex gap-2">
                          <input
                            {...FIELDS.joinRoom.code}
                            aria-label="Room code to join"
                            value={joinCode}
                            onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 8))}
                            placeholder="CODE"
                            className="min-w-0 flex-1 bg-white/10 px-3 py-2.5 text-center font-mono text-base font-bold tracking-[0.25em] text-white placeholder:text-[var(--dim)]"
                          />
                          <button
                            type="button"
                            aria-label="Join co-op room by code"
                            onClick={joinRoom}
                            className="plate-sm shrink-0 bg-sky-700 px-5 py-2.5 text-[14px] font-extrabold text-white"
                          >
                            JOIN ROOM
                          </button>
                        </div>
                        <p className="mt-1.5 text-[12px] leading-snug text-[var(--dim)]">
                          Joining a friend? Just type their code — an
                          RC code drops you into RC flying, a shift
                          code into the team shift. Works mid-flight
                          and mid-shift too.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[12px] font-semibold text-[var(--dim)]">ROOM CODE</span>
                          <span className="bg-black/60 px-3 py-1 font-mono text-2xl font-extrabold tracking-[0.3em] text-amber-300">
                            {roomCode}
                          </span>
                          <button
                            type="button"
                            aria-label="Leave room"
                            onClick={leaveRoom}
                            className="bg-white/8 px-2.5 py-1.5 text-[12px] font-bold text-white"
                          >
                            Leave
                          </button>
                        </div>
                        <p className="mt-1 text-[12px] text-[var(--dim)]">
                          {coopUiMode === "rc"
                            ? "🛸 RC flying room — share the code and friends join the session from their own device, even after you've started flying."
                            : "Share the code — friends join from their own device."}
                          {room?.data?.state === "running"
                            ? (coopUiMode === "rc"
                              ? " Session is live — you're in the air!"
                              : " Shift is live!")
                            : " Waiting in lobby."}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {(room?.data?.players ?? []).map((p) => (
                            <span
                              key={p.playerId}
                              className={`px-2.5 py-1.5 text-[12px] font-semibold ${p.active ? "bg-white/10 text-white" : "bg-white/5 text-[var(--dim)]"}`}
                            >
                              {p.isHost ? "👑 " : ""}{p.name} · {p.character} · {p.role === "rc" ? "pilot 🛸" : p.role}
                              {p.ready ? " ✓ ready" : " …"}
                              {p.playerId === myPlayerId ? " (you)" : ""}
                            </span>
                          ))}
                          {coopUiMode !== "rc" &&
                            !room?.data?.players.some((p) => p.role === "hostler" && p.active) && (
                            <span className="bg-white/5 px-2.5 py-1.5 text-[12px] font-semibold text-[var(--dim)]">
                              Walt (AI) · hostler — fills in until a human takes it
                            </span>
                          )}
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            aria-label={ready ? "Not ready" : "Ready up"}
                            onClick={() => {
                              const next = !ready;
                              setReady(next);
                              pushLobby(character, role, vest, next);
                            }}
                            className={`px-3 py-2.5 text-[12px] font-extrabold ${ready ? "bg-emerald-700 text-white" : "bg-white/10 text-white"}`}
                          >
                            {ready ? "✓ READY" : "READY UP"}
                          </button>
                          {isHost && room?.data?.state !== "running" && (
                            <button
                              type="button"
                              aria-label={coopUiMode === "rc"
                                ? "Host: start co-op RC flying"
                                : "Host: start team shift"}
                              onClick={hostStart}
                              className={`plate-sm flex-1 px-4 py-2.5 text-[13px] font-extrabold text-white ${
                                coopUiMode === "rc" ? "bg-[#0e7490]" : "bg-[#ff6200]"
                              }`}
                            >
                              {coopUiMode === "rc"
                                ? "HOST: START RC FLYING 🛸 ▸"
                                : "HOST: START TEAM SHIFT ▸"}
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
                      <p role="alert" className="mt-2 text-[12px] font-semibold text-red-300">
                        {roomError}
                      </p>
                    )}
                  </div>
                )}

                {menuTab === "extras" && (
                  <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6">
                    <div className="min-w-0">
                      <div className="font-cond text-sm font-extrabold tracking-[0.2em] text-amber-300">
                        🛸 RC FLYING
                      </div>
                    <div className="mt-2 font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                      PICK YOUR AIRCRAFT
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {AIRCRAFT_BUTTONS.map(({ id, label, bg, blurb }) => (
                        <button
                          key={id}
                          type="button"
                          aria-label={`Start flying fun mode in the ${AIRCRAFT_INFO[id].name} — ${blurb}`}
                          onClick={() => {
                            changeHotas({ aircraft: id });
                            startRc();
                          }}
                          className={`plate-sm ${bg} min-w-0 px-3 py-2.5 text-left ${id === "plane" ? "col-span-2" : ""}`}
                        >
                          <span className="font-cond block text-[clamp(0.95rem,4.2vw,1.15rem)] leading-tight font-extrabold tracking-wide break-words text-white lg:text-[1.05rem]">
                            {label}
                          </span>
                          <span className="block text-[11px] font-semibold text-white/85">
                            {blurb}
                          </span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Co-op RC flying: create or join a room with a code"
                      onClick={() => {
                        setCoopMode("rc");
                        setMenuTab("coop");
                      }}
                      className="plate-sm mt-1.5 w-full min-w-0 bg-[#155e75] px-2.5 py-2.5"
                    >
                      <span className="font-cond block text-[clamp(0.95rem,4.2vw,1.15rem)] leading-tight font-extrabold tracking-wide break-words text-white lg:text-[1.08rem]">
                        👥 CO-OP RC FLYING — CREATE OR JOIN
                      </span>
                    </button>
                    <p className="mt-1.5 text-[12px] leading-snug text-[var(--dim)]">
                      Whole building and yard open. K autorotation ·
                      C cockpit · M swap aircraft.
                    </p>
                    <HotasChip onOpen={() => setMenuTab("settings")} />
                    </div>
                    <div className="mt-4 min-w-0 lg:mt-0">
                      <div className="font-cond text-sm font-extrabold tracking-[0.2em] text-amber-300">
                        MORE
                      </div>
                      <div className="plate-sm mt-1.5 bg-white/5 px-4 py-3.5 text-left">
                        <span className="font-cond block text-lg leading-tight font-extrabold tracking-wide text-white">
                          🏆 CREDITS
                        </span>
                        <span className="mt-1 block text-[12px] leading-snug font-semibold text-white/85">
                          FreightLife by DG-Scripts — David's cross-dock.
                          Cast: David, Noah, Bryant, Marcus, Brendon, Damien,
                          Chantelle, Jon, Driver Brock, Driver Jeremy, Walt, Ray, Tom, Rico.
                          Supervisor voice: Brendon (Damien, deeper, when
                          you're Brendon). Dock radio: Radio Paradise Rock
                          and friends. Built with Muse. Build {BUILD_STAMP}.
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label="Open the crew log"
                        onClick={() => {
                          setMenuTab("log");
                          sendPresence(activityRef.current);
                          window.setTimeout(() => {
                            void queryClient.invalidateQueries(
                              { queryKey: ["playerLog"] });
                          }, 350);
                        }}
                        className="plate-sm mt-1.5 w-full bg-white/10 px-4 py-3.5 text-left"
                      >
                        <span className="font-cond block text-lg leading-tight font-extrabold tracking-wide text-white">
                          📋 CREW LOG
                        </span>
                        <span className="block text-[12px] font-semibold text-white/85">
                          Who's on the dock now and who played recently.
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {menuTab === "log" && (
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="font-cond text-xs font-bold tracking-[0.2em] text-amber-300">
                        CREW LOG — WHO'S PLAYING
                      </div>
                      <button
                        type="button"
                        aria-label="Refresh player log"
                        onClick={() => {
                          sendPresence(activityRef.current);
                          window.setTimeout(() => {
                            void queryClient.invalidateQueries(
                              { queryKey: ["playerLog"] });
                          }, 350);
                        }}
                        className="shrink-0 bg-white/8 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        ⟲ REFRESH
                      </button>
                    </div>
                    <p className="mt-1 text-[12px] leading-snug text-[var(--dim)]">
                      {playerLog.data
                        ? `${playerLog.data.onlineCount} on the dock now · ${playerLog.data.totalPlayers} ${playerLog.data.totalPlayers === 1 ? "person has" : "people have"} played.`
                        : "Checking the dock…"}
                    </p>
                    {playerLog.isError && (
                      <p role="alert" className="mt-2 text-[12px] font-semibold text-red-300">
                        Couldn't load the log — tap Refresh.
                      </p>
                    )}
                    {playerLog.data && playerLog.data.players.length === 0 && (
                      <p className="mt-3 bg-white/5 px-3 py-3 text-[13px] text-[var(--dim)]">
                        Nobody in the log yet. You're clocked in as{" "}
                        <b className="text-white">{displayName}</b> — hit
                        Refresh and you'll be the first name on the board.
                      </p>
                    )}
                    <div className="mt-2 flex flex-col gap-1">
                      {(playerLog.data?.players ?? []).map((p, i) => (
                        <div
                          key={`${p.name}-${p.firstSeenMs}-${i}`}
                          className={`flex items-center gap-2.5 px-2.5 py-2 ${
                            p.online ? "bg-white/10" : "bg-white/5"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                              p.online
                                ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                                : "bg-white/25"
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[14px] leading-snug font-bold break-words text-white">
                              {p.name}
                              {p.isYou && (
                                <span className="text-amber-300"> (you)</span>
                              )}
                              {p.character && (
                                <span className="font-semibold text-[var(--dim)]">
                                  {" "}· as {characterName(p.character)}
                                </span>
                              )}
                            </div>
                            <div className="text-[11.5px] leading-snug break-words text-[var(--dim)]">
                              {p.online
                                ? ACTIVITY_LABEL[p.activity] ?? p.activity
                                : `last seen ${agoLabel(p.lastSeenMs, playerLog.data?.serverNowMs ?? Date.now())} · ${ACTIVITY_LABEL[p.activity] ?? p.activity}`}
                              {p.shifts > 0 &&
                                ` · ${p.shifts} ${p.shifts === 1 ? "shift" : "shifts"}`}
                              {p.visits > 1 && ` · ${p.visits} visits`}
                              {p.lastLoads >= 0 &&
                                ` · last shift ${p.lastLoads} loads`}
                              {p.bestGrade && ` · best grade ${p.bestGrade}`}
                            </div>
                          </div>
                          <span
                            className={`font-cond shrink-0 text-[13px] font-bold ${
                              p.online ? "text-emerald-300" : "text-[var(--dim)]"
                            }`}
                          >
                            {p.online
                              ? "ON NOW"
                              : agoLabel(p.lastSeenMs, playerLog.data?.serverNowMs ?? Date.now())}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-[11.5px] leading-snug text-[var(--dim)]">
                      Everyone who opens FreightLife clocks in here under
                      the name on their dock badge. Green dot = playing
                      right now.
                    </p>
                  </div>
                )}

                {menuTab === "settings" && (
                  <div className="flex flex-col gap-1.5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-3">
                    <div className="bg-emerald-900/40 px-3 py-2 text-[12px] font-semibold text-emerald-200">
                      💾 Settings save automatically.
                      <div className="tnum mt-0.5 text-[11px] font-normal text-emerald-200/70">
                        Build {BUILD_STAMP}
                      </div>
                    </div>
                    <div className="bg-white/5 px-3 py-2">
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-bold text-white">Brendon's voice</div>
                          <div className="text-[11.5px] leading-snug text-[var(--dim)]">
                            {voiceOn
                              ? "Comes from Brendon himself on the dock."
                              : "Silent. His banner still shows."}
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={voiceOn}
                          aria-label={`Brendon's voice: ${voiceOn ? "on" : "off"}`}
                          onClick={toggleVoice}
                          className={`plate-sm shrink-0 px-3 py-1.5 text-[12px] font-extrabold ${
                            voiceOn ? "bg-emerald-800 text-emerald-100" : "bg-white/10 text-white/70"
                          }`}
                        >
                          {voiceOn ? "✓ ON" : "OFF"}
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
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
                          ▶ TEST VOICE
                        </button>
                      </div>
                      <span role="status" className="mt-1 block text-[12px] font-semibold text-emerald-300">
                        {voiceStatus}
                      </span>
                    </div>
                    <div className="bg-white/5 px-3 py-2">
                      <div className="text-[13px] font-bold text-white">
                        📻 Dock radio — live stations
                      </div>
                      <div className="text-[11.5px] leading-snug text-[var(--dim)]">
                        Live radio from Chantelle's dock stand —
                        walk up to it on foot to switch stations.
                        Party = party lights 🎉
                        {hud?.radio.station && hud.radio.station !== "off"
                          ? ` Now: ${hud.radio.label}.`
                          : " Currently off."}
                      </div>
                      <label className="mt-2 flex items-center gap-2 text-[12px] font-semibold text-[var(--dim)]">
                        Volume
                        <input
                          type="range"
                          aria-label="Dock radio volume"
                          min={0}
                          max={100}
                          value={Math.round(radioVol * 100)}
                          onChange={(e) => changeRadioVol(Number(e.target.value) / 100)}
                          className="w-28 accent-[#ff6200]"
                        />
                        <span className="tnum">{Math.round(radioVol * 100)}%</span>
                      </label>
                    </div>
                    <SettingToggle
                      label="OSHA warnings"
                      desc="Brendon barks violations and safety points count. Off = just load."
                      on={osha}
                      onToggle={() => flipSetting(osha, setOsha, "forklift-osha",
                        (v) => gameRef.current?.setOsha(v))}
                    />
                    <SettingToggle
                      label="Auto first-person"
                      desc="Lining up on freight swaps to the operator view; C or drag overrides."
                      on={autoFp}
                      onToggle={() => flipSetting(autoFp, setAutoFp, "forklift-auto-fp",
                        (v) => gameRef.current?.setAutoFirstPerson(v))}
                    />
                    <SettingToggle
                      label="Ghost lift"
                      desc="Operator view: mast almost invisible, only the bright yellow flashing forks show."
                      on={ghostLift}
                      onToggle={() => flipSetting(ghostLift, setGhostLift, "forklift-mast-ghost",
                        (v) => gameRef.current?.setGhostLift(v))}
                    />
                    <SettingToggle
                      label="Fork-entry highlights"
                      desc="Flashing frames on the skid openings — magenta off-line, cyan one blade in, green when both go straight in."
                      on={forkHl}
                      onToggle={() => flipSetting(forkHl, setForkHl, "forklift-fork-highlights",
                        (v) => gameRef.current?.setForkHighlights(v))}
                    />
                    <SettingToggle
                      label="Reverse look-back"
                      desc="Reversing swings the camera behind the lift like you're checking around you."
                      on={reverseLook}
                      onToggle={() => flipSetting(reverseLook, setReverseLook, "forklift-reverse-look",
                        (v) => gameRef.current?.setReverseLook(v))}
                    />
                    <div className="bg-white/5 px-3 py-2">
                      <div className="text-[13px] font-bold text-white">
                        ✨ Graphics quality
                      </div>
                      <div className="text-[11.5px] leading-snug text-[var(--dim)]">
                        Auto holds smooth frames; Ultra is the
                        full look on a real GPU.
                        {hud ? ` Running: ${hud.perf.quality} · ${hud.perf.fps} fps (menu preview — a shift runs heavier).` : ""}
                      </div>
                      <div className="mt-2 flex gap-1.5" role="group" aria-label="Graphics quality">
                        {GRAPHICS_OPTIONS.map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            aria-pressed={graphics === o.id}
                            aria-label={`Graphics: ${o.label} — ${o.blurb}`}
                            onClick={() => changeGraphics(o.id)}
                            className={`plate-sm min-w-0 flex-1 px-1 py-2 text-[12px] leading-tight font-extrabold break-words ${
                              graphics === o.id
                                ? "bg-[#ff6200] text-white"
                                : "bg-white/10 text-white/70"
                            }`}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--dim)]">
                        {GRAPHICS_OPTIONS.find((o) => o.id === graphics)?.blurb}
                      </div>
                    </div>
                    <div className="bg-white/5 px-3 py-2">
                      <div className="text-[13px] font-bold text-white">
                        🌆 Yard weather — dusk shift
                      </div>
                      <div className="text-[11.5px] leading-snug text-[var(--dim)]">
                        Clear dusk, rain, or snow over the yard.
                      </div>
                      <div className="mt-2 flex gap-1.5" role="group" aria-label="Yard weather">
                        {([
                          ["clear", "🌆 Clear dusk"],
                          ["rain", "🌧 Rain"],
                          ["snow", "🌨 Snow"],
                        ] as Array<["clear" | "rain" | "snow", string]>).map(([w, label]) => (
                          <button
                            key={w}
                            type="button"
                            aria-pressed={weather === w}
                            aria-label={`Weather: ${label}`}
                            onClick={() => changeWeather(w)}
                            className={`plate-sm min-w-0 flex-1 px-2 py-2 text-[12px] leading-tight font-extrabold break-words ${
                              weather === w
                                ? "bg-[#ff6200] text-white"
                                : "bg-white/10 text-white/70"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="font-cond mt-3 text-xs font-bold tracking-[0.2em] text-amber-300">
                      🛸 HOTAS / DRONE + LITTLE BIRD
                    </div>
                    <HotasPanel
                      hotas={hotas} changeHotas={changeHotas}
                      hotasBind={hotasBind} setHotasBind={setHotasBind}
                    />

                    <div className="font-cond mt-2 text-xs font-bold tracking-[0.2em] text-amber-300">
                      KEYBINDS — TAP ONE, THEN PRESS A KEY
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {BIND_LABELS.map(({ key, label }) => (
                        <button
                          key={key}
                          type="button"
                          aria-label={`Rebind ${label}, currently ${binds[key].toUpperCase()}`}
                          onClick={() => setBindingKey(key)}
                          className={`flex items-center justify-between gap-2 px-2.5 py-2 text-left text-[12px] font-semibold ${
                            bindingKey === key
                              ? "bg-[#ff6200] text-white"
                              : "bg-white/8 text-white"
                          }`}
                        >
                          <span className="min-w-0 leading-tight break-words">{label}</span>
                          {bindingKey === key
                            ? <span className="shrink-0 font-bold">press a key…</span>
                            : <Keycap k={binds[key].toUpperCase()} />}
                        </button>
                      ))}
                    </div>

                    <div className="font-cond mt-2 text-xs font-bold tracking-[0.2em] text-amber-300">
                      CONTROLS — ACTION NEXT TO ITS KEY
                    </div>
                    <div className="bg-white/5 px-2.5 py-2">
                      <ControlsList
                        binds={binds} compact
                        fancy={lift === FANCY_LIFT && isAdmin}
                      />
                    </div>
                    <p className="text-[11.5px] leading-snug text-[var(--dim)]">
                      Lift tip: tap {binds.liftUp.toUpperCase()}/{binds.liftDown.toUpperCase()} to
                      inch the forks for smooth pickups and set-downs, hold
                      to travel — hold SHIFT with them for fast hydraulics.
                      Hold left mouse + wheel does the same.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- GARAGE STAGE (David): customize screen rebuilt —
          vehicle big and centred on an open stage, never behind a
          panel. Controls dock right on desktop, bottom sheet on
          phones. The stage itself is pointer-transparent so drag
          spins / wheel zooms reach the 3D canvas. ---------- */}
      {phase === "menu" && boot === "done" && menuTab === "garage" && (
        <div className="pt-safe pb-safe pointer-events-none absolute inset-0 z-30">
          {/* stage vignette + floor glow, purely decorative */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(90% 70% at 34% 42%, transparent 55%, rgba(5,6,10,0.55) 100%), linear-gradient(180deg, rgba(77,20,140,0.20), transparent 32%)",
            }}
          />
          {/* stage title plate */}
          <div className="absolute top-3 left-3 sm:top-5 sm:left-5">
            <div className="font-cond text-[10px] font-bold tracking-[0.35em] text-[#b78bff]">
              DG-SCRIPTS GARAGE
            </div>
            <div className="font-cond text-[clamp(1.7rem,5vw,2.9rem)] leading-none font-extrabold tracking-wide text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.8)]">
              {GARAGE_VEHICLES.find((v) => v.id === garageVehicle)?.label
                .replace(/^\S+\s/, "").toUpperCase()}
            </div>
            <div className="mt-1 text-[12.5px] font-semibold text-white/85 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              {CUSTOM_COLORS.find(
                (c) => c.hex === customization[garageVehicle].body)?.name
                ?? "Custom"} ·{" "}
              {CUSTOM_COLORS.find(
                (c) => c.hex === customization[garageVehicle].accent)?.name
                ?? "Custom"} trim ·{" "}
              {customization[garageVehicle].accessories.length} accessories
            </div>
            <div className="mt-1 hidden text-[11.5px] font-semibold text-white/60 sm:block">
              Drag to spin · scroll or pinch to zoom · saves automatically
            </div>
          </div>
          {/* stage camera controls */}
          <div className="pointer-events-auto absolute bottom-[calc(54dvh+0.75rem)] left-3 flex gap-1.5 sm:left-5 lg:bottom-5">
            <button
              type="button"
              aria-label={garageSpinOn ? "Pause turntable spin" : "Resume turntable spin"}
              aria-pressed={garageSpinOn}
              onClick={() => {
                const next = !garageSpinOn;
                setGarageSpinOn(next);
                gameRef.current?.setGarageSpin(next);
              }}
              className="plate-sm bg-[#14161c]/85 px-3 py-2 text-[12px] font-extrabold text-white backdrop-blur-md"
            >
              {garageSpinOn ? "⏸ SPIN" : "▶ SPIN"}
            </button>
            <button
              type="button"
              aria-label="Zoom in on the vehicle"
              onClick={() => gameRef.current?.garageZoomBy(1.25)}
              className="plate-sm bg-[#14161c]/85 px-3 py-2 text-[12px] font-extrabold text-white backdrop-blur-md"
            >
              ＋ ZOOM
            </button>
            <button
              type="button"
              aria-label="Zoom out from the vehicle"
              onClick={() => gameRef.current?.garageZoomBy(0.8)}
              className="plate-sm bg-[#14161c]/85 px-3 py-2 text-[12px] font-extrabold text-white backdrop-blur-md"
            >
              －
            </button>
            <button
              type="button"
              aria-label="Reset garage camera view"
              onClick={() => gameRef.current?.resetGarageView()}
              className="plate-sm bg-[#14161c]/85 px-3 py-2 text-[12px] font-extrabold text-white backdrop-blur-md"
            >
              ⌂ VIEW
            </button>
          </div>

          {/* control panel: right dock on desktop, bottom sheet on phones */}
          <div className="pointer-events-auto absolute inset-x-2 bottom-2 flex max-h-[54dvh] flex-col sm:inset-x-4 sm:bottom-4 lg:inset-x-auto lg:top-4 lg:right-4 lg:bottom-4 lg:max-h-none lg:w-[min(24rem,34vw)]">
            <div className="plate fl-door-glow rise-in flex min-h-0 flex-1 flex-col bg-[#12141a]/92 shadow-[0_18px_50px_rgba(0,0,0,0.65)] backdrop-blur-md">
              <div className="hazard h-2 shrink-0" />
              <div className="shrink-0 px-4 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-cond text-lg leading-none font-extrabold tracking-wide text-white">
                    🔧 CUSTOMIZE
                  </div>
                  <button
                    type="button"
                    aria-label="Done customizing, back to menu"
                    onClick={() => setMenuTab("play")}
                    className="plate-sm bg-[#ff6200] px-3.5 py-1.5 text-[12.5px] font-extrabold text-white"
                  >
                    DONE ✓
                  </button>
                </div>
                <div
                  className="mt-2.5 grid grid-cols-3 gap-1.5"
                  role="group"
                  aria-label="Garage vehicle"
                >
                  {GARAGE_VEHICLES.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={garageVehicle === id}
                      aria-label={`Customize the ${label.replace(/^\S+\s/, "")}`}
                      onClick={() => setGarageVehicle(id)}
                      className={`plate-sm min-w-0 px-1.5 py-2 text-[12px] leading-tight font-extrabold break-words ${
                        garageVehicle === id
                          ? "bg-[#ff6200] text-white"
                          : "bg-white/10 text-white/75"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div
                  className="mt-2 flex gap-1"
                  role="tablist"
                  aria-label="Customize categories"
                >
                  {([
                    ["paint", "🎨 PAINT"],
                    ["accessories", "✨ ACCESSORIES"],
                    ["looks", "👀 LOOKS"],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={garageCat === id}
                      aria-label={`Customize category: ${label}`}
                      onClick={() => setGarageCat(id)}
                      className={`font-cond min-h-9 min-w-0 flex-1 px-1 py-1.5 text-center text-[12.5px] leading-tight font-extrabold tracking-wide break-words ${
                        garageCat === id
                          ? "bg-[#4d148c] text-white"
                          : "bg-white/8 text-white/70"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                key={garageCat}
                className="panel-in min-h-0 flex-1 overflow-y-auto px-4 py-3"
              >
                {garageCat === "paint" && (
                  <div>
                    {([["body", "BODY PAINT"], ["accent", "ACCENT / TRIM"]] as const)
                      .map(([slot, label]) => (
                        <div key={slot} className="mb-4">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[11px] font-bold tracking-[0.14em] text-white/80">
                              {label}
                            </span>
                            <span className="text-[12px] font-extrabold text-amber-300">
                              {CUSTOM_COLORS.find(
                                (c) => c.hex ===
                                  customization[garageVehicle][slot],
                              )?.name ?? "Custom"}
                            </span>
                          </div>
                          <div className="mt-2 grid grid-cols-6 gap-2">
                            {CUSTOM_COLORS.map((c) => {
                              const on =
                                customization[garageVehicle][slot] === c.hex;
                              return (
                                <button
                                  key={c.name}
                                  type="button"
                                  aria-label={`${slot === "body" ? "Body" : "Accent"} colour: ${c.name}`}
                                  aria-pressed={on}
                                  title={c.name}
                                  onClick={() => changeCustom(
                                    garageVehicle, { [slot]: c.hex })}
                                  className={`aspect-square w-full rounded-full border-[3px] ${
                                    on
                                      ? "scale-110 border-white shadow-[0_0_0_2px_rgba(255,98,0,0.9),0_4px_14px_rgba(0,0,0,0.5)]"
                                      : "border-white/25"
                                  }`}
                                  style={{ background: c.css }}
                                />
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    <p className="text-[12px] leading-snug text-[var(--dim)]">
                      Paint applies live on stage and in game — the lift
                      keeps its colour on the dock, aircraft keep theirs
                      in the air.
                    </p>
                  </div>
                )}

                {garageCat === "accessories" && (
                  <div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(ACCESSORY_SETS[garageVehicle] ?? []).map(
                        ({ id, label }) => {
                          const on = customization[garageVehicle]
                            .accessories.includes(id);
                          return (
                            <button
                              key={id}
                              type="button"
                              aria-pressed={on}
                              aria-label={`${label}: ${on ? "fitted" : "not fitted"}`}
                              onClick={() => changeCustom(garageVehicle, {
                                accessories: on
                                  ? customization[garageVehicle]
                                      .accessories.filter((a) => a !== id)
                                  : [...customization[garageVehicle]
                                      .accessories, id],
                              })}
                              className={`plate-sm flex min-h-12 min-w-0 items-center justify-between gap-1 px-2.5 py-2 text-left text-[12.5px] leading-tight font-extrabold break-words ${
                                on
                                  ? "bg-[#4d148c] text-white shadow-[inset_0_0_0_1px_rgba(255,98,0,0.65)]"
                                  : "bg-white/10 text-white/75"
                              }`}
                            >
                              <span className="min-w-0">{label}</span>
                              <span aria-hidden="true" className="shrink-0">
                                {on ? "✓" : "＋"}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                    <div className="mt-2.5 flex gap-1.5">
                      <button
                        type="button"
                        aria-label="Fit every accessory"
                        onClick={() => changeCustom(garageVehicle, {
                          accessories: (ACCESSORY_SETS[garageVehicle] ?? [])
                            .map((a) => a.id),
                        })}
                        className="plate-sm flex-1 bg-white/10 px-3 py-2 text-[12px] font-extrabold text-white/85"
                      >
                        ✨ FIT EVERYTHING
                      </button>
                      <button
                        type="button"
                        aria-label="Remove every accessory"
                        onClick={() => changeCustom(garageVehicle, {
                          accessories: [],
                        })}
                        className="plate-sm flex-1 bg-white/10 px-3 py-2 text-[12px] font-extrabold text-white/85"
                      >
                        STRIP IT BARE
                      </button>
                    </div>
                  </div>
                )}

                {garageCat === "looks" && (
                  <div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {GARAGE_LOOKS.map((look) => (
                        <button
                          key={look.name}
                          type="button"
                          aria-label={`Apply look: ${look.name}`}
                          onClick={() => changeCustom(garageVehicle, {
                            body: look.body,
                            accent: look.accent,
                            ...(look.allAccessories
                              ? {
                                  accessories:
                                    (ACCESSORY_SETS[garageVehicle] ?? [])
                                      .map((a) => a.id),
                                }
                              : {}),
                          })}
                          className="plate-sm flex min-h-12 min-w-0 items-center gap-2 bg-white/10 px-2.5 py-2 text-left text-[12.5px] leading-tight font-extrabold break-words text-white"
                        >
                          <span className="flex shrink-0 -space-x-1.5">
                            <span
                              aria-hidden="true"
                              className="h-5 w-5 rounded-full border-2 border-white/40"
                              style={{
                                background: `#${look.body.toString(16).padStart(6, "0")}`,
                              }}
                            />
                            <span
                              aria-hidden="true"
                              className="h-5 w-5 rounded-full border-2 border-white/40"
                              style={{
                                background: `#${look.accent.toString(16).padStart(6, "0")}`,
                              }}
                            />
                          </span>
                          <span className="min-w-0">{look.name}</span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Randomize paint and accessories"
                      onClick={() => {
                        const pickC = () =>
                          CUSTOM_COLORS[
                            Math.floor(Math.random() * CUSTOM_COLORS.length)
                          ]?.hex ?? 0xe85d04;
                        changeCustom(garageVehicle, {
                          body: pickC(),
                          accent: pickC(),
                          accessories: (ACCESSORY_SETS[garageVehicle] ?? [])
                            .filter(() => Math.random() > 0.45)
                            .map((a) => a.id),
                        });
                      }}
                      className="plate-sm mt-2.5 w-full bg-[#4d148c] px-3 py-2.5 text-[13px] font-extrabold text-white"
                    >
                      🎲 SURPRISE ME
                    </button>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 gap-1.5 px-4 pb-3.5">
                <button
                  type="button"
                  aria-label="Reset this vehicle to stock"
                  onClick={() => changeCustom(garageVehicle, {
                    ...structuredClone(
                      DEFAULT_CUSTOMIZATION[garageVehicle]),
                  })}
                  className="plate-sm flex-1 bg-white/10 px-3 py-2.5 text-[12.5px] font-extrabold text-white/85"
                >
                  ↺ BACK TO STOCK
                </button>
                <button
                  type="button"
                  aria-label="Done customizing, back to menu"
                  onClick={() => setMenuTab("play")}
                  className="plate-sm flex-1 bg-[#ff6200] px-3 py-2.5 text-[12.5px] font-extrabold text-white"
                >
                  ✓ LOOKS GOOD
                </button>
              </div>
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
                      ? "Every trailer loaded and ready. Brendon almost smiled."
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
                onClick={() => startShift()}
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
  const hostler = hud.gameMode === "hostler" ? hud.hostler : null;
  return (
    <div className="plate-sm bg-black/70 px-2 py-1.5 backdrop-blur-sm sm:px-3">
      <div className="flex items-baseline gap-2 sm:gap-3">
        <span className="font-cond tnum text-xl leading-none font-bold text-white sm:text-2xl">
          {hostler ? hostler.mph : hud.speedMph.toFixed(0)}
          <span className="ml-0.5 text-[11px] font-semibold text-[var(--dim)]">MPH</span>
        </span>
        {hostler ? (<>
          <span className="font-cond tnum text-base leading-none font-semibold text-amber-200 sm:text-lg">
            {hostler.gear}
            <span className="ml-0.5 text-[10px] font-semibold text-[var(--dim)]">GEAR</span>
          </span>
          <span className="font-cond tnum hidden text-base leading-none font-semibold text-sky-200 min-[420px]:inline sm:text-lg">
            {hostler.rpm}
            <span className="ml-0.5 text-[10px] font-semibold text-[var(--dim)]">RPM</span>
          </span>
          {hostler.coupled && (
            <span className="font-cond text-base leading-none font-semibold text-emerald-200 sm:text-lg">
              {hostler.coupled}
            </span>
          )}
        </>) : (<>
          <span className="font-cond tnum text-base leading-none font-semibold text-amber-200 sm:text-lg">
            {hud.forkInches.toFixed(0)}″
            <span className="ml-0.5 text-[10px] font-semibold text-[var(--dim)]">FORK</span>
          </span>
          <span className="font-cond tnum text-base leading-none font-semibold text-sky-200 sm:text-lg">
            {hud.tiltDeg >= 0 ? "+" : ""}{hud.tiltDeg.toFixed(0)}°
            <span className="ml-0.5 text-[10px] font-semibold text-[var(--dim)]">TILT</span>
          </span>
          <span className="font-cond tnum hidden text-base leading-none font-semibold text-emerald-200 min-[420px]:inline sm:text-lg">
            {hud.sideShiftInches >= 0 ? "+" : ""}{hud.sideShiftInches.toFixed(1)}″
            <span className="ml-0.5 text-[10px] font-semibold text-[var(--dim)]">SHIFT</span>
          </span>
        </>)}
      </div>
      <div className="mt-1 h-1.5 w-full bg-white/15">
        <div
          className="h-full bg-emerald-400"
          style={{ width: `${Math.min(100, ((hostler ? hostler.mph : hud.speedMph) / (hostler ? 28 : 8)) * 100)}%` }}
        />
      </div>
      <div className="mt-0.5 flex justify-between text-[9px] font-bold tracking-wider text-[var(--dim)]">
        <span>0</span>
        <span>{hostler ? 28 : 8}</span>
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
  // portrait: steer cluster + hydraulics + drive share ~360px,
  // so every button steps down a size under sm (DRIVE used to
  // clip off the right edge)
  const size = tall
    ? "h-[68px] w-14 text-2xl sm:h-[76px] sm:w-16"
    : small
      ? "h-[48px] w-11 text-lg sm:h-[52px] sm:w-14 sm:text-xl"
      : "h-14 w-12 text-xl sm:h-16 sm:w-16 sm:text-2xl";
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
