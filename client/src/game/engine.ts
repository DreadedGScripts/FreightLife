// Game engine: rear-steer forklift physics, mast/tilt hydraulics, freight
// flow (pick -> weigh/dimension scan -> dock lock -> decking bars -> load),
// OSHA violation tracking, AI teammates, pedestrian, barking supervisor.
import * as THREE from "three";
import {
  GRAPHICS_MODE_STEP, PostPipeline, QUALITY_STEPS,
  makeDuskEnvironment, type GraphicsMode,
} from "./graphics";
export type { GraphicsMode };
import {
  FANCY_LIFT, LIFT_COLORS, MAT, NOAH_LOOK, ball, box, buildCarTrailer,
  ACCESSORIES, ACCESSORY_SETS, buildAccessories, buildBubbleHeli, buildDrone,
  buildFancyTrim, buildForklift,
  buildFreight, buildHeli, buildHuey,
  buildPlane,
  buildOperator, buildPickup, buildRcPilotGear, canvasTex, cyl, glowSprite, mat,
  nameSprite, pick, playerMarker, rbox, rodBetween,
  rr, rnd, setLowDetail, setSeed,
  type CharacterLook, type CustomerRig, type DroneRig, type FancyTrim,
  type ForkliftRig, type FreightKind, type HeliRig, type PlaneRig,
  type PlayerMarker, type RcPilotGear,
} from "./builders";
export { ACCESSORIES, ACCESSORY_SETS, FANCY_LIFT, LIFT_COLORS };
import {
  SEMI, VAN, buildHostler, buildYardTrailer,
  type HostlerRig, type YardTrailer,
} from "./hostler";

/** Playable crew — any of them can work the dock or hostle.
 *  Brendon included: pick him and Damien (one arm smaller than
 *  the other) takes over as supervisor instead of Jon.
 *  Chantelle stays manager. */
export const CHARACTER_NAMES: Record<string, string> = {
  david: "David", noah: "Noah", bryant: "Bryant", marcus: "Marcus",
  brendon: "Brendon", brock: "Driver Brock", jeremy: "Driver Jeremy",
  // AI-only cast (never in the picker): Walt hostles, Ray/Tom run
  // the road, Rico covers Marcus's lift, Sam is the 2nd AI lift
  walt: "Walt", ray: "Ray", tom: "Tom", rico: "Rico", sam: "Sam",
};
export const VEST_COLORS = [0xd7e021, 0xff6200, 0x2ecc71, 0x38b6ff, 0xff5fa2, 0xf5c518];
export function characterLook(id: string, vestIdx: number): CharacterLook {
  const vest = VEST_COLORS[vestIdx % VEST_COLORS.length] ?? 0xd7e021;
  switch (id) {
    case "bryant":
      return {
        vest, skin: 0xd9a678, shirt: 0x59504a, pants: 0x3a3f45,
        build: "normal", hat: "beanie", hatColor: 0x4a4238,
        hairColor: 0x3d2812, hairStyle: "messy", hairLength: 0.3,
        beardColor: 0x3d2812, beardLength: 0.22, tired: true,
        gloves: 0x2b2e33, shoes: 0x33302c,
      };
    case "marcus":
      return {
        vest, skin: 0x6b4226, shirt: 0x23262b, pants: 0x2b3440,
        build: "normal", hat: "cap", hatColor: 0x17181a,
        hairColor: 0x14100e, hairStyle: "short",
        beardColor: 0x14100e, beardLength: 0.09,
        gloves: 0x2b2e33, shoes: 0x1c1d20,
      };
    case "brendon":
      // young, skinny, long wavy dirty-blond hair — supervisor clothes
      return {
        vest, skin: 0xeec39a, shirt: 0x4d148c, pants: 0x2b2e33,
        build: "skinny", hat: "none", hatColor: 0x4d148c,
        hairColor: 0xb08d57, hairStyle: "long", hairLength: 0.55,
        beardColor: 0x8a6a3e, beardLength: 0.04,
        gloves: 0x2b2e33, shoes: 0x1c1d20,
      };
    case "brock":
      // Driver Brock: bald head, Supreme sweatshirt
      return {
        vest, skin: 0xe0aa7e, shirt: 0xc8102e, pants: 0x23262b,
        build: "normal", hat: "none", hatColor: 0xc8102e,
        hairColor: 0x2a1a12, hairStyle: "none",
        beardColor: 0x2a1a12, beardLength: 0, supreme: true, // no facial hair (David)
        gloves: 0x2b2e33, shoes: 0x1c1d20,
      };
    case "jeremy":
      // Driver Jeremy (reference): camo bucket hat, mustache +
      // goatee, CHILL SO HARD tee, tattoo sleeve, brown boots
      return {
        vest, skin: 0xd99e6b, shirt: 0x2b2e33, pants: 0x2e3440,
        build: "normal", hat: "bucket", hatColor: 0x6b6248,
        hairColor: 0x14100e, hairStyle: "short",
        beardColor: 0x14100e, beardLength: 0, jeremy: true,
        gloves: 0x2b2e33, shoes: 0x6e4a2a,
      };
    case "walt": // AI hostler: older, gray beard, faded cap
      return {
        vest, skin: 0xd9a678, shirt: 0x4a4238, pants: 0x33302c,
        build: "normal", hat: "cap", hatColor: 0x59504a,
        hairColor: 0x9a958c, hairStyle: "short",
        beardColor: 0x9a958c, beardLength: 0.2, beardScruffy: true,
        gloves: 0x2b2e33, shoes: 0x33302c,
      };
    case "ray": // road driver 1: tall, dark beard, beanie
      return {
        vest, skin: 0xc98e64, shirt: 0x1f3a2e, pants: 0x23262b,
        build: "normal", hat: "beanie", hatColor: 0x17181a,
        hairColor: 0x14100e, hairStyle: "short",
        beardColor: 0x14100e, beardLength: 0.24,
        gloves: 0x2b2e33, shoes: 0x1c1d20,
      };
    case "tom": // road driver 2: clean-shaven, hard hat
      return {
        vest, skin: 0xe8b48f, shirt: 0x37424e, pants: 0x2e3440,
        build: "normal", hat: "hard", hatColor: 0xf5c518,
        hairColor: 0x6b4a2a, hairStyle: "short",
        beardColor: 0x6b4a2a, beardLength: 0,
        gloves: 0x2b2e33, shoes: 0x1c1d20,
      };
    case "rico": // covers Marcus's lift when Marcus is picked
      return {
        vest, skin: 0xb07a4e, shirt: 0x59504a, pants: 0x2b2e33,
        build: "normal", hat: "cap", hatColor: 0xc8102e,
        hairColor: 0x14100e, hairStyle: "messy", hairLength: 0.18,
        beardColor: 0x14100e, beardLength: 0.07,
        gloves: 0x2b2e33, shoes: 0x1c1d20,
      };
    case "sam":
      return {
        vest, skin: 0xe0aa7e, shirt: 0x2e3440, pants: 0x3a3f45,
        build: "normal", hat: "cap", hatColor: 0x2e5e3a,
        hairColor: 0x3d2812, hairStyle: "short",
        beardColor: 0x3d2812, beardLength: 0.05,
        gloves: 0x2b2e33, shoes: 0x33302c,
      };
    case "david":
      return {
        vest, skin: 0xe8b48f, shirt: 0x37424e, pants: 0x2b2e33,
        build: "normal", hat: "cap", hatColor: 0x4d148c,
        hairColor: 0x4a2c14, hairStyle: "short",
        beardColor: 0x4a2c14, beardLength: 0.12,
        gloves: 0x2b2e33, shoes: 0x1c1d20,
      };
    default: // noah
      return { ...NOAH_LOOK, vest };
  }
}

/**
 * Live dock radio: real internet stations streaming from the boombox
 * on Chantelle's center dock stand, so the songs are whatever is on
 * air right now — never the same shift twice. Switch stations on
 * foot at the stand. (SomaFM was rejected: its stream terms ban
 * video-game use.)
 *
 * David's dial (2026-12-26): Nightride didn't work for him, so
 * it's gone. Radio Paradise (ad-free) stays with proper names,
 * the old stations are back with good names, Reggae gets
 * red/yellow/green dock lights, and Party (Energy 98 dance) is
 * the party-lights station. SomaFM's Heavyweight Reggae stream
 * returns 403 and its terms ban game use, so Reggae is 181.FM's.
 * Paradise Rock is the menu/start station. Every stream verified
 * live 2026-12-26 (200 audio/mpeg + CORS).
 */
export interface RadioStation {
  id: string;
  genre: string;
  label: string;
  url: string;
}
export const RADIO_STATIONS: RadioStation[] = [
  { id: "paradise-rock", genre: "Paradise Rock",
    label: "Radio Paradise Rock Mix (ad-free)",
    url: "https://stream.radioparadise.com/rock-192" },
  { id: "paradise-mix", genre: "Paradise Mix",
    label: "Radio Paradise Main Mix (ad-free)",
    url: "https://stream.radioparadise.com/mp3-192" },
  { id: "paradise-mellow", genre: "Paradise Mellow",
    label: "Radio Paradise Mellow Mix (ad-free)",
    url: "https://stream.radioparadise.com/mellow-192" },
  { id: "paradise-world", genre: "Paradise World",
    label: "Radio Paradise World Mix (ad-free)",
    url: "https://stream.radioparadise.com/world-192" },
  { id: "classic-rock", genre: "Classic Rock",
    label: "AceRadio Classic Rock",
    url: "https://bigrradio.cdnstream1.com/5118_128" },
  { id: "hip-hop", genre: "Hip-Hop", label: "Maestro Hip-Hop",
    url: "https://radio.themaestroradio.com/listen/maestro_hip_hop/radio.mp3" },
  { id: "old-school", genre: "Old School",
    label: "181.FM Old School Hip-Hop/R&B",
    url: "https://listen.181fm.com/181-oldschool_128k.mp3" },
  { id: "country", genre: "Kickin' Country",
    label: "181.FM Kickin' Country",
    url: "https://listen.181fm.com/181-kickincountry_128k.mp3" },
  { id: "country90", genre: "90s Country",
    label: "181.FM 90s Country",
    url: "https://listen.181fm.com/181-90scountry_128k.mp3" },
  { id: "bluegrass", genre: "Front Porch",
    label: "181.FM Front Porch Bluegrass",
    url: "https://listen.181fm.com/181-frontporch_128k.mp3" },
  { id: "pop", genre: "The Mix", label: "181.FM The Mix",
    url: "https://listen.181fm.com/181-themix_128k.mp3" },
  { id: "eighties", genre: "Awesome 80s",
    label: "181.FM Awesome 80s",
    url: "https://listen.181fm.com/181-awesome80s_128k.mp3" },
  { id: "metal", genre: "Hairband Metal",
    label: "181.FM 80s Hairband",
    url: "https://listen.181fm.com/181-hairband_128k.mp3" },
  { id: "jazz", genre: "Jazz Mix", label: "181.FM Jazz Mix",
    url: "https://listen.181fm.com/181-jazzmix_128k.mp3" },
  { id: "reggae", genre: "Reggae",
    label: "Island Roots Reggae (181.FM)",
    url: "https://listen.181fm.com/181-reggae_128k.mp3" },
  { id: "party", genre: "Party",
    label: "Energy 98 — dance party (181.FM)",
    url: "https://listen.181fm.com/181-energy98_128k.mp3" },
];
/** Party = rainbow party lights; Reggae = red/yellow/green. */
export const FUNKY_STATIONS = new Set(["party"]);
export const REGGAE_STATIONS = new Set(["reggae"]);
import {
  BOOMBOX_POS, BUILDING, CHANTELLE_HOME, CHANTELLE_PATH, CUSTOMER_SPOT, DECK_SLOTS,
  DOORS, DOCK_STAND,
  HALL, HAZMAT_PAD, RAIL_ZOFF, RAMP, REWORK, SAFE_ZONE, SCANNER,
  SITE, SMOKE_SPOT, TRAP_DOOR, TRAILER, YARD, animateIdle, animateWalk, buildPerson,
  dropZoneFor,
  buildWarehouse, doorDir, doorHallZ, doorTrailerZ, doorWallZ, groundY,
  type AirSolid, type DoorDef, type DoorRig, type PersonRig, type WarehouseRig
} from "./warehouse";

/** Menu staging (David): the lift + character preview park in front
 *  of the dock office at the southwest end — well away from the
 *  center dock stand — with the office windows/sign as backdrop.
 *  East of the rework lane, clear of Door 41's drop-off and the
 *  pedestrian walkway. Gameplay spawn is untouched: startShift's
 *  resetWorld still lines the crew up at the north wall. */
const MENU_STAGE = { x: -29.8, z: 20.2 };

export interface CarryingInfo {
  kind: string;
  weight: number;
  scanned: boolean;
  dest: number;
  deck: boolean;
  overweight: boolean;
  dims: string;
  freightClass: string;
  hazmat: string; // "" or "UN1203 · Class 3 Flammable liquid"
}

export interface Keybinds {
  liftUp: string;
  liftDown: string;
  tiltBack: string;
  tiltFwd: string;
  sideLeft: string; // side shift carriage left
  sideRight: string; // side shift carriage right
  mount: string; // get on / off the lift
  engine: string; // heli engine on/off (autorotation when off)
  resetCraft: string; // reset damaged/stuck aircraft
}
export const DEFAULT_BINDS: Keybinds = {
  liftUp: "r", liftDown: "f", tiltBack: "t", tiltFwd: "g",
  sideLeft: "z", sideRight: "x", mount: "e", engine: "k",
  resetCraft: "u",
};

export interface HudState {
  running: boolean;
  ended: "" | "time" | "goal" | "incident";
  timeLeft: number;
  speedMph: number;
  forkInches: number;
  sideShiftInches: number; // carriage side shift, +right
  character: string;
  countdown: number; // >0 while crew lines up at the wall
  tiltDeg: number;
  carrying: CarryingInfo | null;
  // post-dimension destination (David: unmissable) — label,
  // distance and bearing relative to the truck's nose
  dest: { label: string; distM: number; bearingDeg: number } | null;
  objective: string;
  safety: number;
  violations: number;
  damage: number;
  myLoads: number;
  unloaded: number; // inbound pallets pulled out of trailers
  sorted: number; // inbound/trap pallets scanned and sorted to their place
  inboundLeft: number; // pallets still sitting in inbound trailers
  supHits: number; // times the player has struck FedEx Brendon
  deckChoice: { heightIn: number; zOff: number; warn: string } | null;
  hazmatSecured: number;
  jonOutfit: string;
  jonBanner: { text: string; id: number } | null;
  seatbelt: boolean;
  camera: string;
  actionLabel: string | null;
  // hostler on-foot procedure: separate labelled options, each
  // with its own key (David: glad hands / chocks / kingpin were
  // confused as one contextual prompt)
  hostlerOptions: Array<{
    id: string; key: string; label: string; sub: string;
    done: boolean; next: boolean;
  }>;
  actionProgress: number;
  // contextual "Press [key] to ..." prompt with the player's current bind
  prompt: { key: string; text: string } | null;
  chantelle: string; // where Chantelle is right now
  bryant: string;
  // live dock radio from the center-stand boombox
  radio: {
    station: string; // rap|rock|country|off
    label: string; // "Paradise Rock — Radio Paradise Rock Mix (ad-free)" / "Off"
    playing: boolean;
    nearStand: boolean; // on foot at the stand: station buttons show
  };
  bark: { text: string; id: number; who: string } | null;
  toast: { text: string; id: number; bad: boolean } | null;
  tipRisk: number;
  score: number;
  mode: "drive" | "foot";
  carryingBoard: boolean;
  // fork engagement with the nearest skid (null when not lined up on one)
  engagement: {
    depth: number; offset: number;
    quality: "clean" | "sketchy" | "flip"; blocked: string | null;
  } | null;
  loadTilt: number; // radians of carried-load lean
  customerWaiting: boolean;
  gameMode: "dock" | "hostler";
  hostler: {
    moves: number; pullUps: number; square: number; damage: number;
    jobLabel: string; nextLabel: string; step: string; coupled: string;
    gear: string; rpm: number; mph: number;
  } | null;
  doors: Array<{ num: number; status: string }>;
  /** Hostler dispatch queue (David): chucked trailers + spot jobs,
   *  synced across the room; hostler accepts/skips from here. */
  dispatch: DispatchJob[];
  myDoor: number; // this player's own outbound door (0 = hostler)
  yard: Array<{ spot: string; trailer: string }>; // live spot board
  stats: {
    flips: number; decks: number; straps: number; scans: number;
    hostlerMoves: number;
  };
  perf: { fps: number; drawCalls: number; tris: number; quality: string };
  osha: boolean;
  fancyLift: boolean; // admin troll lift equipped (touch DRIFT btn)
  rcMode: boolean; // clear-dock RC mode: no NPCs, no clock, just fly
  // spectating a teammate (David): name/mode of who the camera is
  // riding with, plus how many remote flyers there are to watch
  spectate: { name: string; mode: string } | null;
  flyers: number;
  drone: {
    active: boolean;
    altFt: number;
    padName: string; // HOTAS/gamepad detected ("" = keyboard)
    fpv: boolean;
    aircraft: AircraftKind;
    acro: boolean;
    collective: number; // heli collective 0..1 (hover ~0.55)
    landed: boolean; // heli on her skids
    engineOn: boolean; // heli engine (off = autorotation)
    gate: string; // RC obstacle course progress ("" off-course)
    // WARDOGS-style flight instruments (David)
    speedMph: number; // ground speed
    vsiFpm: number; // vertical speed ft/min (+ climb)
    headingDeg: number; // compass 0..359
    pitchDeg: number; // + nose up
    rollDeg: number; // + bank right
    aglFt: number; // height above the surface below
    rotorPct: number; // heli rotor / plane prop 0..100
    hover: number; // collective fraction that hovers (0 = n/a)
  };
}

/** Full freight identity so a teammate's client can create the exact
 * same pallet (kind/size/weight/hazmat) — position alone wasn't
 * enough: respawned freight only existed on the spawner's screen. */
export interface PalletSyncProps {
  kind: string; height: number; weight: number; deck: boolean;
  overweight: boolean; hazmat: string; // JSON or ""
  fromTrap: boolean; fromInbound: number; // -1 = none
  y: number; strapped: boolean; needsStrap: boolean;
}

export interface GameEvents {
  onHud: (h: HudState) => void;
  onTeamLoad: (source: "me" | "ai") => void;
  onBark: (text: string, clipId: string, who?: string) => void;
  onJon: (clipId: string) => void;
  onPalletState?: (
    key: string, state: string, x: number, z: number, heading: number,
    dest: number, scanned: boolean, props: PalletSyncProps,
  ) => void;
  onDoorState?: (
    num: number, lock: boolean, bars: boolean, board: boolean,
    strapped: boolean, status: string, barsJson: string,
  ) => void;
  onRadio?: (text: string) => void;
  onMusicStation?: (
    stationId: string, changedAt: number, remote: boolean) => void;
}

interface Pallet {
  id: number;
  group: THREE.Group;
  kind: FreightKind;
  weight: number;
  height: number;
  dimsIn: [number, number, number];
  dest: number;
  deck: boolean;
  overweight: boolean;
  scanned: boolean;
  state: "staging" | "carried" | "resting" | "pending" | "loaded" | "rework" | "flipping" | "wrecked";
  fragile: boolean;
  fromTrap: boolean;
  fromInbound: number | null; // inbound door num it was unloaded from
  countedUnload: boolean;
  hazmat: { un: string; cls: string; name: string; color: string } | null;
  leaking: boolean;
  strapped: boolean;
  needsStrap: boolean;
  strapWarned: boolean;
  strapMesh: THREE.Group | null;
  strapTag: THREE.Sprite | null; // "✓ STRAPPED" indicator (David)
  needsStrapTag: THREE.Sprite | null; // "⚠ NEEDS STRAP" indicator
  highlight: THREE.Group | null; // fork-entry glow frames
  // carried-load support quality from the pick (offsets retained on forks)
  support: { lat: number; depth: number; yawOff: number; lean: number; leanDir: number };
  flip: { axis: "roll" | "pitch"; dir: number; ang: number; vel: number; vy: number; restAng: number; baseY: number } | null;
}

interface AiDriver {
  rig: ForkliftRig;
  name: string;
  route: THREE.Vector3[];
  leg: number;
  pos: THREE.Vector3;
  heading: number;
  speed: number;
  pauseT: number;
  palletProp: THREE.Group;
  carryingLeg: boolean;
  claimDoor: number; // outbound door this AI has claimed (0 = none)
  loadCooldown: number;
  honkCd: number;
  tipT: number; // >0 while tipped over (resets at 0)
  tipDir: number;
  cruise: number; // per-leg random cruise speed
}

interface RemotePlayer {
  id: string;
  name: string;
  marker: PlayerMarker; // overhead name/distance indicator
  activeGroup: THREE.Group | null; // rig currently shown (spectate cam)
  lastStamp: number; // server stamp of last applied transform
  lastSyncDt: number; // seconds between the last two transforms
  prevQuat: THREE.Quaternion; // attitude before targetQuat (prediction)
  rig: ForkliftRig;
  lift: number; // paint index, FANCY_LIFT for the admin troll lift
  trim: FancyTrim | null;
  trails: LightTrail[];
  droneRig: DroneRig;
  heliRig: HeliRig;
  bubbleRig: HeliRig;
  hueyRig: HeliRig;
  planeRig: PlaneRig;
  pilotGear: RcPilotGear; // goggles + transmitter while flying
  hostlerRig: HostlerRig;
  walker: PersonRig;
  character: string;
  target: THREE.Vector3;
  heading: number;
  forkH: number;
  tilt: number;
  sideShift: number;
  carryingKind: string;
  mode: string;
  palletProp: THREE.Group;
  boardProp: THREE.Group;
  barsProp: THREE.Group;
  emoteSprite: THREE.Sprite;
  emoteText: string;
  door: number; // their own outbound door (0 = hostler / unknown)
  vel: THREE.Vector3; // estimated from sync deltas (extrapolation)
  targetQuat: THREE.Quaternion; // acro attitude from carryingKind
  hasQuat: boolean;
  headingVel: number;
  lastSyncAt: number; // performance.now() of last position update
}

const OPEN_DOORS = DOORS.filter((d) => d.open);
// Door roles (inbound/trap/outbound) are randomized every shift —
// see Game.doorRoles. INBOUND_DOORS/TRAP_DOOR are only the defaults
// before the first roll.
const WILL_CALL = 99; // dest code: customer pickup at the ramp
// Plant Manager Jon's outfit rotation (David: he stopped changing
// outfits — bring it back). He spin-changes on the dock every ~30s
// and dances between clipboard checks.
const JON_OUTFITS = [
  { name: "Classic Purple", vest: 0x4d148c, shirt: 0x4d148c,
    pants: 0x3a3f45, hat: "cap" as const, hatColor: 0xff6200 },
  { name: "Vanilla Baby Cream", vest: 0xff6200, shirt: 0xf2ead8,
    pants: 0xe8e2d2, hat: "cap" as const, hatColor: 0xf2ead8 },
  { name: "Safety Samurai", vest: 0xd7e021, shirt: 0x17181a,
    pants: 0x17181a, hat: "hard" as const, hatColor: 0xf5c518 },
  { name: "Disco Dock", vest: 0xff5fa2, shirt: 0x7a2fd0,
    pants: 0x23262b, hat: "beanie" as const, hatColor: 0xff5fa2 },
  { name: "Double Denim", vest: 0xff6200, shirt: 0x2e5a8c,
    pants: 0x2e4a73, hat: "cap" as const, hatColor: 0x1c3550 },
  { name: "Hi-Vis Royalty", vest: 0x2ecc71, shirt: 0xf5c518,
    pants: 0x4d148c, hat: "hard" as const, hatColor: 0xff6200 },
];
// fork geometry (metres, truck-local): blade heel/tip ahead of truck centre
const FORK_HEEL = 1.125;
const FORK_TIP = 2.245;
const FORK_OFFSET = 0.27; // fixed blade centre offset from centreline
const SIDE_SHIFT_MAX = 0.11; // real side-shifter travel, ~4.3" each way
// forkH is the blade underside's height above the floor under the truck.
// The mast pivot sits 0.34m up, so carriage local y = forkH - 0.34 puts
// the blades exactly forkH off the ground — fully lowered they scrape
// the dock floor and line up with a skid's fork openings.
const CARRIAGE_BASE_Y = -0.34;
// pallet origin height when riding the blades: blade top (forkH + 0.045)
// supports the underside of the deck boards (0.1225 above pallet origin)
const CARRIED_Y_OFF = -0.078;
const FORK_MIN_H = 0.005; // fully lowered: tips essentially on the floor
const PALLET_W = 1.22;
const PALLET_D = 1.02;
/**
 * Pick quality from the physical support geometry (David: "crooked
 * pick even though im straight in it"). Tolerances match the real
 * channel clearance: a 125mm blade in a 315mm channel stays fully
 * supported up to ~9cm off-centre, and a skid spawned a few
 * degrees off square is still a straight pick when you're deep
 * and centred on it. Genuinely crooked (one blade, shallow,
 * well off-centre at shallow depth) still flips/sketchy.
 * `lat`/`cgRight` are measured from the BLADE pair centreline
 * (side-shift included) — centring with the shifter is a clean
 * pick, not an off-centre one.
 */
export function assessPick(q: {
  bladesIn: number; depthFrac: number; lat: number; yawOff: number;
}): "clean" | "sketchy" | "flip" {
  const lat = Math.abs(q.lat);
  const yaw = Math.abs(q.yawOff);
  if (q.bladesIn < 2 || q.depthFrac < 0.42 ||
      (lat > 0.16 && q.depthFrac < 0.78) ||
      (yaw > 0.2 && q.depthFrac < 0.82)) {
    return "flip";
  }
  if (q.depthFrac < 0.78 || lat > 0.09 || yaw > 0.1) return "sketchy";
  return "clean";
}
/** Carried lean from CG offset: 5cm deadband so a centred pick
 *  sits dead square on the blades; beyond that it leans in
 *  proportion to how far the CG hangs off the blade pair. */
export function pickLean(cgRight: number, bladesIn: number): number {
  const excess = Math.sign(cgRight) *
    Math.max(0, Math.abs(cgRight) - 0.05);
  return THREE.MathUtils.clamp(
    -excess * 1.1 -
      (bladesIn < 2 ? Math.sign(cgRight || 1) * 0.13 : 0),
    -0.34, 0.34);
}
export interface DispatchJob {
  id: string;
  kind: "pull" | "spot";
  trailerId: number; // yard trailer id, -1 = building van (solo)
  trailerNum: string;
  fromLabel: string;
  toLabel: string;
  doorNum: number;
  full: boolean;
  weightLb: number;
  status: "queued" | "accepted" | "done";
  acceptedBy: string;
  version: number;
  createdAt: number;
}
const MAX_MPH = 8;
const STAGING_SLOTS: Array<[number, number]> = [
  [-30, 17], [-20, 18.5], [-6, 16.5], [6, 16.5], [20, 18.5],
  [30, 17], [-25, 14.5], [15, 14.5], [25, 14.5], [-18, 15],
  [18, 15], [0, 14],
];
const CAPACITY_LB = 5000;
const SHIFT_SECONDS = 720; // 12-min shift (David: too short before)

// Supervisor FedEx Brendon's bark lines. Each line has a pre-recorded
// natural-voice clip in assets/barks/<category>-<index>.mp3.
const BARKS = {
  start: [
    "Alright, listen up, dock goblins! Scan EVERYTHING before it goes on a trailer. Freight doesn't move itself, I checked!",
    "Cutoff's coming and that freight ain't gonna load itself. Doors are live, let's move like we mean it!",
  ],
  forksHigh: [
    "Forks DOWN when you travel! Four to six inches, tilted back!",
    "You carrying that load at eye level?! Lower it!",
  ],
  tiltFwd: [
    "Tilt BACK when you travel! You're gonna dump that freight!",
  ],
  seatbelt: [
    "SEATBELT! On! NOW! OSHA's watching even if I'm not!",
  ],
  goodLoad: [
    "That's how it's done. Next one, let's go!",
    "Loaded right, scanned right. More of that.",
  ],
  deck: [
    "Deck freight goes ON THE BARS. Get off, build the deck, then load it up top.",
    "Build that deck first. Bars AND a board. We don't crush freight on my dock!",
  ],
  scan: [
    "Scanned and labeled. NOW it can go on the trailer.",
  ],
  tooFastScan: [
    "Roll through my dimensioner, don't stop on it!",
  ],
  overweight: [
    "That one's over capacity! Rework lane, NOW. Don't you dare load it.",
    "Five thousand pounds max on that truck! Take it to rework!",
  ],
  rework: [
    "Good call on the rework. That's how nobody gets hurt.",
  ],
  idle: [
    "You on break already?! Freight's waiting!",
    "I don't pay you to sightsee! MOVE!",
  ],
  pedestrian: [
    "WATCH THE CROSSWALK! Horn! HORN!",
  ],
  collision: [
    "HEY! That's company property you're smashing!",
    "You hit it, you report it. And slow DOWN!",
  ],
  lock: [
    "Dock lock engaged, chocks set. NOW you can enter that trailer.",
  ],
  noLock: [
    "You entered that trailer without the dock lock?! Trailer creep kills people!",
  ],
  wrongDoor: [
    "Wrong door! Read the label! That freight doesn't go there!",
  ],
  noScan: [
    "No scan, no load! Back it out and run it through the dimensioner!",
  ],
  wrongLevel: [
    "Wrong level! Deck freight on the deck, floor freight on the floor!",
  ],
  aiLoad: [
    "See that? That's teamwork. Keep up!",
  ],
  timeWarn: [
    "Two minutes to cutoff! Pick it up!",
    "One minute! Load what's scanned and MOVE!",
    "Thirty seconds! Go go go!",
  ],
  tip: [
    "You're gonna tip that truck! Slow down and lower the load!",
  ],
  goal: [
    "That's the last one! Trailers loaded, cutoff made. Fine work, all of you.",
  ],
  incident: [
    "STOP. Everybody stop. Nobody move until safety gets here.",
  ],
  flip: [
    "YOU FLIPPED IT! Square up to the skid and get BOTH forks under it!",
    "That's a wrecked pallet! Center those forks before you lift!",
  ],
  sketchy: [
    "That pick is crooked! Set it down and square up before you dump it!",
  ],
  forkHit: [
    "You're stabbing the skid! Lower the forks and line up with the openings!",
  ],
  deckBuilt: [
    "Deck's built. Bars and board. NOW load it up top.",
  ],
  onFoot: [
    "Park it right. Forks down, brake set, THEN get off!",
  ],
  running: [
    "NO RUNNING on my dock! Walk!",
  ],
  hazmat: [
    "That's HAZMAT! Strap it to the rails before that trailer moves!",
    "Segregation! Those classes don't ride together — move it!",
  ],
  hitBrendon: [
    "OW! You just ran into ME?! That's a write-up, and I mean it this time!",
    "HEY! Watch where you're driving! My back's already ruined, thanks!",
    "You hit the SUPERVISOR?! Safety's gonna hear about this. All of it!",
  ],
  // off-the-wall supervisor rambling (David: things he probably
  // shouldn't say) — fires on an ambient timer during dock shifts
  unhinged: [
    "HR said I can't call you guys 'dock goblins' anymore, so... dock goblins, let's move!",
    "I don't get paid enough to care, but I DO get paid enough to yell. MOVE!",
    "If safety asks, I was in the office. If Jon asks, I was never born.",
    "That pallet's got more job security than all of us combined.",
    "I peaked in high school and somehow I'm YOUR boss. Think about that while you scan.",
    "Somebody's lunch in the break room fridge is growing sentience, and honestly? It's management material.",
    "I told corporate we don't need a second supervisor. Then I took a nap in my truck. Balance.",
    "If you hear me say 'per my last email,' just know I'm about to ruin somebody's whole week.",
    "My therapist says I use yelling as a coping mechanism. Anyway — FORKS DOWN!",
    "We are one bad audit away from me becoming a full-time vape reviewer.",
    "I don't know who keeps microwaving fish, but when I find you, you're on the trap door forever.",
    "Technically I'm not allowed to have favorites. Unofficially? It's whoever brings me energy drinks.",
  ],
  // funny freight-dock sayings (David) — ambient, alternating
  // with the unhinged rambling
  dockLife: [
    "That skid's leaning like it worked a double. Straighten it before it files for workers comp!",
    "Remember: if it fits on the forks, it ships. If it doesn't fit, get the big lift and lie about the weight.",
    "Somebody labeled a four-thousand-pound crate 'fragile.' Fragile for WHO, the concrete?",
    "We don't have problems on this dock. We have freight in the wrong zip code.",
    "That trailer's so empty I can hear my own bad decisions echoing in there.",
    "Scan it like the computer owes you money. Because it does. We all do.",
    "If the pallet jack squeaks, it's just singing the song of our people.",
    "That's not a leaning tower, that's modern art. Also it's a safety violation. Fix it.",
    "Every box you load is one less box between us and the parking lot. Math!",
    "The dimensioner doesn't judge you. I do that. The dimensioner just measures.",
    "Treat every skid like it's full of bowling balls and your mother-in-law's good china.",
    "Cutoff doesn't care about your feelings. Cutoff barely cares about mine, and I'm adorable.",
  ],
};

/** Clipboard with the paper facing the HOLDER (David: Brendon's
 *  was facing away from him) — board back out, clip + lines in. */
function makeClipboard(w = 0.27, h = 0.38): THREE.Group {
  const g = new THREE.Group();
  g.add(box(w, h, 0.02, MAT.woodDark, 0, 0, 0));
  g.add(box(w - 0.04, h - 0.06, 0.008, MAT.whitePaint, 0, -0.01, 0.016));
  g.add(box(0.12, 0.04, 0.03, MAT.chrome, 0, h / 2 - 0.01, 0.014));
  for (let i = 0; i < 5; i++) {
    g.add(box(w - 0.09, 0.012, 0.004, MAT.darkSteel,
      0, h / 2 - 0.1 - i * 0.055, 0.022));
  }
  return g;
}

class DockAudio {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private hydGain: GainNode | null = null;
  private ambGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  muted = false;
  get context(): AudioContext | null { return this.ctx; }

  unlock() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const ctx = this.ctx;
    // engine idle rumble
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 52;
    const sub = ctx.createOscillator();
    sub.type = "square";
    sub.frequency.value = 26;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 320;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start();
    sub.start();
    // hydraulic whine (filtered noise)
    const noise = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buf;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1400;
    bp.Q.value = 6;
    this.hydGain = ctx.createGain();
    this.hydGain.gain.value = 0;
    noise.connect(bp);
    bp.connect(this.hydGain);
    this.hydGain.connect(ctx.destination);
    noise.start();
    // ambient dock bed: low air-handling rumble under everything
    const amb = ctx.createBufferSource();
    amb.buffer = buf;
    amb.loop = true;
    amb.playbackRate.value = 0.37;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 240;
    const ambGain = ctx.createGain();
    ambGain.gain.value = 0.016;
    amb.connect(lp);
    lp.connect(ambGain);
    ambGain.connect(ctx.destination);
    amb.start();
    this.ambGain = ambGain;
    this.noiseBuf = buf;
    // rain on the roof: bright filtered noise, gain rides weather +
    // whether the camera is under the roof (setAmbience)
    const rain = ctx.createBufferSource();
    rain.buffer = buf;
    rain.loop = true;
    rain.playbackRate.value = 0.83;
    const rainBp = ctx.createBiquadFilter();
    rainBp.type = "bandpass";
    rainBp.frequency.value = 2600;
    rainBp.Q.value = 0.45;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rain.connect(rainBp);
    rainBp.connect(this.rainGain);
    this.rainGain.connect(ctx.destination);
    rain.start();
    // fluorescent / high-bay hum indoors: 120Hz + faint 240Hz
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    this.humGain.connect(ctx.destination);
    for (const [f, g] of [[120, 1], [240, 0.35]] as const) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = g;
      osc.connect(og);
      og.connect(this.humGain);
      osc.start();
    }
  }

  /** rain01: raining; indoor01: camera under roof. Both 0..1. */
  setAmbience(rain01: number, indoor01: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.rainGain) {
      const target = this.muted ? 0
        : rain01 * (0.012 + indoor01 * 0.03);
      this.rainGain.gain.setTargetAtTime(target, t, 0.6);
    }
    if (this.humGain) {
      this.humGain.gain.setTargetAtTime(
        this.muted ? 0 : indoor01 * 0.0045, t, 0.6);
    }
  }

  /** Brief tuning static when the radio station changes. */
  radioStatic() {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 1.3;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1800;
    bp.Q.value = 0.5;
    const g = ctx.createGain();
    const t0 = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);
    src.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    src.start(t0, Math.random() * 0.5, 0.45);
  }

  setEngine(load: number, hydraulics: boolean) {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.hydGain) return;
    const t = this.ctx.currentTime;
    const target = this.muted ? 0 : 0.028 + load * 0.05;
    this.engineGain.gain.setTargetAtTime(target, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(52 + load * 46, t, 0.08);
    this.hydGain.gain.setTargetAtTime(this.muted || !hydraulics ? 0 : 0.018, t, 0.05);
    if (this.ambGain) {
      this.ambGain.gain.setTargetAtTime(this.muted ? 0 : 0.016, t, 0.2);
    }
  }

  tone(freq: number, dur: number, type: OscillatorType, gain = 0.08, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t0 = ctx.currentTime + when;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // One horn voice: sawtooth stack through a filter with a real
  // attack/sustain/release envelope and optional pitch scoop.
  private hornVoice(
    freqs: number[], dur: number, gain: number,
    filterFreq: number, scoop: number, breath: number,
  ) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.035);
    g.gain.setValueAtTime(gain, t0 + Math.max(0.04, dur - 0.12));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    filter.connect(g);
    g.connect(ctx.destination);
    for (const f of freqs) {
      for (const [mult, level] of [[1, 1], [2, 0.45], [3, 0.18]] as const) {
        const osc = ctx.createOscillator();
        osc.type = mult === 1 ? "sawtooth" : "square";
        osc.frequency.setValueAtTime(f * mult * (1 - scoop), t0);
        osc.frequency.exponentialRampToValueAtTime(f * mult, t0 + 0.07);
        const og = ctx.createGain();
        og.gain.value = level / freqs.length;
        osc.connect(og);
        og.connect(filter);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      }
    }
    if (breath > 0) {
      // air rushing through the trumpets
      const src = ctx.createBufferSource();
      const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 900;
      bp.Q.value = 0.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(breath, t0);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      src.start(t0);
    }
  }
  // Forklift: little electric disc horn — single nasal ~415Hz note,
  // harsh and piercing, short blast.
  forkliftHorn() {
    this.hornVoice([415], 0.45, 0.11, 2600, 0.01, 0);
  }
  // Semi: dual air trumpets a minor third apart, pitch scooping up
  // as the air hits, breath noise under a long loud blast.
  airHorn() {
    this.hornVoice([311, 370], 0.95, 0.16, 1700, 0.045, 0.012);
  }
  horn() {
    this.forkliftHorn();
  }
  beep() {
    this.tone(1250, 0.12, "sine", 0.07);
  }
  scanDone() {
    this.tone(880, 0.1, "sine", 0.07);
    this.tone(1318, 0.16, "sine", 0.07, 0.1);
  }
  reverseBeep() {
    this.tone(1560, 0.09, "square", 0.028);
  }
  thud(big: boolean) {
    this.tone(big ? 58 : 84, big ? 0.4 : 0.22, "sine", big ? 0.22 : 0.12);
    this.tone(140, 0.12, "triangle", 0.06);
  }
  clank() {
    this.tone(620, 0.14, "triangle", 0.07);
    this.tone(930, 0.1, "triangle", 0.05, 0.03);
  }
  lockClunk() {
    this.thud(false);
    this.clank();
  }
  airBrake() {
    // parking-brake hiss: filtered noise burst
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.7, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2400;
    const g = ctx.createGain();
    const t0 = ctx.currentTime;
    g.gain.setValueAtTime(0.09, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
    src.connect(hp);
    hp.connect(g);
    g.connect(ctx.destination);
    src.start();
  }
  distantDock() {
    // far-off dock sounds: a clank, a beeper, a door rumble
    const r = Math.random();
    if (r < 0.4) { this.tone(480, 0.1, "triangle", 0.018); this.tone(720, 0.08, "triangle", 0.012, 0.05); }
    else if (r < 0.7) { this.tone(1180, 0.07, "sine", 0.014); this.tone(1180, 0.07, "sine", 0.014, 0.16); }
    else this.tone(72, 0.5, "sine", 0.03);
  }
  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.32, "triangle", 0.09, i * 0.13));
  }
  crank() {
    for (let i = 0; i < 6; i++) this.tone(340 + i * 60, 0.07, "square", 0.035, i * 0.11);
  }
}

/** Additive ribbon trail behind a wheel (admin troll lift): a ring
 *  of recent ground points drawn as a fading, hue-cycling strip.
 *  World-space, preallocated, one draw call per wheel. */
class LightTrail {
  mesh: THREE.Mesh;
  private pts: Array<{ x: number; y: number; z: number; t: number }> = [];
  private posAttr: THREE.BufferAttribute;
  private colAttr: THREE.BufferAttribute;
  private static MAX = 110;
  constructor(scene: THREE.Scene) {
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(
      new Float32Array(LightTrail.MAX * 2 * 3), 3);
    this.colAttr = new THREE.BufferAttribute(
      new Float32Array(LightTrail.MAX * 2 * 3), 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", this.posAttr);
    geo.setAttribute("color", this.colAttr);
    const idx: number[] = [];
    for (let i = 0; i < LightTrail.MAX - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
    geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, fog: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }
  /** Feed the wheel's current ground point; call every frame while
   *  the truck is moving, and update() every frame regardless so
   *  the ribbon fades out behind a stopped truck. */
  emit(x: number, y: number, z: number, now: number) {
    const last = this.pts[this.pts.length - 1];
    if (last && Math.hypot(x - last.x, z - last.z) < 0.16) return;
    this.pts.push({ x, y, z, t: now });
    if (this.pts.length > LightTrail.MAX) this.pts.shift();
  }
  clear() {
    this.pts.length = 0;
    this.mesh.geometry.setDrawRange(0, 0);
  }
  update(now: number, hueBase: number) {
    const life = 1.15;
    while (this.pts.length && now - (this.pts[0]?.t ?? 0) > life) {
      this.pts.shift();
    }
    const n = this.pts.length;
    if (n < 2) {
      this.mesh.geometry.setDrawRange(0, 0);
      return;
    }
    const pos = this.posAttr.array as Float32Array;
    const col = this.colAttr.array as Float32Array;
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const p = this.pts[i] as { x: number; y: number; z: number; t: number };
      const q = this.pts[Math.min(i + 1, n - 1)] as typeof p;
      const r = this.pts[Math.max(i - 1, 0)] as typeof p;
      let dx = q.x - r.x;
      let dz = q.z - r.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const age = Math.min(1, (now - p.t) / life);
      const w = 0.17 * (1 - age * 0.75);
      // side vector = horizontal perpendicular of travel
      const sx = -dz * w;
      const sz = dx * w;
      const o = i * 6;
      pos[o] = p.x - sx; pos[o + 1] = p.y; pos[o + 2] = p.z - sz;
      pos[o + 3] = p.x + sx; pos[o + 4] = p.y; pos[o + 5] = p.z + sz;
      c.setHSL((hueBase + age * 0.35) % 1, 1, 0.55);
      const fade = (1 - age) * 0.9;
      col[o] = c.r * fade; col[o + 1] = c.g * fade; col[o + 2] = c.b * fade;
      col[o + 3] = c.r * fade; col[o + 4] = c.g * fade;
      col[o + 5] = c.b * fade;
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, (n - 1) * 6);
  }
}

/** HOTAS / gamepad tuning for the drone + RC heli (David's
 *  settings section): sensitivity, deadzone, expo curve, per-axis
 *  inverts, and explicit device/axis mapping (-1 = auto-detect). */
export interface HotasSettings {
  aircraft: AircraftKind;
  acro: boolean; // drone only: full manual flips
  cockpit: boolean; // heli deploys into the cockpit seat
  sensitivity: number; // cyclic (pitch/roll) 0.3..2
  yawSensitivity: number;
  throttleSensitivity: number;
  deadzone: number; // 0..0.3
  expo: number; // 0 linear .. 1 full cubic soft-centre
  invertPitch: boolean;
  invertRoll: boolean;
  invertYaw: boolean;
  invertThrottle: boolean;
  pitchDev: number; pitchAxis: number;
  rollDev: number; rollAxis: number;
  yawDev: number; yawAxis: number;
  throttleDev: number; throttleAxis: number;
  boostDev: number; boostBtn: number; // -1 = stick trigger (btn 0)
  camDev: number; camBtn: number; // -1 = stick button 1
  lookYawDev: number; lookYawAxis: number; // HOTAS camera look
  lookPitchDev: number; lookPitchAxis: number;
  tuneV: number; // tuning-defaults version (one-time retune migration)
  // WARDOGS-style flight assists (esc menu toggles, David)
  assistLevel: boolean; // cyclic = lean angle, centre self-levels
  assistTurn: boolean; // banking coordinates the turn
  assistHover: boolean; // altitude hold at hover collective
  assistLanding: boolean; // ground cushion + touchdown levelling
}
/** Every RC aircraft David can fly (M cycles in this order). */
export type AircraftKind = "quad" | "heli" | "bubble" | "huey" | "plane";
export const AIRCRAFT_ORDER: AircraftKind[] =
  ["quad", "heli", "bubble", "huey", "plane"];
export const AIRCRAFT_INFO: Record<AircraftKind, {
  name: string; icon: string; chase: number;
  eye: [number, number, number]; radius: number; vRadius: number;
}> = {
  // real-RC size (David): chase/eye/radii scaled with the models
  quad: { name: "Survey drone", icon: "🛸", chase: 5.2,
    eye: [0, -0.04, -0.26], radius: 0.34, vRadius: 0.26 },
  heli: { name: "Little Bird", icon: "🚁", chase: 5.4,
    eye: [0, 0.125, 0.01], radius: 0.36, vRadius: 0.28 },
  bubble: { name: "DG Bubble", icon: "🫧", chase: 5.6,
    eye: [0, 0.13, 0.08], radius: 0.34, vRadius: 0.3 },
  huey: { name: "UH-1Y Venom", icon: "🚁", chase: 6.6,
    eye: [-0.093, 0.17, -0.06], radius: 0.44, vRadius: 0.34 },
  plane: { name: "Tiny plane", icon: "✈", chase: 4.4,
    eye: [0, 0.06, -0.2], radius: 0.36, vRadius: 0.16 },
};
const isHeliKind = (a: AircraftKind) =>
  a === "heli" || a === "bubble" || a === "huey";
/** Per-heli feel (David): Little Bird agile baseline; DG Bubble
 *  light + floaty (gentle rates, pendulum lag, draggy, low top
 *  speed); UH-1Y HEAVY (slow rates, big inertia, slow spool and
 *  collective, strong thrust, fast once she's moving). */
const HELI_PARAMS: Record<"heli" | "bubble" | "huey", {
  hover: number; pitchRate: number; rollRate: number;
  yawRate: number; rateLag: number; drag: number; dragSpeed: number;
  maxSpeed: number; spoolUp: number; spoolDown: number;
  skidY: number; smooth: number; leverRate: number;
  collRate: number; rotorSpin: number; shake: number;
  leanPitch: number; leanRoll: number; // WARDOGS max lean, rad
}> = {
  // rates retuned calmer (David: "super sensitive with inputs") —
  // full throw still rolls her all the way around, just not twitchy;
  // spoolUp faster + higher idle so a landing never feels like the
  // controls died while the rotor winds back up
  // drag up + top speed down (David: lean a bit and she goes SO
  // fast that way) — a lean still moves her, it just settles at a
  // sane speed instead of running away
  heli: { hover: 0.55, pitchRate: 1.55, rollRate: 2.0, yawRate: 1.1,
    rateLag: 2.6, drag: 0.28, dragSpeed: 0.016, maxSpeed: 17,
    spoolUp: 0.85, spoolDown: 0.22, skidY: 0.25, smooth: 6,
    leverRate: 9, collRate: 0.5, rotorSpin: 47, shake: 1,
    leanPitch: 0.58, leanRoll: 0.72 },
  bubble: { hover: 0.48, pitchRate: 1.15, rollRate: 1.5, yawRate: 0.9,
    rateLag: 2.0, drag: 0.34, dragSpeed: 0.02, maxSpeed: 14,
    spoolUp: 0.65, spoolDown: 0.18, skidY: 0.3, smooth: 5,
    leverRate: 7, collRate: 0.42, rotorSpin: 34, shake: 0.8,
    leanPitch: 0.5, leanRoll: 0.62 },
  huey: { hover: 0.62, pitchRate: 1.0, rollRate: 1.3, yawRate: 0.75,
    rateLag: 1.5, drag: 0.2, dragSpeed: 0.011, maxSpeed: 20,
    spoolUp: 0.5, spoolDown: 0.14, skidY: 0.34, smooth: 4.5,
    leverRate: 5.5, collRate: 0.36, rotorSpin: 38, shake: 1.25,
    leanPitch: 0.45, leanRoll: 0.58 },
};
const heliParams = (a: AircraftKind) =>
  HELI_PARAMS[a === "bubble" || a === "huey" ? a : "heli"];

/** Garage customization (David): body + accent paint and pimp
 *  accessories for the lift AND every aircraft. Saved in the
 *  settings profile like everything else. */
export type CustomVehicle = "lift" | AircraftKind;
export interface VehicleCustom {
  body: number; accent: number; accessories: string[];
}
export type Customization = Record<CustomVehicle, VehicleCustom>;
export const DEFAULT_CUSTOMIZATION: Customization = {
  lift: { body: 0xe85d04, accent: 0xff6200, accessories: [] },
  quad: { body: 0x171a20, accent: 0xff6200, accessories: [] },
  heli: { body: 0xc0272d, accent: 0xf2f0ea, accessories: [] },
  bubble: { body: 0xc0272d, accent: 0xf2f0ea, accessories: [] },
  huey: { body: 0x4c5548, accent: 0x39413a, accessories: [] },
  plane: { body: 0xf2f0ea, accent: 0x4d148c, accessories: [] },
};
export const CUSTOM_COLORS: Array<{ name: string; hex: number; css: string }> = [
  { name: "Freight Orange", hex: 0xe85d04, css: "#e85d04" },
  { name: "Royal Purple", hex: 0x4d148c, css: "#4d148c" },
  { name: "Signal Red", hex: 0xc0272d, css: "#c0272d" },
  { name: "Yard Blue", hex: 0x1d4ed8, css: "#1d4ed8" },
  { name: "Safety Green", hex: 0x16a34a, css: "#16a34a" },
  { name: "Hi-Vis Yellow", hex: 0xf5c518, css: "#f5c518" },
  { name: "Bubblegum Pink", hex: 0xec4899, css: "#ec4899" },
  { name: "Lagoon Teal", hex: 0x0e7490, css: "#0e7490" },
  { name: "Midnight Black", hex: 0x171a20, css: "#171a20" },
  { name: "Dock White", hex: 0xf2f0ea, css: "#f2f0ea" },
  { name: "Olive Drab", hex: 0x4c5548, css: "#4c5548" },
  { name: "Chrome Silver", hex: 0xb8bec8, css: "#b8bec8" },
];

export const DEFAULT_HOTAS: HotasSettings = {
  aircraft: "quad", acro: false, cockpit: false,
  // calmer defaults (David: super sensitive) — softer centre,
  // bigger deadzone, gentler gains; sliders can still crank it up
  sensitivity: 0.7, yawSensitivity: 0.7, throttleSensitivity: 0.8,
  deadzone: 0.1, expo: 0.55,
  invertPitch: false, invertRoll: false,
  invertYaw: false, invertThrottle: false,
  pitchDev: -1, pitchAxis: -1, rollDev: -1, rollAxis: -1,
  yawDev: -1, yawAxis: -1, throttleDev: -1, throttleAxis: -1,
  boostDev: -1, boostBtn: -1, camDev: -1, camBtn: -1,
  lookYawDev: -1, lookYawAxis: -1,
  lookPitchDev: -1, lookPitchAxis: -1,
  tuneV: 2,
  assistLevel: true, assistTurn: true,
  assistHover: true, assistLanding: true,
};

/** One-time retune for saved settings from before the calmer
 *  defaults: scale the gains down and soften the centre once,
 *  then stamp tuneV so the player's own slider moves after that
 *  are never touched again. Without this, David's saved profile
 *  would keep overriding the new defaults forever. */
export function migrateHotas(h: HotasSettings): HotasSettings {
  if ((h.tuneV ?? 0) >= 2) return h;
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, v));
  return {
    ...h,
    sensitivity: clamp(h.sensitivity * 0.7, 0.4, 0.9),
    yawSensitivity: clamp(h.yawSensitivity * 0.7, 0.4, 0.95),
    throttleSensitivity: clamp(h.throttleSensitivity * 0.8, 0.45, 1),
    deadzone: clamp(Math.max(h.deadzone, 0.1), 0, 0.3),
    expo: clamp(Math.max(h.expo, 0.55), 0, 1),
    tuneV: 2,
  };
}


// dock high-bay colours (module scratch — no per-frame allocation)
const WARM = new THREE.Color(0xffb45e);
const RYG = [
  new THREE.Color(0xff2a1e), // red
  new THREE.Color(0xffc400), // yellow/gold
  new THREE.Color(0x1ec84a), // green
];

/** Pooled point particles: one Points draw call, preallocated ring
 *  buffer, zero per-frame allocation. Dead particles park at y=-999.
 *  Used for fork-scrape dust/sparks and set-down dust. */
class FxPool {
  points: THREE.Points;
  private cap: number;
  private head = 0;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private grav: number;
  private drag: number;
  private attr: THREE.BufferAttribute;
  constructor(scene: THREE.Scene, cap: number, size: number,
    color: number, opacity: number, additive: boolean,
    grav: number, drag: number) {
    this.cap = cap;
    this.grav = grav;
    this.drag = drag;
    this.pos = new Float32Array(cap * 3);
    this.vel = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.maxLife = new Float32Array(cap).fill(1);
    for (let i = 0; i < cap; i++) this.pos[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.pos, 3);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", this.attr);
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      color, size, transparent: true, opacity,
      depthWrite: false, sizeAttenuation: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);
  }
  emit(x: number, y: number, z: number, vx: number, vy: number,
    vz: number, life: number) {
    const i = this.head;
    this.head = (this.head + 1) % this.cap;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
  }
  burst(x: number, y: number, z: number, n: number, spread: number,
    up: number, life: number) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = (0.3 + Math.random() * 0.7) * spread;
      this.emit(x, y, z, Math.cos(a) * r,
        up * (0.4 + Math.random() * 0.8), Math.sin(a) * r,
        life * (0.6 + Math.random() * 0.7));
    }
  }
  update(dt: number) {
    let any = false;
    const damp = Math.max(0, 1 - this.drag * dt);
    for (let i = 0; i < this.cap; i++) {
      if ((this.life[i] as number) <= 0) continue;
      any = true;
      this.life[i] = (this.life[i] as number) - dt;
      if ((this.life[i] as number) <= 0) {
        this.pos[i * 3 + 1] = -999;
        continue;
      }
      this.vel[i * 3 + 1] = (this.vel[i * 3 + 1] as number) +
        this.grav * dt;
      this.vel[i * 3] = (this.vel[i * 3] as number) * damp;
      this.vel[i * 3 + 2] = (this.vel[i * 3 + 2] as number) * damp;
      this.pos[i * 3] = (this.pos[i * 3] as number) +
        (this.vel[i * 3] as number) * dt;
      this.pos[i * 3 + 1] = (this.pos[i * 3 + 1] as number) +
        (this.vel[i * 3 + 1] as number) * dt;
      this.pos[i * 3 + 2] = (this.pos[i * 3 + 2] as number) +
        (this.vel[i * 3 + 2] as number) * dt;
    }
    this.points.visible = any;
    if (any) this.attr.needsUpdate = true;
  }
}

/** Fading tire marks: one InstancedMesh ring buffer of ground quads.
 *  Marks shrink away after ~24s; capped, no allocation after init. */
class TireMarks {
  mesh: THREE.InstancedMesh;
  private cap = 260;
  private head = 0;
  private age: Float32Array;
  private mat4 = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private eul = new THREE.Euler();
  private scl = new THREE.Vector3();
  private posV = new THREE.Vector3();
  private data: Float32Array; // x,y,z,heading,width,len
  constructor(scene: THREE.Scene) {
    this.age = new Float32Array(this.cap).fill(999);
    this.data = new Float32Array(this.cap * 6);
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(geo,
      new THREE.MeshBasicMaterial({
        color: 0x101114, transparent: true, opacity: 0.42,
        depthWrite: false,
      }), this.cap);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.cap; i++) {
      this.mat4.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(i, this.mat4);
    }
    scene.add(this.mesh);
  }
  stamp(x: number, y: number, z: number, heading: number,
    width: number, len: number) {
    const i = this.head;
    this.head = (this.head + 1) % this.cap;
    this.age[i] = 0;
    this.data.set([x, y, z, heading, width, len], i * 6);
    this.write(i, 1);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  private write(i: number, k: number) {
    const d = i * 6;
    this.posV.set(this.data[d] as number, this.data[d + 1] as number,
      this.data[d + 2] as number);
    this.eul.set(0, this.data[d + 3] as number, 0);
    this.quat.setFromEuler(this.eul);
    this.scl.set((this.data[d + 4] as number) * k, 1,
      (this.data[d + 5] as number) * k);
    this.mat4.compose(this.posV, this.quat, this.scl);
    this.mesh.setMatrixAt(i, this.mat4);
  }
  update(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.cap; i++) {
      const a = this.age[i] as number;
      if (a > 26) continue;
      this.age[i] = a + dt;
      if (a > 20) { // shrink out over the last seconds
        this.write(i, Math.max(0, 1 - (a - 20) / 6));
        dirty = true;
      }
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Game {
  touch = { drive: 0, steer: 0, fork: 0, tilt: 0, side: 0, drift: 0 };
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private warehouse: WarehouseRig;
  private player: ForkliftRig;
  private supervisor: PersonRig;
  private damienSupervisor: PersonRig | null = null;
  private supIsDamien = false;
  private activeSup(): PersonRig {
    return this.supIsDamien && this.damienSupervisor
      ? this.damienSupervisor : this.supervisor;
  }
  private pedestrian: PersonRig;
  private walker: PersonRig; // the player on foot
  // built character bodies cached by character+vest: tapping around
  // the menu picker used to rebuild three full models per tap
  private characterCache = new Map<string, {
    op: THREE.Group; walker: PersonRig; semiOp: THREE.Group | null;
  }>();
  private appliedCharacterKey = "";
  private carriedBoard: THREE.Group;
  private carriedBars: THREE.Group;
  private audio = new DockAudio();
  private events: GameEvents;
  private keys = new Set<string>();
  private raf = 0;
  private lastT = performance.now();
  private lastRenderT = 0;
  private softwareGL = false;
  private disposed = false;
  private elapsed = 0;

  // player state
  private pos = new THREE.Vector3(0, 0, 13.5);
  private heading = Math.PI;
  private speed = 0;
  private steer = 0;
  // lift paint + the admin troll lift (David only — the App gates
  // FANCY_LIFT behind owner/code; the engine double-checks the flag)
  private liftStyle = 0;
  private fancy = false;
  private fancyTrim: FancyTrim | null = null;
  private fancyTrails: LightTrail[] = [];
  private vel = new THREE.Vector2(); // world velocity (drift model)
  private drifting = false;
  // survey drone (David: fly it with HOTAS controllers) — N deploys
  // / recalls, stick+throttle via the Gamepad API, WASD/QE/RF too
  private droneMode = false;
  private droneRig: DroneRig | null = null;
  private dronePos = new THREE.Vector3(0, 6, 0);
  private droneVel = new THREE.Vector3();
  private droneYaw = 0;
  private dronePitch = 0; // visual tilt
  private droneRoll = 0;
  private droneFpv = false;
  // full-manual attitude: quaternion so loops/rolls/inverted all
  // work. Heli collective is a position 0..1 (idle..full, hover
  // ~0.55) that stays where the pilot leaves it.
  private droneQuat = new THREE.Quaternion();
  private heliCollective = 0.55;
  private heliAngVel = new THREE.Vector3(); // body rates rad/s
  private heliRotor = 1; // rotor speed 0..1 (spool/idle/governed)
  private heliRotorAngle = 0;
  private heliGrounded = false;
  private heliEngineOn = true;
  /** Prop/rotor strike debris (David): blades explode off and fly
   *  apart with real physics — gravity, tumble, bounce, friction. */
  private debris: {
    mesh: THREE.Mesh; vel: THREE.Vector3;
    ang: THREE.Vector3; life: number;
  }[] = [];
  private propBroken = false; // K toggles; off = autorotate
  private heliCyclic = new THREE.Vector2(); // pitch, roll inputs
  private heliYawIn = 0;
  private heliLandToastAt = -99;
  private heliSmooth = new THREE.Vector3(); // low-passed cyclic/yaw (less shaky)
  private airHitCd = 0; // aircraft impact toast/thud throttle
  // cockpit head-look (drag in first person) + chase orbit offset
  private headYaw = 0;
  private headPitch = 0;
  // RC obstacle course (gates/solids, RC mode only)
  private rcCourse: THREE.Group | null = null;
  private rcGates: Array<{
    pos: THREE.Vector3; axis: "x" | "z"; radius: number;
    mat: THREE.MeshStandardMaterial; ring: THREE.Mesh;
  }> = [];
  private rcSolids: Array<{
    minX: number; maxX: number; minZ: number; maxZ: number;
    bottom: number; top: number;
  }> = [];
  private rcGateIdx = 0;
  private rcLapStart = 0;
  private rcPrevPos = new THREE.Vector3();
  private rcClipToastAt = -99;
  // RC pilot avatar: your character stands still on the dock with
  // goggles + transmitter while you fly (David)
  private pilotGear: RcPilotGear | null = null;
  private pilotStand = new THREE.Vector3(0, 0, 20.5);
  private pilotFacing = 0;
  private dronePadName = "";
  private dronePropSpin = 0;
  private heliRig: HeliRig | null = null;
  private bubbleRig: HeliRig | null = null;
  private hueyRig: HeliRig | null = null;
  private planeRig: PlaneRig | null = null;
  private customization: Customization =
    structuredClone(DEFAULT_CUSTOMIZATION);
  private accessoryKits = new Map<string, Map<string, THREE.Group>>();
  private garageVehicle: CustomVehicle | null = null;
  // garage stage camera (David: vehicle big + centred, never
  // behind the menu): zoom factor, drag pitch, auto-spin toggle
  private garageZoom = 1;
  private garagePitch = 0;
  private garageSpin = true;
  private activeHeliRig(): HeliRig | null {
    return this.hotas.aircraft === "bubble" ? this.bubbleRig
      : this.hotas.aircraft === "huey" ? this.hueyRig : this.heliRig;
  }
  // mini RC plane state: throttle position, prop spool, on-gear
  private planeThrottle = 0.55;
  private planeProp = 1;
  private planePropAngle = 0;
  private planeGrounded = false;
  private planeControls = new THREE.Vector3(); // pitch, roll, yaw inputs
  private planeLandToastAt = -99;
  // giant everyday-object fly-throughs (RC mode): oriented solids
  private rcAirBoxes: Array<{
    cx: number; cy: number; cz: number;
    hx: number; hy: number; hz: number;
    cos: number; sin: number; label: string;
  }> = [];
  private hotas: HotasSettings = { ...DEFAULT_HOTAS };
  private droneCamBtn = false;
  private rcMode = false; // clear dock, nobody home, just fly
  private forkH = 0.06;
  private sideShift = 0; // carriage lateral offset, +right
  private pickSideShift = 0;
  private tilt = 0.06; // radians, + = back
  private seatbelt = true;
  private cameraMode = 0; // 0 chase, 1 high, 2 cab, 3 terminal overhead
  private camPos = new THREE.Vector3(8, 5, 24);
  private tipRoll = 0;
  // player-adjustable camera: drag to orbit, wheel/pinch to zoom
  private camYaw = 0; // offset from behind-the-truck, radians
  private camPitch = 0.42; // elevation angle
  private camDist = 9.5;
  private camDrag: { id: number; x: number; y: number } | null = null;
  // mouse camera is ALWAYS live on the forklift (David): drag looks
  // around within the operator/skid-focus view, drag orbits in chase,
  // plain wheel zooms either view. Auto cameras never fight the mouse.
  private focusYaw = 0;
  private focusPitch = 0;
  private focusZoom = 0; // -1 wide .. 1 tight, operator-view wheel zoom
  private alignedToastDone = false;
  // auto first-person at full fork engagement (David's ask): swap to
  // Noah's eye view with fork tips just barely visible, swap back on
  // withdrawal; manual camera input overrides for that pick
  private autoFp = true;
  private autoFpActive = false;
  private autoFpOverride = false;
  // override is per-approach only (David: approach angle EVERY
  // time) — it dies when the skid changes, he backs clear, picks
  // the load up, gets off/on, or a few seconds pass. Before, one
  // drag/C press suppressed the approach cam for every later skid.
  private autoFpOverridePallet: number | null = null;
  private autoFpOverrideT = 0;
  private autoFpHintDone = false;
  // ghost lift in operator view (David: whole truck at 20% opacity,
  // forks stay solid so blades/tips read against floor and skid) —
  // cloned materials, player truck only, operator stays solid
  private ghostLift = true;
  private reverseLook = true; // auto look-back camera while reversing
  private reverseBlend = 0;
  private reverseOverride = false;
  // semi camera state (separate from forklift reverse look-back)
  private hostlerCamHeading = -Math.PI / 2;
  private backingBlend = 0;
  private coupleBlend = 0;
  private hostlerManualT = 0; // drag/arrow override timer
  private ghostBlend = 1; // 1 = solid, 0 = ghosted (almost invisible)
  private mastBlend = 1; // mast assembly fades in operator view ALWAYS (David screenshot: solid mast hid the forks)
  private forkMats: THREE.MeshStandardMaterial[] = [];
  private playerTag: THREE.Sprite | null = null;
  private walkerTag: THREE.Sprite | null = null;
  private hostlerTag: THREE.Sprite | null = null;
  private ghostMats: Array<{
    mat: THREE.Material & { opacity: number; transparent: boolean; depthWrite: boolean };
    baseOpacity: number;
    baseTransparent: boolean;
    baseDepthWrite: boolean;
    mast: boolean;
    mesh: THREE.Mesh;
    castShadow: boolean;
  }> = [];
  private camLook = new THREE.Vector3(0, 1.2, 0);
  // mouse hydraulics (David): hold LMB + wheel = lift/lower,
  // hold RMB + wheel = tilt back/forward; wheel alone zooms.
  private mouseBtns = new Set<number>();
  private pendingFork = 0; // metres of fork travel queued by wheel
  private forkVel = 0; // m/s, ramped so taps inch and holds feather in
  private pendingTilt = 0; // radians of tilt queued by wheel
  private mouseForkDir = 0; // recent wheel-lift direction (pick/set-down)
  private mouseForkDirT = 0;
  private hydraulicHold = false; // wheel used this hold: drag won't orbit
  private camPinch = 0;
  private binds: Keybinds = { ...DEFAULT_BINDS };
  // on-foot mode
  private mode: "drive" | "foot" = "drive";
  private footPos = new THREE.Vector3();
  private footHeading = 0;
  private footCamYaw = 0; // absolute TPS camera heading on foot
  private footCamDragT = 0; // recent manual orbit suppresses follow
  private footPhase = 0;
  private footSpeed = 0;
  private carryingBoardFor: number | null = null; // door num
  private carryingBarsFor: number | null = null; // door num
  private carryingStrapFor: number | null = null; // door num
  private hazmatSecured = 0;

  // shift state
  private running = false;
  private ended: HudState["ended"] = "";
  private timeLeft = SHIFT_SECONDS;
  private safety = 100;
  private violations = 0;
  private damage = 0;
  private myLoads = 0;
  private unloaded = 0;
  private sorted = 0;
  private inboundTimers = new Map<number, number>();
  private score = 0;
  private pallets: Pallet[] = [];
  private palletSeq = 0;
  private carrying: Pallet | null = null;
  private pending: Pallet | null = null;
  private doorState = new Map<number, {
    lock: boolean; bars: boolean; board: boolean;
    barList: Array<{ zOff: number; height: number }>;
    deckY: number; deckZ: number;
  }>();
  private deckSlotIdx = 2; // chosen E-track height slot while carrying bars
  private ais: AiDriver[] = [];
  private remotes = new Map<string, RemotePlayer>();
  private gameMode: "dock" | "hostler" = "dock";
  characterId = "david"; // David leads the character selection
  private hostlerName(): string {
    return CHARACTER_NAMES[this.characterId] ?? "David";
  }
  // preview starts facing the menu camera (people face -Z, camera is
  // north of them by the office) instead of showing the back
  private previewSpin = 0.35;
  // live dock radio (boombox on the center dock stand)
  private radioStation = "paradise-rock"; // menu/start station: Paradise Rock (David)
  // when the station last changed (ms epoch): newest change wins
  // across the crew, so everyone hears the same thing (David)
  private radioStationAt = 0;
  private radioVol = 0.15; // starts at 15% (David: sounds better)
  private radioEl: HTMLAudioElement | null = null;
  private radioPlaying = false;
  private radioUnlocked = false;
  // positional boombox graph: the music comes FROM the radio on
  // the center dock stand (HRTF panner at the boombox, listener on
  // the camera, distance muffle + warehouse echo), not from
  // everywhere at once. Falls back to plain distance-faded volume
  // if a stream ever refuses CORS/WebAudio routing.
  private radioGain: GainNode | null = null;
  private radioFilter: BiquadFilterNode | null = null;
  private radioWet: GainNode | null = null;
  private radioPanner: PannerNode | null = null;
  private radioSpatial = false;
  private radioPlain = false;
  // radio watchdog: a dropped/stalled stream (or a play() the
  // browser refused at shift start) used to stay silent until the
  // station was switched by hand — now it reconnects itself
  private radioWatchT = 0;
  private radioLastTime = -1;
  private radioStallT = 0;
  private radioRetryAt = 0;
  private radioToastAt = 0;
  // silence detector: an element can report "playing" with its
  // clock advancing while the WebAudio graph outputs pure silence
  // (CORS-tainted MediaElementSource, a context the browser
  // parked) — the watchdog above can't see that, so an analyser
  // tap on the radio gain listens for actual samples. Sustained
  // digital silence while "playing" reroutes to a plain element
  // (distance-faded volume, no graph) for the rest of the session:
  // positional is nice, audible is non-negotiable (David, twice).
  private radioAnalyser: AnalyserNode | null = null;
  private radioSilentT = 0;
  private radioPlayingSince = 0;
  // Supervisor voice graph (David): Brendon's barks come FROM his
  // character — the App's one voice element routes through a loud
  // boost + compressor into an HRTF panner pinned to Brendon's head,
  // listener on the camera, so he pans/fades as you move but stays
  // LOUD across the whole dock. Jon's clips take the direct path.
  private voiceEl: HTMLAudioElement | null = null;
  private voiceGain: GainNode | null = null;
  private voiceSpatialGain: GainNode | null = null;
  private voiceDirectGain: GainNode | null = null;
  private voiceRadioGain: GainNode | null = null; // Brendon via semi CB radio
  private voicePanner: PannerNode | null = null;
  private voiceSpatial = false;
  private voiceRouted = false;
  private voiceVol = 1;
  private voiceTmp = new THREE.Vector3();
  private previewPhase = 0;
  private claimCheck: ((key: string) => boolean) | null = null;
  // Co-op authority: one client (host / first dock player) simulates
  // AI crew, NPCs, customer, respawns and fresh inbound; everyone
  // else applies that client's world state. Solo = always authority.
  private syncAuthority = true;
  private remoteWorld: Record<string, unknown> | null = null;
  private remoteYard: Array<{
    x: number; z: number; h: number; spot: string; gear?: number;
  }> | null = null;
  private lastBarkSync: { id: number; text: string; clip: string; who: string } | null = null;
  private seenBarkId = 0;
  private palletEmitT = new Map<number, { t: number; state: string }>();
  private doorStatus = new Map<number, string>();
  private stats = { flips: 0, decks: 0, straps: 0, scans: 0 };
  private hostlerRig!: HostlerRig;
  private aiHostlerRig!: HostlerRig;
  private aiHostlerOn = false;
  private aiHostlerState = { x: -22, z: -52, heading: -Math.PI / 2, speed: 0, leg: 0, pauseT: 3, t: 0, jx: 0, jz: 0 };
  private yardTrailers: YardTrailer[] = [];
  private hostler = {
    x: -6, z: -52, heading: Math.PI / 2, speed: 0, steer: 0,
    coupled: null as YardTrailer | null, onFoot: false,
    moves: 0, pullUps: 0, square: 0, damage: 0, jobIdx: 0, lastDir: 0,
    beepT: 0, crashCd: 0, prevSpeed: 0, gear: 0, rpm: 900,
  };
  // coupling / disconnect animation state (David): back under the
  // nose and press SPACE himself (David: no auto-hookup) — the
  // SEMI slides back under the apron, fifth wheel wedging under
  // the nose until the kingpin drops into the jaws, clunk. The
  // trailer never slides to the truck. On drop the character
  // reaches under and pulls the release handle.
  private coupleAnim: {
    t: number; dur: number; trailer: YardTrailer;
    sx: number; sz: number; dx: number; dz: number; // semi slide
  } | null = null;
  private releaseAnim: { t: number } | null = null;
  // tug test (David: "tug test isnt working"): the old step was
  // SPACE-only, but hostlerAction() returns null above 0.4 m/s —
  // and pulling forward to tug caps at 0.55 m/s creep, so the
  // natural tug (pull!) disabled the only button that counted,
  // while the trailer dragged along behind. Now the trailer stays
  // LOCKED (brakes/chocks/gear) and pulling forward strains
  // against it; ~0.6s of pull (or SPACE at any creep speed)
  // proves the lock and completes the step.
  private tugStrain = 0;
  private tugAnchor: { x: number; z: number } | null = null;
  // live mirrors (David): rear-facing render targets on the semi +
  // forklift mirror glass, staggered + quality-scaled for FPS
  private mirrorFeeds: Array<{
    mesh: THREE.Mesh; side: number; vehicle: "semi" | "lift";
    rt: THREE.WebGLRenderTarget | null;
    cam: THREE.PerspectiveCamera;
    mat: THREE.MeshBasicMaterial;
    fallback: THREE.Material;
  }> = [];
  private mirrorIdx = 0;
  private mirrorFrame = 0;
  private dispatchQueue: DispatchJob[] = [];
  private dispatchSeq = 0;
  // AI dispatch job in progress: timer only. David: skip the AI
  // hostler hookup maneuvers — the scripted drive-to/back-under/
  // tow/back-in cut straight through the building and behind the
  // docked trailers. He works his north-apron loop bobtail and
  // the trailer is simply spotted/pulled when the job timer ends.
  private aiDispatch: { id: string; t: number; dur: number } | null = null;
  private spotGuide: THREE.Group | null = null;
  private destBeacon: THREE.Group | null = null;
  private rearGuides: THREE.Mesh[] = [];
  private hostlerJobs: Array<{
    trailer: number; toLabel: string; x: number; z: number;
    heading: number; kind: "spot" | "pull"; dispatchId?: string;
  }> = [];
  // Party mode (David): with a human hostler in the room, the
  // hostler is the one filling the crew's doors — human doors start
  // EMPTY (chain across, no trailer) until the hostler spots a van,
  // and after 4 loads a door is FULL: hostler pulls it and spots a
  // fresh one. Solo/AI-hostler shifts keep trailers pre-spotted.
  private partyHostler = false;
  private partyHumanDoors: number[] = [];
  private partySig = "";
  private doorFill = new Map<number, "filled" | "empty" | "full">();
  private shutterT = new Map<number, number>(); // roll-up door 0 down..1 up
  private doorLoads = new Map<number, number>();
  private doorTrailer = new Map<number, number>(); // door -> trailer id
  private doorBlockCd = 0;
  // Random road semis (David): bobtail drivers roll in the gate,
  // hook a yard van and leave with it; later one drops a van back
  // in an empty spot. They yield + honk, but they're in the
  // hostler's way on purpose. Simulated by the hostler player when
  // there is one, else the sync authority; synced to everyone.
  private traffic: Array<{
    rig: HostlerRig; active: boolean; kind: "pickup" | "drop";
    phase: string; x: number; z: number; heading: number;
    speed: number; trailer: YardTrailer | null; spotIdx: number;
    pauseT: number; honkCd: number; reverse: boolean;
    backDist: number; mirrorT: number;
    stuckT: number; stuckX: number; stuckZ: number; phaseT: number;
  }> = [];
  private trafficT = 32; // first road semi ~half a minute in
  private remoteTraffic: Array<{
    x: number; z: number; h: number; on: number;
  }> | null = null;
  private marker: THREE.Group;
  private barkText: HudState["bark"] = null;
  private toast: HudState["toast"] = null;
  private barkCd = 0;
  private lastHornAt = -99;
  // honk scatter: people in the truck's path step aside (David)
  private honkScatter: Array<{
    get: () => { x: number; z: number };
    set: (x: number, z: number) => void;
    rig: PersonRig; vx: number; vz: number; t: number; phase: number;
  }> = [];
  private idleT = 0;
  private unhingedT = 30; // ambient Brendon rambling timer
  private ambientFlip = false; // unhinged <-> dockLife sayings
  private lastBarkIdx = new Map<string, number>();
  private forkWarnT = 0;
  private beltWarnT = 0;
  private violationCd = new Map<string, number>();
  private scanT = 0;
  private scanCd = 0;
  private scanStopT = 0;
  private action: {
    kind: "lock" | "bars" | "board" | "pickBoard" | "pickBars"
      | "removeBoard" | "removeBars" | "pickStrap" | "strap" | "unstrap";
    door: DoorRig; t: number; dur: number; palletId?: number;
  } | null = null;
  private forkHitCd = 0;
  private nudgeCd = 0;
  private countdown = 0;
  private spawnSlot = 2; // centre slot solo (Door 45)
  // Every dock player owns ONE outbound door + the painted drop-off
  // area in front of it (David): the local player by crew slot,
  // co-op teammates by their slot, AI fills the doors left over.
  // Freight you handle is destined for YOUR door, and lock/deck
  // work only happens at your door — nobody piles onto a teammate.
  private myDoor = 45;
  private doorSigns = new Map<number, THREE.Sprite>();
  private doorSignSig = "";
  private rampWarnCd = 0;
  // Cross-dock (David): INBOUND + trap on the north 20s side,
  // OUTBOUND loading into the other side's doors — south 43/45/47.
  // Which north doors are inbound/trap randomizes every shift; the
  // rest of the north row sits closed. South is always outbound.
  private doorRoles: Map<number, "inbound" | "outbound" | "trap" | "closed"> =
    new Map(DOORS.map((d) => [d.num,
      d.side === "south" ? "outbound"
        : d.num === 21 || d.num === 25 ? "inbound"
        : d.num === TRAP_DOOR ? "trap" : "closed"] as const));
  private isInbound(num: number) { return this.doorRoles.get(num) === "inbound"; }
  private isTrap(num: number) { return this.doorRoles.get(num) === "trap"; }
  private trapDoorNum() {
    return DOORS.find((d) => this.isTrap(d.num))?.num ?? TRAP_DOOR;
  }
  private inboundDoors() {
    return DOORS.filter((d) => this.isInbound(d.num)).map((d) => d.num);
  }
  private destDoors() {
    return DOORS.filter((d) => this.doorRoles.get(d.num) === "outbound");
  }
  private rollDoorRoles() {
    const north = DOORS.filter((d) => d.side === "north")
      .sort(() => rnd() - 0.5);
    this.doorRoles.clear();
    north.forEach((d, i) => {
      this.doorRoles.set(d.num,
        i === 0 ? "trap" : i <= 2 ? "inbound" : "closed");
    });
    for (const d of DOORS) {
      if (d.side === "south") this.doorRoles.set(d.num, "outbound");
    }
    for (const rig of this.warehouse.doors) {
      const role = this.doorRoles.get(rig.def.num);
      rig.roleSigns.inbound.visible = role === "inbound";
      rig.roleSigns.outbound.visible = role === "outbound";
      rig.roleSigns.trap.visible = role === "trap";
    }
    // every player gets their own outbound door (see assignDoors)
    for (const ai of this.ais) ai.claimDoor = 0;
    this.assignDoors();
  }
  private doorPlanText(): string {
    const inn = this.inboundDoors().join(" + ");
    const out = this.destDoors().map((d) => d.num).join(", ");
    const mine = this.myDoor
      ? ` Your door is ${this.myDoor} — the orange DROP-OFF ${this.myDoor} box in front of it is your area.`
      : "";
    return `INBOUND Doors ${inn} + trap ${this.trapDoorNum()} (north side) → cross the dock → OUTBOUND Doors ${out} (south side), one door per player.${mine}`;
  }
  /** Door whose trailer contains a point, either side. */
  private trailerDoorAt(px: number, pz: number): DoorDef | undefined {
    return DOORS.find((d) => d.open &&
      Math.abs(px - d.x) < TRAILER.width / 2 + 0.2 &&
      (pz - doorWallZ(d)) * doorDir(d) > -0.2 &&
      (pz - doorWallZ(d)) * doorDir(d) < TRAILER.depth);
  }
  private loadShift = 0; // accumulated instability of a crooked pick
  private customer: {
    rig: CustomerRig; person: PersonRig;
    state: "arriving" | "waiting" | "loaded" | "leaving";
    z: number; waitT: number; loadedPallet: Pallet | null;
    color: number; look: object; // synced so every screen matches
  } | null = null;
  private customerTimer = 170; // will-call is RARE (David)
  private customerSeq = 0;
  private hudT = 0;
  private fpsEma = 60;
  // displayed FPS: frames counted over a 0.5s window — the raw EMA
  // jumped with refresh rate and made Settings (light menu render,
  // 120) disagree with pause (heavy shift, 53-71) at a glance
  private fpsDisplay = 60;
  private fpsFrames = 0;
  private fpsWindowT = 0;
  private lastDrawCalls = 0;
  private lastTris = 0;
  // Auto starts at step 2 (Balanced, no GTAO scene re-render) and
  // earns its way up — starting at Ultra meant every shift opened
  // with seconds of slideshow while the ladder walked down.
  private qualityStep = 2;
  private qualityT = 0;
  private qualityGoodWindows = 0; // sustained-good count before stepping up
  // spectate (David): ride along with a teammate, Tab cycles
  private spectateId: string | null = null;
  private spectateDist = 7;
  private shadowFocus = new THREE.Vector3(1e9, 0, 1e9);
  // scratch objects for per-frame paths (no GC churn = steady frames)
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpQ1 = new THREE.Quaternion();
  private tmpColA = new THREE.Color();
  private tmpColB = new THREE.Color();
  private dockLightsWarm = false; // fixtures already at steady warm
  private qualityLabel = "Balanced";
  // HDR post chain (GTAO/bloom/grade); null on software GL, which
  // keeps the direct renderer so audit VMs stay responsive
  private pipeline: PostPipeline | null = null;
  private graphicsMode: GraphicsMode = "auto";
  // menu/pause perf mode: lower internal resolution + shadow map
  // refreshed a few times a second instead of every frame, so the
  // character preview can render every frame smoothly instead of
  // the old 15fps slideshow at full res (David: menu very laggy)
  private perfMenu: boolean | null = null;
  private shadowT = 0;
  private shadowFrame = 0; // gameplay shadow refreshes every 2nd frame
  private ambientAcc = 0; // NPC/AI updates run at 30Hz in the menu
  private dust: THREE.Points | null = null;
  // pooled polish FX (dust/sparks/tire marks/lens flare).
  // No exhaust smoke: David called it lame and a possible FPS
  // drain, so the steam pool is gone, not just turned down.
  private fxDust!: FxPool;
  private fxSparks!: FxPool;
  private tireMarks!: TireMarks;
  private flare: THREE.Sprite | null = null;
  private flareGhost: THREE.Sprite | null = null;
  private fxT = 0;
  private markT = 0;
  private perfectToastJob = -1;
  private ambT = 0;
  // dusk sky + weather (clear / rain / snow, Settings toggle)
  private weather: "clear" | "rain" | "snow" = "clear";
  private precip: THREE.Points | null = null;
  private precipVel: Float32Array | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private skyUniforms: Record<string, { value: THREE.Color }> | null = null;
  private starMat: THREE.PointsMaterial | null = null;
  private weatherMode: "clear" | "rain" | "snow" = "clear";
  private shiftTotalSecs = SHIFT_SECONDS;
  private odo = 0; // distance travelled, drives suspension bounce
  private ambientT = 6;
  private prevForkH = 0;
  private reverseBeepT = 0;
  private pedState = { active: false, t: 14, x: -9, dir: 1, phase: 0 };
  private supState = {
    x: -8, z: -20.5, dir: 1, phase: 0, pointT: 0,
    mode: "patrol" as "patrol" | "stumble" | "vape" | "storm" | "dance",
    t: 0, vx: 0, vz: 0, hits: 0, hitCd: 0, danceCd: 42,
    leg: 0, pauseT: 0, heading: -Math.PI / 2,
  };
  private bryant: PersonRig;
  // Driver Brock AI (David): moves ONE freight, parks his lift by
  // the door, then stands out with Chantelle when she smokes,
  // saying "Sheesh". Playable too — selecting him removes the AI.
  private brockLift!: ForkliftRig;
  private brockPerson!: PersonRig;
  private brockProp!: THREE.Group;
  private brockSheesh!: THREE.Sprite;
  private brockSuppressed = false;
  private brockRoomSuppressed = false;
  private brockState = {
    mode: "work" as "work" | "walk" | "stand",
    x: -16, z: -21.6, heading: Math.PI, leg: 0, pauseT: 2.2,
    phase: 0, sheeshT: 8, label: "moving one freight, then he's done",
    carrying: false,
  };
  private bryantState = {
    x: -18, z: 15.2, dir: 1, phase: 0, pauseT: 0, workT: 0, bumpCd: 0,
    targetX: 18, label: "working the staging lanes",
  };
  private chantelle: PersonRig;
  private chantelleCig: THREE.Group;
  private chantelleSmoke: THREE.Group;
  private chantelleState = {
    mode: "stand" as "stand" | "toSmoke" | "smoke" | "return" | "dance",
    t: 14, leg: 0, x: CHANTELLE_HOME.x, z: CHANTELLE_HOME.z,
    danceCd: 20,
    heading: Math.PI, phase: 0, bumpCd: 0, sidestepT: 0,
    label: "at the dock stand",
  };
  private jon: PersonRig | null = null;
  private jonState = {
    x: 6, z: -4, phase: 0, celebrateT: 0, spinT: 0, outfit: "",
    outfitIdx: 0, outfitT: 26, spinSwapped: false,
    banner: null as { text: string; id: number } | null, bumpCd: 0,
    // random roam (David): walk to a random dock spot, clipboard
    // pause, dance break, repeat — never parked in a door swing
    tx: 6, tz: -4, pauseT: 3, heading: Math.PI, walkPhase: 0,
  };
  private supVape: THREE.Group;
  private supCloud: THREE.Group;
  private timeWarned = new Set<number>();
  private tipT = 0;
  private tipRisk = 0;
  private officeVisited = false;
  private respawnQueue: number[] = [];

  constructor(canvas: HTMLCanvasElement, events: GameEvents) {
    this.events = events;
    // Software GL (audit VMs, old laptops) saturates the main thread
    // rendering this scene at full res with shadows/MSAA — probe it
    // on a throwaway context first (antialias is creation-time), then
    // build the real renderer: MSAA + full res on a real GPU (the
    // models read crisp, no shimmering edges), lean on software GL.
    try {
      const probe = document.createElement("canvas")
        .getContext("webgl2") as WebGL2RenderingContext | null;
      if (probe) {
        const ext = probe.getExtension("WEBGL_debug_renderer_info");
        const name = ext
          ? String(probe.getParameter(ext.UNMASKED_RENDERER_WEBGL))
          : "";
        this.softwareGL =
          /swiftshader|llvmpipe|software|angle \(google/i.test(name);
        probe.getExtension("WEBGL_lose_context")?.loseContext();
      }
    } catch { this.softwareGL = false; }
    // software GL gets the lean geometry/material path (see
    // builders.setLowDetail) so its main thread stays responsive
    setLowDetail(this.softwareGL);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      // the post chain renders into its own MSAA buffer, so canvas
      // antialiasing only paid for a resolve nobody sees; software
      // GL renders direct and can't afford it either
      antialias: false,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, this.softwareGL ? 1 : 2));
    this.renderer.shadowMap.enabled = !this.softwareGL;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // the post chain renders the scene several times per frame;
    // accumulate draw stats across all of it for the perf readout
    this.renderer.info.autoReset = false;
    this.scene.background = new THREE.Color(0x232038);
    this.scene.fog = new THREE.Fog(0x2e2742, 95, 520);
    this.camera = new THREE.PerspectiveCamera(56, 1, 0.05, 900);

    // image-based lighting from a dusk terminal (ember west,
    // high-bay strips overhead) so paint/glass/floor reflections
    // match the scene instead of a generic studio room
    this.scene.environment = makeDuskEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.52;
    if (!this.softwareGL) {
      this.pipeline = new PostPipeline(
        this.renderer, this.scene, this.camera);
    }

    // ---- dusk sky: gradient dome (ember west -> deep blue east),
    // early stars, a low moon. One shader draw + one Points draw.
    {
      const sky = new THREE.Mesh(
        new THREE.SphereGeometry(420, 28, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide, depthWrite: false, fog: false,
          uniforms: {
            uDetail: { value: this.softwareGL ? 0 : 1 },
            top: { value: new THREE.Color(0x1b2340) },
            mid: { value: new THREE.Color(0x4a3a5e) },
            horizon: { value: new THREE.Color(0xd96a35) },
            ground: { value: new THREE.Color(0x241e2e) },
          },
          vertexShader: `
            varying vec3 vDir;
            void main() {
              vDir = normalize(position);
              gl_Position = projectionMatrix * modelViewMatrix *
                vec4(position, 1.0);
            }`,
          fragmentShader: `
            uniform float uDetail;
            uniform vec3 top; uniform vec3 mid;
            uniform vec3 horizon; uniform vec3 ground;
            varying vec3 vDir;
            float hash(vec2 p) {
              return fract(sin(dot(p, vec2(127.1, 311.7))) *
                43758.5453);
            }
            float noise(vec2 p) {
              vec2 i = floor(p);
              vec2 f = fract(p);
              f = f * f * (3.0 - 2.0 * f);
              return mix(
                mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                mix(hash(i + vec2(0.0, 1.0)),
                  hash(i + vec2(1.0, 1.0)), f.x), f.y);
            }
            float fbm(vec2 p) {
              float v = 0.0;
              float a = 0.55;
              for (int i = 0; i < 4; i++) {
                v += a * noise(p);
                p = p * 2.13 + vec2(17.3, 9.1);
                a *= 0.5;
              }
              return v;
            }
            void main() {
              vec3 dir = normalize(vDir);
              float h = clamp(dir.y, -1.0, 1.0);
              float west = clamp(-dir.x * 0.5 + 0.5, 0.0, 1.0);
              vec3 col = mix(mid, top, smoothstep(0.08, 0.65, h));
              float glow = pow(1.0 - abs(h), 5.0) *
                (0.35 + 0.65 * west);
              col = mix(col, horizon, clamp(glow, 0.0, 1.0));
              // low sun west-northwest, matching the key light:
              // hot core (blooms) inside a wide ember halo
              vec3 sunDir = normalize(vec3(-0.82, 0.055, -0.34));
              float sunAmt = max(dot(dir, sunDir), 0.0);
              col += vec3(1.35, 0.52, 0.16) * pow(sunAmt, 90.0) * 1.6;
              col += vec3(0.85, 0.34, 0.12) * pow(sunAmt, 7.0) * 0.55;
              // dusk cloud deck: fbm banks lit ember from the west,
              // deep purple in shadow — one shader, no textures
              if (uDetail > 0.5 && h > 0.015) {
                vec2 cp = dir.xz / (dir.y + 0.28) * 1.35;
                float cov = fbm(cp + vec2(3.7, 8.2));
                float bank = smoothstep(0.5, 0.78, cov) *
                  smoothstep(0.015, 0.14, h) *
                  (1.0 - smoothstep(0.42, 0.85, h));
                float lit = clamp(west * 0.85 +
                  pow(sunAmt, 3.0) * 0.6, 0.0, 1.0);
                vec3 cloudCol = mix(
                  vec3(0.16, 0.13, 0.26),
                  vec3(0.98, 0.44, 0.22), lit * 0.75);
                cloudCol = mix(cloudCol, vec3(0.42, 0.3, 0.48),
                  smoothstep(0.2, 0.6, h) * 0.5);
                col = mix(col, cloudCol, bank * 0.82);
              }
              col = mix(col, ground, smoothstep(-0.02, -0.3, h));
              gl_FragColor = vec4(col, 1.0);
            }`,
        }),
      );
      sky.renderOrder = -10;
      this.skyUniforms = (sky.material as THREE.ShaderMaterial)
        .uniforms as Record<string, { value: THREE.Color }>;
      this.scene.add(sky);
      const starN = 700;
      const starPos = new Float32Array(starN * 3);
      for (let i = 0; i < starN; i++) {
        const a = Math.random() * Math.PI * 2;
        const y = 0.18 + Math.random() * 0.8;
        const r = Math.sqrt(Math.max(0, 1 - y * y)) * 405;
        starPos[i * 3] = Math.cos(a) * r;
        starPos[i * 3 + 1] = y * 405;
        starPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute("position",
        new THREE.BufferAttribute(starPos, 3));
      const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
        color: 0xdfe6ff, size: 1.6, sizeAttenuation: false,
        transparent: true, opacity: 0.65, depthWrite: false, fog: false,
      }));
      stars.renderOrder = -9;
      this.starMat = stars.material as THREE.PointsMaterial;
      this.scene.add(stars);
      const moon = new THREE.Mesh(
        new THREE.CircleGeometry(13, 28),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(1.25, 1.18, 1.02), fog: false,
        }),
      );
      moon.position.set(265, 205, -295);
      moon.lookAt(0, 0, 0);
      this.scene.add(moon);
      const moonHalo = new THREE.Mesh(
        new THREE.CircleGeometry(24, 28),
        new THREE.MeshBasicMaterial({
          color: 0xcfd8f2, transparent: true, opacity: 0.16,
          depthWrite: false, fog: false,
        }),
      );
      moonHalo.position.copy(moon.position).multiplyScalar(0.99);
      moonHalo.lookAt(0, 0, 0);
      this.scene.add(moonHalo);
    }

    // lights: dusk-blue hemisphere over warm ground bounce, low
    // amber key from the west (long shadows), cool moon fill east
    this.hemiLight = new THREE.HemisphereLight(0x8a94c4, 0x4a3826, 0.85);
    this.scene.add(this.hemiLight);
    const key = new THREE.DirectionalLight(0xffb37a, 2.55);
    key.position.set(-34, 30, -14);
    key.castShadow = true;
    key.shadow.mapSize.set(1536, 1536); // applyQuality resizes per step
    key.shadow.camera.left = -42;
    key.shadow.camera.right = 42;
    key.shadow.camera.top = 33;
    key.shadow.camera.bottom = -33;
    key.shadow.camera.far = 110;
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.025;
    key.shadow.radius = 4;
    this.scene.add(key);
    this.scene.add(key.target);
    this.keyLight = key;
    const fill = new THREE.DirectionalLight(0x9db4dd, 0.5);
    fill.position.set(30, 22, 18);
    this.scene.add(fill);
    // (No hall point lights: hemisphere + key/fill carry the interior, and
    // the only point light in the scene is the player's beacon.)

    this.warehouse = buildWarehouse();
    { // dock dust motes drifting in the light — one Points draw call
      const N = 420;
      const pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 110;
        pos[i * 3 + 1] = 0.4 + Math.random() * 5.2;
        pos[i * 3 + 2] = -24 + Math.random() * 50;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      this.dust = new THREE.Points(geo, new THREE.PointsMaterial({
        color: 0xffe6c4, size: 0.045, transparent: true, opacity: 0.35,
        depthWrite: false,
      }));
      this.scene.add(this.dust);
    }
    this.fxDust = new FxPool(this.scene, 220, 0.34, 0xcbb59a, 0.3, false, -0.35, 1.6);
    this.fxSparks = new FxPool(this.scene, 140, 0.09, 0xffb347, 0.95, true, -5.5, 0.4);
    this.tireMarks = new TireMarks(this.scene);
    this.flare = glowSprite(7, 0xffd9a0, 0);
    this.flare.renderOrder = 8;
    this.scene.add(this.flare);
    this.flareGhost = glowSprite(2.6, 0x9fd0ff, 0);
    this.flareGhost.renderOrder = 8;
    this.scene.add(this.flareGhost);
    // static architecture receives shadows but doesn't cast them: keeps the
    // shadow pass to trucks, freight and people (fast on phone GPUs too)
    this.warehouse.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = false;
    });
    this.scene.add(this.warehouse.group);
    // Freeze static matrices: the terminal is thousands of meshes
    // and every render pass (main, shadow, GTAO, mirrors) used to
    // recompose every local matrix. Compose once, then only the
    // parts that actually move keep matrixAutoUpdate. Visibility
    // and material changes don't need it; moving children of a
    // live group still follow through matrixWorld.
    this.warehouse.group.updateMatrixWorld(true);
    {
      const live = new Set<THREE.Object3D>([
        ...this.warehouse.fans,
        ...this.warehouse.officeDoors,
      ]);
      for (const d of this.warehouse.doors) {
        live.add(d.shutterPanel);
        live.add(d.shutterRoll);
        live.add(d.trailerGroup);
        live.add(d.deckBoard);
      }
      this.warehouse.group.traverse((o) => {
        if (!live.has(o)) o.matrixAutoUpdate = false;
      });
    }
    for (const d of this.warehouse.doors) {
      // the trap trailer is already spotted, locked and chocked
      this.doorState.set(d.def.num, {
        lock: this.isTrap(d.def.num), bars: false, board: false,
        barList: [], deckY: TRAILER.deckY, deckZ: doorTrailerZ(d.def, 3.4),
      });
    }

    this.player = buildForklift(
      MAT.orangePaint, "114", characterLook("david", 0));
    this.scene.add(this.player.group);
    // real work-light spotlight on the player's truck: the beam
    // cones are on every lift, this one actually lights freight
    {
      const spot = new THREE.SpotLight(0xffe2ae, 85, 19, 0.52, 0.65, 1.5);
      spot.position.set(0, 2.06, -0.72);
      spot.target.position.set(0, 0.1, -9.5);
      this.player.group.add(spot);
      this.player.group.add(spot.target);
    }
    // Ghost lift: clone every material on the player's truck so
    // fading it in operator view never touches shared MAT materials
    // elsewhere. Everything ghosts to 20% opacity EXCEPT the forks
    // (blades, heels, tip caps stay solid) and the operator.
    const solidMeshes = new Set<THREE.Object3D>();
    for (const fg of this.player.forkGroups) {
      fg.traverse((o) => solidMeshes.add(o));
    }
    // forks read bright yellow in operator view (David) — cloned
    // emissive material on the player's blades/heels/tips only
    const forkGlow = new THREE.MeshStandardMaterial({
      color: 0xffd21f, roughness: 0.35, metalness: 0.25,
      emissive: 0xffb300, emissiveIntensity: 0.35,
    });
    this.forkMats = [forkGlow];
    for (const fg of this.player.forkGroups) {
      fg.traverse((o) => {
        if (o instanceof THREE.Mesh) o.material = forkGlow;
      });
    }
    this.player.operator.traverse((o) => solidMeshes.add(o));
    const mastMeshes = new Set<THREE.Object3D>();
    this.player.mast.traverse((o) => mastMeshes.add(o));
    this.player.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || solidMeshes.has(o)) return;
      const clone = (m: THREE.Material) => {
        const c = m.clone() as THREE.Material & {
          opacity: number; transparent: boolean; depthWrite: boolean;
        };
        this.ghostMats.push({
          mat: c,
          baseOpacity: c.opacity,
          baseTransparent: c.transparent,
          baseDepthWrite: c.depthWrite,
          mesh: o,
          mast: mastMeshes.has(o),
          castShadow: o.castShadow,
        });
        return c;
      };
      o.material = Array.isArray(o.material)
        ? o.material.map(clone)
        : clone(o.material);
    });
    const davidLabel = nameSprite("DAVID", "#ffd27f");
    davidLabel.position.y = 2.85;
    this.player.group.add(davidLabel);
    this.playerTag = davidLabel;

    // FedEx Brendon (David's reference photo): young, skinny, white,
    // long wavy dirty-blond hair past the shoulders with volume,
    // clean-shaven with light chin scruff — in FedEx supervisor
    // clothes: purple shirt, orange vest, radio, clipboard, badge.
    this.supervisor = buildPerson({
      vest: 0xff6200, skin: 0xf3cdaa, hat: "none",
      shirt: 0x4d148c, pants: 0x2b2e33, build: "skinny",
      hairColor: 0xa87f4e, hairStyle: "long", hairLength: 0.55,
      beardColor: 0x8a6a42, beardLength: 0.025,
      gloves: 0x2b2e33, shoes: 0x1c1d20,
    });
    // his vape (only out when he's furious) + the cloud he rips
    this.supVape = new THREE.Group();
    // in the right hand at the wrist — follows the elbow fold to
    // his mouth instead of floating off the shoulder pivot
    this.supVape.position.set(0, -0.03, -0.035);
    this.supVape.rotation.x = 0.5;
    this.supVape.add(box(0.045, 0.16, 0.045,
      new THREE.MeshStandardMaterial({ color: 0x22242a, roughness: 0.4, metalness: 0.6 }),
      0, 0, 0));
    this.supVape.add(box(0.03, 0.05, 0.03, MAT.chrome, 0, 0.1, 0));
    this.supVape.visible = false;
    this.supervisor.wristR.add(this.supVape);
    this.supCloud = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf2f4f6, transparent: true, opacity: 0.55, roughness: 1,
    });
    for (let i = 0; i < 7; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.13 + (i % 3) * 0.05, 12, 10), cloudMat,
      );
      puff.position.set((i % 3 - 1) * 0.16, i * 0.09, -0.3 - i * 0.11);
      this.supCloud.add(puff);
    }
    this.supCloud.position.set(0, 1.62, 0);
    this.supCloud.visible = false;
    this.supervisor.group.add(this.supCloud);
    const clipboard = makeClipboard();
    // Paper UP toward his face, clip at the far/top edge (David:
    // it was facing downwards). His patrol arm rides at rotation.x
    // 0.85, so the board counter-rotates -1.15 to sit at a reading
    // tilt in his left hand instead of tipping its face at the floor.
    clipboard.position.set(0, -0.03, -0.07);
    clipboard.rotation.x = -0.95;
    this.supervisor.wristL.add(clipboard);
    const supRadio = rbox(0.08, 0.17, 0.05, MAT.blackPlastic, 0.12, 0.5, -0.155, 0.015);
    this.supervisor.torso.add(supRadio);
    this.supervisor.torso.add(cyl(0.007, 0.01, 0.2, MAT.blackPlastic, 0.1, 0.68, -0.155, 8));
    // Brendon's personality kit: NO glasses (David) — earbuds in, tattoo sleeve on the right forearm, watch, keys
    // on the belt — he's a person, not a supervisor mannequin
    {
      for (const sx of [-1, 1]) {
        this.supervisor.head.add(ball(0.018, MAT.whitePaint,
          sx * 0.115, 0.0, 0.01));
      }
      const sleeve = cyl(0.052, 0.047, 0.3,
        mat(0x2e3a4a, 0.85), 0, -0.14, 0, 12);
      this.supervisor.elbowR.add(sleeve);
      const watch = new THREE.Mesh(
        new THREE.TorusGeometry(0.048, 0.016, 8, 18), MAT.blackPlastic);
      watch.position.set(0, -0.28, 0);
      watch.rotation.x = Math.PI / 2;
      this.supervisor.elbowL.add(watch);
      this.supervisor.elbowL.add(rbox(0.045, 0.055, 0.02,
        mat(0x1c2733, 0.3, 0.5), 0, -0.28, -0.045, 0.006));
      const keys = new THREE.Group();
      keys.position.set(0.17, 0.02, -0.1);
      keys.add(ball(0.028, MAT.chrome, 0, 0, 0));
      for (let i = 0; i < 3; i++) {
        const key = box(0.016, 0.07, 0.005, MAT.chrome,
          (i - 1) * 0.02, -0.055, 0);
        key.rotation.z = (i - 1) * 0.25;
        keys.add(key);
      }
      this.supervisor.torso.add(keys);
    }
    const supLabel = nameSprite("FEDEX BRENDON", "#ffb020");
    supLabel.position.y = 2.15;
    this.supervisor.group.add(supLabel);
    this.supervisor.group.position.set(-8, 0, -20.5);
    this.scene.add(this.supervisor.group);
    this.pedestrian = buildPerson({
      vest: 0xd7e021, skin: 0xe0b08a, hat: "hard", shirt: 0x595959,
      hairColor: 0x2a1a12, hairStyle: "short", gloves: 0x6e5638,
    });
    this.pedestrian.group.visible = false;
    this.scene.add(this.pedestrian.group);

    // David on foot (first in character selection; setCharacter swaps
    // in whoever is picked, seated and on foot alike)
    this.walker = buildPerson({ ...characterLook("david", 0), badge: true });
    const walkerLabel = nameSprite("DAVID", "#ffd27f");
    walkerLabel.position.y = 2.25;
    this.walker.group.add(walkerLabel);
    this.walkerTag = walkerLabel;
    this.walker.group.visible = false;
    this.scene.add(this.walker.group);

    // Bryant: dockhand who looks homeless — scruffy beard, messy hair
    // under a beanie, layered worn clothes, tired eyes, beat-up boots,
    // Bud Light in hand — still in his vest, working the staging lanes.
    this.bryant = buildPerson({
      vest: 0xd7e021, skin: 0xd9a678, hat: "beanie", hatColor: 0x4a4238,
      shirt: 0x5a5148, pants: 0x3a3a34, build: "normal",
      hairColor: 0x3a2a1a, hairStyle: "messy",
      beardColor: 0x3a2a1a, beardLength: 0.2, beardScruffy: true,
      tired: true, worn: true, hoodie: true, budLight: true,
      gloves: 0x7a5c3a, shoes: 0x3a2e22,
    });
    const bryantLabel = nameSprite("BRYANT", "#c9e88a");
    bryantLabel.position.y = 2.2;
    this.bryant.group.add(bryantLabel);
    this.bryant.group.position.set(this.bryantState.x, 0, this.bryantState.z);
    this.scene.add(this.bryant.group);

    // Driver Brock: bald, Supreme sweatshirt. AI moves one freight,
    // parks by Door 41, stands out with Chantelle. "Sheesh."
    {
      const look = characterLook("brock", 1);
      this.brockLift = buildForklift(MAT.purplePaint, "B1", look);
      this.brockLift.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = false;
      });
      // beacon mesh still pulses; the point light is off like the
      // AI/remote lifts — every live light taxes every fragment
      this.brockLift.beaconLight.visible = false;
      const liftLabel = nameSprite("DRIVER BROCK", "#ff8a7a");
      liftLabel.position.y = 2.85;
      this.brockLift.group.add(liftLabel);
      this.brockLift.group.position.set(-16, 0, -21.6);
      this.brockLift.group.rotation.y = Math.PI;
      this.scene.add(this.brockLift.group);
      this.brockPerson = buildPerson({ ...look, hoodie: true });
      const personLabel = nameSprite("DRIVER BROCK", "#ff8a7a");
      personLabel.position.y = 2.2;
      this.brockPerson.group.add(personLabel);
      this.brockPerson.group.visible = false;
      this.scene.add(this.brockPerson.group);
      this.brockProp = buildFreight("boxes", 1.15);
      this.brockProp.position.set(-19.2, 0, 17.6);
      this.scene.add(this.brockProp);
      this.brockSheesh = nameSprite("Sheesh.", "#ffffff");
      this.brockSheesh.scale.set(1.15, 0.29, 1);
      this.brockSheesh.visible = false;
      this.scene.add(this.brockSheesh);
    }

    // Chantelle: white, black hair, manager clothes + vest + badge.
    // Home is the center dock stand; she slips out to the ramp to smoke.
    this.chantelle = buildPerson({
      vest: 0xff6200, skin: 0xf2cdb2, hat: "none",
      shirt: 0xf2f0ea, pants: 0x23262b, build: "normal", female: true,
      hairColor: 0x14100e, hairStyle: "long", hairLength: 0.38,
      badge: true, shoes: 0x2b2e33,
    });
    // Chantelle's details: gold hoops, necklace, orange hair clip,
    // smartwatch, bracelet — manager who runs this dock
    {
      const gold = mat(0xd8a83c, 0.3, 0.85);
      for (const sx of [-1, 1]) {
        const hoop = new THREE.Mesh(
          new THREE.TorusGeometry(0.032, 0.006, 8, 20), gold);
        hoop.position.set(sx * 0.118, -0.045, 0.01);
        hoop.rotation.y = Math.PI / 2;
        this.chantelle.head.add(hoop);
      }
      const necklace = new THREE.Mesh(
        new THREE.TorusGeometry(0.085, 0.007, 8, 24), gold);
      necklace.position.set(0, -0.17, -0.02);
      necklace.rotation.x = Math.PI / 2 - 0.35;
      this.chantelle.head.add(necklace);
      this.chantelle.head.add(ball(0.016, mat(0xff6200, 0.4),
        0, -0.24, -0.1));
      const clip = rbox(0.09, 0.025, 0.04, mat(0xff6200, 0.5),
        0.09, 0.17, -0.06, 0.008);
      clip.rotation.z = -0.4;
      this.chantelle.head.add(clip);
      const watch = new THREE.Mesh(
        new THREE.TorusGeometry(0.042, 0.014, 8, 18),
        mat(0xe8b4c8, 0.6));
      watch.position.set(0, -0.28, 0);
      watch.rotation.x = Math.PI / 2;
      this.chantelle.elbowL.add(watch);
      const bracelet = new THREE.Mesh(
        new THREE.TorusGeometry(0.04, 0.008, 8, 18), gold);
      bracelet.position.set(0, -0.24, 0);
      bracelet.rotation.x = Math.PI / 2;
      this.chantelle.elbowR.add(bracelet);
    }
    const chantelleLabel = nameSprite("CHANTELLE", "#ffb3d9");
    chantelleLabel.position.y = 2.2;
    this.chantelle.group.add(chantelleLabel);
    // clipboard in her left hand, cigarette in her right (out when smoking)
    const chClip = makeClipboard(0.26, 0.36);
    chClip.position.set(0, -0.05, -0.06);
    chClip.rotation.x = -0.55;
    this.chantelle.wristL.add(chClip);
    this.chantelleCig = new THREE.Group();
    this.chantelleCig.position.set(0, -0.045, -0.02);
    const cig = cyl(0.008, 0.008, 0.09, MAT.whitePaint, 0, 0, -0.04, 8);
    cig.rotation.x = Math.PI / 2;
    this.chantelleCig.add(cig);
    this.chantelleCig.add(ball(0.011, mat(0xff6200, 0.4), 0, 0, -0.09));
    this.chantelleCig.visible = false;
    this.chantelle.wristR.add(this.chantelleCig);
    this.chantelleSmoke = new THREE.Group();
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xe8ecef, transparent: true, opacity: 0.42, roughness: 1,
    });
    for (let i = 0; i < 6; i++) {
      const puff = ball(0.07 + (i % 3) * 0.03, smokeMat,
        (i % 3 - 1) * 0.09, i * 0.11, -0.12 - i * 0.05);
      puff.castShadow = false;
      this.chantelleSmoke.add(puff);
    }
    this.chantelleSmoke.position.set(0, 1.68, 0);
    this.chantelleSmoke.visible = false;
    this.chantelle.group.add(this.chantelleSmoke);
    this.chantelle.group.position.set(
      CHANTELLE_HOME.x, DOCK_STAND.platformY, CHANTELLE_HOME.z,
    );
    this.chantelle.group.rotation.y = Math.PI;
    this.scene.add(this.chantelle.group);
    // deck board carried on the shoulder while on foot
    this.carriedBoard = new THREE.Group();
    const boardMesh = box(1.15, 0.045, 2.3, MAT.wood, 0, 0, 0);
    this.carriedBoard.add(boardMesh);
    this.carriedBoard.add(box(1.15, 0.05, 0.1, MAT.woodDark, 0, -0.04, 0));
    this.carriedBoard.visible = false;
    this.scene.add(this.carriedBoard);
    // decking bars carried on the shoulder while on foot
    this.carriedBars = new THREE.Group();
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xc7ccd1, roughness: 0.35, metalness: 0.85,
    });
    for (const bx of [-0.14, 0.14]) {
      this.carriedBars.add(box(0.1, 0.13, 2.42, barMat, bx, 0, 0));
      for (const ez of [-1.16, 1.16]) {
        this.carriedBars.add(box(0.16, 0.2, 0.12, MAT.darkSteel, bx, 0, ez));
      }
    }
    this.carriedBars.visible = false;
    this.scene.add(this.carriedBars);

    // objective marker: floating chevron + ground ring
    this.marker = new THREE.Group();
    const chev = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.8, 4),
      new THREE.MeshStandardMaterial({
        color: 0xff6200, emissive: 0xff6200, emissiveIntensity: 1.1, roughness: 0.4,
      }),
    );
    chev.rotation.x = Math.PI;
    chev.rotation.y = Math.PI / 4;
    chev.position.y = 3.1;
    chev.name = "chev";
    chev.scale.setScalar(1.5);
    this.marker.add(chev);
    // destination light beam: a tall additive pillar so the door
    // reads across the whole dock, through/above the trailers
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.55, 8.5, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff6200, transparent: true, opacity: 0.2,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide, fog: false,
      }));
    beam.position.y = 4.25;
    beam.name = "beam";
    beam.renderOrder = 5;
    this.marker.add(beam);
    const beamCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.2, 8.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd27f, transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide, fog: false,
      }));
    beamCore.position.y = 4.25;
    beamCore.renderOrder = 5;
    this.marker.add(beamCore);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.12, 40),
      new THREE.MeshBasicMaterial({
        color: 0xff6200, transparent: true, opacity: 0.75,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    this.marker.add(ring);
    this.scene.add(this.marker);

    this.setupAi();
    this.setupHostler();
    this.resetWorld();
    this.stageMenu();
    this.resize();
    window.addEventListener("resize", this.resize);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    canvas.addEventListener("pointerdown", this.onCamDown);
    canvas.addEventListener("pointermove", this.onCamMove);
    canvas.addEventListener("pointerup", this.onCamUp);
    canvas.addEventListener("pointercancel", this.onCamUp);
    canvas.addEventListener("wheel", this.onCamWheel, { passive: false });
    canvas.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("gamepadconnected", this.onPadConnected);
    window.addEventListener("gamepaddisconnected", this.onPadGone);
    // tab/phone-lock returns park the AudioContext and pause the
    // stream; coming back visible revives the boombox at once
    document.addEventListener("visibilitychange", this.onVisibility);
    this.buildJon();
    this.loop();
  }

  private resize = () => {
    const canvas = this.renderer.domElement;
    const parent = canvas.parentElement;
    const w = parent?.clientWidth ?? window.innerWidth;
    const h = parent?.clientHeight ?? window.innerHeight;
    if (this.softwareGL) {
      const scale = Math.min(1, 640 / Math.max(1, w), 400 / Math.max(1, h));
      this.renderer.setSize(
        Math.max(320, Math.round(w * scale)),
        Math.max(240, Math.round(h * scale)), false,
      );
    } else {
      const step = QUALITY_STEPS[this.qualityStep];
      const menu = this.perfMenu ?? true;
      // menu preview caps lower (it shares the screen with the
      // panel and was the historical lag spot); gameplay gets the
      // full ladder ceiling — up to a 2560x1440 buffer on Ultra
      const maxW = menu ? Math.min(step?.maxW ?? 1920, 1920)
        : step?.maxW ?? 1920;
      const maxH = menu ? Math.min(step?.maxH ?? 1080, 1080)
        : step?.maxH ?? 1080;
      const prCap = menu ? Math.min(step?.prCap ?? 1.5, 1.25)
        : step?.prCap ?? 1.5;
      const pr = Math.max(0.5, Math.min(
        window.devicePixelRatio || 1, prCap,
        maxW / Math.max(1, w), maxH / Math.max(1, h)));
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h, false);
      this.pipeline?.resize(w, h, pr);
    }
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  };

  /** Push the current ladder step into shadow size, post chain
   *  and resolution. One place, so Auto stepping, a fixed
   *  Graphics setting and menu<->gameplay transitions agree. */
  private applyQuality() {
    const step = QUALITY_STEPS[this.qualityStep];
    if (!step) return;
    this.qualityLabel = step.label;
    const key = this.keyLight;
    if (key && key.shadow.mapSize.x !== step.shadow) {
      key.shadow.mapSize.set(step.shadow, step.shadow);
      if (key.shadow.map) {
        key.shadow.map.dispose();
        key.shadow.map = null;
      }
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.pipeline?.setQuality(step, this.perfMenu ?? true);
    // high-bay light cones are big additive overdraw (27 of them);
    // Medium and below keep the bulbs + real lights, drop the cones
    const cones = this.qualityStep < 3;
    for (const d of this.warehouse.dockLights) {
      const cone = d.meshes[1];
      if (cone) cone.visible = cones;
    }
    this.resize();
  }

  /** Settings -> Graphics. Auto walks the ladder to hold frame
   *  rate; a fixed mode pins its step (Ultra = GTAO + bloom at up
   *  to 1440p, Low = grade only for weak GPUs). */
  setGraphicsMode(mode: GraphicsMode) {
    this.graphicsMode = mode;
    if (mode !== "auto") {
      this.qualityStep = GRAPHICS_MODE_STEP[mode];
    } else if (this.qualityStep < 2) {
      // Auto never opens at Ultra/GTAO — it starts at Balanced and
      // steps up only on sustained smooth frames (Ultra stays a
      // deliberate pick in Settings)
      this.qualityStep = 2;
    }
    this.qualityGoodWindows = 0;
    this.applyQuality();
  }

  dispose() {
    this.disposed = true;
    this.radioEl?.pause();
    try { this.radioGain?.disconnect(); } catch { /* already gone */ }
    try { this.voiceGain?.disconnect(); } catch { /* already gone */ }
    try { this.voicePanner?.disconnect(); } catch { /* already gone */ }
    if (this.radioEl) this.radioEl.removeAttribute("src");
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointerdown", this.onCamDown);
    canvas.removeEventListener("pointermove", this.onCamMove);
    canvas.removeEventListener("pointerup", this.onCamUp);
    canvas.removeEventListener("pointercancel", this.onCamUp);
    canvas.removeEventListener("wheel", this.onCamWheel);
    canvas.removeEventListener("contextmenu", this.onContextMenu);
    window.removeEventListener("gamepadconnected", this.onPadConnected);
    window.removeEventListener("gamepaddisconnected", this.onPadGone);
    document.removeEventListener("visibilitychange", this.onVisibility);
    for (const f of this.mirrorFeeds) f.rt?.dispose();
    this.pipeline?.dispose();
    this.pipeline = null;
    this.renderer.dispose();
  }

  private onPadConnected = (e: GamepadEvent) => {
    const name = e.gamepad.id.replace(/\s*\(.*\)\s*/g, "").slice(0, 40);
    this.showToast(
      `🎮 HOTAS detected: ${name} — ${e.gamepad.axes.length} axes, ` +
      `${e.gamepad.buttons.length} buttons. Settings → HOTAS to tune/bind.`,
      false);
    this.emitHud();
  };
  private onPadGone = (e: GamepadEvent) => {
    const name = e.gamepad.id.replace(/\s*\(.*\)\s*/g, "").slice(0, 40);
    this.showToast(`🎮 Disconnected: ${name}`, true);
    this.emitHud();
  };
  private onVisibility = () => {
    if (document.visibilityState !== "visible") return;
    const ctx = this.audio.context;
    if (ctx && ctx.state !== "running") void ctx.resume();
    if (this.running && !this.paused && this.radioDef() &&
        (!this.radioEl || this.radioEl.paused || this.radioEl.error)) {
      this.radioRetryAt = 0;
      this.startRadio(true);
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    // typing in a text field (friend's room code, name) must never
    // be eaten by game keybinds (David couldn't type a code)
    const t = e.target as HTMLElement | null;
    // only real text entry eats keys — a focused HUD button or the
    // radio volume slider must never swallow SPACE (David: spacebar
    // did nothing; a focused button could also re-fire on space and
    // pull the kingpin release by itself)
    const inputType = t?.tagName === "INPUT"
      ? ((t as HTMLInputElement).type || "text") : "";
    if (t && ((t.tagName === "INPUT" &&
        !["range", "checkbox", "radio", "button"].includes(inputType)) ||
        t.tagName === "TEXTAREA" || t.tagName === "SELECT" ||
        t.isContentEditable)) return;
    const k = e.code === "Space" ? " " : e.key.toLowerCase();
    if ((k === " " || k === "enter") && t?.tagName === "BUTTON") {
      e.preventDefault();
      t.blur();
    }
    const bound = Object.values(this.binds);
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k) ||
        bound.includes(k)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    this.keys.add(k);
    if (k === "tab") {
      e.preventDefault();
      if (this.running) this.cycleSpectate(e.shiftKey ? -1 : 1);
      return;
    }
    if (this.spectateId) {
      // watching a teammate: N hands control back (and recalls),
      // everything else waits until you're back in your own seat
      if (k === "n") {
        this.spectateId = null;
        this.toggleDrone();
      }
      return;
    }
    if (k === "h" && this.mode === "drive" && !this.droneMode) this.horn();
    if (k === "n") this.toggleDrone();
    if (k === "m" && this.running) this.swapAircraft();
    if (k === "y" && this.running) this.toggleAcro();
    if (k === this.binds.engine && this.droneMode &&
        isHeliKind(this.hotas.aircraft)) this.toggleHeliEngine();
    if (k === this.binds.resetCraft && this.droneMode) {
      this.resetAircraft();
    }
    if (k === "c" && this.droneMode) {
      this.droneFpv = !this.droneFpv;
      if (isHeliKind(this.hotas.aircraft)) {
        this.hotas = { ...this.hotas, cockpit: this.droneFpv };
      }
      this.headYaw = 0;
      this.headPitch = 0;
      if (isHeliKind(this.hotas.aircraft)) {
        this.showToast(this.droneFpv
          ? "🪟 Cockpit — you're in the seat. Drag to look around, C for chase."
          : "🚁 Chase cam — C back into the cockpit.", false);
      }
      this.emitHud();
    } else if (k === "c") this.toggleCamera();
    if (k === "v") this.resetCamera();
    if (k === "b" && this.mode === "drive") this.toggleSeatbelt();
    if (this.mode === "foot" && this.carryingBarsFor !== null &&
        (k === this.binds.liftUp || k === this.binds.liftDown)) {
      this.adjustDeckSlot(k === this.binds.liftUp ? 1 : -1);
    }
    if (k === this.binds.mount && !this.droneMode) this.toggleMount();
    if ((k === " " || k === "enter") && !this.droneMode) this.pressAction();
    // Hostler procedure keys (David: separate options, not one
    // confused prompt): G glad hands, X wheel chocks, K kingpin
    // release — SPACE stays crank / hook / tug. In the cab X still
    // works the main action (tug / hook-up).
    if (this.gameMode === "hostler" && !this.droneMode) {
      if (this.hostler.onFoot && k === "g") this.pressHostlerOption("glad");
      else if (this.hostler.onFoot && k === "x") this.pressHostlerOption("chock");
      else if (this.hostler.onFoot && k === "k") this.pressHostlerOption("kingpin");
      else if (!this.hostler.onFoot && k === "x") this.pressAction();
    }
  };
  private onKeyUp = (e: KeyboardEvent) => {
    // spacebar button activation fires on keyUP — cancel it so a
    // focused HUD button can never click itself (release pulled!)
    if (e.code === "Space") e.preventDefault();
    this.keys.delete(e.code === "Space" ? " " : e.key.toLowerCase());
  };

  // ------------------------------------------------------------ public API
  unlockAudio() {
    this.audio.unlock();
    // first user gesture also starts the live dock radio
    this.radioUnlocked = true;
    this.startRadio();
  }
  setMuted(m: boolean) {
    this.audio.muted = m;
    if (this.radioEl) this.radioEl.muted = m;
  }

  /** Route the App's voice element through the dock's audio graph.
   *  Brendon (spatial=true): loud boost + compressor into an HRTF
   *  panner at his head, so his barking comes from his character
   *  and pans as you turn/move — but with a big refDistance and
   *  gentle rolloff he stays LOUD clear across the dock (David).
   *  Jon (spatial=false) takes the direct path at normal level.
   *  Returns false when there's no AudioContext yet, so the App
   *  falls back to plain element playback and nobody goes silent. */
  attachVoice(el: HTMLAudioElement, spatial: boolean, volume: number): boolean {
    this.voiceVol = THREE.MathUtils.clamp(volume, 0, 1);
    this.voiceSpatial = spatial;
    if (this.voiceRouted && this.voiceEl === el) {
      this.applyVoiceGains();
      this.updateVoiceSpatial();
      return true;
    }
    if (this.voiceEl && this.voiceEl !== el) return false;
    const ctx = this.audio.context;
    if (!ctx) return false;
    try {
      const boost = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 18;
      comp.ratio.value = 3;
      comp.attack.value = 0.003;
      comp.release.value = 0.25;
      const spatialGain = ctx.createGain();
      const directGain = ctx.createGain();
      const panner = ctx.createPanner();
      panner.panningModel = "HRTF";
      panner.distanceModel = "inverse";
      // supervisor lungs: full blast inside 7m, still carrying
      // hard at the far doors instead of fading to a whisper
      panner.refDistance = 7;
      panner.rolloffFactor = 0.5;
      panner.maxDistance = 220;
      panner.coneInnerAngle = 120;
      panner.coneOuterAngle = 260;
      panner.coneOuterGain = 0.55; // behind him is muffled, not gone
      const source = ctx.createMediaElementSource(el);
      source.connect(boost);
      boost.connect(comp);
      comp.connect(spatialGain);
      spatialGain.connect(panner);
      panner.connect(ctx.destination);
      comp.connect(directGain);
      directGain.connect(ctx.destination);
      // CB radio path: bandpass squawk so Brendon comes through
      // the dash speaker loud and clear in the semi (David)
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass"; hp.frequency.value = 420;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 2900;
      const radioGain = ctx.createGain();
      radioGain.gain.value = 0;
      comp.connect(hp); hp.connect(lp); lp.connect(radioGain);
      radioGain.connect(ctx.destination);
      this.voiceRadioGain = radioGain;
      this.voiceEl = el;
      this.voiceGain = boost;
      this.voiceSpatialGain = spatialGain;
      this.voiceDirectGain = directGain;
      this.voicePanner = panner;
      this.voiceRouted = true;
      this.applyVoiceGains();
      this.updateVoiceSpatial();
      return true;
    } catch {
      return false;
    }
  }
  setVoiceVolume(v: number) {
    this.voiceVol = THREE.MathUtils.clamp(v, 0, 1);
    this.applyVoiceGains();
  }
  private applyVoiceGains() {
    const ctx = this.audio.context;
    if (!ctx || !this.voiceGain || !this.voiceSpatialGain ||
        !this.voiceDirectGain) return;
    const t = ctx.currentTime;
    // Brendon gets the supervisor boost; Jon stays at plain level.
    // The compressor keeps the boost loud without clipping.
    this.voiceGain.gain.setTargetAtTime(
      this.voiceVol * (this.voiceSpatial ? 1.7 : 1), t, 0.02);
    // in the semi cab Brendon is on the CB radio, not shouting
    // across the yard — radio path, full clarity (David)
    const inSemi = this.voiceSpatial && this.gameMode === "hostler" &&
      !this.hostler.onFoot;
    this.voiceSpatialGain.gain.setTargetAtTime(
      this.voiceSpatial && !inSemi ? 1 : 0, t, 0.02);
    this.voiceDirectGain.gain.setTargetAtTime(
      this.voiceSpatial ? 0 : 1, t, 0.02);
    this.voiceRadioGain?.gain.setTargetAtTime(inSemi ? 1.15 : 0, t, 0.02);
  }
  /** Listener rides the camera. In the menu the radio pretends
   *  you're standing by the boombox — unless Brendon is mid-bark,
   *  when your ears are where the camera is so his voice really
   *  comes from his character across the dock. */
  private updateListener() {
    const ctx = this.audio.context;
    if (!ctx) return;
    const brendonTalking = this.voiceSpatial && this.voiceEl &&
      !this.voiceEl.paused;
    const cam = this.running || brendonTalking ? this.camera.position : {
      x: BOOMBOX_POS.x + 2.6, y: BOOMBOX_POS.y + 0.6,
      z: BOOMBOX_POS.z + 2.6,
    };
    const t = ctx.currentTime;
    const listener = ctx.listener;
    if (listener.positionX) {
      listener.positionX.setTargetAtTime(cam.x, t, 0.03);
      listener.positionY.setTargetAtTime(cam.y, t, 0.03);
      listener.positionZ.setTargetAtTime(cam.z, t, 0.03);
      const m = this.camera.matrixWorld.elements;
      listener.forwardX.setTargetAtTime(-(m[8] ?? 0), t, 0.03);
      listener.forwardY.setTargetAtTime(-(m[9] ?? 0), t, 0.03);
      listener.forwardZ.setTargetAtTime(-(m[10] ?? 1), t, 0.03);
      listener.upX.setTargetAtTime(m[4] ?? 0, t, 0.03);
      listener.upY.setTargetAtTime(m[5] ?? 1, t, 0.03);
      listener.upZ.setTargetAtTime(m[6] ?? 0, t, 0.03);
    }
  }
  /** Pin Brendon's voice to his head every frame — patrol, point,
   *  dance, stagger, wherever he is, that's where the bark is. */
  private updateVoiceSpatial() {
    const ctx = this.audio.context;
    if (!ctx || !this.voicePanner || !this.supervisor) return;
    this.updateListener();
    const t = ctx.currentTime;
    this.supervisor.head.getWorldPosition(this.voiceTmp);
    const p = this.voicePanner;
    p.positionX.setTargetAtTime(this.voiceTmp.x, t, 0.03);
    p.positionY.setTargetAtTime(this.voiceTmp.y, t, 0.03);
    p.positionZ.setTargetAtTime(this.voiceTmp.z, t, 0.03);
    // people face -Z; his voice projects the way he's looking
    const yaw = this.supervisor.group.rotation.y;
    p.orientationX.setTargetAtTime(-Math.sin(yaw), t, 0.03);
    p.orientationY.setTargetAtTime(0, t, 0.03);
    p.orientationZ.setTargetAtTime(-Math.cos(yaw), t, 0.03);
  }

  // ------------------------------------------------------ live dock radio
  private radioDef(): RadioStation | null {
    return RADIO_STATIONS.find((s) => s.id === this.radioStation) ?? null;
  }
  radioLabel(): string {
    const def = this.radioDef();
    return def ? `${def.genre} — ${def.label}` : "Off";
  }
  /** On foot beside Chantelle's center dock stand (the boombox). */
  nearDockStand(): boolean {
    return this.running && this.gameMode === "dock" && this.mode === "foot" &&
      Math.hypot(this.footPos.x - DOCK_STAND.x, this.footPos.z - DOCK_STAND.z) < 3.6;
  }
  /** changedAt: ms epoch of the change. Local changes stamp now;
   *  remote/synced changes carry their original time so the newest
   *  change wins crew-wide and late joiners converge (David:
   *  everyone hearing the same thing). Pass 0 for the initial
   *  saved-station load so a crew station can override it. */
  setRadioStation(id: string, changedAt?: number, remote = false) {
    const at = changedAt ?? Date.now();
    // an unknown id (a station retired from the dial, a stale
    // saved profile) must never silently turn the radio OFF —
    // fall back to Paradise Rock; only an explicit "off" is off
    const next =
      id === "off" || RADIO_STATIONS.some((s) => s.id === id)
        ? id : "paradise-rock";
    if (at < this.radioStationAt) return; // stale change, ignore
    if (next === this.radioStation && at === this.radioStationAt) return;
    const stationChanged = next !== this.radioStation;
    this.radioStation = next;
    this.radioStationAt = at;
    if (stationChanged && this.running) this.audio.radioStatic();
    this.radioSilentT = 0;
    this.radioStallT = 0;
    const def = this.radioDef();
    this.warehouse.setRadioDisplay(def?.genre ?? "", def?.label ?? "");
    this.hostlerRig?.setRadioDisplay(def?.genre ?? "", def?.label ?? "");
    if (!def) {
      this.radioEl?.pause();
      if (this.radioEl) this.radioEl.removeAttribute("src");
      this.radioPlaying = false;
    } else if (this.radioUnlocked) {
      this.startRadio(true);
    }
    this.events.onMusicStation?.(
      this.radioStation, this.radioStationAt, remote);
    if (def && REGGAE_STATIONS.has(def.id)) {
      this.showToast(
        "🌴 Reggae — dock lights red, yellow and green. Easy now.",
        false);
      this.chantelleState.danceCd =
        Math.min(this.chantelleState.danceCd, 8);
    }
    if (def && FUNKY_STATIONS.has(def.id)) {
      this.showToast(
        "🎉 Party station — dock lights in party mode. Chantelle's already moving.",
        false);
      // party music gets people dancing sooner
      this.chantelleState.danceCd =
        Math.min(this.chantelleState.danceCd, 6);
      this.supState.danceCd = Math.min(this.supState.danceCd, 14);
    }
    this.emitHud();
  }
  private partyBlend = 0;
  private reggaeBlend = 0;
  /** Dock lighting (David): warm high-bay pools normally; Party
   *  station = rainbow sweep on a beat pulse; Reggae = red /
   *  yellow / green rolling fixture to fixture, laid-back. */
  private updateDockLights(dt: number) {
    const playing = this.radioPlaying && this.radioVol > 0.02;
    const party = FUNKY_STATIONS.has(this.radioStation) && playing;
    const reggae = REGGAE_STATIONS.has(this.radioStation) && playing;
    this.partyBlend = THREE.MathUtils.clamp(
      this.partyBlend + (party ? dt * 1.4 : -dt * 1.4), 0, 1);
    this.reggaeBlend = THREE.MathUtils.clamp(
      this.reggaeBlend + (reggae ? dt * 1.4 : -dt * 1.4), 0, 1);
    const b = Math.max(this.partyBlend, this.reggaeBlend);
    // steady warm dock: nothing changes frame to frame, so don't
    // rewrite 27 fixtures (and allocate a pile of Colors) per
    // substep — only run while party/reggae colours are live or
    // fading back to warm
    if (b <= 0 && this.dockLightsWarm) return;
    this.dockLightsWarm = b <= 0;
    const beat = 0.72 + Math.abs(Math.sin(this.elapsed * 6.3)) * 0.55;
    for (const d of this.warehouse.dockLights) {
      const hue = (this.elapsed * 0.14 + d.phase) % 1;
      this.tmpColA.setHSL(hue, 0.92, 0.58);
      // colours roll along the dock: fixture phase offsets the
      // red->yellow->green cycle, stepping on a slow groove
      const step = Math.floor(this.elapsed * 0.9 + d.phase * 3);
      const reggaeCol = RYG[((step % 3) + 3) % 3] ?? WARM;
      const target = this.reggaeBlend > this.partyBlend
        ? reggaeCol : this.tmpColA;
      const col = this.tmpColB.copy(WARM).lerp(target, b);
      d.bulb.emissive.copy(col);
      d.bulb.emissiveIntensity = 3.0 + b * 2.2 * beat;
      d.cone.color.copy(col);
      d.cone.opacity = 0.06 + b * 0.11 * beat;
      if (d.light) {
        d.light.color.copy(col);
        d.light.intensity = 68 * (1 + b * (beat - 0.72) * 1.5);
      }
    }
  }
  setRadioVolume(v: number) {
    this.radioVol = THREE.MathUtils.clamp(v, 0, 1);
    this.updateRadioVolume();
  }
  cycleRadioStation() {
    const order = [...RADIO_STATIONS.map((st) => st.id), "off"];
    const next = order[(order.indexOf(this.radioStation) + 1) % order.length]
      ?? "paradise-rock";
    this.setRadioStation(next);
    this.showToast(
      next === "off"
        ? "📻 Dock radio off — Chantelle gets her quiet."
        : `📻 ${this.radioLabel()} — live from the dock stand boombox.`,
      false,
    );
  }
  /** Route the stream through a positional graph pinned to the
   *  boombox: small-speaker highpass -> distance lowpass (muffle)
   *  -> volume -> HRTF panner at the stand (+ a little warehouse
   *  echo). All three stations send CORS headers (checked), so
   *  MediaElementSource gets real samples; if that ever breaks,
   *  the error path swaps in a plain element with distance fade. */
  private setupRadioGraph(el: HTMLAudioElement) {
    if (this.radioSpatial || this.radioPlain) return;
    const ctx = this.audio.context;
    if (!ctx) return;
    try {
      const source = ctx.createMediaElementSource(el);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 75; // little boombox speakers, no sub
      this.radioFilter = ctx.createBiquadFilter();
      this.radioFilter.type = "lowpass";
      this.radioFilter.frequency.value = 15500;
      this.radioGain = ctx.createGain();
      this.radioGain.gain.value = this.radioVol;
      const panner = ctx.createPanner();
      this.radioPanner = panner;
      panner.panningModel = "HRTF";
      panner.distanceModel = "inverse";
      panner.refDistance = 3.5;
      panner.rolloffFactor = 0.95;
      panner.maxDistance = 180;
      panner.positionX.value = BOOMBOX_POS.x;
      panner.positionY.value = BOOMBOX_POS.y;
      panner.positionZ.value = BOOMBOX_POS.z;
      // speakers face +Z out over the dock, boombox cocked -0.35 rad
      panner.orientationX.value = Math.sin(-0.35);
      panner.orientationY.value = 0;
      panner.orientationZ.value = Math.cos(-0.35);
      panner.coneInnerAngle = 130;
      panner.coneOuterAngle = 250;
      panner.coneOuterGain = 0.4;
      source.connect(hp);
      hp.connect(this.radioFilter);
      this.radioFilter.connect(this.radioGain);
      this.radioGain.connect(panner);
      panner.connect(ctx.destination);
      // analyser tap for the silence detector (pre-panner, so
      // distance never reads as a dead stream)
      this.radioAnalyser = ctx.createAnalyser();
      this.radioAnalyser.fftSize = 2048;
      this.radioGain.connect(this.radioAnalyser);
      // warehouse echo: generated impulse, wet level by distance
      const len = Math.floor(ctx.sampleRate * 1.7);
      const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) *
            Math.pow(1 - i / len, 2.6);
        }
      }
      const verb = ctx.createConvolver();
      verb.buffer = impulse;
      this.radioWet = ctx.createGain();
      this.radioWet.gain.value = 0.1;
      this.radioGain.connect(verb);
      verb.connect(this.radioWet);
      this.radioWet.connect(panner);
      el.volume = 1; // the gain node is the volume now
      this.radioSpatial = true;
    } catch {
      this.radioPlain = true;
    }
  }
  /** The boombox never just dies (David: "my radio quit playing"):
   *  if the stream drops, stalls with its clock frozen, errors
   *  out, or the browser refused the first play() at shift start
   *  (co-op guests get no click of their own), reconnect it. A
   *  suspended AudioContext — element "playing" into silence —
   *  gets resumed too. */
  private radioWatchdog(dt: number) {
    if (!this.running || this.paused || !this.radioUnlocked) return;
    if (!this.radioDef()) return;
    this.radioWatchT -= dt;
    if (this.radioWatchT > 0) return;
    this.radioWatchT = 1.5;
    const ctx = this.audio.context;
    // "suspended" and iOS "interrupted" both park the graph
    if (ctx && ctx.state !== "running") void ctx.resume();
    const el = this.radioEl;
    const now = performance.now();
    if (!el) {
      if (now >= this.radioRetryAt) {
        this.radioRetryAt = now + 4000;
        this.startRadio(true);
      }
      return;
    }
    if (el.paused || el.ended || el.error) {
      if (now >= this.radioRetryAt) {
        this.radioRetryAt = now + 4000;
        this.startRadio(true); // reloads the stream, presses play
      }
      return;
    }
    if (Math.abs(el.currentTime - this.radioLastTime) < 0.05) {
      this.radioStallT += 1.5;
      if (this.radioStallT >= 4.5 && now >= this.radioRetryAt) {
        this.radioRetryAt = now + 6000;
        this.radioStallT = 0;
        this.startRadio(true);
      }
    } else {
      this.radioStallT = 0;
    }
    this.radioLastTime = el.currentTime;
    // silent-graph detector: element playing, clock advancing,
    // context running, volume up — but no samples coming out of
    // the graph. Give a fresh stream ~6s to settle and a song
    // gap its moment; ~9s of digital silence reroutes plain.
    if (this.radioSpatial && this.radioAnalyser && ctx &&
        ctx.state === "running" && !this.audio.muted &&
        (this.radioVol > 0.02 || this.inSemiCab()) &&
        now - this.radioPlayingSince > 6000) {
      const buf = new Float32Array(this.radioAnalyser.fftSize);
      this.radioAnalyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += (buf[i] ?? 0) ** 2;
      const rms = Math.sqrt(sum / buf.length);
      if (rms > 0.0015) {
        this.radioSilentT = 0;
      } else {
        this.radioSilentT += 1.5;
        if (this.radioSilentT >= 9) {
          this.radioSilentT = 0;
          this.fallbackPlainRadio(
            "📻 Boombox rerouted — radio's back on at the stand.");
        }
      }
    } else {
      this.radioSilentT = 0;
    }
  }
  /** Drop the positional graph for a plain element (distance-
   *  faded volume). One-way for the session: a graph that went
   *  silent once doesn't get trusted again mid-shift. */
  private fallbackPlainRadio(toast?: string) {
    if (this.radioPlain) return;
    this.radioPlain = true;
    this.radioSpatial = false;
    this.radioAnalyser = null;
    try { this.radioGain?.disconnect(); } catch { /* noop */ }
    try { this.radioEl?.pause(); } catch { /* noop */ }
    this.radioEl = null;
    this.radioPlaying = false;
    this.radioRetryAt = 0;
    if (toast) this.showToast(toast, false);
    this.startRadio(true);
  }
  private startRadio(restart = false) {
    const def = this.radioDef();
    // menu has its own song now (David): the dock radio stays
    // muted until a shift actually starts
    if (!def || !this.radioUnlocked || this.paused || !this.running) return;
    const ctx = this.audio.context;
    if (ctx && ctx.state !== "running") void ctx.resume();
    if (!this.radioEl) {
      this.radioEl = new Audio();
      this.radioEl.preload = "none";
      // CORS mode so WebAudio can spatialize the stream; the plain
      // fallback element (below) drops it if a station refuses
      if (!this.radioPlain) this.radioEl.crossOrigin = "anonymous";
      this.radioEl.muted = this.audio.muted;
      const el = this.radioEl;
      el.addEventListener("playing", () => {
        if (this.radioEl !== el) return; // discarded fallback el
        this.radioPlaying = true;
        this.radioPlayingSince = performance.now();
        this.radioSilentT = 0;
        this.emitHud();
      });
      // truthful HUD: buffering/paused is CONNECTING, not LIVE
      const notPlaying = () => {
        if (this.radioEl !== el || !this.radioPlaying) return;
        this.radioPlaying = false;
        this.emitHud();
      };
      el.addEventListener("pause", notPlaying);
      el.addEventListener("waiting", notPlaying);
      el.addEventListener("stalled", notPlaying);
      el.addEventListener("error", () => {
        if (this.radioEl !== el) return;
        this.radioPlaying = false;
        if (!this.radioPlain && this.radioStation !== "off") {
          // stream refused CORS routing — retry once as a plain
          // element (distance-faded volume, no panner)
          this.fallbackPlainRadio();
          return;
        }
        // watchdog keeps retrying in the background — don't spam
        if (performance.now() - this.radioToastAt > 30000) {
          this.radioToastAt = performance.now();
          this.showToast(
            "📻 That station isn't coming in — reconnecting… or try another at the dock stand.",
            true,
          );
        }
        this.emitHud();
      });
    }
    // graph may have been skipped when the element was created
    // before an AudioContext existed — route it now that one does
    if (!this.radioSpatial && !this.radioPlain) {
      this.setupRadioGraph(this.radioEl);
    }
    // a dead/errored element never revives on play() alone —
    // reload the stream (menu/ended-screen deaths included)
    if (restart || this.radioEl.src !== def.url ||
        this.radioEl.error || this.radioEl.ended) {
      this.radioEl.src = def.url;
      this.radioSilentT = 0;
      this.radioStallT = 0;
      this.radioLastTime = -1;
    }
    this.updateRadioVolume();
    void this.radioEl.play().then(() => {
      this.radioPlaying = true;
      this.radioPlayingSince = performance.now();
      this.emitHud();
    }).catch(() => {
      // autoplay policy or a dead stream: stay quiet, next gesture
      // (station switch / shift start) retries
      this.radioPlaying = false;
    });
  }
  /**
   * The boombox is a place, not a soundtrack: listener rides the
   * camera, so the music pans to the dock stand, thins and muffles
   * with distance, goes dull through the building walls (yard /
   * ramp / inside a trailer) and echoes more across the hall.
   * User volume (default 15%) is the master on top of that.
   * Semi cab (David): the dash radio plays the SAME stream (one
   * element, so it's perfectly synced with the boombox inside) at
   * a fixed 3% in the cab — he likes the dock distance fade, he
   * just couldn't hear it from the semi.
   */
  private inSemiCab(): boolean {
    return this.running && this.gameMode === "hostler" &&
      !this.hostler.onFoot;
  }
  private updateRadioVolume() {
    if (!this.radioEl) return;
    const inCab = this.inSemiCab();
    // in game the radio is positional from the dock stand; the
    // menu has its own song and the radio stays muted there
    const cam = this.running ? this.camera.position : {
      x: BOOMBOX_POS.x + 2.6, y: BOOMBOX_POS.y + 0.6,
      z: BOOMBOX_POS.z + 2.6,
    };
    const dist = Math.hypot(
      cam.x - BOOMBOX_POS.x, cam.y - BOOMBOX_POS.y,
      cam.z - BOOMBOX_POS.z);
    const ctx = this.audio.context;
    if (this.radioSpatial && ctx && this.radioGain && this.radioFilter) {
      const t = ctx.currentTime;
      this.updateListener();
      // cab: fixed 3% dash radio; dock: user volume (15% start)
      this.radioGain.gain.setTargetAtTime(
        this.audio.muted ? 0 : inCab ? 0.03 : this.radioVol, t, 0.05);
      if (this.radioPanner) {
        // source sits at the boombox, or just ahead of the camera
        // at the semi's dash speakers while seated in the cab
        const m = this.camera.matrixWorld.elements;
        const px = inCab ? cam.x - (m[8] ?? 0) * 0.6 : BOOMBOX_POS.x;
        const py = inCab ? cam.y - (m[9] ?? 0) * 0.6 : BOOMBOX_POS.y;
        const pz = inCab ? cam.z - (m[10] ?? 1) * 0.6 : BOOMBOX_POS.z;
        this.radioPanner.positionX.setTargetAtTime(px, t, 0.05);
        this.radioPanner.positionY.setTargetAtTime(py, t, 0.05);
        this.radioPanner.positionZ.setTargetAtTime(pz, t, 0.05);
      }
      const inHall = cam.x >= -HALL.halfW && cam.x <= HALL.halfW &&
        cam.z >= HALL.north && cam.z <= HALL.south;
      const inTrailer = !inHall &&
        this.trailerDoorAt(cam.x, cam.z) !== undefined;
      const occlusion = inHall ? 1 : inTrailer ? 0.5 : 0.3;
      const freq = inCab ? 15500 : THREE.MathUtils.clamp(
        15500 * Math.exp(-dist / 30) * occlusion, 600, 15500);
      this.radioFilter.frequency.setTargetAtTime(freq, t, 0.15);
      if (this.radioWet) {
        const wet = inCab ? 0 : inHall
          ? 0.07 + Math.min(dist, 42) / 42 * 0.11
          : 0.025;
        this.radioWet.gain.setTargetAtTime(wet, t, 0.2);
      }
      return;
    }
    // plain fallback: strong distance fade from the stand;
    // fixed 3% in the semi cab
    const fade = this.running ? THREE.MathUtils.clamp(
      3.5 / (3.5 + Math.max(0, dist - 3.5) * 0.42), 0.04, 1) : 0.9;
    this.radioEl.volume = inCab ? 0.03 : this.radioVol * fade;
  }
  horn() {
    this.audio.unlock();
    // lift gets its disc horn, the semi gets air trumpets —
    // the admin lift steals the semi's trumpets, obviously
    if (this.gameMode === "hostler" || this.fancy) this.audio.airHorn();
    else this.audio.forkliftHorn();
    this.lastHornAt = this.elapsed;
    // honking moves people (David): anyone in the path ahead (or
    // close beside the truck) steps clear of the travel lane
    if (!this.running || this.mode === "foot") return;
    const fwd = this.forward();
    const right = { x: Math.cos(this.heading), z: -Math.sin(this.heading) };
    const people: Array<{
      get: () => { x: number; z: number };
      set: (x: number, z: number) => void;
      rig: PersonRig; ok: boolean;
    }> = [
      { get: () => this.supState, rig: this.activeSup(), ok: true,
        set: (x, z) => { this.supState.x = x; this.supState.z = z; } },
      { get: () => this.bryantState, rig: this.bryant,
        ok: this.bryant.group.visible,
        set: (x, z) => { this.bryantState.x = x; this.bryantState.z = z; } },
      { get: () => this.chantelleState, rig: this.chantelle,
        ok: this.chantelleState.mode === "toSmoke" ||
          this.chantelleState.mode === "return",
        set: (x, z) => { this.chantelleState.x = x; this.chantelleState.z = z; } },
      { get: () => this.jonState, rig: this.jon as PersonRig,
        ok: !!this.jon && this.jon.group.visible && !this.supIsDamien,
        set: (x, z) => { this.jonState.x = x; this.jonState.z = z; } },
      { get: () => ({ x: this.pedState.x, z: 12.4 }), rig: this.pedestrian,
        ok: this.pedState.active,
        set: (x) => { this.pedState.x = x; } },
    ];
    let moved = 0;
    for (const person of people) {
      if (!person.ok || !person.rig) continue;
      const at = person.get();
      const relX = at.x - this.pos.x;
      const relZ = at.z - this.pos.z;
      const ahead = relX * fwd.x + relZ * fwd.y;
      const lateral = relX * right.x + relZ * right.z;
      const dist = Math.hypot(relX, relZ);
      const inPath = (ahead > 0.5 && ahead < 10 && Math.abs(lateral) < 2.6) ||
        dist < 3.4;
      if (!inPath) continue;
      const side = Math.abs(lateral) > 0.25 ? Math.sign(lateral)
        : (rnd() < 0.5 ? -1 : 1);
      const vx = right.x * side * 1.9 + fwd.x * 0.35;
      const vz = right.z * side * 1.9 + fwd.y * 0.35;
      this.honkScatter = this.honkScatter.filter((e) => e.rig !== person.rig);
      this.honkScatter.push({
        get: person.get, set: person.set, rig: person.rig,
        vx, vz, t: 1.15, phase: rnd() * 6,
      });
      moved += 1;
    }
    // AI lifts in the way hold up and let you through
    for (const ai of this.ais.slice(0, this.aiCount)) {
      const relX = ai.pos.x - this.pos.x;
      const relZ = ai.pos.z - this.pos.z;
      const ahead = relX * fwd.x + relZ * fwd.y;
      const lateral = relX * right.x + relZ * right.z;
      if (ahead > 0 && ahead < 9 && Math.abs(lateral) < 3) {
        ai.pauseT = Math.max(ai.pauseT, 1.4);
        moved += 1;
      }
    }
    if (moved > 0) {
      this.showToast("Honk — crew clears your lane", false);
    }
  }
  private updateHonkScatter(dt: number) {
    if (this.honkScatter.length === 0) return;
    for (const e of this.honkScatter) {
      e.t -= dt;
      const at = e.get();
      const nx = THREE.MathUtils.clamp(at.x + e.vx * dt, -41, 41);
      const nz = THREE.MathUtils.clamp(at.z + e.vz * dt, -24.5, 24.5);
      e.set(nx, nz);
      e.phase += dt * 11;
      e.rig.group.position.x = nx;
      e.rig.group.position.z = nz;
      e.rig.group.rotation.y = Math.atan2(-e.vx, -e.vz);
      animateWalk(e.rig, e.phase, 1.15);
    }
    this.honkScatter = this.honkScatter.filter((e) => e.t > 0);
  }
  toggleCamera() {
    if (this.autoFpActive) {
      // manual override: leave first-person for this pick
      this.autoFpActive = false;
      this.setAutoFpOverride();
    }
    // on the forklift: Chase / Three-quarter / Operator (David:
    // "allow for 3 quater method on the forklift") — no Dock view,
    // no Terminal, no Bird's-eye. Foot + semi keep their set.
    const onLift = this.gameMode !== "hostler" && this.mode !== "foot";
    const modes = onLift ? [0, 5, 2] : [0, 1, 2, 4, 3];
    const idx = modes.indexOf(this.cameraMode);
    this.cameraMode = modes[(idx + 1) % modes.length] ?? 0;
    if (this.cameraMode === 2) {
      this.focusYaw = 0; this.focusPitch = 0; this.focusZoom = 0;
    }
    this.emitHud();
  }
  setAutoFirstPerson(on: boolean) {
    this.autoFp = on;
    if (!on) this.autoFpActive = false;
  }
  private setAutoFpOverride() {
    this.autoFpOverride = true;
    this.autoFpOverridePallet = this.forkEngagement()?.pallet.id ?? null;
    this.autoFpOverrideT = 6;
  }
  private clearAutoFp() {
    this.autoFpActive = false;
    this.autoFpOverride = false;
    this.autoFpOverridePallet = null;
    this.autoFpOverrideT = 0;
  }
  setGhostLift(on: boolean) {
    this.ghostLift = on;
  }
  private forkHighlights = true;
  setForkHighlights(on: boolean) {
    this.forkHighlights = on;
    if (!on) this.clearForkHighlights();
  }
  private clearForkHighlights() {
    for (const p of this.pallets) {
      if (p.highlight) p.highlight.visible = false;
    }
  }
  /** Keep the strap indicators honest wherever strap state
   *  changes: spawn, strap/unstrap actions, remote sync. */
  private refreshStrapTags(p: Pallet) {
    if (p.strapMesh) p.strapMesh.visible = p.strapped;
    if (p.strapTag) p.strapTag.visible = p.strapped;
    if (p.needsStrapTag) {
      p.needsStrapTag.visible = p.needsStrap && !p.strapped;
    }
  }
  /** Glow the fork openings on the skid being lined up. ONLY
   *  while actually driving the forklift (David: "i only want to
   *  see them when im driving the forklift") — never on foot, in
   *  the semi, paused, in the menu, flying an RC aircraft, in RC
   *  mode, or spectating. Flying/spectating leave mode="drive"
   *  and gameMode="dock" untouched (the lift just sits parked),
   *  so those flags must be checked explicitly or the parked
   *  lift keeps a skid lit — depthTest is off, so it showed
   *  through walls from the air. Runs every frame (incl. paused
   *  and menu) so they clear the moment he leaves the seat. */
  private updateForkHighlights() {
    if (!this.forkHighlights || this.carrying || !this.running ||
        this.paused || this.ended !== "" ||
        this.mode !== "drive" || this.gameMode !== "dock" ||
        this.droneMode || this.rcMode || this.spectateId) {
      this.clearForkHighlights();
      return;
    }
    const eng = this.forkEngagement();
    for (const p of this.pallets) {
      if (!p.highlight) continue;
      // ONLY while actually approaching that skid on the lift
      // (David): fork tips within ~2.4m of the entry face and
      // roughly lined up on it — not from across the dock, not
      // driving past sideways, never on foot or in the semi
      const show = !!eng && eng.pallet === p && eng.depth > -2.4 &&
        eng.blocked !== "side" && Math.abs(eng.lat) < 0.85 &&
        Math.abs(eng.yawOff) < 0.5;
      p.highlight.visible = show;
      if (show && eng) {
        const aligned = eng.bladesIn >= 2 && eng.blocked !== "stringer" &&
          Math.abs(eng.yawOff) < 0.1;
        // hole highlights flash a different colour than the yellow
        // forks (David): magenta off-line, cyan one blade in,
        // green strobing when both blades go straight in
        const hex = aligned ? 0x2eff6a
          : eng.bladesIn >= 1 ? 0x22d3ee : 0xff2fd6;
        const pulse = 0.5 + Math.abs(Math.sin(this.elapsed * 5.5)) * 0.5;
        p.highlight.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const m = o.material as THREE.MeshBasicMaterial;
            m.color.setHex(hex);
            m.opacity = pulse;
          }
        });
      }
    }
  }
  /** Yard weather: clear dusk, rain, or snow. Precipitation is one
   *  Points cloud recycled around the camera, hidden while you're
   *  inside the hall; puddles deepen and fog closes in with it. */
  setWeather(mode: "clear" | "rain" | "snow") {
    this.weatherMode = mode;
    this.weather = mode;
    if (this.precip) {
      this.scene.remove(this.precip);
      this.precip.geometry.dispose();
      (this.precip.material as THREE.Material).dispose();
      this.precip = null;
      this.precipVel = null;
    }
    const fog = this.scene.fog as THREE.Fog | null;
    if (mode === "clear") {
      if (fog) { fog.color.setHex(0x2e2742); fog.near = 95; fog.far = 520; }
      if (this.hemiLight) this.hemiLight.intensity = 0.85;
      if (this.keyLight) this.keyLight.intensity = 2.55;
      for (const m of this.warehouse.puddleMats) m.opacity = 0.42;
      return;
    }
    const rain = mode === "rain";
    if (fog) {
      fog.color.setHex(rain ? 0x2c3038 : 0x3a3f4e);
      fog.near = rain ? 45 : 38;
      fog.far = rain ? 340 : 520;
    }
    if (this.hemiLight) this.hemiLight.intensity = rain ? 0.78 : 1.0;
    if (this.keyLight) this.keyLight.intensity = rain ? 1.5 : 1.25;
    for (const m of this.warehouse.puddleMats) {
      m.opacity = rain ? 0.75 : 0.34;
    }
    const N = rain ? 2600 : 1900;
    const pos = new Float32Array(N * 3);
    this.precipVel = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 110;
      pos[i * 3 + 1] = Math.random() * 22;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 110;
      this.precipVel[i] = rain
        ? 13 + Math.random() * 6
        : 1.1 + Math.random() * 1.3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const tex = canvasTex(32, 64, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      if (rain) {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, "rgba(190,210,235,0)");
        grad.addColorStop(0.5, "rgba(190,210,235,0.9)");
        grad.addColorStop(1, "rgba(190,210,235,0)");
        g.fillStyle = grad;
        g.fillRect(w / 2 - 1.5, 0, 3, h);
      } else {
        const grad = g.createRadialGradient(16, 32, 1, 16, 32, 13);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grad;
        g.beginPath(); g.arc(16, 32, 13, 0, Math.PI * 2); g.fill();
      }
    });
    this.precip = new THREE.Points(geo, new THREE.PointsMaterial({
      map: tex, transparent: true, depthWrite: false,
      color: rain ? 0xbdd2eb : 0xffffff,
      size: rain ? 0.55 : 0.34,
      opacity: rain ? 0.55 : 0.9,
    }));
    this.precip.frustumCulled = false;
    this.scene.add(this.precip);
  }
  private updateWeather(dt: number) {
    if (!this.precip || !this.precipVel) return;
    // no rain through the roof: hide while the camera is in the hall
    const c = this.camera.position;
    const inside = c.x > -44 && c.x < 72 && c.z > -28 && c.z < 40 &&
      c.y < 10;
    this.precip.visible = !inside;
    if (inside) return;
    const rain = this.weather === "rain";
    const attr = this.precip.geometry.getAttribute("position") as
      THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const t = this.elapsed;
    for (let i = 0; i < this.precipVel.length; i++) {
      let y = (arr[i * 3 + 1] ?? 0) - (this.precipVel[i] ?? 2) * dt;
      let x = arr[i * 3] ?? 0;
      let z = arr[i * 3 + 2] ?? 0;
      if (rain) {
        x += dt * 2.2; // wind slant
      } else {
        x += Math.sin(t * 1.3 + i) * dt * 0.7;
        z += Math.cos(t * 0.9 + i * 0.7) * dt * 0.5;
      }
      // recycle in a box that follows the camera
      if (y < -1.2) y = 20 + Math.random() * 3;
      if (x - c.x > 55) x -= 110;
      if (x - c.x < -55) x += 110;
      if (z - c.z > 55) z -= 110;
      if (z - c.z < -55) z += 110;
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    attr.needsUpdate = true;
  }
  /** Idle life: breathing, weight shift, looking around — applied
   *  after the NPC updates so standing crew never freeze solid. */
  /** Pooled polish FX triggers + ambience + lens flare. Cheap:
   *  timers gate emission, pools are preallocated ring buffers. */
  private updateFx(dt: number) {
    this.fxDust.update(dt);
    this.fxSparks.update(dt);
    this.tireMarks.update(dt);
    this.fxT -= dt;
    this.markT -= dt;
    const emit = this.fxT <= 0;
    if (emit) this.fxT = 0.05;
    if (this.running && !this.rcMode && emit) {
      const fwdX = -Math.sin(this.heading);
      const fwdZ = -Math.cos(this.heading);
      const gy = groundY(this.pos.x, this.pos.z);
      // fork scrape: blades dragging on concrete at speed
      if (this.mode !== "foot" && this.gameMode !== "hostler" &&
          this.forkH < 0.07 && Math.abs(this.speed) > 1.4) {
        for (const sd of [-1, 1]) {
          const tx = this.pos.x + fwdX * 1.75 - fwdZ * sd * 0.28;
          const tz = this.pos.z + fwdZ * 1.75 + fwdX * sd * 0.28;
          this.fxSparks.emit(tx, gy + 0.05, tz,
            -fwdX * this.speed * 0.35 + (Math.random() - 0.5),
            0.8 + Math.random() * 1.1,
            -fwdZ * this.speed * 0.35 + (Math.random() - 0.5), 0.4);
          this.fxDust.emit(tx, gy + 0.08, tz,
            -fwdX * 0.4, 0.25, -fwdZ * 0.4, 0.8);
        }
      }
    }
    // tire marks: hard steering at speed lays rubber (lift + semi)
    if (this.running && !this.rcMode && this.markT <= 0) {
      this.markT = 0.07;
      if (this.gameMode === "hostler" && !this.hostler.onFoot) {
        const h = this.hostler;
        if (Math.abs(h.speed) > 3.2 && Math.abs(h.steer) > 0.32) {
          const hx = -Math.sin(h.heading), hz = -Math.cos(h.heading);
          for (const sd of [-1, 1]) {
            this.tireMarks.stamp(
              h.x - hx * 2.9 - hz * sd * 0.95, RAMP.yardY + 0.035,
              h.z - hz * 2.9 + hx * sd * 0.95, h.heading, 0.34, 0.85);
          }
        }
      } else if (this.mode !== "foot" &&
          Math.abs(this.speed) > 2.6 && Math.abs(this.steer) > 0.5) {
        const fwdX = -Math.sin(this.heading);
        const fwdZ = -Math.cos(this.heading);
        const gy = groundY(this.pos.x, this.pos.z);
        for (const sd of [-1, 1]) {
          this.tireMarks.stamp(
            this.pos.x - fwdX * 0.92 - fwdZ * sd * 0.53, gy + 0.025,
            this.pos.z - fwdZ * 0.92 + fwdX * sd * 0.53,
            this.heading, 0.24, 0.6);
        }
      }
    }
    // ambience: rain on roof + high-bay hum, by weather + indoors
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 0.5;
      const c = this.camera.position;
      const indoor = (Math.abs(c.x) < HALL.halfW &&
        c.z > HALL.north && c.z < HALL.south && c.y < 10) ||
        (c.x > -42 && c.x < -28 && c.z > 26 && c.z < 38 && c.y < 4.5)
        ? 1 : 0;
      this.audio.setAmbience(this.weather === "rain" ? 1 : 0, indoor);
    }
    // lens flare toward the low western sun; subtle, fades off-axis
    if (this.flare && this.flareGhost) {
      const sun = this.tmpV1.set(-0.82, 0.16, -0.34).normalize();
      const look = this.tmpV2;
      this.camera.getWorldDirection(look);
      const dot = look.dot(sun);
      const k = THREE.MathUtils.clamp((dot - 0.72) / 0.28, 0, 1);
      const indoorCam = Math.abs(this.camera.position.x) < HALL.halfW &&
        this.camera.position.z > HALL.north &&
        this.camera.position.z < HALL.south &&
        this.camera.position.y < 9;
      const op = indoorCam || this.weather !== "clear" ? 0 : k * 0.34;
      const fm = this.flare.material as THREE.SpriteMaterial;
      const gm = this.flareGhost.material as THREE.SpriteMaterial;
      fm.opacity += (op - fm.opacity) * Math.min(1, dt * 5);
      gm.opacity = fm.opacity * 0.45;
      this.flare.visible = fm.opacity > 0.01;
      this.flareGhost.visible = this.flare.visible;
      if (this.flare.visible) {
        this.flare.position.copy(this.camera.position)
          .addScaledVector(sun, 60);
        this.flareGhost.position.copy(this.camera.position)
          .addScaledVector(look, 30)
          .addScaledVector(sun, -8);
      }
    }
  }
  private updateIdleLife() {
    const t = this.elapsed;
    const people: Array<[PersonRig | null, number]> = [
      [this.supervisor, 0], [this.chantelle, 1.7], [this.bryant, 3.1],
      [this.jon, 4.4], [this.brockPerson, 5.6], [this.pedestrian, 2.5],
    ];
    const px = this.mode === "foot" ? this.footPos.x : this.pos.x;
    const pz = this.mode === "foot" ? this.footPos.z : this.pos.z;
    for (const [p, ph] of people) {
      if (!p || !p.group.visible) continue;
      const breath = Math.sin(t * 1.55 + ph);
      p.torso.scale.set(1 + breath * 0.006, 1 + breath * 0.004, 1);
      // head tracking: glance at the player when they come near,
      // otherwise wander — blended so it never snaps
      let lookY = Math.sin(t * 0.32 + ph * 2.1) * 0.15 +
        Math.sin(t * 0.83 + ph) * 0.04;
      const dx = px - p.group.position.x;
      const dz = pz - p.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (this.running && dist > 0.8 && dist < 9) {
        let local = Math.atan2(-dx, -dz) - p.group.rotation.y;
        while (local > Math.PI) local -= Math.PI * 2;
        while (local < -Math.PI) local += Math.PI * 2;
        const w = Math.min(1, (9 - dist) / 5) *
          (Math.abs(local) < 1.15 ? 0.85 : 0.25);
        lookY = lookY * (1 - w) +
          THREE.MathUtils.clamp(local, -0.6, 0.6) * w;
      }
      p.head.rotation.y += (lookY - p.head.rotation.y) * 0.08;
      p.head.position.y = 1.62 + Math.sin(t * 1.55 + ph) * 0.004;
      // blink: lids sweep down ~every 3-5s, offset per person
      const lids = p.head.userData.lids as THREE.Mesh[] | undefined;
      if (lids) {
        const cyc = (t + ph * 2.7) % 3.9;
        const blink = cyc < 0.16
          ? Math.sin((cyc / 0.16) * Math.PI) : 0;
        for (const lid of lids) {
          const baseY = lid.userData.baseY as number;
          const basePosY = lid.userData.basePosY as number;
          const r = lid.userData.r as number;
          lid.scale.y = baseY + blink * 2.6;
          lid.position.y = basePosY - blink * r * 0.16;
        }
      }
    }
  }
  private osha = true;
  setOsha(on: boolean) {
    this.osha = on;
    if (!on) { this.safety = 100; }
    this.emitHud();
  }
  private penalize(points: number) {
    if (!this.osha) return;
    this.safety = Math.max(0, this.safety - points);
  }
  setReverseLook(on: boolean) {
    this.reverseLook = on;
    if (!on) this.reverseBlend = 0;
  }
  /** Operator view (David): mast + truck almost invisible, only
   *  the bright yellow forks show — and they flash. Every other
   *  camera the truck is solid with a steady hi-vis fork tint. */
  /** Bryant's beer stays UPRIGHT in his hand like a real can —
   *  counter-rotate against whatever his arm/body is doing. */
  private uprightBeerCans() {
    const q = new THREE.Quaternion();
    const rigs: Array<{ beerCan?: THREE.Group }> = [this.bryant, this.walker];
    for (const r of this.remotes.values()) rigs.push(r.walker);
    for (const rig of rigs) {
      const can = rig?.beerCan;
      if (!can || !can.parent) continue;
      can.parent.getWorldQuaternion(q);
      can.quaternion.copy(q.invert());
    }
  }
  /** Block headlights shining backwards (David): halo sprites
   *  always face the camera, so ungated they glow just as hard
   *  from behind the truck — one blinding white square over the
   *  operator. Fade every lift/semi halo + beam by how head-on
   *  the camera is to the lamp: full from in front, gone from
   *  behind or the side. The real spotlight is untouched. */
  private updateHeadlightFx(operatorView: boolean) {
    const cam = this.camera.position;
    const fadeRig = (
      group: THREE.Group, fxList: THREE.Object3D[], hideAll: boolean,
    ) => {
      if (!group.visible) return;
      const h = group.rotation.y;
      const fwdX = -Math.sin(h), fwdZ = -Math.cos(h);
      const dx = cam.x - group.position.x;
      const dz = cam.z - group.position.z;
      const dist = Math.max(0.001, Math.hypot(dx, dz));
      // 1 = camera dead ahead of the lamps, -1 = dead behind
      const facing = (dx * fwdX + dz * fwdZ) / dist;
      const smooth = (a: number, b: number, x: number) => {
        const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
        return t * t * (3 - 2 * t);
      };
      const haloK = smooth(0.02, 0.55, facing);
      const beamK = 0.12 + 0.88 * smooth(-0.3, 0.3, facing);
      for (const fx of fxList) {
        const base = (fx.userData.baseOpacity as number) ?? 0.2;
        const isSprite = fx.type === "Sprite";
        const k = isSprite ? haloK : beamK;
        fx.visible = !hideAll && k > 0.01;
        const m = (fx as THREE.Mesh | THREE.Sprite).material as
          THREE.Material & { opacity: number };
        if (m) m.opacity = base * k;
      }
    };
    fadeRig(this.player.group, this.player.headlightFx, operatorView);
    if (this.brockLift) {
      fadeRig(this.brockLift.group, this.brockLift.headlightFx, false);
    }
    for (const ai of this.ais) {
      fadeRig(ai.rig.group, ai.rig.headlightFx, false);
    }
    for (const remote of this.remotes.values()) {
      fadeRig(remote.rig.group, remote.rig.headlightFx, false);
      fadeRig(remote.hostlerRig.group, remote.hostlerRig.headlightFx, false);
    }
    if (this.hostlerRig) {
      fadeRig(this.hostlerRig.group, this.hostlerRig.headlightFx,
        this.gameMode === "hostler" && operatorView);
    }
    if (this.aiHostlerRig) {
      fadeRig(this.aiHostlerRig.group, this.aiHostlerRig.headlightFx, false);
    }
    for (const tr of this.traffic) {
      if (tr.active) fadeRig(tr.rig.group, tr.rig.headlightFx, false);
    }
  }
  private updateGhostLift(dt: number, operatorView: boolean) {
    // your own beams/halos hide in operator view: you're sitting
    // behind the lamps and they only wash/flash the frame (David);
    // the real spotlight stays on and still lights the freight
    const flash = operatorView
      ? 0.95 + Math.sin(this.elapsed * 4) * 0.35 : 0.35;
    for (const m of this.forkMats) {
      m.emissiveIntensity = flash;
      // forks ALWAYS read in operator view (David): drawn through
      // mast/freight/skid so both blades + tips are never hidden
      if (m.depthTest === operatorView) {
        m.depthTest = !operatorView;
        m.needsUpdate = true;
      }
    }
    for (const fg of this.player.forkGroups) {
      fg.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.renderOrder = operatorView ? 999 : 0;
        }
      });
    }
    // truck body ghosts only with the setting on; the MAST assembly
    // (rails, cylinders, chains, carriage, backrest) goes transparent
    // in operator view no matter what — David's screenshot had the
    // solid mast hiding his forks completely
    const step = dt * 3.2;
    const move = (cur: number, target: number) => target > cur
      ? Math.min(target, cur + step) : Math.max(target, cur - step);
    this.ghostBlend = move(this.ghostBlend,
      this.ghostLift && operatorView ? 0 : 1);
    this.mastBlend = move(this.mastBlend, operatorView ? 0 : 1);
    for (const g of this.ghostMats) {
      const blend = g.mast ? Math.min(this.mastBlend, this.ghostBlend)
        : this.ghostBlend;
      const ghosted = blend < 0.999;
      // ~4% opacity at full ghost: mast almost invisible, forks only
      const scale = 0.04 + 0.96 * blend;
      g.mat.transparent = ghosted || g.baseTransparent;
      // restore the material's own depthWrite when solid — forcing
      // it on made the additive headlight cones write depth, so
      // halos/cones sorted against each other and flashed (David)
      g.mat.depthWrite = ghosted ? false : g.baseDepthWrite;
      g.mat.opacity = g.baseOpacity * scale;
      // a ghost truck casts no shadow; forks keep theirs
      g.mesh.castShadow = ghosted ? false : g.castShadow;
    }
    // after the ghost loop so its opacity writes don't undo the
    // directional headlight fade
    this.updateHeadlightFx(operatorView);
  }
  toggleSeatbelt() {
    this.seatbelt = !this.seatbelt;
    this.showToast(this.seatbelt ? "Seatbelt ON" : "Seatbelt OFF", !this.seatbelt);
    if (!this.seatbelt) this.bark("seatbelt");
    this.emitHud();
  }

  setKeybinds(binds: Keybinds) {
    // SPACE/ENTER are the interact key — never a rebind target, or
    // spacebar stops working everywhere (David)
    const clean = { ...binds };
    (Object.keys(clean) as Array<keyof Keybinds>).forEach((key) => {
      if (clean[key] === " " || clean[key] === "enter" || !clean[key]) {
        clean[key] = DEFAULT_BINDS[key];
      }
    });
    this.binds = clean;
  }

  resetCamera() {
    if (this.autoFpActive) {
      this.autoFpActive = false;
      this.setAutoFpOverride();
    }
    this.camYaw = 0;
    this.camPitch = this.gameMode === "hostler" ? 0.38 : 0.42;
    this.camDist = 9.5;
    this.focusYaw = 0;
    this.focusPitch = 0;
    this.focusZoom = 0;
    this.hostlerManualT = 0;
    this.backingBlend = 0;
    this.coupleBlend = 0;
    this.showToast("Camera reset — drag to orbit, scroll or pinch to zoom", false);
  }

  // drag on the 3D view orbits the camera; two-finger pinch zooms
  private camPointers = new Map<number, { x: number; y: number }>();
  private onContextMenu = (e: Event) => e.preventDefault();
  private onCamDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse") this.mouseBtns.add(e.button);
    this.camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.camPointers.size === 1) {
      this.camDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    } else if (this.camPointers.size === 2) {
      const [a, b] = [...this.camPointers.values()];
      if (a && b) this.camPinch = Math.hypot(a.x - b.x, a.y - b.y);
      this.camDrag = null;
    }
  };
  private onCamMove = (e: PointerEvent) => {
    if (!this.camPointers.has(e.pointerId)) return;
    this.camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.camPointers.size === 2) {
      const [a, b] = [...this.camPointers.values()];
      if (a && b) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.camPinch > 0) {
          if (this.spectateId) {
            this.spectateDist = THREE.MathUtils.clamp(
              this.spectateDist * (this.camPinch / Math.max(20, d)),
              3, 26);
          } else if (!this.running && this.garageVehicle) {
            this.garageZoom = THREE.MathUtils.clamp(
              this.garageZoom * (d / Math.max(20, this.camPinch)),
              0.55, 2.4);
          } else {
            this.camDist = THREE.MathUtils.clamp(
              this.camDist * (this.camPinch / Math.max(20, d)), 4.5, 20,
            );
          }
        }
        this.camPinch = d;
      }
      return;
    }
    if (this.hydraulicHold) return; // wheel-hydraulics hold: no orbit fight
    if (this.camDrag && this.camDrag.id === e.pointerId) {
      const dx = e.clientX - this.camDrag.x;
      const dy = e.clientY - this.camDrag.y;
      this.camDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (!this.running && this.ended === "") {
        this.previewSpin += dx * 0.012; // drag spins the preview
        if (this.garageVehicle) {
          this.garagePitch = THREE.MathUtils.clamp(
            this.garagePitch + dy * 0.004, -0.55, 0.85);
        }
        return;
      }
      if (this.spectateId) {
        this.camYaw -= dx * 0.006;
        this.camPitch = THREE.MathUtils.clamp(
          this.camPitch + dy * 0.004, -0.15, 1.1);
        return;
      }
      if (this.droneMode && this.droneFpv) {
        // cockpit head-look: drag turns your head in the seat
        this.headYaw = THREE.MathUtils.clamp(
          this.headYaw - dx * 0.005, -2.4, 2.4);
        this.headPitch = THREE.MathUtils.clamp(
          this.headPitch - dy * 0.004, -0.9, 0.7);
        return;
      }
      if (this.droneMode) {
        // chase orbit around the aircraft
        this.camYaw -= dx * 0.006;
        this.camPitch = THREE.MathUtils.clamp(
          this.camPitch + dy * 0.004, -0.15, 1.1);
        return;
      }
      // On the forklift in operator/auto view, ANY drag (left, right
      // or touch) looks around from the seat — it never kicks you
      // out to chase. C / V are the way out of the operator shot.
      if ((this.autoFpActive ||
           (this.cameraMode === 2 && this.gameMode === "dock" &&
            this.mode === "drive") ||
           (this.cameraMode === 2 && this.gameMode === "hostler" &&
            !this.hostler.onFoot))) {
        // first-person head look: drag checks the mirrors (David)
        this.focusYaw = THREE.MathUtils.clamp(
          this.focusYaw - dx * 0.005, -1.4, 1.4);
        this.focusPitch = THREE.MathUtils.clamp(
          this.focusPitch + dy * 0.004, -0.6, 0.6);
        return;
      }
      if (Math.abs(dx) + Math.abs(dy) > 2) {
        if (this.gameMode === "hostler") {
          this.hostlerManualT = 4;
        } else if (this.mode === "drive") {
          // mouse wins on the lift: orbiting by hand suppresses the
          // auto approach camera and reverse look-back for this move
          this.setAutoFpOverride();
          if (this.speed < -0.1) this.reverseOverride = true;
        }
      }
      if (this.mode === "foot" || this.hostler.onFoot) {
        this.footCamYaw -= dx * 0.0055;
        this.footCamDragT = 2.5;
      } else {
        this.camYaw -= dx * 0.0055;
      }
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, 0.08, 1.25);
    }
  };
  private onCamUp = (e: PointerEvent) => {
    if (e.pointerType === "mouse") this.mouseBtns.delete(e.button);
    if (this.mouseBtns.size === 0) this.hydraulicHold = false;
    this.camPointers.delete(e.pointerId);
    if (this.camDrag?.id === e.pointerId) this.camDrag = null;
    this.camPinch = 0;
  };
  private onCamWheel = (e: WheelEvent) => {
    e.preventDefault();
    // normalize wheel units (pixels / lines / pages), cap one event
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    const dy = THREE.MathUtils.clamp(e.deltaY * unit, -240, 240);
    if ((this.mouseBtns.has(0) || this.mouseBtns.has(2)) &&
        this.gameMode === "dock" && this.mode === "drive") {
      // hold + wheel = hydraulics, proportional for inching:
      // wheel up (dy<0) lifts / tilts back, wheel down lowers / tilts fwd
      this.hydraulicHold = true;
      if (this.mouseBtns.has(0)) {
        // fine increments: one wheel notch ≈ 3.5cm of fork travel,
        // drained slowly below so pickups/set-downs creep, not jump
        this.pendingFork = THREE.MathUtils.clamp(
          this.pendingFork - dy * 0.00035, -0.35, 0.35);
        this.mouseForkDir = dy < 0 ? 1 : -1;
        this.mouseForkDirT = this.elapsed + 0.3;
      } else {
        this.pendingTilt = THREE.MathUtils.clamp(
          this.pendingTilt - dy * 0.00022, -0.16, 0.16);
      }
      return;
    }
    // plain wheel always zooms on the forklift: operator view zooms
    // the lens (lean in on the fork tips), chase zooms the orbit
    if ((this.autoFpActive ||
         (this.cameraMode === 2 && this.gameMode === "dock" &&
          this.mode === "drive"))) {
      this.focusZoom = THREE.MathUtils.clamp(
        this.focusZoom - dy * 0.0016, -1, 1);
      return;
    }
    if (!this.running && this.garageVehicle) {
      this.garageZoom = THREE.MathUtils.clamp(
        this.garageZoom * Math.exp(-dy * 0.0011), 0.55, 2.4);
      return;
    }
    if (this.spectateId) {
      this.spectateDist = THREE.MathUtils.clamp(
        this.spectateDist * Math.exp(dy * 0.0011), 3, 26);
      return;
    }
    this.camDist = THREE.MathUtils.clamp(
      this.camDist * Math.exp(dy * 0.0011), 4.5, 20,
    );
  };

  /** Get off / back on the lift, OSHA-style: parked, forks down, no load. */
  /** Put the walking camera straight behind the walker at once —
   *  no lerp swing through the rig from wherever the cab/chase
   *  camera was parked when he got out. */
  private snapFootCam() {
    const dist = THREE.MathUtils.clamp(this.camDist * 0.62, 3.4, 7.5);
    const pitch = 0.42;
    this.camPos.set(
      this.footPos.x + Math.sin(this.footCamYaw) * dist * Math.cos(pitch),
      this.footPos.y + 1.6 + dist * Math.sin(pitch),
      this.footPos.z + Math.cos(this.footCamYaw) * dist * Math.cos(pitch),
    );
  }
  toggleMount() {
    if (!this.running || this.action) return;
    if (this.gameMode === "hostler") {
      const h = this.hostler;
      if (h.onFoot) {
        if (Math.hypot(this.footPos.x - h.x, this.footPos.z - h.z) > 3.2) {
          this.showToast("Walk back to the semi to get in", true);
          return;
        }
        h.onFoot = false;
        this.clearAutoFp();
        this.mode = "drive";
        this.cameraMode = 0; // semi chase, following the truck
        this.hostlerCamHeading = h.heading;
        this.walker.group.visible = false;
        this.hostlerRig.operator.visible = true;
        this.showToast(`Back in the cab, ${this.hostlerName()}`, false);
      } else {
        if (Math.abs(h.speed) > 0.2) {
          this.showToast("Set the parking brake — stop before getting out", true);
          return;
        }
        h.onFoot = true;
        this.clearAutoFp();
        h.speed = 0; // parking brake set — she doesn't creep off the pin
        this.hostlerRig.operator.visible = false;
        this.audio.airBrake();
        // step down beside the cab door (left side of the semi)
        this.footPos.set(
          h.x - Math.cos(h.heading) * 2.0 - Math.sin(h.heading) * 0.9,
          RAMP.yardY,
          h.z + Math.sin(h.heading) * 2.0 - Math.cos(h.heading) * 0.9,
        );
        this.footHeading = h.heading;
        this.footCamYaw = h.heading;
        this.cameraMode = 0; // walking cam, whatever the cab was in
        this.camYaw = 0;
        this.camPitch = 0.42;
        this.focusYaw = 0;
        this.focusPitch = 0;
        this.hostlerManualT = 0;
        this.footCamDragT = 0;
        this.snapFootCam();
        this.walker.group.visible = true;
        this.showToast("On foot — crank [SPACE] · glad hands [G] · chocks [X] · kingpin [K]", false);
      }
      this.emitHud();
      return;
    }
    if (this.mode === "foot") {
      const d = Math.hypot(this.footPos.x - this.pos.x, this.footPos.z - this.pos.z);
      if (d > 2.6) {
        this.showToast("Walk back to your lift to get on", true);
        return;
      }
      if (this.carryingBoardFor !== null || this.carryingBarsFor !== null) {
        this.showToast("Set the decking down first — no riding with lumber or bars", true);
        return;
      }
      this.mode = "drive";
      this.clearAutoFp();
      this.walker.group.visible = false;
      this.player.operator.visible = true;
      this.seatbelt = true;
      // Terminal/Bird's-eye/Dock view don't ride the forklift
      if (this.cameraMode !== 0 && this.cameraMode !== 2) {
        this.cameraMode = 0;
      }
      this.showToast("Back on the lift — seatbelt on", false);
      this.emitHud();
      return;
    }
    // dismount checks
    if (Math.abs(this.speed) > 0.15) {
      this.showToast("Stop the truck before getting off", true);
      return;
    }
    if (this.carrying) {
      this.showToast("Set the load down before getting off — never leave a raised load", true);
      this.bark("onFoot");
      return;
    }
    if (this.forkH > 0.18) {
      this.showToast("Lower the forks all the way before getting off", true);
      this.bark("onFoot");
      return;
    }
    this.mode = "foot";
    this.clearAutoFp();
    this.speed = 0;
    const right = new THREE.Vector2(-Math.cos(this.heading), Math.sin(this.heading));
    this.footPos.set(
      this.pos.x + right.x * 1.15, groundY(this.pos.x, this.pos.z), this.pos.z + right.y * 1.15,
    );
    this.footHeading = this.heading;
    this.footCamYaw = this.heading;
    this.cameraMode = 0;
    this.camYaw = 0;
    this.camPitch = 0.42;
    this.focusYaw = 0;
    this.focusPitch = 0;
    this.footCamDragT = 0;
    this.snapFootCam();
    this.walker.group.visible = true;
    this.player.operator.visible = false;
    this.audio.clank();
    this.showToast("On foot — park brake set, forks down. Walk with WASD", false);
    this.emitHud();
  }

  private shiftSeed = 0;
  startShift(opts?: {
    mode?: "dock" | "hostler"; shiftMins?: number; seconds?: number;
    seed?: number; spawnSlot?: number; countdownSecs?: number;
    rc?: boolean; // RC mode: clear dock, no NPCs/freight/clock
    coop?: boolean; // co-op RC: crew flying the same clear dock
  }) {
    this.audio.unlock();
    this.rcMode = !!opts?.rc;
    if (this.rcMode) this.setGameMode("dock");
    else if (opts?.mode) this.setGameMode(opts.mode);
    this.spawnSlot = opts?.spawnSlot ?? 2; // centre slot solo
    this.countdown = this.rcMode ? 0 : (opts?.countdownSecs ?? 3.2);
    // random freight every shift; co-op clients share the room seed
    // random doors/freight EVERY shift, even the first one (David);
    // co-op clients share the room seed so everyone agrees
    this.shiftSeed = opts?.seed ??
      Math.floor(Math.random() * 2000000000) + 11;
    this.resetWorld();
    if (this.rcMode) this.clearDockForRc();
    else {
      this.setNpcVisible(true);
      if (this.rcCourse) this.rcCourse.visible = false;
    }
    if (opts?.seconds) this.timeLeft = opts.seconds;
    else if (opts?.shiftMins) this.timeLeft = opts.shiftMins * 60;
    this.shiftTotalSecs = Math.max(60, this.timeLeft);
    this.running = true;
    this.aiParkedForMenu = false;
    this.ended = "";
    this.droneMode = false;
    this.clearLocalPilot();
    this.syncAircraftVisibility();
    this.radioUnlocked = true;
    this.startRadio(); // dock radio takes over from the menu song
    if (this.gameMode === "hostler") {
      // hostler lines up with the crew: semi parked on the apron by
      // the wall, driver on foot beside the cab, same start moment
      const h = this.hostler;
      h.onFoot = true;
      this.mode = "foot";
      this.footPos.set(h.x + 1.2, RAMP.yardY, h.z + 2.6);
      this.footHeading = Math.PI;
      this.footCamYaw = Math.PI;
      this.walker.group.visible = true;
      this.walker.group.position.copy(this.footPos);
      this.hostlerRig.operator.visible = false;
      this.hostlerRig.group.position.set(h.x, RAMP.yardY, h.z);
      this.hostlerRig.group.rotation.y = h.heading;
    }
    // snap the camera behind the lineup — no travelling through walls
    if (this.gameMode === "hostler") {
      const h = this.hostler;
      this.camYaw = 0;
      this.hostlerCamHeading = h.heading;
      this.camYaw = 0;
      this.camPos.set(h.x - 13, RAMP.yardY + 7, h.z + 9);
    } else {
      this.camYaw = 0;
      this.camPos.set(this.pos.x + 3, 5.2, this.pos.z + 11);
    }
    if (this.rcMode) {
      // ON THE GROUND (David) on a silent, empty dock — helis and
      // drone on the dock floor staggered by slot (solo slot 2 =
      // dead centre), plane at the west end of the Dock Strip
      // nose east for a takeoff roll down the whole building.
      this.toggleDrone();
      const slot = Math.max(0, this.spawnSlot);
      const spawnX = ((slot % 5) - 2) * 6;
      const spawnZ = 10 + Math.floor(slot / 5) * 6;
      if (this.hotas.aircraft === "plane") {
        // end of the Dock Strip, nose east; co-op stagger in two
        // lanes down the strip so nobody spawns inside a teammate
        this.dronePos.set(
          -32 + Math.floor(slot / 2) * 5, 0, slot % 2 ? 1.2 : -1.2);
        this.droneYaw = -Math.PI / 2;
      } else {
        this.dronePos.set(spawnX, 0, spawnZ);
        this.droneYaw = Math.PI;
      }
      this.dronePos.y = this.surfaceY(
        this.dronePos.x, this.dronePos.z) + this.groundOffset();
      this.pilotStand.set(spawnX, 0, 20.5);
      this.pilotFacing = 0;
      this.droneQuat.setFromEuler(
        new THREE.Euler(0, this.droneYaw, 0, "YXZ"));
      this.droneVel.set(0, 0, 0);
      this.resetHeliState(true);
      this.resetPlaneState(true);
      this.camPos.set(
        this.dronePos.x, 4.5, this.dronePos.z + 9);
      // snap the lens behind the aircraft — lerping from the menu
      // camera travelled through the building (beige wall view)
      this.camera.position.set(
        this.dronePos.x +
          Math.sin(this.droneYaw) *
            AIRCRAFT_INFO[this.hotas.aircraft].chase,
        this.dronePos.y + 2.2,
        this.dronePos.z +
          Math.cos(this.droneYaw) *
            AIRCRAFT_INFO[this.hotas.aircraft].chase);
      const craft = AIRCRAFT_INFO[this.hotas.aircraft].name;
      const icon = AIRCRAFT_INFO[this.hotas.aircraft].icon;
      this.showToast(
        opts?.coop
          ? `${icon} CO-OP FLYING FUN — ${craft} on the ground, crew with you. Spool up / throttle up when ready. M swaps aircraft, Esc for HOTAS settings.`
          : `${icon} FLYING FUN — ${craft} on the ground. Spool up / throttle up when ready: gates through the whole building, giant objects to thread, strips + pads everywhere. M swaps, Esc HOTAS.`,
        false,
      );
    } else if (this.gameMode === "hostler") {
      this.showToast(
        `Semi's parked clear in the open yard — ${this.hostlerName()} beside the cab. Get in [${this.binds.mount.toUpperCase()}] at GO, first dispatch move is on your screen.`,
        false,
      );
      this.events.onRadio?.(`Chantelle (dispatch): ${this.hostlerName()}, first move is on your screen. Spot 'em straight.`);
      this.announceDoors();
    } else {
      this.unhingedT = 30;
      this.announceDoors();
      this.showToast(
        `Crew at the wall — you're ${this.hostlerName()}. Tonight: ${this.doorPlanText()}. Get on your lift [${this.binds.mount.toUpperCase()}].`,
        false,
      );
    }
    this.emitHud();
  }

  /** RC mode: empty the dock — no freight, no NPCs, no semis, no
   *  customer, no clock. Just the terminal and the aircraft. */
  private clearDockForRc() {
    for (const p of this.pallets) this.scene.remove(p.group);
    this.pallets = [];
    this.carrying = null;
    this.pending = null;
    this.respawnQueue = [];
    this.inboundTimers.clear();
    if (this.customer) {
      this.scene.remove(this.customer.rig.group);
      this.scene.remove(this.customer.person.group);
      this.customer = null;
    }
    this.customerTimer = 1e9;
    this.trafficT = 1e9;
    for (const tr of this.traffic) {
      tr.active = false;
      tr.rig.group.visible = false;
    }
    this.setNpcVisible(false);
    this.timeLeft = 3600;
    this.buildRcCourse();
    if (this.rcCourse) this.rcCourse.visible = true;
    this.rcGateIdx = 0;
  }
  private setNpcVisible(v: boolean) {
    // never two of anyone (David: double Brendon playing as
    // Brendon): supervisor is Brendon OR Damien, Bryant/Jon hide
    // when the player is wearing them / Damien's on
    this.supervisor.group.visible = v && !this.supIsDamien;
    if (this.damienSupervisor) {
      this.damienSupervisor.group.visible = v && this.supIsDamien;
    }
    this.pedestrian.group.visible = false; // spawn logic owns this one
    for (const ai of this.ais) ai.rig.group.visible = v;
    this.bryant.group.visible = v && this.characterId !== "bryant";
    this.chantelle.group.visible = v;
    this.chantelleCig.visible = false;
    this.chantelleSmoke.visible = false;
    if (this.jon) this.jon.group.visible = v && !this.supIsDamien;
    if (this.brockLift) this.brockLift.group.visible = v && !this.brockSuppressed;
    if (this.brockPerson) this.brockPerson.group.visible = v && !this.brockSuppressed;
    if (this.brockProp) this.brockProp.visible = v;
    // Semis are yard-only: the player's hostler tractor shows only in
    // hostler mode, the AI hostler only while it's actually working
    // the yard. Forcing either visible here parked a semi in the
    // middle of the dock during dock shifts (David 2026-12-27).
    if (this.aiHostlerRig) {
      this.aiHostlerRig.group.visible = v && this.aiHostlerOn;
    }
    this.hostlerRig.group.visible = v && this.gameMode === "hostler";
    this.supVape.visible = false;
    this.supCloud.visible = false;
  }

  endShift(reason: "goal" | "time") {
    if (!this.running) return;
    const unstrapped = this.pallets.filter((q) => q.needsStrap).length;
    if (unstrapped > 0) {
      this.penalize(unstrapped * 10);
      this.violations += unstrapped;
    }
    this.running = false;
    this.ended = reason;
    this.speed = 0;
    if (reason === "goal") {
      this.audio.fanfare();
      this.bark("goal", true);
      this.jonCelebrate(true);
    }
    this.emitHud();
  }

  syncState() {
    const hostler = this.gameMode === "hostler";
    if (this.droneMode) {
      return {
        x: this.dronePos.x, z: this.dronePos.z,
        heading: this.droneYaw,
        forkH: this.dronePos.y, // altitude rides the forkH channel
        // pitch/roll ride tilt/sideShift so teammates see the
        // aircraft bank and nose into its travel, not fly flat;
        // vertical speed rides carryingH for altitude extrapolation
        tilt: this.dronePitch,
        sideShift: this.droneRoll,
        carrying: false,
        // full attitude for teammates (flips included), packed
        // into the carrying-kind channel: "q:x,y,z,w" at 2dp
        carryingKind: "q:" + [
          this.droneQuat.x, this.droneQuat.y,
          this.droneQuat.z, this.droneQuat.w,
        ].map((v) => v.toFixed(2)
          .replace("-0.", "-.").replace("0.", ".")).join(","),
        carryingH: this.droneVel.y,
        loads: this.myLoads,
        mode: this.hotas.aircraft === "quad" ? "drone"
          : this.hotas.aircraft,
        worldState: this.worldState(),
        flips: this.stats.flips, decks: this.stats.decks,
        straps: this.stats.straps, scans: this.stats.scans,
        hostlerMoves: this.hostler.moves,
        brendonHits: this.supState.hits, safety: this.safety,
      };
    }
    return {
      x: hostler && !this.hostler.onFoot ? this.hostler.x
        : this.mode === "foot" || this.hostler.onFoot ? this.footPos.x : this.pos.x,
      z: hostler && !this.hostler.onFoot ? this.hostler.z
        : this.mode === "foot" || this.hostler.onFoot ? this.footPos.z : this.pos.z,
      heading: hostler && !this.hostler.onFoot ? this.hostler.heading
        : this.mode === "foot" ? this.footHeading : this.heading,
      forkH: this.forkH, tilt: this.tilt, sideShift: this.sideShift,
      carrying: this.carrying !== null,
      carryingKind: this.carrying ? this.carrying.kind : "",
      carryingH: this.carrying ? this.carrying.height : 0,
      loads: this.myLoads,
      mode: hostler
        ? (this.hostler.onFoot ? "foot" : "hostler")
        : this.mode === "foot"
          ? this.carryingBoardFor !== null ? "foot-board"
            : this.carryingBarsFor !== null ? "foot-bars"
            : this.carryingStrapFor !== null ? "foot-strap" : "foot"
          : this.mode,
      worldState: this.worldState(),
      flips: this.stats.flips, decks: this.stats.decks,
      straps: this.stats.straps, scans: this.stats.scans,
      hostlerMoves: this.hostler.moves,
      brendonHits: this.supState.hits, safety: this.safety,
    };
  }

  setRemotePlayers(
    list: Array<{
      id: string; name: string; x: number; z: number;
      heading: number; forkH: number; carrying: boolean;
      tilt?: number; sideShift?: number;
      carryingKind?: string; carryingH?: number;
      character?: string; vest?: number; lift?: number;
      mode?: string; emote?: string;
      door?: number; // their own outbound door (0 = hostler)
      stamp?: number; // server ms; older-than-applied updates drop
    }>,
  ) {
    const seen = new Set<string>();
    for (const p of list) {
      seen.add(p.id);
      const character = p.character ?? "noah";
      let remote = this.remotes.get(p.id);
      let fresh = false;
      if (!remote || remote.character !== character) {
        fresh = true;
        if (remote) {
          this.scene.remove(remote.rig.group);
          this.scene.remove(remote.hostlerRig.group);
          this.scene.remove(remote.walker.group);
          this.scene.remove(remote.palletProp);
          this.scene.remove(remote.droneRig.group);
          this.scene.remove(remote.heliRig.group);
          this.scene.remove(remote.bubbleRig.group);
          this.scene.remove(remote.hueyRig.group);
          this.scene.remove(remote.planeRig.group);
          this.scene.remove(remote.marker.sprite);
          this.scene.remove(remote.emoteSprite);
          for (const t of remote.trails) this.scene.remove(t.mesh);
        }
        const look = characterLook(character, p.vest ?? 0);
        const liftIdx = p.lift ?? 0;
        const rig = buildForklift(
          new THREE.MeshStandardMaterial({
            color: (LIFT_COLORS[liftIdx] ?? LIFT_COLORS[0])?.hex ?? 0xe85d04,
            roughness: 0.45, metalness: 0.15,
          }),
          "207", look,
        );
        rig.group.traverse((o) => {
          if (o instanceof THREE.Mesh) o.castShadow = false;
        });
        rig.beaconLight.visible = false;
        rig.cupCan.visible = character === "bryant";
        // one overhead marker per player (name + mode + distance,
        // through walls) instead of a label buried in each rig
        const marker = playerMarker();
        this.scene.add(marker.sprite);
        const droneRig = buildDrone({ spot: false });
        droneRig.group.visible = false;
        this.scene.add(droneRig.group);
        const heliRig = buildHeli();
        heliRig.group.visible = false;
        this.scene.add(heliRig.group);
        const bubbleRig = buildBubbleHeli();
        bubbleRig.group.visible = false;
        this.scene.add(bubbleRig.group);
        const hueyRig = buildHuey();
        hueyRig.group.visible = false;
        this.scene.add(hueyRig.group);
        const planeRig = buildPlane();
        planeRig.group.visible = false;
        this.scene.add(planeRig.group);
        const hostlerRig = buildHostler(look, p.name.toUpperCase());
        hostlerRig.group.visible = false;
        this.scene.add(hostlerRig.group);
        const walker = buildPerson({
          ...look, badge: true,
          budLight: character === "bryant",
          hoodie: character === "bryant",
        });
        walker.group.visible = false;
        this.scene.add(walker.group);
        // (walker label removed too — the marker covers every mode)
        const pilotGear = buildRcPilotGear();
        walker.group.add(pilotGear.group);
        const palletProp = buildFreight("boxes", 1.15);
        palletProp.visible = false;
        this.scene.add(palletProp);
        // on-foot carried deck board / bars, shoulder-carried
        const boardProp = new THREE.Group();
        boardProp.add(box(1.15, 0.05, 3.4,
          new THREE.MeshStandardMaterial({ color: 0xb98a4e, roughness: 0.85 }),
          0.35, 1.62, 0));
        boardProp.visible = false;
        walker.group.add(boardProp);
        const barsProp = new THREE.Group();
        for (const bx of [0.3, 0.42]) {
          const bar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.035, 0.035, 2.5, 8),
            MAT.chrome);
          bar.rotation.x = Math.PI / 2;
          bar.position.set(bx, 1.6, 0);
          barsProp.add(bar);
        }
        barsProp.visible = false;
        walker.group.add(barsProp);
        this.scene.add(rig.group);
        const emoteSprite = nameSprite("", "#ffffff");
        emoteSprite.visible = false;
        this.scene.add(emoteSprite);
        remote = {
          id: p.id,
          name: p.name,
          marker,
          activeGroup: null,
          lastStamp: p.stamp ?? 0,
          lastSyncDt: 0.12,
          prevQuat: new THREE.Quaternion(),
          rig, lift: liftIdx, trim: null, trails: [], droneRig, heliRig,
          bubbleRig, hueyRig, planeRig,
          hostlerRig, walker, pilotGear, character,
          target: new THREE.Vector3(p.x, groundY(p.x, p.z), p.z),
          heading: p.heading, forkH: p.forkH, tilt: p.tilt ?? 0,
          sideShift: p.sideShift ?? 0,
          carryingKind: p.carryingKind ?? "",
          mode: p.mode ?? "drive",
          palletProp, boardProp, barsProp, emoteSprite, emoteText: "",
          door: p.door ?? 0,
          vel: new THREE.Vector3(), headingVel: 0,
          targetQuat: new THREE.Quaternion(), hasQuat: false,
          lastSyncAt: performance.now(),
        };
        rig.group.position.copy(remote.target);
        this.remotes.set(p.id, remote);
      }
      if (p.door !== undefined) remote.door = p.door;
      // lift paint follows their picker; the admin lift shows its
      // full dressing + trails on every screen (that's the troll)
      const wantLift = p.lift ?? remote.lift;
      if (wantLift !== remote.lift) {
        remote.lift = wantLift;
        if (wantLift !== FANCY_LIFT) {
          const def = LIFT_COLORS[wantLift] ?? LIFT_COLORS[0];
          if (def) this.paintRig(remote.rig, def.hex);
        }
      }
      if (remote.lift === FANCY_LIFT && !remote.trim) {
        remote.trim = buildFancyTrim(remote.rig);
        remote.trails = [new LightTrail(this.scene), new LightTrail(this.scene)];
      }
      if (remote.trim) {
        this.setTrimVisible(remote.trim, remote.lift === FANCY_LIFT);
        if (remote.lift !== FANCY_LIFT) {
          for (const t of remote.trails) t.clear();
        }
      }
      // Stale-drop: the fast lane (~11Hz) and the room poll (2Hz)
      // both feed this; a poll snapshot older than the last fast
      // transform must never drag a teammate backwards.
      if (!fresh && p.stamp && remote.lastStamp &&
          p.stamp <= remote.lastStamp) {
        continue;
      }
      // estimate velocity from the sync delta so updateRemotes can
      // extrapolate between updates instead of rubber-banding to a
      // stale target (the multiplayer "lag" feel). Server stamps
      // give the true publish interval, arrival times include
      // network jitter — prefer stamps when we have them.
      const nowMs = performance.now();
      const dtSync = p.stamp && remote.lastStamp &&
          p.stamp > remote.lastStamp
        ? (p.stamp - remote.lastStamp) / 1000
        : (nowMs - remote.lastSyncAt) / 1000;
      if (dtSync > 0.03 && dtSync < 2) remote.lastSyncDt = dtSync;
      const jump = Math.hypot(p.x - remote.target.x, p.z - remote.target.z);
      const flyingNow = ["drone", "heli", "bubble", "huey", "plane"].includes(p.mode ?? "") ||
        ["drone", "heli", "bubble", "huey", "plane"].includes(remote.mode);
      const snapDist = flyingNow ? 30 : 6;
      if (dtSync > 0.03 && dtSync < 2 && jump < snapDist) {
        const vx = (p.x - remote.target.x) / dtSync;
        const vz = (p.z - remote.target.z) / dtSync;
        const sp = Math.hypot(vx, vz);
        const maxSp = flyingNow ? 38 : 14;
        const cap = sp > maxSp ? maxSp / sp : 1;
        remote.vel.x += (vx * cap - remote.vel.x) * 0.55;
        remote.vel.z += (vz * cap - remote.vel.z) * 0.55;
        // altitude rate: synced vertical speed when sent, else
        // estimated from the forkH (altitude) delta
        const vy = p.carryingH !== undefined && flyingNow
          ? p.carryingH
          : (p.forkH - remote.forkH) / dtSync;
        remote.vel.y +=
          (THREE.MathUtils.clamp(vy, -12, 12) - remote.vel.y) * 0.55;
        let dh = p.heading - remote.heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        remote.headingVel +=
          (THREE.MathUtils.clamp(dh / dtSync, -3, 3) - remote.headingVel) * 0.5;
      } else if (jump >= snapDist) {
        // spawn/teleport: snap every rig, no cross-dock slide
        remote.vel.set(0, 0, 0);
        remote.headingVel = 0;
        const gy = groundY(p.x, p.z);
        remote.rig.group.position.set(p.x, gy, p.z);
        remote.walker.group.position.set(p.x, gy, p.z);
        remote.hostlerRig.group.position.set(p.x, gy, p.z);
        remote.droneRig.group.position.set(
          p.x, Math.max(p.forkH, 0.55), p.z);
        remote.heliRig.group.position.set(
          p.x, Math.max(p.forkH, 0.55), p.z);
        remote.bubbleRig.group.position.set(
          p.x, Math.max(p.forkH, 0.6), p.z);
        remote.hueyRig.group.position.set(
          p.x, Math.max(p.forkH, 0.75), p.z);
        remote.planeRig.group.position.set(
          p.x, Math.max(p.forkH, 0.4), p.z);
      }
      remote.lastSyncAt = nowMs;
      if (p.stamp) remote.lastStamp = Math.max(remote.lastStamp, p.stamp);
      remote.target.set(p.x,
        ["drone", "heli", "bubble", "huey", "plane"].includes(p.mode ?? "")
          ? Math.max(p.forkH, 0.55)
          : groundY(p.x, p.z), p.z);
      remote.heading = p.heading;
      remote.forkH = p.forkH;
      remote.tilt = p.tilt ?? remote.tilt;
      remote.sideShift = p.sideShift ?? remote.sideShift;
      remote.mode = p.mode ?? "drive";
      // carried freight on their forks is the real kind/size;
      // a "q:..." kind is a flying teammate's attitude quaternion
      const kind = p.carryingKind ?? "";
      if (kind.startsWith("q:")) {
        const parts = kind.slice(2).split(",").map(Number);
        if (parts.length === 4 && parts.every(Number.isFinite)) {
          if (remote.hasQuat) remote.prevQuat.copy(remote.targetQuat);
          remote.targetQuat.set(
            parts[0] ?? 0, parts[1] ?? 0,
            parts[2] ?? 0, parts[3] ?? 1).normalize();
          remote.hasQuat = true;
        }
      } else {
        remote.hasQuat = false;
      }
      if (kind && !kind.startsWith("q:") &&
          kind !== remote.carryingKind) {
        remote.carryingKind = kind;
        const fresh = buildFreight(
          kind as FreightKind, p.carryingH && p.carryingH > 0.2
            ? p.carryingH : 1.15);
        fresh.visible = remote.palletProp.visible;
        this.scene.remove(remote.palletProp);
        remote.palletProp = fresh;
        this.scene.add(fresh);
      }
      if (!p.carrying && remote.mode === "drive") {
        remote.carryingKind = "";
      }
      remote.palletProp.visible = p.carrying && remote.mode === "drive";
      const emote = p.emote ?? "";
      if (emote !== remote.emoteText) {
        remote.emoteText = emote;
        this.scene.remove(remote.emoteSprite);
        remote.emoteSprite = nameSprite(emote, "#ffe9a8");
        remote.emoteSprite.visible = emote.length > 0;
        this.scene.add(remote.emoteSprite);
      }
    }
    for (const [id, remote] of this.remotes) {
      if (!seen.has(id)) {
        this.scene.remove(remote.rig.group);
        this.scene.remove(remote.hostlerRig.group);
        this.scene.remove(remote.walker.group);
        this.scene.remove(remote.palletProp);
        this.scene.remove(remote.emoteSprite);
        this.scene.remove(remote.droneRig.group);
        this.scene.remove(remote.heliRig.group);
        this.scene.remove(remote.bubbleRig.group);
        this.scene.remove(remote.hueyRig.group);
        this.scene.remove(remote.planeRig.group);
        this.scene.remove(remote.marker.sprite);
        for (const t of remote.trails) this.scene.remove(t.mesh);
        this.remotes.delete(id);
        if (this.spectateId === id) {
          this.spectateId = null;
          this.showToast("Spectate ended — they left the session", false);
          this.emitHud();
        }
      }
    }
    this.assignDoors();
    this.refreshAiCrewIdentity();
  }

  /** AI fill-ins never duplicate a human's character: the AI
   *  hostler was always David, so playing as David put two of him
   *  on the crew (and Marcus doubled the same way). Identity =
   *  first candidate nobody human is wearing; operator + tag swap
   *  in place. */
  private aiHostlerId = "walt";
  private aiMarcusId = "marcus";
  private refreshAiCrewIdentity() {
    const taken = new Set<string>([this.characterId]);
    for (const r of this.remotes.values()) taken.add(r.character);
    const hostlerId = "walt"; // AI-only cast, always
    if (this.aiHostlerRig && hostlerId !== this.aiHostlerId) {
      this.aiHostlerId = hostlerId;
      const rig = this.aiHostlerRig;
      const wasVisible = rig.operator.visible;
      rig.group.remove(rig.operator);
      const op = buildOperator(characterLook(hostlerId, 1));
      op.position.set(0, 1.84, -0.72);
      op.scale.setScalar(0.96);
      op.visible = wasVisible;
      rig.group.add(op);
      (rig as { operator: THREE.Group }).operator = op;
      for (const sp of rig.group.children.filter(
        (c) => c instanceof THREE.Sprite)) rig.group.remove(sp);
      const label = "WALT (AI)";
      const tag = nameSprite(label, "#ffd27f");
      tag.position.y = 4.15;
      rig.group.add(tag);
    }
    const marcusId = taken.has("marcus") ? "rico" : "marcus";
    if (marcusId !== this.aiMarcusId && this.ais.length > 0) {
      const ai = this.ais[0];
      if (ai) {
        this.aiMarcusId = marcusId;
        ai.name = marcusId.toUpperCase();
        const rig = ai.rig;
        rig.group.remove(rig.operator);
        const op = buildOperator(characterLook(marcusId, 2));
        op.position.set(0, 1.08, 0.34);
        rig.group.add(op);
        (rig as { operator: THREE.Group }).operator = op;
        for (const sp of rig.group.children.filter(
          (c) => c instanceof THREE.Sprite)) rig.group.remove(sp);
        const tag = nameSprite(ai.name, "#ffd27f");
        tag.position.y = 2.85;
        rig.group.add(tag);
      }
    }
  }

  /** Spectate (David): ride along with another player — flyers
   *  first. Tab cycles through the crew and back to yourself;
   *  drag orbits, wheel zooms. Your own aircraft holds position
   *  (hover/parked) and your truck stays put while you watch. */
  cycleSpectate(dir: 1 | -1 = 1) {
    if (!this.running) return;
    const flyingModes = ["drone", "heli", "bubble", "huey", "plane"];
    const cands = [...this.remotes.values()].sort((a, b) => {
      const fa = flyingModes.includes(a.mode) ? 0 : 1;
      const fb = flyingModes.includes(b.mode) ? 0 : 1;
      return fa - fb || a.name.localeCompare(b.name);
    });
    if (!cands.length) {
      this.showToast(
        "👁 Nobody to spectate yet — friends join by room code", false);
      return;
    }
    const seq: Array<string | null> = [null, ...cands.map((c) => c.id)];
    const cur = seq.indexOf(this.spectateId);
    const next = seq[(cur + dir + seq.length) % seq.length] ?? null;
    this.spectatePlayer(next);
  }

  spectatePlayer(id: string | null) {
    if (id && !this.remotes.has(id)) return;
    this.spectateId = id;
    if (id) this.clearForkHighlights(); // not driving: no skid glow
    this.camYaw = 0;
    this.camPitch = 0.32;
    if (id) {
      const r = this.remotes.get(id);
      const flying = r && ["drone", "heli", "bubble", "huey", "plane"]
        .includes(r.mode);
      this.spectateDist = flying ? 6.5 : 9;
      this.showToast(
        `👁 Spectating ${r?.name ?? "teammate"} — drag to orbit, ` +
        "wheel zooms, Tab for next / back to you", false);
    } else {
      this.showToast("👁 Back to your own view", false);
    }
    this.emitHud();
  }

  /** One labelled hostler procedure option (glad/chock/kingpin/
   *  crank) — same path for its key and its HUD button. */
  pressHostlerOption(id: string) {
    if (!this.running || this.coupleAnim || this.releaseAnim) return;
    const opt = this.hostlerOptions().find((o) => o.id === id);
    if (opt) {
      opt.run();
      this.emitHud();
    }
  }

  pressAction() {
    if (!this.running || this.action || this.coupleAnim ||
        this.releaseAnim) return;
    if (this.gameMode === "hostler") {
      const act = this.hostlerAction();
      if (act) {
        act.run();
        this.emitHud();
      } else if (!this.hostler.onFoot && this.hostler.coupled) {
        this.showToast(
          `Stop, get out [${this.binds.mount.toUpperCase()}], work the checklist — gear, glad hands, chocks.`,
          false);
      } else if (!this.hostler.onFoot) {
        this.showToast(
          "Back under a trailer nose — she connects on the kingpin by herself.",
          false);
      }
      return;
    }
    const avail = this.availableAction();
    if (!avail) {
      // at Chantelle's center dock stand, SPACE works the boombox
      if (this.nearDockStand()) {
        this.cycleRadioStation();
        this.emitHud();
        return;
      }
      // never a dead spacebar: near an unlocked door, say where
      const px = this.mode === "foot" ? this.footPos.x : this.pos.x;
      const pz = this.mode === "foot" ? this.footPos.z : this.pos.z;
      for (const door of this.warehouse.doors) {
        if (!door.def.open || this.isTrap(door.def.num)) continue;
        if (door.def.side === "south" && door.def.num !== this.myDoor) continue;
        const st = this.doorState.get(door.def.num);
        if (!st || st.lock) continue;
        if (Math.hypot(px - door.def.x, pz - doorHallZ(door.def, 2.2)) < 9) {
          this.showToast(
            `Door ${door.def.num} lock: stop square in front of the trailer, inside the dock, then SPACE.`,
            true);
          return;
        }
      }
      return;
    }
    if (this.mode === "drive" && Math.abs(this.speed) > 0.25) {
      this.showToast("Stop the truck first", true);
      return;
    }
    const dur = avail.kind === "lock" ? 2.0
      : avail.kind === "bars" || avail.kind === "removeBars" ? 1.6
      : avail.kind === "board" || avail.kind === "removeBoard" ? 2.4
      : avail.kind === "strap" || avail.kind === "unstrap" ? 2.6 : 1.2;
    this.action = { ...avail, t: 0, dur };
    // parking brake: creep must not cancel the lock mid-engage
    if (this.mode === "drive") this.speed = 0;
    this.audio.clank();
  }

  private availableAction(): {
    kind: "lock" | "bars" | "board" | "pickBoard" | "pickBars"
      | "removeBoard" | "removeBars" | "pickStrap" | "strap" | "unstrap";
    door: DoorRig; palletId?: number;
  } | null {
    if (this.mode === "foot") {
      for (const door of this.warehouse.doors) {
        if (!door.def.open || this.isTrap(door.def.num)) continue;
        // south side is one door per player: lock/deck/strap work
        // only at YOUR door — teammates handle their own
        if (door.def.side === "south" && door.def.num !== this.myDoor) {
          continue;
        }
        const st = this.doorState.get(door.def.num);
        if (!st) continue;
        const inTrailer =
          Math.abs(this.footPos.x - door.def.x) < TRAILER.width / 2 &&
          (this.footPos.z - doorWallZ(door.def)) * doorDir(door.def) > -0.6 &&
          (this.footPos.z - doorWallZ(door.def)) * doorDir(door.def) <
            TRAILER.depth - 0.8;
        const nearStack = Math.hypot(
          this.footPos.x - door.boardStack.x, this.footPos.z - door.boardStack.z,
        ) < 2.1;
        const nearRack = Math.hypot(
          this.footPos.x - door.barRack.x, this.footPos.z - door.barRack.z,
        ) < 2.1;
        const nearLock = Math.min(
          Math.hypot(this.footPos.x - (door.def.x + 2.15),
            this.footPos.z - doorHallZ(door.def, 1.2)),
          Math.hypot(this.footPos.x - (door.def.x - 2.15),
            this.footPos.z - doorHallZ(door.def, 1.2)),
          Math.hypot(this.footPos.x - door.def.x,
            this.footPos.z - doorHallZ(door.def, 1.6)),
        ) < 2.8;
        if (!st.lock && nearLock) return { kind: "lock", door };
        // hazmat straps: unstrap inbound before pulling, strap outbound in
        const hazHere = this.pallets.find(
          (q) => q.hazmat && q.state === "resting" && q.needsStrap &&
            Math.abs(q.group.position.x - door.def.x) < TRAILER.width / 2 &&
            (q.group.position.z - doorWallZ(door.def)) * doorDir(door.def) > 0,
        );
        if (hazHere && this.carryingStrapFor === door.def.num && inTrailer &&
            Math.hypot(this.footPos.x - hazHere.group.position.x,
              this.footPos.z - hazHere.group.position.z) < 2.2) {
          return { kind: "strap", door, palletId: hazHere.id };
        }
        if (hazHere && this.carryingStrapFor === null &&
            this.carryingBarsFor === null && this.carryingBoardFor === null &&
            nearRack) {
          return { kind: "pickStrap", door, palletId: hazHere.id };
        }
        const strappedIn = this.pallets.find(
          (q) => q.hazmat && q.strapped && q.fromInbound === door.def.num &&
            (q.state === "staging" || q.state === "resting") &&
            Math.hypot(this.footPos.x - q.group.position.x,
              this.footPos.z - q.group.position.z) < 2.2,
        );
        if (strappedIn && inTrailer) {
          return { kind: "unstrap", door, palletId: strappedIn.id };
        }
        if (this.isInbound(door.def.num)) {
          // strip the inbound deck once the deck freight is off it
          const deckPalletLeft = this.pallets.some(
            (q) => q.fromInbound === door.def.num && q.group.position.y > 0.9 &&
              (q.state === "staging" || q.state === "resting"),
          );
          if (st.lock && st.board && !deckPalletLeft && inTrailer) {
            return { kind: "removeBoard", door };
          }
          if (st.lock && !st.board && st.barList.length > 0 && inTrailer) {
            return { kind: "removeBars", door };
          }
          continue;
        }
        if (st.lock && !st.board && this.carryingBarsFor === door.def.num && inTrailer) {
          return { kind: "bars", door };
        }
        if (st.lock && !st.board && this.carryingBarsFor === null &&
            this.carryingBoardFor === null && nearRack) {
          return { kind: "pickBars", door };
        }
        if (st.bars && !st.board && this.carryingBoardFor === door.def.num && inTrailer) {
          return { kind: "board", door };
        }
        if (st.bars && !st.board && this.carryingBoardFor === null && nearStack) {
          return { kind: "pickBoard", door };
        }
      }
      return null;
    }
    for (const door of this.warehouse.doors) {
      if (!door.def.open || this.isTrap(door.def.num)) continue;
      if (door.def.side === "south" && door.def.num !== this.myDoor) {
        continue; // a teammate's door — they lock their own
      }
      const st = this.doorState.get(door.def.num);
      if (!st || st.lock) continue;
      const dx = this.pos.x - door.def.x;
      const dz = this.pos.z - doorHallZ(door.def, 2.2);
      const nearFront = Math.hypot(dx, dz) < 6.8 &&
        (this.pos.z - doorWallZ(door.def)) * doorDir(door.def) < 3.2;
      if (nearFront) return { kind: "lock", door };
    }
    return null;
  }

  /** Nearest E-track rail pair to a z position inside a trailer. */
  private nearestRail(z: number, def: DoorDef): number {
    const off = (z - doorWallZ(def)) * doorDir(def);
    let best = RAIL_ZOFF[0] ?? 1.6;
    for (const r of RAIL_ZOFF) {
      if (Math.abs(r - off) < Math.abs(best - off)) best = r;
    }
    return best;
  }

  /** Recompute deck readiness + sync bar/board visuals from barList. */
  private refreshDeck(door: DoorRig) {
    const st = this.doorState.get(door.def.num);
    if (!st) return;
    const baseOff = [1.6, 3.4, 5.2, 7.0, 8.8, 10.6];
    door.deckBars.visible = st.barList.length > 0;
    door.deckBars.children.forEach((c, i) => {
      const bar = st.barList[i];
      c.visible = bar !== undefined;
      if (bar) {
        c.position.set(0, bar.height - TRAILER.deckY,
          doorDir(door.def) * (bar.zOff - (baseOff[i] ?? 0)));
      }
    });
    // a deck needs two bars clipped at the same height
    let pair: { height: number; zAvg: number } | null = null;
    for (const h of DECK_SLOTS) {
      const at = st.barList.filter((b) => Math.abs(b.height - h) < 0.01);
      if (at.length >= 2) {
        pair = { height: h, zAvg: at.reduce((a, b) => a + b.zOff, 0) / at.length };
        break;
      }
    }
    st.bars = pair !== null;
    if (pair) {
      st.deckY = pair.height;
      st.deckZ = doorTrailerZ(door.def, pair.zAvg);
    }
    door.deckBoard.position.set(
      0, st.deckY - TRAILER.deckY, st.deckZ - doorTrailerZ(door.def, 3.4),
    );
    door.deckBoard.visible = st.board;
  }

  /** Touch/keyboard: choose the E-track height slot for the next bar. */
  adjustDeckSlot(dir: number) {
    this.deckSlotIdx = THREE.MathUtils.clamp(
      this.deckSlotIdx + dir, 0, DECK_SLOTS.length - 1,
    );
    this.emitHud();
  }

  // ------------------------------------------------------------- world setup
  private resetWorld() {
    if (!this.shiftSeed) {
      this.shiftSeed = Math.floor(Math.random() * 2000000000) + 11;
    }
    setSeed(this.shiftSeed); // random per shift, shared in co-op
    this.rollDoorRoles(); // different doors every game
    this.stats = { flips: 0, decks: 0, straps: 0, scans: 0 };
    this.doorStatus.clear();
    this.doorLoads.clear();
    this.doorTrailer.clear();
    this.doorFill.clear();
    for (const d of this.outboundDoors()) {
      const empty = this.partyHostler &&
        this.partyHumanDoors.includes(d.num);
      this.doorFill.set(d.num, empty ? "empty" : "filled");
      if (empty) {
        this.doorStatus.set(d.num, "waiting on hostler — no trailer");
      }
      this.refreshDoorFillVisual(d.num);
    }
    for (const door of this.warehouse.doors) {
      const t = this.shutterTarget(door);
      this.shutterT.set(door.def.num, t);
      this.applyShutter(door, t);
    }
    this.trafficT = 32;
    for (const tr of this.traffic) {
      tr.active = false;
      tr.trailer = null;
      tr.rig.group.visible = false;
    }
    if (this.yardTrailers.length > 0) this.resetHostlerJobs();
    for (const p of this.pallets) this.scene.remove(p.group);
    this.pallets = [];
    this.carrying = null;
    this.pending = null;
    this.carryingBoardFor = null;
    this.carriedBoard.visible = false;
    this.carryingBarsFor = null;
    this.carriedBars.visible = false;
    this.carryingStrapFor = null;
    this.hazmatSecured = 0;
    this.loadShift = 0;
    if (this.customer) {
      this.scene.remove(this.customer.rig.group);
      this.scene.remove(this.customer.person.group);
      this.customer = null;
    }
    this.customerTimer = rr(140, 210); // rare: first call well into the shift
    // Crew lineup near the dock wall (David): every lift parked in a
    // row facing the dock, operators on foot beside them, shift clock
    // starts for everyone at the same moment after the countdown.
    const slotX = [-8, -4, 0, 4, 8, -12, 12][this.spawnSlot] ?? 0;
    this.pos.set(slotX, 0, HALL.north + 4.4);
    this.heading = Math.PI; // forks toward the dock / staging lanes
    this.mode = "foot";
    this.footPos.set(slotX + 1.45, 0, HALL.north + 4.1);
    this.footHeading = Math.PI;
    this.footCamYaw = Math.PI;
    this.footSpeed = 0;
    this.walker.group.visible = true;
    this.walker.group.position.copy(this.footPos);
    this.walker.group.rotation.y = Math.PI;
    this.player.operator.visible = false;
    this.speed = 0;
    this.steer = 0;
    this.forkH = 0.06;
    this.forkVel = 0;
    this.pendingFork = 0;
    this.tilt = 0.06;
    this.seatbelt = true;
    this.tipRoll = 0;
    this.timeLeft = SHIFT_SECONDS;
    this.safety = 100;
    this.violations = 0;
    this.damage = 0;
    this.myLoads = 0;
    this.unloaded = 0;
    this.sorted = 0;
    this.inboundTimers.clear();
    this.supState = {
      x: 0, z: HALL.north + 1.9, dir: 1, phase: 0, pointT: 2.4,
      mode: "patrol", t: 0, vx: 0, vz: 0, hits: 0, hitCd: 0,
      danceCd: 42, leg: 0, pauseT: 0, heading: -Math.PI / 2,
    };
    this.activeSup().group.position.set(0, 0, HALL.north + 1.9);
    // AI teammates lined up at the wall too, on their lifts after a
    // mounting pause — nobody is already working when you load in
    this.ais.forEach((ai, i) => {
      ai.pos.set(i === 0 ? -20 : 20, 0, 12);
      ai.heading = Math.PI;
      ai.speed = 0;
      ai.leg = 0;
      ai.carryingLeg = false;
      ai.pauseT = 2.6;
      ai.loadCooldown = rr(45, 70);
      ai.rig.group.position.copy(ai.pos);
      ai.rig.group.rotation.y = Math.PI;
      ai.palletProp.visible = false;
    });
    this.supVape.visible = false;
    this.supCloud.visible = false;
    this.activeSup().group.rotation.set(0, 0, 0);
    this.brockState = {
      mode: "work", x: -16, z: -21.6, heading: Math.PI, leg: 0,
      pauseT: 2.2, phase: 0, sheeshT: 8,
      label: "moving one freight, then he's done", carrying: false,
    };
    if (this.brockLift) {
      this.brockLift.group.position.set(-16, 0, -21.6);
      this.brockLift.group.rotation.y = Math.PI;
      this.brockProp.position.set(-19.2, 0, 17.6);
      this.brockProp.rotation.y = 0;
      this.setBrockSuppressed(this.brockSuppressed);
    }
    this.bryantState = {
      x: -17.5, z: HALL.north + 3.2, dir: 1, phase: 0, pauseT: 1.2,
      workT: 0, bumpCd: 0, targetX: 18,
      label: "lined up at the wall for shift start",
    };
    this.bryant.group.position.set(-17.5, 0, HALL.north + 3.2);
    this.aiHostlerState = {
      x: 44, z: -61, heading: Math.PI / 2, speed: 0, leg: 0,
      pauseT: 3, t: 0, jx: 0, jz: 0,
    };
    if (this.aiHostlerRig) {
      this.aiHostlerRig.group.position.set(44, RAMP.yardY, -61);
      this.aiHostlerRig.group.rotation.y = Math.PI / 2;
    }
    this.jonState.x = 6;
    this.jonState.z = -4;
    this.jonState.tx = 6;
    this.jonState.tz = -4;
    this.jonState.pauseT = 3;
    this.jonState.celebrateT = 0;
    this.jonState.spinT = 0;
    this.jonState.banner = null;
    if (this.jon) this.jon.group.position.set(6, 0, -4);
    this.chantelleState = {
      mode: "stand", t: 14, leg: 0, x: CHANTELLE_HOME.x, z: CHANTELLE_HOME.z,
      danceCd: 20,
      heading: Math.PI, phase: 0, bumpCd: 0, sidestepT: 0,
      label: "at the dock stand",
    };
    this.chantelleCig.visible = false;
    this.chantelleSmoke.visible = false;
    this.buildJon();
    this.score = 0;
    this.action = null;
    this.timeWarned.clear();
    this.officeVisited = false;
    this.respawnQueue = [];
    this.palletSeq = 0; // same IDs on every client, every shift
    for (const door of this.warehouse.doors) {
      const st = this.doorState.get(door.def.num);
      const isTrap = this.isTrap(door.def.num);
      // inbound trailers arrive bare inside (David: deck bar
      // stuff was in the way unloading) — freight on the floor,
      // decking is for outbound loading
      if (st) {
        st.lock = isTrap;
        st.board = false;
        st.barList = [];
        st.deckY = TRAILER.deckY;
        st.deckZ = doorTrailerZ(door.def, 3.4);
      }
      door.chocks.visible = isTrap;
      this.refreshDeck(door);
      const lampMat = door.lockLight.material as THREE.MeshStandardMaterial;
      lampMat.color.set(isTrap ? 0x117733 : 0xaa1111);
      lampMat.emissive.set(isTrap ? 0x22cc66 : 0xdd2222);
    }
    // Dock floor stays CLEAR (David): no staging skids to hit or
    // get stuck on — freight lives in the trailers. The only skid
    // out on the dock is the customer's will-call pallet.
    const wcSlot = pick(STAGING_SLOTS);
    this.spawnPallet(wcSlot[0], wcSlot[1], { forceWillCall: true });
    // freight waiting in the trap trailer to be unloaded and sorted
    const trapDoor = DOORS.find((d) => this.isTrap(d.num));
    if (trapDoor) {
      const trapCount = 2 + (rnd() < 0.5 ? 1 : 0);
      for (let i = 0; i < trapCount; i++) {
        this.spawnPallet(trapDoor.x, HALL.north - 3.4 - i * 2.9,
          { fromTrap: true });
      }
    }
    // loaded inbound trailers to break down — freight crosses the
    // dock from the inbound end to the outbound end opposite
    for (const num of this.inboundDoors()) this.spawnInbound(num);
    this.player.group.rotation.set(0, 0, 0);
  }

  private spawnInbound(doorNum: number) {
    const door = DOORS.find((d) => d.num === doorNum);
    if (!door) return;
    // rear floor pallet under the built deck, deck freight up top, and
    // two more deep in the trailer behind the deck
    this.spawnPallet(door.x, HALL.north - 3.3,
      { fromInbound: doorNum, y: 0.08, maxHeight: 1.35 });
    this.spawnPallet(door.x, HALL.north - 6.0,
      { fromInbound: doorNum, y: 0.08, maxHeight: 1.6 });
    this.spawnPallet(door.x, HALL.north - 8.6,
      { fromInbound: doorNum, y: 0.08, maxHeight: 1.7 });
    this.spawnPallet(door.x, HALL.north - 11.8,
      { fromInbound: doorNum, y: 0.08, maxHeight: 1.7,
        forceKind: rnd() < 0.55 ? "long" : undefined });
  }

  private spawnPallet(
    x: number, z: number,
    opts: {
      fromTrap?: boolean; fromInbound?: number; forceWillCall?: boolean;
      y?: number; maxHeight?: number; forceKind?: FreightKind;
      // exact copy of a teammate/authority pallet (no RNG rolls)
      forced?: {
        id: number; kind: FreightKind; height: number; weight: number;
        dest: number; deck: boolean; overweight: boolean;
        hazmat: Pallet["hazmat"]; fromTrap: boolean;
        fromInbound: number | null; heading: number;
      };
    } = {},
  ): Pallet {
    const fromTrap = opts.fromTrap ?? false;
    const inTrailer = fromTrap || opts.fromInbound !== undefined;
    const forceWillCall = opts.forceWillCall ?? false;
    const hazmatKinds = [
      { un: "UN1203", cls: "3", name: "Flammable liquid", color: "#c0272d" },
      { un: "UN1760", cls: "8", name: "Corrosive liquid", color: "#23262b" },
      { un: "UN1479", cls: "5.1", name: "Oxidizer", color: "#e8a812" },
    ] as const;
    const f = opts.forced;
    const hazmat = f ? f.hazmat
      : !opts.forceKind && !forceWillCall && rnd() < 0.24
        ? pick(hazmatKinds) : null;
    const leaking = !f && hazmat !== null && rnd() < 0.14;
    const kind = f?.kind ?? opts.forceKind ?? (hazmat
      ? pick(["drums", "totes"] as const)
      : pick(["boxes", "boxes", "boxes", "drums", "crate", "crate",
          "machinery", "tires", "totes", "totes", "flat", "flat",
          "long", "long"] as const));
    const height = f?.height ?? (kind === "flat"
      ? rr(0.45, 0.9)
      : kind === "long"
        ? rr(0.55, 0.95)
        : rr(0.85, opts.maxHeight ?? rr(1.35, 1.85)));
    const overweight = f?.overweight ?? (!forceWillCall && rnd() < 0.13);
    const weight = f?.weight ?? (overweight
      ? Math.round(rr(5250, 7200) / 10) * 10
      : Math.round(rr(240, 4850) / 10) * 10);
    const willCall = f ? f.dest === WILL_CALL
      : forceWillCall || (!overweight && rnd() < 0.2);
    // hazmat + barrels ride on the floor — barrels NEVER stack up top.
    // Flat skids are deck/double-stack freight.
    const deck = f?.deck ?? (!hazmat && !overweight && !willCall &&
      kind !== "drums" && kind !== "long" && height < 1.3 &&
      weight < 2700 && (kind === "flat" ? rnd() < 0.6 : rnd() < 0.38));
    // outbound freight you handle is for YOUR door (teammates work
    // theirs); a hostler's dock freight spreads over the crew doors.
    // Always consume the pick so the shared RNG stream stays in
    // lockstep between dock and hostler clients.
    const rolledDest = pick(this.destDoors()).num;
    const dest = f?.dest ?? (willCall ? WILL_CALL
      : this.myDoor || rolledDest);
    const group = buildFreight(kind, height);
    group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = false;
    });
    group.position.set(
      f ? x : x + (inTrailer ? rr(-0.12, 0.12) : rr(-0.4, 0.4)),
      opts.y ?? (fromTrap ? 0.1 : 0),
      f ? z : z + (inTrailer ? rr(-0.15, 0.15) : rr(-0.4, 0.4)),
    );
    group.rotation.y = f ? f.heading
      : inTrailer ? rr(-0.03, 0.03) : rr(-0.06, 0.06);
    // hazmat diamond placards + ratchet straps over the load
    let strapMesh: THREE.Group | null = null;
    if (hazmat) {
      const placardMat = new THREE.MeshStandardMaterial({
        map: canvasTex(128, 128, (g, w, h) => {
          g.fillStyle = "#f5f3ec"; g.fillRect(0, 0, w, h);
          g.save();
          g.translate(w / 2, h / 2); g.rotate(Math.PI / 4);
          g.fillStyle = hazmat.color;
          g.fillRect(-42, -42, 84, 84);
          g.restore();
          g.fillStyle = hazmat.cls === "5.1" ? "#111" : "#fff";
          g.font = "900 34px Arial"; g.textAlign = "center";
          g.fillText(hazmat.cls, w / 2, h / 2 + 4);
          g.font = "800 17px Arial";
          g.fillText(hazmat.un, w / 2, h / 2 + 30);
        }),
        roughness: 0.6,
      });
      // diamond on ALL FOUR sides (David), on the half of each
      // face the PRO placard doesn't use, a hair proud of it so
      // the two never z-fight or overlap
      const [phW, phD] = (group.userData.placardHalf as
        [number, number] | undefined) ?? [0.607, 0.507];
      const pY = (group.userData.placardY as number | undefined) ??
        Math.min(height - 0.35, 0.8);
      const dia = Math.min(0.34, Math.max(0.2, height * 0.3));
      const diaGeo = new THREE.PlaneGeometry(dia, dia);
      const longLoad = kind === "long";
      // long-load end faces are narrow: smaller diamond beside
      // the PRO placard instead of on top of it
      const endDiaGeo = new THREE.PlaneGeometry(0.24, 0.24);
      for (const [px, pz, ry, geo] of [
        [longLoad ? -0.45 : -0.29, -(phD + 0.004), Math.PI, diaGeo],
        [longLoad ? 0.45 : 0.29, phD + 0.004, 0, diaGeo],
        [-(phW + 0.004), longLoad ? 0.16 : 0.26, -Math.PI / 2,
          longLoad ? endDiaGeo : diaGeo],
        [phW + 0.004, longLoad ? 0.16 : 0.26, Math.PI / 2,
          longLoad ? endDiaGeo : diaGeo],
      ] as const) {
        const pl = new THREE.Mesh(geo, placardMat);
        pl.position.set(px, pY, pz);
        pl.rotation.y = ry;
        group.add(pl);
      }
      strapMesh = new THREE.Group();
      const strapMat = new THREE.MeshStandardMaterial({
        color: 0xff6200, roughness: 0.85,
      });
      for (const sz of [-0.32, 0.32]) {
        strapMesh.add(box(1.27, 0.035, 0.09, strapMat, 0, height + 0.02, sz));
        for (const sx of [-0.615, 0.615]) {
          strapMesh.add(box(0.035, height, 0.09, strapMat, sx, height / 2 + 0.1, sz));
        }
        strapMesh.add(box(0.12, 0.16, 0.14, MAT.darkSteel, 0.65, 0.55, sz));
      }
      // inbound hazmat arrives strapped to the rails
      strapMesh.visible = opts.fromInbound !== undefined;
      group.add(strapMesh);
    }
    // strap state indicators floating over hazmat freight (David):
    // green ✓ STRAPPED once it's tensioned to the rails, amber
    // ⚠ NEEDS STRAP while it's sitting in a trailer unsecured
    let strapTag: THREE.Sprite | null = null;
    let needsStrapTag: THREE.Sprite | null = null;
    if (hazmat) {
      strapTag = nameSprite("✓ STRAPPED", "#2eff6a");
      strapTag.scale.set(1.35, 0.34, 1);
      strapTag.position.y = height + 0.42;
      strapTag.visible = false;
      group.add(strapTag);
      needsStrapTag = nameSprite("⚠ NEEDS STRAP", "#ffb020");
      needsStrapTag.scale.set(1.5, 0.375, 1);
      needsStrapTag.position.y = height + 0.42;
      needsStrapTag.visible = false;
      group.add(needsStrapTag);
    }
    group.visible = true;
    if (dest === WILL_CALL) {
      // actually mark it (toast always claimed it was marked)
      const tag = nameSprite("WILL CALL · CUSTOMER PICKUP", "#ffb020");
      tag.scale.set(2.1, 0.42, 1);
      tag.position.y = height + 0.55;
      group.add(tag);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.02, 32),
        new THREE.MeshBasicMaterial({
          color: 0xff6200, transparent: true, opacity: 0.8,
          side: THREE.DoubleSide, depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      group.add(ring);
    }
    this.scene.add(group);
    const pallet: Pallet = {
      id: f ? f.id : ++this.palletSeq,
      group, kind, weight, height,
      dimsIn: f
        ? [48, 40, Math.round(height * 39.37)]
        : kind === "long"
          ? [Math.round(rr(24, 32)), Math.round(rr(106, 128)),
              Math.round(height * 39.37)]
          : [Math.round(rr(40, 52)), Math.round(rr(36, 48)),
              Math.round(height * 39.37)],
      dest, deck, overweight,
      scanned: false, state: "staging",
      fragile: kind === "boxes" || kind === "totes",
      fromTrap,
      fromInbound: opts.fromInbound ?? null,
      countedUnload: false,
      hazmat: hazmat ? { ...hazmat } : null,
      leaking,
      strapped: hazmat !== null && opts.fromInbound !== undefined,
      needsStrap: false,
      strapWarned: false,
      strapMesh, strapTag, needsStrapTag,
      highlight: group.getObjectByName("forkHighlights") as THREE.Group | null,
      support: { lat: 0, depth: 1, yawOff: 0, lean: 0, leanDir: 1 },
      flip: null,
    };
    if (f) {
      pallet.fromTrap = f.fromTrap;
      pallet.fromInbound = f.fromInbound;
      this.palletSeq = Math.max(this.palletSeq, f.id);
    }
    this.pallets.push(pallet);
    this.refreshStrapTags(pallet);
    // authority-spawned freight exists on every screen: broadcast
    // the full identity the moment it appears mid-shift
    if (this.running && this.syncAuthority && !f) {
      this.emitPallet(pallet, "staging");
    }
    return pallet;
  }

  private setupAi() {
    const mk = (
      name: string, color: number, look: CharacterLook,
      route: Array<[number, number]>, phase: number,
    ): AiDriver => {
      const rig = buildForklift(
        new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15 }),
        name === "MARCUS" ? "118" : "121", look,
      );
      rig.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = false;
      });
      rig.beaconLight.visible = false;
      const label = nameSprite(name, "#ffd27f");
      label.position.y = 2.85;
      rig.group.add(label);
      this.scene.add(rig.group);
      const palletProp = buildFreight(pick(["boxes", "crate", "totes"] as const), 1.2);
      this.scene.add(palletProp);
      const pts = route.map(([x, z]) => new THREE.Vector3(x, 0, z));
      const start = pts[phase % pts.length] ?? new THREE.Vector3();
      return {
        rig, name, route: pts, leg: (phase + 1) % pts.length,
        pos: start.clone(),
        // leg 4 = backing out of the trailer, nose still in
        heading: (phase + 1) % pts.length === 4 ? Math.PI : 0,
        speed: 0, pauseT: 0,
        palletProp, carryingLeg: true, claimDoor: 0,
        loadCooldown: rr(20, 40), honkCd: 0, tipT: 0, tipDir: 1,
        cruise: rr(2.1, 2.9),
      };
    };
    // Marcus and Sam work outbound doors (own doors, see assignDoors).
    // player. Routes run the
    // dock aisle, swing through staging, and back into their trailer.
    this.ais = [
      mk("MARCUS", 0xe85d04, {
        vest: 0xd7e021, skin: 0x6b4226, shirt: 0x23262b, pants: 0x2b3440,
        build: "normal", hat: "cap", hatColor: 0x17181a,
        hairColor: 0x14100e, hairStyle: "short",
        beardColor: 0x14100e, beardLength: 0.09,
        gloves: 0x2b2e33, shoes: 0x1c1d20,
      }, [
        [-24, 12], [-18, 16], [-12, 21.5], [-12, 30.5],
        [-12, 21.5], [-18, 15], [-24, 12],
      ], 0),
      mk("SAM", 0xe9e7e2, {
        vest: 0xff7a1a, skin: 0x8a5a3b, shirt: 0x2e4057, pants: 0x23262b,
        build: "heavy", hat: "cap", hatColor: 0x17181a,
        hairColor: 0x14100e, hairStyle: "short",
        beardColor: 0x14100e, beardLength: 0.18,
        gloves: 0x2b2e33, shoes: 0x1c1d20,
      }, [
        [24, 12], [18, 16], [12, 21.5], [12, 30.5],
        [12, 21.5], [18, 15], [24, 12],
      ], 3),
    ];
  }

  // ---------------------------------------------------------------- feedback
  private bark(kind: keyof typeof BARKS, force = false) {
    if (!this.osha && !force && [
      "forksHigh", "tiltFwd", "seatbelt", "noScan",
      "wrongDoor", "wrongLevel", "pedestrian", "collision",
      "forkHit", "flip", "tip", "overweight", "hazmat", "noLock",
      "lock", "rework", "sketchy", "incident", "onFoot",
    ].includes(kind)) return;
    // lines never stack or cut each other off: while a clip is
    // actually playing, new barks wait (subtitle = spoken line)
    if (this.voiceEl && !this.voiceEl.paused && !this.voiceEl.ended) return;
    if (!force && this.elapsed < this.barkCd) return;
    const lines = BARKS[kind];
    // never the same line twice in a row in a category
    let idx = Math.floor(rnd() * lines.length);
    if (lines.length > 1 && idx === this.lastBarkIdx.get(kind)) {
      idx = (idx + 1) % lines.length;
    }
    this.lastBarkIdx.set(kind, idx);
    const text = lines[idx] ?? lines[0] ?? "";
    // cooldown sized to the spoken line (~13 chars/sec + breath)
    this.barkCd = this.elapsed + Math.max(7, text.length / 13 + 1.5);
    const who = this.supIsDamien ? "Damien" : "Brendon";
    this.barkText = { text, id: Date.now() + Math.random(), who };
    this.lastBarkSync = {
      id: this.barkText.id, text, clip: `${kind}-${idx}`, who,
    };
    if (this.supState.mode === "patrol") this.supState.pointT = 2.2;
    // Damien says Brendon's lines when you play as Brendon
    // (David) — same clips, deeper voice in the App
    this.events.onBark(text, `${kind}-${idx}`, who);
    this.emitHud();
  }

  /** Brendon calls the doors at shift start (David): the RIGHT
   * receiving doors for tonight's random roll — inbound + trap on
   * the north side, outbound south, your own door named. Banner +
   * voice + radio, synced to the crew like any bark. */
  private announceDoors() {
    const inn = this.inboundDoors().sort((a, b) => a - b).join(" and ");
    const who = this.supIsDamien ? "DAMIEN" : "BRENDON";
    const mine = this.myDoor
      ? ` Your door's ${this.myDoor}, drop-off box out front.` : "";
    const party = this.partyHostler
      ? " Hostler fills the crew doors tonight — empty doors wait for a spotted van."
      : "";
    const lines = BARKS.start;
    const idx = Math.floor(rnd() * lines.length);
    // banner starts with the exact line the voice clip says, then
    // tonight's doors (the old voice named fixed doors that didn't
    // match the banner — David: voices all messed up)
    const text =
      `${who}: ${lines[idx] ?? ""} Receiving on Doors ${inn} tonight, trap's ${this.trapDoorNum()} — break 'em north, load 'em south.${mine}${party}`;
    this.barkCd = this.elapsed + Math.max(9, text.length / 13 + 1.5);
    this.barkText = {
      text, id: Date.now() + Math.random(),
      who: this.supIsDamien ? "Damien" : "Brendon",
    };
    this.lastBarkSync = {
      id: this.barkText.id, text, clip: `start-${idx}`,
      who: this.barkText.who,
    };
    if (this.supState.mode === "patrol") this.supState.pointT = 4;
    this.events.onBark(text, `start-${idx}`, this.barkText.who);
    this.events.onRadio?.(text);
    this.emitHud();
  }

  private showToast(text: string, bad: boolean) {
    if (bad && !this.osha) return;
    this.toast = { text, id: Date.now() + Math.random(), bad };
    this.emitHud();
  }

  private violate(kind: string, reason: string, points: number, barkKind?: keyof typeof BARKS) {
    if (!this.osha) return;
    const last = this.violationCd.get(kind) ?? -99;
    if (this.elapsed - last < 12) return;
    this.violationCd.set(kind, this.elapsed);
    this.violations += 1;
    this.penalize(points);
    this.score = Math.max(0, this.score - points * 4);
    this.showToast(`OSHA violation: ${reason} (−${points} safety)`, true);
    if (barkKind) this.bark(barkKind);
  }

  // ------------------------------------------------------------------- loop
  // Adaptive quality (Graphics: Auto): walk the ladder down/up
  // to hold smooth FPS on whatever GPU the player has. Effects
  // shed first (GTAO, then bloom), resolution after.
  private adaptQuality(rawDt: number) {
    if (this.softwareGL || this.graphicsMode !== "auto") return;
    if (this.paused) return;
    this.qualityT += Math.min(rawDt, 0.1);
    if (this.qualityT < 0.8) return;
    this.qualityT = 0;
    if (this.fpsEma < 50 &&
        this.qualityStep < QUALITY_STEPS.length - 1) {
      // drop hard when it's really struggling — one polite step
      // every 1.4s left whole shifts running at slideshow speed.
      // The menu may shed too (its render is cheaper than the
      // shift's, so a laggy menu means a worse shift), it just
      // never steps quality up.
      const drop = this.fpsEma < 26 ? 3 : this.fpsEma < 38 ? 2 : 1;
      this.qualityStep = Math.min(
        QUALITY_STEPS.length - 1, this.qualityStep + drop);
      this.qualityGoodWindows = 0;
    } else if (this.running && this.fpsEma > 59 &&
        this.qualityStep > 1) {
      // step back up only after three sustained-good windows, and
      // Auto tops out at step 1 — Ultra's GTAO is a manual pick,
      // so a quiet corner can't bounce the game into it mid-shift
      this.qualityGoodWindows++;
      if (this.qualityGoodWindows < 3) return;
      this.qualityGoodWindows = 0;
      this.qualityStep--;
    } else {
      this.qualityGoodWindows = 0;
      return;
    }
    this.applyQuality();
  }

  /** Keep the shadow camera centred on the action (you, your
   *  aircraft, or who you're spectating) instead of the dock
   *  origin — crisp contact shadows wherever the flying happens,
   *  snapped to a 1m grid so edges don't crawl. */
  private followShadow() {
    const key = this.keyLight;
    if (!key || this.softwareGL) return;
    const spec = this.spectateId
      ? this.remotes.get(this.spectateId) : undefined;
    const focus = spec?.activeGroup
      ? spec.activeGroup.position
      : this.droneMode
        ? this.dronePos
        : this.tmpV2.set(
          this.playerSpot().x, 0, this.playerSpot().z);
    const fx = Math.round(focus.x);
    const fz = Math.round(focus.z);
    if (Math.abs(fx - this.shadowFocus.x) < 1 &&
        Math.abs(fz - this.shadowFocus.z) < 1) return;
    this.shadowFocus.set(fx, 0, fz);
    key.position.set(fx - 38, 34, fz - 16);
    key.target.position.set(fx, 0, fz);
    key.target.updateMatrixWorld();
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const rawDt = (now - this.lastT) / 1000;
    // cap sim time at 1/30: at low FPS the old 0.05 cap ran three
    // full AI/physics substeps per frame, which made the next
    // frame later still — a death spiral. Slight slow-mo under
    // 30fps beats compounding lag.
    let dt = Math.min(1 / 30, rawDt);
    this.lastT = now;
    if (rawDt > 0.001 && rawDt < 0.5) {
      this.fpsEma += (1 / rawDt - this.fpsEma) * 0.08;
      this.fpsFrames += 1;
      this.fpsWindowT += rawDt;
      if (this.fpsWindowT >= 0.5) {
        this.fpsDisplay = Math.round(this.fpsFrames / this.fpsWindowT);
        this.fpsFrames = 0;
        this.fpsWindowT = 0;
      }
    }
    this.adaptQuality(rawDt);
    try {
      if (this.paused) {
        dt = 0;
        this.updateForkHighlights(); // glow never freezes on screen
      }
      const menuPerf = !this.running || this.paused;
      if (menuPerf !== this.perfMenu) {
        this.perfMenu = menuPerf;
        // menu: lower buffer ceiling, no GTAO. The shadow map is
        // never auto-updated: menu refreshes it at 4Hz below,
        // gameplay every other frame — a one-frame-old shadow is
        // invisible, re-rendering it every frame is not free.
        this.renderer.shadowMap.autoUpdate = false;
        this.renderer.shadowMap.needsUpdate = true;
        this.applyQuality();
      }
      if (menuPerf) {
        // one update per frame is plenty for the preview; no
        // physics substeps to keep stable out here
        if (dt > 0) this.update(Math.min(dt, 1 / 30));
        this.shadowT -= rawDt;
        if (this.shadowT <= 0) {
          this.shadowT = 0.25;
          this.renderer.shadowMap.needsUpdate = true;
        }
      } else {
        // fixed-ish substeps for stable steering/collision
        while (dt > 0) {
          const step = Math.min(dt, 1 / 60);
          this.update(step);
          dt -= step;
        }
        this.shadowFrame += 1;
        if (this.shadowFrame % 2 === 0) {
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
      // render every frame (the old 66ms menu throttle made the
      // preview a 15fps slideshow); software GL keeps the throttle
      // so audit VMs / ancient laptops stay responsive
      this.uprightBeerCans();
      this.followShadow();
      if (now - this.lastRenderT >= (this.softwareGL && menuPerf ? 66 : 0)) {
        this.lastRenderT = now;
        this.renderer.info.reset();
        this.updateMirrors();
        if (this.pipeline) this.pipeline.render(now / 1000);
        else this.renderer.render(this.scene, this.camera);
        this.lastDrawCalls = this.renderer.info.render.calls;
        this.lastTris = this.renderer.info.render.triangles;
      }
    } catch (err) {
      console.error(err);
    }
  };

  private inputAxis() {
    const k = this.keys;
    // WASD drives; arrow keys adjust the camera (see updateCamera)
    const drive =
      (k.has("w") ? 1 : 0) + (k.has("s") ? -1 : 0) + this.touch.drive;
    const steer =
      (k.has("d") ? 1 : 0) + (k.has("a") ? -1 : 0) + this.touch.steer;
    const fork =
      (k.has(this.binds.liftUp) ? 1 : 0) + (k.has(this.binds.liftDown) ? -1 : 0) +
      this.touch.fork;
    const tilt =
      (k.has(this.binds.tiltBack) ? 1 : 0) + (k.has(this.binds.tiltFwd) ? -1 : 0) +
      this.touch.tilt;
    const side =
      (k.has(this.binds.sideRight) ? 1 : 0) +
      (k.has(this.binds.sideLeft) ? -1 : 0) + this.touch.side;
    return {
      drive: THREE.MathUtils.clamp(drive, -1, 1),
      steer: THREE.MathUtils.clamp(steer, -1, 1),
      fork: THREE.MathUtils.clamp(fork, -1, 1),
      tilt: THREE.MathUtils.clamp(tilt, -1, 1),
      side: THREE.MathUtils.clamp(side, -1, 1),
    };
  }

  private forward(): THREE.Vector2 {
    return new THREE.Vector2(-Math.sin(this.heading), -Math.cos(this.heading));
  }

  /** Where the player actually is and how fast they're moving.
   *  In hostler mode this.mode/this.pos still describe the parked
   *  forklift at the lineup wall — right on Brendon's patrol line —
   *  while this.speed mirrors the semi, so NPC contact tests that
   *  read pos/speed directly kept "hitting" the supervisor from
   *  across the yard every time he walked past the empty lift
   *  (David: "driving the semi i keep hitting the supervisor").
   *  Every people-interaction test goes through here instead. */
  private playerSpot(): {
    x: number; z: number; speed: number;
    onFoot: boolean; inSemi: boolean;
  } {
    if (this.gameMode === "hostler") {
      return this.hostler.onFoot
        ? {
            x: this.footPos.x, z: this.footPos.z,
            speed: Math.abs(this.footSpeed),
            onFoot: true, inSemi: false,
          }
        : {
            x: this.hostler.x, z: this.hostler.z,
            speed: Math.abs(this.hostler.speed),
            onFoot: false, inSemi: true,
          };
    }
    return this.mode === "foot"
      ? {
          x: this.footPos.x, z: this.footPos.z,
          speed: Math.abs(this.footSpeed),
          onFoot: true, inSemi: false,
        }
      : {
          x: this.pos.x, z: this.pos.z,
          speed: Math.abs(this.speed),
          onFoot: false, inSemi: false,
        };
  }

  /** Closest distance from a person at (x, z) to whatever the
   *  player is driving: the semi's tractor circles plus the coupled
   *  van's body line, the forklift body/fork tips, or their feet.
   *  Fork tips count 0.9m farther than they are so a 1.45m body
   *  reach means tips only connect inside 0.55m, as before. */
  private playerContactDist(x: number, z: number): number {
    if (this.droneMode) return 999; // airborne: no contact
    const spot = this.playerSpot();
    if (spot.inSemi) {
      const h = this.hostler;
      let best = Infinity;
      for (const lz of [-3.4, 0, 2.9]) {
        best = Math.min(best, Math.hypot(
          h.x + Math.sin(h.heading) * lz - x,
          h.z + Math.cos(h.heading) * lz - z));
      }
      const t = h.coupled;
      if (t) {
        const a = this.trailerPoint(t, 0, -t.halfLen);
        const b = this.trailerPoint(t, 0, t.halfLen);
        const abx = b.x - a.x;
        const abz = b.z - a.z;
        const len2 = abx * abx + abz * abz;
        const tt = THREE.MathUtils.clamp(
          ((x - a.x) * abx + (z - a.z) * abz) / len2, 0, 1);
        best = Math.min(best, Math.hypot(
          x - (a.x + abx * tt), z - (a.z + abz * tt)));
      }
      return best;
    }
    if (!spot.onFoot) {
      const fwd = this.forward();
      return Math.min(
        Math.hypot(this.pos.x - x, this.pos.z - z),
        Math.hypot(
          this.pos.x + fwd.x * 1.9 - x,
          this.pos.z + fwd.y * 1.9 - z) + 0.9);
    }
    return Math.hypot(spot.x - x, spot.z - z);
  }

  /** Sky through the shift (David): ember dusk at clock-in, deep
   *  night mid-shift with the stars out, pale pre-dawn by cutoff.
   *  Fog, key/hemi light and exposure ride along; weather keeps
   *  its own fog/light when it is raining or snowing. */
  private updateSky() {
    const u = this.skyUniforms;
    if (!u) return;
    const p = this.running && !this.rcMode
      ? THREE.MathUtils.clamp(
          1 - this.timeLeft / this.shiftTotalSecs, 0, 1)
      : 0.12;
    // 0 dusk -> 0.55 deep night -> 1 pre-dawn
    const night = p < 0.55 ? p / 0.55 : 1 - (p - 0.55) / 0.45;
    const dawn = Math.max(0, (p - 0.72) / 0.28);
    const mix = (a: number, b: number, t: number) =>
      new THREE.Color(a).lerp(new THREE.Color(b), t);
    const top = u.top; const mid = u.mid;
    const horizon = u.horizon; const ground = u.ground;
    if (top) top.value.copy(mix(0x1b2340, 0x0a1026, night)
      .lerp(new THREE.Color(0x2c3a5e), dawn * 0.7));
    if (mid) mid.value.copy(mix(0x4a3a5e, 0x1c1832, night)
      .lerp(new THREE.Color(0x5e4a63), dawn * 0.7));
    if (horizon) horizon.value.copy(mix(0xd96a35, 0x3a2440, night)
      .lerp(new THREE.Color(0xe88a5a), dawn));
    if (ground) ground.value.copy(mix(0x241e2e, 0x12101e, night));
    if (this.starMat) {
      this.starMat.opacity = 0.3 + night * 0.65 - dawn * 0.45;
    }
    if (this.weatherMode === "clear") {
      const fog = this.scene.fog as THREE.Fog | null;
      if (fog) fog.color.copy(mix(0x2e2742, 0x16142a, night)
        .lerp(new THREE.Color(0x3d3350), dawn * 0.8));
      if (this.keyLight) {
        this.keyLight.intensity = 2.55 - night * 1.45 + dawn * 0.9;
        this.keyLight.color.copy(mix(0xffb37a, 0x9db4dd, night * 0.75)
          .lerp(new THREE.Color(0xffc49a), dawn));
      }
      if (this.hemiLight) {
        this.hemiLight.intensity = 0.85 - night * 0.3 + dawn * 0.2;
      }
      this.renderer.toneMappingExposure =
        1.08 - night * 0.08 + dawn * 0.04;
    }
  }

  private update(dt: number) {
    this.elapsed += dt;
    this.updateSky();
    this.updateRadioVolume();
    this.radioWatchdog(dt); // dead stream reconnects itself
    this.updateVoiceSpatial(); // Brendon's voice rides his character
    if (this.voiceEl && !this.voiceEl.paused) this.applyVoiceGains();
    this.updateForkHighlights(); // skid glow only on the lift
    for (const fan of this.warehouse.fans) fan.rotation.y += dt * 0.7;
    this.updateShutters(dt);
    // office doors swing open as Noah approaches on foot
    for (const doorPivot of this.warehouse.officeDoors) {
      const px = this.playerSpot().x;
      const pz = this.playerSpot().z;
      const near = this.playerSpot().onFoot &&
        Math.hypot(px - doorPivot.position.x, pz - doorPivot.position.z) < 2.1;
      const target = near ? -1.9 : 0;
      doorPivot.rotation.y += (target - doorPivot.rotation.y) * Math.min(1, dt * 7);
    }
    if (this.mode === "foot" && !this.officeVisited &&
        this.footPos.x > -42 && this.footPos.x < -28 &&
        this.footPos.z > 26.4 && this.footPos.z < 38) {
      this.officeVisited = true;
      this.showToast("Office — dispatch counter, time clock, break room. Jon and Chantelle offices are in back.", false);
    }
    if (this.running && this.countdown > 0) {
      // lineup countdown: clock held, nobody working yet — mount up.
      // Foot movement still allowed so you can get on your lift.
      this.countdown = Math.max(0, this.countdown - dt);
      if (this.mode === "foot" || this.hostler.onFoot) {
        if (this.gameMode === "hostler") this.updateFoot(dt);
        else this.updateFoot(dt);
      }
      this.updatePlayerVisuals(dt);
      this.updateCamera(dt);
      this.updateMarker(dt);
      this.hudT -= dt;
      if (this.hudT <= 0) { this.hudT = 0.1; this.emitHud(); }
      if (this.countdown === 0) {
        this.showToast("GO — shift clock's running. Move freight!", false);
        this.audio.horn();
      }
      return;
    }
    if (this.running && this.rcMode) {
      // RC mode: nobody home — no NPCs, no AI, no supervisor
    } else if (this.running && this.syncAuthority) {
      this.updateSupervisor(dt);
      this.updateBryant(dt);
      this.updateBrock(dt);
      this.updateChantelle(dt);
      this.updateJon(dt);
      this.updateAi(dt);
      this.updatePedestrian(dt);
      this.updateHonkScatter(dt);
    } else if (this.running) {
      // teammate-authority world: NPCs/AI/yard glide to synced state
      this.updateRemoteWorld(dt);
      this.updateJon(dt); // dance animates locally, outfit synced
      this.updateHonkScatter(dt);
    } else {
      // menu backdrop: ambient dock life at 30Hz with accumulated
      // dt — same motion, half the per-frame CPU, so menu taps and
      // scrolling stay responsive (David: menu screen very laggy)
      this.ambientAcc += dt;
      if (this.ambientAcc >= 1 / 30) {
        const adt = Math.min(this.ambientAcc, 0.1);
        this.ambientAcc = 0;
        this.updateSupervisor(adt);
        this.updateBryant(adt);
        this.updateBrock(adt);
        this.updateChantelle(adt);
        this.updateJon(adt);
        this.parkAiForMenu();
        this.updatePedestrian(adt);
        this.updateHonkScatter(adt);
      }
    }
    // landing gear cranks up/down over ~1.6s on every yard van
    for (const t of this.yardTrailers) {
      const target = t.gearDown ? 0 : 1;
      if (t.gearT !== target) {
        t.gearT = THREE.MathUtils.clamp(
          t.gearT + Math.sign(target - t.gearT) * dt / 1.6, 0, 1);
        this.syncTrailerVisual(t);
      }
    }
    this.updateDockLights(dt);
    this.updateWeather(dt);
    this.updateFx(dt);
    this.updateIdleLife();
    this.prevForkH = this.forkH;
    if (this.dust) {
      this.dust.rotation.y += dt * 0.004;
      this.dust.position.y = Math.sin(performance.now() / 4200) * 0.18;
    }
    // ambient dock life: distant clanks/beeps under the action
    if (this.running) {
      this.ambientT -= dt;
      if (this.ambientT <= 0) {
        this.ambientT = 6 + Math.random() * 9;
        this.audio.distantDock();
      }
    }
    // Brendon periodically rambles: unhinged supervisor talk
    // alternating with funny freight-dock sayings (ambient dock
    // shifts, normal bark cooldown applies)
    if (this.running && !this.rcMode && this.gameMode === "dock") {
      this.unhingedT -= dt;
      if (this.unhingedT <= 0) {
        this.unhingedT = 40 + rnd() * 30;
        this.ambientFlip = !this.ambientFlip;
        this.bark(this.ambientFlip ? "dockLife" : "unhinged");
      }
    }
    if (this.running) {
      // remotes update in RC too — co-op pilots fly the same dock
      this.updateRemotes(dt);
    }
    if (this.running && !this.rcMode) {
      if (this.syncAuthority) this.updateAiHostler(dt);
      this.updateRemoteYard(dt); // self-guards when we own the yard
      this.updateTraffic(dt); // road semis (owner simulates)
      this.updateRemoteTraffic(dt);
    }

    if (this.running && !this.rcMode) {
      this.timeLeft -= dt;
      for (const warnAt of [120, 60, 30]) {
        if (this.timeLeft <= warnAt && !this.timeWarned.has(warnAt)) {
          this.timeWarned.add(warnAt);
          this.bark("timeWarn", true);
        }
      }
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.endShift("time");
      }
    }
    if (this.running) {
      if (this.droneMode) {
        this.updateDrone(dt);
        this.updatePlayerVisuals(dt); // parked truck stays posed
      } else if (this.spectateId) {
        // spectating from the ground: truck/feet stay where they are
        this.speed = 0;
        this.updatePlayerVisuals(dt);
      } else if (this.gameMode === "hostler") {
        this.updateHostler(dt);
        this.speed = this.hostler.speed;
      } else if (this.mode === "foot") {
        this.updateFoot(dt);
        this.speed = 0;
        this.updatePlayerVisuals(dt);
        this.audio.setEngine(0.12, false);
      } else {
        this.updatePlayer(dt);
      }
      if (this.gameMode !== "hostler" && !this.rcMode &&
          !this.spectateId) {
        this.updateFreight(dt);
        this.updateAction(dt);
        this.updateCustomer(dt);
        this.updateFlipping(dt);
      }
    } else {
      // menu / end backdrop: gentle orbit, beacon flashing
      this.speed = 0;
      this.updatePlayerVisuals(dt);
      this.syncAircraftVisibility();
      this.poseAircraft(dt, false); // aircraft hovers by the lift
    }
    this.updateCamera(dt);
    this.updateMarker(dt);

    this.hudT -= dt;
    if (this.hudT <= 0) {
      // every emit re-renders the whole React tree; in the menu
      // nothing on screen needs 8 updates a second. Flying gets
      // 20Hz so the WARDOGS instruments move smoothly.
      this.hudT = this.droneMode ? 0.05 : this.running ? 0.12 : 0.5;
      this.emitHud();
    }
  }

  // ------------------------------------------------ fork / skid physics
  /**
   * Where the fork blades are relative to the nearest skid. The pallet is a
   * 2-way stringer skid: blades only enter through the ±Z faces, in the two
   * channels either side of the centre stringer, at channel height.
   */
  private forkEngagement(): {
    pallet: Pallet; depth: number; depthFrac: number; lat: number;
    cgRight: number; yawOff: number; bladesIn: number; heightOk: boolean;
    blocked: string | null; quality: "clean" | "sketchy" | "flip";
  } | null {
    if (this.carrying || this.mode !== "drive") return null;
    const fwd = this.forward();
    const right = new THREE.Vector2(Math.cos(this.heading), -Math.sin(this.heading));
    const tipC = new THREE.Vector2(
      this.pos.x + fwd.x * FORK_TIP, this.pos.z + fwd.y * FORK_TIP,
    );
    let best: ReturnType<Game["forkEngagement"]> = null;
    let bestD = Infinity;
    for (const p of this.pallets) {
      if (p.state !== "staging" && p.state !== "resting") continue;
      const pc = p.group.position;
      const distC = Math.hypot(pc.x - this.pos.x, pc.z - this.pos.z);
      if (distC > 7.2) continue;
      const th = p.group.rotation.y;
      const toLocal = (wx: number, wz: number) => {
        const rx = wx - pc.x;
        const rz = wz - pc.z;
        return {
          lx: rx * Math.cos(th) - rz * Math.sin(th),
          lz: rx * Math.sin(th) + rz * Math.cos(th),
        };
      };
      const tip = toLocal(tipC.x, tipC.y);
      const heel = toLocal(
        this.pos.x + fwd.x * FORK_HEEL, this.pos.z + fwd.y * FORK_HEEL,
      );
      // entry face: whichever ±Z face the truck is on
      const entrySign = heel.lz >= 0 ? 1 : -1;
      const depth = entrySign > 0
        ? PALLET_D / 2 - tip.lz
        : tip.lz + PALLET_D / 2;
      if (depth < -3.1) continue; // forks not approaching this skid yet
      const sideApproach = Math.abs(heel.lx) > PALLET_W / 2 + 0.25 &&
        Math.abs(heel.lz) < PALLET_D / 2;
      // blade tip positions in pallet local space
      let bladesIn = 0;
      let bladeBlocked = false;
      for (const sgn of [-1, 1]) {
        const off = FORK_OFFSET * sgn + this.sideShift;
        const bx = this.pos.x + fwd.x * FORK_TIP + right.x * off;
        const bz = this.pos.z + fwd.y * FORK_TIP + right.y * off;
        const bl = toLocal(bx, bz);
        const inChannel =
          (bl.lx > -0.4225 && bl.lx < -0.1075) || (bl.lx > 0.1075 && bl.lx < 0.4225);
        const overSkid = Math.abs(bl.lx) < PALLET_W / 2 + 0.04;
        if (inChannel) bladesIn += 1;
        else if (overSkid) bladeBlocked = true;
      }
      const relForkH = groundY(pc.x, pc.z) + this.forkH - pc.y;
      const heightOk = relForkH > -0.02 && relForkH < 0.075;
      let yawOff = th - this.heading;
      while (yawOff > Math.PI / 2) yawOff -= Math.PI;
      while (yawOff < -Math.PI / 2) yawOff += Math.PI;
      // CG + centre offset measured from the BLADE pair centreline,
      // side-shift included: centring the blades on the skid with
      // the shifter (truck off-centre, blades centred) is a square
      // pick. Measuring from the truck centreline judged it crooked
      // and leaned the load (David: straight in, called crooked).
      const cgRight =
        (pc.x - (this.pos.x + fwd.x * 1.685)) * right.x +
        (pc.z - (this.pos.z + fwd.y * 1.685)) * right.y -
        this.sideShift;
      const bladeTip = toLocal(
        tipC.x + right.x * this.sideShift,
        tipC.y + right.y * this.sideShift);
      const lat = bladeTip.lx;
      let blocked: string | null = null;
      if (depth > -0.06) {
        if (sideApproach) blocked = "side";
        else if (!heightOk) blocked = relForkH >= 0.075 ? "high" : "low";
        else if (bladeBlocked) blocked = "stringer";
        else if (Math.abs(yawOff) > 0.22) blocked = "angle";
        else if (depth > 1.1) blocked = "deep";
      }
      const depthFrac = THREE.MathUtils.clamp(depth / PALLET_D, 0, 1.15);
      const quality = assessPick({ bladesIn, depthFrac, lat, yawOff });
      // Prefer the skid the forks are actually lined up on at fork
      // height — e.g. deck freight above a floor pallet: nearest-centre
      // used to pick the floor skid and block the deck pick as "high".
      const score = (heightOk ? 0 : 6) + (blocked ? 2 : 0) +
        Math.abs(depth - 0.45) * 1.2 + distC * 0.15 +
        (bladesIn < 2 ? 0.8 : 0);
      if (score < bestD) {
        best = {
          pallet: p, depth, depthFrac, lat, cgRight, yawOff,
          bladesIn, heightOk, blocked, quality,
        };
        bestD = score;
      }
    }
    return best;
  }

  private startFlip(p: Pallet, axis: "roll" | "pitch", dir: number, fromHeight: number) {
    if (this.carrying === p) this.carrying = null;
    if (this.pending === p) this.pending = null;
    p.state = "flipping";
    this.stats.flips += 1;
    this.emitPallet(p, "flipping");
    p.flip = {
      axis, dir, ang: 0, vel: 0.6,
      vy: fromHeight > 0.3 ? 0 : 0,
      restAng: axis === "roll" ? 1.42 : 1.58,
      baseY: Math.min(p.group.position.y, groundY(p.group.position.x, p.group.position.z) + 0.55),
    };
    p.group.rotation.order = "YXZ";
    this.damage += Math.round(6 + p.weight / 700);
    this.audio.thud(true);
    this.audio.clank();
    this.violate("flip", "flipped a pallet — off-centre pick", 9, "flip");
    this.showToast("Pallet flipped! Freight wrecked — crew will clear it", true);
    this.emitHud();
  }

  private updateFlipping(dt: number) {
    for (const p of this.pallets) {
      if (p.state !== "flipping" || !p.flip) continue;
      const f = p.flip;
      // gravity torque grows as the load passes its balance point
      f.vel += (2.2 + Math.sin(Math.min(f.ang, Math.PI / 2)) * 6.5) * dt;
      f.ang += f.vel * dt;
      const gY = f.baseY;
      if (f.ang >= f.restAng) {
        f.ang = f.restAng;
        if (f.vel > 1.6) {
          f.vel = -f.vel * 0.22; // bounce off the floor
          this.audio.thud(true);
        } else {
          p.state = "wrecked";
          p.flip = null;
          this.emitPallet(p, "wrecked");
          this.scheduleRespawn(p);
          continue;
        }
      }
      if (f.axis === "roll") {
        p.group.rotation.z = -f.dir * f.ang;
        p.group.position.y = gY + 0.02 +
          Math.sin(Math.min(f.ang, Math.PI / 2)) * p.height * 0.32;
      } else {
        p.group.rotation.x = -f.ang;
        p.group.position.y = gY + 0.02 +
          Math.sin(Math.min(f.ang, Math.PI / 2)) * p.height * 0.3;
      }
    }
  }

  // ------------------------------------------------------------ on foot
  private updateFoot(dt: number) {
    if (this.releaseAnim && this.hostler.coupled) {
      // Reach under and pull the kingpin release (David): step to
      // the driver's side of the fifth wheel, bend, arm under the
      // apron, hand on the red handle, pull it out, jaws open.
      const ra = this.releaseAnim;
      ra.t += dt / 1.7;
      const k = Math.min(1, ra.t);
      const h = this.hostler;
      const rig = this.hostlerRig;
      const c = Math.cos(h.heading);
      const sn = Math.sin(h.heading);
      const local = (lx: number, lz: number) => ({
        x: h.x + lx * c + lz * sn, z: h.z - lx * sn + lz * c,
      });
      const stand = local(-1.3, SEMI.fifthWheelZ - 0.25);
      const handlePt = local(-0.64, SEMI.fifthWheelZ - 0.25);
      this.footPos.x += (stand.x - this.footPos.x) * Math.min(1, dt * 6);
      this.footPos.z += (stand.z - this.footPos.z) * Math.min(1, dt * 6);
      this.footPos.y = RAMP.yardY;
      this.footHeading = Math.atan2(
        -(handlePt.x - stand.x), -(handlePt.z - stand.z));
      this.footSpeed = 0;
      const w = this.walker;
      w.group.visible = true;
      w.group.position.copy(this.footPos);
      w.group.rotation.y = this.footHeading;
      const reach = k < 0.35 ? k / 0.35
        : k > 0.8 ? Math.max(0, 1 - (k - 0.8) / 0.2) : 1;
      const pull = k < 0.4 ? 0 : k > 0.75 ? 1 : (k - 0.4) / 0.35;
      animateWalk(w, 0, 0);
      w.torso.rotation.x = 0.58 * reach; // bend under the apron
      w.torso.position.y = 0.82 - 0.16 * reach;
      w.armR.rotation.x = 1.25 * reach; // arm forward under trailer
      w.armR.rotation.z = -0.25 * reach;
      w.elbowR.rotation.x = 0.2 + (1 - reach) * 0.5 + pull * 0.55;
      w.armL.rotation.x = -0.45 * reach;
      w.elbowL.rotation.x = 0.2 + reach * 0.7; // bracing hand
      w.kneeL.rotation.x = -0.05 - reach * 0.4; // crouch under apron
      w.kneeR.rotation.x = -0.05 - reach * 0.25;
      w.head.rotation.x = -0.3 * reach;
      // handle slides out toward his hand, jaws swing open
      rig.releaseHandle.position.x = -0.58 - pull * 0.34;
      for (const [nm, sd] of [["jawL", -1], ["jawR", 1]] as const) {
        const jaw = rig.fifthWheel.getObjectByName(nm);
        if (jaw) jaw.rotation.y = sd * (-0.06 - pull * 0.49);
      }
      if (k >= 0.72 && h.coupled) {
        this.audio.lockClunk();
        this.uncoupleHostler();
        this.showToast(
          "Release pulled — jaws open. Back in the cab and pull clear, slow.",
          false);
      }
      if (k >= 1) {
        this.releaseAnim = null;
        rig.releaseHandle.position.x = -0.58;
        animateWalk(w, 0, 0);
        w.torso.position.y = 0.82;
      }
      return;
    }
    const input = this.inputAxis();
    const wantRun = this.keys.has("shift");
    const carrying = this.carryingBoardFor !== null || this.carryingBarsFor !== null;
    const maxSpeed = carrying ? 1.3 : wantRun ? 2.75 : 1.6;
    // standard third-person (David): WASD moves relative to the
    // CAMERA, the character turns to face wherever he's walking,
    // and the camera follows behind him
    const cf = { x: -Math.sin(this.footCamYaw), z: -Math.cos(this.footCamYaw) };
    const cr = { x: Math.cos(this.footCamYaw), z: -Math.sin(this.footCamYaw) };
    const mx = cf.x * input.drive + cr.x * input.steer;
    const mz = cf.z * input.drive + cr.z * input.steer;
    const mLen = Math.hypot(mx, mz);
    const target = Math.min(1, mLen) * maxSpeed;
    this.footSpeed += THREE.MathUtils.clamp(
      target - this.footSpeed, -dt * 7, dt * 5,
    );
    if (mLen > 0.08) {
      const want = Math.atan2(-mx, -mz);
      let diff = want - this.footHeading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.footHeading += THREE.MathUtils.clamp(diff, -dt * 11, dt * 11);
    }
    if (this.footSpeed > 0.02 && mLen > 0.08) {
      this.footPos.x += (mx / mLen) * this.footSpeed * dt;
      this.footPos.z += (mz / mLen) * this.footSpeed * dt;
      this.footPhase += dt * this.footSpeed * 3.6;
    }
    // camera eases back in behind his facing while he walks
    // (unless the player just orbited it by hand)
    this.footCamDragT = Math.max(0, this.footCamDragT - dt);
    if (this.footSpeed > 0.35 && this.footCamDragT <= 0) {
      let diff = this.footHeading - this.footCamYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.footCamYaw += diff * Math.min(1, dt * 1.6);
    }
    this.collideFoot();
    this.footPos.y = groundY(this.footPos.x, this.footPos.z) +
      (this.trailerDoorAt(this.footPos.x, this.footPos.z) &&
       this.gameMode !== "hostler" ? 0.1 : 0);
    // Running on the dock: allowed, no bark (David: the warning
    // was annoying when just trying to move faster). Shift = run.
    // entering a trailer with no dock lock is a violation
    if (this.gameMode !== "hostler") {
      const door = this.trailerDoorAt(this.footPos.x, this.footPos.z);
      if (door && Math.abs(this.footPos.x - door.x) < 1.4 &&
          (this.footPos.z - doorWallZ(door)) * doorDir(door) > 0.4 &&
          !this.doorState.get(door.num)?.lock) {
        this.violate("footnolock", "entered trailer without dock lock", 8, "noLock");
      }
    }
    // visuals
    const w = this.walker;
    w.group.position.set(
      this.footPos.x,
      this.footPos.y + Math.abs(Math.sin(this.footPhase)) * 0.035,
      this.footPos.z,
    );
    w.group.rotation.y = this.footHeading;
    const walkAmt = Math.min(1, Math.abs(this.footSpeed) / 1.6);
    animateWalk(w, this.footPhase, walkAmt);
    if (!carrying && walkAmt < 0.3) {
      animateIdle(w, this.elapsed, 1, 1 - walkAmt / 0.3);
    }
    if (carrying) {
      w.armL.rotation.x = 2.75;
      w.armR.rotation.x = 2.75;
      w.elbowL.rotation.x = 0.35; w.elbowR.rotation.x = 0.35;
      const fx = -Math.sin(this.footHeading);
      const fz = -Math.cos(this.footHeading);
      this.carriedBoard.position.set(
        this.footPos.x + fx * 0.18, this.footPos.y + 1.86, this.footPos.z + fz * 0.18,
      );
      this.carriedBoard.rotation.y = this.footHeading;
      this.carriedBoard.rotation.x = 0.1;
      this.carriedBars.position.set(
        this.footPos.x + fx * 0.18, this.footPos.y + 1.58, this.footPos.z + fz * 0.18,
      );
      this.carriedBars.rotation.y = this.footHeading;
      this.carriedBars.rotation.x = 0.06;
    }
  }

  private collideFoot() {
    const r = 0.34;
    const p = this.footPos;
    if (this.gameMode === "hostler") {
      // David on foot in the yard: whole apron, building + office solid
      p.x = THREE.MathUtils.clamp(p.x, SITE.fenceW + 2, SITE.fenceE - 2);
      p.z = THREE.MathUtils.clamp(p.z, SITE.fenceN + 2, SITE.fenceS - 2);
      const solidBoxes = [
        { minX: -42, maxX: 70, minZ: -26, maxZ: 26 },
        { minX: -42, maxX: -28, minZ: 26, maxZ: 38 },
        // employee parking lot: semis don't cut through the cars
        { minX: -88, maxX: -58, minZ: 59.5, maxZ: 76.5 },
      ];
      // trailers spotted at the building doors are solid too —
      // no driving through a docked van (David). Hidden when the
      // door is empty/full, so spotting and pulling stay open.
      for (const door of this.warehouse.doors) {
        if (!door.trailerGroup.visible) continue;
        const wz = doorWallZ(door.def);
        const dir = doorDir(door.def);
        solidBoxes.push({
          minX: door.def.x - 1.5, maxX: door.def.x + 1.5,
          minZ: Math.min(wz, wz + dir * TRAILER.depth),
          maxZ: Math.max(wz, wz + dir * TRAILER.depth),
        });
      }
      for (const b of solidBoxes) {
        const cx = THREE.MathUtils.clamp(p.x, b.minX, b.maxX);
        const cz = THREE.MathUtils.clamp(p.z, b.minZ, b.maxZ);
        const dx = p.x - cx;
        const dz = p.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 0.0001) {
            const d = Math.sqrt(d2);
            p.x = cx + (dx / d) * r;
            p.z = cz + (dz / d) * r;
          } else {
            p.z = b.minZ - r; // inside the box: step back out north
          }
        }
      }
      // semi + yard trailers are solid on foot (was: walk straight
      // through the rig). Rect push-out in each vehicle's frame;
      // procedure spots (crank/nose/chocks/release) sit just
      // outside these rects, still inside their prompt radius.
      // Circle-vs-rect with rounded corners: he slides along the
      // rig instead of getting snapped around square corners, and
      // the rects hug the bodywork so the crank / nose / chock /
      // release spots are standable, not inside the collision
      // (David: walking around felt weird — the old square rect
      // shoved him out of every procedure spot).
      const rectPush = (
        cx: number, cz: number, heading: number,
        halfW: number, minLz: number, maxLz: number,
      ) => {
        const c = Math.cos(heading);
        const sn = Math.sin(heading);
        const dx = p.x - cx;
        const dz = p.z - cz;
        let lx = dx * c - dz * sn;
        let lz = dx * sn + dz * c;
        const qx = THREE.MathUtils.clamp(lx, -halfW, halfW);
        const qz = THREE.MathUtils.clamp(lz, minLz, maxLz);
        const ex = lx - qx;
        const ez = lz - qz;
        const d2 = ex * ex + ez * ez;
        if (d2 > 0.0001) {
          if (d2 >= r * r) return;
          const d = Math.sqrt(d2);
          lx = qx + (ex / d) * r;
          lz = qz + (ez / d) * r;
        } else {
          // centre inside the rect: out the nearest face, plus r
          const px = halfW - Math.abs(lx);
          const pz = Math.min(lz - minLz, maxLz - lz);
          if (px < pz) lx = Math.sign(lx || 1) * (halfW + r);
          else lz = (lz - minLz < maxLz - lz) ? minLz - r : maxLz + r;
        }
        p.x = cx + lx * c + lz * sn;
        p.z = cz - lx * sn + lz * c;
      };
      const h = this.hostler;
      rectPush(h.x, h.z, h.heading, 1.24, -4.55, 3.3);
      for (const t of this.yardTrailers) {
        if (!t.group.visible || t.spot === "offsite") continue;
        rectPush(t.x, t.z, t.heading, 1.3, -t.halfLen + 0.05, t.halfLen - 0.02);
      }
      return;
    }
    // office + employee parking southwest: walkable on foot (the lift
    // stays out — its south clamp never lets it through the door)
    const inOfficeZone = p.z > 25.4 && p.x > -70 && p.x < -26.5;
    if (inOfficeZone) {
      p.x = THREE.MathUtils.clamp(p.x, -68, -26.8);
      p.z = Math.min(p.z, 54.5);
    } else {
    // hall / ramp / yard bounds: the ramp wedge's cheeks are solid —
    // on the slope you stay between the curbs, beside it you stay off
    if (p.x < RAMP.xTop && p.x > RAMP.xBot) {
      if (p.z >= RAMP.zMin && p.z <= RAMP.zMax) {
        p.z = THREE.MathUtils.clamp(p.z, RAMP.zMin + 0.45, RAMP.zMax - 0.45);
      } else if (p.z > RAMP.zMax && p.z < RAMP.zMax + 0.45) {
        p.z = RAMP.zMax + 0.45;
      } else if (p.z < RAMP.zMin && p.z > RAMP.zMin - 0.45) {
        p.z = RAMP.zMin - 0.45;
      }
    }
    if (p.x <= RAMP.xBot) {
      p.x = Math.max(p.x, YARD.xMin);
      p.z = THREE.MathUtils.clamp(p.z, YARD.zMin, YARD.zMax);
    } else if (p.x < RAMP.xTop) {
      // outside, beside the ramp: the west wall stops you
      const inRampMouth = p.z > RAMP.zMin + 0.4 && p.z < RAMP.zMax - 0.4;
      if (!inRampMouth) p.x = Math.min(p.x, RAMP.xTop - 0.5);
    } else if (p.x < -HALL.halfW + 0.5) {
      const inRampMouth = p.z > RAMP.zMin + 0.4 && p.z < RAMP.zMax - 0.4;
      if (!inRampMouth) p.x = -HALL.halfW + 0.5;
    }
    p.x = Math.min(p.x, BUILDING.east - 0.6);
    // trailer entry on foot, either side: only through open doors
    for (const side of ["north", "south"] as const) {
      const wz = side === "south" ? HALL.south : HALL.north;
      const dir = side === "south" ? 1 : -1;
      const out = (p.z - wz) * dir; // >0 = beyond the wall (in trailer)
      if (out <= -0.5) continue;
      const door = OPEN_DOORS.find(
        (d) => d.side === side && Math.abs(p.x - d.x) < 1.45);
      const footBlocked = door && side === "south" &&
        this.partyHostler && this.partyHumanDoors.includes(door.num) &&
        (this.doorFill.get(door.num) ?? "filled") !== "filled";
      if (footBlocked) {
        p.z = wz - dir * 0.5;
      } else if (door && out > -0.2) {
        p.x = THREE.MathUtils.clamp(
          p.x, door.x - TRAILER.width / 2 + 0.32, door.x + TRAILER.width / 2 - 0.32,
        );
        const maxOut = TRAILER.depth - 0.6;
        if (out > maxOut) p.z = wz + dir * maxOut;
      } else {
        const nearOpen = OPEN_DOORS.some(
          (d) => d.side === side && Math.abs(p.x - d.x) < 1.1);
        if (!nearOpen) p.z = wz - dir * 0.5;
      }
    }
    }
    for (const c of this.warehouse.colliders) {
      const cx = THREE.MathUtils.clamp(p.x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(p.z, c.minZ, c.maxZ);
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        p.x = cx + (dx / d) * r;
        p.z = cz + (dz / d) * r;
      }
    }
    // staged freight + own truck + customer vehicle are solid
    for (const pal of this.pallets) {
      if (pal.state !== "staging" && pal.state !== "resting") continue;
      const dx = p.x - pal.group.position.x;
      const dz = p.z - pal.group.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.82 && d > 0.001) {
        p.x = pal.group.position.x + (dx / d) * 0.82;
        p.z = pal.group.position.z + (dz / d) * 0.82;
      }
    }
    const td = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    if (td < 1.05 && td > 0.001) {
      p.x = this.pos.x + ((p.x - this.pos.x) / td) * 1.05;
      p.z = this.pos.z + ((p.z - this.pos.z) / td) * 1.05;
    }
    if (this.customer) {
      const rect = this.customerRect();
      const cx = THREE.MathUtils.clamp(p.x, rect.minX, rect.maxX);
      const cz = THREE.MathUtils.clamp(p.z, rect.minZ, rect.maxZ);
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < r && d > 0.001) {
        p.x = cx + (dx / d) * r;
        p.z = cz + (dz / d) * r;
      }
    }
  }

  // ------------------------------------------------------------ customer
  private customerRect() {
    const c = this.customer;
    const z = c ? c.z : CUSTOMER_SPOT.z;
    return {
      minX: CUSTOMER_SPOT.x - 1.02, maxX: CUSTOMER_SPOT.x + 1.02,
      minZ: z - 3.65, maxZ: z + 2.62,
    };
  }

  private customerBedZone(): {
    cx: number; cz: number; halfW: number; halfD: number; floorY: number;
  } | null {
    if (!this.customer || this.customer.state !== "waiting") return null;
    const bed = this.customer.rig.bed;
    return {
      cx: CUSTOMER_SPOT.x, cz: this.customer.z + bed.cz,
      halfW: bed.halfW, halfD: bed.halfD,
      floorY: RAMP.yardY + bed.floorY,
    };
  }

  private spawnCustomer() {
    this.customerSeq += 1;
    const useTrailer = this.customerSeq % 2 === 0;
    const colors = [0x8c2f26, 0x2456a6, 0x37424e, 0xd8d5cd, 0x2e6b46];
    const color = pick(colors);
    const rig = useTrailer ? buildCarTrailer(color) : buildPickup(color);
    rig.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = false;
    });
    rig.group.position.set(CUSTOMER_SPOT.x, RAMP.yardY, 27);
    this.scene.add(rig.group);
    const look = {
      vest: pick([0x7a3b12, 0x2e4057, 0x595959, 0x2e6b46]),
      skin: pick([0xe0b08a, 0x8a5a3b, 0xc98e64, 0xf0c39c]),
      hat: pick(["cap", "none", "beanie"] as const),
      hatColor: pick([0x23262b, 0x7a1f1f, 0x2e4057]),
      shirt: pick([0x7a3b12, 0x2e4057, 0x595959, 0x8c2f26]),
      pants: pick([0x2e4057, 0x3a3a34, 0x23262b]),
      build: pick(["normal", "heavy", "skinny"] as const),
      hairColor: pick([0x14100e, 0x4a2c14, 0x8a6a40, 0x595959]),
      hairStyle: pick(["short", "long", "ponytail"] as const),
      beardColor: 0x3a2a1a,
      beardLength: pick([0, 0, 0.12, 0.22]),
      female: rnd() > 0.55,
      shoes: 0x2a2118,
    };
    const person = buildPerson(look);
    person.group.position.set(SAFE_ZONE.x, RAMP.yardY, SAFE_ZONE.z);
    person.group.visible = false;
    this.scene.add(person.group);
    this.customer = {
      rig, person, state: "arriving", z: 27, waitT: 0,
      loadedPallet: null, color, look,
    };
    // make sure their will-call pallet is on the dock somewhere
    const hasWillCall = this.pallets.some(
      (p) => p.dest === WILL_CALL && p.group.visible &&
        p.group.position.z > HALL.north &&
        (p.state === "staging" || p.state === "resting" || p.state === "carried"),
    );
    if (!hasWillCall) {
      const slot = pick(STAGING_SLOTS);
      this.spawnPallet(slot[0], slot[1], { forceWillCall: true });
    }
    this.showToast("Customer pulling up at will-call — their pallet is marked WILL CALL", false);
    this.audio.horn();
  }

  private updateCustomer(dt: number) {
    if (!this.customer) {
      if (this.syncAuthority && this.running && this.timeLeft > 120) {
        this.customerTimer -= dt;
        if (this.customerTimer <= 0) this.spawnCustomer();
      }
      return;
    }
    const c = this.customer;
    const playerNear = Math.hypot(
      this.pos.x - CUSTOMER_SPOT.x, this.pos.z - c.z,
    ) < 5 && this.mode === "drive";
    if (c.state === "arriving") {
      const dz = CUSTOMER_SPOT.z - c.z;
      const speed = playerNear ? 0 : Math.min(3.4, Math.abs(dz) * 0.55 + 0.25);
      c.z -= speed * dt;
      if (Math.abs(dz) < 0.08) {
        c.z = CUSTOMER_SPOT.z;
        c.state = "waiting";
        c.person.group.visible = true;
        if (this.syncAuthority) this.showToast(
          c.rig.kind === "pickup"
            ? "Customer's waiting in the safe zone — REVERSE down the ramp with their freight, then load the truck bed from the rear"
            : "Customer's waiting in the safe zone — REVERSE down the ramp with their freight, then load the trailer from the rear",
          false,
        );
      }
    } else if (c.state === "waiting") {
      c.waitT += dt;
      c.person.armR.rotation.x = 2.6 + Math.sin(this.elapsed * 5) * 0.45; // waving
      c.person.elbowR.rotation.x = 0.35 + Math.abs(Math.sin(this.elapsed * 5)) * 0.5;
      c.person.group.rotation.y = Math.atan2(
        -(this.pos.x - SAFE_ZONE.x), -(this.pos.z - SAFE_ZONE.z),
      );
      if (this.syncAuthority && c.waitT > 260) {
        c.state = "leaving";
        c.person.group.visible = false;
        this.showToast("Customer gave up waiting and left", true);
        this.score = Math.max(0, this.score - 40);
      }
    } else if (c.state === "loaded") {
      c.waitT += dt;
      c.person.armR.rotation.x = 0;
      if (this.syncAuthority && c.waitT > 3.2) {
        c.state = "leaving";
        c.person.group.visible = false;
        this.showToast("Customer strapped down and rolling out", false);
      }
    } else if (c.state === "leaving") {
      if (!playerNear) c.z -= 3.6 * dt;
      if (c.loadedPallet) {
        c.loadedPallet.group.position.z =
          c.z + c.rig.bed.cz;
      }
      if (c.z < -17) {
        this.scene.remove(c.rig.group);
        this.scene.remove(c.person.group);
        if (c.loadedPallet) {
          this.scene.remove(c.loadedPallet.group);
          this.pallets = this.pallets.filter((q) => q !== c.loadedPallet);
        }
        this.customer = null;
        this.customerTimer = rr(260, 380); // rare: minutes between calls
        return;
      }
    }
    c.rig.group.position.set(CUSTOMER_SPOT.x, RAMP.yardY, c.z);
    for (const w of c.rig.wheels) {
      if (c.state === "arriving" || c.state === "leaving") w.rotation.x -= dt * 6;
    }
  }

  private updatePlayer(dt: number) {
    const input = this.inputAxis();
    const loadFactor = this.carrying
      ? THREE.MathUtils.clamp(this.carrying.weight / CAPACITY_LB, 0.1, 1.35)
      : 0;
    // governed at 8 mph, a touch less with a heavy load on the forks.
    // Simulator inching: in the precision focus view the last stretch
    // into the skid creeps — you feather it in, not ram it.
    // admin troll lift: governor deleted (~24 mph), still creeps
    // for precision picks so freight work stays possible
    let maxFwd = this.fancy
      ? 24 / 2.237 - loadFactor * 0.5
      : MAX_MPH / 2.237 - loadFactor * 0.3;
    const creeping = this.autoFpActive && !this.carrying;
    if (creeping) {
      // feather tiers: the closer the blades, the slower she creeps
      const engC = this.forkEngagement();
      if (engC && engC.depth > -0.35) maxFwd = Math.min(maxFwd, 0.42);
      else if (engC && engC.depth > -0.9) maxFwd = Math.min(maxFwd, 0.68);
      else if (engC && engC.depth > -1.8) maxFwd = Math.min(maxFwd, 1.15);
      else if (engC) maxFwd = Math.min(maxFwd, 1.7);
    }
    const maxRev = this.fancy ? 4.6 : 2.3;
    // SHIFT (or the touch DRIFT button) on the admin lift: breaks
    // the rear loose and boosts — flames, trails, sideways
    const boostHeld = this.fancy && input.fork === 0 &&
      (this.keys.has("shift") || this.touch.drift > 0);
    this.drifting = boostHeld && Math.abs(this.speed) > 1.2 &&
      Math.abs(input.steer) > 0.15;

    const prevSpeed = this.speed;
    if (input.drive > 0) {
      // torque taper: strong off the line, easing as she nears
      // governed speed — feathering the pedal actually means
      // something, and a heavy load pulls noticeably slower
      const taper = THREE.MathUtils.clamp(
        1 - Math.max(0, this.speed) / (maxFwd * 1.25), 0.35, 1);
      const accel = (this.speed < -0.1 ? (this.fancy ? 7 : 4.2)
        : creeping ? 1.15
        : this.fancy
          ? (5.2 - loadFactor * 1.2) * (boostHeld ? 1.7 : 1)
          : (2.5 - loadFactor * 0.9) * taper) * input.drive;
      this.speed += accel * dt;
    } else if (input.drive < 0) {
      const accel = (this.speed > 0.1 ? (this.fancy ? 8 : 4.6)
        : this.fancy ? 3.6 - loadFactor * 0.8
        : 2.0 - loadFactor * 0.6) * input.drive;
      this.speed += accel * dt;
    } else {
      // lift off in the focus view and she stops right there
      const decel = (creeping ? 2.6 : this.fancy ? 0.7 : 1.1) * dt;
      this.speed = Math.abs(this.speed) <= decel ? 0 : this.speed - Math.sign(this.speed) * decel;
    }
    this.speed = THREE.MathUtils.clamp(this.speed, -maxRev, maxFwd);
    const decelRate = dt > 0 ? (prevSpeed - this.speed) / dt : 0;

    // rear-wheel steering like a real counterbalance truck (David):
    // the steer axle cranks to almost a complete 90 degrees at creep
    // so she pivots inside her own length, calming down as travel
    // speed builds so she doesn't swap ends at 8 mph
    const steerScale = (this.fancy ? 1.7 : 1.45) /
      (1 + Math.abs(this.speed) * (this.fancy ? 0.34 : 0.55));
    // soft centre: small inputs trim the line, full lock needs a
    // deliberate crank — easy to drive straight, skill to place her
    const steerExpo = Math.sign(input.steer) *
      Math.pow(Math.abs(input.steer), 1.35);
    const targetSteer = steerExpo *
      Math.max(this.fancy ? 0.55 : 0.38, steerScale);
    const steerRate = (this.fancy ? 10 : 7.5) * dt;
    this.steer += THREE.MathUtils.clamp(targetSteer - this.steer, -steerRate, steerRate);
    let yawRate = 0;
    if (Math.abs(this.speed) > 0.02) {
      const wheelbase = 1.46;
      yawRate = THREE.MathUtils.clamp(
        (this.speed / wheelbase) * Math.tan(-this.steer) *
          (this.drifting ? 1.45 : 1),
        this.fancy ? -3.4 : -2.1, this.fancy ? 3.4 : 2.1);
      this.heading += yawRate * dt;
      const lat = Math.abs(this.speed * yawRate);
      // governed at 8 mph: low travel-height carry does not tip.
      // Risk only builds carrying way too high. The admin lift
      // simply refuses to tip — troll physics.
      const highFactor = this.forkH > 1.05
        ? (this.forkH - 1.05) * 1.5 : 0.03;
      this.tipRisk = this.fancy ? 0 : THREE.MathUtils.clamp(
        (lat * highFactor * (0.6 + loadFactor)) / 2.2, 0, 1.4,
      );
      if (this.tipRisk > 0.78 && this.carrying) {
        this.bark("tip");
        this.tipT += dt;
        if (this.tipRisk > 1.12 && this.tipT > 0.55) {
          this.tipOver();
          return;
        }
      } else {
        this.tipT = Math.max(0, this.tipT - dt * 2);
      }
    } else {
      this.tipRisk = Math.max(0, this.tipRisk - dt * 2);
    }

    const fwd = this.forward();
    if (this.fancy) {
      // drift model: velocity is a world vector split into forward
      // + lateral parts. Grip bleeds the lateral part off fast
      // normally, slowly while SHIFT is held — so the truck keeps
      // sliding sideways through the turn instead of following
      // its nose. Heading already turned above; recomposing with
      // the new axes is what makes the slide happen.
      const right = new THREE.Vector2(
        Math.cos(this.heading), -Math.sin(this.heading));
      let latVel = this.vel.x * right.x + this.vel.y * right.y;
      const grip = this.drifting ? 1.35 : boostHeld ? 2.6 : 7.5;
      latVel *= Math.exp(-grip * dt);
      // counter-steer catches the slide
      if (this.drifting && Math.sign(input.steer) ===
          Math.sign(latVel) && Math.abs(latVel) > 0.4) {
        latVel *= Math.exp(-2.2 * dt);
      }
      this.vel.set(
        fwd.x * this.speed + right.x * latVel,
        fwd.y * this.speed + right.y * latVel,
      );
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.y * dt;
    } else {
      this.vel.set(fwd.x * this.speed, fwd.y * this.speed);
      this.pos.x += fwd.x * this.speed * dt;
      this.pos.z += fwd.y * this.speed * dt;
    }
    // Customer drop-offs REVERSE down the ramp, load uphill (David):
    // carrying will-call freight forks-first (downhill) stops at the
    // ramp mouth — turn around and back down. Backing back UP the
    // ramp to get out of it stays allowed.
    this.rampWarnCd = Math.max(0, this.rampWarnCd - dt);
    if (this.carrying?.dest === WILL_CALL &&
        this.pos.z > RAMP.zMin + 0.4 && this.pos.z < RAMP.zMax - 0.4 &&
        this.pos.x < RAMP.xTop + 1.5 && this.pos.x > RAMP.xBot - 1 &&
        fwd.x < -0.25 && this.speed > 0.05) {
      // hold at the mouth; deeper in (somehow), just stop — the
      // player backs back up and turns around
      if (this.pos.x > RAMP.xTop - 1.2) {
        this.pos.x = Math.max(this.pos.x, RAMP.xTop + 1.5);
      }
      this.speed = 0;
      if (this.rampWarnCd <= 0) {
        this.rampWarnCd = 4;
        this.audio.clank();
        this.showToast(
          "STOP — customer freight reverses down the ramp, load uphill. Turn around here and back down",
          true);
      }
    }
    const preCollideSpeed = this.speed;
    this.collide(dt);
    if (this.fancy && preCollideSpeed !== 0 &&
        Math.abs(this.speed) < Math.abs(preCollideSpeed)) {
      // wall/freight ate some speed — the slide dies with it
      const k = Math.abs(this.speed / preCollideSpeed);
      this.vel.multiplyScalar(Math.max(k, 0.15));
    }

    // hydraulics: lift slower under load, tilt limited. Forks lower right
    // to the floor so the blades can slide into a skid's openings; tilted
    // forward, the tips scrape the floor and hold the heel up a touch.
    // mouse wheel hydraulics drain at a fine-control rate
    // SHIFT held = fast hydraulics (David): forks travel ~2.6x,
    // tilt + side-shift ~1.8x. Release Shift for feather control.
    const fastHyd = this.keys.has("shift") || this.touch.drift > 0;
    const tiltStep = THREE.MathUtils.clamp(this.pendingTilt, -0.28 * dt, 0.28 * dt);
    this.pendingTilt -= tiltStep;
    this.tilt = THREE.MathUtils.clamp(
      this.tilt + input.tilt * 0.22 * (fastHyd ? 1.8 : 1) * dt + tiltStep,
      -0.09, 0.19,
    );
    if (this.tilt <= -0.09 || this.tilt >= 0.19) this.pendingTilt = 0;
    const tipDrop = this.tilt < 0 ? Math.sin(-this.tilt) * 1.27 : 0;
    // Feathered hydraulics (David: smaller increments, smoother
    // pickups and place-downs). Fork velocity ramps instead of
    // snapping to full speed, so a tap inches a few millimetres and
    // a hold eases up to travel rate. Near the floor / lining up on
    // a skid the cap drops to a creep; stopped with a load on (deck
    // or board placement) it stays gentle; only mid-air travel with
    // room to spare gets the full rate.
    const precision = creeping || this.forkH < 0.28 ||
      (this.carrying !== null && this.forkH < 0.55);
    const placing = this.carrying !== null && Math.abs(this.speed) < 0.2;
    const baseLift = input.fork > 0
      ? precision ? 0.16 : placing ? 0.3 : 0.48 - loadFactor * 0.14
      : precision ? 0.14 : placing ? 0.22 : 0.44;
    const maxLift = fastHyd ? baseLift * 2.6 : baseLift;
    const targetVel = input.fork * maxLift;
    // ease in slowly, stop promptly but without a jerk;
    // fast hydraulics spool up quicker too
    const accel = input.fork !== 0 ? (fastHyd ? 2.6 : 0.9) : 2.4;
    this.forkVel += THREE.MathUtils.clamp(
      targetVel - this.forkVel, -accel * dt, accel * dt);
    if (input.fork === 0 && Math.abs(this.forkVel) < 0.004) {
      this.forkVel = 0;
    }
    const forkStep = THREE.MathUtils.clamp(this.pendingFork, -0.2 * dt, 0.2 * dt);
    this.pendingFork -= forkStep;
    this.forkH = THREE.MathUtils.clamp(
      this.forkH + this.forkVel * dt + forkStep,
      FORK_MIN_H + tipDrop, 3.05,
    );
    if (this.forkH <= FORK_MIN_H + tipDrop + 0.001 || this.forkH >= 3.049) {
      this.pendingFork = 0;
      this.forkVel = 0;
    }
    // side shifter: carriage + both forks slide left/right together.
    // Works empty and loaded for lining up / placing tight; with the
    // blades buried it shoves the skid sideways into place.
    if (input.side !== 0) {
      const before = this.sideShift;
      this.sideShift = THREE.MathUtils.clamp(
        this.sideShift + input.side * dt * (this.carrying ? 0.06 : 0.125) * (fastHyd ? 1.8 : 1),
        -SIDE_SHIFT_MAX, SIDE_SHIFT_MAX,
      );
      const delta = this.sideShift - before;
      if (delta !== 0 && !this.carrying) {
        const engNow = this.forkEngagement();
        if (engNow && engNow.depth > 0.12 && engNow.blocked !== "side") {
          const rightV = new THREE.Vector2(
            Math.cos(this.heading), -Math.sin(this.heading));
          const gp = engNow.pallet.group.position;
          gp.x += rightV.x * delta * 0.85;
          gp.z += rightV.y * delta * 0.85;
          this.emitPallet(engNow.pallet, engNow.pallet.state);
        }
      }
    }
    if (this.elapsed > this.mouseForkDirT) this.mouseForkDir = 0;
    // gentle channel-height assist while lining up: within 3.5cm of
    // the opening height and hands off the hydraulics, blades settle
    // level with the channels instead of scraping the stringer
    if (creeping && input.fork === 0 && this.pendingFork === 0) {
      const engM = this.forkEngagement();
      if (engM && engM.depth > -2.2 && engM.blocked !== "side") {
        const channelH = engM.pallet.group.position.y -
          groundY(this.pos.x, this.pos.z) + 0.045;
        const off = channelH - this.forkH;
        if (Math.abs(off) > 0.004 && Math.abs(off) < 0.035) {
          this.forkH = Math.max(FORK_MIN_H + tipDrop,
            this.forkH + off * Math.min(1, dt * 5));
        }
      }
    }

    // fork-fit glide (David: forks fit properly into the skids):
    // creeping in with both blades in the channels, the truck eases
    // itself centred + square so blades slide home instead of
    // scraping stringers. Only when already close — lining up is
    // still the operator's job.
    if (creeping && this.speed > 0.04) {
      const engG = this.forkEngagement();
      if (engG && engG.bladesIn === 2 && engG.heightOk &&
          engG.depth > -0.45 && engG.depth < 0.7 &&
          Math.abs(engG.lat) < 0.1 && Math.abs(engG.yawOff) < 0.14) {
        const th = engG.pallet.group.rotation.y;
        const lx = Math.cos(th);
        const lz = -Math.sin(th);
        const k = engG.lat * Math.min(1, dt * 2.4);
        this.pos.x -= lx * k;
        this.pos.z -= lz * k;
        this.heading += engG.yawOff * Math.min(1, dt * 1.7);
      }
    }

    // ---- pick: blades must be inside the skid, then lift takes the weight
    const eng = this.forkEngagement();
    if (eng && eng.depth > 0.16 && (input.fork > 0 || this.mouseForkDir > 0) &&
        eng.blocked !== "stringer" && eng.blocked !== "side" &&
        eng.blocked !== "angle" && eng.blocked !== "high" &&
        eng.blocked !== "low") {
      const p = eng.pallet;
      const relForkH = groundY(p.group.position.x, p.group.position.z) +
        this.forkH - p.group.position.y;
      if (relForkH >= 0.008 && relForkH < 0.1) {
        if (p.strapped) {
          if (this.forkHitCd <= 0) {
            this.forkHitCd = 3.2;
            this.bark("hazmat", true);
            this.showToast(
              "That hazmat is strapped to the rails — get off and unstrap it first",
              true,
            );
          }
        } else if (this.claimCheck && !this.claimCheck(`p${p.id}`)) {
          if (this.forkHitCd <= 0) {
            this.forkHitCd = 3.2;
            this.showToast("A teammate already claimed that pallet — grab another one", true);
          }
        } else if (eng.depthFrac < 0.3) {
          // tips only under the edge: the skid rocks and nudges, it
          // does not fall — drive in deeper before lifting
          if (this.nudgeCd <= 0) {
            this.nudgeCd = 2.4;
            this.showToast(
              "Fork tips only — skid rocked, not falling. Drive in deeper, then lift",
              true,
            );
            this.audio.clank();
          }
          const f2 = this.forward();
          p.group.position.x += f2.x * 0.03;
          p.group.position.z += f2.y * 0.03;
        } else {
          this.carrying = p;
          p.state = "carried";
          this.emitPallet(p, "carried");
          if ((p.fromInbound !== null || p.fromTrap) && !p.countedUnload) {
            p.countedUnload = true;
            this.unloaded += 1;
            this.score += 20;
            this.showToast(
              p.fromInbound !== null
                ? `Inbound pallet out of Door ${p.fromInbound} +20 — scan it, then sort it`
                : "Trap pallet out +20 — scan it, then sort it",
              false,
            );
          }
          p.group.rotation.order = "YXZ";
          const leanZ = pickLean(eng.cgRight, eng.bladesIn);
          const pitchX = eng.depthFrac < 0.78
            ? -(0.78 - eng.depthFrac) * 0.22 : 0;
          p.support = {
            lat: eng.cgRight, depth: eng.depthFrac,
            // a clean pick settles square on the blades as it lifts
            // (the skid rotates the last few degrees into the
            // backrest); a crooked one keeps its angle
            yawOff: eng.quality === "clean" ? eng.yawOff * 0.3 : eng.yawOff,
            lean: leanZ, leanDir: pitchX,
          };
          this.pickSideShift = this.sideShift;
          this.loadShift = eng.quality === "flip" ? 0.58
            : eng.quality === "sketchy" ? 0.32 : 0;
          this.audio.clank();
          if (eng.quality === "flip") {
            this.bark("sketchy");
            this.showToast(
              eng.bladesIn < 2
                ? "One-blade pick — it's hanging crooked. Set it down NOW and square up"
                : "Bad pick — load leaning hard. Set it down and re-pick square",
              true,
            );
          } else if (eng.quality === "sketchy") {
            this.bark("sketchy");
            this.showToast(
              eng.depthFrac < 0.78
                ? "Shallow pick — not deep enough on the blades. Set it down and drive in deeper"
                : "Crooked pick — load is leaning. Square up or it'll dump",
              true,
            );
          } else if (eng.depthFrac > 0.9 && Math.abs(eng.lat) < 0.05) {
            this.score += 5;
            this.showToast(
              p.kind === "long"
                ? "Long load on crosswise — forked from the side, turn slow +5"
                : "Clean pick — both forks home +5",
              false,
            );
          }
          if (p.overweight && !p.scanned) {
            this.showToast("That load is squatting the tires…", true);
          }
          this.emitHud();
        }
      }
    }

    // ---- carried pallet rides the forks, leaning if the pick was crooked
    if (this.carrying) {
      const p = this.carrying;
      const sup = p.support;
      // instability builds with speed, turning, braking, height, forward tilt
      const latAccel = Math.abs(this.speed * yawRate);
      let stress = 0;
      // proper pick at travel height: no slide/tip at governor speed.
      // Only a bad pick (lean/off-centre/shallow) or carrying way
      // too high builds instability.
      stress += Math.max(0, Math.abs(sup.lean) - 0.07) *
        Math.abs(this.speed) * 0.55;
      if (this.forkH > 1.05 || Math.abs(sup.lat) > 0.13) {
        stress += latAccel * (0.05 + Math.abs(sup.lat) * 0.9) *
          (this.forkH > 1.05 ? 1 : 0.35);
      }
      if (decelRate > 2.2 && sup.depth < 0.8) stress += (decelRate - 2.2) * 0.14;
      if (this.forkH > 1.6 && Math.abs(this.speed) > 1.4) stress += 0.12;
      if (this.tilt < -0.02 && this.forkH > 0.85 &&
          Math.abs(this.speed) > 1) stress += 0.16;
      if (p.kind === "long") {
        // long skinny load: swings wide, hates fast turns
        stress += latAccel * 0.22;
      }
      // load side-shifted off-centre builds stress at speed
      if (Math.abs(this.sideShift) > 0.07 && Math.abs(this.speed) > 0.8) {
        stress += (Math.abs(this.sideShift) - 0.07) * Math.abs(this.speed) * 0.7;
      }
      // admin lift: freight is strapped by pure confidence
      if (this.fancy) stress *= 0.3;
      const settle = Math.abs(this.speed) < 0.5 && this.forkH < 0.45 && this.tilt > 0.03;
      this.loadShift = THREE.MathUtils.clamp(
        this.loadShift + (settle ? -dt * 0.25 : stress * dt), 0, 1.2,
      );
      if (this.loadShift >= 1) {
        const dir = Math.sign(sup.lat) || (yawRate > 0 ? -1 : 1);
        this.startFlip(p, "roll", dir, this.forkH);
      } else {
        const right = new THREE.Vector2(Math.cos(this.heading), -Math.sin(this.heading));
        const centerDist = Math.min(2.3, 2.755 - sup.depth * PALLET_D);
        const slide = this.loadShift * 0.14 * (Math.sign(sup.lat) || 1);
        const shiftDelta = this.sideShift - this.pickSideShift;
        const palX = this.pos.x + fwd.x * centerDist +
          right.x * (sup.lat + slide + shiftDelta);
        const palZ = this.pos.z + fwd.y * centerDist +
          right.y * (sup.lat + slide + shiftDelta);
        p.group.position.set(
          palX,
          groundY(palX, palZ) + this.forkH + CARRIED_Y_OFF,
          palZ,
        );
        const sway = Math.sin(this.elapsed * 7) * 0.012 * this.loadShift;
        p.group.rotation.set(
          sup.leanDir + this.tilt * 0.85 - this.loadShift * 0.05 +
            this.slopePitch(this.pos.x, this.pos.z, this.heading),
          this.heading + sup.yawOff,
          sup.lean * (1 + this.loadShift * 1.6) + sway,
        );
        // set-down: lowering onto floor, deck or customer bed
        if (input.fork < 0 || this.mouseForkDir < 0) {
          const restY = this.restHeightFor(p);
          if (groundY(p.group.position.x, p.group.position.z) + this.forkH + CARRIED_Y_OFF <= restY + 0.015) {
            if (this.loadShift > 0.88 && Math.abs(sup.lean) > 0.16) {
              this.startFlip(p, "roll", Math.sign(sup.lat) || 1, 0.15);
            } else {
              this.setDown(p, restY);
            }
          }
        }
      }
    }

    // leaving hazmat unstrapped in a trailer costs safety
    for (const q of this.pallets) {
      if (q.needsStrap && !q.strapWarned &&
          Math.hypot(q.group.position.x - this.pos.x,
            q.group.position.z - this.pos.z) > 9) {
        q.strapWarned = true;
        this.penalize(8);
        this.violations += 1;
        this.bark("hazmat", true);
        this.showToast("⚠ You left hazmat unstrapped in the trailer (−8 safety)", true);
      }
    }
    // pending load completes once the truck backs clear
    if (this.pending) {
      const d = Math.hypot(
        this.pending.group.position.x - this.pos.x,
        this.pending.group.position.z - this.pos.z,
      );
      if (d > 3.1) this.completePending();
    }

    this.oshaChecks(dt, input);
    this.updatePlayerVisuals(dt);

    this.audio.setEngine(
      Math.abs(this.speed) / 3.6 + (input.drive !== 0 ? 0.25 : 0),
      input.fork !== 0 || input.tilt !== 0,
    );
    if (this.speed < -0.35) {
      this.reverseBeepT -= dt;
      if (this.reverseBeepT <= 0) {
        this.reverseBeepT = 0.85;
        this.audio.reverseBeep();
      }
    }
    if (Math.abs(this.speed) < 0.1 && input.drive === 0) {
      this.idleT += dt;
      if (this.idleT > 26) {
        this.idleT = 0;
        this.bark("idle");
      }
    } else {
      this.idleT = 0;
    }
  }

  private restHeightFor(p: Pallet): number {
    const px = p.group.position.x;
    const pz = p.group.position.z;
    const forkWorldY = groundY(this.pos.x, this.pos.z) + this.forkH;
    // customer truck bed / utility trailer
    const bed = this.customerBedZone();
    if (bed && Math.abs(px - bed.cx) < bed.halfW + 0.55 &&
        Math.abs(pz - bed.cz) < bed.halfD + 0.55 && forkWorldY > bed.floorY - 0.5) {
      return bed.floorY;
    }
    // double-stack: flat/stable skid onto a resting flat/box/crate
    // skid (never onto barrels/tires/machinery, barrels never on top)
    if ((p.kind === "flat" || (p.kind === "boxes" && p.height < 1.25)) &&
        !p.hazmat) {
      const support = this.pallets.find((q) =>
        q !== p && (q.state === "resting" || q.state === "staging" ||
          q.state === "loaded") &&
        (q.kind === "flat" || q.kind === "boxes" || q.kind === "crate") &&
        Math.abs(q.group.position.x - px) < 0.5 &&
        Math.abs(q.group.position.z - pz) < 0.5 &&
        forkWorldY > q.group.position.y + q.height - 0.45);
      if (support) {
        return support.group.position.y + support.height + 0.02;
      }
    }
    {
      const door = this.trailerDoorAt(px, pz);
      if (door && Math.abs(px - door.x) < TRAILER.width / 2) {
        const st = this.doorState.get(door.num);
        const overBoard = st !== undefined && Math.abs(pz - st.deckZ) < 1.95;
        if (st?.bars && st.board && overBoard && forkWorldY > st.deckY - 0.55) {
          return st.deckY + 0.1; // top of the deck board at the chosen slot
        }
        return 0.1; // trailer floor
      }
    }
    return groundY(px, pz) + 0.02;
  }

  private setDown(p: Pallet, restY: number) {
    this.carrying = null;
    this.loadShift = 0;
    p.group.position.y = restY - 0.02;
    p.group.rotation.set(0, p.group.rotation.y, 0);
    p.state = "resting";
    this.emitPallet(p, "resting");
    this.audio.thud(false);
    this.fxDust.burst(p.group.position.x, restY + 0.12,
      p.group.position.z, 10, 1.15, 0.35, 0.85);
    let px = p.group.position.x;
    let pz = p.group.position.z;
    const door = this.trailerDoorAt(px, pz);
    const onDeck = restY > 0.9;
    const stackSupport = this.pallets.find((q) =>
      q !== p && (q.state === "resting" || q.state === "staging" ||
        q.state === "loaded") &&
      Math.abs(q.group.position.x - px) < 0.5 &&
      Math.abs(q.group.position.z - pz) < 0.5 &&
      Math.abs(restY - (q.group.position.y + q.height + 0.02)) < 0.06);
    const stacked = !!stackSupport;
    if (p.kind === "drums" && (onDeck || stacked)) {
      this.bark("wrongLevel", true);
      this.showToast(
        "Barrels never ride up top — floor only, upright. Set 'em down low",
        true,
      );
      return;
    }
    // deck freight is spotted where forks can reach it again: face at
    // the board's rear edge, never buried deep on the deck
    let deckSpotted = false;
    if (door && onDeck) {
      const st0 = this.doorState.get(door.num);
      if (st0) {
        const cx = THREE.MathUtils.clamp(px, door.x - 0.75, door.x + 0.75);
        const cz = THREE.MathUtils.clamp(pz,
          Math.min(st0.deckZ - doorDir(door) * 1.15, st0.deckZ + doorDir(door) * 1.5),
          Math.max(st0.deckZ - doorDir(door) * 1.15, st0.deckZ + doorDir(door) * 1.5));
        deckSpotted = Math.abs(cx - px) > 0.04 || Math.abs(cz - pz) > 0.04;
        p.group.position.x = cx;
        p.group.position.z = cz;
        px = cx;
        pz = cz;
      }
    }
    const bed = this.customerBedZone();
    const inBed = bed !== null &&
      Math.abs(px - bed.cx) < bed.halfW + 0.55 &&
      Math.abs(pz - bed.cz) < bed.halfD + 0.55 &&
      restY > bed.floorY - 0.3;

    // ---- customer will-call load
    if (inBed && bed) {
      if (p.dest !== WILL_CALL) {
        this.showToast("That's not the customer's freight — check the label", true);
        this.bark("wrongDoor");
        return;
      }
      if (!p.scanned) {
        this.bark("noScan", true);
        this.showToast("Unscanned freight can't go out the door", true);
        return;
      }
      const offX = Math.abs(px - bed.cx);
      const offZ = Math.abs(pz - bed.cz);
      if (offX > bed.halfW + 0.18 || offZ > bed.halfD + 0.18) {
        // centre of gravity off the bed: it topples to the yard
        this.startFlip(p, offX > offZ ? "roll" : "pitch",
          Math.sign(px - bed.cx) || 1, 0.5);
        return;
      }
      const centred = offX < 0.22 && offZ < 0.3;
      p.state = "pending";
      this.pending = p;
      this.emitPallet(p, "pending");
      this.showToast(
        centred
          ? "Set dead centre. Back clear and they'll strap it down"
          : "Set, but off-centre — back clear to finish, or re-pick and square it",
        !centred,
      );
      if (centred) this.score += 25;
      return;
    }

    if (door) {
      const st = this.doorState.get(door.num);
      if (!p.scanned) {
        this.bark("noScan", true);
        this.showToast("Unscanned freight can't be loaded", true);
        return;
      }
      if (p.overweight) {
        this.bark("overweight", true);
        this.showToast("Overweight — take it to the rework lane", true);
        return;
      }
      if (p.hazmat && p.leaking) {
        this.bark("hazmat", true);
        this.showToast("That hazmat is LEAKING — containment pad, not a trailer!", true);
        return;
      }
      if (p.dest === WILL_CALL) {
        this.showToast("That's will-call freight — it goes to the customer at the ramp", true);
        return;
      }
      if (door.num !== p.dest) {
        this.bark("wrongDoor", true);
        const owner = this.doorOwnerName(door.num);
        this.showToast(
          owner && owner !== "You"
            ? `That's ${owner}'s door — yours is Door ${this.myDoor}, drop-off box out front`
            : `Wrong door — label says Door ${p.dest}`,
          true);
        return;
      }
      if (stacked && p.kind === "flat") {
        // double-stacked flat skid: proper loading, scored
        p.state = "pending";
        this.pending = p;
        this.emitPallet(p, "pending");
        this.score += 25;
        this.showToast(
          "Double-stacked flat skid — that's proper loading +25. Back clear",
          false,
        );
        return;
      }
      if (p.deck !== onDeck) {
        this.bark(p.deck ? "deck" : "wrongLevel", true);
        this.showToast(
          p.deck
            ? "Deck freight must sit on the built deck — bars and board"
            : "Floor freight goes on the floor",
          true,
        );
        return;
      }
      if (!st?.lock) {
        this.violate("nolock", "entered trailer without dock lock", 8, "noLock");
      }
      // segregation: incompatible classes don't ride side by side
      if (p.hazmat) {
        const clash = this.pallets.find(
          (q) => q !== p && q.hazmat &&
            (q.state === "loaded" || q.state === "pending" || q.state === "resting") &&
            Math.abs(q.group.position.x - door.x) < TRAILER.width / 2 &&
            (q.group.position.z - doorWallZ(door)) * doorDir(door) > 0 &&
            Math.abs(q.group.position.z - pz) < 3.2 &&
            ((p.hazmat?.cls === "5.1") !== (q.hazmat.cls === "5.1")),
        );
        if (clash) {
          this.bark("hazmat", true);
          this.showToast(
            `Segregation! Class ${p.hazmat.cls} can't ride next to Class ${clash.hazmat?.cls} — reposition it`,
            true,
          );
          return;
        }
      }
      if (!p.hazmat && onDeck) {
        const hazBelow = this.pallets.find(
          (q) => q.hazmat && q.state !== "carried" &&
            Math.abs(q.group.position.x - door.x) < TRAILER.width / 2 &&
            Math.abs(q.group.position.z - pz) < 1.6 &&
            q.group.position.y < 0.5,
        );
        if (hazBelow) {
          this.bark("hazmat", true);
          this.showToast("Nothing gets decked over hazmat — move it", true);
          return;
        }
      }
      if (p.hazmat && !p.strapped) {
        p.needsStrap = true;
        this.refreshStrapTags(p);
        p.strapWarned = false;
        this.emitPallet(p, "resting");
        this.bark("hazmat");
        this.showToast(
          `Hazmat placed — park, get off, grab straps by Door ${door.num} and strap it to the rails`,
          false,
        );
        this.emitHud();
        return;
      }
      p.state = "pending";
      this.pending = p;
      this.emitPallet(p, "pending");
      this.showToast(
        deckSpotted
          ? "Set at the deck edge so forks can reach it. Back out clear to finish"
          : "Set. Back out clear to finish the load",
        false,
      );
      return;
    }

    // leaking hazmat goes to the containment pad, nowhere else
    if (Math.hypot(px - HAZMAT_PAD.x, pz - HAZMAT_PAD.z) < 3.6) {
      if (p.hazmat && p.leaking && p.scanned) {
        p.state = "rework";
        this.emitPallet(p, "rework");
        if (p.fromInbound !== null || p.fromTrap) this.sorted += 1;
        this.hazmatSecured += 1;
        this.stats.straps += 1;
        this.score += 70;
        this.showToast("Leaking hazmat contained on the pad +70", false);
        this.scheduleRespawn(p);
        return;
      }
      if (p.hazmat && !p.scanned) {
        this.showToast("Scan it first — paperwork tells you if it's leaking", true);
      }
    }
    // rework lane drop
    if (Math.hypot(px - REWORK.x, pz - REWORK.z) < 3.4) {
      if (p.overweight && p.scanned) {
        p.state = "rework";
        this.emitPallet(p, "rework");
        if (p.fromInbound !== null || p.fromTrap) this.sorted += 1;
        this.score += 60;
        this.bark("rework");
        this.showToast("Overweight freight sent to rework +60", false);
        this.scheduleRespawn(p);
        return;
      }
      if (!p.scanned) {
        this.showToast("Scan it first — you don't know it's overweight yet", true);
      }
    }
    this.emitHud();
  }

  private completePending() {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    p.state = "loaded";
    if (p.fromInbound !== null || p.fromTrap) this.sorted += 1;
    this.myLoads += 1;
    this.countDoorLoad(p.dest);
    this.emitPallet(p, "loaded");
    this.score += 100 + Math.round(this.safety / 5) +
      (p.fromTrap || p.fromInbound !== null ? 20 : 0);
    this.audio.scanDone();
    this.bark("goodLoad");
    if (p.dest === WILL_CALL && this.customer) {
      this.customer.state = "loaded";
      this.customer.waitT = 0;
      this.customer.loadedPallet = p;
      this.showToast("Customer loaded — nice work. Next one will roll up soon", false);
    } else {
      this.showToast(
        p.fromInbound !== null
          ? `Inbound freight sorted and loaded on Door ${p.dest} +20`
          : p.fromTrap
            ? `Trap freight sorted and loaded on Door ${p.dest} +20`
            : `Loaded on Door ${p.dest} — nice work`,
        false,
      );
      this.scheduleRespawn(p, true);
    }
    this.events.onTeamLoad("me");
    if (this.myLoads === 3 || this.myLoads === 6 || this.myLoads === 9 ||
        this.myLoads === 12) {
      this.jonCelebrate(false);
    }
    this.emitHud();
  }

  private scheduleRespawn(p: Pallet, keepVisible = false) {
    // loaded pallets stay in the trailer a while, then the trailer "pulls"
    // and fresh freight arrives (staging or the trap) to keep flowing.
    // Only the sync authority queues replacements (and broadcasts
    // them); other clients just clear their copy on the same timer.
    if (this.syncAuthority) this.respawnQueue.push(keepVisible ? 26 : 8);
    const delay = keepVisible ? 26000 : 7000;
    setTimeout(() => {
      this.scene.remove(p.group);
      this.pallets = this.pallets.filter((q) => q !== p);
    }, delay);
  }

  private updateFreight(dt: number) {
    // emptied + stripped inbound trailer pulls, a fresh loaded one
    // spots (authority only — it broadcasts the new freight + deck)
    if (this.running && this.syncAuthority) {
      for (const num of this.inboundDoors()) {
        const left = this.pallets.some(
          (q) => q.fromInbound === num &&
            (q.state === "staging" || q.state === "resting"),
        );
        const st = this.doorState.get(num);
        if (!left && st) {
          const t = (this.inboundTimers.get(num) ?? 22) - dt;
          if (t <= 0) {
            this.inboundTimers.delete(num);
            st.board = false;
            st.barList = [];
            st.deckY = TRAILER.deckY;
            st.deckZ = HALL.north - 3.4; // inbound = north side
            const rig = this.warehouse.doors.find((d) => d.def.num === num);
            if (rig) this.refreshDeck(rig);
            this.spawnInbound(num);
            this.emitDoor(num, "unloading");
            this.showToast(`Door ${num}: fresh inbound spotted — loaded. Break it down`, false);
            this.bark("idle");
          } else {
            this.inboundTimers.set(num, t);
          }
        } else {
          this.inboundTimers.delete(num);
        }
      }
    }
    // respawn staging freight (authority spawns + broadcasts)
    for (let i = this.syncAuthority ? this.respawnQueue.length - 1 : -1; i >= 0; i--) {
      const t = (this.respawnQueue[i] ?? 0) - dt;
      if (t <= 0) {
        this.respawnQueue.splice(i, 1);
        // replacement freight arrives in the trap trailer, never
        // staged loose on the dock floor (David: dock stays clear)
        const trapDoor = DOORS.find((d) => this.isTrap(d.num));
        const trapCount = this.pallets.filter(
          (q) => q.fromTrap && q.state === "staging",
        ).length;
        if (trapDoor && trapCount < 3) {
          this.spawnPallet(trapDoor.x, HALL.north - 3.4 - trapCount * 2.9,
            { fromTrap: true });
        } else {
          this.respawnQueue.push(25); // trap full — try again later
        }
      } else {
        this.respawnQueue[i] = t;
      }
    }

    // No speed-limit nagging: the truck is governed at 8 mph for a
    // reason (David) — Brendon doesn't bark about travel speed.
    // dimension scanner
    const c = this.carrying;
    this.scanCd -= dt;
    if (c && !c.scanned) {
      // drive-THROUGH dimensioner: roll through the arch at yard
      // speed and it scans on the pass — no stopping on the scale
      const inZone =
        Math.abs(c.group.position.x - SCANNER.x) < 1.7 &&
        Math.abs(c.group.position.z - SCANNER.z) < 2.6;
      if (inZone) {
        if (Math.abs(this.speed) < 0.25) {
          this.scanStopT += dt;
          if (this.scanStopT > 1.3) {
            this.scanStopT = 0;
            this.bark("tooFastScan");
          }
        } else {
          this.scanStopT = 0;
        }
        this.scanT += dt * (Math.abs(this.speed) < 0.4 ? 1.5 : 1.15);
        this.warehouse.scannerLasers.visible = true;
        if (this.scanT > 0.2 && this.scanT < 0.3) this.audio.beep();
        if (this.scanT >= 0.55) {
          this.scanT = 0;
          this.warehouse.scannerLasers.visible = false;
          c.scanned = true;
          this.stats.scans += 1;
          this.emitPallet(c, "carried");
          const label = c.group.getObjectByName("proLabels");
          if (label) label.visible = true;
          this.audio.scanDone();
          this.score += 15;
          if (c.hazmat && c.leaking && c.scanned) {
      return {
        text: `LEAKING ${c.hazmat.un} — set it on the yellow HAZMAT CONTAINMENT pad, upright`,
        target: new THREE.Vector3(HAZMAT_PAD.x, 0, HAZMAT_PAD.z),
      };
    }
    if (c.overweight) {
            this.bark("overweight", true);
            this.showToast(
              `OVERWEIGHT: ${c.weight.toLocaleString()} lb > ${CAPACITY_LB.toLocaleString()} lb capacity`,
              true,
            );
          } else {
            this.bark(c.deck ? "deck" : "scan");
            this.showToast(
              c.hazmat && c.leaking
                ? `⚠ ${c.hazmat.un} Class ${c.hazmat.cls} ${c.hazmat.name} — LEAKING. Containment pad!`
                : c.hazmat
                  ? `${c.hazmat.un} · Class ${c.hazmat.cls} ${c.hazmat.name} · ${c.weight.toLocaleString()} lb • Door ${c.dest} — strap it in`
                  : c.dest === WILL_CALL
                ? `${c.weight.toLocaleString()} lb • ${c.dimsIn.join("×")} in • WILL CALL — customer pickup`
                : `${c.weight.toLocaleString()} lb • ${c.dimsIn.join("×")} in • Door ${c.dest}${c.deck ? " • DECK" : ""}`,
              false,
            );
          }
          this.emitHud();
        }
      } else {
        this.scanT = Math.max(0, this.scanT - dt * 2);
        this.warehouse.scannerLasers.visible = false;
      }
    } else {
      this.warehouse.scannerLasers.visible = false;
      this.scanT = 0;
    }
  }

  private updateAction(dt: number) {
    if (!this.action) return;
    if (this.mode === "drive" && Math.abs(this.speed) > 0.4) {
      this.action = null;
      this.showToast("Action cancelled — truck moved", true);
      return;
    }
    if (this.mode === "foot" && Math.abs(this.footSpeed) > 0.7) {
      this.action = null;
      this.showToast("Action cancelled — stand still to work", true);
      return;
    }
    this.action.t += dt;
    const { kind, door } = this.action;
    if (this.action.t < this.action.dur) return;
    const actionPalletId = this.action.palletId;
    this.action = null;
    const st = this.doorState.get(door.def.num);
    if (!st) return;
    if (kind === "lock") {
      st.lock = true;
      door.chocks.visible = true;
      const lampMat = door.lockLight.material as THREE.MeshStandardMaterial;
      lampMat.color.set(0x117733);
      lampMat.emissive.set(0x22cc66);
      this.audio.lockClunk();
      this.score += 10;
      this.bark("lock");
      this.showToast(`Door ${door.def.num}: dock lock engaged, wheels chocked`, false);
    } else if (kind === "pickStrap") {
      this.carryingStrapFor = door.def.num;
      this.audio.clank();
      this.showToast("Ratchet straps in hand — hook them into the rails over the hazmat", false);
    } else if (kind === "strap" || kind === "unstrap") {
      const pal = this.pallets.find((q) => q.id === actionPalletId) ??
        this.pallets.find((q) => q.hazmat && q.needsStrap);
      if (pal) {
        if (kind === "strap") {
          pal.strapped = true;
          pal.needsStrap = false;
          this.refreshStrapTags(pal);
          this.carryingStrapFor = null;
          this.hazmatSecured += 1;
        this.stats.straps += 1;
          this.score += 30;
          pal.state = "pending";
          this.pending = pal;
          this.emitPallet(pal, "pending");
          this.showToast("Hazmat strapped to the rails and tensioned +30 — back clear to finish", false);
        } else {
          pal.strapped = false;
          this.refreshStrapTags(pal);
          this.emitPallet(pal, pal.state);
          this.score += 15;
          this.showToast("Straps off — now pull that hazmat out, keep it upright", false);
        }
      }
      this.audio.clank();
    } else if (kind === "pickBars") {
      this.carryingBarsFor = door.def.num;
      this.carriedBars.visible = true;
      this.audio.clank();
      this.showToast("Bars on your shoulder — carry them into the trailer and slot them in", false);
    } else if (kind === "removeBoard") {
      st.board = false;
      this.refreshDeck(door);
      this.audio.thud(false);
      this.score += 15;
      this.showToast(
        `Door ${door.def.num}: deck board stripped and stacked by the door. Now pull the bars`,
        false,
      );
    } else if (kind === "removeBars") {
      // pull the bar nearest where you're standing out of the rails
      const rail = this.nearestRail(this.footPos.z, door.def);
      let idx = st.barList.findIndex((b) => b.zOff === rail);
      if (idx < 0) idx = st.barList.length - 1;
      st.barList.splice(idx, 1);
      this.refreshDeck(door);
      this.audio.clank();
      this.score += 8;
      this.showToast(
        st.barList.length === 0
          ? `Door ${door.def.num}: last bar out of the rails. Trailer's clear — go deep`
          : `Bar out of the rails — ${st.barList.length} left in Door ${door.def.num}`,
        false,
      );
    } else if (kind === "bars") {
      // clip the carried bar into the nearest rail pair at the chosen slot
      const rail = this.nearestRail(this.footPos.z, door.def);
      const height = DECK_SLOTS[this.deckSlotIdx] ?? TRAILER.deckY;
      const existing = st.barList.find((b) => b.zOff === rail);
      if (existing) existing.height = height;
      else st.barList.push({ zOff: rail, height });
      this.carryingBarsFor = null;
      this.carriedBars.visible = false;
      this.refreshDeck(door);
      this.audio.clank();
      this.score += 8;
      const warn = height < 1.25
        ? " That's low — it'll crush tall floor freight under it."
        : height > 1.55
          ? " That's high — deck freight may kiss the roof."
          : "";
      this.showToast(
        st.bars
          ? `Bar clipped in at ${Math.round(height * 39.37)}″ — deck's ready for a board.${warn}`
          : `Bar clipped into the rails at ${rail.toFixed(1)}m in, ${Math.round(height * 39.37)}″ high. One more at the same height.${warn}`,
        warn !== "",
      );
    } else if (kind === "pickBoard") {
      this.carryingBoardFor = door.def.num;
      this.carriedBoard.visible = true;
      this.audio.clank();
      this.showToast("Board on your shoulder — carry it into the trailer and lay it on the bars", false);
    } else {
      st.board = true;
      this.refreshDeck(door);
      this.carryingBoardFor = null;
      this.carriedBoard.visible = false;
      this.audio.thud(false);
      this.score += 25;
      this.stats.decks += 1;
      this.bark("deckBuilt");
      this.showToast(`Door ${door.def.num}: deck built. Get back on the lift and load up top`, false);
    }
    this.emitDoor(door.def.num,
      this.doorFillStatus(door.def.num) ??
        (st.lock ? "loading" : "waiting on hostler"));
    this.emitHud();
  }

  private oshaChecks(dt: number, input: { drive: number }) {
    // truck is governed at 8 mph; no speed nagging, the rest still counts
    if (this.carrying && Math.abs(this.speed) > 1.5 && this.forkH > 0.55) {
      this.forkWarnT += dt;
      if (this.forkWarnT > 1.6) {
        this.forkWarnT = 0;
        this.violate("forks", "traveling with load raised", 6, "forksHigh");
      }
    } else this.forkWarnT = Math.max(0, this.forkWarnT - dt);

    if (this.carrying && Math.abs(this.speed) > 1.15 && this.tilt < -0.03) {
      this.violate("tilt", "traveling tilted forward", 4, "tiltFwd");
    }

    if (!this.seatbelt && Math.abs(this.speed) > 0.6) {
      this.beltWarnT += dt;
      if (this.beltWarnT > 2) {
        this.beltWarnT = 0;
        this.violate("belt", "operating without seatbelt", 7, "seatbelt");
      }
    } else this.beltWarnT = 0;

    // pedestrian proximity
    if (this.pedState.active) {
      const d = Math.hypot(
        this.pedestrian.group.position.x - this.pos.x,
        this.pedestrian.group.position.z - this.pos.z,
      );
      if (d < 4.2 && Math.abs(this.speed) > 1.3 &&
        this.elapsed - this.lastHornAt > 3.5) {
        this.violate("ped", "no horn near pedestrian", 8, "pedestrian");
      }
      if (d < 1.35 && Math.abs(this.speed) > 0.4) {
        this.violate("pedhit", "struck pedestrian zone", 15, "pedestrian");
        this.speed = 0;
        this.audio.thud(true);
        this.pedState.x += this.pedState.dir * 2.2; // worker jumps clear
      }
    }
    // customer standing in the safe zone at will-call
    if (this.customer && this.customer.person.group.visible) {
      const d = Math.hypot(SAFE_ZONE.x - this.pos.x, SAFE_ZONE.z - this.pos.z);
      if (d < 3.2 && Math.abs(this.speed) > 1.6) {
        this.violate("custzone", "too fast near customer safe zone", 8, "pedestrian");
      }
    }
    void input;
  }

  private tipOver() {
    this.running = false;
    this.ended = "incident";
    this.penalize(40);
    this.audio.thud(true);
    this.bark("incident", true);
    this.emitHud();
  }

  private collide(dt: number) {
    const r = 0.72; // truck half-width + a hair — no invisible halo
    const impact = (nx: number, nz: number) => {
      const into = -(this.forward().x * nx + this.forward().y * nz) * this.speed;
      if (into > 1.6) {
        this.damage += Math.round(into * 2);
        this.audio.thud(into > 2.6);
        this.violate("crash", "collision with structure/freight", into > 2.6 ? 6 : 3, "collision");
      } else if (into > 0.7) {
        this.audio.thud(false);
      }
      if (into > 0.25) this.speed *= 0.25;
    };
    // hall / ramp / yard bounds: curbs + rails keep you on the slope,
    // the solid cheeks keep you off it from the yard side
    if (this.pos.x < RAMP.xTop && this.pos.x > RAMP.xBot) {
      if (this.pos.z >= RAMP.zMin && this.pos.z <= RAMP.zMax) {
        const zc = THREE.MathUtils.clamp(
          this.pos.z, RAMP.zMin + 0.85, RAMP.zMax - 0.85,
        );
        if (zc !== this.pos.z) {
          this.pos.z = zc;
          if (Math.abs(this.speed) > 1.2) this.audio.clank();
          this.speed *= 0.6;
        }
      } else if (this.pos.z > RAMP.zMax && this.pos.z < RAMP.zMax + 0.85) {
        this.pos.z = RAMP.zMax + 0.85;
        impact(0, 1);
      } else if (this.pos.z < RAMP.zMin && this.pos.z > RAMP.zMin - 0.85) {
        this.pos.z = RAMP.zMin - 0.85;
        impact(0, -1);
      }
    }
    if (this.pos.x <= RAMP.xBot) {
      this.pos.x = Math.max(this.pos.x, YARD.xMin);
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, YARD.zMin, YARD.zMax);
    } else if (this.pos.x < RAMP.xTop) {
      // in the yard beside the ramp: west wall is solid outside the mouth
      const inRampMouth = this.pos.z > RAMP.zMin + 0.7 && this.pos.z < RAMP.zMax - 0.7;
      if (!inRampMouth && this.pos.x > RAMP.xTop - 1.4) {
        this.pos.x = RAMP.xTop - 1.4;
        impact(-1, 0);
      }
    } else if (this.pos.x < -HALL.halfW + 1.4) {
      const inRampMouth = this.pos.z > RAMP.zMin + 0.7 && this.pos.z < RAMP.zMax - 0.7;
      if (!inRampMouth) {
        this.pos.x = -HALL.halfW + 1.4;
        impact(1, 0);
      }
    }
    this.pos.x = Math.min(this.pos.x, BUILDING.east - 1.6);
    // trailer entry: only through open doors, walls clamp inside —
    // north inbound side and south outbound side alike
    for (const side of ["north", "south"] as const) {
      const wz = side === "south" ? HALL.south : HALL.north;
      const dir = side === "south" ? 1 : -1;
      const out = (this.pos.z - wz) * dir;
      if (out <= -0.9 || this.pos.x <= -HALL.halfW) continue;
      const door = OPEN_DOORS.find(
        (d) => d.side === side && Math.abs(this.pos.x - d.x) < 1.5);
      const doorBlocked = door && side === "south" &&
        this.partyHostler && this.partyHumanDoors.includes(door.num) &&
        (this.doorFill.get(door.num) ?? "filled") !== "filled";
      if (doorBlocked && out > -0.9) {
        this.pos.z = wz - dir * 0.9;
        impact(0, -dir);
        if (this.elapsed > this.doorBlockCd) {
          this.doorBlockCd = this.elapsed + 5;
          this.showToast(
            (this.doorFill.get(door.num) === "full")
              ? `Door ${door.num} is full — hostler pulls it, stage in your drop-off box`
              : `Door ${door.num} has no trailer — the hostler has to spot one. Stage in your drop-off box`,
            true);
        }
      } else if (door && out > -0.2) {
        // only centre-clamp once actually entering, at real truck
        // half-width — no invisible shove at the door mouth
        if (out > 0.25) {
          this.pos.x = THREE.MathUtils.clamp(
            this.pos.x, door.x - TRAILER.width / 2 + 0.56,
            door.x + TRAILER.width / 2 - 0.56,
          );
        }
        const maxOut = TRAILER.depth - 2.5;
        if (out > maxOut) {
          this.pos.z = wz + dir * maxOut;
          impact(0, dir);
        }
        // inbound trailer with its deck still built: the mast can't
        // get past the bars/board — strip the deck on foot to go deep
        const dst = this.doorState.get(door.num);
        if (this.isInbound(door.num) &&
            ((dst?.barList.length ?? 0) > 0 || dst?.board) && out > 4.9) {
          this.pos.z = wz + dir * 4.9;
          if (this.forkHitCd <= 0) {
            this.forkHitCd = 3.2;
            this.audio.clank();
            this.showToast(
              "Deck's still built in there — pull the deck freight, then strip the board + bars on foot to go deep",
              true,
            );
          }
          this.speed *= 0.3;
        }
      } else {
        const nearOpen = OPEN_DOORS.some(
          (d) => d.side === side && Math.abs(this.pos.x - d.x) < 1.5);
        if (!nearOpen) {
          this.pos.z = wz - dir * 0.9;
          impact(0, -dir);
        }
      }
    }
    // AABB colliders (inside the hall only)
    if (this.pos.x > -HALL.halfW - 1) {
      for (const c of this.warehouse.colliders) {
        const cx = THREE.MathUtils.clamp(this.pos.x, c.minX, c.maxX);
        const cz = THREE.MathUtils.clamp(this.pos.z, c.minZ, c.maxZ);
        const dx = this.pos.x - cx;
        const dz = this.pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const nz = dz / d;
          this.pos.x = cx + nx * r;
          this.pos.z = cz + nz * r;
          impact(nx, nz);
        }
      }
    }
    // ---- fork blades vs skid: a light tap NUDGES the skid — it
    // slides/rotates a little so you can bump it square like the real
    // dock. It does not fall. Only a hard/fast ram or spearing the
    // freight up high damages or tips it.
    this.forkHitCd -= dt;
    this.nudgeCd = Math.max(0, this.nudgeCd - dt);
    const eng = this.forkEngagement();
    if (eng && eng.blocked && eng.depth > -0.02 && this.speed > 0.05) {
      const fwd = this.forward();
      const right = new THREE.Vector2(Math.cos(this.heading), -Math.sin(this.heading));
      const pal = eng.pallet;
      const spd = this.speed;
      const spearing = eng.blocked === "high" &&
        (groundY(pal.group.position.x, pal.group.position.z) + this.forkH -
          pal.group.position.y) > 0.2;
      if (spd > 2.85 && (spearing || pal.height > 1.15 || pal.fragile)) {
        // full-speed ram into freight: that one can dump it
        this.damage += 6;
        this.speed = 0;
        this.startFlip(pal, "pitch", 1, 0.1);
      } else if (spd > 2.1 || (spearing && spd > 1.5)) {
        // hard hit: shove + damage + bark, skid stays upright
        pal.group.position.x += fwd.x * 0.22;
        pal.group.position.z += fwd.y * 0.22;
        pal.group.rotation.y += rr(-0.07, 0.07);
        this.damage += 3;
        this.speed *= 0.2;
        this.audio.thud(true);
        this.violate("freight", "rammed staged freight", 4, "collision");
        if (this.forkHitCd <= 0) {
          this.forkHitCd = 3.2;
          this.showToast("Hard hit — freight shoved, not flipped. Ease into it", true);
        }
      } else {
        // light/medium contact: bump the skid into place. It slides
        // forward a touch, centres toward your line, and squares up.
        const push = Math.min(0.09, spd * dt * 1.4 + 0.008);
        pal.group.position.x += fwd.x * push + right.x * eng.lat * dt * 0.55;
        pal.group.position.z += fwd.y * push + right.y * eng.lat * dt * 0.55;
        pal.group.rotation.y -= eng.yawOff * Math.min(1, dt * (1.1 + spd * 1.6));
        this.emitPallet(pal, pal.state);
        // truck eases off instead of stopping dead
        this.speed *= Math.max(0, 1 - dt * (spd > 1.15 ? 5.5 : 2.6));
        if (spd > 1.15) {
          this.audio.clank();
          if (eng.blocked === "stringer") this.bark("forkHit");
        }
        if (this.nudgeCd <= 0) {
          this.nudgeCd = 3.5;
          this.showToast(
            eng.blocked === "high"
              ? "Nudged the skid — forks too high to enter, lower fully"
              : eng.blocked === "stringer"
                ? "Blade tapped the stringer — skid nudged. Centre on the openings (side shift " +
                  this.binds.sideLeft.toUpperCase() + "/" + this.binds.sideRight.toUpperCase() + ")"
                : eng.blocked === "side"
                  ? "Nudged it sideways — forks only enter front or back"
                  : eng.blocked === "deep"
                    ? "Forks are home — that's as deep as they go"
                    : eng.blocked === "low"
                      ? "Forks dragging under the skid — raise them a touch"
                      : "Nudged the skid square — bump it into place, then slide in",
            false,
          );
        }
      }
      // residual penetration: keep blade tips out of the wood
      const eng2 = this.forkEngagement();
      if (eng2 && eng2.blocked && eng2.blocked !== "deep" && eng2.depth > 0.035) {
        const back = eng2.depth - 0.035;
        this.pos.x -= fwd.x * back;
        this.pos.z -= fwd.y * back;
      }
    } else if (eng && !eng.blocked && eng.depth > 0.25 && Math.abs(this.speed) > 0.1) {
      // steering with blades buried drags the skid around
      if (Math.abs(this.steer) > 0.34) {
        const right = new THREE.Vector2(Math.cos(this.heading), -Math.sin(this.heading));
        const drag = this.steer * this.speed * dt * 0.22;
        eng.pallet.group.position.x += right.x * drag;
        eng.pallet.group.position.z += right.y * drag;
        eng.pallet.group.rotation.y += this.steer * dt * 0.1 * Math.sign(this.speed);
      }
    }
    // staging pallets are solid to the truck body — oriented box
    // at the skid's real footprint, not a big circle: driving past
    // freight in a bay no longer hits things that aren't in the way
    for (const p of this.pallets) {
      if (p.state !== "staging" && p.state !== "resting") continue;
      if (p.group.position.y > 0.6) continue;
      if (!p.group.visible || !p.group.parent) continue;
      if (eng && eng.pallet === p && eng.depth > 0) continue;
      const dx = this.pos.x - p.group.position.x;
      const dz = this.pos.z - p.group.position.z;
      if (Math.abs(dx) > 2.6 || Math.abs(dz) > 2.6) continue;
      const rot = p.group.rotation.y;
      const cos = Math.cos(-rot);
      const sin = Math.sin(-rot);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      // collider = the skid you can SEE, no invisible margin
      const halfX = Math.min(0.72, (p.dimsIn[0] ?? 48) / 39.37 / 2);
      const halfZ = Math.min(1.55, (p.dimsIn[1] ?? 40) / 39.37 / 2);
      const qx = THREE.MathUtils.clamp(lx, -halfX, halfX);
      const qz = THREE.MathUtils.clamp(lz, -halfZ, halfZ);
      const ex = lx - qx;
      const ez = lz - qz;
      const dist = Math.hypot(ex, ez);
      const truckR = 0.5;
      if (dist < truckR) {
        // normal from skid surface toward the truck, world frame
        let nlx = ex;
        let nlz = ez;
        if (dist < 0.001) {
          nlx = Math.abs(lx) / halfX > Math.abs(lz) / halfZ
            ? Math.sign(lx) || 1 : 0;
          nlz = nlx === 0 ? Math.sign(lz) || 1 : 0;
        } else {
          nlx /= dist;
          nlz /= dist;
        }
        const wcos = Math.cos(rot);
        const wsin = Math.sin(rot);
        const nx = nlx * wcos - nlz * wsin;
        const nz = nlx * wsin + nlz * wcos;
        const pen = truckR - dist;
        const awayX = -nx;
        const awayZ = -nz;
        if (Math.abs(this.speed) <= 1.25) {
          // light body tap: the skid slides a little, stays upright
          const shove = pen * 0.75;
          p.group.position.x += awayX * shove;
          p.group.position.z += awayZ * shove;
          p.group.rotation.y += awayX * 0.01;
          this.emitPallet(p, p.state);
          if (this.nudgeCd <= 0) {
            this.nudgeCd = 3.5;
            this.showToast("Bumped the skid — it slid, no harm. Nudge it where you want it", false);
          }
          this.speed *= Math.max(0, 1 - dt * 2.2);
        } else {
          this.pos.x += nx * pen;
          this.pos.z += nz * pen;
          if (Math.abs(this.speed) > 2.1) {
            this.damage += 3;
            p.group.position.x += awayX * 0.18;
            p.group.position.z += awayZ * 0.18;
            this.audio.thud(false);
            this.violate("freight", "struck staged freight", 4, "collision");
          }
          this.speed *= 0.3;
        }
      }
    }
    // customer vehicle is solid — don't bend their truck
    if (this.customer && this.customer.state !== "leaving") {
      const rect = this.customerRect();
      const cx = THREE.MathUtils.clamp(this.pos.x, rect.minX, rect.maxX);
      const cz = THREE.MathUtils.clamp(this.pos.z, rect.minZ, rect.maxZ);
      const dx = this.pos.x - cx;
      const dz = this.pos.z - cz;
      const d = Math.hypot(dx, dz);
      const vr = 0.62;
      if (d < vr && d > 0.001) {
        const nx = dx / d;
        const nz = dz / d;
        this.pos.x = cx + nx * vr;
        this.pos.z = cz + nz * vr;
        if (Math.abs(this.speed) > 0.9) {
          this.damage += 5;
          this.audio.thud(true);
          this.violate("custveh", "hit the customer's vehicle", 8, "collision");
          this.showToast("You hit the customer's vehicle!", true);
        }
        if (Math.abs(this.speed) > 0.25) this.speed *= 0.2;
      }
    }
    // AI trucks
    for (const ai of this.ais.slice(0, this.aiCount)) {
      const d = Math.hypot(ai.pos.x - this.pos.x, ai.pos.z - this.pos.z);
      if (d < 2.0 && d > 0.001) {
        const push = (2.0 - d) / 2;
        this.pos.x += ((this.pos.x - ai.pos.x) / d) * push;
        this.pos.z += ((this.pos.z - ai.pos.z) / d) * push;
        if (Math.abs(this.speed) > 1.5) {
          this.damage += 4;
          this.audio.thud(true);
          this.violate("aitruck", "collision with teammate's truck", 7, "collision");
        }
        this.speed *= 0.3;
      }
    }
  }

  /** Pitch from the ground under the front vs rear axle (ramp slope). */
  private slopePitch(x: number, z: number, heading: number): number {
    const fx = -Math.sin(heading);
    const fz = -Math.cos(heading);
    const gF = groundY(x + fx * 0.54, z + fz * 0.54);
    const gR = groundY(x - fx * 0.92, z - fz * 0.92);
    return Math.asin(THREE.MathUtils.clamp((gF - gR) / 1.46, -0.3, 0.3));
  }

  private updatePlayerVisuals(dt: number) {
    const rig = this.player;
    rig.group.position.copy(this.pos);
    if (this.ended === "incident") {
      this.tipRoll = Math.min(1.25, this.tipRoll + dt * 1.6);
    }
    // ride the ramp: height/pitch/roll from the ground under the axles,
    // so the truck eases over the crest and toe instead of clipping
    const fwd = this.forward();
    const right = new THREE.Vector2(Math.cos(this.heading), -Math.sin(this.heading));
    const gF = groundY(this.pos.x + fwd.x * 0.54, this.pos.z + fwd.y * 0.54);
    const gR = groundY(this.pos.x - fwd.x * 0.92, this.pos.z - fwd.y * 0.92);
    const pitch = Math.asin(THREE.MathUtils.clamp((gF - gR) / 1.46, -0.3, 0.3));
    const gRight = groundY(this.pos.x + right.x * 0.55, this.pos.z + right.y * 0.55);
    const gLeft = groundY(this.pos.x - right.x * 0.55, this.pos.z - right.y * 0.55);
    const roll = Math.asin(THREE.MathUtils.clamp((gRight - gLeft) / 1.1, -0.3, 0.3));
    rig.group.rotation.order = "YXZ";
    // suspension bounce over floor seams + joints, scaled by speed
    this.odo += Math.abs(this.speed) * dt;
    const bounce = Math.min(1, Math.abs(this.speed) / 3) *
      (Math.sin(this.odo * 5.1) * 0.006 +
        Math.sin(this.odo * 13.7) * 0.003);
    rig.group.rotation.set(pitch, this.heading, this.tipRoll + roll);
    rig.group.position.y = gR + (gF - gR) * (0.92 / 1.46) +
      this.tipRoll * 0.35 + bounce;
    // mast tilt (+ back = top toward operator) + sway under load:
    // the mast flexes a touch in turns and over bumps with freight up
    rig.mast.rotation.x = this.tilt +
      Math.sin(this.odo * 9.3) * 0.0022 *
        Math.min(1, Math.abs(this.speed) / 2);
    const loadSway = this.carrying
      ? THREE.MathUtils.clamp(
          -this.speed * this.steer * 0.012 *
            (0.5 + this.forkH * 0.5), -0.03, 0.03)
      : 0;
    rig.mast.rotation.z += (loadSway - rig.mast.rotation.z) *
      Math.min(1, dt * 5);
    // trailer interior lights + body rock while you drive in/out
    for (const door of this.warehouse.doors) {
      const inside = this.mode === "drive" &&
        Math.abs(this.pos.x - door.def.x) < 2.2 &&
        (this.pos.z - doorWallZ(door.def)) * doorDir(door.def) > -1.5;
      const light = door.interiorLight;
      light.visible = inside;
      light.intensity += ((inside ? 26 : 0) - light.intensity) *
        Math.min(1, dt * 6);
      // very minimal trailer rock (David): barely-there settle,
      // not a bounce — a parked van on gear hardly moves
      const rock = inside
        ? Math.sin(this.elapsed * 5.2) * 0.0011 *
            Math.min(1, Math.abs(this.speed) / 1.6)
        : 0;
      door.trailerGroup.rotation.z +=
        (rock - door.trailerGroup.rotation.z) * Math.min(1, dt * 4);
    }
    // visual floor guard: blade bevel (4mm) + suspension bounce
    // (±9mm) used to dip fully-lowered blades through the floor;
    // render them a hair proud — physics forkH is untouched
    rig.carriage.position.y = CARRIAGE_BASE_Y +
      Math.max(this.forkH, 0.016);
    rig.carriage.position.x = this.sideShift; // side shifter
    const fgL = rig.forkGroups[0];
    const fgR = rig.forkGroups[1];
    if (fgL) fgL.position.x = -FORK_OFFSET;
    if (fgR) fgR.position.x = FORK_OFFSET;
    // wheels
    const spin = this.speed * dt;
    for (const w of rig.frontWheels) w.rotation.x -= spin / 0.34;
    for (const pivot of rig.rearWheels) {
      pivot.rotation.y = this.steer; // rear-steer: wheels angle opposite the turn
      const wheelMesh = pivot.children[0];
      if (wheelMesh) wheelMesh.rotation.x -= spin / 0.27;
    }
    rig.steerWheel.rotation.z = -this.steer * 2.4;
    // operator leans / looks into turns, checks behind in reverse
    rig.operator.rotation.y = this.speed < -0.3 ? 0.85 : -this.steer * 0.35;
    rig.operator.rotation.z = THREE.MathUtils.clamp(this.tipRisk, 0, 1) * 0.08;
    // beacon strobe: smooth pulse, not a hard on/off slam — the
    // square-wave point light mega-flashed everything behind the
    // headlights/guard posts every cycle (David)
    const pulse = Math.pow(Math.max(0, Math.sin(this.elapsed * 10.05)), 6);
    rig.beaconLight.intensity = pulse * 16;
    (rig.beacon.material as THREE.MeshStandardMaterial).emissiveIntensity =
      0.5 + pulse * 2.4;
    // admin troll lift dressing: rainbow paint, neon, crown,
    // boost flames, wheel light trails (menu preview included)
    if (this.fancy && this.fancyTrim) {
      const boosting = this.running && this.mode === "drive" &&
        (this.keys.has("shift") || this.touch.drift > 0) &&
        Math.abs(this.speed) > 1.2;
      this.animateFancy(
        rig, this.fancyTrim, this.fancyTrails,
        Math.abs(this.speed), boosting,
        this.running && this.mode === "drive" && this.gameMode === "dock",
      );
    }
  }

  private aiParkedForMenu = false;
  /** Menu backdrop: Marcus/Sam park at their staging ends, clear
   * of the character preview — no driving through the menu, no
   * avoidance-orbit 360s around the staged lift (David). */
  private parkAiForMenu() {
    if (this.aiParkedForMenu) return;
    this.aiParkedForMenu = true;
    const spots: Array<[number, number, number]> = [
      [-20, 11, Math.PI / 2], [20, 11, -Math.PI / 2],
    ];
    this.ais.forEach((ai, i) => {
      const [x, z, h] = spots[i] ?? [0, 11, 0];
      ai.pos.set(x, 0, z);
      ai.heading = h;
      ai.speed = 0;
      ai.carryingLeg = false;
      ai.palletProp.visible = false;
      ai.leg = 1;
      ai.rig.group.position.copy(ai.pos);
      ai.rig.group.rotation.set(0, h, 0);
      ai.rig.beaconLight.intensity = 0;
    });
  }
  private updateAi(dt: number) {
    this.claimTimer -= dt;
    if (this.claimTimer <= 0) {
      this.claimTimer = 2;
      this.assignDoors();
    }
    for (const ai of this.ais.slice(0, this.aiCount)) {
      ai.loadCooldown -= dt;
      ai.honkCd -= dt;
      // tipped over by the player's forks: lie there 5s, then reset
      if (ai.tipT > 0) {
        ai.tipT -= dt;
        ai.speed = 0;
        const k = ai.tipT > 4.2 ? (5 - ai.tipT) / 0.8
          : ai.tipT < 0.6 ? ai.tipT / 0.6 : 1;
        const ease = Math.min(1, Math.max(0, k));
        ai.rig.group.position.set(ai.pos.x, Math.sin(ease * Math.PI * 0.5) * 0.55, ai.pos.z);
        ai.rig.group.rotation.set(0, ai.heading, ai.tipDir * ease * 1.45);
        ai.palletProp.visible = false;
        if (ai.tipT <= 0) {
          ai.rig.group.rotation.set(0, ai.heading, 0);
          ai.rig.group.position.copy(ai.pos);
          ai.pauseT = 1;
          this.showToast(`${ai.name} is back upright and rolling — no hard feelings`, false);
        }
        continue;
      }
      // player forks under this lift + lifting = tip it over (for fun)
      if (this.running && this.mode === "drive" && this.gameMode === "dock" &&
          !this.carrying && this.forkH > 0.04 && this.forkH < 0.85 &&
          this.forkH > this.prevForkH + 0.002) {
        const fx = -Math.sin(this.heading);
        const fz = -Math.cos(this.heading);
        const tipX = this.pos.x + fx * 2.05;
        const tipZ = this.pos.z + fz * 2.05;
        if (Math.hypot(tipX - ai.pos.x, tipZ - ai.pos.z) < 1.25) {
          ai.tipT = 5;
          const rx = Math.cos(this.heading);
          const rz = -Math.sin(this.heading);
          ai.tipDir = ((ai.pos.x - this.pos.x) * rx +
            (ai.pos.z - this.pos.z) * rz) >= 0 ? 1 : -1;
          this.score += 25;
          this.audio.thud(true);
          this.audio.clank();
          if (this.osha) {
            this.penalize(8);
            this.violations += 1;
            this.bark("collision");
            this.showToast(`You tipped ${ai.name}'s lift over! (−8 safety, +25 style) — resets in 5s`, true);
          } else {
            this.showToast(`You tipped ${ai.name}'s lift over! +25 style — resets in 5s`, false);
          }
          this.emitHud();
          continue;
        }
      }
      const target = ai.route[ai.leg] ?? ai.pos;
      const dx = target.x - ai.pos.x;
      const dz = target.z - ai.pos.z;
      const dist = Math.hypot(dx, dz);
      // stop for the player
      const playerDist = Math.hypot(this.pos.x - ai.pos.x, this.pos.z - ai.pos.z);
      const blocked = this.running && playerDist < 4.2;
      if (blocked && ai.honkCd <= 0 && Math.abs(this.speed) < 0.4) {
        ai.honkCd = 9;
        this.audio.horn();
        this.showToast(`${ai.name} is waiting on you — clear the aisle`, true);
      }
      if (ai.pauseT > 0) {
        ai.pauseT -= dt;
        ai.speed = Math.max(0, ai.speed - dt * 3);
      } else if (dist < (target.z > 20 ? 0.7 : 1.7)) {
        // corner-cut swing points, dead-on at the trailer
        // arrived at waypoint
        const atTrailer = target.z > HALL.south + 3;
        const atStaging = target.z <= 14;
        if (atTrailer && ai.carryingLeg) {
          ai.carryingLeg = false;
          ai.pauseT = rr(1.8, 3.4);
          if (this.running && ai.loadCooldown <= 0) {
            ai.loadCooldown = rr(48, 72);
            this.events.onTeamLoad("ai");
            this.bark("aiLoad");
            this.showToast(`${ai.name} loaded a pallet`, false);
          }
        } else if (atStaging && !ai.carryingLeg) {
          ai.carryingLeg = true;
          ai.pauseT = rr(1.4, 3);
        }
        ai.leg = (ai.leg + 1) % ai.route.length;
        ai.cruise = rr(2.1, 2.95); // fresh pace every leg
      } else {
        // yield + steer around the player (and each other): bend the
        // desired heading away when someone is close ahead
        let avoidX = 0;
        let avoidZ = 0;
        const threats = [
          { x: this.pos.x, z: this.pos.z, r: 8 },
          ...this.ais.slice(0, this.aiCount)
            .filter((o) => o !== ai && o.tipT <= 0)
            .map((o) => ({ x: o.pos.x, z: o.pos.z, r: 5 })),
        ];
        for (const t of threats) {
          const tx = ai.pos.x - t.x;
          const tz = ai.pos.z - t.z;
          const td = Math.hypot(tx, tz);
          // only bend for someone ahead — bending for a threat
          // behind/sideways is what spun them in 360s
          const ahead = td > 0.01 &&
            (-Math.sin(ai.heading)) * (-tx / td) +
            (-Math.cos(ai.heading)) * (-tz / td) > 0.15;
          if (ahead && td < t.r && dist > 2.4) {
            const w = (1 - td / t.r) * 2.4;
            avoidX += (tx / td) * w;
            avoidZ += (tz / td) * w;
          }
        }
        // RIGHT OF WAY (David): whoever is finishing their task
        // (carrying a load) goes first; the other stops and pulls
        // aside, then continues. Ties break by roster order so
        // they never both go or both wait forever.
        const myIdx = this.ais.indexOf(ai);
        const myPri = (ai.carryingLeg ? 2 : 0) + (10 - myIdx) / 100;
        let yieldTo: { x: number; z: number } | null = null;
        for (const o of this.ais.slice(0, this.aiCount)) {
          if (o === ai || o.tipT > 0) continue;
          const oPri = (o.carryingLeg ? 2 : 0) +
            (10 - this.ais.indexOf(o)) / 100;
          const od = Math.hypot(o.pos.x - ai.pos.x, o.pos.z - ai.pos.z);
          if (oPri > myPri && od < 8) yieldTo = o.pos;
          // hard separation: never actually touch
          if (od > 0.01 && od < 2.7) {
            ai.pos.x += ((ai.pos.x - o.pos.x) / od) * (2.7 - od) * 0.5;
            ai.pos.z += ((ai.pos.z - o.pos.z) / od) * (2.7 - od) * 0.5;
          }
        }
        // leg 4: REVERSE out of the trailer (David) — nose stays
        // pointed into the van, truck backs straight out to the
        // door front, then pushes forward to staging on leg 5.
        // No more turning around inside the trailer.
        const reversing = ai.leg === 4;
        const desired = reversing
          ? Math.atan2(-dx, -dz) + Math.PI
          : yieldTo
            ? Math.atan2(-(ai.pos.x - yieldTo.x), -(ai.pos.z - yieldTo.z)) +
              Math.PI / 2 // pull aside, perpendicular to him
            : Math.atan2(-(dx + avoidX * 3), -(dz + avoidZ * 3));
        let diff = desired - ai.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        // smooth steering: proportional turn, no snapping
        ai.heading += THREE.MathUtils.clamp(
          diff * Math.min(1, dt * 2.3), -dt * 1.35, dt * 1.35);
        const nearPlayer = playerDist < 6.5
          ? Math.max(0, (playerDist - 3.4) / 3.1) : 1;
        // ease off for turns and arrivals, cruise between
        const curve = THREE.MathUtils.clamp(
          1 - Math.abs(diff) * 0.55, 0.32, 1);
        const arrive = target.z > 20
          ? THREE.MathUtils.clamp(dist / 3.2, 0.3, 1) : 1;
        const yieldDist = yieldTo
          ? Math.hypot(yieldTo.x - ai.pos.x, yieldTo.z - ai.pos.z) : 99;
        const targetSpeed = blocked || yieldDist < 5.2 ? 0
          : ai.cruise * curve * arrive * nearPlayer *
            (yieldTo && !reversing ? 0.45 : 1) *
            (reversing ? 0.55 : 1) * // backing out: slow + straight
            (Math.abs(diff) > 2.2 ? 0.12 : 1); // creep, don't orbit
        ai.speed += THREE.MathUtils.clamp(
          targetSpeed - ai.speed, -dt * 2.2, dt * 1.35);
        const dirSign = reversing ? -1 : 1;
        ai.pos.x += -Math.sin(ai.heading) * ai.speed * dirSign * dt;
        ai.pos.z += -Math.cos(ai.heading) * ai.speed * dirSign * dt;
      }
      // visuals
      ai.rig.group.position.copy(ai.pos);
      ai.rig.group.rotation.y = ai.heading;
      const forkTarget = ai.carryingLeg ? 0.32 : 0.08;
      ai.rig.carriage.position.y +=
        (CARRIAGE_BASE_Y + forkTarget - ai.rig.carriage.position.y) * Math.min(1, dt * 3);
      ai.rig.mast.rotation.x = 0.1;
      for (const w of ai.rig.frontWheels) w.rotation.x -= ((ai.leg === 4 ? -ai.speed : ai.speed) * dt) / 0.34;
      const beaconOn = (this.elapsed * 1.6 + (ai.name === "MARCUS" ? 0.5 : 0)) % 1 < 0.14;
      ai.rig.beaconLight.intensity = beaconOn ? 18 : 0;
      ai.palletProp.visible = ai.carryingLeg;
      if (ai.carryingLeg) {
        const fx = -Math.sin(ai.heading);
        const fz = -Math.cos(ai.heading);
        ai.palletProp.position.set(ai.pos.x + fx * 1.685, 0.32 + CARRIED_Y_OFF, ai.pos.z + fz * 1.685);
        ai.palletProp.rotation.y = ai.heading;
      }
    }
  }

  private buildJon() {
    // Plant Manager Jon — dances on the dock and spin-changes
    // outfits (David). Clipboard in hand between dance breaks.
    // If a player picks Brendon, Damien replaces him entirely
    // (supervisor, see setCharacter) and Jon's off tonight.
    if (this.jon) this.scene.remove(this.jon.group);
    const outfit = JON_OUTFITS[this.jonState.outfitIdx % JON_OUTFITS.length]
      ?? JON_OUTFITS[0];
    this.jonState.outfit = outfit?.name ?? "";
    this.jon = buildPerson({
      vest: outfit?.vest ?? 0x4d148c, skin: 0xe8b48f,
      hat: outfit?.hat ?? "cap", hatColor: outfit?.hatColor ?? 0xff6200,
      shirt: outfit?.shirt ?? 0x4d148c, pants: outfit?.pants ?? 0x3a3f45,
      hairColor: 0x6e5638, hairStyle: "short",
      beardColor: 0x6e5638, beardLength: 0.06,
      shoes: 0x2b2e33,
    });
    const label = nameSprite("PLANT MANAGER JON", "#7fd0ff");
    label.position.y = 2.1;
    this.jon.group.add(label);
    const clipboard = makeClipboard(0.24, 0.32);
    clipboard.position.set(0, -0.04, -0.06);
    clipboard.rotation.x = -0.7;
    this.jon.wristL.add(clipboard);
    this.jon.group.position.set(this.jonState.x, 0, this.jonState.z);
    this.scene.add(this.jon.group);
  }

  /**
   * Bryant works the staging lanes on foot: walks the lane line, stops to
   * check / straighten freight, Bud Light in hand.
   * He keeps out of the travel aisle and sidesteps the player's truck.
   */
/** Driver Brock AI: one freight, park by the door, smoke-break
   *  stand with Chantelle, "Sheesh". Removed when he's selected. */
  setBrockSuppressed(on: boolean, fromRoom = false) {
    if (fromRoom) this.brockRoomSuppressed = on;
    this.brockSuppressed = on || this.characterId === "brock";
    const show = !on;
    if (this.brockLift) {
      this.brockLift.group.visible = show &&
        this.brockState.mode === "work";
    }
    if (this.brockPerson) {
      this.brockPerson.group.visible = show &&
        this.brockState.mode !== "work";
    }
    if (this.brockProp) this.brockProp.visible = show;
  }
  private brockLegs: Array<{
    x: number; z: number; pause: number; act?: string;
  }> = [
    { x: -19.2, z: 15.3, pause: 1.6, act: "pick" },
    { x: -19.2, z: 12.8, pause: 0.2 },
    { x: -24, z: 14.5, pause: 0.2 },
    { x: -24, z: 19.6, pause: 1.6, act: "drop" },
    { x: -24, z: 16.8, pause: 0.2 },
    { x: -28.6, z: 23.2, pause: 1.2, act: "park" },
  ];
  private updateBrock(dt: number) {
    if (this.brockSuppressed) return;
    const b = this.brockState;
    // sheesh bubble + occasional line when you're close
    b.sheeshT -= dt;
    const sheeshing = b.sheeshT < 0 && b.sheeshT > -1.8;
    if (b.sheeshT <= -1.8) b.sheeshT = 11 + rnd() * 9;
    this.brockSheesh.visible = sheeshing;
    if (sheeshing && this.running) {
      const px = this.playerSpot().x;
      const pz = this.playerSpot().z;
      if (Math.hypot(px - b.x, pz - b.z) < 16 &&
          b.sheeshT > -0.1) {
        this.showToast("Driver Brock: “Sheesh.”", false);
      }
    }
    if (b.mode === "work") {
      this.brockLift.group.visible = true;
      this.brockPerson.group.visible = false;
      if (b.pauseT > 0) {
        b.pauseT -= dt;
      } else {
        const leg = this.brockLegs[b.leg];
        if (!leg) {
          b.mode = "walk";
          b.label = "lift parked by Door 41 — heading out";
        } else {
          const dx = leg.x - b.x;
          const dz = leg.z - b.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.35) {
            b.pauseT = leg.pause;
            if (leg.act === "pick") {
              b.carrying = true;
              b.label = "one freight — that's his whole shift";
            } else if (leg.act === "drop") {
              b.carrying = false;
              this.brockProp.position.set(-24, 0, 21.4);
              this.brockProp.rotation.y = 0;
              b.label = "freight dropped at Door 41. Sheesh.";
            } else if (leg.act === "park") {
              b.label = "lift parked by Door 41 — heading out";
            }
            b.leg += 1;
          } else {
            const targetHeading = Math.atan2(-dx, -dz);
            let dh = targetHeading - b.heading;
            while (dh > Math.PI) dh -= Math.PI * 2;
            while (dh < -Math.PI) dh += Math.PI * 2;
            b.heading += THREE.MathUtils.clamp(
              dh * Math.min(1, dt * 2.2), -dt * 1.05, dt * 1.05);
            const speed = Math.min(2.6, Math.max(0.7, dist * 0.8));
            b.x += -Math.sin(b.heading) * speed * dt;
            b.z += -Math.cos(b.heading) * speed * dt;
            b.phase += dt * speed * 2.2;
          }
        }
      }
      this.brockLift.group.position.set(b.x, 0, b.z);
      this.brockLift.group.rotation.y = b.heading;
      this.brockLift.carriage.position.y =
        CARRIAGE_BASE_Y + (b.carrying ? 0.34 : 0.06);
      if (b.carrying) {
        const fx = -Math.sin(b.heading);
        const fz = -Math.cos(b.heading);
        this.brockProp.visible = true;
        this.brockProp.position.set(
          b.x + fx * 1.685, 0.34 + CARRIED_Y_OFF, b.z + fz * 1.685);
        this.brockProp.rotation.y = b.heading;
      }
      this.brockSheesh.position.set(b.x, 3.1, b.z);
      return;
    }
    // on foot: walk out to the smoke spot, stand with Chantelle
    this.brockLift.group.visible = true; // parked by the door
    this.brockPerson.group.visible = true;
    const spot = { x: SMOKE_SPOT.x + 1.3, z: SMOKE_SPOT.z + 0.7 };
    if (b.mode === "walk") {
      const path: Array<[number, number]> = [
        [-34, 16], [-40.5, 8.5], [-44.5, 6.9], [spot.x, spot.z],
      ];
      const wp = path[Math.min(b.leg, path.length - 1)] ?? [spot.x, spot.z];
      const dx = wp[0] - b.x;
      const dz = wp[1] - b.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.4) {
        b.leg += 1;
        if (b.leg >= path.length) {
          b.mode = "stand";
          b.heading = Math.PI / 2;
          b.label = "standing out with Chantelle";
        }
      } else {
        b.heading = Math.atan2(-dx, -dz);
        const speed = 1.35;
        b.x += -Math.sin(b.heading) * speed * dt;
        b.z += -Math.cos(b.heading) * speed * dt;
        b.phase += dt * speed * 4.6;
      }
      b.label = "heading out for a smoke break";
    } else {
      // stand: lean, arms crossed-ish, head shake on the sheesh
      const c = this.chantelleState;
      b.label = c.mode === "smoke"
        ? "standing out with Chantelle"
        : "waiting on Chantelle's smoke break";
      b.heading = c.mode === "smoke"
        ? Math.atan2(-(c.x - b.x), -(c.z - b.z)) : Math.PI / 2;
    }
    const rig = this.brockPerson;
    rig.group.position.set(
      b.x, groundY(b.x, b.z) + (b.mode === "walk"
        ? Math.abs(Math.sin(b.phase)) * 0.025 : 0), b.z);
    rig.group.rotation.y = b.heading;
    if (b.mode === "walk") {
      animateWalk(rig, b.phase, 0.9);
    } else {
      rig.armL.rotation.set(-0.55, 0, 0.5);
      rig.armR.rotation.set(-0.55, 0, -0.5);
      rig.elbowL.rotation.x = 1.85;
      rig.elbowR.rotation.x = 1.95;
      rig.legL.rotation.x = 0.08;
      rig.legR.rotation.x = -0.08;
      rig.kneeL.rotation.x = -0.1;
      rig.kneeR.rotation.x = -0.18;
      rig.head.rotation.y = sheeshing
        ? Math.sin(this.elapsed * 9) * 0.22 : 0;
      rig.torso.rotation.x = -0.04;
      animateIdle(rig, this.elapsed, 4, 0.55, { arms: false, head: sheeshing });
    }
    this.brockSheesh.position.set(
      b.x, groundY(b.x, b.z) + 2.35, b.z);
  }
  private updateBryant(dt: number) {
    const b = this.bryantState;
    const rig = this.bryant;
    b.bumpCd = Math.max(0, b.bumpCd - dt);
    const spot = this.playerSpot();
    const px = spot.x;
    const pz = spot.z;
    const pDist = this.playerContactDist(b.x, b.z);
    const pSpeed = spot.speed;
    if (this.running && b.bumpCd <= 0 &&
        pDist < (spot.inSemi ? 1.6 : 1.3) && pSpeed > 0.6) {
      b.bumpCd = 6;
      b.pauseT = 1.6;
      b.x += (b.x - px) * 0.8;
      b.z += (b.z - pz) * 0.8;
      this.penalize(3);
      this.bark("pedestrian");
      this.showToast("You clipped Bryant — he stumbled, kept his Bud Light upright (−3 safety)", true);
    }
    if (b.pauseT > 0) {
      // stopped at a pallet: bends, checks the label, straightens a corner
      b.pauseT -= dt;
      b.workT += dt;
      b.label = "checking freight in the staging lanes";
      rig.group.position.set(b.x, 0, b.z);
      rig.group.rotation.y = b.dir > 0 ? Math.PI : 0; // face the freight (south)
      const bend = Math.sin(Math.min(1, b.workT / 1.2) * Math.PI) * 0.34;
      rig.torso.rotation.x = -bend;
      rig.armL.rotation.x = 0.55 + bend * 0.8;
      rig.armR.rotation.x = 0.3;
      rig.armL.position.z = -bend * 0.32;
      rig.armR.position.z = -bend * 0.32;
      rig.head.position.z = -bend * 0.42;
      rig.head.position.y = 1.62 - bend * 0.18;
      rig.legL.rotation.x = 0.12;
      rig.legR.rotation.x = -0.12;
      rig.kneeL.rotation.x = -0.3;
      rig.kneeR.rotation.x = -0.18;
      rig.elbowL.rotation.x = 0.35 + bend * 0.5;
      rig.elbowR.rotation.x = 0.6; // Bud Light held clear
      rig.head.rotation.x = -bend * 0.7;
      if (b.pauseT <= 0) b.workT = 0;
      return;
    }
    rig.torso.rotation.x = -0.06; // tired shuffle posture
    rig.head.rotation.x = -0.12;
    rig.armL.position.z = 0;
    rig.armR.position.z = 0;
    rig.head.position.set(0, 1.62, 0);
    // sidestep the truck instead of getting flattened
    let targetZ = 15.2;
    if (pDist < 3.2) targetZ = pz > b.z ? 13.9 : 16.4;
    const speed = pDist < 2.2 ? 0.35 : 1.25;
    b.x += b.dir * speed * dt;
    b.z += (targetZ - b.z) * Math.min(1, dt * 2.2);
    b.phase += dt * speed * 4.6;
    b.label = "working the staging lanes";
    if (b.x > 25) { b.dir = -1; b.pauseT = 3.2; }
    if (b.x < -25) { b.dir = 1; b.pauseT = 3.2; }
    // regular work stops along the lanes
    if (Math.abs(((b.x + 27) % 9) - 4.5) < speed * dt * 0.6 && pDist > 3.5) {
      b.pauseT = 2.6 + rnd() * 1.6;
    }
    rig.group.position.set(b.x, Math.abs(Math.sin(b.phase)) * 0.025, b.z);
    rig.group.rotation.y = b.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    animateWalk(rig, b.phase, 0.85);
    rig.armR.rotation.x *= 0.35; // Bud Light hand stays steadier
    rig.elbowR.rotation.x = 0.62; // can carried at waist height
  }

  /**
   * Chantelle runs the dock from the center stand — typing, radio,
   * clipboard, watching the doors — then, all the time, slips out to
   * the ramp for a smoke and walks back.
   */
  private updateChantelle(dt: number) {
    const c = this.chantelleState;
    const rig = this.chantelle;
    c.bumpCd = Math.max(0, c.bumpCd - dt);
    c.sidestepT = Math.max(0, c.sidestepT - dt);
    const spot = this.playerSpot();
    const px = spot.x;
    const pz = spot.z;
    const pDist = this.playerContactDist(c.x, c.z);
    const pSpeed = spot.speed;
    if (this.running && c.bumpCd <= 0 && c.mode !== "stand" &&
        pDist < (spot.inSemi ? 1.6 : 1.25) && pSpeed > 0.6) {
      c.bumpCd = 7;
      c.sidestepT = 1.1;
      c.x += (c.x - px) * 0.7;
      c.z += (c.z - pz) * 0.7;
      this.penalize(2);
      this.showToast(`Chantelle sidestepped your truck — "Watch it, ${this.hostlerName()}." (−2 safety)`, true);
    }

    if (c.mode === "dance") {
      // dance break at the dock stand (David) — the boombox is
      // right there, she's not made of stone
      c.label = "dancing at the dock stand 🎶";
      c.t -= dt;
      c.phase += dt;
      const beat = c.phase * 6.4;
      const stepX = Math.sin(beat * 0.5) * 0.34;
      rig.group.position.set(
        CHANTELLE_HOME.x + stepX,
        DOCK_STAND.platformY + Math.abs(Math.sin(beat)) * 0.055,
        CHANTELLE_HOME.z + 0.25);
      rig.group.rotation.y = Math.PI + Math.sin(beat * 0.5) * 0.5;
      rig.group.rotation.z = Math.sin(beat) * 0.06;
      rig.torso.rotation.z = Math.sin(beat) * 0.13; // hip sway
      rig.torso.rotation.x = -0.04;
      rig.armL.rotation.x = 2.45 + Math.sin(beat) * 0.5; // clipboard up
      rig.armR.rotation.x = 2.45 - Math.sin(beat) * 0.5;
      rig.armL.rotation.z = 0.4 + Math.cos(beat) * 0.25;
      rig.armR.rotation.z = -0.4 - Math.cos(beat) * 0.25;
      rig.legL.rotation.x = Math.sin(beat) * 0.45;
      rig.legR.rotation.x = -Math.sin(beat) * 0.45;
      rig.elbowL.rotation.x = 0.5 + Math.max(0, Math.sin(beat)) * 0.7;
      rig.elbowR.rotation.x = 0.5 + Math.max(0, -Math.sin(beat)) * 0.7;
      rig.kneeL.rotation.x = -(0.18 + Math.max(0, Math.cos(beat)) * 0.55);
      rig.kneeR.rotation.x = -(0.18 + Math.max(0, -Math.cos(beat)) * 0.55);
      rig.head.rotation.z = Math.sin(beat) * 0.16;
      rig.head.rotation.x = -0.1;
      this.chantelleCig.visible = false;
      this.chantelleSmoke.visible = false;
      if (c.t <= 0) {
        c.mode = "stand";
        c.danceCd = this.radioStation !== "off"
          ? 24 + rnd() * 14 : 48 + rnd() * 24;
        rig.group.rotation.z = 0;
        rig.torso.rotation.z = 0;
        rig.armL.rotation.z = 0;
        rig.armR.rotation.z = 0;
      }
      return;
    }
    if (c.mode === "stand") {
      c.label = "at the dock stand";
      c.t -= dt;
      c.danceCd -= dt * (this.radioStation !== "off" ? 1.6 : 1);
      if (c.danceCd <= 0 && this.running) {
        c.mode = "dance";
        c.t = 9;
        const px2 = this.playerSpot().x;
        const pz2 = this.playerSpot().z;
        if (Math.hypot(px2 - c.x, pz2 - c.z) < 22) {
          this.showToast(
            this.radioStation !== "off"
              ? "Chantelle's dancing at the stand — radio's got her 🎶"
              : "Chantelle's dancing at the stand, no music required 🎶",
            false);
        }
        return;
      }
      c.phase += dt;
      rig.group.position.set(CHANTELLE_HOME.x, DOCK_STAND.platformY, CHANTELLE_HOME.z);
      // faces south over the dock, glancing door to door
      rig.group.rotation.y = Math.PI + Math.sin(c.phase * 0.45) * 0.55;
      rig.legL.rotation.x = 0.05;
      rig.legR.rotation.x = -0.05;
      rig.torso.rotation.x = -0.08;
      const cycle = c.phase % 11;
      if (cycle > 8.2) {
        // radio check
        rig.armR.rotation.x = 2.25;
        rig.elbowR.rotation.x = 1.6; // radio to her ear
        rig.armL.rotation.x = 0.7;
        rig.elbowL.rotation.x = 0.8;
        rig.head.rotation.z = 0.16;
      } else if (cycle > 5.6) {
        // clipboard check
        rig.armL.rotation.x = 1.05;
        rig.elbowL.rotation.x = 0.65; // clipboard up to read
        rig.armR.rotation.x = 0.55 + Math.sin(c.phase * 7) * 0.08;
        rig.elbowR.rotation.x = 0.9;
        rig.head.rotation.x = -0.32;
        rig.head.rotation.z = 0;
      } else {
        // typing at the monitor
        rig.armL.rotation.x = 0.55 + Math.sin(c.phase * 11) * 0.07;
        rig.armR.rotation.x = 0.55 + Math.cos(c.phase * 12.3) * 0.07;
        rig.elbowL.rotation.x = 0.85; // forearms level at keyboard
        rig.elbowR.rotation.x = 0.85;
        rig.head.rotation.x = -0.1;
        rig.head.rotation.z = Math.sin(c.phase * 0.8) * 0.05;
      }
      animateIdle(rig, this.elapsed, 5, 0.5, { arms: false, head: false });
      this.chantelleCig.visible = false;
      this.chantelleSmoke.visible = false;
      if (c.t <= 0 && this.running) {
        c.mode = "toSmoke";
        c.leg = 1;
        c.label = "heading out to the ramp";
        this.showToast("Chantelle's off to the ramp for a smoke — again", false);
      }
      return;
    }

    if (c.mode === "smoke") {
      c.label = "smoking at the ramp";
      c.t -= dt;
      c.phase += dt;
      rig.group.position.set(SMOKE_SPOT.x, groundY(SMOKE_SPOT.x, SMOKE_SPOT.z), SMOKE_SPOT.z);
      rig.group.rotation.y = -Math.PI / 2 + Math.sin(c.phase * 0.4) * 0.25; // faces the dock
      rig.legL.rotation.x = 0.14;
      rig.legR.rotation.x = -0.1;
      rig.torso.rotation.x = -0.05;
      rig.torso.rotation.z = 0.06; // leaning on the rail
      const drag = (c.phase % 4.2) < 1.15;
      rig.armR.rotation.x = drag ? 1.15 : 0.5;
      rig.armR.rotation.z = drag ? -0.25 : 0;
      rig.elbowR.rotation.x = drag ? 1.75 : 0.75; // cig to lips
      rig.armL.rotation.x = 0.45;
      rig.elbowL.rotation.x = 0.85; // clipboard tucked
      rig.kneeL.rotation.x = -0.2;
      rig.kneeR.rotation.x = -0.08;
      rig.head.rotation.x = drag ? 0.18 : -0.05;
      this.chantelleCig.visible = true;
      this.chantelleSmoke.visible = !drag;
      if (!drag) {
        const grow = ((c.phase % 4.2) - 1.15) / 3.05;
        this.chantelleSmoke.scale.setScalar(0.55 + grow * 1.15);
        this.chantelleSmoke.position.y = 1.68 + grow * 0.35;
      }
      if (c.t <= 0) {
        c.mode = "return";
        c.leg = CHANTELLE_PATH.length - 2;
        c.label = "heading back to the stand";
        this.chantelleCig.visible = false;
        this.chantelleSmoke.visible = false;
      }
      return;
    }

    // walking the path out or back
    const target = CHANTELLE_PATH[c.leg];
    if (!target) {
      c.mode = "stand";
      c.t = 16 + rnd() * 8;
      return;
    }
    const dx = target[0] - c.x;
    const dz = target[1] - c.z;
    const dist = Math.hypot(dx, dz);
    const speed = c.sidestepT > 0 ? 0.7 : 1.68;
    if (dist < 0.32) {
      if (c.mode === "toSmoke") {
        c.leg += 1;
        if (c.leg >= CHANTELLE_PATH.length) {
          c.mode = "smoke";
          c.t = 11;
          c.x = SMOKE_SPOT.x;
          c.z = SMOKE_SPOT.z;
        }
      } else {
        c.leg -= 1;
        if (c.leg < 0) {
          c.mode = "stand";
          c.t = 15 + rnd() * 9;
          c.x = CHANTELLE_HOME.x;
          c.z = CHANTELLE_HOME.z;
        }
      }
      return;
    }
    c.x += (dx / dist) * speed * dt;
    c.z += (dz / dist) * speed * dt;
    const desired = Math.atan2(-dx, -dz);
    let diff = desired - c.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    c.heading += THREE.MathUtils.clamp(diff, -dt * 5, dt * 5);
    c.phase += dt * speed * 5.2;
    // step down off the platform at the start, back up at the end
    const nearStand = Math.hypot(c.x - DOCK_STAND.x, c.z - DOCK_STAND.z) < 2.1;
    const y = nearStand
      ? DOCK_STAND.platformY * Math.max(0, 1 - Math.hypot(c.x - CHANTELLE_HOME.x, c.z - CHANTELLE_HOME.z) / 2.1)
      : groundY(c.x, c.z);
    rig.group.position.set(c.x, y + Math.abs(Math.sin(c.phase)) * 0.03, c.z);
    rig.group.rotation.y = c.heading;
    rig.torso.rotation.x = -0.04;
    rig.head.rotation.x = 0;
    rig.head.rotation.z = 0;
    animateWalk(rig, c.phase, 1);
    rig.armL.rotation.x *= 0.4; // clipboard hand
  }

  private jonCelebrate(goal: boolean) {
    this.jonState.celebrateT = 4.2;
    if (this.supIsDamien) {
      // Jon's off — Damien celebrates with the little arm up
      this.jonState.banner = {
        text: goal
          ? "🎉 Damien: “Cutoff made! Little arm, big results!”"
          : "🎉 Damien: “That's the work, team — keep it rolling!”",
        id: Date.now() + Math.random(),
      };
    } else {
      this.jonState.banner = {
        text: goal
          ? "🎉 Jon: “We made cutoff! I'm vanilla baby! I'm vanilla baby!”"
          : "🎉 Jon: “Great work, team! I'm vanilla baby!”",
        id: Date.now() + Math.random(),
      };
      this.events.onJon(goal ? "jon-1" : "jon-0");
    }
    this.emitHud();
  }

  private updateJon(dt: number) {
    // outfit rotation is authority-driven in co-op (synced outfitIdx)
    const jon = this.jon;
    if (!jon) return;
    const js = this.jonState;
    js.phase += dt;
    js.celebrateT = Math.max(0, js.celebrateT - dt);
    // When Brendon is picked Damien replaces Jon entirely — Jon's
    // off tonight, this rig stays hidden.
    if (this.supIsDamien) { jon.group.visible = false; return; }
    jon.group.visible = true;
    const px = this.playerSpot().x;
    const pz = this.playerSpot().z;
    const near = Math.hypot(px - js.x, pz - js.z) < 3;

    // outfit rotation: every ~30s Jon spin-changes on the spot
    if (this.syncAuthority || !this.running) js.outfitT -= dt;
    if (js.outfitT <= 0 && js.spinT <= 0) {
      js.spinT = 0.9;
      js.spinSwapped = false;
      js.outfitT = 30;
    }
    if (js.spinT > 0) {
      js.spinT -= dt;
      if (!js.spinSwapped && js.spinT < 0.45) {
        js.spinSwapped = true;
        js.outfitIdx = (js.outfitIdx + 1) % JON_OUTFITS.length;
        this.buildJon(); // new outfit, same Jon
        return; // fresh rig animates next frame
      }
    }

    // Jon dances (David): a break every ~26s, bigger when the team
    // scores, arms up for the outfit spin. Clipboard stays in hand.
    const dancing = js.celebrateT > 0 || js.spinT > 0 ||
      (js.phase % 26) < 6.5;
    if (dancing) {
      const beat = js.phase * (js.celebrateT > 0 ? 7.5 : 5.6);
      const bounce = Math.abs(Math.sin(beat)) * 0.09;
      jon.group.position.set(js.x, bounce, js.z);
      const spin = js.spinT > 0
        ? (0.9 - js.spinT) / 0.9 * Math.PI * 2
        : Math.sin(js.phase * 0.9) * 0.7;
      jon.group.rotation.set(
        Math.sin(beat) * 0.05,
        (near ? Math.atan2(-(px - js.x), -(pz - js.z)) : js.heading) + spin,
        Math.sin(beat) * 0.09);
      // arms pump overhead, alternating; clipboard rides along
      jon.armL.rotation.x = 2.5 + Math.sin(beat) * 0.55;
      jon.armR.rotation.x = 2.5 - Math.sin(beat) * 0.55;
      jon.armL.rotation.z = 0.35 + Math.cos(beat) * 0.2;
      jon.armR.rotation.z = -0.35 - Math.cos(beat) * 0.2;
      jon.legL.rotation.x = Math.sin(beat) * 0.42;
      jon.legR.rotation.x = -Math.sin(beat) * 0.42;
      jon.elbowL.rotation.x = 0.45 + Math.max(0, Math.sin(beat)) * 0.75;
      jon.elbowR.rotation.x = 0.45 + Math.max(0, -Math.sin(beat)) * 0.75;
      jon.kneeL.rotation.x = -(0.2 + Math.max(0, Math.cos(beat)) * 0.6);
      jon.kneeR.rotation.x = -(0.2 + Math.max(0, -Math.cos(beat)) * 0.6);
      jon.head.rotation.x = -0.12 + Math.sin(beat * 2) * 0.06;
      jon.head.rotation.z = Math.sin(beat) * 0.14;
      jon.torso.rotation.z = Math.sin(beat) * 0.08;
      return;
    }
    jon.torso.rotation.z = 0;
    // Random roam (David): Jon wanders the dock — picks a random
    // spot, walks there facing his travel, clipboard pause, then
    // somewhere else. Authority (or menu) drives the walking so
    // co-op clients just glide him to the synced position.
    const sway = Math.sin(js.phase * 0.8) * 0.02;
    const canRoam = this.syncAuthority || !this.running;
    const dx = js.tx - js.x;
    const dz = js.tz - js.z;
    const dist = Math.hypot(dx, dz);
    if (canRoam && js.pauseT <= 0 && dist > 0.5) {
      const speed = 1.28;
      js.x += (dx / dist) * speed * dt;
      js.z += (dz / dist) * speed * dt;
      js.heading = Math.atan2(-dx, -dz);
      js.walkPhase += dt * speed * 4.6;
      jon.group.position.set(
        js.x, Math.abs(Math.sin(js.walkPhase)) * 0.035, js.z);
      jon.group.rotation.set(0, js.heading, 0);
      animateWalk(jon, js.walkPhase, 0.9);
      jon.armL.rotation.x = 0.55; // clipboard carried
      jon.elbowL.rotation.x = 0.75;
      jon.head.rotation.x = 0;
      jon.head.rotation.z = 0;
      return;
    }
    if (canRoam) {
      if (dist <= 0.5 && js.pauseT <= 0) {
        js.pauseT = rr(3, 7);
      } else if (js.pauseT > 0) {
        js.pauseT -= dt;
        if (js.pauseT <= 0) {
          // next random spot, never the same corner twice
          const spots: Array<[number, number]> = [
            [6, -4], [24, -14], [30, 8], [12, 16], [-8, 14],
            [-24, 10], [-32, 23], [4, -13], [18, 2], [-16, -14],
            [34, -16], [-30, -6],
          ];
          let next = pick(spots);
          if (Math.hypot(next[0] - js.x, next[1] - js.z) < 8) {
            next = pick(spots);
          }
          js.tx = next[0] + rr(-1.5, 1.5);
          js.tz = next[1] + rr(-1.5, 1.5);
        }
      }
    }
    // paused: watches the sort, clipboard checks, faces you if close
    jon.group.position.set(js.x, 0, js.z);
    jon.group.rotation.set(0, near
      ? Math.atan2(-(px - js.x), -(pz - js.z))
      : js.heading, sway);
    const check = Math.max(0, Math.sin(js.phase * 0.45)) ** 3;
    jon.armL.rotation.x = 0.35 + check * 0.55; // clipboard up
    jon.armR.rotation.x = 0.08;
    jon.armL.rotation.z = -0.09;
    jon.armR.rotation.z = 0.09;
    jon.legL.rotation.x = 0.05;
    jon.legR.rotation.x = -0.05;
    jon.elbowL.rotation.x = 0.45 + check * 0.5;
    jon.elbowR.rotation.x = 0.3;
    jon.kneeL.rotation.x = -0.12;
    jon.kneeR.rotation.x = -0.08;
    jon.head.rotation.x = check * 0.28; // glances at the board
    jon.head.rotation.z = 0;
    animateIdle(jon, this.elapsed, 7, 0.5, { arms: false, head: false });
  }

  private hitBrendon(fromX: number, fromZ: number, power: number) {
    const s = this.supState;
    if (s.hitCd > 0 || s.mode === "stumble") return;
    s.hits += 1;
    s.hitCd = 7;
    s.mode = "stumble";
    s.t = 0;
    s.pointT = 0;
    const dx = s.x - fromX;
    const dz = s.z - fromZ;
    const d = Math.max(0.2, Math.hypot(dx, dz));
    const kick = Math.min(3.2, 1.4 + power * 0.55);
    s.vx = (dx / d) * kick;
    s.vz = (dz / d) * kick;
    // big, escalating safety hit — this is the supervisor, not a bollard
    const penalty = Math.min(45, 18 + (s.hits - 1) * 9);
    this.violations += 1;
    this.penalize(penalty);
    this.score = Math.max(0, this.score - penalty * 5);
    this.audio.thud(true);
    this.audio.clank();
    this.bark("hitBrendon", true);
    this.showToast(
      s.hits === 1
        ? `⚠ STRUCK SUPERVISOR — major safety violation (−${penalty} safety). Write-up #1`
        : `⚠ STRUCK SUPERVISOR AGAIN — write-up #${s.hits} (−${penalty} safety)`,
      true,
    );
    this.emitHud();
  }

  private updateSupervisor(dt: number) {
    const s = this.supState;
    s.hitCd = Math.max(0, s.hitCd - dt);
    const sup = this.activeSup();

    // ---- can the player hit him? Only with the vehicle they're
    // actually in (forklift body/forks, semi + coupled van) or a
    // shove on foot — never the parked lift while they're out in
    // the yard driving the semi (David).
    if (this.running && s.hitCd <= 0 && s.mode !== "stumble") {
      const spot = this.playerSpot();
      const reach = spot.onFoot ? 0.72 : spot.inSemi ? 1.6 : 1.45;
      const speedNeed = spot.onFoot ? 0.75 : 0.35;
      if (this.playerContactDist(s.x, s.z) < reach &&
          spot.speed > speedNeed) {
        this.hitBrendon(spot.x, spot.z, spot.speed);
        if (spot.inSemi) this.hostler.speed *= 0.35;
        else if (!spot.onFoot) this.speed *= 0.35;
      }
    }

    if (s.mode === "stumble") {
      // knocked staggering, arms windmilling, hair everywhere
      s.t += dt;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.vx *= Math.max(0, 1 - dt * 2.6);
      s.vz *= Math.max(0, 1 - dt * 2.6);
      s.x = THREE.MathUtils.clamp(s.x, -38, 38);
      s.z = THREE.MathUtils.clamp(s.z, -24.5, 24);
      const wob = Math.sin(s.t * 11) * Math.max(0, 0.5 - s.t * 0.32);
      sup.group.position.set(s.x, Math.abs(Math.sin(s.t * 9)) * 0.05, s.z);
      sup.group.rotation.z = wob;
      sup.group.rotation.x = Math.sin(s.t * 7) * 0.18;
      // arms windmill up in front (positive x = forward for -Z facing)
      sup.armL.rotation.x = 2.6 + Math.sin(s.t * 13) * 0.7;
      sup.armR.rotation.x = 2.6 - Math.sin(s.t * 13) * 0.7;
      sup.legL.rotation.x = Math.sin(s.t * 10) * 0.6;
      sup.legR.rotation.x = -Math.sin(s.t * 10) * 0.6;
      sup.elbowL.rotation.x = 0.4 + Math.max(0, Math.sin(s.t * 13)) * 0.8;
      sup.elbowR.rotation.x = 0.4 + Math.max(0, -Math.sin(s.t * 13)) * 0.8;
      sup.kneeL.rotation.x = -(0.25 + Math.max(0, Math.cos(s.t * 10)) * 0.7);
      sup.kneeR.rotation.x = -(0.25 + Math.max(0, -Math.cos(s.t * 10)) * 0.7);
      if (s.t > 1.5) {
        s.mode = this.supIsDamien ? "storm" : "vape"; // Damien doesn't vape
        s.t = 0;
        sup.group.rotation.set(0, sup.group.rotation.y, 0);
        this.supVape.visible = !this.supIsDamien;
      }
      return;
    }
    if (s.mode === "vape") {
      // glares at you, takes a huge rip, blows a cloud
      s.t += dt;
      const px = this.playerSpot().x;
      const pz = this.playerSpot().z;
      sup.group.position.set(s.x, 0, s.z);
      sup.group.rotation.y = Math.atan2(-(px - s.x), -(pz - s.z));
      sup.armR.rotation.x = s.t < 1.1 ? 1.15 : 0.7; // vape to mouth, then down
      sup.elbowR.rotation.x = s.t < 1.1 ? 1.85 : 0.7; // forearm folds up
      sup.armL.rotation.x = 0.5;
      sup.elbowL.rotation.x = 0.65;
      sup.kneeL.rotation.x = -0.14;
      sup.kneeR.rotation.x = -0.08;
      sup.head.rotation.x = s.t < 1.1 ? 0.22 : -0.08;
      sup.legL.rotation.x = 0.12;
      sup.legR.rotation.x = -0.12;
      animateIdle(sup, this.elapsed, 6, 0.6, { arms: false, head: false });
      const cloudT = (s.t - 1.05) / 1.5;
      if (cloudT > 0) {
        this.supCloud.visible = true;
        const grow = Math.min(1, cloudT);
        this.supCloud.scale.setScalar(0.4 + grow * 1.5);
        this.supCloud.position.y = 1.62 + grow * 0.45;
        this.supCloud.rotation.y = sup.group.rotation.y;
      }
      if (s.t > 2.7) {
        s.mode = "storm";
        s.t = 0;
        this.supVape.visible = false;
        this.supCloud.visible = false;
        s.dir = px > s.x ? -1 : 1; // storms off away from you
      }
      return;
    }
    if (s.mode === "storm") {
      // storms back to his patrol route ON FOOT (David: no more
      // sliding/teleporting back to what he was doing)
      s.t += dt;
      const route = Game.SUP_ROUTE;
      let best = 0;
      let bestD = Infinity;
      route.forEach(([rx, rz], i) => {
        const d = Math.hypot(rx - s.x, rz - s.z);
        if (d < bestD) { bestD = d; best = i; }
      });
      const target = route[best] ?? [0, -20.5];
      const dx = target[0] - s.x;
      const dz = target[1] - s.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.5) {
        s.x += (dx / dist) * 2.4 * dt;
        s.z += (dz / dist) * 2.4 * dt;
        s.heading = Math.atan2(-dx, -dz);
        s.phase += dt * 9;
        sup.group.position.set(s.x, Math.abs(Math.sin(s.phase)) * 0.04, s.z);
        sup.group.rotation.y = s.heading;
        animateWalk(sup, s.phase, 1);
        sup.armL.rotation.x = 0.85;
        sup.elbowL.rotation.x = 0.65;
        sup.head.rotation.x = -0.1;
      }
      if (dist <= 0.5 || s.t > 25) {
        s.leg = best;
        s.mode = "patrol";
        s.t = 0;
      }
      return;
    }
    if (this.supIsDamien && this.jonState.celebrateT > 0) {
      // Damien celebrates in place — little arm pumping highest
      const beat = this.elapsed * 7.5;
      sup.group.position.set(
        s.x, Math.abs(Math.sin(beat)) * 0.08, s.z);
      sup.group.rotation.y =
        Math.atan2(-(this.playerSpot().x - s.x), -(this.playerSpot().z - s.z));
      sup.group.rotation.z = Math.sin(beat) * 0.07;
      sup.armL.rotation.x = 2.4 + Math.sin(beat) * 0.5;
      sup.armR.rotation.x = 2.7 - Math.sin(beat) * 0.6;
      sup.legL.rotation.x = Math.sin(beat) * 0.4;
      sup.legR.rotation.x = -Math.sin(beat) * 0.4;
      sup.elbowL.rotation.x = 0.5 + Math.max(0, Math.sin(beat)) * 0.8;
      sup.elbowR.rotation.x = 0.5 + Math.max(0, -Math.sin(beat)) * 0.8;
      sup.kneeL.rotation.x = -(0.2 + Math.max(0, Math.cos(beat)) * 0.55);
      sup.kneeR.rotation.x = -(0.2 + Math.max(0, -Math.cos(beat)) * 0.55);
      sup.head.rotation.z = Math.sin(beat) * 0.12;
      return;
    }
    if (s.mode === "dance") {
      // occasionally Brendon comes up to the stand and dances
      // (David) — supervisor's got moves, clipboard and all.
      // Damien does the same with the little arm pumping highest.
      s.t += dt;
      const spotX = 2.7;
      const spotZ = -5.6;
      const dx = spotX - s.x;
      const dz = spotZ - s.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.45) {
        // walks to the stand facing where he's going (the old
        // +PI facing walked him there BACKWARDS — David)
        s.x += (dx / dist) * 1.9 * dt;
        s.z += (dz / dist) * 1.9 * dt;
        s.heading = Math.atan2(-dx, -dz);
        s.phase += dt * 7;
        sup.group.position.set(s.x, Math.abs(Math.sin(s.phase)) * 0.035, s.z);
        sup.group.rotation.y = s.heading;
        sup.group.rotation.z = 0;
        animateWalk(sup, s.phase, 0.95);
        sup.armL.rotation.x = 0.85;
        sup.elbowL.rotation.x = 0.65;
        s.pauseT = 0;
        return;
      }
      s.pauseT += dt;
      const beat = this.elapsed * 7;
      sup.group.position.set(
        s.x, Math.abs(Math.sin(beat)) * 0.085, s.z);
      sup.group.rotation.y = Math.PI +
        Math.sin(this.elapsed * 0.9) * 0.65;
      sup.group.rotation.z = Math.sin(beat) * 0.08;
      sup.armL.rotation.x = 2.5 + Math.sin(beat) * 0.55;
      sup.armR.rotation.x = (this.supIsDamien ? 2.75 : 2.5) -
        Math.sin(beat) * 0.6;
      sup.armL.rotation.z = 0.38 + Math.cos(beat) * 0.22;
      sup.armR.rotation.z = -0.38 - Math.cos(beat) * 0.22;
      sup.legL.rotation.x = Math.sin(beat) * 0.48;
      sup.legR.rotation.x = -Math.sin(beat) * 0.48;
      sup.elbowL.rotation.x = 0.45 + Math.max(0, Math.sin(beat)) * 0.75;
      sup.elbowR.rotation.x = 0.45 + Math.max(0, -Math.sin(beat)) * 0.75;
      sup.kneeL.rotation.x = -(0.2 + Math.max(0, Math.cos(beat)) * 0.6);
      sup.kneeR.rotation.x = -(0.2 + Math.max(0, -Math.cos(beat)) * 0.6);
      sup.head.rotation.z = Math.sin(beat) * 0.15;
      sup.head.rotation.x = -0.1;
      if (s.pauseT > 7.5) {
        s.mode = "storm";
        s.t = 0;
        s.danceCd = 75 + rnd() * 55;
        sup.group.rotation.z = 0;
        sup.armL.rotation.z = 0;
        sup.armR.rotation.z = 0;
      }
      return;
    }
    sup.group.rotation.z = 0;
    if (this.running) {
      s.danceCd -= dt;
      if (s.danceCd <= 0 && s.pointT <= 0) {
        s.mode = "dance";
        s.t = 0;
        const px2 = this.playerSpot().x;
        const pz2 = this.playerSpot().z;
        if (Math.hypot(px2 - s.x, pz2 - s.z) < 30) {
          this.showToast(
            this.supIsDamien
              ? "Damien's coming up to dance — little arm, big moves"
              : "Brendon's coming up to dance — supervisor's got moves",
            false);
        }
        return;
      }
    }
    if (s.pointT > 0) {
      s.pointT -= dt;
      // stops, points at you, yells (Damien points with the
      // smaller arm — it still counts)
      sup.armR.rotation.x = 1.5;
      sup.elbowR.rotation.x = 0.12; // pointing arm near-straight
      sup.armL.rotation.x = 0.5;
      sup.elbowL.rotation.x = 0.7;
      sup.kneeL.rotation.x = -0.16;
      sup.kneeR.rotation.x = -0.1;
      const dx = this.playerSpot().x - s.x;
      const dz = this.playerSpot().z - s.z;
      sup.group.position.set(s.x, 0, s.z);
      sup.group.rotation.y = Math.atan2(-dx, -dz);
      sup.head.rotation.x = Math.sin(this.elapsed * 9) * 0.07;
      return;
    }
    // Patrol loop (David): along the north doors, down the west
    // aisle, across to the office on the other side, pause at the
    // office door, then back through the middle — always walking,
    // always facing where he's going.
    const route = Game.SUP_ROUTE;
    const target = route[s.leg % route.length] ?? [0, -20.5];
    const dx = target[0] - s.x;
    const dz = target[1] - s.z;
    const dist = Math.hypot(dx, dz);
    if (s.pauseT > 0) {
      s.pauseT -= dt;
      sup.group.position.set(s.x, 0, s.z);
      // at the office door he looks in; elsewhere he scans the dock
      sup.group.rotation.y = s.leg % route.length === 5
        ? Math.PI : s.heading + Math.sin(this.elapsed * 0.5) * 0.5;
      sup.armL.rotation.x = 0.85;
        sup.elbowL.rotation.x = 0.65;
      sup.armR.rotation.x = 0.1;
      sup.head.rotation.x = 0.08;
      return;
    }
    if (dist < 0.55) {
      s.leg = (s.leg + 1) % route.length;
      // linger at the office (leg 5) and the stand corner
      s.pauseT = s.leg % route.length === 5 ? 4.5
        : rnd() < 0.35 ? rr(1.2, 2.6) : 0;
      return;
    }
    s.x += (dx / dist) * 1.18 * dt;
    s.z += (dz / dist) * 1.18 * dt;
    s.heading = Math.atan2(-dx, -dz);
    s.phase += dt * 5.6;
    sup.group.position.set(s.x, Math.abs(Math.sin(s.phase)) * 0.03, s.z);
    sup.group.rotation.y = s.heading;
    animateWalk(sup, s.phase, 0.78);
    sup.armL.rotation.x = 0.85;
        sup.elbowL.rotation.x = 0.65; // clipboard up
    sup.head.rotation.x = 0;
  }

  /** Supervisor patrol: north doors -> west aisle -> office door
   *  (other side of the building) -> back through the middle. */
  private static SUP_ROUTE: Array<[number, number]> = [
    [16, -20.5], [-14, -20.5], [-30, -16], [-34, -2],
    [-34, 14], [-33, 24.2], [-26, 18], [-12, 13],
    [0, 2], [8, -12],
  ];

  private updatePedestrian(dt: number) {
    const p = this.pedState;
    if (!p.active) {
      p.t -= dt;
      if (p.t <= 0 && this.running) {
        p.active = true;
        p.dir = rnd() > 0.5 ? 1 : -1;
        p.x = p.dir > 0 ? -10 : 10;
        this.pedestrian.group.visible = true;
      }
      return;
    }
    p.x += p.dir * dt * 1.35;
    p.phase += dt * 6;
    this.pedestrian.group.position.set(p.x, Math.abs(Math.sin(p.phase)) * 0.035, 12.4);
    this.pedestrian.group.rotation.y = p.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    animateWalk(this.pedestrian, p.phase, 1);
    if (Math.abs(p.x) > 11) {
      p.active = false;
      p.t = rr(24, 44);
      this.pedestrian.group.visible = false;
    }
  }

  private updateRemotes(dt: number) {
    let remoteIdx = 0;
    for (const remote of this.remotes.values()) {
      remoteIdx++;
      const onFoot = remote.mode.startsWith("foot");
      const flying = ["drone", "heli", "bubble", "huey", "plane"].includes(remote.mode);
      // legacy clients flagged the heli with tilt=1 on mode "drone"
      const legacyHeli = remote.mode === "drone" && remote.tilt > 0.9;
      const isHeli = remote.mode === "heli" || legacyHeli;
      const isBubble = remote.mode === "bubble";
      const isHuey = remote.mode === "huey";
      const isPlane = remote.mode === "plane";
      const heliLike = isHeli || isBubble || isHuey;
      const remoteHeliRig = isBubble ? remote.bubbleRig
        : isHuey ? remote.hueyRig : remote.heliRig;
      const active = flying
        ? (isPlane ? remote.planeRig.group
          : heliLike ? remoteHeliRig.group : remote.droneRig.group)
        : remote.mode === "hostler"
          ? remote.hostlerRig.group
          : onFoot
            ? remote.walker.group
            : remote.rig.group;
      remote.activeGroup = active;
      remote.rig.group.visible = remote.mode === "drive";
      remote.hostlerRig.group.visible = remote.mode === "hostler";
      remote.walker.group.visible = onFoot || flying;
      remote.pilotGear.group.visible = flying;
      remote.droneRig.group.visible = flying && !heliLike && !isPlane;
      remote.heliRig.group.visible = flying && isHeli;
      remote.bubbleRig.group.visible = flying && isBubble;
      remote.hueyRig.group.visible = flying && isHuey;
      remote.planeRig.group.visible = flying && isPlane;
      if (flying) {
        // altitude rides forkH; rotors spin, strobe blinks
        remote.target.y = Math.max(remote.forkH, 0.55);
        const strobeOn = (this.elapsed * 1.4) % 1 < 0.08 ? 4 : 0.4;
        if (isPlane) {
          remote.planeRig.prop.rotation.z += dt * 55;
          (remote.planeRig.strobe.material as THREE.MeshStandardMaterial)
            .emissiveIntensity = strobeOn;
        } else if (heliLike) {
          const spin = isBubble ? 34 : isHuey ? 38 : 47;
          remoteHeliRig.mainRotor.rotation.y += dt * spin;
          remoteHeliRig.tailRotor.rotation.x += dt * spin * 2.8;
          (remoteHeliRig.strobe.material as THREE.MeshStandardMaterial)
            .emissiveIntensity = strobeOn;
        } else {
          for (const prop of remote.droneRig.props) {
            prop.rotation.y += dt * 55;
          }
          (remote.droneRig.strobe.material as THREE.MeshStandardMaterial)
            .emissiveIntensity = strobeOn;
        }
      }
      remote.boardProp.visible = remote.mode === "foot-board";
      remote.barsProp.visible = remote.mode === "foot-bars";
      // extrapolate past the last sync (capped), then ease in with
      // frame-rate-independent smoothing — teammates glide at their
      // real speed between updates at any refresh rate
      const age = Math.min(
        (performance.now() - remote.lastSyncAt) / 1000, 0.35);
      const px2 = remote.target.x + remote.vel.x * age;
      const pz2 = remote.target.z + remote.vel.z * age;
      const predicted = this.tmpV1.set(
        px2,
        flying
          ? Math.max(0.55, remote.target.y + remote.vel.y * age)
          : groundY(px2, pz2),
        pz2);
      const posK = 1 - Math.exp(-dt * (flying ? 16 : 11));
      active.position.lerp(predicted, posK);
      let diff = (remote.heading + remote.headingVel * age) -
        active.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const newYaw = active.rotation.y +
        diff * (1 - Math.exp(-dt * 11));
      if (flying && remote.hasQuat) {
        // full attitude with prediction: extrapolate the last
        // attitude delta by the sync age so loops/rolls don't
        // trail a beat behind the pilot's hands
        const ahead = remote.lastSyncDt > 0.03
          ? 1 + Math.min(age, 0.25) / remote.lastSyncDt
          : 1;
        this.tmpQ1.copy(remote.prevQuat)
          .slerp(remote.targetQuat, Math.min(ahead, 2.2));
        active.quaternion.slerp(
          this.tmpQ1, 1 - Math.exp(-dt * 18));
      } else if (flying) {
        // bank + nose into travel exactly like the local aircraft:
        // tilt = forward pitch amount, sideShift = roll
        active.rotation.order = "YXZ";
        active.rotation.set(
          legacyHeli ? 0
            : -THREE.MathUtils.clamp(remote.tilt, -0.7, 0.7),
          newYaw,
          THREE.MathUtils.clamp(remote.sideShift, -0.7, 0.7));
      } else {
        active.rotation.y = newYaw;
      }
      if (flying) {
        // their character stands still with goggles + transmitter:
        // RC = pilot line along the south wall, shift = beside
        // their parked lift. Head tracks their aircraft.
        const stand = this.rcMode
          ? this.tmpV2.set(-28 + (remoteIdx % 8) * 8, 0, 22.6)
          : this.tmpV2.set(
              remote.rig.group.position.x + 2.1,
              groundY(remote.rig.group.position.x + 2.1,
                remote.rig.group.position.z),
              remote.rig.group.position.z);
        this.poseRcPilot(
          remote.walker, remote.pilotGear, stand,
          this.rcMode ? 0 : remote.rig.group.rotation.y,
          active.position, 0, 0, 0);
      }
      remote.rig.carriage.position.y = CARRIAGE_BASE_Y +
        Math.max(remote.forkH, 0.016);
      remote.rig.carriage.position.x = flying ? 0 : remote.sideShift;
      remote.rig.mast.rotation.x = flying ? 0 : remote.tilt;
      if (remote.palletProp.visible) {
        const h = remote.rig.group.rotation.y;
        remote.palletProp.position.set(
          remote.rig.group.position.x - Math.sin(h) * 1.685,
          groundY(remote.rig.group.position.x, remote.rig.group.position.z) +
            remote.forkH + CARRIED_Y_OFF,
          remote.rig.group.position.z - Math.cos(h) * 1.685,
        );
        remote.palletProp.rotation.y = h;
      }
      // overhead indicator: name + mode + distance, scaled with
      // distance so it reads across the yard, faded up close so it
      // never blocks your cockpit, hidden on who you're spectating
      {
        const anchorY = active.position.y +
          (flying ? 1.05 : remote.mode === "hostler" ? 4.35
            : onFoot ? 2.2 : 2.95);
        const m = remote.marker;
        const dist = this.camera.position.distanceTo(active.position);
        m.sprite.visible = this.running &&
          this.spectateId !== remote.id;
        if (m.sprite.visible) {
          m.sprite.position.set(
            active.position.x, anchorY, active.position.z);
          const w = THREE.MathUtils.clamp(dist * 0.16, 1.5, 9);
          m.sprite.scale.set(w, w * (176 / 512), 1);
          (m.sprite.material as THREE.SpriteMaterial).opacity =
            THREE.MathUtils.clamp((dist - 2.5) / 4, 0.18, 1);
          const modeLabel = flying
            ? remote.mode === "drone" ? "🛸 DRONE"
              : remote.mode === "plane" ? "✈ PLANE"
              : remote.mode === "bubble" ? "🫧 BUBBLE"
              : remote.mode === "huey" ? "🚁 UH-1Y" : "🚁 LITTLE BIRD"
            : remote.mode === "hostler" ? "🚛 HOSTLER"
            : onFoot ? "🚶 ON FOOT" : "🚜 LIFT";
          m.set(remote.name, dist, modeLabel,
            flying ? "#ffb35c" : "#7fd0ff");
        }
        if (remote.emoteSprite.visible) {
          remote.emoteSprite.position.set(
            active.position.x, anchorY + 1.15, active.position.z,
          );
        }
      }
      if (remote.lift === FANCY_LIFT && remote.trim) {
        const spd = Math.hypot(remote.vel.x, remote.vel.z);
        this.animateFancy(
          remote.rig, remote.trim, remote.trails, spd,
          spd > 4.2, remote.mode === "drive",
        );
      }
      // funny low-speed bump between lifts: honk + tiny safety ding
      if (this.running && this.gameMode === "dock" && this.mode === "drive" &&
          remote.mode === "drive") {
        const d = Math.hypot(
          this.pos.x - active.position.x, this.pos.z - active.position.z,
        );
        if (d < 1.7 && Math.abs(this.speed) > 0.7 && this.elapsed > this.barkCd) {
          this.horn();
          this.penalize(1);
          this.showToast("Bumped a teammate's lift — honk first, −1 safety", true);
          this.bark("collision");
        }
      }
    }
  }

  private objectiveInfo(): { text: string; target: THREE.Vector3 | null } {
    const c = this.carrying;
    if (!this.running) return { text: "", target: null };
    if (this.rcMode && !this.droneMode) {
      return {
        text: "🛸 RC MODE — clear dock. N deploys the aircraft, or just drive/walk the empty terminal.",
        target: null,
      };
    }
    if (this.droneMode) {
      return {
        text: isHeliKind(this.hotas.aircraft)
          ? (this.heliGrounded
            ? `${AIRCRAFT_INFO[this.hotas.aircraft].icon} ${AIRCRAFT_INFO[this.hotas.aircraft].name} on her skids — cyclic leans her, pedals turn her, raise collective past hover to lift off. ${this.binds.engine.toUpperCase()} engine on/off · C cockpit · M swap · N recall.`
            : !this.heliEngineOn
              ? `🪂 ENGINE OFF — autorotating! Lower collective to keep rotor speed, glide her down, flare + pull collective at the bottom to cushion. ${this.binds.engine.toUpperCase()} restarts.`
              : `${AIRCRAFT_INFO[this.hotas.aircraft].icon} ${AIRCRAFT_INFO[this.hotas.aircraft].name} — Shift/Ctrl collective (stays put), W/S+A/D cyclic lean (centre = level), Q/E pedals, ${this.binds.engine.toUpperCase()} kills the engine (autorotate!). C cockpit, M swap, N recall.`)
          : this.hotas.aircraft === "plane"
            ? (this.planeGrounded
              ? "✈ On the gear — throttle up (Shift), steer with Q/E, pull back at speed to lift off. M swap · N recall."
              : "✈ Tiny plane — Shift/Ctrl throttle (speed!), W/S elevator, A/D bank, Q/E rudder. Land on any strip. M swap · N recall.")
            : "🛸 Drone survey — stick flies, throttle climbs, Q/E yaw. M swaps aircraft, Y acro flips, N recalls.",
        target: null,
      };
    }
    // party mode: your door waits on the hostler
    if (this.partyHostler && this.myDoor &&
        this.partyHumanDoors.includes(this.myDoor)) {
      const fill = this.doorFill.get(this.myDoor) ?? "filled";
      const def = DOORS.find((d) => d.num === this.myDoor);
      if (fill !== "filled" && def) {
        const dz = dropZoneFor(def);
        return {
          text: fill === "full"
            ? `Door ${this.myDoor} is FULL — hostler pulls it and spots a fresh van. Stage freight in your DROP-OFF ${this.myDoor} box`
            : `Door ${this.myDoor} has no trailer yet — the hostler fills crew doors. Stage freight in your DROP-OFF ${this.myDoor} box`,
          target: new THREE.Vector3(dz.x, 0, dz.z),
        };
      }
    }
    if (this.mode === "foot") {
      if (this.carryingBoardFor !== null) {
        const door = DOORS.find((d) => d.num === this.carryingBoardFor);
        return {
          text: `Carry the board into Door ${this.carryingBoardFor} and lay it on the bars`,
          target: door ? new THREE.Vector3(door.x, 0, doorTrailerZ(door, 3.6)) : null,
        };
      }
      if (this.carryingBarsFor !== null) {
        const door = DOORS.find((d) => d.num === this.carryingBarsFor);
        return {
          text: `Carry the bars into Door ${this.carryingBarsFor} and slot them into the posts`,
          target: door ? new THREE.Vector3(door.x, 0, doorTrailerZ(door, 3.6)) : null,
        };
      }
      // nearest door still needing deck work
      for (const door of this.warehouse.doors) {
        if (!door.def.open || this.isTrap(door.def.num)) continue;
        if (door.def.side === "south" && door.def.num !== this.myDoor) {
          continue; // teammates build their own decks
        }
        const st = this.doorState.get(door.def.num);
        if (!st) continue;
        const near = Math.hypot(this.footPos.x - door.def.x,
          this.footPos.z - doorWallZ(door.def)) < 16;
        if (!near) continue;
        if (this.isInbound(door.def.num)) {
          if (st.lock && st.board) {
            return {
              text: `Door ${door.def.num} inbound: strip the deck board, then the bars, to go deep`,
              target: new THREE.Vector3(door.def.x, 0, doorTrailerZ(door.def, 3.6)),
            };
          }
          if (st.lock && st.bars) {
            return {
              text: `Door ${door.def.num} inbound: pull the decking bars out`,
              target: new THREE.Vector3(door.def.x, 0, doorTrailerZ(door.def, 3.6)),
            };
          }
          continue;
        }
        if (st.lock && !st.bars) {
          return {
            text: `Grab decking bars from the rack beside Door ${door.def.num}`,
            target: new THREE.Vector3(door.barRack.x, 0, door.barRack.z),
          };
        }
        if (st.bars && !st.board) {
          return {
            text: `Grab a deck board from the stack beside Door ${door.def.num}`,
            target: new THREE.Vector3(door.boardStack.x, 0, door.boardStack.z),
          };
        }
      }
      return {
        text: "On foot — build a deck, or walk back to your lift and get on",
        target: this.pos.clone(),
      };
    }
    if (this.pending) {
      return { text: "Back clear to finish the load", target: null };
    }
    const custWaiting = this.customer?.state === "waiting";
    if (!c) {
      const unstrapped = this.pallets.find((q) => q.needsStrap && q.state === "resting");
      if (unstrapped) {
        const dnum = unstrapped.dest;
        const d = DOORS.find((x) => x.num === dnum);
        return {
          text: `Hazmat in Door ${dnum} is UNSTRAPPED — park, get off, strap it to the rails`,
          target: d ? new THREE.Vector3(d.x + 3.35, 0, doorHallZ(d, 1.65)) : null,
        };
      }
      // customer waiting: go get their will-call pallet first
      if (custWaiting) {
        const wc = this.pallets.find(
          (p) => p.dest === WILL_CALL && (p.state === "staging" || p.state === "resting"),
        );
        if (wc) {
          return {
            text: wc.fromTrap
              ? `Customer waiting — their will-call pallet is in the trap trailer, Door ${this.trapDoorNum()}`
              : "Customer waiting at will-call — pick their pallet and scan it",
            target: wc.group.position.clone(),
          };
        }
      }
      // cross-dock core work: break down inbound trailers first
      for (const num of this.inboundDoors()) {
        const door = DOORS.find((d) => d.num === num);
        const st = this.doorState.get(num);
        if (!door || !st) continue;
        const left = this.pallets.filter(
          (q) => q.fromInbound === num &&
            (q.state === "staging" || q.state === "resting"),
        );
        if (left.length === 0) continue;
        const eng = this.forkEngagement();
        if (eng && eng.depth > -0.5 && eng.pallet.fromInbound !== null) break;
        if (!st.lock) {
          return {
            text: `Door ${num} INBOUND spotted loaded — stop out front, engage dock lock + chocks`,
            target: new THREE.Vector3(door.x, 0, doorHallZ(door, 3.4)),
          };
        }
        const rearLeft = left.some((q) => q.group.position.z > HALL.north - 5.4); // north inbound
        if (rearLeft) {
          return {
            text: `Break down Door ${num} inbound — pull the rear pallet and the deck freight up top`,
            target: new THREE.Vector3(door.x, 0, doorTrailerZ(door, 3.4)),
          };
        }
        if (st.bars || st.board) {
          return {
            text: `Door ${num}: deck's in the way — park, get off, strip board + bars on foot`,
            target: new THREE.Vector3(door.x, 0, doorHallZ(door, 3.4)),
          };
        }
        return {
          text: `Door ${num} inbound: go deep and pull the rest out`,
          target: new THREE.Vector3(door.x, 0, doorTrailerZ(door, 8)),
        };
      }
      let best: Pallet | null = null;
      let bestD = Infinity;
      for (const p of this.pallets) {
        if (p.state !== "staging" && p.state !== "resting") continue;
        const d = Math.hypot(p.group.position.x - this.pos.x, p.group.position.z - this.pos.z);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best) {
        const eng = this.forkEngagement();
        if (eng && eng.depth > -0.5) {
          return {
            text: eng.blocked === "high"
              ? "Lower the forks fully, then drive straight into the skid openings"
              : eng.blocked
                ? "Centre the blades on the skid openings and square up"
                : eng.depthFrac < 0.85
                  ? "Drive in deeper — get both forks all the way under, then lift"
                  : "Forks are home — lift it",
            target: best.group.position.clone(),
          };
        }
        return {
          text: best.fromInbound !== null
            ? `Unload Door ${best.fromInbound} inbound — forks into the skid, lift, back out`
            : best.fromTrap
              ? `Unload the trap trailer at Door ${this.trapDoorNum()} — forks low, slide in, lift`
              : "Pick a pallet — lower forks fully, slide into the skid, then lift",
          target: best.group.position.clone(),
        };
      }
      return { text: "Next freight comes in the trap/inbound trailers — dock floor stays clear", target: null };
    }
    if (!c.scanned) {
      return {
        text: "Drive THROUGH the dimensioner arch — it scans on the pass, no stopping",
        target: new THREE.Vector3(SCANNER.x, 0, SCANNER.z),
      };
    }
    if (c.overweight) {
      return {
        text: `OVERWEIGHT ${c.weight.toLocaleString()} lb — set it down in the red REWORK lane`,
        target: new THREE.Vector3(REWORK.x, 0, REWORK.z),
      };
    }
    if (c.dest === WILL_CALL) {
      const bed = this.customerBedZone();
      if (this.pos.x > RAMP.xTop) {
        // still on the dock: customer freight goes down BACKWARDS,
        // load uphill — turn around at the ramp mouth first
        const forksUphill = this.forward().x > 0.45;
        return {
          text: forksUphill
            ? "Forks uphill — now REVERSE straight down the ramp, slow"
            : "Customer drop-off: turn around at the ramp — you REVERSE down with the load uphill, forks pointing back into the dock",
          target: new THREE.Vector3(-38.5, 0, 10),
        };
      }
      if (this.pos.x > RAMP.xBot) {
        return {
          text: "Reversing down — keep her straight and slow, then turn in the yard",
          target: new THREE.Vector3(-54, 0, 15),
        };
      }
      if (bed) {
        return {
          text: "Down safe — turn in the yard and load their bed from the rear",
          target: new THREE.Vector3(bed.cx, 0, bed.cz),
        };
      }
      return {
        text: "Will-call freight — customer hasn't pulled up yet; stage it by the ramp",
        target: new THREE.Vector3(-38, 0, 10),
      };
    }
    const door = DOORS.find((d) => d.num === c.dest);
    const st = this.doorState.get(c.dest);
    if (door && !st?.lock) {
      return {
        text: `Door ${c.dest}: stop out front and engage the dock lock + chocks`,
        target: new THREE.Vector3(door.x, 0, doorHallZ(door, 3.4)),
      };
    }
    if (door && c.deck && !st?.bars) {
      const dz = dropZoneFor(door);
      return {
        text: `Door ${c.dest} is yours: set this in your DROP-OFF ${c.dest} box, get off, clip two bars into the rails at the same height (rack by the door)`,
        target: new THREE.Vector3(dz.x, 0, dz.z),
      };
    }
    if (door && c.deck && !st?.board) {
      return {
        text: `Door ${c.dest}: bars are in — get off, fetch a deck board and lay it on the bars (your freight waits in your drop-off box)`,
        target: new THREE.Vector3(door.x - 2.6, 0, doorHallZ(door, 1.6)),
      };
    }
    if (door) {
      return {
        text: c.deck
          ? `Door ${c.dest}: raise to deck height and set it on the board`
          : `Door ${c.dest}: drive in and set it on the trailer floor`,
        target: new THREE.Vector3(door.x, 0, doorTrailerZ(door, 4)),
      };
    }
    return { text: "", target: null };
  }

  private updateMarker(dt: number) {
    const { target } = this.objectiveInfo();
    if (!target || !this.running) {
      this.marker.visible = false;
      return;
    }
    this.marker.visible = true;
    this.marker.position.set(target.x, 0, target.z);
    const chev = this.marker.getObjectByName("chev");
    if (chev) {
      chev.position.y = 3.0 + Math.sin(this.elapsed * 3.2) * 0.22;
      chev.rotation.y += dt * 2.2;
    }
  }

  /** Each crew member's own preview animation in character select. */
  private previewSignature(dt: number) {
    const w = this.walker;
    const t = this.elapsed;
    const cyc = (period: number, duty = 0.45) => {
      const ph = (t % period) / period;
      return ph < duty ? Math.sin((ph / duty) * Math.PI) : 0;
    };
    w.head.rotation.set(0, Math.sin(t * 0.7) * 0.14, 0);
    // People face -Z, so a POSITIVE arm rotation.x swings the arm
    // forward (same convention as every NPC animation). These were
    // negative — every preview gesture bent backwards behind the
    // body (David: "character arms are going the wrong way").
    switch (this.characterId) {
      case "brendon": { // vape rip, then point + bark at the dock
        const rip = cyc(4.2, 0.4);
        const point = cyc(4.2, 0.35);
        w.armR.rotation.x = 0.25 + rip * 2.0;
        w.armR.rotation.z = -0.15 - rip * 0.35;
        w.armL.rotation.x = 0.15 + (t % 4.2 > 2.1 ? point * 1.35 : 0);
        w.armL.rotation.z = 0.08;
        w.elbowR.rotation.x = 0.35 + rip * 1.5; // forearm folds to mouth
        w.elbowL.rotation.x = 0.3 - (t % 4.2 > 2.1 ? point * 0.15 : 0);
        w.kneeL.rotation.x = -0.14; w.kneeR.rotation.x = -0.08;
        w.head.rotation.x = -rip * 0.22;
        w.torso.rotation.x = Math.sin(t * 2.1) * 0.03;
        break;
      }
      case "bryant": { // Bud Light sip + easy sway
        const sip = cyc(5, 0.42);
        w.armR.rotation.x = 0.3 + sip * 1.95;
        w.armR.rotation.z = -0.2;
        w.armL.rotation.x = 0.12 + Math.sin(t * 1.3) * 0.1;
        w.armL.rotation.z = 0.08;
        w.elbowR.rotation.x = 0.55 + sip * 1.35; // can up to the lips
        w.elbowL.rotation.x = 0.45;
        w.kneeL.rotation.x = -0.16; w.kneeR.rotation.x = -0.1;
        w.head.rotation.x = -sip * 0.3;
        w.torso.rotation.z = Math.sin(t * 1.3) * 0.045;
        break;
      }
      case "noah": { // relaxed belly pat, arms hanging naturally
        // Straight-arm rig: raising a hand "to the beard" flings the
        // whole arm up past horizontal and across the body, which
        // read as arms bent backwards (David). Keep both arms down
        // and slightly OUT from the wide torso (armL z<0, armR z>0
        // is outward), alternating a gentle pat in front of the belly.
        const pat = 0.5 + Math.sin(t * 2.2) * 0.5;
        w.armR.rotation.x = 0.42 + pat * 0.22;
        w.armR.rotation.z = 0.16;
        w.armL.rotation.x = 0.64 - pat * 0.22;
        w.armL.rotation.z = -0.16;
        // elbows do the patting now: forearms fold in front of the
        // belly, alternating, upper arms hang naturally
        w.elbowR.rotation.x = 0.55 + pat * 0.5;
        w.elbowL.rotation.x = 1.05 - pat * 0.5;
        w.kneeL.rotation.x = -0.12; w.kneeR.rotation.x = -0.12;
        w.head.rotation.x = 0.06 + Math.sin(t * 2.2) * 0.03;
        w.torso.rotation.x = Math.sin(t * 1.6) * 0.025;
        w.torso.rotation.z = Math.sin(t * 1.1) * 0.02;
        break;
      }
      case "brock": { // arms crossed, head shake: "Sheesh."
        w.armL.rotation.set(-0.55, 0, 0.5);
        w.armR.rotation.set(-0.55, 0, -0.5);
        w.elbowL.rotation.x = 1.85; // forearms folded across chest
        w.elbowR.rotation.x = 1.95;
        w.kneeL.rotation.x = -0.1; w.kneeR.rotation.x = -0.18;
        w.head.rotation.y = Math.sin(t * 2.6) * 0.24;
        w.torso.rotation.x = -0.04;
        break;
      }
      case "jeremy": { // chill lean, tattoo arm up in a wave
        const wave = cyc(4.6, 0.5);
        w.armR.rotation.x = 0.3 + wave * 2.2;
        w.armR.rotation.z = -0.25 - Math.sin(t * 7) * 0.18 * wave;
        w.armL.rotation.x = 0.18;
        w.armL.rotation.z = 0.1;
        w.elbowR.rotation.x = 0.3 + wave * 0.55; // wave from the elbow
        w.elbowL.rotation.x = 0.4;
        w.kneeL.rotation.x = -0.18; w.kneeR.rotation.x = -0.08;
        w.head.rotation.z = Math.sin(t * 1.4) * 0.06;
        w.torso.rotation.z = Math.sin(t * 1.4) * 0.03;
        break;
      }
      case "marcus": { // double flex + bounce, gym-bro energy
        const flex = 0.55 + Math.sin(t * 2.4) * 0.45;
        w.armL.rotation.z = 0.9 + flex * 0.7;
        w.armR.rotation.z = -0.9 - flex * 0.7;
        w.armL.rotation.x = 0.4;
        w.armR.rotation.x = 0.4;
        w.elbowL.rotation.x = 0.6 + flex * 1.5; // double bicep flex
        w.elbowR.rotation.x = 0.6 + flex * 1.5;
        w.kneeL.rotation.x = -0.15 - flex * 0.25;
        w.kneeR.rotation.x = -0.15 - flex * 0.25;
        w.group.position.y = Math.abs(Math.sin(t * 2.4)) * 0.05;
        break;
      }
      default: { // david: steering mime + wave
        const wave = cyc(4.4, 0.4);
        w.armL.rotation.x = 0.95 + Math.sin(t * 1.8) * 0.18;
        w.armL.rotation.z = 0.2;
        w.armR.rotation.x = 0.95 + wave * 1.5;
        w.armR.rotation.z = -0.25 - wave * Math.sin(t * 9) * 0.35;
        w.elbowL.rotation.x = 0.55; // steering mime, forearms up
        w.elbowR.rotation.x = 0.55 + wave * 0.7;
        w.kneeL.rotation.x = -0.12; w.kneeR.rotation.x = -0.12;
        w.torso.rotation.y = Math.sin(t * 1.8) * 0.08;
        break;
      }
    }
    void dt;
  }

  private paused = false;
  setPaused(on: boolean) {
    this.paused = on;
    if (on) {
      this.radioEl?.pause();
      this.radioPlaying = false;
    } else {
      this.startRadio();
    }
  }
  leaveToMenu() {
    this.rcMode = false;
    this.droneMode = false;
    if (this.rcCourse) this.rcCourse.visible = false;
    this.clearLocalPilot();
    this.setNpcVisible(true);
    this.hostlerRig.group.visible = false; // no semi in the menu shot
    this.running = false;
    this.radioEl?.pause(); // menu song takes over (App side)
    this.radioPlaying = false;
    this.ended = "";
    this.paused = false;
    this.autoFpActive = false;
    this.resetWorld();
    this.stageMenu();
    this.emitHud();
  }

  /** Park the menu preview by the office (see MENU_STAGE): lift
   *  forks-north toward the camera, character beside it, camera
   *  snapped north of them looking south at the office face — no
   *  travelling across the dock when leaving a shift. Only the
   *  menu pose moves; resetWorld/startShift keep the lineup. */
  private stageMenu() {
    this.pos.set(MENU_STAGE.x, 0, MENU_STAGE.z);
    this.heading = 0; // forks toward the menu camera
    this.speed = 0;
    this.steer = 0;
    this.footPos.set(MENU_STAGE.x - 2.6, 0, MENU_STAGE.z + 0.6);
    this.footHeading = 0;
    this.walker.group.visible = true;
    this.walker.group.position.copy(this.footPos);
    this.previewSpin = 0.35; // facing the camera, slight angle
    this.camPos.set(MENU_STAGE.x - 2.6, 2.5, MENU_STAGE.z - 7.6);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(MENU_STAGE.x + 0.9, 1.05, MENU_STAGE.z + 0.6);
  }

  private updateCamera(dt: number) {
    const aspect = this.camera.aspect;
    const portrait = aspect < 0.85;
    if (!this.running && this.ended === "") {
      // character preview: chosen crew member full-body beside the
      // lift, slowly turning with an idle sway (drag to spin faster)
      this.previewPhase += dt * 2.2;
      this.previewSpin += dt *
        (this.garageVehicle ? (this.garageSpin ? 0.55 : 0) : 0.55);
      if (this.garageVehicle === "lift") {
        this.heading = this.previewSpin; // lift spins in the garage
        this.walker.group.visible = false;
        this.player.group.visible = true;
      } else if (this.garageVehicle) {
        // customizing an aircraft: forklift + character out of
        // the shot so only the spinning aircraft is on stage
        this.heading = 0;
        this.walker.group.visible = false;
        this.player.group.visible = false;
      } else {
        this.walker.group.visible = true;
        this.player.group.visible = true;
      }
      this.player.operator.visible = !this.garageVehicle;
      // west of the lift: looking south at the office, west is
      // screen-right, so the character still stands right of it
      this.walker.group.position.set(this.pos.x - 2.6, 0, this.pos.z + 0.6);
      this.walker.group.rotation.y = this.previewSpin;
      animateWalk(this.walker, this.previewPhase, 0.12);
      animateIdle(this.walker, this.elapsed, 2, 0.85);
      this.previewSignature(dt);
      // framed so lift + preview character sit right of the menu
      // panel (desktop) / above it (portrait), gentle sway; camera
      // north of them looking south, office face as the backdrop
      // (lookAt offset kept small so the DOCK OFFICE sign, west of
      // the lift, stays in frame instead of clipping off the edge)
      const sway = Math.sin(this.elapsed * 0.16) * 1.6;
      if (this.garageVehicle) {
        // GARAGE STAGE (David): the vehicle is the hero — big,
        // centred in the open stage area, NEVER behind a panel.
        // Desktop: controls dock right, so the stage centre sits
        // left of frame centre (lookAt shifted west = vehicle
        // renders east-of-centre... screen-left, since the camera
        // looks south). Portrait: controls are a bottom sheet,
        // so the vehicle rides in the upper half. Drag spins +
        // pitches, wheel/pinch/buttons zoom (garageZoom).
        const dist = (portrait ? 9.2 : 7.4) / this.garageZoom;
        const height = (portrait ? 3.1 : 2.45) +
          this.garagePitch * 3.2;
        const stageX = portrait ? 0 : -1.55;
        this.camPos.set(
          this.pos.x + stageX, Math.max(0.7, height),
          this.pos.z - dist);
        this.camera.position.lerp(this.camPos, Math.min(1, dt * 3.2));
        this.camera.lookAt(
          this.pos.x + stageX,
          (portrait ? 0.55 : 1.02) + this.garagePitch * 0.7,
          this.pos.z + 0.35);
        return;
      }
      if (portrait) {
        this.camPos.set(this.pos.x - 1.3 - sway * 0.4, 3.4, this.pos.z - 10.5);
        this.camera.position.lerp(this.camPos, Math.min(1, dt * 2.5));
        this.camera.lookAt(this.pos.x - 0.6, 0.1, this.pos.z + 0.6);
      } else {
        // stage sits in the OPEN right side, clear of the menu
        // panel (David: menu gets in the way choosing a character)
        this.camPos.set(this.pos.x - 1.3 - sway, 2.5, this.pos.z - 7.6);
        this.camera.position.lerp(this.camPos, Math.min(1, dt * 2.5));
        this.camera.lookAt(this.pos.x + 2.7, 1.05, this.pos.z + 0.6);
      }
      return;
    }
    if (this.spectateId) {
      const r = this.remotes.get(this.spectateId);
      if (r?.activeGroup) {
        if (Math.abs(this.camera.fov - 56) > 0.1) {
          this.camera.fov += (56 - this.camera.fov) *
            Math.min(1, dt * 7);
          this.camera.updateProjectionMatrix();
        }
        const target = r.activeGroup.position;
        // chase behind their heading (full attitude for flyers),
        // drag-orbit offsets on top, eased so sync steps never jerk
        this.tmpV1.set(0, 0, -1)
          .applyQuaternion(r.activeGroup.quaternion);
        const yaw = Math.atan2(-this.tmpV1.x, -this.tmpV1.z) +
          this.camYaw;
        const dist = this.spectateDist;
        const desired = this.tmpV2.set(
          target.x + Math.sin(yaw) * dist * Math.cos(this.camPitch),
          target.y + 0.6 + Math.sin(this.camPitch) * dist,
          target.z + Math.cos(yaw) * dist * Math.cos(this.camPitch));
        if (desired.y < 0.5) desired.y = 0.5;
        const gap = this.camera.position.distanceTo(desired);
        const k = gap > 45 ? 1 : 1 - Math.exp(-dt * 5.5);
        this.camera.position.lerp(desired, k);
        this.camera.lookAt(target.x, target.y + 0.25, target.z);
        return;
      }
    }
    if (this.droneMode) {
      // wider lens in the seat so panel/frame/limbs read
      const wantFov = this.droneFpv &&
        isHeliKind(this.hotas.aircraft) ? 78 : 56;
      if (Math.abs(this.camera.fov - wantFov) > 0.1) {
        this.camera.fov += (wantFov - this.camera.fov) *
          Math.min(1, dt * 7);
        this.camera.updateProjectionMatrix();
      }
      const fwd = new THREE.Vector2(
        -Math.sin(this.droneYaw), -Math.cos(this.droneYaw));
      if (this.droneFpv && isHeliKind(this.hotas.aircraft)) {
        // COCKPIT (David): eye in the seat, looking through the
        // windshield — panel, cyclic, collective, pedals, knees
        // and frame all in view. Head-look drag offsets the gaze;
        // a whisper of rotor shake sells sitting in her.
        // David: less shaky — a faint low tremor, not a buzz
        const shake = this.heliRotor *
          (this.heliGrounded ? 0.0006 : 0.001) *
          (0.6 + this.heliCollective * 0.5) *
          heliParams(this.hotas.aircraft).shake;
        const [ex, ey, ez] = AIRCRAFT_INFO[this.hotas.aircraft].eye;
        const eye = this.tmpV1.set(
          ex + Math.sin(this.elapsed * 29) * shake,
          ey + Math.sin(this.elapsed * 34) * shake,
          ez).applyQuaternion(this.droneQuat);
        this.camera.position.copy(this.dronePos).add(eye);
        this.camera.quaternion.copy(this.droneQuat).multiply(
          this.tmpQ1.setFromEuler(new THREE.Euler(
            -0.05 + this.headPitch, this.headYaw, 0, "YXZ")));
      } else if (this.droneFpv && this.hotas.aircraft === "plane") {
        // nose cam on the tiny plane: prop arc + horizon
        const nose = new THREE.Vector3(0, 0.09, -0.3)
          .applyQuaternion(this.droneQuat);
        this.camera.position.copy(this.dronePos).add(nose);
        this.camera.quaternion.copy(this.droneQuat).multiply(
          new THREE.Quaternion().setFromEuler(new THREE.Euler(
            -0.06 + this.headPitch, this.headYaw, 0, "YXZ")));
      } else if (this.droneFpv && this.hotas.acro) {
        // drone acro FPV: lens bolted to the airframe
        const nose = new THREE.Vector3(0, -0.05, -0.35)
          .applyQuaternion(this.droneQuat);
        this.camera.position.copy(this.dronePos).add(nose);
        this.camera.quaternion.copy(this.droneQuat).multiply(
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(-0.12, 0, 0)));
      } else if (this.droneFpv) {
        // drone gimbal cam: sit at the nose, look where it points,
        // horizon mostly level with a hint of bank
        this.camera.position.set(
          this.dronePos.x + fwd.x * 0.3,
          this.dronePos.y - 0.08,
          this.dronePos.z + fwd.y * 0.3);
        const look = new THREE.Vector3(
          this.dronePos.x + fwd.x * 30,
          this.dronePos.y - 4.5 - this.dronePitch * 14,
          this.dronePos.z + fwd.y * 30);
        this.camera.lookAt(look);
        this.camera.rotation.z += this.droneRoll * 0.35;
      } else {
        // chase, drag to orbit around her (camYaw/camPitch),
        // eases back behind when you let go of the drag
        const back = AIRCRAFT_INFO[this.hotas.aircraft].chase;
        const orbitYaw = this.droneYaw + this.camYaw;
        const desired = new THREE.Vector3(
          this.dronePos.x + Math.sin(orbitYaw) * back,
          this.dronePos.y + 1.2 + this.camPitch * 3,
          this.dronePos.z + Math.cos(orbitYaw) * back);
        // indoors the lens stays under the 9m roof until the
        // aircraft herself punches through it
        if (this.dronePos.y < 8.6 &&
            desired.x > BUILDING.west && desired.x < BUILDING.east &&
            desired.z > -26 && desired.z < 26) {
          desired.y = Math.min(desired.y, 8.4);
        }
        this.camera.position.lerp(
          desired, Math.min(1, dt * 4.5));
        this.camera.lookAt(
          this.dronePos.x + fwd.x * 4,
          this.dronePos.y - 0.4,
          this.dronePos.z + fwd.y * 4);
        if (!this.camDrag) {
          this.camYaw += (0 - this.camYaw) * Math.min(1, dt * 0.7);
        }
      }
      return;
    }
    // hostler mode tracks on-foot on the hostler state, not this.mode
    // (mode stays "foot" from the lineup — that froze semi chase on
    // the foot position while the truck drove away)
    const onFoot = this.gameMode === "hostler"
      ? this.hostler.onFoot : this.mode === "foot";
    const hostlerCam = this.gameMode === "hostler" && !this.hostler.onFoot;
    // operator view: never render your own body/arm/legs or name tag
    // into the lens (David's screenshot: giant purple arm, no forks)
    const operatorView = (this.cameraMode === 2 || this.autoFpActive) &&
      !onFoot && !hostlerCam && this.gameMode !== "hostler";
    this.player.operator.visible = !operatorView && this.mode !== "foot";
    // your own nameplate is menu dressing only — mid-shift it hung
    // huge across the mast and blocked the forks (teammates get the
    // overhead marker instead)
    const showOwnTag = !this.running;
    if (this.playerTag) {
      this.playerTag.visible = showOwnTag && !operatorView;
    }
    if (this.walkerTag) this.walkerTag.visible = showOwnTag;
    if (this.hostlerTag) this.hostlerTag.visible = showOwnTag;
    // arrow keys adjust the camera (David): Left/Right orbit around
    // the vehicle/character, Up/Down raise/lower the angle. Smooth
    // while held; counts as manual override for the auto approach cam.
    if (this.keys.has("arrowleft") || this.keys.has("arrowright") ||
        this.keys.has("arrowup") || this.keys.has("arrowdown")) {
      if (this.autoFpActive) {
        this.autoFpActive = false;
        this.setAutoFpOverride();
      } else if (this.autoFp) {
        this.setAutoFpOverride();
      }
      if (this.gameMode === "hostler") this.hostlerManualT = 4;
      else if (this.speed < -0.25) this.reverseOverride = true;
      if (onFoot) {
        if (this.keys.has("arrowleft")) { this.footCamYaw += dt * 1.7; this.footCamDragT = 2.5; }
        if (this.keys.has("arrowright")) { this.footCamYaw -= dt * 1.7; this.footCamDragT = 2.5; }
      } else {
        if (this.keys.has("arrowleft")) this.camYaw += dt * 1.7;
        if (this.keys.has("arrowright")) this.camYaw -= dt * 1.7;
      }
      if (this.keys.has("arrowup")) {
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dt * 1.1, 0.08, 1.25);
      }
      if (this.keys.has("arrowdown")) {
        this.camPitch = THREE.MathUtils.clamp(this.camPitch - dt * 1.1, 0.08, 1.25);
      }
    }
    if (this.gameMode === "hostler" && !onFoot &&
        (this.cameraMode === 0 || this.cameraMode === 1)) {
      // ------- semi camera (rig-aware; the forklift reverse look-back
      // never touches this) -------
      const h = this.hostler;
      const t = h.coupled;
      this.hostlerManualT = Math.max(0, this.hostlerManualT - dt);
      const manual = this.hostlerManualT > 0;
      // smoothed rig heading: no flips when the tractor swings
      let dh = h.heading - this.hostlerCamHeading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      this.hostlerCamHeading += dh * (1 - Math.exp(-2.6 * dt));
      const hh = this.hostlerCamHeading;
      const fx = -Math.sin(hh);
      const fz = -Math.cos(hh);
      const rx = Math.cos(hh);
      const rz = -Math.sin(hh);
      const zoom = Math.min(1.7, Math.max(0.55, this.camDist / 9.5));
      const job = this.hostlerJobs[h.jobIdx];
      // coupling approach? bobtail with a kingpin near
      let coupleTarget: { x: number; z: number } | null = null;
      if (!t) {
        const fw0 = this.fifthWheelPos();
        let best = 1e9;
        for (const tr of this.yardTrailers) {
          const kp = this.trailerKingpin(tr);
          const d = Math.hypot(fw0.x - kp.x, fw0.z - kp.z);
          if (d < best) { best = d; coupleTarget = kp; }
        }
        if (best > 9) coupleTarget = null;
      }
      const wantBacking = !manual && h.speed < -0.12 ? 1 : 0;
      const wantCouple = !manual && !t && !!coupleTarget &&
        (h.speed < -0.05 ||
          Math.hypot(h.x - coupleTarget.x, h.z - coupleTarget.z) < 4.5) ? 1 : 0;
      const ease = 1 - Math.exp(-3.4 * dt);
      this.backingBlend += (wantBacking - this.backingBlend) * ease;
      this.coupleBlend += (wantCouple - this.coupleBlend) * ease;
      const bb = this.backingBlend;
      const cb = this.coupleBlend;
      const rear = t ? this.trailerPoint(t, 0, t.halfLen) : { x: h.x, z: h.z };
      const rigCx = t ? h.x * 0.32 + rear.x * 0.68 : h.x;
      const rigCz = t ? h.z * 0.32 + rear.z * 0.68 : h.z;
      const high = this.cameraMode === 1;
      // forward chase: behind + above with a slight side offset so the
      // articulation reads; backing blends to a high front-quarter view
      // of the trailer rear + target; coupling frames fifth wheel and
      // kingpin from the side
      const chaseDist = (t ? 24 : 15.5) * zoom * (high ? 1.35 : 1);
      const chaseH = (t ? 10.5 : 7.5) * (high ? 1.5 : 1);
      let desired = new THREE.Vector3(
        rigCx - fx * chaseDist + rx * 3.2,
        RAMP.yardY + chaseH,
        rigCz - fz * chaseDist + rz * 3.2);
      let look = new THREE.Vector3(
        rigCx + fx * 4, RAMP.yardY + 1.4, rigCz + fz * 4);
      if (bb > 0.01 && t) {
        // Backup camera (David): frame ONLY the area she's backing
        // into — trailer rear + target spot, from a front-quarter
        // relative to the TRAILER (tractor-relative framing swung
        // the rear out of frame when jackknifed, and a far target
        // dragged the look point off the trailer entirely).
        const tgt = job && h.coupled === this.yardTrailers[job.trailer]
          ? { x: job.x, z: job.z } : rear;
        const tfx = -Math.sin(t.heading), tfz = -Math.cos(t.heading);
        const trx = Math.cos(t.heading), trz = -Math.sin(t.heading);
        const toTgt = Math.hypot(tgt.x - rear.x, tgt.z - rear.z);
        const frameD = THREE.MathUtils.clamp(15 + toTgt * 0.55, 16, 30);
        const backPos = new THREE.Vector3(
          rear.x + tfx * frameD * 0.82 - trx * frameD * 0.52,
          RAMP.yardY + frameD * 0.52,
          rear.z + tfz * frameD * 0.82 - trz * frameD * 0.52);
        const lookW = THREE.MathUtils.clamp(0.42 - toTgt * 0.008, 0.12, 0.42);
        const backLook = new THREE.Vector3(
          rear.x * (1 - lookW) + tgt.x * lookW, RAMP.yardY + 1.1,
          rear.z * (1 - lookW) + tgt.z * lookW);
        desired.lerp(backPos, bb);
        look.lerp(backLook, bb);
      } else if (bb > 0.01 && !t && !coupleTarget) {
        // bobtail reversing: front-quarter on the fifth wheel /
        // rear of the tractor — where she's actually going
        const backPos = new THREE.Vector3(
          h.x + fx * 13 - rx * 8, RAMP.yardY + 8,
          h.z + fz * 13 - rz * 8);
        const backLook = new THREE.Vector3(
          h.x - fx * 3.5, RAMP.yardY + 1.0, h.z - fz * 3.5);
        desired.lerp(backPos, bb);
        look.lerp(backLook, bb);
      }
      if (cb > 0.01 && coupleTarget) {
        const fw = this.fifthWheelPos();
        const mid = {
          x: (fw.x + coupleTarget.x) / 2,
          z: (fw.z + coupleTarget.z) / 2,
        };
        // driver-side view: fifth wheel sliding under the apron
        // and the kingpin both in frame
        const couplePos = new THREE.Vector3(
          mid.x - rx * 8.5 + fx * 3.5,
          RAMP.yardY + 5.6,
          mid.z - rz * 8.5 + fz * 3.5);
        const coupleLook = new THREE.Vector3(mid.x, RAMP.yardY + 1.0, mid.z);
        desired.lerp(couplePos, cb);
        look.lerp(coupleLook, cb);
      }
      if (manual) {
        // drag/arrow orbit around the rig centre; zoom scales distance
        const yaw = hh + Math.PI + this.camYaw;
        const pitch = Math.min(1.15, Math.max(0.12, this.camPitch));
        desired = new THREE.Vector3(
          rigCx + Math.sin(yaw) * Math.cos(pitch) * chaseDist,
          RAMP.yardY + 1.5 + Math.sin(pitch) * chaseDist,
          rigCz + Math.cos(yaw) * Math.cos(pitch) * chaseDist);
        look = new THREE.Vector3(rigCx, RAMP.yardY + 1.4, rigCz);
      }
      // never inside the building, the trailer, or the ground
      if (desired.x > -44 && desired.x < 72 &&
          desired.z > HALL.north - 1 && desired.z < HALL.south + 1 &&
          desired.y < 11) {
        desired.y = 12.5;
      }
      if (t) {
        const dx = desired.x - t.x;
        const dz = desired.z - t.z;
        const lx = dx * Math.cos(t.heading) - dz * Math.sin(t.heading);
        const lz = dx * Math.sin(t.heading) + dz * Math.cos(t.heading);
        if (Math.abs(lx) < 2.4 && Math.abs(lz) < t.halfLen + 1 &&
            desired.y < RAMP.yardY + 5) {
          desired.y = RAMP.yardY + 6.5;
        }
      }
      desired.y = Math.max(desired.y, RAMP.yardY + 2.2);
      desired.x = Math.min(SITE.fenceE - 1, Math.max(SITE.fenceW + 1, desired.x));
      desired.z = Math.min(SITE.fenceS - 1, Math.max(SITE.fenceN + 1, desired.z));
      if (this.camPos.distanceTo(desired) > 34) {
        this.camPos.copy(desired); // never left behind in the yard
        this.camLook.copy(look);
      } else {
        this.camPos.lerp(desired, 1 - Math.exp(-4.6 * dt));
        this.camLook.lerp(look, 1 - Math.exp(-5.5 * dt));
      }
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.updateGhostLift(dt, false);
      return;
    }
    const focus = onFoot
      ? this.footPos
      : hostlerCam
        ? new THREE.Vector3(this.hostler.x, RAMP.yardY, this.hostler.z)
        : this.pos;
    const focusHeading = onFoot
      ? this.footHeading
      : hostlerCam ? this.hostler.heading : this.heading;
    const focusY = groundY(focus.x, focus.z) + (onFoot ? 1.35 : hostlerCam ? 2.0 : 1.15);
    this.updateGhostLift(dt,
      (this.cameraMode === 2 || this.autoFpActive) && !onFoot && !hostlerCam);
    if (this.cameraMode === 4) {
      // Bird's-eye (David): high above but tilted looking FORWARD
      // down the travel direction, not straight down. Right-click
      // drag (or arrows) pans/orbits around the vehicle; wheel zooms.
      const yaw = focusHeading + this.camYaw;
      const dist = Math.max(16, this.camDist * 2.4);
      const height = dist * 1.05;
      const desired = new THREE.Vector3(
        focus.x + Math.sin(yaw) * dist * 0.72,
        focusY + height,
        focus.z + Math.cos(yaw) * dist * 0.72);
      this.camPos.lerp(desired, 1 - Math.exp(-4.5 * dt));
      this.camera.position.copy(this.camPos);
      const lf = new THREE.Vector2(-Math.sin(yaw), -Math.cos(yaw));
      this.camLook.lerp(new THREE.Vector3(
        focus.x + lf.x * dist * 0.34, focusY, focus.z + lf.y * dist * 0.34),
        1 - Math.exp(-5.5 * dt));
      this.camera.lookAt(this.camLook);
      this.updateGhostLift(dt, false);
      return;
    }
    if (this.cameraMode === 3) {
      // Terminal overhead: the whole site like the satellite reference —
      // long cross-dock, doors both sides, office SW, trailer rows,
      // employee parking, pond NE, woods south/east.
      const desired = new THREE.Vector3(-98, 152, 122);
      this.camPos.lerp(desired, Math.min(1, dt * 2.6));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(15, 0, -6);
      return;
    }
    // auto operator view (David likes the angle): triggers while
    // APPROACHING freight — lined up, blades in the channels, fork
    // height right, closing in — so alignment is visible going in,
    // not only at full engagement. Fork tips just barely in frame.
    // Reverts when backing away/withdrawn or after the load is placed
    // and he backs clear; C / drag / reset override for that approach.
    if (this.autoFp && this.running && !onFoot && !hostlerCam &&
        this.cameraMode !== 3 && this.cameraMode !== 4) {
      const eng = this.carrying ? null : this.forkEngagement();
      // per-approach override expiry: new skid / backed clear /
      // load on / timer out all re-arm the approach angle
      if (this.autoFpOverride) {
        this.autoFpOverrideT -= dt;
        if (this.carrying || !eng || eng.depth < -2.4 ||
            this.autoFpOverrideT <= 0 ||
            (this.autoFpOverridePallet !== null &&
              eng.pallet.id !== this.autoFpOverridePallet)) {
          this.autoFpOverride = false;
          this.autoFpOverridePallet = null;
        }
      }
      // Lineup view kicks in while APPROACHING a skid face — lined up
      // or not. Misaligned is exactly when you need to see both fork
      // tips against both openings. Forks roughly at skid height,
      // facing the entry face, closing in (or already tapping it).
      const facingSkid = !!eng && Math.abs(eng.yawOff) < 0.75 &&
        Math.abs(eng.lat) < 1.1 && eng.blocked !== "side";
      const approaching = facingSkid && eng.depth >= -3.0 &&
        (this.speed > 0.05 || eng.depth > -0.35);
      if (approaching && !this.autoFpActive && !this.autoFpOverride) {
        this.autoFpActive = true;
        this.focusYaw = 0;
        this.focusPitch = 0;
        this.focusZoom = 0;
        this.alignedToastDone = false;
        if (!this.autoFpHintDone) {
          this.autoFpHintDone = true;
          this.showToast(
            "Loading focus — forks + highlighted openings. Drag to look around, wheel zooms; C exits to chase.",
            false,
          );
        }
      }
      if (this.autoFpActive && eng) {
        const aligned = eng.bladesIn >= 2 && eng.blocked !== "stringer" &&
          Math.abs(eng.yawOff) < 0.1 && eng.depth > -1.6;
        if (aligned && !this.alignedToastDone) {
          this.alignedToastDone = true;
          this.audio.beep();
          this.showToast(
            "Lined up — both blades in the green. Creep in and seat it.", false);
        }
        if (eng.depth < -1.8) this.alignedToastDone = false;
      }
      if (this.carrying && this.autoFpActive) {
        // skid is on the forks: camera is FREE again — back to the
        // player's own view, no locked operator shot while carrying
        this.autoFpActive = false;
        this.showToast(
          "Load on — camera's yours. Drag, arrows or scroll anytime.",
          false,
        );
      }
      if (!this.carrying && this.autoFpActive &&
          (!eng || (eng.depth < -0.3 && this.speed < -0.2) ||
           eng.depth < -3.1)) {
        this.autoFpActive = false;
      }
    } else if (onFoot) {
      this.clearAutoFp();
    }
    if (this.cameraMode === 2 && hostlerCam && !this.hostler.onFoot) {
      // First-person cab (David: see the mirrors, back up in FP).
      // Eye sits back at the driver's head with a wide lens so
      // both mirror housings are in frame; reversing glances at
      // the LEFT mirror (its live feed shows the trailer side +
      // rear) instead of swinging the view through the cab back
      // wall into the trailer nose. Drag = head look, check the
      // right mirror yourself.
      const h = this.hostler;
      const fx = -Math.sin(h.heading);
      const fz = -Math.cos(h.heading);
      const rx = Math.cos(h.heading);
      const rz = -Math.sin(h.heading);
      const eye = new THREE.Vector3(
        h.x + fx * 0.42 - rx * 0.52, RAMP.yardY + 2.56,
        h.z + fz * 0.42 - rz * 0.52);
      const wantFov = portrait ? 78 : 68;
      if (Math.abs(this.camera.fov - wantFov) > 0.1) {
        this.camera.fov += (wantFov - this.camera.fov) *
          Math.min(1, dt * 6);
        this.camera.updateProjectionMatrix();
      }
      this.backingBlend +=
        ((h.speed < -0.12 ? 1 : 0) - this.backingBlend) *
        Math.min(1, dt * 3.2);
      const bb = this.backingBlend;
      // forward look over the hood; reversing look glances left
      // at the mirror + down the trailer's left side
      const fwdLook = new THREE.Vector3(
        h.x + fx * 18 - rx * 0.4, RAMP.yardY + 1.5,
        h.z + fz * 18 - rz * 0.4);
      const mirrorLook = new THREE.Vector3(
        h.x + fx * 4.2 - rx * 3.1, RAMP.yardY + 2.15,
        h.z + fz * 4.2 - rz * 3.1);
      const look = fwdLook.lerp(mirrorLook, bb);
      if (this.focusYaw !== 0 || this.focusPitch !== 0) {
        const dir = look.clone().sub(eye);
        dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.focusYaw);
        dir.y += this.focusPitch * 6;
        look.copy(eye).add(dir);
      }
      this.camera.position.copy(eye);
      this.camPos.copy(eye);
      this.camLook.lerp(look, 1 - Math.exp(-9 * dt));
      this.camera.lookAt(this.camLook);
      this.hostlerRig.operator.visible = false; // no head in the lens
      this.updateGhostLift(dt, false);
      return;
    }
    if ((this.cameraMode === 2 || this.autoFpActive) && !onFoot && !hostlerCam) {
      // OPERATOR EYE (David: "the angle i get trying to put my forks
      // in — i cant see what im doing"). The old shot sat beside his
      // right arm looking diagonally across the dash/levers, own body
      // filling the frame, fork tips nowhere. Now: eye at seated head
      // height (head top ~1.92), leaned in over the wheel and a touch
      // right of the centre lift cylinder, looking straight forward
      // through the ghosted mast. Aim sits on the skid's highlighted
      // openings with both hi-vis tips just under centre, so lining
      // up, side-shifting and seating the blades all read clearly.
      // Own body/tag are hidden above; dash + levers fall to the
      // bottom edge of frame where they belong.
      const fwd = this.forward();
      const gy = groundY(this.pos.x, this.pos.z);
      const rightX = Math.cos(this.heading);
      const rightZ = -Math.sin(this.heading);
      const engC = this.carrying ? null : this.forkEngagement();
      const focusT = engC
        ? THREE.MathUtils.clamp((engC.depth + 1.2) / 1.8, 0, 1) : 0;
      // lean in a little as the blades enter, like craning to watch
      const eyeFwd = 0.22 + focusT * 0.1;
      const eye = new THREE.Vector3(
        this.pos.x + fwd.x * eyeFwd + rightX * 0.14,
        gy + 1.94 - focusT * 0.04,
        this.pos.z + fwd.y * eyeFwd + rightZ * 0.14,
      );
      // aim: openings centred, tips just below centre. Blend pallet
      // centre with carriage centre so a misaligned approach still
      // shows tips-vs-openings honestly instead of chasing the skid.
      let aimFwd = 2.9;
      let aimRight = this.sideShift;
      let aimY = gy + this.forkH + 0.18;
      if (engC) {
        const pc = engC.pallet.group.position;
        const relX = pc.x - this.pos.x;
        const relZ = pc.z - this.pos.z;
        const pFwd = relX * fwd.x + relZ * fwd.y;
        const pRight = relX * rightX + relZ * rightZ;
        aimFwd = THREE.MathUtils.clamp(pFwd, 2.45, 3.6);
        aimRight = THREE.MathUtils.clamp(
          pRight * 0.65 + this.sideShift * 0.35, -0.85, 0.85);
        aimY = pc.y + 0.1;
      } else if (this.carrying) {
        // placing a load (trailer/deck): watch the freight + fork
        // heels settle, still straight over the ghosted mast
        aimFwd = 3.15;
        aimY = gy + this.forkH + 0.4;
      }
      const look = new THREE.Vector3(
        this.pos.x + fwd.x * aimFwd + rightX * aimRight,
        aimY,
        this.pos.z + fwd.y * aimFwd + rightZ * aimRight,
      );
      // right-click drag adjusts the angle within this view
      if (this.focusYaw !== 0 || this.focusPitch !== 0) {
        const dir = look.clone().sub(eye);
        dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.focusYaw);
        dir.y += this.focusPitch * aimFwd;
        look.copy(eye).add(dir);
      }
      const targetFov = (portrait ? 73 : 64) - focusT * 4 -
        this.focusZoom * 15;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
        this.camera.updateProjectionMatrix();
      }
      // swing in smoothly from chase, then ride the eye exactly (no
      // lag while inching); look eases so alignment shifts don't snap
      if (this.camPos.distanceTo(eye) > 1.1) {
        this.camPos.lerp(eye, Math.min(1, dt * 5.5));
        this.camLook.lerp(look, Math.min(1, dt * 5.5));
      } else {
        this.camPos.copy(eye);
        this.camLook.lerp(look, 1 - Math.exp(-14 * dt));
      }
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }
    // adjustable orbit: drag rotates yaw/pitch, wheel/pinch sets distance.
    // Dock view is the same orbit pulled way back and up.
    // reverse look-back (David): reversing swings the camera around
    // to look behind the lift, panning left-right like the operator
    // checking around him; he twists in the seat to look back too.
    // Approach camera takes priority; drag/arrows override.
    if (this.speed >= -0.1) this.reverseOverride = false;
    const wantReverse = this.reverseLook && !onFoot && !hostlerCam &&
      this.cameraMode !== 5 &&
      this.speed < -0.3 && !this.autoFpActive && !this.reverseOverride;
    this.reverseBlend += ((wantReverse ? 1 : 0) - this.reverseBlend) *
      Math.min(1, dt * 2.4);
    if (this.reverseBlend < 0.001) this.reverseBlend = 0;
    const revPan = Math.sin(this.elapsed * 1.35) * 0.42;
    this.player.operator.rotation.y =
      this.reverseBlend * (2.45 + Math.sin(this.elapsed * 1.35) * 0.45);
    // speed FOV kick: lens opens a touch as the truck gets moving,
    // smoothly damped and capped so it never feels like a warp
    const spd = hostlerCam ? Math.abs(this.hostler.speed)
      : onFoot ? 0 : Math.abs(this.speed);
    const wantFov = 56 + Math.min(7, spd * 1.15);
    if (Math.abs(this.camera.fov - wantFov) > 0.05) {
      this.camera.fov += (wantFov - this.camera.fov) *
        (1 - Math.exp(-3.2 * dt));
      this.camera.updateProjectionMatrix();
    }
    const dist = this.cameraMode === 1 && (onFoot || hostlerCam)
      ? Math.max(this.camDist, 16)
      : hostlerCam
        ? Math.max(this.camDist, this.hostler.coupled ? 21 : 15)
        : onFoot
          ? THREE.MathUtils.clamp(this.camDist * 0.62, 3.4, 7.5) *
            (portrait ? 1.15 : 1)
          : this.camDist * (portrait ? 1.12 : 1);
    // three-quarter view (David): camera parked off the lift's
    // rear corner at ~45°, a bit higher, so truck + forks + load
    // all read at once; drag/wheel still orbit/zoom from there
    const threeQuarter = this.cameraMode === 5 && !onFoot && !hostlerCam;
    const pitch = this.cameraMode === 1 && (onFoot || hostlerCam)
      ? Math.max(this.camPitch, 0.85)
      : threeQuarter ? Math.max(this.camPitch, 0.5) : this.camPitch;
    const behind = onFoot && this.cameraMode === 0
      ? this.footCamYaw
      : focusHeading + (threeQuarter ? 0.8 : 0) +
        this.camYaw * (1 - this.reverseBlend) +
        (Math.PI + revPan) * this.reverseBlend;
    const desired = new THREE.Vector3(
      focus.x + Math.sin(behind) * dist * Math.cos(pitch),
      focusY + dist * Math.sin(pitch),
      focus.z + Math.cos(behind) * dist * Math.cos(pitch),
    );
    if (hostlerCam || focus.z < HALL.north - 6 || focus.z > HALL.south + 6) {
      desired.x = THREE.MathUtils.clamp(desired.x, SITE.fenceW - 4, SITE.fenceE + 4);
      desired.z = THREE.MathUtils.clamp(desired.z, SITE.fenceN - 4, SITE.fenceS - 4);
    } else {
      desired.x = THREE.MathUtils.clamp(desired.x, YARD.xMin - 2, HALL.halfW - 0.8);
      desired.z = THREE.MathUtils.clamp(
        desired.z, HALL.north - TRAILER.depth, HALL.south + TRAILER.depth,
      );
    }
    if (!hostlerCam) {
      // inside a dock trailer (either side): keep camera in the box
      const tDoor = this.trailerDoorAt(focus.x, focus.z);
      if (tDoor) {
        desired.x = THREE.MathUtils.clamp(
          desired.x, tDoor.x - TRAILER.width / 2 + 0.35,
          tDoor.x + TRAILER.width / 2 - 0.35,
        );
        const wz = doorWallZ(tDoor);
        const dir = doorDir(tDoor);
        const lo = Math.min(wz + dir * (TRAILER.depth - 0.6), wz - dir * 3.2);
        const hi = Math.max(wz + dir * (TRAILER.depth - 0.6), wz - dir * 3.2);
        desired.z = THREE.MathUtils.clamp(desired.z, lo, hi);
        desired.y = Math.min(desired.y, TRAILER.height - 0.25);
      }
    }
    // keep the orbit camera out of the walls when the focus is inside
    // the hall (crew spawns at the north wall — camera used to sit
    // inside the corrugated steel)
    if (!hostlerCam && focus.z > HALL.north && focus.z < HALL.south &&
        Math.abs(focus.x) < HALL.halfW) {
      desired.z = Math.max(desired.z, HALL.north + 0.7);
      desired.z = Math.min(desired.z, HALL.south - 0.7);
      desired.x = THREE.MathUtils.clamp(
        desired.x, -HALL.halfW + 0.7, HALL.halfW - 0.7);
    }
    // office: focus inside keeps the camera inside the room too —
    // no clipping through the office walls/ceiling (David)
    if (!hostlerCam && focus.x > -42 && focus.x < -28 &&
        focus.z > 26 && focus.z < 38) {
      desired.x = THREE.MathUtils.clamp(desired.x, -41.3, -28.7);
      desired.z = THREE.MathUtils.clamp(desired.z, 26.7, 37.3);
      desired.y = Math.min(desired.y, 3.25);
    }
    desired.y = THREE.MathUtils.clamp(
      desired.y, groundY(desired.x, desired.z) + 0.7,
      hostlerCam ? 26 : focus.x < -HALL.halfW ? 9 : 8.4,
    );
    this.camPos.lerp(desired, Math.min(1, dt * 4.2));
    this.camera.position.copy(this.camPos);
    const lookHeading = onFoot && this.cameraMode === 0
      ? this.footCamYaw
      : focusHeading + (Math.PI + revPan * 0.7) * this.reverseBlend;
    const fwd = new THREE.Vector2(-Math.sin(lookHeading), -Math.cos(lookHeading));
    const lookAhead = onFoot ? 1.5 : 2.2;
    const lookScale = onFoot && this.cameraMode === 0
      ? 1 : Math.cos(this.camYaw * (1 - this.reverseBlend));
    this.camera.lookAt(
      focus.x + fwd.x * lookAhead * lookScale,
      focusY,
      focus.z + fwd.y * lookAhead * lookScale,
    );
  }


  // ------------------------------------------------------------ hostler
  /** Yard hostler job: David drives a semi tractor, backing 53' vans
   *  between yard rows and dock doors. Solo or co-op role. */
  setGameMode(mode: "dock" | "hostler") {
    this.gameMode = mode;
    this.hostlerRig.group.visible = mode === "hostler";
    this.player.group.visible = mode !== "hostler";
    if (mode === "hostler") this.aiHostlerRig.group.visible = false;
  }
  setAiCount(n: number) {
    this.ais.forEach((ai, i) => {
      const on = i < n;
      ai.rig.group.visible = on;
      ai.palletProp.visible = on && ai.carryingLeg;
    });
    this.aiCount = n;
    this.assignDoors();
  }
  private aiCount = 2;
  setAiHostler(on: boolean) {
    this.aiHostlerOn = on && this.gameMode !== "hostler";
    this.aiHostlerRig.group.visible = this.aiHostlerOn;
  }
  /** Brendon picked (by anyone in the room) -> Damien replaces Jon
   * (David): Jon's off tonight and Damien runs the dock as
   * supervisor. One of Damien's arms is smaller than the other —
   * the right one, scaled down at the shoulder so the point reads. */
  setDamienMode(on: boolean) {
    this.supIsDamien = on;
    if (this.supIsDamien && !this.damienSupervisor) {
      this.damienSupervisor = buildPerson({
        vest: 0xff6200, skin: 0xc98e64, hat: "beanie",
        hatColor: 0x23262b,
        shirt: 0x1f3a2e, pants: 0x2b2e33,
        hairColor: 0x14100e, hairStyle: "short",
        beardColor: 0x14100e, beardLength: 0.16,
        shoes: 0x1c1d20,
      });
      this.damienSupervisor.armR.scale.setScalar(0.58);
      // Damien's chain + watch (little arm, big chain energy)
      const chain = new THREE.Mesh(
        new THREE.TorusGeometry(0.09, 0.01, 8, 24),
        mat(0xd8a83c, 0.3, 0.85));
      chain.position.set(0, -0.18, -0.02);
      chain.rotation.x = Math.PI / 2 - 0.3;
      this.damienSupervisor.head.add(chain);
      const dWatch = new THREE.Mesh(
        new THREE.TorusGeometry(0.048, 0.016, 8, 18), MAT.blackPlastic);
      dWatch.position.set(-0.035, -0.26, -0.01);
      dWatch.rotation.x = Math.PI / 2;
      this.damienSupervisor.elbowL.add(dWatch);
      const label = nameSprite("SUPERVISOR DAMIEN", "#ffb020");
      label.position.y = 2.1;
      this.damienSupervisor.group.add(label);
      const clipboard = makeClipboard(0.24, 0.32);
      clipboard.position.set(0, -0.04, -0.06);
      clipboard.rotation.x = -0.85;
      this.damienSupervisor.wristL.add(clipboard);
      this.scene.add(this.damienSupervisor.group);
    }
    if (this.supervisor) this.supervisor.group.visible = !this.supIsDamien;
    if (this.damienSupervisor) {
      this.damienSupervisor.group.visible = this.supIsDamien;
      if (this.supIsDamien) {
        this.damienSupervisor.group.position.copy(
          this.supervisor.group.position);
      }
    }
    if (this.jon) this.jon.group.visible = !on;
  }
  /** Recolour every paint panel on a rig (materials named
   *  "lift-paint" in buildForklift; ghost-fade clones keep it). */
  private paintRig(rig: ForkliftRig, hex: number) {
    rig.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.name === "lift-paint") {
            const sm = m as THREE.MeshStandardMaterial;
            sm.color.setHex(hex);
            sm.emissive.setHex(0x000000); // fancy rainbow glow off
          }
        }
      }
    });
  }
  /** Garage: paint + accessories for lift and aircraft. Paint
   *  materials are tagged custom-body/custom-accent in builders;
   *  accessory kits attach lazily per rig and toggle visible. */
  setCustomization(c: Customization) {
    this.customization = structuredClone(c);
    this.applyCustomization();
  }
  private applyCustomization() {
    const paintGroup = (
      group: THREE.Group | undefined, v: CustomVehicle,
      skipPaint = false,
    ) => {
      if (!group) return;
      const cust = this.customization[v];
      if (!skipPaint) group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.name === "custom-body" || m.name === "lift-paint") {
            (m as THREE.MeshStandardMaterial).color.setHex(cust.body);
          } else if (m.name === "custom-accent") {
            const sm = m as THREE.MeshStandardMaterial;
            sm.color.setHex(cust.accent);
            if (sm.emissive) sm.emissive.setHex(cust.accent);
          }
        }
      });
      let kit = this.accessoryKits.get(v);
      if (!kit) {
        kit = buildAccessories(v);
        this.accessoryKits.set(v, kit);
        for (const part of kit.values()) group.add(part);
      }
      for (const [id, part] of kit) {
        part.visible = cust.accessories.includes(id);
      }
    };
    paintGroup(this.player.group, "lift", this.fancy);
    paintGroup(this.droneRig?.group, "quad");
    paintGroup(this.heliRig?.group, "heli");
    paintGroup(this.bubbleRig?.group, "bubble");
    paintGroup(this.hueyRig?.group, "huey");
    paintGroup(this.planeRig?.group, "plane");
  }
  /** Garage preview: vehicle spins centre-frame in the menu so
   *  David sees what he's changing (aircraft posed big). */
  setGarageSpin(on: boolean) { this.garageSpin = on; }
  garageZoomBy(factor: number) {
    this.garageZoom = THREE.MathUtils.clamp(
      this.garageZoom * factor, 0.55, 2.4);
  }
  resetGarageView() {
    this.garageZoom = 1;
    this.garagePitch = 0;
    this.previewSpin = 0.65;
  }
  setGaragePreview(v: CustomVehicle | null) {
    this.garageVehicle = v;
    if (v) this.resetGarageView();
    if (v && v !== "lift") {
      this.hotas = { ...this.hotas, aircraft: v };
    }
    // isolation both ways: lift preview hides every aircraft,
    // aircraft preview hides lift + character (updateCamera)
    this.syncAircraftVisibility();
    this.applyCustomization();
  }
  private setTrimVisible(trim: FancyTrim, on: boolean) {
    trim.group.visible = on;
    for (const e of trim.extras) e.visible = on;
  }
  /** Lift colour picker. FANCY_LIFT is the admin troll lift —
   *  fast, drifts, light trails, rainbow paint — and only sticks
   *  when the App says this player is the admin (Space owner or
   *  code holder); anyone else asking for it gets plain orange. */
  setLiftStyle(idx: number, admin = false) {
    const wantFancy = idx === FANCY_LIFT && admin;
    this.liftStyle = wantFancy ? FANCY_LIFT
      : THREE.MathUtils.clamp(Math.round(idx) || 0, 0, LIFT_COLORS.length - 1);
    this.fancy = wantFancy;
    if (wantFancy && !this.fancyTrim) {
      this.fancyTrim = buildFancyTrim(this.player);
      this.fancyTrails = [new LightTrail(this.scene), new LightTrail(this.scene)];
    }
    if (this.fancyTrim) this.setTrimVisible(this.fancyTrim, wantFancy);
    if (!wantFancy) {
      for (const t of this.fancyTrails) t.clear();
      this.drifting = false;
      const def = LIFT_COLORS[this.liftStyle] ?? LIFT_COLORS[0];
      if (def) this.paintRig(this.player, def.hex);
      for (const m of this.forkMats) {
        m.color.setHex(0xffd21f);
        m.emissive.setHex(0xffb300);
      }
    } else {
      for (const m of this.forkMats) {
        m.color.setHex(0xff2fd6);
        m.emissive.setHex(0xd600b8);
      }
      this.showToast(
        "👑 ADMIN LIFT — SHIFT drifts + boosts. Try not to die.",
        false);
    }
    this.emitHud();
  }
  /** Rainbow paint + neon pulse + crown bob + flames + trails for
   *  one fancy rig. Player and fancy remotes share it. */
  private animateFancy(
    rig: ForkliftRig, trim: FancyTrim, trails: LightTrail[],
    speedAbs: number, boosting: boolean, emit: boolean,
  ) {
    const t = this.elapsed;
    const hue = (t * 0.14) % 1;
    const paint = new THREE.Color().setHSL(hue, 0.85, 0.5);
    rig.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.name === "lift-paint") {
            const sm = m as THREE.MeshStandardMaterial;
            sm.color.copy(paint);
            sm.emissive.copy(paint).multiplyScalar(0.22);
          }
        }
      }
    });
    const neonA = new THREE.Color().setHSL(hue, 1, 0.6);
    const neonB = new THREE.Color().setHSL((hue + 0.5) % 1, 1, 0.6);
    const [na, nb] = trim.neon;
    if (na) { na.color.copy(neonA); na.emissive.copy(neonA); }
    if (nb) { nb.color.copy(neonB); nb.emissive.copy(neonB); }
    trim.underglow.color.copy(neonA);
    trim.underglow.intensity = 12 + Math.sin(t * 6) * 4 +
      (boosting ? 10 : 0);
    trim.crown.rotation.y = t * 1.6;
    trim.crown.position.y = 2.48 + Math.sin(t * 3.2) * 0.035;
    for (const f of trim.flames) {
      f.visible = boosting && speedAbs > 0.5;
      if (f.visible) {
        const flick = 0.8 + Math.random() * 0.55;
        f.scale.set(1, flick, 1);
        (f.material as THREE.MeshBasicMaterial).color.setHSL(
          (hue + 0.55) % 1, 1, 0.62);
      }
    }
    // light trails off both rear wheels while rolling
    const gy = rig.group.position.y;
    trails.forEach((trail, i) => {
      if (emit && speedAbs > 1.4) {
        const local = new THREE.Vector3(i ? 0.53 : -0.53, 0.1, 0.95);
        const wp = rig.group.localToWorld(local);
        trail.emit(wp.x, gy + 0.09, wp.z, t);
      }
      trail.update(t, (hue + i * 0.5) % 1);
    });
  }
  // ---------------------------------------------------------- drone / RC heli
  setHotasSettings(h: HotasSettings) {
    const acroChanged = h.acro !== this.hotas.acro;
    const aircraftChanged = h.aircraft !== this.hotas.aircraft;
    const cockpitChanged = h.cockpit !== this.hotas.cockpit;
    this.hotas = { ...h };
    if (cockpitChanged && this.droneMode &&
        this.hotas.aircraft !== "quad") {
      this.droneFpv = h.cockpit;
      this.headYaw = 0;
      this.headPitch = 0;
    }
    if (aircraftChanged && this.droneMode) {
      const wasGrounded = this.heliGrounded || this.planeGrounded;
      this.resetHeliState(wasGrounded);
      this.resetPlaneState(wasGrounded);
      if (wasGrounded) {
        this.dronePos.y = this.surfaceY(
          this.dronePos.x, this.dronePos.z) + this.groundOffset();
        this.droneVel.set(0, 0, 0);
      }
    }
    if (acroChanged && this.droneMode &&
        this.hotas.aircraft === "quad") this.enterFlightMode(h.acro);
    this.syncAircraftVisibility();
    this.emitHud();
  }
  /** Centre height above the surface when sitting on skids/gear. */
  private groundOffset() {
    return isHeliKind(this.hotas.aircraft)
      ? heliParams(this.hotas.aircraft).skidY
      : this.hotas.aircraft === "plane" ? 0.16 : 0.42;
  }
  /** Fresh heli state. Grounded (David: start on the ground, not
   *  the air): collective idle, rotor at idle spool, on her skids
   *  — raise collective and she spools up and lifts off. */
  private resetHeliState(grounded = false) {
    this.heliSmooth.set(0, 0, 0);
    this.heliCollective = grounded
      ? 0.08 : heliParams(this.hotas.aircraft).hover;
    this.heliAngVel.set(0, 0, 0);
    this.heliRotor = grounded ? 0.32 : 1;
    this.heliEngineOn = true;
    this.heliGrounded = grounded;
    this.heliCyclic.set(0, 0);
    this.heliYawIn = 0;
    this.headYaw = 0;
    this.headPitch = 0;
    this.camYaw = 0;
  }
  /** Engine on/off (David): kill it mid-air and she autorotates —
   *  rotor kept alive by air flowing up through the disc. Lower
   *  collective to preserve rotor speed, glide down, flare + pull
   *  collective at the bottom to trade rotor energy for lift.
   *  Same key restarts (spools back up, air or ground). */
  /** Reset button/key (David: since there's damage): bent,
   *  flipped, stuck on a roof or in a trailer — put her back
   *  upright on the ground at the RC spawn (plane on the Dock
   *  Strip), engine idling, ready to spool up / roll out. */
  resetAircraft() {
    if (!this.droneMode) return;
    this.propBroken = false;
    this.ensureAircraft();
    if (this.rcMode && this.hotas.aircraft === "plane") {
      // end of the Dock Strip (west threshold), nose east;
      // co-op planes stagger in two lanes so spawns never stack
      const slot = Math.max(0, this.spawnSlot);
      this.dronePos.set(
        -32 + Math.floor(slot / 2) * 5, 0, slot % 2 ? 1.2 : -1.2);
      this.droneYaw = -Math.PI / 2;
    } else if (this.rcMode) {
      const slot = Math.max(0, this.spawnSlot);
      const spawnX = ((slot % 5) - 2) * 6;
      const spawnZ = 10 + Math.floor(slot / 5) * 6;
      this.dronePos.set(spawnX, 0, spawnZ);
      this.droneYaw = Math.PI;
    } else {
      this.dronePos.set(this.pilotStand.x, 0, this.pilotStand.z);
      this.droneYaw = this.pilotFacing + Math.PI;
    }
    this.dronePos.y = this.surfaceY(this.dronePos.x, this.dronePos.z) +
      this.groundOffset();
    this.droneQuat.setFromEuler(
      new THREE.Euler(0, this.droneYaw, 0, "YXZ"));
    this.dronePitch = 0;
    this.droneRoll = 0;
    this.droneVel.set(0, 0, 0);
    this.resetHeliState(true);
    this.resetPlaneState(true);
    this.camYaw = 0;
    this.camPitch = 0.42;
    const back = AIRCRAFT_INFO[this.hotas.aircraft].chase;
    this.camera.position.set(
      this.dronePos.x + Math.sin(this.droneYaw) * back,
      this.dronePos.y + 2.2,
      this.dronePos.z + Math.cos(this.droneYaw) * back);
    this.syncAircraftVisibility();
    this.poseAircraft(0, true);
    this.showToast(
      `↺ ${AIRCRAFT_INFO[this.hotas.aircraft].name} reset — ` +
      `repaired and back on the ground, engine idling. Spool up / throttle up when ready.`,
      false);
    this.emitHud();
  }
  toggleHeliEngine() {
    if (!isHeliKind(this.hotas.aircraft)) return;
    this.heliEngineOn = !this.heliEngineOn;
    const name = AIRCRAFT_INFO[this.hotas.aircraft].name;
    this.showToast(
      this.heliEngineOn
        ? `🔑 ${name} engine ON — spooling up.`
        : this.heliGrounded
          ? `🔑 ${name} engine OFF — rotor winding down. ${this.binds.engine.toUpperCase()} to restart.`
          : `🪂 ENGINE OFF — autorotating! Lower collective to keep rotor speed, glide her down, flare + pull collective at the bottom. ${this.binds.engine.toUpperCase()} restarts.`,
      !this.heliEngineOn && !this.heliGrounded);
    this.emitHud();
  }
  private resetPlaneState(grounded = false) {
    this.planeThrottle = grounded ? 0 : 0.55;
    this.planeProp = grounded ? 0.15 : 1;
    this.planeGrounded = grounded;
    this.planeControls.set(0, 0, 0);
  }
  /** Y key: drone STABLE <-> ACRO. The Little Bird is always
   *  full-manual, so Y just explains that while she's selected. */
  toggleAcro() {
    if (this.hotas.aircraft === "plane") {
      this.showToast(
        "✈ Tiny plane flies like a plane — throttle is speed, bank to turn, flare to land on a strip. M swaps aircraft.",
        false);
      return;
    }
    if (isHeliKind(this.hotas.aircraft)) {
      this.showToast(
        `${AIRCRAFT_INFO[this.hotas.aircraft].icon} ${AIRCRAFT_INFO[this.hotas.aircraft].name} flies WARDOGS-style — cyclic leans her, centre levels her, bank to turn, Q/E pedals. C for the cockpit, ${this.binds.engine.toUpperCase()} for engine off + autorotation.`,
        false);
      return;
    }
    this.hotas = { ...this.hotas, acro: !this.hotas.acro };
    if (this.droneMode) this.enterFlightMode(this.hotas.acro);
    this.showToast(
      this.hotas.acro
        ? "🤸 ACRO — full manual! Hold stick to flip/roll, throttle is thrust. Y for stability"
        : "🧭 STABLE — self-levelling + auto-hover back on",
      false);
    this.emitHud();
  }
  private enterFlightMode(acro: boolean) {
    if (acro) {
      this.droneQuat.setFromEuler(new THREE.Euler(
        -this.dronePitch, this.droneYaw, this.droneRoll, "YXZ"));
    } else {
      // recover upright on the current heading, keep the speed
      const nose = new THREE.Vector3(0, 0, -1)
        .applyQuaternion(this.droneQuat);
      if (Math.hypot(nose.x, nose.z) > 0.15) {
        this.droneYaw = Math.atan2(-nose.x, -nose.z);
      }
      this.dronePitch = 0;
      this.droneRoll = 0;
    }
    this.poseAircraft(0, true);
  }
  /** M key: swap drone -> Little Bird -> tiny plane in place —
   *  same spot, works in RC mode, on shift and in co-op. The App
   *  reads the new aircraft back off the HUD and persists it. */
  swapAircraft() {
    this.ensureAircraft();
    this.hotas = {
      ...this.hotas,
      aircraft: AIRCRAFT_ORDER[
        (AIRCRAFT_ORDER.indexOf(this.hotas.aircraft) + 1) %
        AIRCRAFT_ORDER.length] ?? "quad",
    };
    if (this.droneMode) {
      // swap in place, upright on the current heading; the plane
      // needs airspeed, so she inherits a flying start
      this.droneQuat.setFromEuler(
        new THREE.Euler(0, this.droneYaw, 0, "YXZ"));
      this.dronePitch = 0;
      this.droneRoll = 0;
      const wasGrounded = this.heliGrounded || this.planeGrounded;
      this.resetHeliState(wasGrounded);
      this.resetPlaneState(wasGrounded);
      if (wasGrounded) {
        this.dronePos.y = this.surfaceY(
          this.dronePos.x, this.dronePos.z) + this.groundOffset();
        this.droneVel.set(0, 0, 0);
      } else if (this.hotas.aircraft === "plane" &&
          this.droneVel.length() < 11) {
        this.droneVel.set(
          -Math.sin(this.droneYaw) * 12, 0,
          -Math.cos(this.droneYaw) * 12);
      }
    }
    this.syncAircraftVisibility();
    if (this.droneMode) this.poseAircraft(0, true);
    const swapMsg: Record<AircraftKind, string> = {
      quad: "🛸 Survey drone — stick flies, throttle climbs",
      heli: `🚁 Little Bird — WARDOGS feel: cyclic leans, centre levels, bank turns, collective stays put, C cockpit, ${this.binds.engine.toUpperCase()} engine off/autorotate`,
      bubble: `🫧 DG Bubble — light + floaty, gentle rates, big glass nose. C cockpit, ${this.binds.engine.toUpperCase()} engine off/autorotate`,
      huey: `🚁 UH-1Y Venom — HEAVY: slow rates, big inertia, strong thrust. Plan your moves. C cockpit, ${this.binds.engine.toUpperCase()} engine off/autorotate`,
      plane: "✈ Tiny plane — throttle is speed, bank to turn, land on any strip. Shift/Ctrl throttle on keys",
    };
    this.showToast(swapMsg[this.hotas.aircraft], false);
    this.emitHud();
  }
  private ensureAircraft() {
    if (!this.droneRig) {
      this.droneRig = buildDrone();
      this.droneRig.group.visible = false;
      this.scene.add(this.droneRig.group);
    }
    if (!this.heliRig) {
      this.heliRig = buildHeli();
      this.heliRig.group.visible = false;
      this.scene.add(this.heliRig.group);
    }
    if (!this.bubbleRig) {
      this.bubbleRig = buildBubbleHeli();
      this.bubbleRig.group.visible = false;
      this.scene.add(this.bubbleRig.group);
    }
    if (!this.hueyRig) {
      this.hueyRig = buildHuey();
      this.hueyRig.group.visible = false;
      this.scene.add(this.hueyRig.group);
    }
    if (!this.planeRig) {
      this.planeRig = buildPlane();
      this.planeRig.group.visible = false;
      this.scene.add(this.planeRig.group);
    }
  }
  private syncAircraftVisibility() {
    this.ensureAircraft();
    const show = this.droneMode ||
      (!this.running && this.garageVehicle !== "lift");
    if (this.droneRig) {
      this.droneRig.group.visible = show && this.hotas.aircraft === "quad";
    }
    if (this.heliRig) {
      this.heliRig.group.visible = show && this.hotas.aircraft === "heli";
    }
    if (this.bubbleRig) {
      this.bubbleRig.group.visible =
        show && this.hotas.aircraft === "bubble";
    }
    if (this.hueyRig) {
      this.hueyRig.group.visible = show && this.hotas.aircraft === "huey";
    }
    if (this.planeRig) {
      this.planeRig.group.visible = show && this.hotas.aircraft === "plane";
    }
    this.applyCustomization();
  }
  /** N key / menu button: deploy the aircraft above wherever you
   *  are, or recall it and hand control back to the truck. */
  toggleDrone() {
    if (!this.running) return;
    this.ensureAircraft();
    this.droneMode = !this.droneMode;
    // leaving the seat to fly: skid glow goes out right now, not
    // whenever the next update frame happens to run
    if (this.droneMode) this.clearForkHighlights();
    if (this.droneMode) {
      const spot = this.playerSpot();
      // your character stands still with goggles + transmitter:
      // RC = pilot line along the south wall facing the course,
      // shift = beside wherever you were working
      if (this.rcMode) {
        this.pilotStand.set(0, 0, 20.5);
        this.pilotFacing = 0; // face north into the dock
      } else if (spot.onFoot) {
        this.pilotStand.set(spot.x, groundY(spot.x, spot.z), spot.z);
        this.pilotFacing = this.footHeading;
      } else {
        this.pilotStand.set(
          spot.x + 2.1, groundY(spot.x + 2.1, spot.z), spot.z);
        this.pilotFacing = this.gameMode === "hostler"
          ? this.hostler.heading : this.heading;
      }
      this.dronePos.set(spot.x, 0, spot.z);
      this.dronePos.y = this.surfaceY(spot.x, spot.z) +
        this.groundOffset();
      this.droneVel.set(0, 0, 0);
      this.droneYaw = this.gameMode === "hostler"
        ? this.hostler.heading : this.heading;
      this.dronePitch = 0;
      this.droneRoll = 0;
      this.droneQuat.setFromEuler(
        new THREE.Euler(0, this.droneYaw, 0, "YXZ"));
      this.resetHeliState(true);
      this.resetPlaneState(true);
      if (isHeliKind(this.hotas.aircraft)) {
        this.droneFpv = this.hotas.cockpit;
      }
      // lens starts behind her, not travelling through walls
      const back = AIRCRAFT_INFO[this.hotas.aircraft].chase;
      this.camera.position.set(
        this.dronePos.x + Math.sin(this.droneYaw) * back,
        this.dronePos.y + 2.4,
        this.dronePos.z + Math.cos(this.droneYaw) * back);
      this.speed = 0;
      this.showToast(
        isHeliKind(this.hotas.aircraft)
          ? `${AIRCRAFT_INFO[this.hotas.aircraft].icon} ${AIRCRAFT_INFO[this.hotas.aircraft].name} on her skids, engine idling — raise collective to spool up and lift off. C cockpit, ${this.binds.engine.toUpperCase()} engine off/autorotate, N recalls`
          : this.hotas.aircraft === "plane"
            ? "✈ Tiny plane on her gear — throttle up (Shift) and roll out, pull back at speed to lift off. N recalls"
            : "🛸 Drone on the ground — throttle up to climb, Q/E yaw, N recalls",
        false);
    } else {
      this.clearLocalPilot();
      this.showToast("Aircraft recalled — back to work", false);
    }
    this.syncAircraftVisibility();
    this.emitHud();
  }
  /** Shape one raw axis: deadzone (rescaled so full throw still
   *  reaches 1), expo soft-centre, sensitivity, invert. This is
   *  what makes it feel good instead of twitchy. */
  private shapeAxis(v: number, sens: number, invert: boolean): number {
    const dz = this.hotas.deadzone;
    let x = Math.abs(v) < dz ? 0
      : Math.sign(v) * (Math.abs(v) - dz) / Math.max(0.01, 1 - dz);
    const expo = this.hotas.expo;
    x = (1 - expo) * x + expo * x * x * x;
    return THREE.MathUtils.clamp(x * sens * (invert ? -1 : 1), -1.25, 1.25);
  }
  /** Read HOTAS/gamepad input. Auto-mapping: a stick device gives
   *  roll/pitch/twist-yaw, a throttle device gives collective,
   *  pedals (3rd device) give yaw; a lone standard gamepad maps
   *  left stick move / right stick yaw+climb. Explicit mapping
   *  from the settings section always wins. */
  private readHotas(): {
    pitch: number; roll: number; yaw: number; throttle: number;
    boost: boolean; present: boolean;
    lookX: number; lookY: number; lookBound: boolean;
  } {
    const out = {
      pitch: 0, roll: 0, yaw: 0, throttle: 0, boost: false,
      present: false, lookX: 0, lookY: 0, lookBound: false,
    };
    let pads: Gamepad[] = [];
    try {
      pads = (navigator.getGamepads?.() ?? [])
        .filter((g): g is Gamepad => !!g && g.connected);
    } catch { pads = []; }
    if (!pads.length) {
      this.dronePadName = "";
      return out;
    }
    out.present = true;
    const h = this.hotas;
    const byId = (re: RegExp) => pads.findIndex((g) => re.test(g.id));
    let stickIdx = byId(/stick|joystick|hotas|t\.?16000|warthog|gladiator|vkb|virpil|flight/i);
    let thrIdx = byId(/throttle|twcs|quadrant|collective/i);
    if (stickIdx < 0) stickIdx = 0;
    if (thrIdx < 0 && pads.length > 1) {
      thrIdx = pads.findIndex((_, i) => i !== stickIdx);
    }
    const pedalIdx = pads.findIndex(
      (_, i) => i !== stickIdx && i !== thrIdx);
    const standardPad = pads.length === 1 &&
      pads[0]?.mapping === "standard";
    const axis = (dev: number, ax: number): number => {
      const g = pads[dev];
      return g && ax >= 0 && ax < g.axes.length ? (g.axes[ax] ?? 0) : 0;
    };
    const pick = (
      dev: number, ax: number, autoDev: number, autoAx: number,
    ) => axis(dev >= 0 ? dev : autoDev, ax >= 0 ? ax : autoAx);
    const rawRoll = pick(h.rollDev, h.rollAxis, stickIdx, 0);
    const rawPitch = pick(h.pitchDev, h.pitchAxis, stickIdx, 1);
    const rawYaw = standardPad && h.yawAxis < 0
      ? axis(0, 2)
      : pick(h.yawDev, h.yawAxis,
          pedalIdx >= 0 ? pedalIdx : stickIdx,
          pedalIdx >= 0 ? 0 : 2);
    const rawThr = standardPad && h.throttleAxis < 0
      ? axis(0, 3)
      : pick(h.throttleDev, h.throttleAxis,
          thrIdx >= 0 ? thrIdx : stickIdx,
          thrIdx >= 0 ? 0 : 3);
    out.roll = this.shapeAxis(rawRoll, h.sensitivity, h.invertRoll);
    // stick forward (axis -1) = nose down / fly forward
    out.pitch = this.shapeAxis(rawPitch, h.sensitivity, !h.invertPitch);
    out.yaw = this.shapeAxis(rawYaw, h.yawSensitivity, h.invertYaw);
    // throttle forward (axis -1 on most units) = climb/collective up.
    // Heli/plane/acro: the lever is a POSITION, so it maps 1:1 —
    // shaping it with sensitivity used to cap collective below full
    // (and above idle) and distort hover. Throttle sensitivity now
    // sets how fast the lever slews instead (see updateHeli/Plane).
    // Quad-stable throttle is a climb RATE, so it keeps the shaping.
    const leverCraft = isHeliKind(h.aircraft) ||
      h.aircraft === "plane" || h.acro;
    out.throttle = leverCraft
      ? THREE.MathUtils.clamp(
          rawThr * (h.invertThrottle ? 1 : -1), -1, 1)
      : this.shapeAxis(rawThr, h.throttleSensitivity, !h.invertThrottle);
    const btn = (dev: number, b: number, autoB: number) =>
      !!pads[dev >= 0 ? dev : stickIdx]
        ?.buttons[b >= 0 ? b : autoB]?.pressed;
    out.boost = btn(h.boostDev, h.boostBtn, 0);
    // HOTAS camera look (David): bound axes drive head-look in
    // the cockpit / orbit in chase; standard pad right stick
    // (axes 2/3) works out of the box when nothing is bound
    if (h.lookYawAxis >= 0 || h.lookPitchAxis >= 0) {
      out.lookBound = true;
      out.lookX = this.shapeAxis(
        pick(h.lookYawDev, h.lookYawAxis, stickIdx, 0), 0.75, false);
      out.lookY = this.shapeAxis(
        pick(h.lookPitchDev, h.lookPitchAxis, stickIdx, 1), 0.75, false);
    } else if (standardPad) {
      out.lookBound = true;
      out.lookX = this.shapeAxis(axis(0, 2), 0.75, false);
      out.lookY = this.shapeAxis(axis(0, 3), 0.75, false);
    }
    // camera button toggles FPV/chase on the press edge
    const camBtn = btn(h.camDev, h.camBtn, 1);
    if (camBtn && !this.droneCamBtn) this.droneFpv = !this.droneFpv;
    this.droneCamBtn = camBtn;
    this.dronePadName = pads
      .map((g) => g.id.replace(/\s*\(.*\)\s*/g, "").slice(0, 34))
      .join(" + ");
    return out;
  }
  /** Highest landable surface under a point: dock/yard floor, or
   *  the top of an RC obstacle (crate stack, raised pad) when the
   *  aircraft is actually above that top — never the underside of
   *  the arch beam she's flying under. */
  private surfaceY(x: number, z: number): number {
    let y = groundY(x, z);
    // a top counts when the skids/gear are at or above it — the
    // old fixed 0.25 meant the plane (gear offset 0.16) sitting ON
    // a raised pad/roof never saw that surface and fell through it
    // in a bounce loop, killing the rollout
    const consider = (top: number) => {
      if (top <= this.dronePos.y - this.groundOffset() + 0.03 &&
          top > y) y = top;
    };
    if (this.rcMode) {
      for (const s of this.rcSolids) {
        if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
          consider(s.top);
        }
      }
    }
    // roofs and object tops are landable: building roof, office
    // roof, skylights, rooftop units, static trailers, crates...
    for (const s of this.warehouse.airSolids) {
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        consider(s.maxY);
      }
    }
    // spotted dock trailers: roof at 3.68 over the trailer footprint
    for (const door of this.warehouse.doors) {
      if (!door.trailerGroup.visible) continue;
      const wz = doorWallZ(door.def);
      const dir = doorDir(door.def);
      const out = (z - wz) * dir;
      if (Math.abs(x - door.def.x) <= TRAILER.width / 2 &&
          out >= 0 && out <= TRAILER.depth) consider(TRAILER.height + 0.14);
    }
    // yard vans
    for (const t of this.yardTrailers) {
      if (!t.group.visible) continue;
      const dx = x - t.x;
      const dz = z - t.z;
      const cos = Math.cos(t.heading);
      const sin = Math.sin(t.heading);
      const lx = cos * dx - sin * dz;
      const lz = sin * dx + cos * dz;
      if (Math.abs(lx) <= 1.33 && Math.abs(lz) <= 8.13) {
        consider(RAMP.yardY + 4.32);
      }
    }
    return y;
  }

  /** Every solid volume the aircraft must not pass through
   *  (David: walls, trailers, objects, roofs — all solid).
   *  Static building volumes + colliders with heights, dock
   *  trailer shells (open rear you can fly into, closed shutter
   *  you can't), freight, lifts, semis, yard vans, customer rig.
   *  Boxes may be yaw-rotated (vans, trucks, skids). */
  private aircraftSolids(): Array<{
    cx: number; cy: number; cz: number;
    hx: number; hy: number; hz: number;
    cos: number; sin: number; label: string;
  }> {
    const out: Array<{
      cx: number; cy: number; cz: number;
      hx: number; hy: number; hz: number;
      cos: number; sin: number; label: string;
    }> = [];
    const aabb = (b: AirSolid) => out.push({
      cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2,
      cz: (b.minZ + b.maxZ) / 2,
      hx: (b.maxX - b.minX) / 2, hy: (b.maxY - b.minY) / 2,
      hz: (b.maxZ - b.minZ) / 2, cos: 1, sin: 0, label: b.label,
    });
    for (const b of this.warehouse.airSolids) aabb(b);
    for (const c of this.warehouse.colliders) {
      const top = c.top ?? 2.2;
      aabb({
        minX: c.minX, maxX: c.maxX, minY: -1.2, maxY: top,
        minZ: c.minZ, maxZ: c.maxZ,
        label: top >= 8 ? "the wall" : "an object",
      });
    }
    if (this.rcMode) {
      for (const b of this.rcSolids) {
        aabb({
          minX: b.minX, maxX: b.maxX, minY: b.bottom, maxY: b.top,
          minZ: b.minZ, maxZ: b.maxZ, label: "an obstacle",
        });
      }
      for (const b of this.rcAirBoxes) out.push(b);
    }
    const obb = (
      x: number, yBase: number, z: number, heading: number,
      hx: number, height: number, hz: number, label: string,
    ) => out.push({
      cx: x, cy: yBase + height / 2, cz: z, hx, hy: height / 2, hz,
      cos: Math.cos(heading), sin: Math.sin(heading), label,
    });
    // dock trailers: side walls + roof + nose; the rear is open
    // when a trailer is spotted, plugged by the shutter when not
    for (const door of this.warehouse.doors) {
      const def = door.def;
      const wz = doorWallZ(def);
      const dir = doorDir(def);
      const zFar = wz + dir * TRAILER.depth;
      const zMin = Math.min(wz, zFar);
      const zMax = Math.max(wz, zFar);
      if (door.trailerGroup.visible) {
        for (const sx of [-1, 1]) {
          aabb({
            minX: def.x + sx * (TRAILER.width / 2) - 0.09,
            maxX: def.x + sx * (TRAILER.width / 2) + 0.09,
            minY: 0, maxY: TRAILER.height, minZ: zMin, maxZ: zMax,
            label: "the trailer wall",
          });
        }
        aabb({
          minX: def.x - TRAILER.width / 2 - 0.08,
          maxX: def.x + TRAILER.width / 2 + 0.08,
          minY: TRAILER.height, maxY: TRAILER.height + 0.14,
          minZ: zMin, maxZ: zMax, label: "the trailer roof",
        });
        aabb({
          minX: def.x - TRAILER.width / 2,
          maxX: def.x + TRAILER.width / 2,
          minY: 0, maxY: TRAILER.height,
          minZ: zFar - 0.1, maxZ: zFar + 0.1, label: "the trailer nose",
        });
        const st = this.doorState.get(def.num);
        if (st?.board) {
          aabb({
            minX: def.x - TRAILER.width / 2 + 0.1,
            maxX: def.x + TRAILER.width / 2 - 0.1,
            minY: st.deckY - 0.04, maxY: st.deckY + 0.08,
            minZ: st.deckZ - 1.9, maxZ: st.deckZ + 1.9,
            label: "the deck board",
          });
        }
      } else {
        // shutter down / no trailer: the opening is a wall
        aabb({
          minX: def.x - 1.78, maxX: def.x + 1.78,
          minY: 0, maxY: 4.1, minZ: wz - 0.22, maxZ: wz + 0.22,
          label: "the closed door",
        });
      }
    }
    // freight skids wherever they sit (staging, deck, forks)
    for (const pal of this.pallets) {
      if (!pal.group.visible || pal.state === "pending") continue;
      const pos = pal.group.position;
      obb(pos.x, pos.y, pos.z, pal.group.rotation.y,
        Math.max(0.4, (pal.dimsIn[0] ?? 48) / 39.37 / 2),
        Math.max(0.3, pal.height),
        Math.max(0.4, (pal.dimsIn[1] ?? 40) / 39.37 / 2),
        "a skid of freight");
    }
    // lifts: yours, the AI crew's, co-op teammates'
    obb(this.pos.x, groundY(this.pos.x, this.pos.z), this.pos.z,
      this.heading, 0.62, 2.4, 1.2, "a forklift");
    for (const ai of this.ais) {
      if (!ai.rig.group.visible) continue;
      obb(ai.pos.x, 0, ai.pos.z, ai.heading, 0.62, 2.4, 1.2, "a forklift");
    }
    for (const remote of this.remotes.values()) {
      if (remote.mode !== "drive" || !remote.rig.group.visible) continue;
      obb(remote.target.x, 0, remote.target.z, remote.heading,
        0.62, 2.4, 1.2, "a forklift");
    }
    // semis + yard vans + traffic + customer rig
    obb(this.hostler.x, RAMP.yardY, this.hostler.z, this.hostler.heading,
      1.35, 3.6, 4.7, "the semi");
    if (this.aiHostlerOn) {
      const a = this.aiHostlerState;
      obb(a.x, RAMP.yardY, a.z, a.heading, 1.35, 3.6, 4.7, "the semi");
    }
    for (const tr of this.traffic) {
      if (!tr.active) continue;
      obb(tr.x, RAMP.yardY, tr.z, tr.heading, 1.35, 3.6, 4.7, "a semi");
    }
    for (const t of this.yardTrailers) {
      if (!t.group.visible) continue;
      obb(t.x, RAMP.yardY + 1.1, t.z, t.heading,
        1.36, 3.2, 8.16, "a trailer");
    }
    if (this.customer) {
      const r = this.customerRect();
      aabb({
        minX: r.minX, maxX: r.maxX, minY: RAMP.yardY, maxY: 0.9,
        minZ: r.minZ, maxZ: r.maxZ, label: "the customer's rig",
      });
    }
    return out;
  }

  /** Swept aircraft collision: the segment flown this frame vs
   *  every solid volume (expanded by the airframe radius), so
   *  even a full-speed run at a wall stops at the surface and
   *  slides along it instead of tunnelling through. */
  private collideAircraft(prev: THREE.Vector3) {
    const info = AIRCRAFT_INFO[this.hotas.aircraft];
    const r = info.radius;
    const ry = info.vRadius;
    const solids = this.aircraftSolids();
    let start = prev.clone();
    let target = this.dronePos.clone();
    for (let iter = 0; iter < 3; iter++) {
      const d = target.clone().sub(start);
      let bestT = Infinity;
      let bestN: THREE.Vector3 | null = null;
      let bestLabel = "";
      let bestDepth = 0;
      for (const b of solids) {
        // standing/landing ON a top is not a wall hit: if the
        // skids/gear started this frame at or above the box top,
        // it's a landing surface (pad, crate, roof, trailer) —
        // colliding with it used to shove the aircraft sideways
        // and eat velocity/inputs the whole time she sat on it
        if (start.y - this.groundOffset() >= b.cy + b.hy - 0.06) {
          continue;
        }
        // segment into the box's local frame
        const ox = start.x - b.cx;
        const oz = start.z - b.cz;
        const lo = [
          b.cos * ox - b.sin * oz, start.y - b.cy,
          b.sin * ox + b.cos * oz,
        ];
        const ld = [
          b.cos * d.x - b.sin * d.z, d.y, b.sin * d.x + b.cos * d.z,
        ];
        const half = [b.hx + r, b.hy + ry, b.hz + r];
        let tMin = 0;
        let tMax = 1;
        let axis = -1;
        let sign = 0;
        let ok = true;
        for (let i = 0; i < 3; i++) {
          const o = lo[i] ?? 0;
          const dd = ld[i] ?? 0;
          const h = half[i] ?? 0;
          if (Math.abs(dd) < 1e-9) {
            if (o < -h || o > h) { ok = false; break; }
          } else {
            let t1 = (-h - o) / dd;
            let t2 = (h - o) / dd;
            let sgn = -1;
            if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sgn = 1; }
            if (t1 > tMin) { tMin = t1; axis = i; sign = sgn; }
            tMax = Math.min(tMax, t2);
            if (tMin > tMax) { ok = false; break; }
          }
        }
        if (!ok || tMax < 0 || tMin > 1) continue;
        if (axis === -1) {
          // start already inside: push out along the shallowest axis
          let depth = Infinity;
          let ax = 0;
          let sgn = 1;
          for (let i = 0; i < 3; i++) {
            const o = lo[i] ?? 0;
            const h = half[i] ?? 0;
            const push = h - Math.abs(o);
            if (push < depth) { depth = push; ax = i; sgn = o >= 0 ? 1 : -1; }
          }
          if (0 < bestT) {
            bestT = 0;
            bestDepth = depth;
            const ln = [0, 0, 0];
            ln[ax] = sgn;
            bestN = new THREE.Vector3(
              b.cos * (ln[0] ?? 0) + b.sin * (ln[2] ?? 0),
              ln[1] ?? 0,
              -b.sin * (ln[0] ?? 0) + b.cos * (ln[2] ?? 0));
            bestLabel = b.label;
          }
          continue;
        }
        if (tMin < bestT) {
          bestT = tMin;
          bestDepth = 0;
          const ln = [0, 0, 0];
          ln[axis] = sign;
          bestN = new THREE.Vector3(
            b.cos * (ln[0] ?? 0) + b.sin * (ln[2] ?? 0),
            ln[1] ?? 0,
            -b.sin * (ln[0] ?? 0) + b.cos * (ln[2] ?? 0));
          bestLabel = b.label;
        }
      }
      if (!bestN) break;
      const hit = start.clone().addScaledVector(d, bestT)
        .addScaledVector(bestN, bestDepth + 0.012);
      // velocity: kill the into-surface part, small bounce back
      const vn = this.droneVel.dot(bestN);
      if (vn < 0) {
        this.droneVel.addScaledVector(bestN, -vn * 1.18);
        const impact = -vn;
        if (impact > 2.4 && this.elapsed > this.airHitCd) {
          this.airHitCd = this.elapsed + 2.5;
          this.audio.thud(impact > 7);
          this.showToast(
            impact > 9
              ? `💥 Slammed into ${bestLabel}! Ease off — she'll only take so much.`
              : `💥 Clipped ${bestLabel}!`,
            true);
        }
        if (this.hotas.aircraft !== "quad" && impact > 5) {
          this.heliAngVel.multiplyScalar(0.55);
        }
        // hard hit with the rotor/prop turning = blades shatter
        if (impact > 8.5 && (this.heliRotor > 0.4 ||
            this.planeThrottle > 0.25 || this.hotas.aircraft === "quad")) {
          this.propStrike(`smashed into ${bestLabel}`);
        }
      }
      // remaining travel slides along the surface
      const remain = target.clone().sub(hit);
      remain.addScaledVector(bestN, -remain.dot(bestN));
      start = hit;
      target = hit.clone().add(remain);
      this.dronePos.copy(hit);
    }
    this.dronePos.copy(target);
  }

  /** RC obstacle course (David): 8 numbered gates around the hall
   *  (next gate pulses), slalom pylons, crate stacks, a fly-under
   *  arch, a ground pad and a raised pad to land on. Same layout
   *  for everyone, so co-op crews fly the identical course. */
  private buildRcCourse() {
    if (this.rcCourse) return;
    const course = new THREE.Group();
    this.rcCourse = course;
    course.visible = false;
    const solid = (
      cx: number, cz: number, w: number, d: number,
      bottom: number, top: number,
    ) => this.rcSolids.push({
      minX: cx - w / 2, maxX: cx + w / 2,
      minZ: cz - d / 2, maxZ: cz + d / 2, bottom, top,
    });
    // ---- gates
    // the lap uses the WHOLE building: south straight east through
    // the east dock, around the east end, back west along the north
    const gateDefs: Array<[number, number, number, "x" | "z"]> = [
      [0, 3.4, 17, "z"], [24, 4.8, 15, "x"], [48, 3.6, 14, "x"],
      [62, 5.2, 0, "z"], [52, 3.8, -16, "x"], [24, 5.8, -15, "x"],
      [-14, 4.6, -15, "x"], [-29, 3.4, 4, "z"],
    ];
    gateDefs.forEach(([x, y, z, axis], i) => {
      const color = i % 2 ? 0x14c8dc : 0xff7a1a;
      const gateMat = new THREE.MeshStandardMaterial({
        color, emissive: color, emissiveIntensity: 0.7,
        roughness: 0.4,
      });
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.3, 0.13, 10, 40), gateMat);
      ring.position.set(x, y, z);
      if (axis === "x") ring.rotation.y = Math.PI / 2;
      ring.castShadow = true;
      course.add(ring);
      const label = nameSprite(`GATE ${i + 1}`, i % 2 ? "#7fe8f4" : "#ffb35c");
      label.position.set(x, y + 2.85, z);
      course.add(label);
      // low gates stand on legs, high gates hang from the roof
      const legMat = mat(0x2b3038, 0.7, 0.3);
      if (y <= 3.8) {
        for (const s of [-1, 1]) {
          const foot = axis === "z"
            ? new THREE.Vector3(x + s * 2.5, 0, z)
            : new THREE.Vector3(x, 0, z + s * 2.5);
          const hip = axis === "z"
            ? new THREE.Vector3(x + s * 1.7, y - 1.55, z)
            : new THREE.Vector3(x, y - 1.55, z + s * 1.7);
          course.add(rodBetween(foot, hip, 0.055, legMat));
          course.add(cyl(0.32, 0.38, 0.12, legMat, foot.x, 0.06, foot.z, 14));
        }
      } else {
        for (const s of [-1, 1]) {
          const top = axis === "z"
            ? new THREE.Vector3(x + s * 1.7, 9, z)
            : new THREE.Vector3(x, 9, z + s * 1.7);
          const hip = axis === "z"
            ? new THREE.Vector3(x + s * 1.7, y + 1.55, z)
            : new THREE.Vector3(x, y + 1.55, z + s * 1.7);
          course.add(rodBetween(hip, top, 0.03, legMat));
        }
      }
      this.rcGates.push({
        pos: new THREE.Vector3(x, y, z), axis, radius: 2.3,
        mat: gateMat, ring,
      });
    });
    // ---- slalom pylons (striped, solid)
    const stripeTex = canvasTex(64, 256, (g, w, h) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? "#f2f0ea" : "#e85d04";
        g.fillRect(0, i * h / 8, w, h / 8);
      }
    }, [2, 1]);
    for (const [x, z] of [[-16, 7], [16, -6], [-4, -12], [20, 8], [56, -6], [38, 6]] as const) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.26, 6.5, 14),
        new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6 }));
      pole.position.set(x, 3.25, z);
      pole.castShadow = true;
      course.add(pole);
      course.add(ball(0.3, mat(0xffd21f, 0.5), x, 6.65, z));
      course.add(cyl(0.55, 0.65, 0.18, mat(0x2b3038, 0.8), x, 0.09, z, 16));
      solid(x, z, 0.55, 0.55, 0, 6.5);
    }
    // ---- crate stacks (solid, landable tops)
    const crate = (
      x: number, z: number, w: number, h: number, d: number, color: number,
    ) => {
      course.add(rbox(w, h, d, mat(color, 0.85), x, h / 2, z, 0.06));
      course.add(rbox(w + 0.12, 0.14, d + 0.12, mat(0x2b3038, 0.8),
        x, h - 0.07, z, 0.04));
      for (const s of [-1, 1]) {
        course.add(box(w * 0.96, 0.22, 0.04, mat(0xffd21f, 0.6),
          x, h * 0.55, z + s * (d / 2 + 0.01)));
      }
      solid(x, z, w, d, 0, h);
    };
    crate(-20, 18.5, 4, 2.4, 3.6, 0x2e6da4);
    crate(22, 19.5, 5, 3.2, 3.6, 0xb3541e);
    crate(-35, -17, 6, 4, 5, 0x4a6741);
    crate(64, -19, 6, 2.8, 5, 0x5b5f6e);
    crate(58, 20.5, 5, 3.4, 4, 0x7a4a8c);
    // ---- fly-under arch on the west straight (before gate 7)
    const archMat = mat(0x7a2fd0, 0.6, 0.15);
    for (const sx of [-1, 1]) {
      course.add(rbox(1.1, 4.4, 1.1, archMat, -29 + sx * 3.4, 2.2, 6, 0.08));
      solid(-29 + sx * 3.4, 6, 1.1, 1.1, 0, 4.4);
    }
    course.add(rbox(8.4, 1.1, 1.3, archMat, -29, 4.85, 6, 0.08));
    course.add(box(8.4, 0.24, 0.05, mat(0xffd21f, 0.6), -29, 4.42, 5.32));
    solid(-29, 6, 8.4, 1.3, 4.3, 5.4);
    const archLabel = nameSprite("FLY UNDER", "#d8b4fe");
    archLabel.position.set(-29, 6.1, 6);
    course.add(archLabel);
    // ---- landing pads: ground pad + raised precision pad
    const padTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#23272e"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#ffd21f"; g.lineWidth = 12;
      g.beginPath(); g.arc(w / 2, h / 2, 104, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#ffd21f";
      g.font = "900 130px Arial"; g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("H", w / 2, h / 2 + 6);
    });
    const pad = (x: number, y: number, z: number, r: number) => {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(r, 36),
        new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.85 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      course.add(m);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        course.add(ball(0.07, new THREE.MeshStandardMaterial({
          color: 0x22ff88, emissive: 0x22ff88, emissiveIntensity: 2.2,
        }), x + Math.cos(a) * (r + 0.12), y + 0.05, z + Math.sin(a) * (r + 0.12)));
      }
    };
    pad(33, 0.03, 13, 2.8);
    pad(63, 0.03, -12, 2.8); // east-end pad, whole building in play
    // raised platform pad, west side: precision landing challenge
    course.add(rbox(5.4, 2.2, 5.4, mat(0x3d434e, 0.8), -35, 1.1, 13, 0.06));
    course.add(box(5.5, 0.18, 5.5, mat(0xffd21f, 0.65), -35, 2.12, 13));
    solid(-35, 13, 5.4, 5.4, 0, 2.2);
    pad(-35, 2.23, 13, 2.3);
    const padLabel = nameSprite("LAND HERE", "#ffe9a8");
    padLabel.position.set(-35, 3.6, 13);
    course.add(padLabel);
    // ---- FLYING FUN clutter (David): airstrips + pads everywhere
    // and giant everyday dock objects to thread, since we're small
    const airBox = (
      cx: number, cy: number, cz: number,
      hx: number, hy: number, hz: number, label: string,
    ) => this.rcAirBoxes.push({
      cx, cy, cz, hx, hy, hz, cos: 1, sin: 0, label,
    });
    const labelAt = (text: string, x: number, y: number, z: number,
      color = "#ffe9a8") => {
      const sp = nameSprite(text, color);
      sp.position.set(x, y, z);
      sp.scale.set(4.6, 1.15, 1);
      course.add(sp);
    };
    // airstrip: dark slab, centreline dashes, threshold bars,
    // edge lights — land the tiny plane / set the heli down
    const strip = (
      cx: number, cy: number, cz: number,
      len: number, wid: number, alongX: boolean, name: string,
    ) => {
      const slab = box(alongX ? len : wid, 0.05, alongX ? wid : len,
        mat(0x2c2f36, 0.9), cx, cy, cz);
      slab.receiveShadow = true;
      course.add(slab);
      const dashMat = mat(0xf2f0ea, 0.7);
      for (let d = -len / 2 + 3; d < len / 2 - 2; d += 4) {
        course.add(box(alongX ? 2 : 0.28, 0.02, alongX ? 0.28 : 2,
          dashMat, cx + (alongX ? d : 0), cy + 0.04,
          cz + (alongX ? 0 : d)));
      }
      for (const e of [-1, 1]) {
        for (let i = -2; i <= 2; i++) {
          course.add(box(alongX ? 1.6 : 0.4, 0.02, alongX ? 0.4 : 1.6,
            dashMat,
            cx + (alongX ? e * (len / 2 - 1.2) : i * wid / 5.5),
            cy + 0.04,
            cz + (alongX ? i * wid / 5.5 : e * (len / 2 - 1.2))));
        }
      }
      const lightMat = new THREE.MeshStandardMaterial({
        color: 0xffd21f, emissive: 0xffb300, emissiveIntensity: 2.4,
        roughness: 0.4,
      });
      for (let d = -len / 2; d <= len / 2; d += 8) {
        for (const sd of [-1, 1]) {
          course.add(ball(0.11, lightMat,
            cx + (alongX ? d : sd * (wid / 2 + 0.25)), cy + 0.12,
            cz + (alongX ? sd * (wid / 2 + 0.25) : d)));
        }
      }
      labelAt(name, cx, cy + 2.2, cz - (alongX ? wid / 2 + 1.6 : 0));
    };
    strip(14, 0.03, 0, 96, 5, true, "DOCK STRIP");
    strip(15, 9.27, -4, 84, 4.2, true, "ROOF STRIP");
    strip(10, RAMP.yardY + 0.04, -58, 116, 6, true, "NORTH STRIP");
    strip(24, RAMP.yardY + 0.04, 54, 104, 6, true, "SOUTH STRIP");
    strip(152, RAMP.yardY + 0.04, 18, 96, 6, false, "EAST FIELD");
    strip(-64, RAMP.yardY + 0.04, -34, 64, 5.4, false, "WEST STRIP");
    // pads on every roof that will hold still
    pad(56, 9.27, 16, 2.6);
    labelAt("ROOF PAD", 56, 11.4, 16);
    pad(-35, 3.84, 32, 2.1);
    pad(-58, RAMP.yardY + 0.04, -44, 2.8);
    pad(132, RAMP.yardY + 0.04, -14, 3);
    pad(88, RAMP.yardY + 0.04, 44, 2.8);
    pad(-70, RAMP.yardY + 0.04, 34, 2.8);

    // ring of segment solids so you can fly THROUGH the hole and
    // still clip the rim (donut, mug handle, tires, tape, keys)
    const ringSolid = (
      cx: number, cy: number, cz: number, r: number, tube: number,
      axis: "x" | "z", label: string,
    ) => {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2;
        const px = axis === "z" ? cx + Math.cos(a) * r : cx;
        const pz = axis === "z" ? cz : cz + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        airBox(px, py, pz,
          axis === "z" ? tube * 1.35 : tube,
          tube * 1.35,
          axis === "z" ? tube : tube * 1.35, label);
      }
    };
    const torus = (
      r: number, tube: number, material: THREE.Material,
      x: number, y: number, z: number, axis: "x" | "z",
    ) => {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(r, tube, 14, 36), material);
      m.position.set(x, y, z);
      if (axis === "x") m.rotation.y = Math.PI / 2;
      m.castShadow = true;
      course.add(m);
      return m;
    };
    // giant coffee mug, south apron — thread the handle
    {
      const x = 34, z = 44, base = RAMP.yardY;
      const mug = cyl(2.6, 2.3, 4.6, mat(0xf2f0ea, 0.35), x, base + 2.3, z, 28);
      course.add(mug);
      course.add(cyl(2.35, 2.35, 0.18, mat(0x3a2415, 0.25), x, base + 4.55, z, 28));
      course.add(box(0.06, 1.4, 3.4, mat(0x4d148c, 0.5), x - 2.58, base + 2.5, z));
      torus(1.7, 0.42, mat(0xf2f0ea, 0.35), x + 3.4, base + 2.5, z, "x");
      airBox(x, base + 2.3, z, 2.55, 2.3, 2.55, "the giant coffee mug");
      ringSolid(x + 3.4, base + 2.5, z, 1.7, 0.42, "x", "the mug handle");
      labelAt("☕ COFFEE — THREAD THE HANDLE", x, base + 6.4, z);
    }
    // giant donut upright on the roof — fly through the hole
    {
      const x = 52, y = 12.6, z = 14;
      torus(3.1, 1.15, mat(0xd9a05b, 0.8), x, y, z, "x");
      torus(3.1, 1.02, mat(0xe85d9e, 0.55), x - 0.35, y, z, "x");
      for (let i = 0; i < 26; i++) {
        const a = i / 26 * Math.PI * 2;
        const spr = box(0.34, 0.09, 0.09,
          mat([0xffd21f, 0x14c8dc, 0x22ff88, 0xffffff][i % 4] ?? 0xffffff, 0.5),
          x - 1.25, y + Math.sin(a) * 3.1, z + Math.cos(a) * 3.1);
        spr.rotation.x = a;
        course.add(spr);
      }
      for (const sd of [-1, 1]) {
        course.add(rodBetween(
          new THREE.Vector3(x, 9.25, z + sd * 2.6),
          new THREE.Vector3(x, y - 2.4, z + sd * 1.7), 0.12,
          mat(0x2b3038, 0.7, 0.3)));
      }
      ringSolid(x, y, z, 3.1, 1.15, "x", "the giant donut");
      labelAt("🍩 DONUT", x, y + 5.2, z, "#ffb3d9");
    }
    // giant tire tunnel, north yard — three hoops in a row
    for (let i = 0; i < 3; i++) {
      const z = -46 - i * 7;
      torus(2.7, 0.95, mat(0x1c1e22, 0.9), -24, RAMP.yardY + 3.4, z, "z");
      torus(2.7, 0.2, mat(0xf5c518, 0.6), -24, RAMP.yardY + 3.4, z - 0.95, "z");
      ringSolid(-24, RAMP.yardY + 3.4, z, 2.7, 0.95, "z", "a giant tire");
    }
    labelAt("🛞 TIRE TUNNEL", -24, RAMP.yardY + 8.6, -53);
    // giant cardboard box tunnel, east field — FRAGILE, fly through
    {
      const x = 122, z = 34, base = RAMP.yardY;
      const card = mat(0xb98a5a, 0.95);
      const cardDark = mat(0x9a7448, 0.95);
      for (const sd of [-1, 1]) {
        course.add(box(0.35, 6.4, 11, card, x + sd * 3.6, base + 3.2, z));
        airBox(x + sd * 3.6, base + 3.2, z, 0.2, 3.2, 5.5, "the cardboard box");
        const flap = box(3.4, 0.18, 11, cardDark, x + sd * 5.4, base + 7.1, z);
        flap.rotation.z = sd * 0.5;
        course.add(flap);
      }
      course.add(box(7.6, 0.35, 11, card, x, base + 6.55, z));
      airBox(x, base + 6.55, z, 3.8, 0.2, 5.5, "the cardboard box");
      course.add(box(1.1, 0.06, 11, mat(0xd8cfc0, 0.7), x, base + 6.76, z));
      const fragile = new THREE.Mesh(
        new THREE.PlaneGeometry(4.6, 1.6),
        new THREE.MeshStandardMaterial({
          map: canvasTex(512, 180, (g, w, h) => {
            g.fillStyle = "#c8a06c"; g.fillRect(0, 0, w, h);
            g.fillStyle = "#7a1f1f";
            g.font = "900 72px Arial"; g.textAlign = "center";
            g.fillText("FRAGILE", w / 2, 82);
            g.font = "900 44px Arial";
            g.fillText("THIS SIDE UP ↑", w / 2, 146);
          }),
          roughness: 0.9,
        }));
      fragile.position.set(x - 3.82, base + 3.6, z);
      fragile.rotation.y = -Math.PI / 2;
      course.add(fragile);
      labelAt("📦 BOX TUNNEL", x, base + 9.4, z);
    }
    // giant traffic cone, west yard
    {
      const x = -72, z = -18, base = RAMP.yardY;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(3.1, 9.5, 24), mat(0xe85d04, 0.65));
      cone.position.set(x, base + 4.75, z);
      cone.castShadow = true;
      course.add(cone);
      for (const [hy, hr] of [[3.4, 2.05], [6.1, 1.2]] as const) {
        course.add(cyl(hr, hr + 0.28, 1.15, mat(0xf2f0ea, 0.6),
          x, base + hy, z, 24));
      }
      course.add(box(7.4, 0.4, 7.4, mat(0x2b3038, 0.85), x, base + 0.2, z));
      airBox(x, base + 1.6, z, 2.6, 1.6, 2.6, "the giant cone");
      airBox(x, base + 4.6, z, 1.7, 1.6, 1.7, "the giant cone");
      airBox(x, base + 7.6, z, 0.85, 1.7, 0.85, "the giant cone");
      labelAt("🚧 BIG CONE", x, base + 11.6, z);
    }
    // tape roll ring floating over the pond
    torus(4.2, 1.25, mat(0xd8cfc0, 0.45), 152, 9, -80, "z");
    torus(4.2, 0.5, mat(0x4d148c, 0.5), 152, 9, -81.1, "z");
    ringSolid(152, 9, -80, 4.2, 1.25, "z", "the tape roll");
    labelAt("🧻 TAPE ROLL", 152, 15.6, -80);
    // pallet arch inside the east dock — fly under the bridge
    // pallet; kept north of the Dock Strip so the strip is clear
    {
      const x = 44, z = -10;
      const wood = mat(0xa8835c, 0.9);
      for (const sd of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          course.add(box(1.5, 0.42, 1.5, wood, x, 0.25 + i * 0.46, z + sd * 3.1));
        }
        airBox(x, 2.1, z + sd * 3.1, 0.8, 2.1, 0.8, "a pallet stack");
      }
      course.add(box(1.7, 0.3, 8.6, wood, x, 4.55, z));
      for (let i = -3; i <= 3; i++) {
        course.add(box(1.7, 0.34, 0.5, mat(0x8a6a44, 0.9), x, 4.85, z + i * 1.15));
      }
      airBox(x, 4.7, z, 0.9, 0.35, 4.3, "the pallet bridge");
      labelAt("PALLET ARCH", x, 6.6, z);
    }
    // giant soda can, south field
    {
      const x = 66, z = 72, base = RAMP.yardY;
      course.add(cyl(2.2, 2.2, 7, mat(0xc0272d, 0.3, 0.5), x, base + 3.5, z, 28));
      course.add(cyl(1.9, 2.2, 0.5, mat(0xc8ccd4, 0.3, 0.8), x, base + 7.2, z, 28));
      course.add(box(0.06, 2.2, 3.2, mat(0xf2f0ea, 0.4), x - 2.2, base + 3.8, z));
      airBox(x, base + 3.6, z, 2.2, 3.6, 2.2, "the giant soda can");
      labelAt("🥤 SODA", x, base + 9.6, z);
    }
    // shipping-tube tunnel, north-east yard — bore straight through
    {
      const x = 98, z = -56, cy = RAMP.yardY + 3.1;
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(2.7, 2.7, 13, 24, 1, true),
        new THREE.MeshStandardMaterial({
          color: 0xc9a876, roughness: 0.85, side: THREE.DoubleSide,
        }));
      tube.rotation.z = Math.PI / 2;
      tube.position.set(x, cy, z);
      tube.castShadow = true;
      course.add(tube);
      for (const e of [-1, 1]) {
        torus(2.7, 0.22, mat(0x4d148c, 0.6), x + e * 6.5, cy, z, "x");
        ringSolid(x + e * 6.5, cy, z, 2.7, 0.3, "x", "the shipping tube");
        course.add(box(1.2, cy - RAMP.yardY, 3.4, mat(0x2b3038, 0.85),
          x + e * 4.5, RAMP.yardY + (cy - RAMP.yardY) / 2 - 0.4, z));
      }
      airBox(x, cy + 2.55, z, 6.5, 0.35, 2.2, "the shipping tube");
      airBox(x, cy - 2.55, z, 6.5, 0.35, 2.2, "the shipping tube");
      airBox(x, cy, z - 2.55, 6.5, 2.2, 0.35, "the shipping tube");
      airBox(x, cy, z + 2.55, 6.5, 2.2, 0.35, "the shipping tube");
      labelAt("📜 SHIPPING TUBE", x, cy + 5.4, z);
    }
    // giant key ring + key, east yard — thread the ring
    {
      const x = 96, y = 13, z = 46;
      torus(3.6, 0.34, MAT.chrome, x, y, z, "x");
      ringSolid(x, y, z, 3.6, 0.34, "x", "the key ring");
      const keyMat = mat(0xd8b34a, 0.35, 0.8);
      const bow = torus(1.15, 0.3, keyMat, x, y - 4.6, z + 1.2, "x");
      bow.rotation.x = 0.3;
      course.add(box(0.34, 4.6, 0.7, keyMat, x, y - 7.6, z + 1.2));
      course.add(box(0.34, 0.8, 1.3, keyMat, x, y - 9.2, z + 1.55));
      course.add(box(0.34, 0.8, 1.0, keyMat, x, y - 8.1, z + 1.4));
      airBox(x, y - 7.4, z + 1.2, 0.25, 2.6, 0.7, "the giant key");
      labelAt("🔑 KEYS", x, y + 5.6, z);
    }
    // giant padlock at the south gate — shackle is a fly-through
    {
      const x = -52, z = 92, base = RAMP.yardY;
      course.add(rbox(5.4, 5.6, 1.7, mat(0x8a9096, 0.35, 0.8), x, base + 2.8, z, 0.3));
      const keyhole = cyl(
        0.65, 0.65, 0.3, mat(0x23262b, 0.6), x, base + 3.4, z - 0.9, 18);
      keyhole.rotation.x = Math.PI / 2;
      course.add(keyhole);
      const shackle = new THREE.Mesh(
        new THREE.TorusGeometry(2.5, 0.5, 12, 28, Math.PI), MAT.chrome);
      shackle.position.set(x, base + 5.6, z);
      shackle.castShadow = true;
      course.add(shackle);
      airBox(x, base + 2.8, z, 2.7, 2.8, 0.9, "the giant padlock");
      ringSolid(x, base + 5.6, z, 2.5, 0.5, "z", "the padlock shackle");
      labelAt("🔒 PADLOCK", x, base + 10.4, z);
    }
    this.scene.add(course);
  }

  /** Per-frame course logic: next-gate pulse, gate pass/clip,
   *  solid obstacle collision. */
  private updateRcCourse(prev: THREE.Vector3) {
    const pos = this.dronePos;
    this.rcGates.forEach((gate, i) => {
      const isNext = i === this.rcGateIdx;
      gate.mat.emissiveIntensity = isNext
        ? 1.7 + Math.sin(this.elapsed * 6) * 0.8 : 0.55;
      const sc = isNext ? 1 + Math.sin(this.elapsed * 6) * 0.03 : 1;
      gate.ring.scale.set(sc, sc, sc);
    });
    // gate crossing (either direction counts)
    const gate = this.rcGates[this.rcGateIdx];
    if (gate) {
      const a = gate.axis === "z" ? prev.z - gate.pos.z : prev.x - gate.pos.x;
      const b = gate.axis === "z" ? pos.z - gate.pos.z : pos.x - gate.pos.x;
      if (a !== 0 && Math.sign(a) !== Math.sign(b)) {
        const t = Math.abs(a) / (Math.abs(a) + Math.abs(b));
        const cx = prev.x + (pos.x - prev.x) * t;
        const cy = prev.y + (pos.y - prev.y) * t;
        const cz = prev.z + (pos.z - prev.z) * t;
        const radial = gate.axis === "z"
          ? Math.hypot(cx - gate.pos.x, cy - gate.pos.y)
          : Math.hypot(cz - gate.pos.z, cy - gate.pos.y);
        if (radial < gate.radius - 0.2) {
          if (this.rcGateIdx === 0) this.rcLapStart = this.elapsed;
          this.rcGateIdx++;
          if (this.rcGateIdx >= this.rcGates.length) {
            const lap = this.elapsed - this.rcLapStart;
            this.rcGateIdx = 0;
            this.showToast(
              `🏁 Course complete — ${lap.toFixed(1)}s lap! Gate 1 is lit again.`,
              false);
          } else {
            this.showToast(
              `✅ Gate ${this.rcGateIdx}/${this.rcGates.length} — next one is pulsing`,
              false);
          }
          this.emitHud();
        } else if (radial < gate.radius + 0.5) {
          this.droneVel.multiplyScalar(0.45);
          if (this.elapsed - this.rcClipToastAt > 4) {
            this.rcClipToastAt = this.elapsed;
            this.showToast("💥 Clipped the gate ring!", true);
          }
        }
      }
    }
    // solid obstacles: push out sideways, bleed the speed — but
    // never when she's standing on top of one (landed on a crate
    // stack / raised pad): that used to eject her sideways off
    // the pad and fight every input while she sat there
    const r = AIRCRAFT_INFO[this.hotas.aircraft].radius + 0.1;
    for (const s of this.rcSolids) {
      if (pos.x < s.minX - r || pos.x > s.maxX + r ||
          pos.z < s.minZ - r || pos.z > s.maxZ + r) continue;
      if (pos.y - this.groundOffset() >= s.top - 0.06 ||
          pos.y < s.bottom - 0.4) continue;
      const pushL = pos.x - (s.minX - r);
      const pushR = (s.maxX + r) - pos.x;
      const pushN = pos.z - (s.minZ - r);
      const pushS = (s.maxZ + r) - pos.z;
      const min = Math.min(pushL, pushR, pushN, pushS);
      if (min === pushL) { pos.x = s.minX - r; this.droneVel.x = Math.min(0, this.droneVel.x) * -0.25; }
      else if (min === pushR) { pos.x = s.maxX + r; this.droneVel.x = Math.max(0, this.droneVel.x) * -0.25; }
      else if (min === pushN) { pos.z = s.minZ - r; this.droneVel.z = Math.min(0, this.droneVel.z) * -0.25; }
      else { pos.z = s.maxZ + r; this.droneVel.z = Math.max(0, this.droneVel.z) * -0.25; }
      if (this.elapsed - this.rcClipToastAt > 4) {
        this.rcClipToastAt = this.elapsed;
        this.showToast("💥 Clipped an obstacle!", true);
      }
    }
  }

  /** Pose a character as an RC pilot (David): standing still on
   *  the dock, goggles on, transmitter in both hands, head
   *  tracking the aircraft. Tiny breathing/sway only — no walking. */
  private poseRcPilot(
    person: PersonRig, gear: RcPilotGear,
    stand: THREE.Vector3, facing: number,
    aircraftPos: THREE.Vector3,
    stickPitch: number, stickRoll: number, stickThr: number,
  ) {
    person.group.visible = true;
    person.group.position.copy(stand);
    person.group.rotation.set(0, facing, 0);
    gear.group.visible = true;
    const sway = Math.sin(this.elapsed * 1.4 + stand.x) * 0.012;
    person.legL.rotation.set(0.07, 0, 0.045);
    person.legR.rotation.set(-0.07, 0, -0.045);
    person.kneeL.rotation.x = -0.12;
    person.kneeR.rotation.x = -0.08;
    person.torso.rotation.set(0.05, 0, sway);
    person.torso.position.y = 0.82 + Math.sin(this.elapsed * 1.8 + stand.x) * 0.006;
    // arms forward/down to the transmitter, thumbs on the sticks
    person.armL.rotation.set(0.5, 0, 0.2);
    person.armR.rotation.set(0.5, 0, -0.2);
    // elbows bent, forearms level holding the transmitter
    person.elbowL.rotation.x = 0.95;
    person.elbowR.rotation.x = 0.95;
    gear.stickR.rotation.x = -stickPitch * 0.4;
    gear.stickR.rotation.z = -stickRoll * 0.4;
    gear.stickL.rotation.x = -stickThr * 0.4;
    // head tracks the aircraft through the goggles
    const dx = aircraftPos.x - stand.x;
    const dz = aircraftPos.z - stand.z;
    let rel = Math.atan2(-dx, -dz) - facing;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const horiz = Math.max(1, Math.hypot(dx, dz));
    const elev = Math.atan2(aircraftPos.y - 1.62, horiz);
    person.head.rotation.y +=
      (THREE.MathUtils.clamp(rel, -1.15, 1.15) - person.head.rotation.y) * 0.12;
    person.head.rotation.x +=
      (THREE.MathUtils.clamp(elev, -0.25, 0.85) - person.head.rotation.x) * 0.12;
    person.head.rotation.z = sway * 0.6;
  }

  /** Local pilot avatar while flying; gear follows the walker rig
   *  across character swaps. */
  private poseLocalPilot() {
    if (!this.pilotGear) this.pilotGear = buildRcPilotGear();
    if (this.pilotGear.group.parent !== this.walker.group) {
      this.walker.group.add(this.pilotGear.group);
    }
    // seated operator hides — you're standing out here now
    this.player.operator.visible = false;
    this.poseRcPilot(
      this.walker, this.pilotGear, this.pilotStand, this.pilotFacing,
      this.dronePos,
      isHeliKind(this.hotas.aircraft) ? this.heliCyclic.x
        : this.hotas.aircraft === "plane" ? this.planeControls.x : 0,
      isHeliKind(this.hotas.aircraft) ? this.heliCyclic.y
        : this.hotas.aircraft === "plane" ? this.planeControls.y : 0,
      isHeliKind(this.hotas.aircraft) ? this.heliCollective * 2 - 1
        : this.hotas.aircraft === "plane" ? this.planeThrottle * 2 - 1 : 0);
  }

  /** Recall: goggles/transmitter away, character back to normal. */
  private clearLocalPilot() {
    if (this.pilotGear) this.pilotGear.group.visible = false;
    this.walker.armL.rotation.set(0, 0, 0.06);
    this.walker.armR.rotation.set(0, 0, -0.06);
    this.walker.elbowL.rotation.x = 0.2;
    this.walker.elbowR.rotation.x = 0.2;
    this.walker.kneeL.rotation.x = -0.05;
    this.walker.kneeR.rotation.x = -0.05;
    this.walker.legL.rotation.set(0, 0, 0);
    this.walker.legR.rotation.set(0, 0, 0);
    this.walker.head.rotation.set(0, 0, 0);
    this.walker.torso.rotation.set(0, 0, 0);
    this.walker.torso.position.y = 0.82;
    if (this.mode === "foot" && this.gameMode === "dock") {
      this.walker.group.visible = true;
      this.walker.group.position.copy(this.footPos);
      this.walker.group.rotation.y = this.footHeading;
    } else {
      this.walker.group.visible = false;
    }
    this.player.operator.visible = this.mode !== "foot";
  }

  private updateDrone(dt: number) {
    if (this.spectateId) {
      // watching a teammate: your aircraft holds position (rotor
      // still turning, pose still live), inputs wait for your return
      this.droneVel.multiplyScalar(Math.exp(-dt * 2.5));
      this.poseAircraft(dt, true);
      this.poseLocalPilot();
      this.speed = 0;
      return;
    }
    const heli = isHeliKind(this.hotas.aircraft);
    const plane = this.hotas.aircraft === "plane";
    const pad = this.readHotas();
    if (pad.lookBound) {
      // absolute head position from the look axes, eased so it
      // doesn't snap; chase cam orbits by the same input
      const kLook = Math.min(1, dt * 10);
      if (this.droneFpv) {
        this.headYaw += (THREE.MathUtils.clamp(
          -pad.lookX * 2.2, -2.4, 2.4) - this.headYaw) * kLook;
        this.headPitch += (THREE.MathUtils.clamp(
          -pad.lookY * 0.8, -0.9, 0.7) - this.headPitch) * kLook;
      } else {
        this.camYaw += (pad.lookX * 2.4 - this.camYaw) * kLook;
        this.camPitch += (THREE.MathUtils.clamp(
          0.42 + pad.lookY * 0.7, -0.4, 1.2) - this.camPitch) * kLook;
      }
    }
    const k = this.keys;
    // keyboard blends with HOTAS (whichever is pushed harder
    // wins); keys are on/off switches, so they command a strong
    // but not full-throw deflection — full 1.0 steps felt twitchy
    const kbPitch = ((k.has("w") ? 1 : 0) + (k.has("s") ? -1 : 0)) * 0.85;
    const kbRoll = ((k.has("d") ? 1 : 0) + (k.has("a") ? -1 : 0)) * 0.85;
    const kbYaw = ((k.has("e") ? 1 : 0) + (k.has("q") ? -1 : 0)) * 0.85;
    // WARDOGS Little Bird layout on keys for the heli: Shift/Ctrl
    // collective, W/S + A/D cyclic, Q/E yaw. R/F still work too.
    const kbThr = (k.has(this.binds.liftUp) ? 1 : 0) +
      (k.has(this.binds.liftDown) ? -1 : 0) +
      (heli || plane
        ? (k.has("shift") ? 1 : 0) + (k.has("control") ? -1 : 0)
        : 0);
    const blend = (a: number, b: number) =>
      Math.abs(a) > Math.abs(b) ? a : b;
    const pitch = blend(pad.pitch, kbPitch);
    const roll = blend(pad.roll, kbRoll);
    const yawIn = blend(pad.yaw, kbYaw);
    const throttle = THREE.MathUtils.clamp(
      blend(pad.throttle, kbThr), -1.25, 1.25);
    const boost = pad.boost || (!heli && !plane && k.has("shift"));
    this.rcPrevPos.copy(this.dronePos);
    if (heli) {
      // Helis fly WARDOGS-style (lean-command + self-level +
      // coordinated turns). ACRO/STABLE is a drone setting.
      this.updateHeli(dt, pad.present,
        pitch, roll, yawIn, throttle, kbThr, boost);
    } else if (plane) {
      this.updatePlane(dt, pad.present,
        pitch, roll, yawIn, throttle, kbThr, boost);
    } else if (this.hotas.acro) {
      this.updateAcro(dt, pad.present,
        pitch, roll, yawIn, throttle, kbThr, boost);
    } else {
      this.updateQuadStable(dt, pitch, roll, yawIn, throttle, boost);
    }
    // walls / trailers / objects / roofs are solid (David) —
    // swept segment vs every solid volume, slide along the surface
    this.collideAircraft(this.rcPrevPos);
    if (this.rcMode) this.updateRcCourse(this.rcPrevPos);
    this.updateDebris(dt);
    this.poseAircraft(dt, true);
    this.poseLocalPilot();
    this.speed = 0;
  }

  /** Heli flight model — WARDOGS feel (David 2026-12-27): cyclic
   *  commands a capped lean angle with inertia, centre stick
   *  self-levels, banking coordinates the turn, pedals yaw on
   *  top. Collective is a position that stays where you put it:
   *  bottom = idle, ~55% = hover, top = full power, thrust along
   *  the mast against gravity and drag, so flaring/settling/
   *  autorotation still come out of the physics. Skids touch,
   *  settle, slide with inputs live, spool to idle, lift off
   *  again when collective + rotor speed say so. */
  private updateHeli(
    dt: number, padPresent: boolean,
    pitch: number, roll: number, yawIn: number,
    throttle: number, kbThr: number, boost: boolean,
  ) {
    const G = 9.8;
    const P = heliParams(this.hotas.aircraft);
    const HOVER = P.hover; // collective fraction that hovers
    // David: less shaky — low-pass the cyclic/pedals so HOTAS noise
    // and keyboard steps don't buzz the airframe; full throw still
    // arrives in a beat and she still rolls all the way around
    const smoothK = 1 - Math.exp(-dt * P.smooth);
    this.heliSmooth.x += (pitch - this.heliSmooth.x) * smoothK;
    this.heliSmooth.y += (roll - this.heliSmooth.y) * smoothK;
    this.heliSmooth.z += (yawIn - this.heliSmooth.z) * smoothK;
    pitch = this.heliSmooth.x;
    roll = this.heliSmooth.y;
    yawIn = this.heliSmooth.z;
    this.heliCyclic.set(pitch, roll);
    this.heliYawIn = yawIn;
    // ---- collective: lever position on HOTAS (1:1, throttle
    // sensitivity = slew speed), walk-and-stay on keys
    const thrSens = this.hotas.throttleSensitivity;
    if (padPresent && kbThr === 0) {
      const lever = THREE.MathUtils.clamp((throttle + 1) / 2, 0, 1);
      this.heliCollective += (lever - this.heliCollective) *
        Math.min(1, dt * P.leverRate * thrSens);
    } else if (kbThr !== 0) {
      this.heliCollective = THREE.MathUtils.clamp(
        this.heliCollective +
          THREE.MathUtils.clamp(kbThr, -1, 1) * dt * P.collRate *
            thrSens, 0, 1);
    }
    // ---- rotor spool: governed in flight, idles down on the skids
    // with the collective on the floor, spools back up to lift off.
    // ENGINE OFF (David): autorotation — air flowing UP through the
    // disc in a descent keeps the rotor alive. Lower collective =
    // less blade pitch = rotor speeds up / holds; pulling
    // collective makes lift but bleeds rotor energy fast, so the
    // flare at the bottom is a one-shot trade, like real life.
    let rotorTarget: number;
    let spoolRate: number;
    if (!this.heliEngineOn) {
      if (this.heliGrounded) {
        rotorTarget = 0;
        spoolRate = 0.12;
      } else {
        const sink = Math.max(0, -this.droneVel.y);
        const fwdSpd = Math.hypot(this.droneVel.x, this.droneVel.z);
        rotorTarget = THREE.MathUtils.clamp(
          0.62 + sink * 0.055 + fwdSpd * 0.006 -
            (this.heliCollective - HOVER) * 0.55,
          0.2, 1.08);
        spoolRate = rotorTarget > this.heliRotor ? 0.35 : 0.55;
      }
    } else {
      rotorTarget =
        this.heliGrounded && this.heliCollective < 0.12 ? 0.32 : 1;
      spoolRate = rotorTarget > this.heliRotor
        ? P.spoolUp : P.spoolDown;
    }
    this.heliRotor += THREE.MathUtils.clamp(
      rotorTarget - this.heliRotor, -spoolRate * dt, spoolRate * dt);
    let thrust = (this.propBroken ? 0 : G * (this.heliCollective / HOVER)) *
      this.heliRotor * this.heliRotor *
      (boost && this.heliEngineOn ? 1.15 : 1) *
      // ground-effect cushion: flare/J-hook bite near the surface
      (this.dronePos.y - this.surfaceY(this.dronePos.x, this.dronePos.z) < 1.6
        ? 1.12 : 1);
    // ---- flight assists (esc menu, WARDOGS-style) ----
    const aglNow = this.dronePos.y -
      this.surfaceY(this.dronePos.x, this.dronePos.z) - P.skidY;
    if (!this.heliGrounded && this.heliEngineOn && !this.propBroken) {
      // hover assist: collective parked at the hover point holds
      // altitude — vertical speed is damped out for you; move the
      // collective away from hover and she climbs/sinks normally
      if (this.hotas.assistHover &&
          Math.abs(this.heliCollective - HOVER) < 0.05) {
        thrust += THREE.MathUtils.clamp(
          -this.droneVel.y * 1.5, -2.6, 2.6);
      }
      // landing assist: cushion the last bit of sink so she
      // settles onto the skids instead of thumping in
      if (this.hotas.assistLanding && aglNow < 2.5 &&
          this.droneVel.y < -1.1) {
        thrust += Math.min(3.4, (-this.droneVel.y - 1.1) * 1.15) *
          (1 - Math.max(0, aglNow) / 2.5);
      }
    }

    // ---- attitude: WARDOGS-style (David: "flying to feel like
    // WARDOGS as close as I can"). The cyclic commands a LEAN
    // ANGLE, not a rotation rate: push forward = nose-down lean
    // proportional to stick, centre = she eases herself level,
    // lean is capped (no runaway lean, no loops), and banking
    // coordinates the turn. Pedals yaw on top, collective is
    // height. Landing does NOT stop the inputs either: on the
    // skids the cyclic still leans her (more as she gets light),
    // pedals always yaw her, and light-on-skids she slides/taxis
    // where the cyclic points.
    const lightOnSkids = THREE.MathUtils.clamp(
      (this.heliCollective - 0.2) / 0.35, 0, 1);
    // cyclic authority fades with rotor speed: engine-off at low
    // rpm she answers mushy — keep the rotor alive to keep control
    const authority = THREE.MathUtils.clamp(
      0.35 + this.heliRotor * 0.75, 0.35, 1.1);
    const att = new THREE.Euler()
      .setFromQuaternion(this.droneQuat, "YXZ");
    const hsNow = Math.hypot(this.droneVel.x, this.droneVel.z);
    // lean error -> rate, capped: heavy birds answer slower.
    // Self-level assist OFF = old full-manual rate command (hold
    // the stick and she keeps rotating, centre holds attitude).
    const leanGain = P.rateLag * 0.95 * authority;
    // landing assist also eases the lean out near the ground so
    // she touches down flat instead of on one skid
    const touchLevel = this.hotas.assistLanding && !this.heliGrounded &&
      aglNow < 1.4 ? 0.45 : 1;
    const wantPitch = -pitch * P.leanPitch * touchLevel;
    const wantRoll = -roll * P.leanRoll * touchLevel;
    const targetRate = new THREE.Vector3(
      // grounded pitch/roll come from the lean target below
      this.heliGrounded ? 0 : this.hotas.assistLevel
        ? THREE.MathUtils.clamp(
            (wantPitch - att.x) * leanGain,
            -P.pitchRate, P.pitchRate)
        : -pitch * P.pitchRate * authority,
      -yawIn * P.yawRate * authority *
        (this.heliGrounded
          ? 0.45 + 0.55 * lightOnSkids
          : 1 + Math.min(0.55, hsNow * 0.035)) +
        // coordinated turn assist: bank into it and the nose
        // follows, WARDOGS-style — pedals sharpen or flatten it
        (this.heliGrounded || !this.hotas.assistTurn ? 0
          : att.z * 0.6 * Math.min(1, hsNow / 7)),
      this.heliGrounded ? 0 : this.hotas.assistLevel
        ? THREE.MathUtils.clamp(
            (wantRoll - att.z) * leanGain,
            -P.rollRate, P.rollRate)
        : -roll * P.rollRate * authority,
    );
    const rateLag = 1 - Math.exp(
      -dt * (this.heliGrounded ? 5 : P.rateLag));
    this.heliAngVel.lerp(targetRate, rateLag);

    const steps = Math.max(1, Math.ceil(dt / 0.0083));
    const h = dt / steps;
    const dq = new THREE.Quaternion();
    for (let i = 0; i < steps; i++) {
      dq.setFromEuler(new THREE.Euler(
        this.heliAngVel.x * h, this.heliAngVel.y * h,
        this.heliAngVel.z * h, "XYZ"));
      this.droneQuat.multiply(dq).normalize();

      if (this.heliGrounded) {
        // lean where the cyclic points (heading kept from the
        // airframe itself so pedal yaw is never fought): a rock
        // at idle, a proper lean/lift-a-skid when she's light.
        // No input = settles level, same as before.
        const noseG = new THREE.Vector3(0, 0, -1)
          .applyQuaternion(this.droneQuat);
        const headingG = Math.hypot(noseG.x, noseG.z) > 0.2
          ? Math.atan2(-noseG.x, -noseG.z) : this.droneYaw;
        const lean = (0.14 + 0.3 * lightOnSkids) *
          (0.3 + 0.7 * this.heliRotor);
        const leanQ = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(
            -pitch * lean, headingG, -roll * lean, "YXZ"));
        this.droneQuat.slerp(leanQ, Math.min(1, h * 5));
        // light on the skids, the tilted thrust shoves her across
        // the ground where the cyclic points — slide/taxi/touch-
        // and-go stay under your hand instead of locking up
        if (lightOnSkids > 0.02 && thrust > 0) {
          const upG = new THREE.Vector3(0, 1, 0)
            .applyQuaternion(this.droneQuat);
          // shove fades as ground speed builds — a lean taxis/
          // slides her, it doesn't launch her across the dock
          const hsG = Math.hypot(this.droneVel.x, this.droneVel.z);
          const shove = thrust * lightOnSkids *
            Math.max(0, 1 - hsG / 13) * h;
          this.droneVel.x += upG.x * shove;
          this.droneVel.z += upG.z * shove;
        }
        // sliding landings: light on collective = long skid slide,
        // collective down = brakes. Pedals steer the whole time.
        const friction = 6.5 - lightOnSkids * 5.6;
        const hs = Math.hypot(this.droneVel.x, this.droneVel.z);
        if (hs > 0) {
          const drop = Math.min(hs, friction * h);
          this.droneVel.x -= this.droneVel.x / hs * drop;
          this.droneVel.z -= this.droneVel.z / hs * drop;
        }
        this.droneVel.y = 0;
        this.dronePos.x += this.droneVel.x * h;
        this.dronePos.z += this.droneVel.z * h;
        const surf = this.surfaceY(this.dronePos.x, this.dronePos.z) +
          P.skidY;
        if (surf < this.dronePos.y - 0.7) {
          // slid/taxied off a roof or pad edge: she's airborne again
          this.heliGrounded = false;
          this.droneVel.y = Math.min(this.droneVel.y, 0);
        } else {
          this.dronePos.y = surf;
        }
        // lift off when thrust beats weight with the rotor up —
        // threshold low enough that raising collective after a
        // landing answers right away, no dead spool-up wait
        if (thrust > G * 1.02 && this.heliRotor > 0.7) {
          this.heliGrounded = false;
          this.droneVel.y = 0.35;
          this.showToast("🚁 Lifted off — she's yours", false);
        }
      } else {
        const up = new THREE.Vector3(0, 1, 0)
          .applyQuaternion(this.droneQuat);
        this.droneVel.addScaledVector(up, thrust * h);
        this.droneVel.y -= G * h;
        // drag: momentum carries, flare/tilt bleeds speed naturally
        const hs = Math.hypot(this.droneVel.x, this.droneVel.z);
        const hDrag = Math.exp(-(P.drag + P.dragSpeed * hs) * h);
        this.droneVel.x *= hDrag;
        this.droneVel.z *= hDrag;
        this.droneVel.y *= Math.exp(
          -(0.24 + 0.03 * Math.abs(this.droneVel.y)) * h);
        const spd = this.droneVel.length();
        if (spd > P.maxSpeed) {
          this.droneVel.multiplyScalar(P.maxSpeed / spd);
        }
        this.dronePos.addScaledVector(this.droneVel, h);
        this.touchDownHeli(up);
      }
      this.dronePos.x = THREE.MathUtils.clamp(this.dronePos.x, -280, 320);
      this.dronePos.z = THREE.MathUtils.clamp(this.dronePos.z, -260, 260);
      this.dronePos.y = Math.min(this.dronePos.y, 150);
    }

    // heading for chase cam / sync from the nose projection
    const nose = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.droneQuat);
    if (Math.hypot(nose.x, nose.z) > 0.2) {
      this.droneYaw = Math.atan2(-nose.x, -nose.z);
    }
    this.dronePitch = THREE.MathUtils.clamp(-nose.y, -1, 1) * 0.6;
    this.droneRoll = THREE.MathUtils.clamp(
      new THREE.Vector3(1, 0, 0)
        .applyQuaternion(this.droneQuat).y, -1, 1) * -0.6;
    this.audio.setEngine(
      this.heliEngineOn
        ? 0.12 + this.heliRotor * (0.25 + this.heliCollective * 0.45)
        : 0.04 + this.heliRotor * 0.12, false);
  }

  /** Skid contact: gentle + upright = landed; firm = bounce and a
   *  warning; inverted or slamming = bent bird, reset on her skids. */
  /** Rotor/prop strike: blades shatter off and fly apart with
   *  real physics (inherited velocity + tangential fling, gravity,
   *  tumble, ground bounce/friction). Rotor dies; RESET repairs. */
  private propStrike(why: string) {
    if (this.propBroken) return;
    this.propBroken = true;
    const kind = this.hotas.aircraft;
    const scale = kind === "quad" ? 0.75 : kind === "heli" ? 0.44
      : kind === "bubble" ? 0.46 : kind === "huey" ? 0.52 : 0.36;
    const bladeLen = kind === "plane" ? 0.55 : kind === "quad" ? 0.5 : 2.6;
    const count = kind === "huey" ? 8 : kind === "quad" ? 8 : 6;
    const colors = [0x1c1e22, 0x2a2d33, 0xff6200, 0xf2f0ea, 0xd92323];
    const origin = this.dronePos.clone();
    origin.y += kind === "plane" ? 0.05 : 0.32;
    for (let i = 0; i < count; i++) {
      const len = bladeLen * scale * (0.45 + Math.random() * 0.6);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.012, 0.07 * scale + 0.02),
        new THREE.MeshStandardMaterial({
          color: colors[i % colors.length], roughness: 0.6,
        }));
      mesh.position.copy(origin).add(new THREE.Vector3(
        (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.15,
        (Math.random() - 0.5) * 0.3));
      mesh.rotation.set(Math.random() * 3, Math.random() * 3,
        Math.random() * 3);
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.8;
      const fling = 5 + Math.random() * 7;
      const vel = new THREE.Vector3(
        Math.cos(a) * fling, 2.5 + Math.random() * 4.5,
        Math.sin(a) * fling).add(this.droneVel);
      this.scene.add(mesh);
      this.debris.push({
        mesh, vel,
        ang: new THREE.Vector3(
          (Math.random() - 0.5) * 22, (Math.random() - 0.5) * 22,
          (Math.random() - 0.5) * 22),
        life: 6,
      });
    }
    this.heliEngineOn = false;
    this.heliRotor = Math.min(this.heliRotor, 0.12);
    this.planeThrottle = 0;
    this.audio.thud(true);
    this.showToast(
      `💥 PROP STRIKE — ${why}! Blades exploded off. ` +
      `Hit ↺ RESET [${this.binds.resetCraft.toUpperCase()}] for a fresh set.`,
      true);
  }
  private updateDebris(dt: number) {
    if (!this.debris.length) return;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      if (!d) continue;
      d.life -= dt;
      d.vel.y -= 9.8 * dt;
      d.vel.multiplyScalar(Math.max(0, 1 - dt * 0.35));
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.ang.x * dt;
      d.mesh.rotation.y += d.ang.y * dt;
      d.mesh.rotation.z += d.ang.z * dt;
      const floor = this.surfaceY(d.mesh.position.x, d.mesh.position.z) + 0.03;
      if (d.mesh.position.y < floor) {
        d.mesh.position.y = floor;
        if (Math.abs(d.vel.y) > 1.2) {
          d.vel.y = -d.vel.y * 0.42; // bounce
          d.vel.x *= 0.7; d.vel.z *= 0.7;
          d.ang.multiplyScalar(0.55);
        } else {
          d.vel.y = 0;
          const f = Math.max(0, 1 - dt * 6); // skid friction
          d.vel.x *= f; d.vel.z *= f;
          d.ang.multiplyScalar(Math.max(0, 1 - dt * 8));
        }
      }
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        d.mesh.geometry.dispose();
        (d.mesh.material as THREE.Material).dispose();
        this.debris.splice(i, 1);
      }
    }
  }
  private touchDownHeli(up: THREE.Vector3) {
    const floorY = this.surfaceY(this.dronePos.x, this.dronePos.z) +
      heliParams(this.hotas.aircraft).skidY;
    if (this.dronePos.y > floorY || this.droneVel.y > 0.5) return;
    const sink = -this.droneVel.y;
    const hs = Math.hypot(this.droneVel.x, this.droneVel.z);
    this.dronePos.y = floorY;
    if (up.y < 0.25 || sink > 8.5) {
      // rotor strike: blades explode off, wreck settles on skids
      this.propStrike(up.y < 0.25
        ? "rotor hit the ground" : "slammed her in");
      this.droneQuat.setFromEuler(
        new THREE.Euler(0, this.droneYaw, 0, "YXZ"));
      this.heliAngVel.set(0, 0, 0);
      this.droneVel.multiplyScalar(0.25);
      this.droneVel.y = 0;
      this.heliCollective = Math.min(this.heliCollective, 0.1);
      this.heliGrounded = true;
      return;
    }
    if (up.y > 0.78 && sink < 4.2 && hs < 14) {
      this.heliGrounded = true;
      this.droneVel.y = 0;
      // keep some body rate through touchdown — inputs stay
      // continuous into the slide instead of snapping dead
      this.heliAngVel.x *= 0.35;
      this.heliAngVel.z *= 0.35;
      if (this.elapsed - this.heliLandToastAt > 6) {
        this.heliLandToastAt = this.elapsed;
        this.showToast(
          !this.heliEngineOn
            ? `🪂 Autorotation landing — engine off, rotor did the work. ${this.binds.engine.toUpperCase()} to restart.`
            : sink < 1.2 && hs < 2
              ? "🛬 Greased it. Collective to the floor to idle, raise it past hover to lift off."
              : hs > 5
                ? "🛬 Sliding landing! Keep her light on collective to slide, pedals steer, collective down to stop."
                : "🛬 Landed. Collective to the floor to idle, raise it past hover to lift off.",
          false);
      }
      return;
    }
    // hard arrival: bounce off the skids, keep flying (or not) —
    // bleed some speed, never kill the controls outright
    this.droneVel.y = Math.min(2.6, sink * 0.32);
    this.droneVel.x *= 0.72;
    this.droneVel.z *= 0.72;
    this.heliAngVel.multiplyScalar(0.6);
    if (this.elapsed - this.heliLandToastAt > 4) {
      this.heliLandToastAt = this.elapsed;
      this.showToast(
        "⚠ Hard landing — level her, kill the drift, ease the collective down.",
        true);
    }
  }

  /** Tiny RC plane (David): flies like a plane, arcadey-fun.
   *  Throttle is a position that stays put and means SPEED — prop
   *  thrust along the nose vs drag; lift comes from airspeed over
   *  the wing, so bank to turn, flare to land, and she stalls and
   *  drops her nose if you get slow and steep. Elevator/ailerons/
   *  rudder are rotation rates with inertia (loops and rolls all
   *  day at speed, mushy when slow). Tricycle gear: taxi, takeoff
   *  roll, touchdown, rollout — strips and pads everywhere. */
  private updatePlane(
    dt: number, padPresent: boolean,
    pitch: number, roll: number, yawIn: number,
    throttle: number, kbThr: number, boost: boolean,
  ) {
    const G = 9.8;
    // smoothed controls, same anti-shake low-pass as the heli
    const smoothK = 1 - Math.exp(-dt * 6);
    this.heliSmooth.x += (pitch - this.heliSmooth.x) * smoothK;
    this.heliSmooth.y += (roll - this.heliSmooth.y) * smoothK;
    this.heliSmooth.z += (yawIn - this.heliSmooth.z) * smoothK;
    pitch = this.heliSmooth.x;
    roll = this.heliSmooth.y;
    yawIn = this.heliSmooth.z;
    this.planeControls.set(pitch, roll, yawIn);
    // throttle: lever position 1:1 on HOTAS (sensitivity = slew),
    // walk-and-stay on keys
    const thrSens = this.hotas.throttleSensitivity;
    if (padPresent && kbThr === 0) {
      const lever = THREE.MathUtils.clamp((throttle + 1) / 2, 0, 1);
      this.planeThrottle += (lever - this.planeThrottle) *
        Math.min(1, dt * 9 * thrSens);
    } else if (kbThr !== 0) {
      this.planeThrottle = THREE.MathUtils.clamp(
        this.planeThrottle +
          THREE.MathUtils.clamp(kbThr, -1, 1) * dt * 0.55 *
            thrSens, 0, 1);
    }
    const propTarget = this.planeGrounded && this.planeThrottle < 0.06
      ? 0.12 : 0.25 + this.planeThrottle * 0.75;
    this.planeProp += THREE.MathUtils.clamp(
      propTarget - this.planeProp, -dt * 1.6, dt * 2.2);

    const nose0 = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.droneQuat);
    const fwdSpeed0 = this.droneVel.dot(nose0);
    // control authority grows with airspeed; on the gear the
    // rudder steers and elevator/ailerons stay ALIVE (David:
    // landing must not stop the inputs) — they lean her on the
    // gear below and bite harder as speed builds to liftoff
    const authority = this.planeGrounded
      ? THREE.MathUtils.clamp(fwdSpeed0 / 10, 0.12, 1)
      : THREE.MathUtils.clamp(Math.abs(fwdSpeed0) / 11, 0.25, 1.15);
    const targetRate = new THREE.Vector3(
      // grounded pitch/roll come from the lean target below
      this.planeGrounded ? 0 : -pitch * 1.35 * authority,
      -yawIn * (this.planeGrounded ? 0.75 : 0.85) *
        (this.planeGrounded ? 1 : authority),
      this.planeGrounded ? 0 : -roll * 1.9 * authority,
    );
    const rateLag = 1 - Math.exp(-dt * 3.4);
    this.heliAngVel.lerp(targetRate, rateLag);
    // stall: slow + nose-high drops the nose and she sinks
    const stalled = !this.planeGrounded && fwdSpeed0 < 6.5 &&
      nose0.y > -0.25;
    if (stalled) this.heliAngVel.x -= dt * 2.2;

    const steps = Math.max(1, Math.ceil(dt / 0.0083));
    const h = dt / steps;
    const dq = new THREE.Quaternion();
    for (let i = 0; i < steps; i++) {
      dq.setFromEuler(new THREE.Euler(
        this.heliAngVel.x * h, this.heliAngVel.y * h,
        this.heliAngVel.z * h, "XYZ"));
      this.droneQuat.multiply(dq).normalize();
      const nose = new THREE.Vector3(0, 0, -1)
        .applyQuaternion(this.droneQuat);
      const up = new THREE.Vector3(0, 1, 0)
        .applyQuaternion(this.droneQuat);
      const fwdSpeed = this.droneVel.dot(nose);
      if (this.planeGrounded) {
        // lean on the gear where the stick points (elevator raises
        // the nose, ailerons rock the wings — more with speed),
        // heading from the airframe so rudder yaw is never fought.
        // No input = settles level. Landing keeps every input live.
        const headingP = Math.hypot(nose.x, nose.z) > 0.2
          ? Math.atan2(-nose.x, -nose.z) : this.droneYaw;
        const authF = THREE.MathUtils.clamp(
          Math.abs(fwdSpeed) / 9, 0.25, 1);
        const leanQ = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(
            -pitch * 0.16 * authF, headingP,
            -roll * 0.22 * authF, "YXZ"));
        this.droneQuat.slerp(leanQ, Math.min(1, h * 5));
        const flatNose = new THREE.Vector3(
          -Math.sin(headingP), 0, -Math.cos(headingP));
        const thrust = this.planeThrottle * this.planeProp * 11 *
          (boost ? 1.25 : 1);
        let speed = this.droneVel.dot(flatNose);
        speed += (thrust - speed * 0.32 -
          (this.planeThrottle < 0.05 ? 2.2 : 0)) * h;
        if (speed < 0) speed = 0;
        // keep the sideways drift from touchdown, scrubbing off
        // through the gear — not an instant dead stop sideways
        const lat = new THREE.Vector3(
          this.droneVel.x - flatNose.x * this.droneVel.dot(flatNose),
          0,
          this.droneVel.z - flatNose.z * this.droneVel.dot(flatNose));
        lat.multiplyScalar(Math.exp(-2.6 * h));
        this.droneVel.copy(flatNose).multiplyScalar(speed).add(lat);
        this.dronePos.x += this.droneVel.x * h;
        this.dronePos.z += this.droneVel.z * h;
        const surf = this.surfaceY(this.dronePos.x, this.dronePos.z) + 0.16;
        if (surf < this.dronePos.y - 0.7) {
          this.planeGrounded = false; // rolled off a roof/pad edge
          this.droneVel.y = Math.min(this.droneVel.y, 0);
        } else {
          this.dronePos.y = surf;
        }
        // liftoff: flying speed + PULL BACK (pitch input is
        // negative pulling back — this check had the sign flipped,
        // so pulling back on the rollout did nothing) or plenty
        // of speed on its own
        if (speed > 8.5 && (pitch < -0.2 || speed > 12.5)) {
          this.planeGrounded = false;
          this.droneVel.y = 1.1;
          this.showToast("✈ Airborne! Bank to turn, throttle is speed.", false);
        }
      } else {
        // thrust along the nose, lift off the wing, gravity, drag
        const thrust = this.planeThrottle * this.planeProp * 11 *
          (boost ? 1.3 : 1);
        this.droneVel.addScaledVector(nose, thrust * h);
        const lift = THREE.MathUtils.clamp(
          fwdSpeed * fwdSpeed * 0.062, 0, 17) *
          (stalled ? 0.45 : 1);
        this.droneVel.addScaledVector(up, lift * h);
        this.droneVel.y -= G * h;
        const spd = this.droneVel.length();
        // drag up + top speed down: a bank/lean shouldn't turn
        // into runaway speed that way (David)
        const drag = Math.exp(-(0.11 + 0.013 * spd) * h);
        this.droneVel.multiplyScalar(drag);
        // weathervane: velocity eases toward where the nose points
        // (that's what makes banked turns carve instead of skid)
        if (spd > 3) {
          const want = nose.clone().multiplyScalar(spd);
          this.droneVel.lerp(want, Math.min(1, h * 1.9));
        }
        if (spd > 20) this.droneVel.multiplyScalar(20 / spd);
        this.dronePos.addScaledVector(this.droneVel, h);
        this.touchDownPlane(up, fwdSpeed);
      }
      this.dronePos.x = THREE.MathUtils.clamp(this.dronePos.x, -280, 320);
      this.dronePos.z = THREE.MathUtils.clamp(this.dronePos.z, -260, 260);
      this.dronePos.y = Math.min(this.dronePos.y, 150);
    }
    const nose = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.droneQuat);
    if (Math.hypot(nose.x, nose.z) > 0.2) {
      this.droneYaw = Math.atan2(-nose.x, -nose.z);
    }
    this.dronePitch = THREE.MathUtils.clamp(-nose.y, -1, 1) * 0.6;
    this.droneRoll = THREE.MathUtils.clamp(
      new THREE.Vector3(1, 0, 0)
        .applyQuaternion(this.droneQuat).y, -1, 1) * -0.6;
    this.audio.setEngine(
      0.08 + this.planeProp * (0.2 + this.planeThrottle * 0.55), false);
  }

  /** Gear contact: gentle + upright = rollout; firm = bounce;
   *  inverted/slamming = reset on her gear, throttle idle. */
  private touchDownPlane(up: THREE.Vector3, fwdSpeed: number) {
    const floorY = this.surfaceY(this.dronePos.x, this.dronePos.z) + 0.16;
    if (this.dronePos.y > floorY || this.droneVel.y > 0.5) return;
    const sink = -this.droneVel.y;
    this.dronePos.y = floorY;
    if (up.y < 0.3 || sink > 8) {
      this.droneQuat.setFromEuler(
        new THREE.Euler(0, this.droneYaw, 0, "YXZ"));
      this.heliAngVel.set(0, 0, 0);
      this.droneVel.set(0, 0, 0);
      this.planeThrottle = Math.min(this.planeThrottle, 0.08);
      this.planeGrounded = true;
      this.showToast(
        "💥 You bent the tiny plane — reset on her gear, throttle idle. Roll her out and go again.",
        true);
      return;
    }
    if (up.y > 0.8 && sink < 3.6) {
      this.planeGrounded = true;
      this.droneVel.y = 0;
      this.heliAngVel.x *= 0.35;
      this.heliAngVel.z *= 0.35;
      if (this.elapsed - this.planeLandToastAt > 6) {
        this.planeLandToastAt = this.elapsed;
        this.showToast(
          sink < 1
            ? "🛬 Greased it! Throttle down to stop, or firewall it and go around."
            : "🛬 Landed. Throttle down to stop, or firewall it and go around.",
          false);
      }
      return;
    }
    this.droneVel.y = Math.min(2.2, sink * 0.3);
    this.droneVel.x *= 0.78;
    this.droneVel.z *= 0.78;
    this.heliAngVel.multiplyScalar(0.6);
    if (this.elapsed - this.planeLandToastAt > 4) {
      this.planeLandToastAt = this.elapsed;
      this.showToast(
        "⚠ Hard arrival — flare over the strip, kill the sink, let her settle.",
        true);
    }
    void fwdSpeed;
  }

  /** Quad, stable: self-levelling tilt-is-thrust with auto-hover. */
  private updateQuadStable(
    dt: number, pitch: number, roll: number, yawIn: number,
    throttle: number, boost: boolean,
  ) {
    const fwd = new THREE.Vector2(
      -Math.sin(this.droneYaw), -Math.cos(this.droneYaw));
    const right = new THREE.Vector2(
      Math.cos(this.droneYaw), -Math.sin(this.droneYaw));
    this.droneYaw -= yawIn * 1.4 * dt;
    // gentler lean + thrust: tilting shouldn't rocket her that way
    const tiltAmt = 0.36;
    this.dronePitch += ((pitch * tiltAmt) - this.dronePitch) *
      Math.min(1, dt * 4.5);
    this.droneRoll += ((-roll * tiltAmt) - this.droneRoll) *
      Math.min(1, dt * 4.5);
    const thrust = 14 * (boost ? 1.6 : 1);
    this.droneVel.x +=
      (fwd.x * this.dronePitch - right.x * this.droneRoll) * thrust * dt;
    this.droneVel.z +=
      (fwd.y * this.dronePitch - right.y * this.droneRoll) * thrust * dt;
    const damp = Math.exp(-1.35 * dt);
    this.droneVel.x *= damp;
    this.droneVel.z *= damp;
    const maxSpeed = 9.5 * (boost ? 1.45 : 1);
    const hSpeed = Math.hypot(this.droneVel.x, this.droneVel.z);
    if (hSpeed > maxSpeed) {
      this.droneVel.x *= maxSpeed / hSpeed;
      this.droneVel.z *= maxSpeed / hSpeed;
    }
    const climbTarget = throttle * 4.5 * (boost ? 1.4 : 1);
    this.droneVel.y += (climbTarget - this.droneVel.y) *
      Math.min(1, dt * 3.5);
    this.dronePos.addScaledVector(this.droneVel, dt);
    this.dronePos.x = THREE.MathUtils.clamp(this.dronePos.x, -280, 320);
    this.dronePos.z = THREE.MathUtils.clamp(this.dronePos.z, -260, 260);
    const floorY = this.surfaceY(this.dronePos.x, this.dronePos.z) + 0.42;
    this.dronePos.y = THREE.MathUtils.clamp(this.dronePos.y, floorY, 150);
    if (this.dronePos.y <= floorY + 0.01 && this.droneVel.y < 0) {
      this.droneVel.y = 0;
    }
    this.audio.setEngine(0.3 + Math.abs(throttle) * 0.4, false);
  }

  /** ACRO (drone): full manual control. Stick = rotation RATE
   *  about the body axes — hold it and she keeps rotating: loops,
   *  barrel rolls, inverted flight. Thrust acts along the body's
   *  up axis against real gravity. No self-levelling, no hover. */
  private updateAcro(
    dt: number, padPresent: boolean,
    pitch: number, roll: number, yawIn: number,
    throttle: number, kbThr: number, boost: boolean,
  ) {
    // same anti-shake smoothing as the helis (acro had none — raw
    // stick straight to rotation rate, the twitchiest of the lot)
    const smoothK = 1 - Math.exp(-dt * 7);
    this.heliSmooth.x += (pitch - this.heliSmooth.x) * smoothK;
    this.heliSmooth.y += (roll - this.heliSmooth.y) * smoothK;
    this.heliSmooth.z += (yawIn - this.heliSmooth.z) * smoothK;
    pitch = this.heliSmooth.x;
    roll = this.heliSmooth.y;
    yawIn = this.heliSmooth.z;
    const rate = 3.8; // rad/s at full stick
    const yawRate = 2.4;
    const omega = new THREE.Vector3(
      -pitch * rate, -yawIn * yawRate, -roll * rate);
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / steps;
    const dq = new THREE.Quaternion();
    for (let i = 0; i < steps; i++) {
      dq.setFromEuler(new THREE.Euler(
        omega.x * h, omega.y * h, omega.z * h, "XYZ"));
      this.droneQuat.multiply(dq).normalize();
    }
    const up = new THREE.Vector3(0, 1, 0)
      .applyQuaternion(this.droneQuat);
    const G = 9.8;
    let thrust: number; // acceleration along body-up, m/s^2
    if (padPresent && Math.abs(kbThr) === 0) {
      // throttle lever position: idle at the bottom, hover ~41% up
      const lever = THREE.MathUtils.clamp((throttle + 1) / 2, 0, 1);
      thrust = lever * G * 2.45 * (boost ? 1.3 : 1);
    } else {
      // keyboard: centre = hover thrust, R/F add or cut power
      thrust = G * (1 + throttle * 1.45) * (boost ? 1.3 : 1);
      thrust = Math.max(0, thrust);
    }
    if (this.propBroken) thrust = 0; // props gone: she falls
    this.droneVel.addScaledVector(up, thrust * dt);
    this.droneVel.y -= G * dt;
    const drag = Math.exp(-0.38 * dt);
    this.droneVel.multiplyScalar(drag);
    const maxSpeed = 17 * (boost ? 1.3 : 1);
    const spd = this.droneVel.length();
    if (spd > maxSpeed) {
      this.droneVel.multiplyScalar(maxSpeed / spd);
    }
    this.dronePos.addScaledVector(this.droneVel, dt);
    this.dronePos.x = THREE.MathUtils.clamp(this.dronePos.x, -280, 320);
    this.dronePos.z = THREE.MathUtils.clamp(this.dronePos.z, -260, 260);
    const floorY = this.surfaceY(this.dronePos.x, this.dronePos.z) + 0.42;
    this.dronePos.y = THREE.MathUtils.clamp(this.dronePos.y, floorY, 150);
    if (this.dronePos.y <= floorY + 0.01 && this.droneVel.y < 0) {
      this.droneVel.y = 0;
    }
    const nose = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.droneQuat);
    if (Math.hypot(nose.x, nose.z) > 0.12) {
      this.droneYaw = Math.atan2(-nose.x, -nose.z);
    }
    this.dronePitch = THREE.MathUtils.clamp(-nose.y, -1, 1) * 0.6;
    this.droneRoll = THREE.MathUtils.clamp(
      new THREE.Vector3(1, 0, 0)
        .applyQuaternion(this.droneQuat).y, -1, 1) * -0.6;
    this.audio.setEngine(
      0.3 + Math.min(1, Math.abs(thrust) / (G * 2.45)) * 0.5, false);
  }

  /** Pose whichever aircraft is selected; menu preview hovers it
   *  beside the lift with rotors turning. */
  private poseAircraft(dt: number, flying: boolean) {
    this.ensureAircraft();
    this.dronePropSpin += dt * (flying ? 55 : 26);
    const strobeOn = (this.elapsed * 1.4) % 1 < 0.08;
    if (this.hotas.aircraft === "quad" && this.droneRig) {
      const rig = this.droneRig;
      if (flying) {
        rig.group.scale.setScalar(0.75);
        rig.group.position.copy(this.dronePos);
        if (this.hotas.acro) {
          rig.group.quaternion.copy(this.droneQuat);
        } else {
          rig.group.rotation.order = "YXZ";
          // nose is -Z: forward tilt = nose DOWN = negative rotation.x
          rig.group.rotation.set(
            -this.dronePitch, this.droneYaw, this.droneRoll);
          this.droneQuat.copy(rig.group.quaternion);
        }
      } else {
        rig.group.position.set(
          this.pos.x + (this.garageVehicle ? 0 : 2.4),
          (this.garageVehicle ? 1.55 : 2.1) +
            Math.sin(this.elapsed * 1.8) * 0.1,
          this.pos.z + (this.garageVehicle ? 0.35 : -0.6));
        rig.group.scale.setScalar(this.garageVehicle ? 2.1 : 0.75);
        rig.group.rotation.set(
          Math.sin(this.elapsed * 1.3) * 0.05,
          this.garageVehicle ? this.previewSpin : this.elapsed * 0.35,
          Math.cos(this.elapsed * 1.1) * 0.05);
      }
      rig.props.forEach((prop, i) => {
        prop.rotation.y = this.dronePropSpin * (i % 2 ? -1 : 1);
      });
      (rig.strobe.material as THREE.MeshStandardMaterial)
        .emissiveIntensity = strobeOn ? 4 : 0.4;
      rig.gimbal.rotation.x = flying && !this.hotas.acro
        ? this.dronePitch * 0.7 : 0;
    }
    if (isHeliKind(this.hotas.aircraft) && this.activeHeliRig()) {
      const rig = this.activeHeliRig() as HeliRig;
      if (flying) {
        rig.group.scale.setScalar(
          this.hotas.aircraft === "bubble" ? 0.46
            : this.hotas.aircraft === "huey" ? 0.52 : 0.44);
        rig.group.position.copy(this.dronePos);
        // always the full attitude — rolls/loops/inverted included
        rig.group.quaternion.copy(this.droneQuat);
      } else {
        rig.group.position.set(
          this.pos.x + (this.garageVehicle ? 0 : 2.7),
          (this.garageVehicle ? 1.65 : 2.3) +
            Math.sin(this.elapsed * 1.5) * 0.09,
          this.pos.z + (this.garageVehicle ? 0.35 : -0.4));
        rig.group.rotation.set(
          Math.sin(this.elapsed * 1.2) * 0.04,
          this.garageVehicle ? this.previewSpin : this.elapsed * 0.3,
          Math.cos(this.elapsed) * 0.04);
        rig.group.scale.setScalar(
          (this.hotas.aircraft === "bubble" ? 0.46
            : this.hotas.aircraft === "huey" ? 0.52 : 0.44) *
            (this.garageVehicle ? 2.6 : 1));
      }
      // rotor speed follows spool/idle/governed; blur disc fades
      // out as she spools down so idle blades read as blades
      const rotor = flying ? this.heliRotor : 0.85;
      this.heliRotorAngle += dt *
        heliParams(this.hotas.aircraft).rotorSpin * rotor;
      rig.mainRotor.rotation.order = "YXZ";
      rig.mainRotor.rotation.y = this.heliRotorAngle;
      // disc bites into the cyclic before the fuselage follows
      rig.mainRotor.rotation.x = flying ? -this.heliCyclic.x * 0.16 : 0;
      rig.mainRotor.rotation.z = flying ? -this.heliCyclic.y * 0.16 : 0;
      rig.tailRotor.rotation.x = this.heliRotorAngle * 2.6;
      rig.rotorDisc.opacity = 0.13 * rotor;
      (rig.strobe.material as THREE.MeshStandardMaterial)
        .emissiveIntensity = strobeOn ? 4 : 0.4;
      // cockpit controls mirror the pilot's hands/feet
      rig.cyclic.rotation.x = flying ? -this.heliCyclic.x * 0.38 : 0;
      rig.cyclic.rotation.z = flying ? -this.heliCyclic.y * 0.38 : 0;
      rig.collectiveLever.rotation.x = flying
        ? (this.heliCollective -
            heliParams(this.hotas.aircraft).hover) * 0.85 : 0;
      rig.pedalL.position.z = -0.44 + (flying ? this.heliYawIn * 0.035 : 0);
      rig.pedalR.position.z = -0.44 - (flying ? this.heliYawIn * 0.035 : 0);
      // gauges: needle sweep -135deg..+135deg
      const sweep = (v: number) =>
        THREE.MathUtils.degToRad(135 - THREE.MathUtils.clamp(v, 0, 1) * 270);
      rig.needleSpeed.rotation.z = sweep(this.droneVel.length() / 30);
      rig.needleAlt.rotation.z = sweep(
        (this.dronePos.y - groundY(this.dronePos.x, this.dronePos.z)) / 30);
      rig.needleColl.rotation.z = sweep(flying
        ? this.heliCollective
        : heliParams(this.hotas.aircraft).hover);
      const up = new THREE.Vector3(0, 1, 0)
        .applyQuaternion(this.droneQuat);
      rig.attitude.rotation.z = flying
        ? Math.atan2(
            new THREE.Vector3(1, 0, 0).applyQuaternion(this.droneQuat).y,
            up.y)
        : 0;
      // your torso/head would block the lens in the seat; limbs,
      // panel and frame stay — that's the sitting-in-it feel.
      // The canopy glass hides too: looking through a double-layer
      // bubble hazes everything (David: can't see out the windows)
      const inSeat = flying && this.droneFpv && !this.spectateId;
      rig.pilotBody.visible = !inSeat;
      for (const g of rig.glassParts) g.visible = !inSeat;
    }
    if (this.hotas.aircraft === "plane" && this.planeRig) {
      const rig = this.planeRig;
      if (flying) {
        rig.group.scale.setScalar(0.36);
        rig.group.position.copy(this.dronePos);
        rig.group.quaternion.copy(this.droneQuat);
      } else {
        rig.group.position.set(
          this.pos.x + (this.garageVehicle ? 0 : 2.7),
          (this.garageVehicle ? 1.6 : 2.2) +
            Math.sin(this.elapsed * 1.6) * 0.08,
          this.pos.z + (this.garageVehicle ? 0.35 : -0.4));
        rig.group.rotation.set(
          Math.sin(this.elapsed * 1.1) * 0.05,
          this.garageVehicle ? this.previewSpin : this.elapsed * 0.3,
          Math.cos(this.elapsed * 0.9) * 0.08);
        rig.group.scale.setScalar(
          0.36 * (this.garageVehicle ? 3.2 : 1));
      }
      const prop = flying ? this.planeProp : 0.7;
      this.planePropAngle += dt * 62 * prop;
      rig.prop.rotation.z = this.planePropAngle;
      rig.propDisc.opacity = 0.11 * prop;
      (rig.strobe.material as THREE.MeshStandardMaterial)
        .emissiveIntensity = strobeOn ? 4 : 0.4;
      // control surfaces mirror the pilot's hands/feet
      rig.elevator.rotation.x = flying ? -this.planeControls.x * 0.45 : 0;
      rig.rudder.rotation.y = flying ? -this.planeControls.z * 0.45 : 0;
      rig.aileronL.rotation.x = flying ? this.planeControls.y * 0.4 : 0;
      rig.aileronR.rotation.x = flying ? -this.planeControls.y * 0.4 : 0;
    }
  }
  setCharacter(id: string, vestIdx: number) {
    this.characterId = id;
    this.refreshAiCrewIdentity();
    // Bryant's Bud Light rides in the cupholder while he drives
    this.player.cupCan.visible = id === "bryant";
    // face the menu camera first (drag/spin shows the rest) — a
    // back-first preview made the arm gestures read backwards
    this.previewSpin = Math.PI + 0.35;
    if (this.bryant) this.bryant.group.visible = id !== "bryant";
    if (id === "brock") this.setBrockSuppressed(true);
    else if (!this.brockRoomSuppressed) this.setBrockSuppressed(false);
    this.setDamienMode(id === "brendon");
    const cacheKey = `${id}:${vestIdx}`;
    if (cacheKey === this.appliedCharacterKey) return; // already wearing it
    this.appliedCharacterKey = cacheKey;
    if (id === "brendon") {
      this.showToast(
        "You're Brendon — Damien's running the dock as supervisor tonight. Jon's off. Watch the little arm point.",
        false);
    }
    const look = characterLook(id, vestIdx);
    let bodies = this.characterCache.get(cacheKey);
    if (!bodies) {
      const op = buildOperator(look);
      op.position.set(0, 1.08, 0.34);
      const walker = buildPerson({
        ...look, badge: true,
        budLight: id === "bryant",
        hoodie: id === "bryant" || id === "brock",
      });
      const label = nameSprite(id.toUpperCase(), "#ffd27f");
      label.position.y = 2.15;
      walker.group.add(label);
      label.userData.ownTag = true;
      bodies = { op, walker, semiOp: null };
      this.characterCache.set(cacheKey, bodies);
      // keep the cache bounded; oldest non-current bodies drop out
      if (this.characterCache.size > 12) {
        for (const k of this.characterCache.keys()) {
          if (k !== cacheKey) { this.characterCache.delete(k); break; }
        }
      }
    }
    // seated operator swap
    this.player.group.remove(this.player.operator);
    bodies.op.visible = true;
    this.player.group.add(bodies.op);
    (this.player as { operator: THREE.Group }).operator = bodies.op;
    // on-foot walker swap (reset pose: preview/foot animations from
    // its last outing must not carry over)
    const wasVisible = this.walker.group.visible;
    this.scene.remove(this.walker.group);
    this.walker = bodies.walker;
    this.walker.armL.rotation.set(0, 0, 0);
    this.walker.armR.rotation.set(0, 0, 0);
    this.walker.legL.rotation.set(0, 0, 0);
    this.walker.legR.rotation.set(0, 0, 0);
    this.walker.head.rotation.set(0, 0, 0);
    this.walker.torso.rotation.set(0, 0, 0);
    this.walker.group.position.y = 0;
    this.walker.group.visible = wasVisible;
    this.scene.add(this.walker.group);
    this.walkerTag = (this.walker.group.children.find(
      (c) => c instanceof THREE.Sprite) as THREE.Sprite | undefined)
      ?? null;
    // hostler is a role, not a person: whoever is chosen sits in the
    // semi too (AI fill-in rig stays David)
    if (this.hostlerRig) {
      const wasSemiVisible = this.hostlerRig.operator.visible;
      this.hostlerRig.group.remove(this.hostlerRig.operator);
      if (!bodies.semiOp) {
        bodies.semiOp = buildOperator(look);
        bodies.semiOp.position.set(0, 1.84, -0.72);
        bodies.semiOp.scale.setScalar(0.96);
      }
      bodies.semiOp.visible = wasSemiVisible;
      this.hostlerRig.group.add(bodies.semiOp);
      (this.hostlerRig as { operator: THREE.Group }).operator = bodies.semiOp;
      const sprites = this.hostlerRig.group.children.filter(
        (c) => c instanceof THREE.Sprite);
      for (const sp of sprites) this.hostlerRig.group.remove(sp);
      const tag = nameSprite(id.toUpperCase(), "#ffd27f");
      tag.position.y = 4.15;
      this.hostlerRig.group.add(tag);
      this.hostlerTag = tag;
    }
    // forklift name tag follows too
    const liftSprites = this.player.group.children.filter(
      (c) => c instanceof THREE.Sprite);
    for (const sp of liftSprites) this.player.group.remove(sp);
    const liftTag = nameSprite(id.toUpperCase(), "#ffd27f");
    liftTag.position.y = 2.85;
    this.player.group.add(liftTag);
    this.playerTag = liftTag;
  }
  setClaimCheck(fn: ((key: string) => boolean) | null) {
    this.claimCheck = fn;
  }
  applyRemotePallet(p: {
    palletKey: string; state: string; x: number; z: number;
    heading: number; dest: number; scanned: boolean;
    kind?: string; height?: number; weight?: number; deck?: boolean;
    overweight?: boolean; hazmat?: string; fromTrap?: boolean;
    fromInbound?: number; y?: number; strapped?: boolean;
    needsStrap?: boolean;
  }) {
    const id = Number(p.palletKey.replace(/^p/, ""));
    if (!Number.isFinite(id) || id <= 0) return; // ai-load counters
    let pallet = this.pallets.find((q) => q.id === id);
    // freight that only existed on the spawner's screen (respawns,
    // fresh inbound, customer will-call) gets created here exactly;
    // a mismatched copy (diverged RNG) is replaced wholesale
    const mismatch = pallet && p.kind &&
      (pallet.kind !== p.kind ||
        Math.abs(pallet.height - (p.height ?? pallet.height)) > 0.02);
    if ((!pallet || mismatch) && p.kind) {
      if (pallet) {
        this.scene.remove(pallet.group);
        this.pallets = this.pallets.filter((q) => q !== pallet);
        if (this.carrying === pallet) this.carrying = null;
        if (this.pending === pallet) this.pending = null;
      }
      let haz: Pallet["hazmat"] = null;
      try { haz = p.hazmat ? JSON.parse(p.hazmat) : null; } catch { haz = null; }
      pallet = this.spawnPallet(p.x, p.z, {
        y: p.y ?? 0,
        forced: {
          id, kind: p.kind as FreightKind, height: p.height ?? 1.1,
          weight: p.weight ?? 1000, dest: p.dest,
          deck: p.deck ?? false, overweight: p.overweight ?? false,
          hazmat: haz, fromTrap: p.fromTrap ?? false,
          fromInbound: p.fromInbound !== undefined && p.fromInbound >= 0
            ? p.fromInbound : null,
          heading: p.heading,
        },
      });
    }
    if (!pallet || this.carrying === pallet) return;
    const prev = pallet.state;
    pallet.dest = p.dest;
    pallet.scanned = p.scanned;
      // placards are on the skid from spawn (David: all 4 sides,
      // always) — scanning reads them, it doesn't reveal them
      const placards = pallet.group.getObjectByName("proLabels");
      if (placards) placards.visible = true;
    if (p.strapped !== undefined) pallet.strapped = p.strapped;
    if (p.needsStrap !== undefined) pallet.needsStrap = p.needsStrap;
    this.refreshStrapTags(pallet);
    if (p.state === "carried" || p.state === "claimed") {
      pallet.state = "carried";
      pallet.group.visible = false; // teammate has it on their forks
      return;
    }
    // every other state is visible where the teammate left it:
    // staging/resting/pending in a trailer or bed, loaded, rework,
    // flipping/wrecked on the floor
    pallet.group.visible = true;
    pallet.group.position.set(p.x, p.y ?? pallet.group.position.y, p.z);
    pallet.group.rotation.set(
      p.state === "wrecked" ? -1.5 : 0, p.heading, 0);
    pallet.state = (["staging", "resting", "pending", "loaded",
      "rework", "flipping", "wrecked"].includes(p.state)
      ? p.state : "resting") as Pallet["state"];
    if (prev !== pallet.state &&
        (pallet.state === "loaded" || pallet.state === "rework" ||
          pallet.state === "wrecked")) {
      // authority queues the replacement; everyone clears the copy
      this.scheduleRespawn(pallet, pallet.state === "loaded");
      if (pallet.state === "loaded") this.countDoorLoad(pallet.dest);
      if (pallet.state === "loaded" && pallet.dest === WILL_CALL &&
          this.customer && this.customer.state === "waiting") {
        this.customer.state = "loaded";
        this.customer.waitT = 0;
        this.customer.loadedPallet = pallet;
      }
    }
  }
  applyRemoteDoor(d: {
    doorNum: number; lock: boolean; bars: boolean; board: boolean;
    status: string; barsJson?: string;
  }) {
    const door = this.warehouse.doors.find((q) => q.def.num === d.doorNum);
    const st = this.doorState.get(d.doorNum);
    if (!door || !st) return;
    st.lock = d.lock;
    door.chocks.visible = d.lock;
    const lampMat = door.lockLight.material as THREE.MeshStandardMaterial;
    lampMat.color.set(d.lock ? 0x117733 : 0xaa1111);
    lampMat.emissive.set(d.lock ? 0x22cc66 : 0xdd2222);
    if (d.barsJson) {
      try {
        const bars = JSON.parse(d.barsJson) as
          Array<{ zOff: number; height: number }>;
        if (Array.isArray(bars)) st.barList = bars;
      } catch { /* keep local bars */ }
    } else {
      // barsJson is the only source of truth. The legacy `bars`
      // flag on old server rows used to synthesize three deck
      // bars into EVERY building trailer on sync (David: bars
      // in all the trailers) — no json, no bars.
      st.barList = [];
    }
    st.board = d.board;
    this.refreshDeck(door);
    this.doorStatus.set(d.doorNum, d.status);
    // party mode door fill rides the status string
    if (this.partyHostler && this.partyHumanDoors.includes(d.doorNum)) {
      const fill = d.status.startsWith("full") ? "full"
        : d.status.startsWith("spotted") ? "filled"
        : d.status.includes("no trailer") ||
            d.status.startsWith("pulled") ? "empty" : null;
      if (fill && fill !== this.doorFill.get(d.doorNum)) {
        this.doorFill.set(d.doorNum, fill);
        if (fill === "filled") this.doorLoads.set(d.doorNum, 0);
        this.refreshDoorFillVisual(d.doorNum);
        this.ensureDoorJobs();
      }
    }
  }
  /** Live yard board: every numbered spot and the trailer in it. */
  private yardBoard(): Array<{ spot: string; trailer: string }> {
    const rows: Array<{ spot: string; trailer: string }> = [];
    SITE.northRowX.forEach((_, i) => {
      const spot = `N${i + 1}`;
      const t = this.yardTrailers.find((v) => v.spot === `Yard ${spot}`);
      rows.push({ spot, trailer: t ? t.num : "— empty —" });
    });
    SITE.eastRowZ.forEach((_, i) => {
      rows.push({ spot: `E${i + 1}`, trailer: `P-24${10 + i}` });
    });
    for (const t of this.yardTrailers) {
      if (!t.spot.startsWith("Yard")) {
        rows.push({ spot: t.spot === "coupled" ? "Coupled" : t.spot, trailer: t.num });
      }
    }
    return rows;
  }
  /** Outbound doors west→east; crew slot i owns doors[i]
   *  (solo slot 2 = centre Door 45, Marcus/Sam fill 43/47). */
  private outboundDoors(): DoorDef[] {
    return this.destDoors().slice().sort((a, b) => a.x - b.x);
  }
  private doorForSlot(slot: number): number {
    const out = this.outboundDoors();
    return out[Math.min(Math.max(slot, 0), out.length - 1)]?.num ?? 0;
  }
  /** Who owns an outbound door right now ("" = nobody assigned). */
  private doorOwnerName(num: number): string {
    if (num !== 0 && num === this.myDoor) return "You";
    for (const r of this.remotes.values()) {
      if (r.door === num) return r.name;
    }
    return this.ais.slice(0, this.aiCount)
      .find((ai) => ai.claimDoor === num)?.name ?? "";
  }
  /**
   * One door + drop-off area per player, held for the whole shift:
   * the local player by crew slot (hostler owns none), co-op
   * teammates by their slot, then each AI takes a door nobody else
   * has — Marcus west, Sam east, closest to their home side.
   * Idempotent; safe to call whenever the crew changes.
   */
  private assignDoors() {
    const out = this.outboundDoors();
    if (out.length === 0) return;
    this.myDoor = this.gameMode === "hostler"
      ? 0 : this.doorForSlot(this.spawnSlot);
    const taken = new Set<number>();
    if (this.myDoor) taken.add(this.myDoor);
    // teammates keep the door their slot gives them; a legacy
    // shared-dock guest with no slot takes the first free door
    for (const r of this.remotes.values()) {
      if (r.door && !taken.has(r.door) &&
          out.some((d) => d.num === r.door)) {
        taken.add(r.door);
      } else if (r.door) {
        const free = out.find((d) => !taken.has(d.num));
        r.door = free?.num ?? 0;
        if (r.door) taken.add(r.door);
      }
    }
    this.ais.forEach((ai, i) => {
      if (i >= this.aiCount) { ai.claimDoor = 0; return; }
      if (ai.claimDoor && !taken.has(ai.claimDoor) &&
          out.some((d) => d.num === ai.claimDoor)) {
        taken.add(ai.claimDoor);
        return;
      }
      const homeX = ai.name === "MARCUS" ? -12 : 12;
      const free = out.filter((d) => !taken.has(d.num))
        .sort((a, b) => Math.abs(a.x - homeX) - Math.abs(b.x - homeX));
      const door = free[0];
      if (!door) { ai.claimDoor = 0; return; }
      const had = ai.claimDoor;
      ai.claimDoor = door.num;
      taken.add(door.num);
      // rebuild the work route around THEIR door + drop-off area:
      // staging swing on their home side, straight into their trailer
      const side = ai.name === "MARCUS" ? -1 : 1;
      // smooth + random pathing (David): swing/lane points jitter
      // every rebuild so no two laps trace the same line; the
      // trailer entry itself stays dead-on their door
      const jx = () => rr(-2.6, 2.6);
      const jz = () => rr(-1.6, 1.6);
      const route: Array<[number, number]> = [
        [door.x + side * rr(9, 15), 12 + jz()],
        [door.x + side * rr(4, 8) + jx() * 0.4, 16 + jz()],
        [door.x, 21.5], [door.x, 30.5],
        [door.x, 21.5],
        [door.x + side * rr(4, 8) + jx() * 0.4, 15 + jz()],
        [door.x + side * rr(9, 15), 12 + jz()],
      ];
      ai.route = route.map(([x, z]) => new THREE.Vector3(x, 0, z));
      ai.leg = Math.min(ai.leg, ai.route.length - 1);
      if (had && had !== door.num && this.running) {
        this.showToast(
          `${ai.name} moved to Door ${door.num} — one door per player`,
          false);
      }
    });
    this.refreshDoorSigns();
  }
  /** Owner name hung over each drop-off area so the crew can see
   *  whose door/area is whose from across the dock. */
  private refreshDoorSigns() {
    const sig = this.outboundDoors()
      .map((d) => `${d.num}:${this.doorOwnerName(d.num)}`).join("|");
    if (sig === this.doorSignSig) return;
    this.doorSignSig = sig;
    for (const def of this.outboundDoors()) {
      const old = this.doorSigns.get(def.num);
      if (old) this.scene.remove(old);
      const owner = this.doorOwnerName(def.num);
      const dz = dropZoneFor(def);
      const sign = nameSprite(
        owner ? `${def.num} · ${owner}` : `${def.num} · OPEN`,
        owner === "You" ? "#ffb020" : owner ? "#7fd0ff" : "#9aa3ad",
      );
      sign.scale.set(3.1, 0.78, 1);
      sign.position.set(dz.x, 3.35, dz.z);
      this.scene.add(sign);
      this.doorSigns.set(def.num, sign);
    }
  }
  private claimTimer = 0;

  doorBoard(): Array<{ num: number; status: string }> {
    return OPEN_DOORS.map((d) => {
      const role = this.isInbound(d.num) ? "INBOUND"
        : this.isTrap(d.num) ? "TRAP"
        : d.side === "south" ? "OUTBOUND" : "CLOSED";
      const fill = this.doorFill.get(d.num);
      let status = `${role} · ` + (
        this.isInbound(d.num) || this.isTrap(d.num) ? "unloading"
        : d.side !== "south" ? "no trailer"
        : fill === "empty" ? "waiting on hostler — no trailer"
        : fill === "full" ? "full — hostler pull it"
        : "loading");
      const who = d.side === "south" ? this.doorOwnerName(d.num) : "";
      if (who) status += ` · ${who}`;
      return { num: d.num, status };
    });
  }
  private emitPallet(p: Pallet, state: string) {
    if (!this.events.onPalletState) return;
    // nudge/shove emits fire every frame while pushing — throttle
    // repeats of the same resting state, with a trailing send so
    // the final resting spot always lands
    const now = performance.now();
    const last = this.palletEmitT.get(p.id);
    if ((state === "staging" || state === "resting") &&
        last && last.state === state && now - last.t < 220) {
      window.setTimeout(() => {
        const cur = this.palletEmitT.get(p.id);
        if (cur && performance.now() - cur.t >= 220 &&
            p.state === state) {
          this.palletEmitT.set(p.id, { t: performance.now(), state });
          this.sendPallet(p, state);
        }
      }, 240);
      return;
    }
    this.palletEmitT.set(p.id, { t: now, state });
    this.sendPallet(p, state);
  }
  private sendPallet(p: Pallet, state: string) {
    this.events.onPalletState?.(
      `p${p.id}`, state,
      p.group.position.x, p.group.position.z, p.group.rotation.y,
      p.dest, p.scanned,
      {
        kind: p.kind, height: p.height, weight: p.weight,
        deck: p.deck, overweight: p.overweight,
        hazmat: p.hazmat ? JSON.stringify(p.hazmat) : "",
        fromTrap: p.fromTrap, fromInbound: p.fromInbound ?? -1,
        y: p.group.position.y, strapped: p.strapped,
        needsStrap: p.needsStrap,
      },
    );
  }
  private emitDoor(num: number, status: string) {
    const st = this.doorState.get(num);
    this.doorStatus.set(num, status);
    this.events.onDoorState?.(
      num, st?.lock ?? false, (st?.barList.length ?? 0) > 0,
      st?.board ?? false, false, status,
      JSON.stringify(st?.barList ?? []),
    );
  }
  /** Authority: publish the whole dock (initial freight + doors)
   * so late joiners build the exact same world. */
  broadcastWorld() {
    if (!this.syncAuthority) return;
    for (const p of this.pallets) {
      if (p.state !== "carried") this.sendPallet(p, p.state);
    }
    for (const door of this.warehouse.doors) {
      if (door.def.open) {
        this.emitDoor(door.def.num,
          this.doorStatus.get(door.def.num) ?? "loading");
      }
    }
  }
  setSyncAuthority(on: boolean) {
    this.syncAuthority = on;
  }
  /** Everything the authority simulates, packed for teammates:
   * AI crew, supervisor/Damien, Jon, Chantelle, Bryant, pedestrian,
   * AI hostler, yard trailers, customer, latest bark/banner. */
  worldState(): string {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    return JSON.stringify({
      ai: this.ais.slice(0, this.aiCount).map((ai) => ({
        n: ai.name, x: r2(ai.pos.x), z: r2(ai.pos.z),
        h: r2(ai.heading), c: ai.carryingLeg ? 1 : 0,
        d: ai.claimDoor, tip: ai.tipT > 0 ? 1 : 0,
      })),
      sup: {
        x: r2(this.supState.x), z: r2(this.supState.z),
        dir: this.supState.dir, mode: this.supState.mode,
        point: this.supState.pointT > 0 ? 1 : 0,
        damien: this.supIsDamien ? 1 : 0,
      },
      jon: {
        x: r2(this.jonState.x), z: r2(this.jonState.z),
        outfit: this.jonState.outfitIdx,
        celebrate: this.jonState.celebrateT > 0 ? 1 : 0,
        spin: this.jonState.spinT > 0 ? 1 : 0,
        banner: this.jonState.banner,
      },
      chantelle: {
        x: r2(this.chantelleState.x), z: r2(this.chantelleState.z),
        h: r2(this.chantelleState.heading),
        mode: this.chantelleState.mode,
        label: this.chantelleState.label,
      },
      bryant: {
        x: r2(this.bryantState.x), z: r2(this.bryantState.z),
        dir: this.bryantState.dir, label: this.bryantState.label,
      },
      brock: {
        x: r2(this.brockState.x), z: r2(this.brockState.z),
        h: r2(this.brockState.heading), mode: this.brockState.mode,
        carrying: this.brockState.carrying ? 1 : 0,
        label: this.brockState.label,
        sheesh: this.brockSheesh.visible ? 1 : 0,
        off: this.brockSuppressed ? 1 : 0,
      },
      ped: {
        active: this.pedState.active ? 1 : 0,
        x: r2(this.pedState.x), dir: this.pedState.dir,
      },
      aiHostler: {
        on: this.aiHostlerOn ? 1 : 0,
        x: r2(this.aiHostlerState.x), z: r2(this.aiHostlerState.z),
        h: r2(this.aiHostlerState.heading),
      },
      yard: this.yardTrailers.map((t) => ({
        x: r2(t.x), z: r2(t.z), h: r2(t.heading), spot: t.spot,
        coupled: t.coupled ? 1 : 0, gear: t.gearDown ? 1 : 0,
        w: t.weightLb, full: t.loadState === "FULL" ? 1 : 0,
      })),
      dispatch: this.dispatchQueue.filter((j) => j.status !== "done" ||
        Date.now() - j.createdAt < 120000).slice(-14),
      traffic: this.traffic.map((tr) => ({
        x: r2(tr.x), z: r2(tr.z), h: r2(tr.heading),
        on: tr.active ? 1 : 0,
      })),
      customer: this.customer ? {
        state: this.customer.state, kind: this.customer.rig.kind,
        color: this.customer.color, z: r2(this.customer.z),
        look: this.customer.look,
      } : null,
      bark: this.lastBarkSync,
      // shared boombox + semi dash radio: newest change wins, so
      // the whole crew hears the same station (David)
      radio: { id: this.radioStation, at: this.radioStationAt },
    });
  }
  /** Apply a teammate's world state. npcs = from the authority;
   * yard = from whoever moves trailers (human hostler or authority). */
  applyWorldState(
    json: string,
    opts: { npcs: boolean; yard: boolean; traffic?: boolean },
  ) {
    if (!json) return;
    let w: Record<string, never>;
    try { w = JSON.parse(json); } catch { return; }
    if (opts.yard && this.gameMode !== "hostler" &&
        !(this.syncAuthority && this.aiHostlerOn)) {
      const yard = (w as { yard?: Array<{ x: number; z: number; h: number; spot: string }> }).yard;
      if (Array.isArray(yard)) this.remoteYard = yard;
    }
    if (opts.traffic && !this.trafficOwner()) {
      const traffic = (w as {
        traffic?: Array<{ x: number; z: number; h: number; on: number }>;
      }).traffic;
      if (Array.isArray(traffic)) this.remoteTraffic = traffic;
    }
    // dispatch queue merges from EVERY row (dock chuck, hostler
    // accept, completion) — versioned, done is terminal, first
    // accept wins so two hostlers can't take the same trailer
    const dq = (w as { dispatch?: DispatchJob[] }).dispatch;
    if (Array.isArray(dq)) this.mergeDispatchQueue(dq);
    // radio convergence runs even for the authority/hostler rows:
    // whoever changed it last, everyone ends up on that station
    const radio = (w as { radio?: { id: string; at: number } }).radio;
    if (radio && typeof radio.id === "string" &&
        typeof radio.at === "number" && radio.at > this.radioStationAt) {
      this.setRadioStation(radio.id, radio.at, true);
    }
    if (!opts.npcs || this.syncAuthority) return;
    this.remoteWorld = w as Record<string, unknown>;
    const jon = (w as { jon?: { outfit: number; celebrate: number; spin: number; banner: { text: string; id: number } | null; x: number; z: number } }).jon;
    if (jon) {
      this.jonState.x = jon.x;
      this.jonState.z = jon.z;
      if (jon.outfit !== this.jonState.outfitIdx) {
        this.jonState.outfitIdx = jon.outfit;
        this.jonState.spinT = 0.9;
        this.jonState.spinSwapped = true;
        this.buildJon();
      }
      if (jon.celebrate && this.jonState.celebrateT <= 0) {
        this.jonState.celebrateT = 4.2;
      }
      if (jon.banner && jon.banner.id !== this.jonState.banner?.id) {
        this.jonState.banner = jon.banner;
        this.emitHud();
      }
    }
    const bark = (w as { bark?: { id: number; text: string; clip: string; who?: string } | null }).bark;
    if (bark && bark.id !== this.seenBarkId &&
        bark.id !== this.lastBarkSync?.id) {
      this.seenBarkId = bark.id;
      this.barkText = { text: bark.text, id: bark.id, who: bark.who ?? "Brendon" };
      if (bark.clip) this.events.onBark(bark.text, bark.clip, bark.who);
      this.emitHud();
    }
    this.applyRemoteCustomer(
      (w as { customer?: unknown }).customer);
  }
  private applyRemoteCustomer(c: unknown) {
    if (!c || typeof c !== "object") {
      if (this.customer && this.customer.state !== "leaving") {
        this.customer.state = "leaving";
        this.customer.person.group.visible = false;
      }
      return;
    }
    const cu = c as {
      state: string; kind: string; color: number; z: number;
      look: object;
    };
    if (!this.customer) {
      const rig = cu.kind === "trailer"
        ? buildCarTrailer(cu.color) : buildPickup(cu.color);
      rig.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = false;
      });
      rig.group.position.set(CUSTOMER_SPOT.x, RAMP.yardY, cu.z);
      this.scene.add(rig.group);
      const person = buildPerson(
        cu.look as Parameters<typeof buildPerson>[0]);
      person.group.position.set(SAFE_ZONE.x, RAMP.yardY, SAFE_ZONE.z);
      person.group.visible = cu.state === "waiting";
      this.scene.add(person.group);
      this.customer = {
        rig, person,
        state: cu.state as "arriving" | "waiting" | "loaded" | "leaving",
        z: cu.z, waitT: 0, loadedPallet: null,
        color: cu.color, look: cu.look,
      };
      this.showToast(
        "Customer pulling up at will-call — their pallet is marked WILL CALL",
        false);
      return;
    }
    const mine = this.customer;
    if (cu.state === "waiting" && mine.state === "arriving") {
      mine.z = CUSTOMER_SPOT.z;
      mine.state = "waiting";
      mine.person.group.visible = true;
      this.showToast(
        mine.rig.kind === "pickup"
          ? "Customer's waiting in the safe zone — REVERSE down the ramp with their freight, then load the truck bed from the rear"
          : "Customer's waiting in the safe zone — REVERSE down the ramp with their freight, then load the trailer from the rear",
        false);
    } else if (cu.state === "leaving" && mine.state !== "leaving") {
      mine.state = "leaving";
      mine.person.group.visible = false;
    } else if (cu.state === "loaded" && mine.state === "waiting") {
      mine.state = "loaded";
      mine.waitT = 0;
    }
  }
  /** Non-authority: glide NPCs/AI to the authority's synced state. */
  private updateRemoteWorld(dt: number) {
    const w = this.remoteWorld as {
      ai?: Array<{ n: string; x: number; z: number; h: number; c: number; d: number; tip: number }>;
      sup?: { x: number; z: number; dir: number; mode: string; point: number; damien: number };
      chantelle?: { x: number; z: number; h: number; mode: string; label: string };
      bryant?: { x: number; z: number; dir: number; label: string };
      brock?: {
        x: number; z: number; h: number; mode: string;
        carrying: number; label: string; sheesh: number; off: number;
      };
      ped?: { active: number; x: number; dir: number };
      aiHostler?: { on: number; x: number; z: number; h: number };
    } | null;
    this.updateRemoteYard(dt);
    if (!w) return;
    const k = Math.min(1, dt * 8);
    const lerpAngle = (cur: number, target: number) => {
      let d = target - cur;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return cur + d * k;
    };
    for (const a of w.ai ?? []) {
      const ai = this.ais.find((q) => q.name === a.n);
      if (!ai) continue;
      ai.claimDoor = a.d;
      ai.carryingLeg = a.c === 1;
      ai.pos.x += (a.x - ai.pos.x) * k;
      ai.pos.z += (a.z - ai.pos.z) * k;
      ai.heading = lerpAngle(ai.heading, a.h);
      const tip = a.tip === 1;
      ai.rig.group.position.set(ai.pos.x, tip ? 0.5 : 0, ai.pos.z);
      ai.rig.group.rotation.set(0, ai.heading, tip ? 1.35 : 0);
      const forkTarget = ai.carryingLeg ? 0.32 : 0.08;
      ai.rig.carriage.position.y +=
        (CARRIAGE_BASE_Y + forkTarget - ai.rig.carriage.position.y) *
        Math.min(1, dt * 3);
      ai.rig.mast.rotation.x = 0.1;
      const beaconOn = (this.elapsed * 1.6 +
        (ai.name === "MARCUS" ? 0.5 : 0)) % 1 < 0.14;
      ai.rig.beaconLight.intensity = beaconOn ? 18 : 0;
      ai.palletProp.visible = ai.carryingLeg && !tip;
      if (ai.carryingLeg) {
        const fx = -Math.sin(ai.heading);
        const fz = -Math.cos(ai.heading);
        ai.palletProp.position.set(
          ai.pos.x + fx * 1.685, 0.32 + CARRIED_Y_OFF,
          ai.pos.z + fz * 1.685);
        ai.palletProp.rotation.y = ai.heading;
      }
    }
    if (w.sup) {
      this.supState.x += (w.sup.x - this.supState.x) * k;
      this.supState.z += (w.sup.z - this.supState.z) * k;
      this.supState.dir = w.sup.dir;
      this.supState.mode =
        w.sup.mode as typeof this.supState.mode;
      this.supState.pointT = w.sup.point ? 0.5 : 0;
      const rig = this.activeSup();
      const moving = w.sup.mode === "patrol" || w.sup.mode === "storm";
      this.supState.phase += dt * (moving ? 6 : 0);
      if (w.sup.mode === "dance") {
        const beat = this.elapsed * 7;
        rig.group.position.set(
          this.supState.x, Math.abs(Math.sin(beat)) * 0.085,
          this.supState.z);
        rig.group.rotation.y = Math.PI +
          Math.sin(this.elapsed * 0.9) * 0.65;
        rig.group.rotation.z = Math.sin(beat) * 0.08;
        rig.armL.rotation.x = 2.5 + Math.sin(beat) * 0.55;
        rig.armR.rotation.x = 2.5 - Math.sin(beat) * 0.6;
        rig.legL.rotation.x = Math.sin(beat) * 0.48;
        rig.legR.rotation.x = -Math.sin(beat) * 0.48;
        rig.elbowL.rotation.x = 0.45 + Math.max(0, Math.sin(beat)) * 0.75;
        rig.elbowR.rotation.x = 0.45 + Math.max(0, -Math.sin(beat)) * 0.75;
        rig.kneeL.rotation.x = -(0.2 + Math.max(0, Math.cos(beat)) * 0.6);
        rig.kneeR.rotation.x = -(0.2 + Math.max(0, -Math.cos(beat)) * 0.6);
        rig.head.rotation.z = Math.sin(beat) * 0.15;
      } else {
        rig.group.position.set(this.supState.x, 0, this.supState.z);
        rig.group.rotation.y = w.sup.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        rig.group.rotation.z = 0;
        if (moving) animateWalk(rig, this.supState.phase, 0.9);
        rig.armR.rotation.x = w.sup.point ? -1.5 : rig.armR.rotation.x * 0.8;
      }
      this.supVape.visible = w.sup.mode === "vape" && !this.supIsDamien;
    }
    if (w.chantelle) {
      const c = this.chantelleState;
      const dx = w.chantelle.x - c.x;
      const dz = w.chantelle.z - c.z;
      c.x += dx * k;
      c.z += dz * k;
      c.heading = lerpAngle(c.heading, w.chantelle.h);
      c.mode = w.chantelle.mode as typeof c.mode;
      c.label = w.chantelle.label;
      const moving = Math.hypot(dx, dz) > 0.05;
      c.phase += dt * (moving ? 5.2 : 0);
      const nearStand = Math.hypot(
        c.x - DOCK_STAND.x, c.z - DOCK_STAND.z) < 2.1;
      const y = nearStand
        ? DOCK_STAND.platformY * Math.max(0,
            1 - Math.hypot(c.x - CHANTELLE_HOME.x,
              c.z - CHANTELLE_HOME.z) / 2.1)
        : groundY(c.x, c.z);
      if (c.mode === "dance") {
        const beat = this.elapsed * 6.4;
        this.chantelle.group.position.set(
          CHANTELLE_HOME.x + Math.sin(beat * 0.5) * 0.34,
          DOCK_STAND.platformY + Math.abs(Math.sin(beat)) * 0.055,
          CHANTELLE_HOME.z + 0.25);
        this.chantelle.group.rotation.y =
          Math.PI + Math.sin(beat * 0.5) * 0.5;
        this.chantelle.torso.rotation.z = Math.sin(beat) * 0.13;
        this.chantelle.armL.rotation.x = 2.45 + Math.sin(beat) * 0.5;
        this.chantelle.armR.rotation.x = 2.45 - Math.sin(beat) * 0.5;
        this.chantelle.legL.rotation.x = Math.sin(beat) * 0.45;
        this.chantelle.legR.rotation.x = -Math.sin(beat) * 0.45;
        this.chantelle.head.rotation.z = Math.sin(beat) * 0.16;
      } else {
      this.chantelle.group.position.set(
        c.x, y + Math.abs(Math.sin(c.phase)) * 0.03, c.z);
      this.chantelle.group.rotation.y = c.heading;
      this.chantelle.torso.rotation.z = 0;
      }
      if (moving && c.mode !== "dance") {
        animateWalk(this.chantelle, c.phase, 1);
        this.chantelle.armL.rotation.x *= 0.4;
      }
      this.chantelleCig.visible = c.mode === "smoke";
      this.chantelleSmoke.visible = c.mode === "smoke";
    }
    if (w.bryant && this.bryant.group.visible) {
      const b = this.bryantState;
      const dx = w.bryant.x - b.x;
      b.x += dx * k;
      b.z += (w.bryant.z - b.z) * k;
      b.dir = w.bryant.dir;
      b.label = w.bryant.label;
      const moving = Math.abs(dx) > 0.04;
      b.phase += dt * (moving ? 5 : 0);
      this.bryant.group.position.set(b.x, 0, b.z);
      this.bryant.group.rotation.y =
        b.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      if (moving) animateWalk(this.bryant, b.phase, 0.85);
    }
    if (w.brock && !this.brockSuppressed) {
      const b = this.brockState;
      b.x += (w.brock.x - b.x) * k;
      b.z += (w.brock.z - b.z) * k;
      b.heading = lerpAngle(b.heading, w.brock.h);
      b.mode = w.brock.mode as typeof b.mode;
      b.carrying = w.brock.carrying === 1;
      b.label = w.brock.label;
      b.phase += dt * 5;
      const onLift = b.mode === "work";
      this.brockLift.group.visible = true;
      this.brockPerson.group.visible = !onLift;
      this.brockSheesh.visible = w.brock.sheesh === 1;
      if (onLift) {
        this.brockLift.group.position.set(b.x, 0, b.z);
        this.brockLift.group.rotation.y = b.heading;
        this.brockLift.carriage.position.y =
          CARRIAGE_BASE_Y + (b.carrying ? 0.34 : 0.06);
        if (b.carrying) {
          const fx = -Math.sin(b.heading);
          const fz = -Math.cos(b.heading);
          this.brockProp.visible = true;
          this.brockProp.position.set(
            b.x + fx * 1.685, 0.34 + CARRIED_Y_OFF, b.z + fz * 1.685);
          this.brockProp.rotation.y = b.heading;
        }
        this.brockSheesh.position.set(b.x, 3.1, b.z);
      } else {
        this.brockLift.group.position.set(-28.6, 0, 23.2);
        this.brockPerson.group.position.set(
          b.x, groundY(b.x, b.z), b.z);
        this.brockPerson.group.rotation.y = b.heading;
        if (b.mode === "walk") animateWalk(this.brockPerson, b.phase, 0.9);
        this.brockSheesh.position.set(b.x, groundY(b.x, b.z) + 2.35, b.z);
      }
    }
    if (w.ped) {
      this.pedState.active = w.ped.active === 1;
      this.pedState.x += (w.ped.x - this.pedState.x) * k;
      this.pedState.dir = w.ped.dir;
      this.pedestrian.group.visible = this.pedState.active;
      if (this.pedState.active) {
        this.pedState.phase += dt * 6;
        this.pedestrian.group.position.set(this.pedState.x, 0, 12.4);
        this.pedestrian.group.rotation.y =
          w.ped.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        animateWalk(this.pedestrian, this.pedState.phase, 1);
      }
    }
    if (w.aiHostler) {
      this.aiHostlerOn = w.aiHostler.on === 1 &&
        this.gameMode !== "hostler";
      this.aiHostlerRig.group.visible = this.aiHostlerOn;
      if (this.aiHostlerOn) {
        const st = this.aiHostlerState;
        st.x += (w.aiHostler.x - st.x) * k;
        st.z += (w.aiHostler.z - st.z) * k;
        st.heading = lerpAngle(st.heading, w.aiHostler.h);
        this.aiHostlerRig.group.position.set(st.x, RAMP.yardY, st.z);
        this.aiHostlerRig.group.rotation.y = st.heading;
      }
    }
  }
  private updateRemoteYard(dt: number) {
    if (!this.remoteYard || this.gameMode === "hostler") return;
    if (this.syncAuthority && this.aiHostlerOn) return;
    const k = Math.min(1, dt * 8);
    this.remoteYard.forEach((t, i) => {
      const tr = this.yardTrailers[i];
      if (!tr) return;
      tr.x += (t.x - tr.x) * k;
      tr.z += (t.z - tr.z) * k;
      let d = t.h - tr.heading;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      tr.heading += d * k;
      tr.spot = t.spot;
      if (t.gear !== undefined) tr.gearDown = t.gear === 1;
      tr.group.position.set(tr.x, RAMP.yardY, tr.z);
      tr.group.rotation.y = tr.heading;
      const doorNum = t.spot.startsWith("Door ")
        ? Number(t.spot.replace("Door ", "")) : 0;
      tr.group.visible = t.spot !== "offsite" &&
        !(doorNum && (this.doorFill.get(doorNum) ?? "filled") === "filled");
      if (doorNum && this.partyHumanDoors.includes(doorNum)) {
        this.doorTrailer.set(doorNum, i);
      }
    });
  }


  /** Live mirrors (David: "can we make the mirrors actually
   *  work?"). Each main mirror glass on the semi + forklift gets a
   *  low-res rear-facing render target from the mirror's own
   *  position, UV-flipped so it reads as a mirror (not a camera),
   *  showing the trailer/dock behind for backing. Performance:
   *  one mirror per eligible frame, staggered; resolution + rate
   *  follow the graphics ladder; off entirely on Low/software GL
   *  (glass falls back to the reflective material). Spotter +
   *  rearview share the same-side feed. */
  private setupMirrors() {
    const add = (mesh: THREE.Mesh, vehicle: "semi" | "lift") => {
      const side = (mesh.userData.side as number) ?? 1;
      const fov = (mesh.userData.fov as number) ?? 58;
      const geo = mesh.geometry as THREE.PlaneGeometry;
      const aspect = (geo.parameters.width ?? 0.24) /
        Math.max(0.01, geo.parameters.height ?? 0.46);
      this.mirrorFeeds.push({
        mesh, side, vehicle, rt: null,
        cam: new THREE.PerspectiveCamera(fov, aspect, 0.08, 110),
        mat: new THREE.MeshBasicMaterial({ toneMapped: false }),
        fallback: mesh.material as THREE.Material,
      });
    };
    for (const m of this.hostlerRig.mirrors) add(m, "semi");
    for (const m of this.player.mirrors) add(m, "lift");
  }
  private mirrorQuality(): { w: number; h: number; every: number } | null {
    // every mirror refresh is a full extra scene render, so even
    // Ultra staggers them — alternating glass at half rate reads
    // the same from the seat and halves that pass
    if (this.softwareGL || this.qualityStep >= 5) return null;
    if (this.qualityStep >= 4) return { w: 96, h: 168, every: 4 };
    if (this.qualityStep >= 2) return { w: 128, h: 224, every: 3 };
    return { w: 160, h: 280, every: 2 };
  }
  private updateMirrors() {
    const q = this.mirrorQuality();
    const vehicle: "semi" | "lift" | null =
      this.running && this.gameMode === "hostler" && !this.hostler.onFoot
        ? "semi"
        : this.running && this.gameMode === "dock" && this.mode === "drive"
          ? "lift"
          : !this.running && this.garageVehicle === "lift" ? "lift" : null;
    // apply on/off + shared-feed textures
    for (const f of this.mirrorFeeds) {
      const on = !!q && vehicle === f.vehicle;
      const want = on ? f.mat : f.fallback;
      if (f.mesh.material !== want) f.mesh.material = want;
    }
    for (const share of this.hostlerRig.mirrorShareMats) {
      const feed = this.mirrorFeeds.find(
        (f) => f.vehicle === "semi" && f.side === share.side);
      const tex = q && vehicle === "semi" ? feed?.rt?.texture ?? null : null;
      if (share.mat.map !== tex) {
        share.mat.map = tex;
        share.mat.color.setHex(tex ? 0xffffff : 0xe8f1f8);
        share.mat.metalness = tex ? 0 : 1;
        share.mat.roughness = tex ? 0.12 : 0.04;
        share.mat.needsUpdate = true;
      }
    }
    if (!q || !vehicle) return;
    this.mirrorFrame += 1;
    const menuSlow = !this.running;
    const cabFp = vehicle === "semi" && this.cameraMode === 2;
    if (this.mirrorFrame % (menuSlow ? 6 : cabFp ? 1 : q.every) !== 0) return;
    const feeds = this.mirrorFeeds.filter((f) => f.vehicle === vehicle);
    if (feeds.length === 0) return;
    const feed = feeds[this.mirrorIdx % feeds.length];
    this.mirrorIdx += 1;
    if (!feed) return;
    if (!feed.rt || feed.rt.width !== q.w || feed.rt.height !== q.h) {
      feed.rt?.dispose();
      feed.rt = new THREE.WebGLRenderTarget(q.w, q.h, {
        samples: 0, depthBuffer: true,
      });
      feed.rt.texture.colorSpace = THREE.SRGBColorSpace;
      feed.rt.texture.wrapS = THREE.RepeatWrapping;
      feed.rt.texture.repeat.x = -1; // mirror flip, not camera view
      feed.mat.map = feed.rt.texture;
      feed.mat.color.setHex(0xe6edf4);
      feed.mat.needsUpdate = true;
    }
    // camera at the glass, looking back down the vehicle's side
    const heading = vehicle === "semi" ? this.hostler.heading : this.heading;
    const rear = { x: Math.sin(heading), z: Math.cos(heading) };
    const right = { x: Math.cos(heading), z: -Math.sin(heading) };
    const out = vehicle === "semi" ? 0.13 : 0.38;
    const pos = new THREE.Vector3();
    feed.mesh.getWorldPosition(pos);
    pos.x += right.x * feed.side * 0.07 + rear.x * 0.04;
    pos.z += right.z * feed.side * 0.07 + rear.z * 0.04;
    feed.cam.position.copy(pos);
    const look = new THREE.Vector3(
      pos.x + (rear.x * Math.cos(out) + right.x * feed.side * Math.sin(out)) * 14,
      pos.y - 2.4,
      pos.z + (rear.z * Math.cos(out) + right.z * feed.side * Math.sin(out)) * 14,
    );
    feed.cam.lookAt(look);
    // hide HUD-world helpers + the glass itself for the mirror pass
    const hidden: THREE.Object3D[] = [];
    for (const o of [this.marker, this.destBeacon, this.spotGuide,
      ...this.rearGuides,
      this.dust, this.precip, this.fxDust.points, this.fxSparks.points,
      ...feeds.map((f) => f.mesh)]) {
      if (o && o.visible) { o.visible = false; hidden.push(o); }
    }
    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setRenderTarget(feed.rt);
    this.renderer.render(this.scene, feed.cam);
    this.renderer.setRenderTarget(null);
    this.renderer.shadowMap.autoUpdate = prevShadowAuto;
    for (const o of hidden) o.visible = true;
  }

  private setupHostler() {
    const davidLook = characterLook("david", 0);
    this.hostlerRig = buildHostler(davidLook, "DAVID");
    this.hostlerRig.group.visible = false;
    this.scene.add(this.hostlerRig.group);
    this.aiHostlerRig = buildHostler(
      characterLook("walt", 1), "WALT (AI)");
    this.aiHostlerRig.group.visible = false;
    this.scene.add(this.aiHostlerRig.group);
    this.setupTraffic();
    // movable 53' vans in the north yard row, nose-out to the aisle.
    // N6 is left EMPTY (David) — there's always a spot to put one.
    const spots: Array<[number, string]> = SITE.northRowX
      .slice(0, 5)
      .map((x, i) => [x, `N${i + 1}`] as [number, string]);
    const yardKinds = [false, true, true, false, true];
    spots.forEach(([x, spot], i) => {
      const pup = yardKinds[i] ?? false;
      const t = buildYardTrailer(
        i, pup ? `P-${2210 + i * 17}` : `FL-${4100 + i * 37}`, pup);
      t.x = x;
      t.z = SITE.northRowZ;
      t.heading = Math.PI;
      t.spot = `Yard ${spot}`;
      t.group.position.set(x, RAMP.yardY, SITE.northRowZ);
      t.group.rotation.y = Math.PI;
      this.scene.add(t.group);
      this.yardTrailers.push(t);
    });
    // glowing target outline for the current spot + rear guide lines
    const guideMat = new THREE.MeshBasicMaterial({
      color: 0xf5c518, transparent: true, opacity: 0.85,
    });
    const guide = new THREE.Group();
    const gw = 2.85;
    const gl = VAN.halfLen * 2 + 0.6;
    for (const [w, d, gx, gz] of [
      [gw, 0.16, 0, -gl / 2], [gw, 0.16, 0, gl / 2],
      [0.16, gl, -gw / 2, 0], [0.16, gl, gw / 2, 0],
    ] as const) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), guideMat);
      bar.position.set(gx, 0.06, gz);
      guide.add(bar);
    }
    // centre line: lights green when the van is tracking straight
    // into the spot — the perfect-parking tell (David)
    const centerLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.055, gl),
      new THREE.MeshBasicMaterial({
        color: 0x2eff6a, transparent: true, opacity: 0,
      }),
    );
    centerLine.position.set(0, 0.065, 0);
    centerLine.name = "centerLine";
    guide.add(centerLine);
    guide.visible = false;
    this.scene.add(guide);
    this.spotGuide = guide;
    for (const sgn of [-1, 1]) {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.04, 7),
        new THREE.MeshBasicMaterial({
          color: 0x38b6ff, transparent: true, opacity: 0.55,
        }),
      );
      line.visible = false;
      line.userData.side = sgn;
      this.scene.add(line);
      this.rearGuides.push(line);
    }
    // destination beacon: light pillar over the target trailer, then
    // the destination spot/door, findable at a glance across the yard
    const beacon = new THREE.Group();
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 26, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff6200, transparent: true, opacity: 0.16,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    pillar.position.y = 13;
    beacon.add(pillar);
    const beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.15, 36),
      new THREE.MeshBasicMaterial({
        color: 0xff6200, transparent: true, opacity: 0.85,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 0.07;
    beacon.add(beaconRing);
    beacon.visible = false;
    this.scene.add(beacon);
    this.destBeacon = beacon;
    this.setupMirrors();
    this.resetHostlerJobs();
  }
  private resetHostlerJobs() {
    this.hostler = {
      x: -34, z: -61, heading: -Math.PI / 2, speed: 0, steer: 0,
      coupled: null, onFoot: false, moves: 0, pullUps: 0,
      gear: 0, rpm: 900,
      square: 0, damage: 0, jobIdx: 0, lastDir: 0,
      beepT: 0, crashCd: 0, prevSpeed: 0,
    };
    // dispatch queue randomized every shift: which trailers, which
    // south-side doors (the closed 40s row — 49 is a playable
    // outbound door with a trailer already in it), which yard
    // spots, in what order
    const doorZFor = (tid: number) => HALL.south + 0.34 +
      (this.yardTrailers[tid]?.halfLen ?? VAN.halfLen);
    const doorX = (num: number) => 18 + (num - 48) * 6;
    const shuffledNums = (n: number) =>
      Array.from({ length: n }, (_, i) => i).sort(() => rnd() - 0.5);
    const trailerOrder = shuffledNums(this.yardTrailers.length);
    const doorOrder = [48, 50, 51, 52].sort(() => rnd() - 0.5);
    const t0 = trailerOrder[0] ?? 2;
    const t1 = trailerOrder[1] ?? 4;
    const t2 = trailerOrder[2] ?? 0;
    const t3 = trailerOrder[3] ?? 5;
    const d0 = doorOrder[0] ?? 50;
    const d1 = doorOrder[1] ?? 52;
    const d2 = doorOrder[2] ?? 48;
    const d3 = doorOrder[3] ?? 51;
    // pulls go to the empty N6 first, then the trailer's home spot
    const s0 = 5;
    const s1 = t1;
    this.hostlerJobs = [
      { trailer: t0, toLabel: `Door ${d0}`, x: doorX(d0), z: doorZFor(t0), heading: Math.PI, kind: "spot" },
      { trailer: t1, toLabel: `Door ${d1}`, x: doorX(d1), z: doorZFor(t1), heading: Math.PI, kind: "spot" },
      { trailer: t0, toLabel: `Yard N${s0 + 1}`, x: SITE.northRowX[s0] ?? -10, z: SITE.northRowZ, heading: Math.PI, kind: "pull" },
      { trailer: t2, toLabel: `Door ${d2}`, x: doorX(d2), z: doorZFor(t2), heading: Math.PI, kind: "spot" },
      { trailer: t3, toLabel: `Door ${d3}`, x: doorX(d3), z: doorZFor(t3), heading: Math.PI, kind: "spot" },
      { trailer: t1, toLabel: `Yard N${s1 + 1}`, x: SITE.northRowX[s1] ?? 20, z: SITE.northRowZ, heading: Math.PI, kind: "pull" },
    ];
    if (this.partyHostler && this.partyHumanDoors.length > 0) {
      // party mode: fill the crew's doors FIRST with yard vans,
      // then dispatch work with whatever vans are left over
      const fillJobs: typeof this.hostlerJobs = [];
      const used = new Set<number>();
      for (const num of this.partyHumanDoors) {
        const def = DOORS.find((d) => d.num === num);
        const van = this.yardTrailers.find((t) => !used.has(t.id));
        if (!def || !van) continue;
        used.add(van.id);
        fillJobs.push({
          trailer: van.id, toLabel: `Door ${num}`, x: def.x,
          z: doorZFor(van.id), heading: Math.PI, kind: "spot",
        });
      }
      const rest = this.hostlerJobs.filter(
        (j) => !used.has(j.trailer));
      this.hostlerJobs = [...fillJobs, ...rest];
    }
    const spots: Array<[number, string]> = SITE.northRowX
      .slice(0, 5)
      .map((x, i) => [x, `N${i + 1}`] as [number, string]);
    this.yardTrailers.forEach((t, i) => {
      const sp = spots[i];
      if (!sp) return;
      t.group.visible = true;
      t.coupled = false;
      t.tugTested = false;
      t.gearDown = true;
      t.gearT = 0;
      t.gladHands = false;
      t.chocked = true;
      t.x = sp[0];
      t.z = SITE.northRowZ;
      t.heading = Math.PI;
      t.spot = `Yard ${sp[1]}`;
      t.group.position.set(t.x, RAMP.yardY, t.z);
      t.group.rotation.y = t.heading;
      // every yard trailer rolls its own weight/full-empty
      this.rollTrailerWeight(t, false);
      this.syncTrailerVisual(t);
    });
    // seed the dispatch queue from the shift's moves: pulls from
    // the building roll majority-EMPTY (David), spots bring vans in
    this.dispatchQueue = [];
    this.aiDispatch = null;
    for (const job of this.hostlerJobs) {
      const van = this.yardTrailers[job.trailer];
      if (!van) continue;
      const doorNum = job.kind === "spot"
        ? Number(job.toLabel.replace("Door ", "")) || 0 : 0;
      const dq = this.enqueueDispatch({
        kind: job.kind, trailerId: van.id, trailerNum: van.num,
        fromLabel: job.kind === "pull" ? "building" : van.spot,
        toLabel: job.toLabel, doorNum,
        full: job.kind === "pull" ? rnd() < 0.32
          : van.loadState === "FULL",
        weightLb: van.weightLb,
      });
      job.dispatchId = dq.id;
    }
  }
  /** Gear legs/feet and chocks follow the procedure state.
   * gearT animates 0 (down) -> 1 (up) with the crank spinning. */
  private syncTrailerVisual(t: YardTrailer) {
    const lift = t.gearT * 0.55;
    for (const name of ["gearL", "gearR"]) {
      const leg = t.group.getObjectByName(name);
      if (leg) leg.position.y = 0.55 + lift;
    }
    for (const name of ["gearFootL", "gearFootR"]) {
      const foot = t.group.getObjectByName(name);
      if (foot) foot.position.y = 0.035 + lift;
    }
    const crank = t.group.getObjectByName("gearCrank");
    if (crank) crank.rotation.x = t.gearT * Math.PI * 10;
    for (const name of ["chockL", "chockR"]) {
      const chock = t.group.getObjectByName(name);
      if (chock) chock.visible = t.chocked;
    }
    // stowed nose coils disappear once glad hands are hooked up
    const coils = t.group.getObjectByName("gladCoils");
    if (coils) coils.visible = !t.gladHands;
  }
  private hostlerJobLabel(): string {
    const job = this.hostlerJobs[this.hostler.jobIdx];
    const t = job ? this.yardTrailers[job.trailer] : undefined;
    if (!job || !t) return "queue clear";
    return `${t.num} ${t.spot} → ${job.toLabel} · ${t.loadState} ${t.weightLb.toLocaleString()} lb`;
  }
  private hostlerNextLabel(): string {
    const job = this.hostlerJobs[this.hostler.jobIdx + 1];
    const t = job ? this.yardTrailers[job.trailer] : undefined;
    if (!job || !t) return "";
    return `next: ${t.num} → ${job.toLabel}`;
  }
  /** Current procedure step, short form for the HUD chip. */
  private hostlerStep(): string {
    const h = this.hostler;
    const t = h.coupled;
    if (!t) return "hook up";
    if (!t.tugTested) return "tug test";
    if (t.gearDown && !t.gladHands) return "crank gear up";
    if (!t.gladHands) return "glad hands";
    if (t.chocked) return "pull chocks";
    if (t.gearDown) return "gear still down!";
    return "ready to roll";
  }
  hostlerObjective(): string {
    const job = this.hostlerJobs[this.hostler.jobIdx];
    if (!job) return `All moves done — nice backing, ${this.hostlerName()}. Free roam the yard in the semi.`;
    const t = this.yardTrailers[job.trailer];
    if (!t) return "";
    const h = this.hostler;
    const mount = this.binds.mount.toUpperCase();
    if (h.coupled === t) {
      if (!t.tugTested) return `Fifth wheel locked on ${t.num} — tug test: pull forward against her brakes [W] (or SPACE)`;
      if (t.gearDown && !t.gladHands) {
        return h.onFoot
          ? `Crank the landing gear up on ${t.num} [SPACE by the crank]`
          : `Tug test passed — get out [${mount}], crank ${t.num}'s landing gear up`;
      }
      if (!t.gladHands) {
        return h.onFoot
          ? `Connect glad hands + light cord at ${t.num}'s nose [SPACE]`
          : `Gear up — get out [${mount}] and hook glad hands + light cord on ${t.num}`;
      }
      if (t.chocked) return h.onFoot
        ? `Pull the wheel chocks on ${t.num} [SPACE at the rear wheels]`
        : `Glad hands on — get out [${mount}], pull ${t.num}'s chocks at the rear wheels`;
      if (t.gearDown) return `Landing gear is still down on ${t.num} — crank it up before you roll`;
      // backing guidance: offset + angle in the target's frame
      const dx = t.x - job.x;
      const dz = t.z - job.z;
      const lat = dx * Math.cos(job.heading) - dz * Math.sin(job.heading);
      const lon = dx * Math.sin(job.heading) + dz * Math.cos(job.heading);
      let dh = t.heading - job.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      const deg = Math.abs(THREE.MathUtils.radToDeg(dh));
      const off = Math.hypot(dx, dz);
      if (off < 0.55 && deg < 2.6) {
        return h.onFoot
          ? `${t.num} square ✓ — chock rear wheels, glad hands off at the nose, gear down at the crank, then pull the release (driver side)`
          : `${t.num} is square at ${job.toLabel} ✓ — set brakes, get out [${mount}] to unhook: chocks, glad hands, gear, release`;
      }
      const side = Math.abs(lat) < 0.3 ? "centred" : lat > 0 ? `${lat.toFixed(1)}m right` : `${(-lat).toFixed(1)}m left`;
      return `Back ${t.num} into ${job.toLabel}: ${Math.abs(lon).toFixed(1)}m out, ${side}, ${deg.toFixed(0)}° crooked — slow, watch the swing`;
    }
    if (h.coupled) return `You're hooked to ${h.coupled.num} — dispatch wants ${t.num} in ${t.spot} → ${job.toLabel}`;
    if (h.onFoot) return `On foot — crank [SPACE] · glad hands [G] · chocks [X] · kingpin [K], back in the cab [${mount}]`;
    const fw = this.fifthWheelPos();
    const kp = this.trailerKingpin(t);
    const kd = Math.hypot(fw.x - kp.x, fw.z - kp.z);
    if (kd < 9) {
      return `Back under ${t.num}'s nose — she connects when the fifth wheel hits the kingpin (${kd.toFixed(1)}m, ${t.weightLb.toLocaleString()} lb ${t.loadState})`;
    }
    return `Dispatch: ${t.num} in ${t.spot} → ${job.toLabel} (${t.weightLb.toLocaleString()} lb, ${t.loadState}). Back under its nose and hook up`;
  }
  /** World position of a trailer-local point (forward = -Z local). */
  private trailerPoint(t: YardTrailer, lx: number, lz: number) {
    const c = Math.cos(t.heading);
    const s = Math.sin(t.heading);
    return { x: t.x + lx * c + lz * s, z: t.z - lx * s + lz * c };
  }
  /** On-foot hostler procedure as FOUR separate labelled options
   *  (David: one contextual prompt was confusing — glad hands,
   *  chocks and the kingpin release each get their own option and
   *  key). All four always show while coupled on foot; each says
   *  where to stand, and pressing one from the wrong spot tells
   *  him where to go instead of doing something else. */
  private hostlerOptions(): Array<{
    id: string; key: string; label: string; sub: string;
    done: boolean; next: boolean; run: () => void;
  }> {
    const h = this.hostler;
    const t = h.coupled;
    if (!h.onFoot || !t || this.releaseAnim) return [];
    const nose = this.trailerPoint(t, 0, -t.halfLen - 0.3);
    const crank = this.trailerPoint(t, 1.45, t.pup ? -3.0 : -6.2);
    const chockL = this.trailerPoint(t, -1.45, t.axle + 1.35);
    const chockR = this.trailerPoint(t, 1.45, t.axle + 1.35);
    const handle = this.trailerPoint(t, -1.5, -t.kingpin + 0.35);
    const dist = (q: { x: number; z: number }) =>
      Math.hypot(this.footPos.x - q.x, this.footPos.z - q.z);
    const dNose = dist(nose);
    const dCrank = dist(crank);
    const dChock = Math.min(dist(chockL), dist(chockR));
    const dHandle = dist(handle);
    const goStand = (where: string) => this.showToast(
      `Stand ${where} first, ${this.hostlerName()}.`, true);
    // Simple checklist (David: wording + style): short plain
    // steps, ✓ when done, the next step lit. Hooking runs
    // gear-up -> glad-on -> chocks-out; dropping runs the other
    // way and ends on the kingpin.
    const dropping = !!t.dropPrep;
    const done = dropping
      ? { crank: t.gearDown, glad: !t.gladHands, chock: t.chocked,
          kingpin: false }
      : { crank: !t.gearDown, glad: t.gladHands, chock: !t.chocked,
          kingpin: false };
    const order = dropping
      ? ["crank", "glad", "chock", "kingpin"]
      : ["crank", "glad", "chock"];
    const nextId = !t.tugTested && !dropping ? ""
      : order.find((id) => !done[id as keyof typeof done]) ?? "";
    const step = (id: keyof typeof done) =>
      ({ done: done[id], next: nextId === id });
    return [
      {
        id: "crank", key: "SPACE", ...step("crank"),
        label: t.gearDown ? "Crank gear up" : "Crank gear down",
        sub: !t.tugTested && t.gearDown
          ? "tug test first" : "right-side crank",
        run: () => {
          if (dCrank > 4.4) { goStand("at the landing-gear crank, right side"); return; }
          if (t.gearDown && !t.tugTested) {
            this.showToast(
              `Tug test first, ${this.hostlerName()} — prove the lock before the gear comes up.`,
              true);
            return;
          }
          t.gearDown = !t.gearDown;
          t.dropPrep = t.gearDown && t.tugTested && !!t.rolledReady;
          this.markRolledReady(t);
          this.audio.crank();
          this.syncTrailerVisual(t);
          this.showToast(t.gearDown
            ? `Gear down — ${t.num}'s weight is on her legs.`
            : `Gear up. Glad hands next [G].`, false);
          this.emitHud();
        },
      },
      {
        id: "glad", key: "G", ...step("glad"),
        label: t.gladHands ? "Glad hands off" : "Glad hands on",
        sub: "trailer nose",
        run: () => {
          if (dNose > 4.6) { goStand(`at ${t.num}'s nose, by the glad hands`); return; }
          t.gladHands = !t.gladHands;
          this.markRolledReady(t);
          this.audio.clank();
          this.audio.airBrake();
          this.syncTrailerVisual(t);
          this.showToast(t.gladHands
            ? `Glad hands on. Pull chocks last [X].`
            : `Glad hands off ${t.num}, lines stowed.`, false);
          this.emitHud();
        },
      },
      {
        id: "chock", key: "X", ...step("chock"),
        label: t.chocked ? "Pull chocks" : "Chock wheels",
        sub: "rear wheels",
        run: () => {
          if (dChock > 3.6) { goStand(`at ${t.num}'s rear wheels`); return; }
          if (t.chocked && (!t.gladHands || t.gearDown)) {
            this.showToast(
              `Chocks come out last — gear up, glad hands on first.`,
              true);
            return;
          }
          t.chocked = !t.chocked;
          this.markRolledReady(t);
          this.audio.clank();
          this.syncTrailerVisual(t);
          this.showToast(t.chocked
            ? `${t.num} chocked at the tandems.`
            : `Chocks pulled on ${t.num} — she's ready to roll.`, false);
          this.emitHud();
        },
      },
      {
        id: "kingpin", key: "K", ...step("kingpin"),
        label: "Pull kingpin",
        sub: dropping ? "driver side"
          : !t.tugTested ? "locked — tug test first"
          : !t.rolledReady ? "locked — finish hook-up first"
          : "locked — drop prep first",
        run: () => {
          if (dHandle > 3.6) {
            goStand("on the driver side, by the fifth-wheel release handle");
            return;
          }
          if (!t.tugTested || !t.rolledReady || !t.dropPrep) {
            this.showToast(
              !t.tugTested
                ? `Release stays locked — tug test first, ${this.hostlerName()}. Prove the lock.`
                : !t.rolledReady
                  ? `Release stays locked — finish hooking up first: gear up, glad hands on, chocks out.`
                  : `Not dropping yet — crank the gear down first, then glad hands off and chock.`,
              true);
            return;
          }
          const missing: string[] = [];
          if (!t.gearDown) missing.push("gear down");
          if (t.gladHands) missing.push("glad hands off");
          if (!t.chocked) missing.push("chock wheels");
          if (missing.length > 0) {
            this.showToast(
              `Not yet — ${missing.join(", ")} first.`,
              true);
            return;
          }
          this.releaseAnim = { t: 0 };
        },
      },
    ];
  }
  /** Full hook-up done once — only then can a later gear-down
   *  start drop prep and eventually unlock the kingpin release. */
  private markRolledReady(t: YardTrailer) {
    if (t.tugTested && !t.gearDown && t.gladHands && !t.chocked) {
      t.rolledReady = true;
    }
  }
  private hostlerAction(): { label: string; run: () => void } | null {
    const h = this.hostler;
    if (h.onFoot) {
      // SPACE on foot = the crank option only; glad hands [G],
      // chocks [X] and kingpin release [K] are their own options
      // (see hostlerOptions) so nothing is ambiguous.
      const crank = this.hostlerOptions().find((o) => o.id === "crank");
      return crank ? { label: crank.label, run: crank.run } : null;
    }
    // tug test stays available while creeping forward — gating it
    // on speed is exactly what made it "not work" (David)
    if (h.coupled && !h.coupled.tugTested && !h.onFoot) {
      const t = h.coupled;
      return {
        label: `Tug test ${t.num} — pull forward, prove the lock`,
        run: () => this.completeTugTest(t),
      };
    }
    if (h.coupled && Math.abs(h.speed) > 0.4) return null;
    if (!h.coupled && (h.speed > 0.4 || h.speed < -2.4)) return null;
    if (h.coupled) {
      const t = h.coupled;
      const missing: string[] = [];
      if (!t.gearDown) missing.push("crank gear down");
      if (t.gladHands) missing.push("disconnect glad hands");
      if (!t.chocked) missing.push("chock wheels");
      if (missing.length > 0) {
        return {
          label: `Uncouple ${t.num} — first: ${missing.join(", ")}`,
          run: () => {
            this.showToast(
              `Not yet, ${this.hostlerName()} — ${missing.join(", ")} before you pull the release.`,
              true,
            );
          },
        };
      }
      return {
        label: `Get out and pull the release handle on ${t.num}`,
        run: () => this.showToast(
          `Out of the cab, ${this.hostlerName()} — driver's side, reach under the apron and pull the red release handle.`,
          false),
      };
    }
    // Drive-in hook-up (David): back under the nose and she
    // connects on the kingpin by herself (see updateHostler);
    // this prompt is just the hint while lining up.
    const t = this.hookableTrailer(3.4);
    if (t) {
      return {
        label: `Back into ${t.num} — she connects on the kingpin`,
        run: () => this.startCouple(t),
      };
    }
    return null;
  }
  /** Nearest trailer the bobtail semi can hook right now: fifth
   *  wheel near its kingpin, roughly under the nose, semi pointing
   *  the trailer's way (backing in, not driving past its side). */
  private hookableTrailer(maxDist: number): YardTrailer | null {
    const h = this.hostler;
    if (h.coupled || this.coupleAnim) return null;
    const fw = this.fifthWheelPos();
    let best: YardTrailer | null = null;
    let bestD = maxDist;
    for (const t of this.yardTrailers) {
      if (!t.group.visible || t.spot === "offsite") continue;
      const kp = this.trailerKingpin(t);
      const d = Math.hypot(fw.x - kp.x, fw.z - kp.z);
      if (d >= bestD) continue;
      const dx = fw.x - t.x;
      const dz = fw.z - t.z;
      const lx = dx * Math.cos(t.heading) - dz * Math.sin(t.heading);
      const lz = dx * Math.sin(t.heading) + dz * Math.cos(t.heading);
      if (Math.abs(lx) > 2.4 || lz < -t.halfLen - 2.5 ||
          lz > -t.kingpin + 2.2) continue;
      let yaw = h.heading - t.heading;
      while (yaw > Math.PI) yaw -= Math.PI * 2;
      while (yaw < -Math.PI) yaw += Math.PI * 2;
      if (Math.cos(yaw) < 0.2) continue;
      best = t;
      bestD = d;
    }
    return best;
  }
  /** Drive-in hook-up (David: just drive into it and it
   *  connects): backing under the nose starts the semi sliding back
   *  under the apron — fifth wheel wedges under the nose, trailer
   *  lifts a touch as the plate takes it, kingpin drops into the
   *  jaws. The trailer stays where it sits. */
  private startCouple(t: YardTrailer) {
    const fw = this.fifthWheelPos();
    const kp = this.trailerKingpin(t);
    const dx = kp.x - fw.x;
    const dz = kp.z - fw.z;
    this.coupleAnim = {
      t: 0, dur: THREE.MathUtils.clamp(
        0.8 + Math.hypot(dx, dz) * 0.45, 0.9, 2.2),
      trailer: t, sx: this.hostler.x, sz: this.hostler.z, dx, dz,
    };
    this.hostler.speed = 0;
    this.audio.clank();
    this.showToast(
      `Sliding under ${t.num} — fifth wheel under the apron…`, false);
    this.emitHud();
  }
  /** Tug test passed: the lock held against the pull. Trailer
   *  never moved (brakes/chocks/gear down); now gear up. */
  private completeTugTest(t: YardTrailer) {
    if (t.tugTested) return;
    t.tugTested = true;
    this.tugStrain = 0;
    this.tugAnchor = null;
    // strain releases: semi settles back so the fifth wheel sits
    // square on the kingpin again — the trailer never moved, and
    // articulation won't snap her forward on the first roll
    const h = this.hostler;
    const fw = this.fifthWheelPos();
    const kp = this.trailerKingpin(t);
    h.x += kp.x - fw.x;
    h.z += kp.z - fw.z;
    h.speed = 0;
    this.audio.lockClunk();
    this.audio.airBrake();
    this.showToast(
      `Tug test passed — ${t.num} is locked on and didn't budge. Gear up, glad hands on.`,
      false);
    this.emitHud();
  }
  /** Lock the jaws once the hook-up animation lands. Tug test
   *  stays its own step — David's procedure. */
  private finalizeCouple(t: YardTrailer) {
    const h = this.hostler;
    const job = this.hostlerJobs[h.jobIdx];
    h.coupled = t;
    t.coupled = true;
    const fwNow = this.fifthWheelPos();
    const kpNow = this.trailerKingpin(t);
    t.x += fwNow.x - kpNow.x;
    t.z += fwNow.z - kpNow.z;
    t.group.position.set(t.x, RAMP.yardY + 0.06, t.z);
    t.tugTested = false;
    this.tugStrain = 0;
    this.tugAnchor = { x: h.x, z: h.z };
    t.gearDown = true;
    t.gladHands = false;
    t.chocked = true;
    t.dropPrep = false;
    t.rolledReady = false;
    const fromDoor = t.spot.startsWith("Door ")
      ? Number(t.spot.replace("Door ", "")) : 0;
    t.spot = "coupled";
    t.group.visible = true;
    if (fromDoor && this.partyHostler &&
        this.partyHumanDoors.includes(fromDoor)) {
      this.doorFill.set(fromDoor, "empty");
      this.doorTrailer.delete(fromDoor);
      this.refreshDoorFillVisual(fromDoor);
      this.emitDoor(fromDoor, "waiting on hostler — no trailer");
      this.ensureDoorJobs();
    }
    this.audio.lockClunk();
    this.audio.airBrake();
    this.horn();
    this.showToast(
      `CLUNK — jaws locked on ${t.num} (${t.weightLb.toLocaleString()} lb, ${t.loadState}). Tug test: pull forward against her brakes.`,
      false);
    if (job && job.trailer === t.id) {
      this.events.onRadio?.(
        `${this.hostlerName()} hooked ${t.num}, heading for ${job.toLabel}`);
    }
    this.emitHud();
  }
  private uncoupleHostler() {
    const h = this.hostler;
    const t = h.coupled;
    if (!t) return;
    const job = this.hostlerJobs[h.jobIdx];
    t.coupled = false;
    t.tugTested = false;
    this.tugStrain = 0;
    this.tugAnchor = null;
    t.gladHands = false;
    t.gearDown = true;
    t.chocked = true;
    t.dropPrep = false;
    t.rolledReady = false;
    h.coupled = null;
    t.group.position.y = RAMP.yardY;
    this.syncTrailerVisual(t);
    this.audio.clank();
    this.audio.airBrake();
    if (job && job.trailer === t.id) {
      const dx = t.x - job.x;
      const dz = t.z - job.z;
      let dh = t.heading - job.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      const off = Math.hypot(dx, dz);
      const square = off < 0.55 && Math.abs(dh) < 0.045;
      const close = off < 1.6 && Math.abs(dh) < 0.14;
      if (square || close) {
        h.moves += 1;
        if (square) h.square += 1;
        t.spot = job.toLabel;
        this.syncTrailerVisual(t);
        this.showToast(square
          ? `Square spot at ${job.toLabel} ✓ — flush and straight. Chantelle approves.`
          : `Spotted at ${job.toLabel} — a little crooked, Brendon noticed.`, !square);
        this.bark(square ? "goodLoad" : "collision");
        this.events.onRadio?.(
          `${this.hostlerName()} spotted ${t.num} at ${job.toLabel}${square ? " — square ✓" : " (crooked)"}`);
        if (job.kind === "spot") {
          const doorNum = Number(job.toLabel.replace("Door ", ""));
          if (DOORS.some((d) => d.num === doorNum)) {
            if (this.partyHostler &&
                this.partyHumanDoors.includes(doorNum)) {
              this.doorFill.set(doorNum, "filled");
              this.doorTrailer.set(doorNum, t.id);
              this.doorLoads.set(doorNum, 0);
              this.refreshDoorFillVisual(doorNum);
              this.showToast(
                `Door ${doorNum} filled ✓ — crew can load it now`,
                false);
            }
            this.emitDoor(doorNum, "spotted — ready to work");
          }
        }
        this.completeDispatch(job.dispatchId);
        h.jobIdx += 1;
      } else {
        t.spot = "yard (mis-spotted)";
        this.showToast(
          `Too crooked for ${job.toLabel} — ${off.toFixed(1)}m off. Re-spot it straight, ${this.hostlerName()}.`, true);
        this.bark("collision");
      }
    } else {
      t.spot = "yard";
      this.showToast(`${t.num} dropped — gear down, chocked.`, false);
    }
  }
  private fifthWheelPos() {
    const h = this.hostler;
    // fifth wheel sits over the tandems, behind the cab (+Z local)
    return {
      x: h.x + Math.sin(h.heading) * SEMI.fifthWheelZ,
      z: h.z + Math.cos(h.heading) * SEMI.fifthWheelZ,
    };
  }
  private trailerKingpin(t: YardTrailer) {
    return this.trailerPoint(t, 0, -t.kingpin);
  }
  private hostlerCrash(what: string) {
    const h = this.hostler;
    if (this.elapsed < h.crashCd) return;
    h.crashCd = this.elapsed + 2.5;
    h.damage += 1;
    this.audio.thud(true);
    this.bark("collision");
    this.showToast(what, true);
  }
  private updateHostler(dt: number) {
    const h = this.hostler;
    const rig = this.hostlerRig;
    if (h.onFoot) {
      this.updateFoot(dt);
      rig.operator.visible = false;
    } else {
      rig.operator.visible = true;
      if (this.coupleAnim) {
        // manual slide-on (David): the SEMI backs under the apron,
        // plate ramped down then levelling as it wedges under the
        // nose, trailer lifting a touch onto the plate, jaws
        // swinging shut on the kingpin at the end. Trailer stays.
        const ca = this.coupleAnim;
        ca.t += dt / ca.dur;
        const k = Math.min(1, ca.t);
        const ease = k * k * (3 - 2 * k);
        h.x = ca.sx + ca.dx * ease;
        h.z = ca.sz + ca.dz * ease;
        h.speed = -0.8 * Math.sin(k * Math.PI); // wheels/beeper read
        const jawK = THREE.MathUtils.clamp((k - 0.68) / 0.32, 0, 1);
        for (const [nm, sd] of [["jawL", -1], ["jawR", 1]] as const) {
          const jaw = rig.fifthWheel.getObjectByName(nm);
          if (jaw) jaw.rotation.y = sd * (-0.55 + jawK * 0.49);
        }
        ca.trailer.group.position.set(
          ca.trailer.x,
          RAMP.yardY + 0.06 * ease + Math.sin(ease * Math.PI) * 0.03,
          ca.trailer.z);
        rig.fifthWheel.rotation.x = (1 - ease) * 0.16;
        if (ca.t >= 1) {
          h.speed = 0;
          this.coupleAnim = null;
          this.finalizeCouple(ca.trailer);
        }
      }
      const rawInput = this.inputAxis();
      // no driving off mid-hook: the animation owns the semi
      const input = this.coupleAnim
        ? { ...rawInput, drive: 0, steer: 0 }
        : rawInput;
      const t = h.coupled;
      const ready = !t || (t.gladHands && !t.gearDown && !t.chocked && t.tugTested);
      // Semi speed (David: hostler needs to be QUICK, co-op depends
      // on him): ~28 mph bobtail, ~21 coupled empty, heavy vans
      // pull slower and brake longer. Creep only until the coupling
      // procedure is done. Backing stays skill-capped.
      const wFactor = t
        ? THREE.MathUtils.clamp(34000 / (t.weightLb + 14000), 0.62, 1.12)
        : 1;
      const maxF = t ? (ready ? 9.6 * (0.72 + wFactor * 0.28) : 0.55) : 12.6;
      // backing skill: the more jackknifed she gets, the slower
      // she'll reverse — catch it early or pull up and reset.
      // Pups get twitchy sooner (short span), so they cap sooner.
      let artic = 0;
      if (t) {
        artic = Math.abs(t.heading - h.heading);
        while (artic > Math.PI) artic -= Math.PI * 2;
        artic = Math.abs(artic);
      }
      const maxR = t
        ? (ready
            ? 3.0 * THREE.MathUtils.clamp(
                1.15 - artic * (t.pup ? 0.85 : 0.6), 0.32, 1)
            : 0.55)
        : 4.4;
      const target = input.drive > 0 ? input.drive * maxF : input.drive * maxR;
      // automated multi-gear box: low gears pull hard, rpm climbs
      // and drops at each shift point (HUD gear + engine pitch)
      const gearTops = [1.1, 2.2, 3.6, 5.2, 7.4, 9.8];
      const spd = Math.abs(h.speed);
      let gear = 1;
      while (gear < 6 && spd > (gearTops[gear - 1] ?? 9)) gear += 1;
      const gearBase = gear === 1 ? 0 : (gearTops[gear - 2] ?? 0);
      const gearTop = gearTops[gear - 1] ?? 9.8;
      const frac = THREE.MathUtils.clamp(
        (spd - gearBase) / Math.max(0.01, gearTop - gearBase), 0, 1);
      h.gear = h.speed < -0.05 ? -1 : spd < 0.05 && input.drive === 0 ? 0 : gear;
      h.rpm = Math.round(850 + frac * 1250 +
        (Math.abs(input.drive) > 0.05 && spd < 0.4 ? 350 : 0));
      const torque = [1.5, 1.25, 1.05, 0.9, 0.78, 0.68][gear - 1] ?? 1;
      const accel = (t ? 1.9 * wFactor : 3.0) * torque;
      const braking = Math.sign(target) !== Math.sign(h.speed) && h.speed !== 0;
      h.speed += THREE.MathUtils.clamp(
        target - h.speed,
        -dt * (braking ? 4.6 * (t ? wFactor : 1) : accel), dt * accel,
      );
      if (Math.abs(input.drive) < 0.05) {
        h.speed -= h.speed * Math.min(1, dt * 1.05); // long coast, heavy rig
        if (Math.abs(h.speed) < 0.03) h.speed = 0;
      }
      if (t && !ready && Math.abs(h.speed) > 0.5 && this.elapsed > this.barkCd) {
        this.showToast(
          !t.tugTested ? `Tug test, ${this.hostlerName()} — pull forward against her brakes`
            : t.gearDown ? "Landing gear is down — crank it up before you drag it"
            : !t.gladHands ? "No air to the trailer — glad hands on, brakes are locked"
            : `Chocks are still in, ${this.hostlerName()}`,
          true,
        );
        this.barkCd = this.elapsed + 6;
      }
      // speed-sensitive steering on the long wheelbase
      const steerMax = SEMI.steerMax / (1 + Math.abs(h.speed) * 0.11); // sharper (David)
      const steerExpo = Math.sign(input.steer) *
        Math.pow(Math.abs(input.steer), 1.15);
      // wheel returns to centre faster than it cranks over;
      // responsive enough to catch a jackknife early (David:
      // hostling felt weird/laggy)
      const steerRate = Math.abs(steerExpo) < Math.abs(h.steer / steerMax)
        ? 9.5 : 6.8;
      h.steer += (steerExpo * steerMax - h.steer) *
        Math.min(1, dt * steerRate);
      const dir = Math.abs(h.speed) > 0.4 ? Math.sign(h.speed) : 0;
      if (dir !== 0) {
        const job = this.hostlerJobs[h.jobIdx];
        const nearTarget = job !== undefined &&
          Math.hypot(h.x - job.x, h.z - job.z) < 30;
        if (h.lastDir === -1 && dir === 1 && t && t.gladHands && nearTarget) {
          h.pullUps += 1; // meaningful pull-up to straighten the van
        }
        h.lastDir = dir;
      }
      // reverse beeper + air-brake hiss on a firm stop
      if (h.speed < -0.2) {
        h.beepT -= dt;
        if (h.beepT <= 0) {
          this.audio.reverseBeep();
          h.beepT = 0.9;
        }
      }
      if (Math.abs(h.prevSpeed) > 1.6 && Math.abs(h.speed) < 0.12) {
        this.audio.airBrake();
      }
      h.prevSpeed = h.speed;
      const prev = { x: h.x, z: h.z, heading: h.heading };
      // tug test strain: pulling forward against the locked trailer
      if (t && !t.tugTested && input.drive > 0.1) {
        // pups tug exactly like long vans (David: pup tug test
        // wasn't completing) — any real forward pull strains the
        // pin and passes in under a second of holding it
        this.tugStrain += dt * (0.45 + 0.75 * Math.abs(input.drive));
        if (this.tugStrain >= 0.34) this.completeTugTest(t);
      }
      // front-wheel steering: press right (steer>0) = turn right.
      // Heading decreases turning right in this frame (forward is
      // (-sin h, -cos h)), hence tan(-steer) — same sign as forklift.
      h.heading += (h.speed / SEMI.wheelbase) * Math.tan(-h.steer) * dt;
      h.x += -Math.sin(h.heading) * h.speed * dt;
      h.z += -Math.cos(h.heading) * h.speed * dt;
      h.x = THREE.MathUtils.clamp(h.x, SITE.fenceW + 2, SITE.fenceE - 2);
      h.z = THREE.MathUtils.clamp(h.z, SITE.fenceN + 2, SITE.fenceS - 2);
      // Drive-in connect (David: no SPACE to hook up — just drive
      // into it and it connects): backing under the nose, fifth
      // wheel reaching the kingpin starts the slide-on by itself.
      if (!h.coupled && !this.coupleAnim && h.speed < -0.1) {
        const hookT = this.hookableTrailer(1.05);
        if (hookT) this.startCouple(hookT);
      }
      // Building + office solid via tractor circles (cab / mid /
      // fifth wheel), not the semi's centre with a fat pad: the
      // centre test stopped a pup short of the door and called it
      // "kissed the building" while the cab was still clear
      // (David). Circles hug the truck, so she can spot a pup
      // right up to the wall and slide along it.
      for (const b of [
        { minX: -42, maxX: 70, minZ: -26, maxZ: 26 },
        { minX: -42, maxX: -28, minZ: 26, maxZ: 38 },
      ]) {
        for (const lz of [-3.4, -0.6, 2.9]) {
          const cx = h.x + Math.sin(h.heading) * lz;
          const cz = h.z + Math.cos(h.heading) * lz;
          const r = 1.32;
          const qx = THREE.MathUtils.clamp(cx, b.minX, b.maxX);
          const qz = THREE.MathUtils.clamp(cz, b.minZ, b.maxZ);
          const dx = cx - qx;
          const dz = cz - qz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          if (d2 > 0.0001) {
            const d = Math.sqrt(d2);
            h.x += (dx / d) * (r - d);
            h.z += (dz / d) * (r - d);
          } else {
            // circle centre inside the box: out the nearest face
            const pushes = [
              { d: cx - b.minX, x: b.minX - r - cx, z: 0 },
              { d: b.maxX - cx, x: b.maxX + r - cx, z: 0 },
              { d: cz - b.minZ, x: 0, z: b.minZ - r - cz },
              { d: b.maxZ - cz, x: 0, z: b.maxZ + r - cz },
            ].sort((a, c) => a.d - c.d);
            const push = pushes[0];
            if (push) { h.x += push.x; h.z += push.z; }
          }
          if (Math.abs(h.speed) > 1.3) {
            this.audio.thud(true);
            this.showToast(
              b.maxZ - b.minZ > 30
                ? "Kissed the building — no harm, back her out"
                : b.minX < -80
                  ? "Employee parking — semis stay out of the cars"
                  : "That's a docked trailer — she's solid, back out",
              false);
          }
          h.speed *= 0.3; // scrub speed, still lets her slide/creep
        }
      }
      // parked trailers (static pups + uncoupled vans) are solid
      const tractorCircles = [-3.4, 0, 2.9].map((lz) => ({
        x: h.x + Math.sin(h.heading) * lz,
        z: h.z + Math.cos(h.heading) * lz,
        r: 1.5,
      }));
      const staticPups: Array<[number, number, number]> = [
        // x, z, heading — door pups + east row from the terminal site
        [-36, -30.63, 0], [60, -30.63, 0], [66, -30.63, 0],
        [48, 30.63, Math.PI],
        // tight back-in: pups parked either side of empty N6
        [27.5, SITE.northRowZ, Math.PI], [42.5, SITE.northRowZ, Math.PI],
        [SITE.eastRowX, -40, -Math.PI / 2], [SITE.eastRowX, 0, -Math.PI / 2],
        [SITE.eastRowX, 40, -Math.PI / 2],
      ];
      const solids: Array<{ x: number; z: number; r: number }> = [];
      for (const [px, pz, ph] of staticPups) {
        for (const lz of [-3, 0, 3]) {
          solids.push({
            x: px + Math.sin(ph) * lz, z: pz + Math.cos(ph) * lz, r: 0.55,
          });
        }
      }
      for (const c of tractorCircles) {
        for (const s of solids) {
          // never wall off a hookable trailer's approach (David:
          // invisible wall before the pup)
          if (this.yardTrailers.some((yt) => yt.group.visible &&
              Math.hypot(yt.x - s.x, yt.z - s.z) < 9)) continue;
          const dx = c.x - s.x;
          const dz = c.z - s.z;
          const d = Math.hypot(dx, dz);
          const minD = c.r + s.r;
          if (d > 0.001 && d < minD) {
            h.x += (dx / d) * (minD - d);
            h.z += (dz / d) * (minD - d);
            if (Math.abs(h.speed) > 1.3) {
              this.hostlerCrash(`You clipped a parked trailer, ${this.hostlerName()}. Easy does it.`);
            }
            h.speed *= 0.35;
          }
        }
      }
      // road semis are solid too — and they were there first
      for (const tr of this.traffic) {
        if (!tr.active) continue;
        for (const c of tractorCircles) {
          for (const lz of [-3.4, 0, 2.9]) {
            const sx = tr.x + Math.sin(tr.heading) * lz;
            const sz = tr.z + Math.cos(tr.heading) * lz;
            const dx = c.x - sx;
            const dz = c.z - sz;
            const d = Math.hypot(dx, dz);
            const minD = 3.0;
            if (d > 0.001 && d < minD) {
              h.x += (dx / d) * (minD - d);
              h.z += (dz / d) * (minD - d);
              if (Math.abs(h.speed) > 1.3) {
                this.hostlerCrash(
                  `You clipped the road driver, ${this.hostlerName()}. He's got a schedule too.`);
              }
              h.speed *= 0.35;
            }
          }
        }
        // his van too, when he's pulling one
        const tv = tr.trailer;
        if (tv && tv.coupled) {
          for (const c of tractorCircles) {
            const a = this.trailerPoint(tv, 0, -7.9);
            const b = this.trailerPoint(tv, 0, 7.9);
            const abx = b.x - a.x;
            const abz = b.z - a.z;
            const len2 = abx * abx + abz * abz;
            const tt = THREE.MathUtils.clamp(
              ((c.x - a.x) * abx + (c.z - a.z) * abz) / len2, 0, 1);
            const px = a.x + abx * tt;
            const pz = a.z + abz * tt;
            const dx = c.x - px;
            const dz = c.z - pz;
            const d = Math.hypot(dx, dz);
            if (d > 0.001 && d < 1.6) {
              h.x += (dx / d) * (1.6 - d);
              h.z += (dz / d) * (1.6 - d);
              if (Math.abs(h.speed) > 1.3) {
                this.hostlerCrash(
                  `You clipped the road driver's van, ${this.hostlerName()}.`);
              }
              h.speed *= 0.35;
            }
          }
        }
      }
      // Yard vans (David: "semi is unable to go under the trailer"):
      // trailer-local collision. The centre channel under the apron
      // is OPEN — frame rails + fifth wheel slide under to the
      // kingpin. Side walls, nose corners and landing-gear legs are
      // solid; only the cab is stopped by the full trailer length.
      // (The old segment test put a 1.5m bubble on the centreline,
      // so a straight slide-under shoved the semi sideways — an
      // invisible wall, worst on pups whose nose the segment
      // overshot.)
      for (const other of this.yardTrailers) {
        if (other === t || !other.group.visible) continue;
        const oc = Math.cos(other.heading);
        const os = Math.sin(other.heading);
        const toLocal = (wx: number, wz: number) => {
          const dx = wx - other.x;
          const dz = wz - other.z;
          return { lx: dx * oc - dz * os, lz: dx * os + dz * oc };
        };
        const pushWorld = (plx: number, plz: number) => {
          // clamp: a deep overlap must ease out, never teleport
          // the semi away from the trailer (David)
          const m = Math.hypot(plx, plz);
          const k = m > 0.3 ? 0.3 / m : 1;
          plx *= k; plz *= k;
          h.x += plx * oc + plz * os;
          h.z += -plx * os + plz * oc;
        };
        // bobtailing up to hook this trailer: the slide-under is
        // OPEN — no side-rail or landing-gear pushes (that was the
        // invisible wall). Only the cab itself can't drive through
        // the van body, and with a tighter pad than before.
        const hookApproach = !h.coupled && other.spot !== "offsite";
        tractorCircles.forEach((c, ci) => {
          const { lx, lz } = toLocal(c.x, c.z);
          if (ci === 0) {
            // cab: full-length solid rect, push out the short way
            const ex = hookApproach ? 2.2 : 1.3 + 1.05;
            const ez = other.halfLen + (hookApproach ? 0.85 : 1.05);
            if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
              const px = ex - Math.abs(lx);
              const pz = ez - Math.abs(lz);
              if (px < pz) pushWorld(Math.sign(lx || 1) * px, 0);
              else pushWorld(0, Math.sign(lz || -1) * pz);
              if (Math.abs(h.speed) > 1.3) {
                this.hostlerCrash(`You clipped a parked trailer, ${this.hostlerName()}. Easy does it.`);
              }
              h.speed *= 0.35;
            }
            return;
          }
          if (hookApproach) return; // frame slides under freely
          // frame circles: solid side rails either side of the
          // open centre channel (|lx| < 1.05 slides under freely)
          for (const sd of [-1, 1]) {
            const x0 = sd < 0 ? -1.95 : 1.28;
            const x1 = sd < 0 ? -1.28 : 1.95;
            if (lx > x0 && lx < x1 &&
                lz > -other.halfLen - 0.35 && lz < other.halfLen) {
              const pushes = [
                { d: lx - x0, px: -(lx - x0), pz: 0 },
                { d: x1 - lx, px: x1 - lx, pz: 0 },
                { d: lz - (-other.halfLen - 0.35), px: 0,
                  pz: -(lz - (-other.halfLen - 0.35)) },
              ].sort((a, b) => a.d - b.d);
              const push = pushes[0];
              if (push) pushWorld(push.px, push.pz);
              if (Math.abs(h.speed) > 1.3) {
                this.hostlerCrash(`You clipped a parked trailer, ${this.hostlerName()}. Easy does it.`);
              }
              h.speed *= 0.35;
            }
          }
          // landing-gear legs are solid points in the channel edge
          const gearZ = other.pup ? -3.0 : -6.2;
          for (const sd of [-1, 1]) {
            const gx = sd * 1.05;
            const dx = lx - gx;
            const dz = lz - gearZ;
            const d = Math.hypot(dx, dz);
            const minD = 0.4; // leg itself, not a bubble (David: invisible wall)
            if (d > 0.001 && d < minD) {
              pushWorld((dx / d) * (minD - d), (dz / d) * (minD - d));
              if (Math.abs(h.speed) > 1.3) {
                this.hostlerCrash(`You clipped the landing gear, ${this.hostlerName()}.`);
              }
              h.speed *= 0.35;
            }
          }
        });
        // NO auto-hookup (David): backing under the nose never
        // hooks by itself — he stops and presses SPACE to slide
        // the fifth wheel onto the kingpin himself.
      }
      // tug test: semi strains on the pin but the trailer stays
      // LOCKED where it sits — clamp travel from the couple point
      // (slack + strain only) until the tug passes
      if (t && !t.tugTested && this.tugAnchor) {
        const fx = -Math.sin(h.heading);
        const fz = -Math.cos(h.heading);
        const along = (h.x - this.tugAnchor.x) * fx +
          (h.z - this.tugAnchor.z) * fz;
        const clamped = THREE.MathUtils.clamp(along, -0.15, 0.38);
        if (clamped !== along) {
          h.x += fx * (clamped - along);
          h.z += fz * (clamped - along);
          h.speed = Math.min(Math.abs(h.speed), 0.12) *
            Math.sign(h.speed || 1);
        }
      }
      // trailer articulation (kingpin/axle constraint — real jackknife
      // and off-tracking on the 53' van). Skipped during the tug
      // test: brakes/chocks/gear hold her, she does not follow.
      if (t && t.tugTested) {
        const fw = this.fifthWheelPos();
        const axle = this.trailerPoint(t, 0, t.axle);
        const dx = fw.x - axle.x;
        const dz = fw.z - axle.z;
        const dist = Math.max(0.001, Math.hypot(dx, dz));
        const ux = dx / dist;
        const uz = dz / dist;
        const span = t.kingpin + t.axle;
        const newAxle = { x: fw.x - ux * span, z: fw.z - uz * span };
        const newHeading = Math.atan2(-ux, -uz);
        // centre sits FORWARD of the axle toward the kingpin — the
        // old sign parked the van 11m behind the semi
        const newX = newAxle.x + ux * t.axle;
        const newZ = newAxle.z + uz * t.axle;
        // van body vs building: stop before it clips the wall/doors
        const probe: YardTrailer = { ...t, x: newX, z: newZ, heading: newHeading };
        let hitsWall = false;
        // probe points scaled to THIS trailer (the fixed 53'
        // points sat metres behind a pup's rear and stopped her
        // short of the door — David's invisible wall)
        for (const lz of [-t.halfLen + 0.6, 0, t.halfLen - 1.2,
                          t.halfLen - 0.05]) {
          const pt = this.trailerPoint(probe, 0, lz);
          if (pt.x > -42.25 && pt.x < 70.25 && pt.z > -26.25 && pt.z < 26.25) {
            hitsWall = true;
          }
        }
        if (hitsWall) {
          h.x = prev.x;
          h.z = prev.z;
          h.heading = prev.heading;
          if (Math.abs(h.speed) > 1.2) {
            this.audio.thud(true);
            this.showToast("Trailer kissed the dock wall — pull forward, no ding", false);
          }
          h.speed = 0;
        } else {
          // tandem tires roll with the axle's travel along the van
          const travel =
            (newAxle.x - axle.x) * -Math.sin(newHeading) +
            (newAxle.z - axle.z) * -Math.cos(newHeading);
          for (const w of t.wheels) w.rotation.x -= travel / 0.51;
          t.heading = newHeading;
          t.x = newX;
          t.z = newZ;
          t.group.position.set(t.x, RAMP.yardY + 0.06, t.z);
          t.group.rotation.y = t.heading;
        }
        let rel = t.heading - h.heading;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        // hard articulation stop: past ~66° backing, the van's nose
        // corner reaches the cab/stack — she stops instead of
        // clipping through (pull forward to straighten)
        if (Math.abs(rel) > 1.15 && h.speed < 0) {
          h.speed = 0;
          if (this.elapsed > this.barkCd) {
            this.showToast(
              `Cab's about to kiss the van, ${this.hostlerName()} — pull forward and straighten her out`,
              true);
            this.barkCd = this.elapsed + 6;
          }
        }
        if (Math.abs(rel) > 1.12 && this.elapsed > this.barkCd) {
          this.bark("collision");
          this.showToast(`Jackknife! Pull forward and straighten her out, ${this.hostlerName()}.`, true);
          this.barkCd = this.elapsed + 6;
        }
      }
      this.audio.setEngine(h.rpm / 2300, h.coupled !== null);
    }
    // cab suspension: gentle bounce + pitch under power/braking
    this.odo += Math.abs(h.speed) * dt;
    const cabBounce = Math.min(1, Math.abs(h.speed) / 5) *
      Math.sin(this.odo * 3.4) * 0.012;
    rig.group.position.set(h.x, RAMP.yardY + cabBounce, h.z);
    rig.group.rotation.y = h.heading;
    rig.group.rotation.x = THREE.MathUtils.clamp(
      -h.speed * 0.0016 + Math.sin(this.odo * 2.7) * 0.002 *
        Math.min(1, Math.abs(h.speed) / 4), -0.02, 0.02);
    rig.fifthWheel.position.y = 1.1;
    {
      // plate ramps down as it slides under the nose, levels at lock
      let ramp = 0;
      if (!h.coupled) {
        const fw = this.fifthWheelPos();
        for (const tr of this.yardTrailers) {
          const kp = this.trailerKingpin(tr);
          const d = Math.hypot(fw.x - kp.x, fw.z - kp.z);
          if (d < 3.2) ramp = Math.max(ramp, (1 - d / 3.2) * 0.16);
        }
      }
      rig.fifthWheel.rotation.x = ramp;
    }
    const spin = (h.speed * dt) / 0.54;
    for (const w of rig.frontWheels) {
      w.rotation.y = -h.steer;
      w.rotation.x -= spin;
    }
    for (const w of rig.rearWheels) w.rotation.x -= spin;
    rig.steerWheel.rotation.set(Math.PI / 2 - 0.5, 0, -h.steer * 2.4);
    const beaconMat = rig.beacon.material as THREE.MeshStandardMaterial;
    beaconMat.emissive.setHex(0xff9500);
    beaconMat.emissiveIntensity = (this.elapsed % 1) < 0.5 ? 2.4 : 0.3;
    // marker over the kingpin to hook, then the target spot
    const job = this.hostlerJobs[h.jobIdx];
    const jobTrailer = job ? this.yardTrailers[job.trailer] : undefined;
    if (job && this.running && this.gameMode === "hostler") {
      this.marker.visible = true;
      const target = h.coupled === jobTrailer || !jobTrailer
        ? { x: job.x, z: job.z }
        : this.trailerKingpin(jobTrailer);
      this.marker.position.set(target.x, RAMP.yardY, target.z);
    } else if (this.gameMode === "hostler") {
      this.marker.visible = false;
    }
    if (this.destBeacon) {
      const showBeacon = !!job && this.running && this.gameMode === "hostler";
      this.destBeacon.visible = showBeacon;
      if (showBeacon && job) {
        const bt = h.coupled === jobTrailer || !jobTrailer
          ? { x: job.x, z: job.z }
          : { x: jobTrailer.x, z: jobTrailer.z };
        this.destBeacon.position.set(bt.x, RAMP.yardY, bt.z);
        const pulse = 1 + Math.sin(this.elapsed * 3.2) * 0.08;
        this.destBeacon.scale.set(pulse, 1, pulse);
      }
    }
    // target outline + rear guide lines while coupled to the job van
    if (this.spotGuide) {
      const show = !!job && h.coupled === jobTrailer && this.running &&
        this.gameMode === "hostler";
      this.spotGuide.visible = show;
      if (show && job && jobTrailer) {
        this.spotGuide.scale.z =
          (jobTrailer.halfLen * 2 + 0.6) / (VAN.halfLen * 2 + 0.6);
        this.spotGuide.position.set(job.x, RAMP.yardY, job.z);
        this.spotGuide.rotation.y = job.heading;
        const off = Math.hypot(jobTrailer.x - job.x, jobTrailer.z - job.z);
        let dh = jobTrailer.heading - job.heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        const square = off < 0.9 && Math.abs(dh) < 0.08;
        const tracking = Math.abs(dh) < 0.06 && off < 6;
        const mat0 = (this.spotGuide.children[0] as THREE.Mesh)
          .material as THREE.MeshBasicMaterial;
        mat0.color.setHex(square ? 0x2eff6a : off < 4 ? 0xff9500 : 0xf5c518);
        mat0.opacity = square
          ? 0.75 + Math.sin(this.elapsed * 6) * 0.25 : 0.85;
        const cl = this.spotGuide.getObjectByName("centerLine") as
          THREE.Mesh | undefined;
        if (cl) {
          (cl.material as THREE.MeshBasicMaterial).opacity =
            square ? 0.95 : tracking ? 0.45 : 0;
        }
        if (square && this.perfectToastJob !== h.jobIdx) {
          this.perfectToastJob = h.jobIdx;
          this.audio.scanDone();
          this.showToast(
            "🟢 PERFECT — square in the spot. Set the brakes, gear down, chock her.",
            false);
        }
        if (!square && off > 2.5) this.perfectToastJob = -1;
      }
    }
    for (const line of this.rearGuides) {
      const t = h.coupled;
      line.visible = !!t && this.gameMode === "hostler" && this.running;
      if (t && line.visible) {
        const side = (line.userData.side as number) * 1.25;
        const rear = this.trailerPoint(t, side, t.halfLen + 3.5);
        line.position.set(rear.x, RAMP.yardY + 0.05, rear.z);
        line.rotation.y = t.heading;
        const job2 = this.hostlerJobs[h.jobIdx];
        const lm = line.material as THREE.MeshBasicMaterial;
        if (job2 && t === this.yardTrailers[job2.trailer]) {
          let dh2 = t.heading - job2.heading;
          while (dh2 > Math.PI) dh2 -= Math.PI * 2;
          while (dh2 < -Math.PI) dh2 += Math.PI * 2;
          lm.color.setHex(Math.abs(dh2) < 0.06 ? 0x2eff6a : 0x38b6ff);
        } else {
          lm.color.setHex(0x38b6ff);
        }
      }
    }
  }
  private updateAiHostler(dt: number) {
    if (!this.aiHostlerOn) return;
    this.updateAiDispatch(dt);
    // No hookup maneuvers (David): dispatch jobs run on a timer
    // while he keeps working the loop — he never backs under a
    // trailer, tows one through the building, or swings behind
    // the docked vans.
    // AI Walt works the north apron loop in the semi so the yard
    // feels alive; a human hostler takes over (AI drops out).
    // He YIELDS (David): stops short for you and for road drivers,
    // steers around only while rolling, and slows into turns so
    // the waypoint pursuit can't orbit/spin in circles.
    const a = this.aiHostlerState;
    a.t += dt;
    // north-apron aisle only: in front of the docked north
    // trailers (noses at z=-42), clear of the yard row (z=-72)
    const waypoints: Array<[number, number]> = [
      [-58, -52], [52, -52], [84, -50], [84, -60], [-30, -60], [-68, -56],
    ];
    const base = waypoints[a.leg % waypoints.length] ?? [0, -52];
    const wp: [number, number] = [base[0] + a.jx, base[1] + a.jz];
    const dx = wp[0] - a.x;
    const dz = wp[1] - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < Math.max(4.2, a.speed * 1.7)) {
      a.leg += 1;
      a.pauseT = rr(1.2, 3.4);
      a.jx = rr(-5, 5); // never the same loop twice
      a.jz = rr(-2.5, 2.5);
    }
    // yield check: player + active road drivers in his path
    const fx = -Math.sin(a.heading);
    const fz = -Math.cos(a.heading);
    const rx = Math.cos(a.heading);
    const rz = -Math.sin(a.heading);
    let cap = 3.2;
    let steerBias = 0;
    const spot = this.playerSpot();
    const hazards: Array<{ x: number; z: number; player?: boolean }> = [
      { x: spot.x, z: spot.z, player: true },
    ];
    if (this.gameMode === "hostler" && this.hostler.coupled) {
      const hv = this.hostler.coupled;
      for (const off of [-5.5, 0, 5.5]) {
        hazards.push({
          x: hv.x - Math.sin(hv.heading) * off,
          z: hv.z - Math.cos(hv.heading) * off, player: true,
        });
      }
    }
    for (const tr of this.traffic) {
      if (tr.active) hazards.push({ x: tr.x, z: tr.z });
    }
    for (const hz of hazards) {
      const ox = hz.x - a.x;
      const oz = hz.z - a.z;
      const ahead = ox * fx + oz * fz;
      const lat = ox * rx + oz * rz;
      const range = hz.player ? 17 : 15;
      if (ahead < 0.5 || ahead > range || Math.abs(lat) > 4.4) continue;
      steerBias += Math.sign(lat || 1) * ((range - ahead) / range) * 0.45;
      cap = Math.min(cap, ahead < 11 ? 0 : ahead < 14 ? 1 : 2);
    }
    if (Math.hypot(spot.x - a.x, spot.z - a.z) < 6.5) cap = 0;
    if (a.pauseT > 0) {
      a.pauseT -= dt;
      a.speed = Math.max(0, a.speed - dt * 2.4);
    } else {
      const targetHeading = Math.atan2(-dx, -dz);
      let dh = targetHeading - a.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      let cruise = cap * THREE.MathUtils.clamp(
        1 - Math.abs(dh) / 1.3, 0.3, 1);
      cruise = Math.min(cruise, Math.max(0.9, dist * 0.45));
      if (cap === 0) cruise = 0;
      a.speed += THREE.MathUtils.clamp(
        cruise - a.speed, -dt * 2.6, dt * 1.1);
      if (a.speed < 0.02 && cruise === 0) a.speed = 0;
      // steer only while rolling — never rotate in place
      const rollK = THREE.MathUtils.clamp(
        Math.max(a.speed, cruise > 0 ? 0.5 : 0) / 2.2, 0, 1);
      a.heading += THREE.MathUtils.clamp(
        dh + steerBias, -1, 1) * 0.42 * rollK * dt;
    }
    a.x += -Math.sin(a.heading) * a.speed * dt;
    a.z += -Math.cos(a.heading) * a.speed * dt;
    // hard keep-out (David: never through the building or behind
    // the trailers): the loop stays in the north aisle whatever
    // yielding/steering does — south of the yard row, north of
    // the docked-trailer noses, inside the fence lines.
    a.x = THREE.MathUtils.clamp(a.x, -72, 90);
    a.z = THREE.MathUtils.clamp(a.z, -66, -47);
    this.aiHostlerRig.group.position.set(a.x, RAMP.yardY, a.z);
    this.aiHostlerRig.group.rotation.y = a.heading;
    const spin = (a.speed * dt) / 0.51;
    for (const w of this.aiHostlerRig.frontWheels) w.rotation.x -= spin;
    for (const w of this.aiHostlerRig.rearWheels) w.rotation.x -= spin;
    const beaconMat = this.aiHostlerRig.beacon.material as THREE.MeshStandardMaterial;
    beaconMat.emissive.setHex(0xff9500);
    beaconMat.emissiveIntensity = (this.elapsed % 1) < 0.5 ? 2.4 : 0.3;
  }

  /** Party mode wiring from the room (David): a human hostler in
   * the party fills the crew's doors. Called on every room poll;
   * signature-guarded so it only acts on real changes. */
  setPartyDoors(on: boolean, humanDoors: number[]) {
    const sig = `${on ? 1 : 0}:${humanDoors.join(",")}`;
    if (sig === this.partySig) return;
    const wasOn = this.partyHostler;
    this.partySig = sig;
    this.partyHostler = on;
    this.partyHumanDoors = humanDoors;
    if (!this.running) return; // resetWorld applies it at start
    if (on && !wasOn) {
      // hostler joined mid-shift: human doors with no van spotted
      // go empty and the hostler queue picks up the fills
      for (const num of humanDoors) {
        if (!this.doorTrailer.has(num) &&
            this.doorFill.get(num) !== "full") {
          this.doorFill.set(num, "empty");
          this.refreshDoorFillVisual(num);
          this.emitDoor(num, "waiting on hostler — no trailer");
        }
      }
      this.showToast(
        "Party mode: the hostler fills the crew's doors now — empty doors wait for a spotted trailer",
        false);
      this.ensureDoorJobs();
    } else if (!on && wasOn) {
      for (const d of this.outboundDoors()) {
        this.doorFill.set(d.num, "filled");
        this.refreshDoorFillVisual(d.num);
      }
      this.showToast(
        "Hostler left — trailers are pre-spotted at every door again",
        false);
    }
  }
  private doorFillStatus(num: number): string | null {
    if (!this.partyHostler || !this.partyHumanDoors.includes(num)) {
      return null;
    }
    const fill = this.doorFill.get(num) ?? "filled";
    return fill === "empty" ? "waiting on hostler — no trailer"
      : fill === "full" ? "full — hostler pull it"
      : "spotted — ready to work";
  }
  /** Empty door: chain across, no trailer. Filled: dock trailer
   * shows, yard van hidden behind it. Full: yard van shows so the
   * hostler can hook it, dock interior hides. */
  /** Building roll-up doors (David): shutter rolls UP when a
   *  trailer is spotted/open, DOWN when empty, full, or no trailer. */
  private shutterTarget(_door: { def: { num: number; open: boolean } }) {
    // ALL building semi doors open, always (David) — trailer at
    // the door or not, the roll-up stays up so he can see in.
    return 1;
  }
  private applyShutter(door: (typeof this.warehouse.doors)[number], t: number) {
    door.shutterPanel.position.y = 1.675 + t * 2.95;
    door.shutterPanel.visible = t < 0.985;
    const fat = 0.72 + t * 0.62; // coil grows as the door rolls up
    door.shutterRoll.scale.set(fat, 1, fat);
  }
  private updateShutters(dt: number) {
    for (const door of this.warehouse.doors) {
      const target = this.shutterTarget(door);
      const cur = this.shutterT.get(door.def.num) ?? target;
      if (cur === target) { this.applyShutter(door, cur); continue; }
      const next = target > cur
        ? Math.min(target, cur + dt * 0.42)
        : Math.max(target, cur - dt * 0.42);
      this.shutterT.set(door.def.num, next);
      this.applyShutter(door, next);
      if (next === target) {
        const px = this.playerSpot().x;
        const pz = this.playerSpot().z;
        if (Math.hypot(px - door.def.x, pz) < 26) this.audio.clank();
      }
    }
  }
  private refreshDoorFillVisual(num: number) {
    const door = this.warehouse.doors.find((d) => d.def.num === num);
    if (!door) return;
    const fill = this.doorFill.get(num) ?? "filled";
    door.trailerGroup.visible = fill === "filled";
    door.chainGroup.visible = fill === "empty";
    door.deckBars.visible = fill === "filled" &&
      (this.doorState.get(num)?.barList.length ?? 0) > 0;
    door.deckBoard.visible = fill === "filled" &&
      (this.doorState.get(num)?.board ?? false);
    const tid = this.doorTrailer.get(num);
    const van = tid !== undefined ? this.yardTrailers[tid] : undefined;
    if (van) van.group.visible = fill !== "filled";
  }
  private emptyYardSpot(): number {
    for (let i = 0; i < SITE.northRowX.length; i++) {
      if (!this.yardTrailers.some((t) => t.spot === `Yard N${i + 1}`)) {
        return i;
      }
    }
    return 5; // N6, the always-empty spot
  }

  // ---- hostler dispatch queue (David): dock chucks a finished
  // trailer -> job queues with trailer/door/full-empty/weight/
  // yard spot -> hostler accepts (or skips) -> completion clears
  // it for everyone and queues a fresh empty for the door. Synced
  // through worldState merge; AI Walt works it with no human.
  private rollTrailerWeight(t: YardTrailer, buildingPull: boolean) {
    // building pulls: majority EMPTY, sometimes FULL (David)
    const full = buildingPull ? rnd() < 0.32 : rnd() < 0.45;
    t.loadState = full ? "FULL" : "EMPTY";
    t.weightLb = Math.round((t.pup
      ? full ? rr(19000, 26000) : rr(8000, 11500)
      : full ? rr(33000, 44500) : rr(11000, 15500)) / 100) * 100;
    return full;
  }
  private enqueueDispatch(job: Omit<DispatchJob,
    "id" | "status" | "acceptedBy" | "version" | "createdAt">): DispatchJob {
    const existing = this.dispatchQueue.find((j) =>
      j.status !== "done" && j.kind === job.kind &&
      j.doorNum === job.doorNum && j.trailerId === job.trailerId &&
      job.doorNum !== 0);
    if (existing) return existing;
    const made: DispatchJob = {
      ...job,
      id: `dq${Date.now().toString(36)}-${this.dispatchSeq++}`,
      status: "queued", acceptedBy: "", version: 1,
      createdAt: Date.now(),
    };
    this.dispatchQueue.push(made);
    this.emitHud();
    return made;
  }
  /** Dock player finished with a trailer: chuck it to dispatch. */
  chuckTrailer(doorNum?: number, forcedFull = false) {
    const num = doorNum ?? this.myDoor;
    if (!num) {
      this.showToast("No door assigned — nothing to chuck.", true);
      return;
    }
    if ((this.doorFill.get(num) ?? "filled") === "empty") {
      this.showToast(`Door ${num} has no trailer to chuck.`, true);
      return;
    }
    const tid = this.doorTrailer.get(num);
    const van = tid !== undefined ? this.yardTrailers[tid] : undefined;
    const full = forcedFull || rnd() < 0.32;
    const weightLb = van
      ? (van.loadState = full ? "FULL" : "EMPTY",
         van.weightLb = Math.round((van.pup
           ? full ? rr(19000, 26000) : rr(8000, 11500)
           : full ? rr(33000, 44500) : rr(11000, 15500)) / 100) * 100)
      : Math.round((full ? rr(33000, 44500) : rr(11000, 15500)) / 100) * 100;
    const spot = this.emptyYardSpot();
    const job = this.enqueueDispatch({
      kind: "pull", trailerId: tid ?? -1,
      trailerNum: van?.num ?? `Door ${num} van`,
      fromLabel: `Door ${num}`, toLabel: `Yard N${spot + 1}`,
      doorNum: num, full, weightLb,
    });
    this.doorFill.set(num, "full");
    this.refreshDoorFillVisual(num);
    this.emitDoor(num,
      `ready to pull — ${full ? "FULL" : "EMPTY"} ${weightLb.toLocaleString()} lb → Yard N${spot + 1}`);
    this.events.onRadio?.(
      `Dispatch: ${job.trailerNum} chucked at Door ${num} — ${full ? "FULL" : "EMPTY"}, ${weightLb.toLocaleString()} lb, pull to Yard N${spot + 1}`);
    this.showToast(
      `🚛 Chucked ${job.trailerNum} — dispatch queued: ${full ? "FULL" : "EMPTY"} ${weightLb.toLocaleString()} lb → Yard N${spot + 1}. Hostler's on it.`,
      false);
    this.ensureDoorJobs();
    this.emitHud();
  }
  /** Hostler accepts a queued job: it becomes the current move,
   *  beacon/objective switch to it. No duplicate accepts. */
  acceptDispatch(id: string) {
    const job = this.dispatchQueue.find((j) => j.id === id);
    if (!job || job.status === "done") return;
    const me = this.hostlerName();
    if (job.status === "accepted" && job.acceptedBy !== me) {
      this.showToast(
        `${job.trailerNum} already accepted by ${job.acceptedBy} — pick another.`,
        true);
      return;
    }
    job.status = "accepted";
    job.acceptedBy = me;
    job.version += 1;
    if (this.gameMode === "hostler" && job.trailerId >= 0) {
      const van = this.yardTrailers[job.trailerId];
      if (van) {
        van.weightLb = job.weightLb;
        van.loadState = job.full ? "FULL" : "EMPTY";
        const def = DOORS.find((d) => d.num === job.doorNum);
        const entry = {
          trailer: job.trailerId, toLabel: job.toLabel,
          x: job.kind === "spot" && def ? def.x
            : SITE.northRowX[this.emptyYardSpot()] ?? 35,
          z: job.kind === "spot"
            ? HALL.south + 0.34 + van.halfLen : SITE.northRowZ,
          heading: Math.PI, kind: job.kind, dispatchId: job.id,
        };
        const at = this.hostler.coupled
          ? this.hostler.jobIdx + 1 : this.hostler.jobIdx;
        const dup = this.hostlerJobs.findIndex(
          (j) => j.dispatchId === job.id);
        if (dup >= 0) this.hostlerJobs.splice(dup, 1);
        this.hostlerJobs.splice(
          Math.min(at, this.hostlerJobs.length), 0, entry);
        if (!this.hostler.coupled) this.hostler.jobIdx = Math.min(
          at, this.hostlerJobs.length - 1);
      }
    }
    this.showToast(
      `✅ Accepted: ${job.kind === "pull" ? "pull" : "spot"} ${job.trailerNum} ${job.fromLabel} → ${job.toLabel} (${job.full ? "FULL" : "EMPTY"} ${job.weightLb.toLocaleString()} lb)`,
      false);
    this.events.onRadio?.(
      `${me} accepted ${job.trailerNum}: ${job.fromLabel} → ${job.toLabel}`);
    this.emitHud();
  }
  /** Skip: job goes to the back of the queue for the next driver. */
  skipDispatch(id: string) {
    const idx = this.dispatchQueue.findIndex((j) => j.id === id);
    const job = this.dispatchQueue[idx];
    if (!job || job.status !== "queued") return;
    job.version += 1;
    this.dispatchQueue.splice(idx, 1);
    this.dispatchQueue.push(job);
    this.showToast(
      `Skipped ${job.trailerNum} — back of the queue.`, false);
    this.emitHud();
  }
  mergeDispatchQueue(incoming: DispatchJob[]) {
    let changed = false;
    for (const inc of incoming) {
      if (!inc || typeof inc.id !== "string") continue;
      const cur = this.dispatchQueue.find((j) => j.id === inc.id);
      if (!cur) {
        this.dispatchQueue.push({ ...inc });
        changed = true;
        continue;
      }
      if (cur.status === "done") continue; // terminal
      if (inc.version > cur.version ||
          inc.status === "done") {
        Object.assign(cur, inc);
        changed = true;
      } else if (inc.status === "accepted" &&
          cur.status === "accepted" &&
          inc.acceptedBy && cur.acceptedBy &&
          inc.acceptedBy < cur.acceptedBy) {
        // simultaneous accepts: deterministic first-wins by name
        cur.acceptedBy = inc.acceptedBy;
        changed = true;
      }
    }
    if (changed) {
      this.dispatchQueue.sort((a, b) =>
        (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0) ||
        a.createdAt - b.createdAt);
      this.emitHud();
    }
  }
  private completeDispatch(id: string | undefined) {
    if (!id) return;
    const job = this.dispatchQueue.find((j) => j.id === id);
    if (!job || job.status === "done") return;
    job.status = "done";
    job.version += 1;
    this.events.onRadio?.(
      `Dispatch clear: ${job.trailerNum} ${job.fromLabel} → ${job.toLabel} done ✓`);
    // a pulled door needs a fresh empty spotted
    if (job.kind === "pull" && job.doorNum) {
      const van = this.yardTrailers.find((t) =>
        !t.coupled && t.spot.startsWith("Yard") &&
        t.id !== job.trailerId &&
        !this.trailerBusyForAi(t, "", true));
      this.enqueueDispatch({
        kind: "spot", trailerId: van?.id ?? -1,
        trailerNum: van?.num ?? "next empty",
        fromLabel: van?.spot ?? "Yard",
        toLabel: `Door ${job.doorNum}`, doorNum: job.doorNum,
        full: false, weightLb: van?.weightLb ?? 12500,
      });
    }
    this.emitHud();
  }
  /** AI Walt works the queue when no human hostler is on.
   *  No hookup maneuvers (David: they clearly can't) — the job
   *  runs on a timer while he drives his north-apron loop, and
   *  the trailer is spotted/pulled when it completes below. The
   *  old scripted maneuver lerped in straight lines, flying
   *  through the building and behind the docked trailers. */
  /** A human has this trailer: coupled to their semi, on their
   * job list, accepted by them on dispatch, or they (or a remote
   * teammate) are physically on/in/beside it — working the door,
   * backing under it, doing the procedure. AI never takes it
   * (David: an AI took his trailer and teleported him). */
  private playerClaimsTrailer(t: YardTrailer): boolean {
    if (this.hostler.coupled === t) return true;
    if (this.hostlerJobs.slice(this.hostler.jobIdx)
      .some((j) => j.trailer === t.id)) return true;
    if (this.dispatchQueue.some((j) =>
      j.trailerId === t.id && j.status === "accepted" &&
      j.acceptedBy && !j.acceptedBy.includes("(AI)"))) return true;
    const c = Math.cos(t.heading), sn = Math.sin(t.heading);
    const near = (x: number, z: number) => {
      const dx = x - t.x, dz = z - t.z;
      const lx = dx * c - dz * sn;
      const lz = dx * sn + dz * c;
      return Math.abs(lx) < 3.4 && Math.abs(lz) < t.halfLen + 3.2;
    };
    const spot = this.playerSpot();
    if (near(spot.x, spot.z)) return true;
    // coupled semi's trailer body counts too (playerSpot is cab)
    if (this.hostler.coupled &&
        near(this.hostler.coupled.x, this.hostler.coupled.z)) {
      return true;
    }
    for (const r of this.remotes.values()) {
      if (near(r.target.x, r.target.z)) return true;
    }
    return false;
  }
  /** Trailer is spoken for — by a human, Walt's current job, a
   * road driver, or another dispatch job. AI picks something
   * else; two drivers never work the same trailer. */
  private trailerBusyForAi(
    t: YardTrailer, exceptJobId = "", blockQueued = false,
  ): boolean {
    if (t.coupled) return true; // hooked to somebody already
    if (this.playerClaimsTrailer(t)) return true;
    if (this.traffic.some((tr) => tr.active && tr.trailer === t)) {
      return true;
    }
    return this.dispatchQueue.some((j) =>
      j.id !== exceptJobId && j.trailerId === t.id &&
      (j.status === "accepted" ||
        (blockQueued && j.status === "queued")));
  }
  private updateAiDispatch(dt: number) {
    if (!this.aiHostlerOn || this.gameMode === "hostler") return;
    if (!this.aiDispatch) {
      const job = this.dispatchQueue.find((j) =>
        j.status === "queued" &&
        (j.trailerId < 0 || !this.yardTrailers[j.trailerId] ||
          !this.trailerBusyForAi(
            this.yardTrailers[j.trailerId]!, j.id)));
      if (!job) return;
      job.status = "accepted";
      job.acceptedBy = "Walt (AI)";
      job.version += 1;
      this.aiDispatch = {
        id: job.id, t: 0,
        dur: Math.max(18, 12 + job.weightLb / 3000),
      };
      this.events.onRadio?.(
        `Walt (AI hostler) accepted ${job.trailerNum}: ${job.fromLabel} → ${job.toLabel} (${job.full ? "FULL" : "EMPTY"} ${job.weightLb.toLocaleString()} lb)`);
      this.emitHud();
      return;
    }
    this.aiDispatch.t += dt;
    if (this.aiDispatch.t < this.aiDispatch.dur) return;
    const job = this.dispatchQueue.find(
      (j) => j.id === this.aiDispatch?.id);
    this.aiDispatch = null;
    if (!job) return;
    const van = job.trailerId >= 0
      ? this.yardTrailers[job.trailerId] : undefined;
    if (van && this.trailerBusyForAi(van, job.id)) {
      // a human claimed it while Walt was "working" — hand the
      // job back untouched instead of teleporting their trailer
      job.status = "queued";
      job.acceptedBy = "";
      job.version += 1;
      this.events.onRadio?.(
        `Walt (AI hostler): leaving ${job.trailerNum} — you're on it`);
      this.emitHud();
      return;
    }
    if (job.kind === "pull") {
      if (van) {
        const s = this.emptyYardSpot();
        van.x = SITE.northRowX[s] ?? 35;
        van.z = SITE.northRowZ;
        van.heading = Math.PI;
        van.spot = `Yard N${s + 1}`;
        van.group.position.set(van.x, RAMP.yardY, van.z);
        van.group.rotation.y = van.heading;
        van.group.visible = true;
      }
      if (job.doorNum) {
        this.doorFill.set(job.doorNum, "empty");
        this.doorTrailer.delete(job.doorNum);
        this.refreshDoorFillVisual(job.doorNum);
        this.emitDoor(job.doorNum, "waiting on hostler — no trailer");
      }
    } else if (job.doorNum) {
      const def = DOORS.find((d) => d.num === job.doorNum);
      if (van && def) {
        van.x = def.x;
        van.z = HALL.south + 0.34 + van.halfLen;
        van.heading = Math.PI;
        van.spot = `Door ${job.doorNum}`;
        van.group.position.set(van.x, RAMP.yardY, van.z);
        van.group.rotation.y = van.heading;
        this.doorTrailer.set(job.doorNum, van.id);
      }
      this.doorFill.set(job.doorNum, "filled");
      this.doorLoads.set(job.doorNum, 0);
      this.refreshDoorFillVisual(job.doorNum);
      this.emitDoor(job.doorNum, "spotted — ready to work");
      this.showToast(
        `Door ${job.doorNum} has a fresh empty ✓ — back to loading.`, false);
    }
    this.completeDispatch(job.id);
  }

  /** Hostler client: make sure every empty/full crew door has a
   * job in the queue (fill it / pull it), ahead of dispatch work. */
  private ensureDoorJobs() {
    if (!this.partyHostler || this.gameMode !== "hostler") return;
    const h = this.hostler;
    const insertAt = h.coupled ? h.jobIdx + 1 : h.jobIdx;
    const committed = new Set(
      this.hostlerJobs.slice(h.jobIdx).map((j) => j.trailer));
    if (h.coupled) committed.add(h.coupled.id);
    for (const num of this.partyHumanDoors) {
      const fill = this.doorFill.get(num) ?? "filled";
      const def = DOORS.find((d) => d.num === num);
      if (!def || fill === "filled") continue;
      const queued = this.hostlerJobs.slice(h.jobIdx).some(
        (j) => j.toLabel === `Door ${num}` ||
          (fill === "full" &&
            j.trailer === this.doorTrailer.get(num)));
      if (queued) continue;
      if (fill === "full") {
        const tid = this.doorTrailer.get(num);
        if (tid === undefined) continue;
        const s = this.emptyYardSpot();
        const van = this.yardTrailers[tid];
        const dq = this.enqueueDispatch({
          kind: "pull", trailerId: tid,
          trailerNum: van?.num ?? `Door ${num} van`,
          fromLabel: `Door ${num}`, toLabel: `Yard N${s + 1}`,
          doorNum: num, full: van?.loadState === "FULL",
          weightLb: van?.weightLb ?? 24000,
        });
        this.hostlerJobs.splice(insertAt, 0, {
          trailer: tid, toLabel: `Yard N${s + 1}`,
          x: SITE.northRowX[s] ?? 35, z: SITE.northRowZ,
          heading: Math.PI, kind: "pull", dispatchId: dq.id,
        });
        committed.add(tid);
      } else {
        const van = this.yardTrailers.find((t) =>
          !committed.has(t.id) && !t.coupled &&
          t.spot.startsWith("Yard"));
        if (!van) continue; // road semi will drop one back
        const dq = this.enqueueDispatch({
          kind: "spot", trailerId: van.id, trailerNum: van.num,
          fromLabel: van.spot, toLabel: `Door ${num}`, doorNum: num,
          full: false, weightLb: van.weightLb,
        });
        this.hostlerJobs.splice(insertAt, 0, {
          trailer: van.id, toLabel: `Door ${num}`,
          x: def.x, z: HALL.south + 0.34 + van.halfLen, heading: Math.PI,
          kind: "spot", dispatchId: dq.id,
        });
        committed.add(van.id);
      }
    }
  }
  /** A load landed on a crew door: 4 loads fills the van, then the
   * hostler has to pull it and spot a fresh one (party mode). */
  private countDoorLoad(dest: number) {
    if (!this.partyHostler || !this.partyHumanDoors.includes(dest)) {
      return;
    }
    if ((this.doorFill.get(dest) ?? "filled") !== "filled") return;
    const n = (this.doorLoads.get(dest) ?? 0) + 1;
    this.doorLoads.set(dest, n);
    if (n >= 4) {
      this.showToast(
        `Door ${dest} is FULL — chucked to dispatch. Stage freight in the drop-off box`,
        false);
      this.chuckTrailer(dest, true);
    }
  }
  private trafficOwner(): boolean {
    return this.gameMode === "hostler" ||
      (this.syncAuthority && !this.partyHostler);
  }
  private setupTraffic() {
    for (let i = 0; i < 2; i++) {
      const rig = buildHostler(
        characterLook(i === 0 ? "ray" : "tom", i + 1),
        i === 0 ? "RAY (ROAD)" : "TOM (ROAD)");
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.traffic.push({
        rig, active: false, kind: "pickup", phase: "idle",
        x: -52, z: 108, heading: 0, speed: 0, trailer: null,
        spotIdx: 5, pauseT: 0, honkCd: 0, reverse: false,
        backDist: 0, mirrorT: 0,
        stuckT: 0, stuckX: 0, stuckZ: 0, phaseT: 0,
      });
    }
  }
  /** Spawn a road semi event: hook a yard van and leave, or drop
   * a van back into an empty spot. Never takes the hostler's
   * current job van or a van committed to a crew door. */
  private spawnTraffic() {
    const tr = this.traffic.find((t) => !t.active);
    if (!tr) return;
    const offsite = this.yardTrailers.filter(
      (t) => t.spot === "offsite");
    const job = this.hostlerJobs[this.hostler.jobIdx];
    const committed = new Set(
      this.hostlerJobs.slice(this.hostler.jobIdx)
        .map((j) => j.trailer));
    const takeable = this.yardTrailers.filter((t) =>
      t.spot.startsWith("Yard") && !t.coupled &&
      t.id !== job?.trailer &&
      !(this.partyHostler && committed.has(t.id)) &&
      !this.trailerBusyForAi(t, "", true));
    // drop one back if any are out; else hook one if the yard has
    // spares (always leave the hostler something to work with)
    if (offsite.length > 0 && (takeable.length <= 2 || rnd() < 0.7)) {
      tr.kind = "drop";
      tr.trailer = offsite[0] ?? null;
      tr.spotIdx = this.emptyYardSpot();
    } else if (takeable.length > 0) {
      tr.kind = "pickup";
      tr.trailer = takeable[Math.floor(rnd() * takeable.length)] ?? null;
      tr.spotIdx = tr.trailer
        ? Number(tr.trailer.spot.replace("Yard N", "")) - 1 : 5;
    } else {
      return;
    }
    if (!tr.trailer) return;
    tr.active = true;
    tr.phase = "enter";
    tr.x = -52;
    tr.z = 110;
    tr.heading = 0; // forward -Z: north, in the gate
    tr.speed = 0;
    tr.reverse = false;
    tr.pauseT = 0;
    tr.rig.group.visible = true;
    if (tr.kind === "drop") {
      const t = tr.trailer;
      t.coupled = true;
      t.gearDown = false;
      t.chocked = false;
      t.spot = "coupled";
      t.group.visible = true;
      this.syncTrailerVisual(t);
    }
    this.showToast(
      tr.kind === "pickup"
        ? `Road driver rolling in — he's hooking ${tr.trailer.num} in ${tr.trailer.spot}. Yard's busy, hostler`
        : `Road driver rolling in with ${tr.trailer.num} — dropping it in Yard N${tr.spotIdx + 1}`,
      false);
    this.events.onRadio?.(
      tr.kind === "pickup"
        ? `Gate: road driver in, hooking ${tr.trailer.num}`
        : `Gate: road driver in with ${tr.trailer.num} for Yard N${tr.spotIdx + 1}`);
  }
  private trafficDrive(
    tr: (typeof this.traffic)[number], dt: number,
    tx: number, tz: number, maxSpeed: number,
    arriveR = 2.6,
  ): boolean {
    const dx = tx - tr.x;
    const dz = tz - tr.z;
    const dist = Math.hypot(dx, dz);
    if (dist < arriveR) return true;
    const targetHeading = Math.atan2(-dx, -dz);
    let dh = targetHeading - tr.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    // avoidance + yield (David: they get in your way — they should
    // yield for you and avoid you): the player gets a wide bubble
    // and a full stop; static vans get steered around at a creep.
    // Steering only happens while rolling — a stopped truck must
    // never rotate in place like a turret (the spinning-in-circles
    // bug: avoidance + pursuit both turned the heading at 0 speed).
    let cap = maxSpeed;
    let steerBias = 0;
    let yielding = false;
    {
      const fx = -Math.sin(tr.heading);
      const fz = -Math.cos(tr.heading);
      const rx = Math.cos(tr.heading);
      const rz = -Math.sin(tr.heading);
      const obstacles: Array<{ x: number; z: number; player?: boolean }> = [];
      for (const van of this.yardTrailers) {
        if (van === tr.trailer || van.spot === "offsite") continue;
        for (const off of [-5.5, 0, 5.5]) {
          obstacles.push({
            x: van.x - Math.sin(van.heading) * off,
            z: van.z - Math.cos(van.heading) * off,
          });
        }
      }
      const priOf = (p: string) =>
        ["hook", "drop", "backIn", "backUnder", "pullOut", "pullUp", "align"].includes(p) ? 2 : 1;
      for (const other of this.traffic) {
        if (other !== tr && other.active &&
            priOf(other.phase) >= priOf(tr.phase)) {
          // equal/higher priority: he finishes, I yield. Lower
          // priority than me: he yields, I keep rolling.
          obstacles.push({ x: other.x, z: other.z });
        }
      }
      // the AI hostler yields too
      if (this.aiHostlerOn) {
        obstacles.push({
          x: this.aiHostlerState.x, z: this.aiHostlerState.z,
        });
      }
      const spot = this.playerSpot();
      obstacles.push({ x: spot.x, z: spot.z, player: true });
      if (this.gameMode === "hostler" && this.hostler.coupled) {
        const hv = this.hostler.coupled;
        for (const off of [-5.5, 0, 5.5]) {
          obstacles.push({
            x: hv.x - Math.sin(hv.heading) * off,
            z: hv.z - Math.cos(hv.heading) * off, player: true,
          });
        }
      }
      for (const o of obstacles) {
        const ox = o.x - tr.x;
        const oz = o.z - tr.z;
        const ahead = ox * fx + oz * fz;
        const lat = ox * rx + oz * rz;
        const range = o.player ? 16 : 15;
        if (ahead < 0.5 || ahead > range ||
            Math.abs(lat) > (o.player ? 4.6 : 3.6)) continue;
        const urgency = (range - ahead) / range;
        steerBias += Math.sign(lat || 1) * urgency * 0.5;
        if (o.player) {
          // full yield: stop well short, wait for you to clear
          cap = Math.min(cap,
            ahead < 11 ? 0 : ahead < 13.5 ? 0.9 : 2);
          if (ahead < 11) yielding = true;
          if (ahead < 12) {
            tr.honkCd -= dt;
            if (tr.honkCd <= 0) {
              tr.honkCd = 5;
              this.audio.airHorn();
              this.showToast(
                "Road driver yielding — he's waiting on you", false);
            }
          }
        } else {
          // stop well short and wait for him to clear, don't
          // nose into him (David: AI drivers hitting each other)
          cap = Math.min(cap,
            ahead < 8 ? 0 : ahead < 11 ? 0.9 : 2.2);
          if (ahead < 8) yielding = true;
        }
      }
      // player anywhere close (side/behind): just stop and wait
      const pd = Math.hypot(spot.x - tr.x, spot.z - tr.z);
      if (pd < 6) {
        cap = 0;
        yielding = true;
      }
    }
    // speed: slow for the target, slow for big heading error, and
    // never faster than the turn radius can actually make the
    // corner (pure pursuit at speed orbits the waypoint forever)
    let want = Math.min(cap, Math.max(0.9, dist * 0.5));
    want *= THREE.MathUtils.clamp(1 - Math.abs(dh) / 1.4, 0.3, 1);
    if (yielding) want = 0;
    tr.speed += THREE.MathUtils.clamp(
      want - tr.speed, -dt * 3.2, dt * 1.5);
    if (tr.speed < 0.02 && want === 0) tr.speed = 0;
    // steer only while rolling (plus a whisper to get rolling
    // toward the target when starting from a stop, unblocked)
    const rollK = THREE.MathUtils.clamp(
      Math.max(tr.speed, want > 0 ? 0.55 : 0) / 2.4, 0, 1);
    const steer = THREE.MathUtils.clamp(
      dh + steerBias, -1, 1) * 0.5 * rollK;
    tr.heading += steer * dt;
    tr.x += -Math.sin(tr.heading) * tr.speed * dt;
    tr.z += -Math.cos(tr.heading) * tr.speed * dt;
    // hard keep-out: road drivers route around the east end and
    // never through the building or behind the docked trailers,
    // whatever avoidance steering does. Push out to the nearest
    // face of the building + docked-trailer footprint.
    if (tr.x > BUILDING.west - 2 && tr.x < BUILDING.east + 2 &&
        tr.z > HALL.north - 18 && tr.z < HALL.south + 18) {
      const pushW = tr.x - (BUILDING.west - 2);
      const pushE = (BUILDING.east + 2) - tr.x;
      const pushN = tr.z - (HALL.north - 18);
      const pushS = (HALL.south + 18) - tr.z;
      const m = Math.min(pushW, pushE, pushN, pushS);
      if (m === pushE) tr.x = BUILDING.east + 2;
      else if (m === pushW) tr.x = BUILDING.west - 2;
      else if (m === pushN) tr.z = HALL.north - 18;
      else tr.z = HALL.south + 18;
    }
    return false;
  }
  private trafficTrailerFollow(tr: (typeof this.traffic)[number]) {
    const t = tr.trailer;
    if (!t || !t.coupled) return;
    const fw = {
      x: tr.x + Math.sin(tr.heading) * SEMI.fifthWheelZ,
      z: tr.z + Math.cos(tr.heading) * SEMI.fifthWheelZ,
    };
    const axle = this.trailerPoint(t, 0, t.axle);
    const dx = fw.x - axle.x;
    const dz = fw.z - axle.z;
    const dist = Math.max(0.001, Math.hypot(dx, dz));
    const ux = dx / dist;
    const uz = dz / dist;
    const span = t.kingpin + t.axle;
    const newAxle = { x: fw.x - ux * span, z: fw.z - uz * span };
    const travel = (newAxle.x - axle.x) * -Math.sin(t.heading) +
      (newAxle.z - axle.z) * -Math.cos(t.heading);
    for (const w of t.wheels) w.rotation.x -= travel / 0.51;
    t.heading = Math.atan2(-ux, -uz);
    t.x = newAxle.x + ux * t.axle;
    t.z = newAxle.z + uz * t.axle;
    t.group.position.set(t.x, RAMP.yardY + 0.06, t.z);
    t.group.rotation.y = t.heading;
  }
  /** Mirror-check pauses while backing: stop every ~5m, look, go. */
  private trafficMirrorPause(
    tr: (typeof this.traffic)[number], dt: number,
  ): boolean {
    if (tr.mirrorT > 0) {
      tr.mirrorT -= dt;
      tr.speed = 0;
      return true;
    }
    if (tr.backDist > 5) {
      tr.backDist = 0;
      tr.mirrorT = 0.85;
      tr.speed = 0;
      return true;
    }
    return false;
  }
  /** Never back over the player: stop + honk if they're behind. */
  private trafficBackBlocked(
    tr: (typeof this.traffic)[number], dt: number,
  ): boolean {
    const px = this.gameMode === "hostler" ? this.hostler.x
      : this.mode === "foot" ? this.footPos.x : this.pos.x;
    const pz = this.gameMode === "hostler" ? this.hostler.z
      : this.mode === "foot" ? this.footPos.z : this.pos.z;
    const rearX = tr.trailer && tr.trailer.coupled
      ? tr.trailer.x - Math.sin(tr.trailer.heading) * tr.trailer.halfLen
      : tr.x - Math.sin(tr.heading) * 4;
    const rearZ = tr.trailer && tr.trailer.coupled
      ? tr.trailer.z - Math.cos(tr.trailer.heading) * tr.trailer.halfLen
      : tr.z - Math.cos(tr.heading) * 4;
    if (Math.hypot(px - rearX, pz - rearZ) < 7 ||
        Math.hypot(px - tr.x, pz - tr.z) < 5.5) {
      tr.speed = 0;
      tr.honkCd -= dt;
      if (tr.honkCd <= 0) {
        tr.honkCd = 4;
        this.audio.airHorn();
        this.showToast(
          "Road driver stopped backing — you're behind his trailer",
          false);
      }
      return true;
    }
    return false;
  }
  private updateTraffic(dt: number) {
    if (!this.running || !this.trafficOwner()) return;
    this.trafficT -= dt;
    if (this.trafficT <= 0) {
      this.trafficT = 55 + rnd() * 45;
      this.spawnTraffic();
    }
    for (const tr of this.traffic) {
      if (!tr.active) continue;
      if (tr.kind === "pickup" && tr.trailer &&
          !tr.trailer.coupled &&
          !["exitEast", "exitSouth", "exitWest", "gate"]
            .includes(tr.phase) &&
          this.playerClaimsTrailer(tr.trailer)) {
        this.events.onRadio?.(
          `Road driver: leaving ${tr.trailer.num} — hostler's on it`);
        tr.trailer = null;
        tr.reverse = false;
        tr.speed = 0;
        tr.phase = "exitEast";
      }
      const spotX = SITE.northRowX[tr.spotIdx] ?? 35;
      // stuck watchdog: if a driving phase makes no progress for
      // 7s (blocked, orbiting, wedged), reset to the aisle setup
      // and try again properly instead of spinning forever.
      // Yielding to the player doesn't count as stuck.
      {
        const driving = !["goal", "hook", "drop", "idle"]
          .includes(tr.phase);
        const spot = this.playerSpot();
        const playerNear =
          Math.hypot(spot.x - tr.x, spot.z - tr.z) < 15;
        if (driving && !playerNear) {
          tr.stuckT += dt;
          if (tr.stuckT > 7) {
            const moved = Math.hypot(
              tr.x - tr.stuckX, tr.z - tr.stuckZ);
            tr.stuckT = 0;
            tr.stuckX = tr.x;
            tr.stuckZ = tr.z;
            if (moved < 2.5) {
              tr.phase = tr.phase.startsWith("exit") ||
                  tr.phase === "gate" || tr.phase === "pullOut"
                ? "exitEast" : "aisle";
              tr.reverse = false;
              tr.speed = 0;
              this.showToast(
                "Road driver reset his setup — coming around again",
                false);
            }
          }
        } else {
          tr.stuckT = 0;
          tr.stuckX = tr.x;
          tr.stuckZ = tr.z;
        }
      }
      const t = tr.trailer;
      switch (tr.phase) {
        case "enter": // gate -> south apron -> east end -> north aisle
          if (this.trafficDrive(tr, dt, -52, 66, 5.5)) tr.phase = "east";
          break;
        case "east":
          if (this.trafficDrive(tr, dt, 88, 66, 6.5)) tr.phase = "north";
          break;
        case "north":
          if (this.trafficDrive(tr, dt, 88, -56, 6)) tr.phase = "aisle";
          break;
        case "aisle":
          // proper setup: pull FORWARD past the spot first
          if (this.trafficDrive(tr, dt, spotX + 17, -57, 5)) {
            tr.phase = "align";
          }
          break;
        case "align": { // swing square, nose south, in front of the spot
          if (this.trafficDrive(tr, dt, spotX, -61, 2.4, 1.7)) {
            tr.phase = "goal";
            tr.pauseT = 1.7; // G.O.A.L. — get out and look
            tr.speed = 0;
            this.showToast(
              "Road driver stopped to G.O.A.L. before backing — proper technique",
              false);
          }
          break;
        }
        case "goal": {
          let dh = Math.PI - tr.heading;
          while (dh > Math.PI) dh -= Math.PI * 2;
          while (dh < -Math.PI) dh += Math.PI * 2;
          tr.heading += THREE.MathUtils.clamp(dh, -dt * 0.5, dt * 0.5);
          tr.speed = 0;
          tr.pauseT -= dt;
          if (tr.pauseT <= 0 && Math.abs(dh) < 0.06) {
            tr.phase = tr.kind === "pickup" ? "backUnder" : "backIn";
            tr.reverse = true;
            tr.backDist = 0;
            tr.mirrorT = 0;
          }
          break;
        }
        case "pullUp": { // jackknifing: pull forward, straighten, retry
          if (this.trafficDrive(tr, dt, spotX, -54, 2.2)) {
            tr.phase = "goal";
            tr.pauseT = 1.1;
            tr.reverse = false;
          }
          break;
        }
        case "backUnder": { // reverse north under the kingpin, slow
          if (this.trafficBackBlocked(tr, dt)) break;
          if (this.trafficMirrorPause(tr, dt)) break;
          tr.speed = -1.05;
          tr.backDist += 1.05 * dt;
          // steer the fifth wheel onto the kingpin line: backing
          // north with nose south, heading past pi drifts the rig
          // WEST — so the correction sign is negative (it was
          // positive: every correction drove him further off line
          // until he jackknifed/spun instead of hooking up)
          const wantH = Math.PI - THREE.MathUtils.clamp(
            (spotX - tr.x) * 0.07, -0.16, 0.16);
          let dhU = wantH - tr.heading;
          while (dhU > Math.PI) dhU -= Math.PI * 2;
          while (dhU < -Math.PI) dhU += Math.PI * 2;
          tr.heading += THREE.MathUtils.clamp(dhU, -dt * 0.16, dt * 0.16);
          tr.z += -Math.cos(tr.heading) * tr.speed * dt;
          tr.x += -Math.sin(tr.heading) * tr.speed * dt;
          const kp = t ? this.trailerKingpin(t) : { x: spotX, z: -73.1 };
          const fwZ = tr.z + Math.cos(tr.heading) * SEMI.fifthWheelZ;
          const fwX = tr.x + Math.sin(tr.heading) * SEMI.fifthWheelZ;
          if (fwZ <= kp.z + 0.6 && Math.abs(fwX - kp.x) > 0.85) {
            // missed the kingpin line — pull up and set up again
            // instead of forcing it / spinning under the van
            tr.phase = "pullUp";
            tr.reverse = false;
            tr.speed = 0;
            // no toast (David: it just spams) — he resets quietly
            break;
          }
          if (fwZ <= kp.z + 0.1) {
            tr.speed = 0;
            tr.phase = "hook";
            tr.pauseT = 3.2; // gear cranks up, glad hands on
            if (t) {
              t.coupled = true;
              t.gearDown = false;
              t.gladHands = true;
              t.chocked = false;
              t.spot = "coupled";
              this.syncTrailerVisual(t);
              this.audio.lockClunk();
              this.audio.crank();
            }
          }
          break;
        }
        case "backIn": { // reverse the van in: slow, small corrections
          if (this.trafficBackBlocked(tr, dt)) break;
          if (t) {
            let art = t.heading - Math.PI;
            while (art > Math.PI) art -= Math.PI * 2;
            while (art < -Math.PI) art += Math.PI * 2;
            if (Math.abs(art) > 0.42) {
              tr.phase = "pullUp"; // too much angle — pull up, reset
              tr.reverse = false;
              this.showToast(
                "Road driver pulled up to straighten out — no jackknife today",
                false);
              break;
            }
          }
          if (this.trafficMirrorPause(tr, dt)) break;
          tr.speed = -1.05;
          tr.backDist += 1.05 * dt;
          if (t && Math.abs(t.x - spotX) > 2.4) {
            tr.phase = "pullUp"; // drifting off the spot — reset
            tr.reverse = false;
            break;
          }
          // steer the trailer toward the spot centre, gently
          // (negative sign, same backing geometry as backUnder)
          const wantH = Math.PI - THREE.MathUtils.clamp(
            (spotX - (t?.x ?? spotX)) * 0.045, -0.17, 0.17);
          let dh2 = wantH - tr.heading;
          while (dh2 > Math.PI) dh2 -= Math.PI * 2;
          while (dh2 < -Math.PI) dh2 += Math.PI * 2;
          tr.heading += THREE.MathUtils.clamp(dh2, -dt * 0.22, dt * 0.22);
          tr.z += -Math.cos(tr.heading) * tr.speed * dt;
          tr.x += -Math.sin(tr.heading) * tr.speed * dt;
          if (t && t.z <= SITE.northRowZ + 0.15) {
            tr.speed = 0;
            tr.phase = "drop";
            tr.pauseT = 3.2; // gear down, lines off, chocked
            t.x = spotX;
            t.z = SITE.northRowZ;
            t.heading = Math.PI;
            t.group.position.set(t.x, RAMP.yardY, t.z);
            t.group.rotation.y = Math.PI;
            t.gearDown = true;
            t.gladHands = false;
            t.chocked = true;
            this.syncTrailerVisual(t);
            this.audio.crank();
            this.audio.airBrake();
          }
          break;
        }
        case "hook":
        case "drop":
          tr.pauseT -= dt;
          if (tr.pauseT <= 0) {
            if (tr.phase === "drop" && t) {
              t.coupled = false;
              t.spot = `Yard N${tr.spotIdx + 1}`;
              this.showToast(
                `${t.num} dropped in Yard N${tr.spotIdx + 1} — fresh van in the yard`,
                false);
              this.ensureDoorJobs();
            }
            tr.reverse = false;
            tr.phase = "pullOut";
          }
          break;
        case "pullOut":
          if (this.trafficDrive(tr, dt, spotX, -56, 3.5)) {
            tr.phase = "exitEast";
          }
          break;
        case "exitEast":
          if (this.trafficDrive(tr, dt, 88, -56, 6)) tr.phase = "exitSouth";
          break;
        case "exitSouth":
          if (this.trafficDrive(tr, dt, 88, 66, 6.5)) tr.phase = "exitWest";
          break;
        case "exitWest":
          if (this.trafficDrive(tr, dt, -52, 66, 6.5)) tr.phase = "gate";
          break;
        case "gate":
          if (this.trafficDrive(tr, dt, -52, 112, 5.5) || tr.z > 104) {
            tr.active = false;
            tr.rig.group.visible = false;
            if (t && tr.kind === "pickup") {
              t.coupled = false;
              t.spot = "offsite";
              t.group.visible = false;
              this.showToast(
                `Road driver took ${t.num} offsite — dispatch will send another van in`,
                false);
            }
            tr.trailer = null;
          }
          break;
        default:
          tr.active = false;
          tr.rig.group.visible = false;
      }
      this.trafficTrailerFollow(tr);
      tr.rig.group.position.set(tr.x, RAMP.yardY, tr.z);
      tr.rig.group.rotation.y = tr.heading;
      const spin = (tr.speed * dt) / 0.51;
      for (const w of tr.rig.frontWheels) w.rotation.x -= spin;
      for (const w of tr.rig.rearWheels) w.rotation.x -= spin;
      const beaconMat = tr.rig.beacon.material as THREE.MeshStandardMaterial;
      beaconMat.emissive.setHex(0xff9500);
      beaconMat.emissiveIntensity = (this.elapsed % 1) < 0.5 ? 2.4 : 0.3;
    }
  }
  private updateRemoteTraffic(dt: number) {
    if (!this.remoteTraffic || this.trafficOwner()) return;
    const k = Math.min(1, dt * 8);
    this.remoteTraffic.forEach((rt, i) => {
      const tr = this.traffic[i];
      if (!tr) return;
      tr.active = rt.on === 1;
      tr.rig.group.visible = tr.active;
      if (!tr.active) return;
      tr.x += (rt.x - tr.x) * k;
      tr.z += (rt.z - tr.z) * k;
      let d = rt.h - tr.heading;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      tr.heading += d * k;
      tr.rig.group.position.set(tr.x, RAMP.yardY, tr.z);
      tr.rig.group.rotation.y = tr.heading;
    });
  }

  private emitHud() {
    const c = this.carrying;
    const avail = this.running && !this.action && this.gameMode !== "hostler"
      ? this.availableAction() : null;
    const hostlerOpts = this.running && this.gameMode === "hostler"
      ? this.hostlerOptions() : [];
    const hostlerAct = this.running && this.gameMode === "hostler" &&
        hostlerOpts.length === 0
      ? this.hostlerAction() : null;
    const nearStand = this.nearDockStand() && !avail && !this.action;
    const density = c
      ? c.weight / ((c.dimsIn[0] * c.dimsIn[1] * c.dimsIn[2]) / 1728)
      : 0;
    const freightClass = !c ? "" :
      density >= 35 ? "50" : density >= 22.5 ? "60" : density >= 15 ? "70" :
      density >= 10 ? "85" : density >= 7 ? "100" : density >= 5 ? "125" : "175";
    const eng = this.running && this.mode === "drive" && !c
      ? this.forkEngagement() : null;
    const slotH = DECK_SLOTS[this.deckSlotIdx] ?? TRAILER.deckY;
    const barsDoor = this.carryingBarsFor !== null
      ? DOORS.find((d) => d.num === this.carryingBarsFor) : undefined;
    const deckChoice = this.mode === "foot" && barsDoor &&
        (this.footPos.z - doorWallZ(barsDoor)) * doorDir(barsDoor) > -0.6
      ? {
          heightIn: Math.round(slotH * 39.37),
          zOff: this.nearestRail(this.footPos.z, barsDoor),
          warn: slotH < 1.25 ? "low — may crush floor freight"
            : slotH > 1.55 ? "high — deck freight may hit the roof" : "",
        }
      : null;
    this.events.onHud({
      running: this.running,
      ended: this.ended,
      timeLeft: Math.max(0, this.timeLeft),
      speedMph: Math.abs(this.speed) * 2.237,
      fancyLift: this.fancy,
      rcMode: this.rcMode,
      spectate: this.spectateId
        ? {
            name: this.remotes.get(this.spectateId)?.name ?? "",
            mode: this.remotes.get(this.spectateId)?.mode ?? "",
          }
        : null,
      flyers: [...this.remotes.values()].filter((r) =>
        ["drone", "heli", "bubble", "huey", "plane"].includes(r.mode),
      ).length,
      drone: {
        active: this.droneMode,
        altFt: Math.round(this.dronePos.y * 3.281),
        padName: this.dronePadName,
        fpv: this.droneFpv,
        aircraft: this.hotas.aircraft,
        acro: this.hotas.acro,
        collective: this.hotas.aircraft === "plane"
          ? this.planeThrottle : this.heliCollective,
        landed: this.hotas.aircraft === "plane"
          ? this.planeGrounded : this.heliGrounded,
        engineOn: this.heliEngineOn,
        gate: this.rcMode && this.droneMode
          ? `GATE ${this.rcGateIdx + 1}/${this.rcGates.length}` : "",
        speedMph: Math.hypot(this.droneVel.x, this.droneVel.z) * 2.237,
        vsiFpm: this.droneVel.y * 196.85,
        headingDeg: ((-THREE.MathUtils.radToDeg(this.droneYaw)) % 360 + 360) % 360,
        pitchDeg: this.hotas.aircraft === "quad" && !this.hotas.acro
          ? -THREE.MathUtils.radToDeg(this.dronePitch)
          : THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(
              new THREE.Vector3(0, 0, -1)
                .applyQuaternion(this.droneQuat).y, -1, 1))),
        rollDeg: this.hotas.aircraft === "quad" && !this.hotas.acro
          ? -THREE.MathUtils.radToDeg(this.droneRoll)
          : -THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(
              new THREE.Vector3(1, 0, 0)
                .applyQuaternion(this.droneQuat).y, -1, 1))),
        aglFt: Math.max(0, (this.dronePos.y -
          this.surfaceY(this.dronePos.x, this.dronePos.z) -
          this.groundOffset()) * 3.281),
        rotorPct: Math.round((isHeliKind(this.hotas.aircraft)
          ? this.heliRotor
          : this.hotas.aircraft === "plane" ? this.planeProp : 1) * 100),
        hover: isHeliKind(this.hotas.aircraft)
          ? heliParams(this.hotas.aircraft).hover : 0,
      },
      forkInches: Math.max(0, this.forkH * 39.37),
      sideShiftInches: this.sideShift * 39.37,
      character: this.hostlerName(),
      countdown: this.countdown,
      tiltDeg: THREE.MathUtils.radToDeg(this.tilt),
      carrying: c
        ? {
            kind: c.kind,
            weight: c.weight,
            scanned: c.scanned,
            dest: c.dest,
            deck: c.deck,
            overweight: c.overweight,
            dims: `${c.dimsIn[0]}×${c.dimsIn[1]}×${c.dimsIn[2]} in`,
            freightClass,
            hazmat: c.hazmat
              ? `${c.hazmat.un} · Class ${c.hazmat.cls} ${c.hazmat.name}${c.leaking ? " · LEAKING" : ""}`
              : "",
          }
        : null,
      dest: (() => {
        if (!c || !c.scanned || this.gameMode !== "dock") return null;
        const tgt = this.objectiveInfo().target;
        if (!tgt) return null;
        const dx = tgt.x - this.pos.x;
        const dz = tgt.z - this.pos.z;
        const distM = Math.hypot(dx, dz);
        const worldAng = Math.atan2(-dx, -dz);
        let rel = worldAng - this.heading;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        return {
          label: c.dest === 99 ? "WILL CALL · CUSTOMER" : `DOOR ${c.dest}`,
          distM: Math.round(distM),
          bearingDeg: Math.round(THREE.MathUtils.radToDeg(rel)),
        };
      })(),
      objective: this.countdown > 0
        ? `Crew at the wall — shift starts in ${Math.ceil(this.countdown)}… get on ${this.gameMode === "hostler" ? "in the semi" : "your lift"} [${this.binds.mount.toUpperCase()}]`
        : this.gameMode === "hostler"
          ? this.hostlerObjective()
          : this.objectiveInfo().text,
      safety: this.safety,
      violations: this.violations,
      damage: this.damage,
      myLoads: this.myLoads,
      unloaded: this.unloaded,
      sorted: this.sorted,
      supHits: this.supState.hits,
      deckChoice,
      hazmatSecured: this.hazmatSecured,
      jonOutfit: this.jonState.outfit,
      jonBanner: this.jonState.banner,
      inboundLeft: this.pallets.filter(
        (q) => q.fromInbound !== null &&
          (q.state === "staging" || q.state === "resting"),
      ).length,
      seatbelt: this.seatbelt,
      camera: this.autoFpActive ? "Operator (auto)"
        : this.gameMode === "hostler"
          ? (["Semi chase", "Yard high", "Cab", "Terminal", "Bird's-eye"][this.cameraMode] ?? "Semi chase")
          : (["Chase", "Dock view", "Operator", "Terminal", "Bird's-eye", "Three-quarter"][this.cameraMode] ?? "Chase"),
      actionLabel: hostlerAct
        ? hostlerAct.label
        : this.action
        ? this.action.kind === "lock"
          ? "Engaging dock lock + chocks…"
          : this.action.kind === "bars"
            ? "Installing decking bars…"
            : this.action.kind === "board"
              ? "Laying the deck board…"
              : this.action.kind === "strap"
                ? "Strapping hazmat to the rails…"
                : this.action.kind === "unstrap"
                  ? "Unstrapping hazmat…"
                  : this.action.kind === "pickStrap"
                    ? "Grabbing ratchet straps…"
                    : this.action.kind === "pickBars"
                      ? "Grabbing decking bars…"
                : this.action.kind === "removeBoard"
                  ? "Stripping the deck board…"
                  : this.action.kind === "removeBars"
                    ? "Pulling the decking bars…"
                    : "Picking up deck board…"
        : avail
          ? avail.kind === "lock"
            ? `Engage dock lock — Door ${avail.door.def.num}`
            : avail.kind === "bars"
              ? deckChoice
                ? `Clip bar into rails ${deckChoice.zOff.toFixed(1)}m in at ${deckChoice.heightIn}″ (${this.binds.liftUp.toUpperCase()}/${this.binds.liftDown.toUpperCase()} = height)`
                : `Clip bar into the rails — Door ${avail.door.def.num}`
              : avail.kind === "board"
                ? `Lay deck board on the bars — Door ${avail.door.def.num}`
                : avail.kind === "strap"
                  ? "Strap hazmat to the rails + tension"
                  : avail.kind === "unstrap"
                    ? "Unstrap the inbound hazmat"
                    : avail.kind === "pickStrap"
                      ? `Grab ratchet straps — Door ${avail.door.def.num}`
                      : avail.kind === "pickBars"
                        ? `Grab decking bars from the rack — Door ${avail.door.def.num}`
                  : avail.kind === "removeBoard"
                    ? `Strip the deck board — Door ${avail.door.def.num} inbound`
                    : avail.kind === "removeBars"
                      ? `Pull the decking bars — Door ${avail.door.def.num} inbound`
                      : `Pick up a deck board — Door ${avail.door.def.num}`
          : nearStand
            ? `📻 Change radio station — now ${this.radioLabel()}`
            : null,
      hostlerOptions: hostlerOpts.map(
        ({ id, key, label, sub, done, next }) =>
          ({ id, key, label, sub, done, next })),
      actionProgress: this.action ? this.action.t / this.action.dur : 0,
      prompt: this.gameMode === "hostler"
        ? hostlerAct
          ? { key: "SPACE", text: hostlerAct.label }
          : this.running && !this.hostler.onFoot &&
              Math.abs(this.hostler.speed) < 0.15
            ? { key: this.binds.mount.toUpperCase(), text: "Get out of the cab" }
            : this.running && this.hostler.onFoot
              ? { key: this.binds.mount.toUpperCase(), text: "Back in the cab" }
              : null
        : this.action
        ? null
        : avail
          ? { key: "SPACE", text: "Interact" }
          : nearStand
            ? {
                key: "SPACE",
                text: `Dock radio: ${this.radioLabel()} — change station`,
              }
          : this.running && this.mode === "drive" && Math.abs(this.speed) < 0.15 &&
              !this.carrying && this.forkH <= 0.18
            ? { key: this.binds.mount.toUpperCase(), text: "Get off the lift" }
            : this.running && this.mode === "foot" &&
                Math.hypot(this.footPos.x - this.pos.x, this.footPos.z - this.pos.z) < 2.6 &&
                this.carryingBoardFor === null && this.carryingBarsFor === null
              ? { key: this.binds.mount.toUpperCase(), text: "Get back on the lift" }
              : this.running && this.mode === "foot" && this.carryingBarsFor !== null
                ? {
                    key: `${this.binds.liftUp.toUpperCase()}/${this.binds.liftDown.toUpperCase()}`,
                    text: "Choose deck bar height",
                  }
                : null,
      chantelle: this.chantelleState.label,
      bryant: this.bryantState.label,
      radio: {
        station: this.radioStation,
        label: this.radioLabel(),
        playing: this.radioPlaying,
        nearStand: this.nearDockStand(),
      },
      bark: this.barkText,
      toast: this.toast,
      tipRisk: this.tipRisk,
      score: this.score,
      mode: this.mode,
      carryingBoard: this.carryingBoardFor !== null,
      engagement: eng && eng.depth > -0.55
        ? {
            depth: Math.min(1, Math.max(0, eng.depthFrac)),
            offset: eng.lat,
            quality: eng.blocked ? "flip" : eng.quality,
            blocked: eng.blocked,
          }
        : null,
      loadTilt: c ? Math.abs(c.support.lean) * (1 + this.loadShift) : 0,
      customerWaiting: this.customer?.state === "waiting",
      gameMode: this.gameMode,
      hostler: this.gameMode === "hostler"
        ? {
            moves: this.hostler.moves,
            pullUps: this.hostler.pullUps,
            square: this.hostler.square,
            damage: this.hostler.damage,
            jobLabel: this.hostlerJobLabel(),
            nextLabel: this.hostlerNextLabel(),
            step: this.hostlerStep(),
            gear: this.hostler.gear < 0 ? "R"
              : this.hostler.gear === 0 ? "N" : `${this.hostler.gear}`,
            rpm: this.hostler.rpm,
            mph: Math.round(Math.abs(this.hostler.speed) * 2.237),
            coupled: this.hostler.coupled?.num ?? "",
          }
        : null,
      doors: this.doorBoard(),
      myDoor: this.myDoor,
      yard: this.yardBoard(),
      dispatch: this.dispatchQueue
        .filter((j) => j.status !== "done").slice(0, 10)
        .map((j) => ({ ...j })),
      osha: this.osha,
      perf: {
        fps: this.fpsDisplay,
        drawCalls: this.lastDrawCalls,
        tris: this.lastTris,
        quality: this.qualityLabel,
      },
      stats: { ...this.stats, hostlerMoves: this.hostler.moves },
    });
  }
}
