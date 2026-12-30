// The cross-dock terminal: dock doors + backed-in dry vans on the north
// wall, staging lanes on the south, DWS scanner mid-floor, racking,
// office, safety signage — the standard LTL freight center layout.
import * as THREE from "three";
import {
  MAT, armholeTrim, ball, boltRow, box, buildBoot, buildHand, buildHead,
  canvasTex, contactShadow,
  curvedChestPanel, cyl, ellipticalBand, glowSprite,
  hash01, hose, isLowDetail, mat,
  buildGirth, isHeavyBuild, mergeStaticMeshes, rbox, rodBetween, rr, rnd, pick, shirtTorso,
  signTexture, vestShell,
  woodMaterial, type CharacterLook
} from "./builders";

export const HALL = { halfW: 42, north: -26, south: 26, height: 9 };
/** The WHOLE building (David: use all of it): one long hall from the
 *  west wall to the east end wall — the old east "extension" shell
 *  is open interior now, same floor/roof/doors, no wall at x=42. */
export const BUILDING = { west: -42, east: 70, north: -26, south: 26, height: 9 };
// Sized so the dock lift works inside with real headroom: mast top
// (~3.35m) and a load raised to deck height clear the roof and header.
export const TRAILER = { width: 3.1, height: 3.6, depth: 16, deckY: 1.55 };
// E-track rail pairs down both walls (metres in from the rear opening)
// and the height slots decking bars clip into.
export const RAIL_ZOFF = [1.6, 3.4, 5.2, 7.0, 8.8, 10.6, 12.4, 14.2];
export const DECK_SLOTS = [0.95, 1.25, 1.55, 1.85];

export interface DoorDef {
  x: number; num: number; open: boolean;
  side: "north" | "south";
}
// Cross-dock layout (David): INBOUND on the north 20s side, OUTBOUND
// loading into the OTHER side's doors — south 40s. Five playable
// outbound doors (41/43/45/47/49, Door 45 centre) so every dock
// player — human or AI — gets their OWN door + drop-off area in
// front of it; nobody shares or piles onto a teammate's door.
// Freight breaks north, crosses the dock, loads south.
export const DOORS: DoorDef[] = [
  { x: -30, num: 21, open: true, side: "north" },
  { x: -18, num: 22, open: true, side: "north" },
  { x: -6, num: 23, open: true, side: "north" },
  { x: 6, num: 24, open: true, side: "north" },
  { x: 18, num: 25, open: true, side: "north" },
  { x: 30, num: 26, open: true, side: "north" },
  { x: -24, num: 41, open: true, side: "south" },
  { x: -12, num: 43, open: true, side: "south" },
  { x: 0, num: 45, open: true, side: "south" },
  { x: 12, num: 47, open: true, side: "south" },
  { x: 24, num: 49, open: true, side: "south" },
];
/** Wall z for a door; outward direction (+1 south, -1 north). */
export const doorWallZ = (d: DoorDef) =>
  d.side === "south" ? HALL.south : HALL.north;
export const doorDir = (d: DoorDef) => (d.side === "south" ? 1 : -1);
/** z of a point `out` metres into the trailer / `into` metres into
 *  the hall from the door wall. */
export const doorTrailerZ = (d: DoorDef, out: number) =>
  doorWallZ(d) + doorDir(d) * out;
export const doorHallZ = (d: DoorDef, into: number) =>
  doorWallZ(d) - doorDir(d) * into;
/** A player's own drop-off area: the painted staging box on the dock
 *  floor right in front of their outbound door, clear of the
 *  pedestrian walkway. Freight for that door gets set down here
 *  (e.g. while its owner builds the deck) instead of in the aisle. */
export const dropZoneFor = (d: DoorDef) => ({
  x: d.x, z: doorHallZ(d, 4.6), halfW: 2.3, halfD: 2.05,
});
export const TRAP_DOOR = 23;
export const INBOUND_DOORS = [21, 25]; // spotted loaded; unload + sort
export const SCANNER = { x: 0, z: 6 };
export const REWORK = { x: -36.5, z: 19 };
export const HAZMAT_PAD = { x: -36.5, z: -15 }; // spill containment pad, NW corner
export const PARK_SPOT = { x: 36.5, z: 19 };

// Drive-down ramp on the west wall to the customer will-call yard.
export const RAMP = { zMin: 6, zMax: 14, xTop: -42, xBot: -52, yardY: -1.15 };
export const YARD = { xMin: -67, xMax: -52, zMin: -3, zMax: 23 };
export const CUSTOMER_SPOT = { x: -56, z: 10 };
export const SAFE_ZONE = { x: -51.6, z: 17.2 };

// Whole terminal site, scaled for a semi + 53' van (~24m rig): deep
// aprons both long sides and wide turning room at both building ends.
// North wall z=-26 to fence -96 (yard row at -80 leaves a ~37m clear
// lane in front of the door trailers); south wall 26 to fence 84;
// building ends x=-42/70 to fences -92/122 (east row at x=108).
export const SITE = {
  fenceN: -96, fenceS: 84, fenceW: -92, fenceE: 122,
  northRowZ: -80,
  northRowX: [-40, -25, -10, 5, 20, 35],
  eastRowX: 108,
  eastRowZ: [-40, 0, 40],
};

// Manager Chantelle's center dock stand: raised control point mid-dock,
// marked pedestrian-safe, solid to trucks. She slips out to the ramp
// smoke spot on a regular cycle.
export const DOCK_STAND = { x: 0, z: -9, platformY: 0.18 };
export const CHANTELLE_HOME = { x: 0, z: -9.55 };
/** Boombox on a crate at the stand's east end — the positional
 *  source the live dock radio plays from. */
export const BOOMBOX_POS = { x: 1.38, y: 0.85, z: -9.92 };
export const SMOKE_SPOT = { x: -46.5, z: 4.6 };
export const CHANTELLE_PATH: Array<[number, number]> = [
  [0, -9.55], [1.9, -7.2], [-2.5, -4.5], [-9, -1], [-18, 1.5],
  [-27, 3.5], [-35, 5.2], [-40.5, 6.9], [-44.5, 6.9], [-46.5, 4.6],
];

/**
 * Floor height at a point: dock level inside, the ramp slope between the
 * west wall and the yard, yard level everywhere else outside. Beside the
 * ramp (z outside its width) the ground stays at yard level — the ramp
 * is a solid wedge, not a heightfield smeared across the whole west side.
 */
export function groundY(x: number, z?: number): number {
  // office block + employee parking (SW corner pocket) sit at dock
  // level; the south apron between them is yard level like the rest
  if (z !== undefined &&
      (z > 25.5 && z < 38.5 && x > -42.5 && x < -27)) return 0;
  if (z === undefined) {
    // ramp slope helper (called with x only for the wedge profile)
    if (x >= RAMP.xTop) return 0;
    if (x <= RAMP.xBot) return RAMP.yardY;
    return RAMP.yardY * ((RAMP.xTop - x) / (RAMP.xTop - RAMP.xBot));
  }
  // open dock floor
  if (x >= BUILDING.west && x <= BUILDING.east && z >= HALL.north && z <= HALL.south) {
    return 0;
  }
  // inside a backed-in trailer at a playable door (either side)
  if (DOORS.some((d) => Math.abs(x - d.x) <= TRAILER.width / 2 &&
      (z - doorWallZ(d)) * doorDir(d) >= 0 &&
      (z - doorWallZ(d)) * doorDir(d) <= TRAILER.depth)) {
    return 0;
  }
  // ramp slope between dock and customer yard
  if (x < RAMP.xTop && x > RAMP.xBot && z >= RAMP.zMin && z <= RAMP.zMax) {
    return RAMP.yardY * ((RAMP.xTop - x) / (RAMP.xTop - RAMP.xBot));
  }
  return RAMP.yardY; // yard / apron everywhere else
}

export interface Collider {
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** Top of the object (m) for aircraft collision; forklift/foot
   *  collision stays 2D. Defaults to a low prop when unset. */
  top?: number;
}
/** A solid volume the aircraft cannot pass through (David: walls,
 *  trailers, objects, roofs all solid to the helicopter). */
export interface AirSolid {
  minX: number; maxX: number; minY: number; maxY: number;
  minZ: number; maxZ: number; label: string;
}
export interface DoorRig {
  def: DoorDef;
  roleSigns: { inbound: THREE.Object3D; outbound: THREE.Object3D; trap: THREE.Object3D };
  lockLight: THREE.Mesh;
  chocks: THREE.Group;
  deckBars: THREE.Group; // children named bar0..bar3, revealed as installed
  deckBoard: THREE.Group; // plywood deck panel laid over the bars
  boardStack: { x: number; z: number }; // where loose deck boards are stacked
  barRack: { x: number; z: number }; // rack of spare decking bars by the door
  interiorLight: THREE.PointLight;
  // party mode: the hostler fills human doors — trailerGroup hides
  // and chainGroup shows while a door waits for its trailer
  trailerGroup: THREE.Group;
  chainGroup: THREE.Group;
  // building roll-up shutter (David): rolls up when a trailer is
  // spotted and open, down when empty/full/no trailer
  shutter: THREE.Group;
  shutterPanel: THREE.Mesh;
  shutterRoll: THREE.Mesh;
}
export interface WarehouseRig {
  group: THREE.Group;
  doors: DoorRig[];
  colliders: Collider[];
  /** Static solid volumes for aircraft collision (walls, headers,
   *  roof, trusses, lights, static trailers, rooftop units...). */
  airSolids: AirSolid[];
  fans: THREE.Group[];
  scannerLasers: THREE.Group;
  scannerScreen: THREE.Mesh;
  officeDoors: THREE.Group[]; // swinging office doors (dock + parking)
  // high-bay dock lights: bulb + light cone per fixture, real point
  // lights on a subset. Engine warms them normally and runs them
  // as party lights when funky tunes play on the dock radio.
  dockLights: Array<{
    bulb: THREE.MeshStandardMaterial;
    cone: THREE.MeshBasicMaterial;
    light: THREE.PointLight | null;
    phase: number;
    meshes: THREE.Object3D[];
  }>;
  // boombox display on Chantelle's center dock stand: redraws the
  // little LCD when the live radio station changes
  setRadioDisplay: (genre: string, station: string) => void;
  // wet-patch materials: engine deepens them when it rains
  puddleMats: THREE.MeshStandardMaterial[];
}

let concreteCache: THREE.CanvasTexture | null = null;
function concreteFloor(): THREE.CanvasTexture {
  // one 2K canvas shared by hall floor + yard apron (clones carry
  // their own repeat) instead of generating it twice
  if (concreteCache) return concreteCache;
  concreteCache = canvasTex(2048, 2048, (g, w, h) => {
    g.fillStyle = "#686a6e";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      const v = 105 + Math.floor(rnd() * 55);
      g.fillStyle = `rgba(${v},${v},${v + 4},0.5)`;
      g.fillRect(rnd() * w, rnd() * h, 2.5, 2.5);
    }
    // stains + tire arcs
    for (let i = 0; i < 26; i++) {
      const x = rnd() * w, y = rnd() * h, r = rr(30, 150);
      const grad = g.createRadialGradient(x, y, 4, x, y, r);
      grad.addColorStop(0, "rgba(38,38,40,0.20)");
      grad.addColorStop(1, "rgba(38,38,40,0)");
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = "rgba(30,30,32,0.16)";
    for (let i = 0; i < 8; i++) {
      g.lineWidth = rr(4, 8);
      g.beginPath();
      g.arc(rnd() * w, rnd() * h, rr(90, 320), rnd() * 6, rnd() * 2 + 0.4);
      g.stroke();
    }
    // cracks wandering across slabs
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = `rgba(40,41,44,${0.25 + hash01(i) * 0.3})`;
      g.lineWidth = 1 + hash01(i + 20) * 1.6;
      g.beginPath();
      let x = hash01(i + 40) * w, y = hash01(i + 60) * h;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += (hash01(i * 7 + k) - 0.5) * 130;
        y += (hash01(i * 9 + k) - 0.5) * 130;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // polished traffic lanes: years of cushion tires buffing the
    // concrete lighter + darker rubber deposits in the wheel paths
    for (const ly of [0.22, 0.55, 0.84]) {
      const lane = g.createLinearGradient(0, h * (ly - 0.09), 0, h * (ly + 0.09));
      lane.addColorStop(0, "rgba(190,192,196,0)");
      lane.addColorStop(0.5, "rgba(190,192,196,0.13)");
      lane.addColorStop(1, "rgba(190,192,196,0)");
      g.fillStyle = lane;
      g.fillRect(0, h * (ly - 0.09), w, h * 0.18);
      for (const off of [-0.045, 0.045]) {
        g.fillStyle = "rgba(34,34,36,0.14)";
        g.fillRect(0, h * (ly + off) - 7, w, 14);
      }
    }
    // oil sheen spots with a faint rainbow edge, salt residue,
    // patched slabs and fork gouges
    for (let i = 0; i < 10; i++) {
      const x = rnd() * w, y = rnd() * h, r = rr(26, 80);
      const oil = g.createRadialGradient(x, y, 2, x, y, r);
      oil.addColorStop(0, "rgba(16,16,20,0.5)");
      oil.addColorStop(0.75, "rgba(30,32,48,0.28)");
      oil.addColorStop(0.92, "rgba(90,70,110,0.16)");
      oil.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = oil;
      g.beginPath(); g.ellipse(x, y, r, r * 0.62, rnd() * 3, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `rgba(226,228,224,${0.05 + rnd() * 0.1})`;
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, rr(30, 110), rr(12, 40), rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 5; i++) {
      const px = rnd() * (w - 220), py = rnd() * (h - 160);
      g.fillStyle = "rgba(88,90,94,0.55)";
      g.fillRect(px, py, rr(120, 220), rr(80, 160));
      g.strokeStyle = "rgba(48,49,52,0.8)";
      g.lineWidth = 3;
      g.strokeRect(px, py, 160, 110);
    }
    g.strokeStyle = "rgba(210,212,216,0.28)";
    for (let i = 0; i < 26; i++) {
      g.lineWidth = rr(1, 2.4);
      const x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * rr(24, 90), y + Math.sin(a) * rr(24, 90));
      g.stroke();
    }
    // heavy tire scuff arcs where lifts pivot at the doors
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = `rgba(22,22,24,${0.18 + rnd() * 0.2})`;
      g.lineWidth = rr(7, 13);
      g.beginPath();
      g.arc(rnd() * w, rnd() * h, rr(50, 150), rnd() * 6, rnd() * 1.6 + 0.5);
      g.stroke();
    }
    // expansion joints
    g.strokeStyle = "rgba(52,53,56,0.85)";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, 2); g.lineTo(w, 2);
    g.moveTo(2, 0); g.lineTo(2, h);
    g.stroke();
  }, [12, 8]);
  return concreteCache;
}

function corrugated(base: string, stripe: string): THREE.CanvasTexture {
  return canvasTex(1024, 1024, (g) => {
    g.scale(2, 2); // drawn in 512-space, rendered at 1024
    const w = 512;
    const h = 512;
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      const grad = g.createLinearGradient(x, 0, x + 32, 0);
      grad.addColorStop(0, "rgba(0,0,0,0.28)");
      grad.addColorStop(0.5, "rgba(255,255,255,0.13)");
      grad.addColorStop(1, "rgba(0,0,0,0.28)");
      g.fillStyle = grad;
      g.fillRect(x, 0, 32, h);
    }
    g.fillStyle = stripe;
    g.fillRect(0, h - 130, w, 26);
    g.fillStyle = "rgba(0,0,0,0.22)";
    g.fillRect(0, h - 104, w, 104);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `rgba(40,38,36,${rnd() * 0.16})`;
      g.fillRect(rnd() * w, h - rnd() * 130, rr(2, 9), rr(2, 5));
    }
  });
}

// World-scale corrugated wall material: one texture tile covers
// 3m of width x texH of height, offset so the painted stripe sits
// at the same height on every segment. (One shared repeat for all
// wall boxes made rib density/stripe height jump per segment.)
const corrugatedCache = new Map<string, THREE.CanvasTexture>();
const wallMatCache = new Map<string, THREE.MeshStandardMaterial>();
function wallMaterial(
  base: string, stripe: string, faceW: number, h: number,
  yBottom: number, texH = 9,
): THREE.MeshStandardMaterial {
  const key = `${base}|${stripe}|${faceW.toFixed(2)}|${h.toFixed(2)}|${yBottom.toFixed(2)}|${texH}`;
  const cached = wallMatCache.get(key);
  if (cached) return cached;
  const srcKey = `${base}|${stripe}`;
  let src = corrugatedCache.get(srcKey);
  if (!src) { src = corrugated(base, stripe); corrugatedCache.set(srcKey, src); }
  const tex = src.clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(faceW / 3, h / texH);
  tex.offset.set(0, yBottom / texH);
  tex.needsUpdate = true;
  const bump = tex.clone();
  bump.colorSpace = THREE.NoColorSpace;
  bump.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.6, metalness: 0.42, envMapIntensity: 0.95,
    ...(isLowDetail() ? {} : { bumpMap: bump, bumpScale: 0.7 }),
  });
  wallMatCache.set(key, m);
  return m;
}
function wallBox(
  w: number, h: number, d: number, base: string, stripe: string,
  x: number, y: number, z: number,
): THREE.Mesh {
  return box(w, h, d,
    wallMaterial(base, stripe, Math.max(w, d), h, y - h / 2), x, y, z);
}

const rollupCache = new Map<number, THREE.CanvasTexture>();
function rollupDoorTex(num: number): THREE.CanvasTexture {
  const cached = rollupCache.get(num);
  if (cached) return cached;
  const tex = makeRollupDoorTex(num);
  rollupCache.set(num, tex);
  return tex;
}
function makeRollupDoorTex(num: number): THREE.CanvasTexture {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = "#9aa0a6";
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 46) {
      const grad = g.createLinearGradient(0, y, 0, y + 46);
      grad.addColorStop(0, "rgba(255,255,255,0.20)");
      grad.addColorStop(0.75, "rgba(0,0,0,0.05)");
      grad.addColorStop(1, "rgba(0,0,0,0.38)");
      g.fillStyle = grad;
      g.fillRect(0, y, w, 46);
    }
    g.fillStyle = "rgba(30,30,34,0.75)";
    for (let i = 0; i < 4; i++) g.fillRect(52 + i * 112, 92, 84, 44); // windows
    g.fillStyle = "#23262b";
    g.font = "900 120px Arial";
    g.textAlign = "center";
    g.fillText(String(num), w / 2, 330);
    g.fillStyle = "#f5c518";
    g.fillRect(0, h - 42, w, 42);
    g.fillStyle = "#17181a";
    for (let x = -40; x < w; x += 64) {
      g.beginPath();
      g.moveTo(x, h); g.lineTo(x + 32, h - 42); g.lineTo(x + 64, h - 42); g.lineTo(x + 32, h);
      g.fill();
    }
  });
}

function trailerSideTex(): THREE.CanvasTexture {
  return canvasTex(2048, 512, (g) => {
    g.scale(2, 2); // drawn in 1024x256-space, rendered at 2x
    const w = 1024;
    const h = 256;
    g.fillStyle = "#eceae6";
    g.fillRect(0, 0, w, h);
    // vertical logistic-post ribs: light/shade pair per post so the
    // side reads corrugated, not a flat billboard
    for (let x = 0; x < w; x += 42) {
      const rib = g.createLinearGradient(x, 0, x + 42, 0);
      rib.addColorStop(0, "rgba(0,0,0,0.16)");
      rib.addColorStop(0.35, "rgba(255,255,255,0.10)");
      rib.addColorStop(0.62, "rgba(0,0,0,0.05)");
      rib.addColorStop(1, "rgba(0,0,0,0.20)");
      g.fillStyle = rib;
      g.fillRect(x, 0, 42, h);
    }
    // road grime: streaks running down from the top rail, spray
    // dirt low, scuffs and a patched panel
    for (let i = 0; i < 46; i++) {
      const x = rnd() * w;
      const streak = g.createLinearGradient(0, 0, 0, rr(50, 170));
      streak.addColorStop(0, `rgba(74,70,64,${0.12 + rnd() * 0.18})`);
      streak.addColorStop(1, "rgba(74,70,64,0)");
      g.fillStyle = streak;
      g.fillRect(x, 0, rr(3, 9), rr(50, 170));
    }
    const spray = g.createLinearGradient(0, h - 90, 0, h);
    spray.addColorStop(0, "rgba(70,64,56,0)");
    spray.addColorStop(1, "rgba(70,64,56,0.38)");
    g.fillStyle = spray;
    g.fillRect(0, h - 90, w, 90);
    g.fillStyle = "rgba(196,198,200,0.85)";
    g.fillRect(w * 0.78, 38, 118, 92);
    g.strokeStyle = "rgba(90,94,100,0.9)";
    g.lineWidth = 3;
    g.strokeRect(w * 0.78, 38, 118, 92);
    g.fillStyle = "rgba(90,94,100,0.9)";
    for (const [rx, ry] of [[6, 6], [112, 6], [6, 86], [112, 86]] as const) {
      g.beginPath(); g.arc(w * 0.78 + rx, 38 + ry, 3.4, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "#4d148c";
    g.font = "900 104px Arial";
    g.textAlign = "center";
    g.fillText("FREIGHT", w / 2 - 96, 138);
    g.fillStyle = "#ff6200";
    g.fillText("LINE", w / 2 + 252, 138);
    g.fillStyle = "#4d148c";
    g.fillRect(60, 168, w - 120, 12);
    g.fillStyle = "#555a61";
    g.font = "700 34px Arial";
    g.fillText("LTL  •  TRUCKLOAD  •  EXPEDITED", w / 2, 222);
    // rivet rows along every post + top/bottom rails
    g.fillStyle = "rgba(90,94,100,0.8)";
    for (let x = 32; x < w; x += 64) {
      for (let y = 14; y < h - 30; y += 26) {
        g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
      }
    }
    g.fillStyle = "#3c4046";
    g.fillRect(0, 0, w, 12);
    g.fillRect(0, h - 34, w, 10);
    // red/white conspicuity tape low on the skirt
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = (x / 64) % 2 ? "#c0272d" : "#f2f0ea";
      g.fillRect(x, h - 22, 64, 12);
    }
    g.fillStyle = "rgba(60,58,55,0.35)";
    for (let i = 0; i < 160; i++) g.fillRect(rnd() * w, h - rnd() * 46, rr(3, 16), rr(2, 6));
  });
}

function sign(
  lines: string[], bg: string, fg: string, w: number, h: number, accent?: string,
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: signTexture(lines, bg, fg, accent), roughness: 0.65 }),
  );
  m.receiveShadow = true;
  return m;
}

let wornPaintTex: THREE.CanvasTexture | null = null;
const wornPaintMats = new Map<number, THREE.MeshStandardMaterial>();
function wornPaintMat(color: number): THREE.MeshStandardMaterial {
  const cached = wornPaintMats.get(color);
  if (cached) return cached;
  if (!wornPaintTex) {
    // alpha-chip texture: paint worn through to concrete in the
    // wheel paths, edges ragged — lanes look driven on, not decals
    wornPaintTex = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(0,0,0,${0.25 + hash01(i) * 0.75})`;
        const edge = hash01(i + 500) > 0.55;
        const y = edge
          ? (hash01(i + 900) > 0.5 ? hash01(i + 1300) * 9 : h - hash01(i + 1300) * 9)
          : hash01(i + 1700) * h;
        g.fillRect(hash01(i + 2100) * w, y, 1 + hash01(i + 2500) * 7, 1 + hash01(i + 2900) * 3.4);
      }
      for (let i = 0; i < 26; i++) {
        g.fillStyle = "rgba(0,0,0,0.55)";
        g.beginPath();
        g.ellipse(hash01(i + 3300) * w, h / 2 + (hash01(i + 3700) - 0.5) * h * 0.7,
          6 + hash01(i + 4100) * 22, 2.5 + hash01(i + 4500) * 5, 0, 0, Math.PI * 2);
        g.fill();
      }
    }, [6, 1]);
  }
  const m = new THREE.MeshStandardMaterial({
    color, map: wornPaintTex, transparent: true, roughness: 0.82,
    polygonOffset: true, polygonOffsetFactor: -1,
  });
  wornPaintMats.set(color, m);
  return m;
}

function floorLine(
  group: THREE.Group, x: number, z: number, w: number, d: number, color: number,
) {
  const m = box(w, 0.012, d, wornPaintMat(color), x, 0.008, z);
  m.castShadow = false;
  group.add(m);
}

/** Glossy wet patch: near-mirror roughness so dock lights and the
 *  dusk sky streak across it. Materials collected for rain mode. */
const puddleMats: THREE.MeshStandardMaterial[] = [];
function puddle(
  group: THREE.Group, x: number, y: number, z: number,
  rx: number, rz: number, tint = 0x2c3440,
) {
  const m = new THREE.MeshStandardMaterial({
    color: tint, roughness: 0.12, metalness: 0.25,
    transparent: true, opacity: 0.42, envMapIntensity: 1.25,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  puddleMats.push(m);
  const p = new THREE.Mesh(new THREE.CircleGeometry(1, 28), m);
  p.rotation.x = -Math.PI / 2;
  p.rotation.z = hash01(x * 3 + z) * Math.PI;
  p.scale.set(rx, rz, 1);
  p.position.set(x, y, z);
  p.receiveShadow = true;
  p.castShadow = false;
  group.add(p);
  return p;
}

function laneBox(
  group: THREE.Group, cx: number, cz: number, w: number, d: number, color: number,
) {
  floorLine(group, cx, cz - d / 2, w, 0.12, color);
  floorLine(group, cx, cz + d / 2, w, 0.12, color);
  floorLine(group, cx - w / 2, cz, 0.12, d, color);
  floorLine(group, cx + w / 2, cz, 0.12, d, color);
}

function bollard(group: THREE.Group, x: number, z: number) {
  group.add(cyl(0.09, 0.09, 0.95, new THREE.MeshStandardMaterial({
    color: 0xf5c518, roughness: 0.5, metalness: 0.3,
  }), x, 0.475, z, 14));
}

/**
 * Chantelle's center dock stand: raised platform, desk with monitor /
 * keyboard / paperwork / radio, chair, railings and a marked
 * pedestrian-safe zone. Solid to trucks via the collider list.
 */
function buildDockStand(
  group: THREE.Group, colliders: Collider[],
): (genre: string, station: string) => void {
  const { x: cx, z: cz, platformY } = DOCK_STAND;
  const stand = new THREE.Group();
  stand.position.set(cx, 0, cz);
  // marked safe zone on the concrete
  const zoneMat = mat(0x1e6b46, 0.85);
  const zoneLine = (w: number, d: number, x: number, z: number) => {
    const m = box(w, 0.014, d, zoneMat, x, 0.01, z);
    m.castShadow = false;
    stand.add(m);
  };
  zoneLine(5.6, 0.16, 0, -2.3);
  zoneLine(5.6, 0.16, 0, 2.3);
  zoneLine(0.16, 4.75, -2.8, 0);
  zoneLine(0.16, 4.75, 2.8, 0);
  for (const [bx, bz] of [[-2.8, -2.3], [2.8, -2.3], [-2.8, 2.3], [2.8, 2.3]] as const) {
    bollard(stand, bx, bz);
  }
  // raised platform with hazard-striped edge + steps on the east side
  stand.add(rbox(3.7, platformY, 2.9, mat(0x3c4046, 0.7, 0.4), 0, platformY / 2, 0, 0.03));
  const edgeMat = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 32, (g, w, h) => {
      g.fillStyle = "#f5c518"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#17181a";
      for (let x = -h; x < w + h; x += 42) {
        g.beginPath();
        g.moveTo(x, h); g.lineTo(x + 21, 0); g.lineTo(x + 42, 0); g.lineTo(x + 21, h);
        g.fill();
      }
    }, [4, 1]),
    roughness: 0.7,
  });
  stand.add(box(3.72, 0.07, 0.03, edgeMat, 0, platformY - 0.035, 1.46));
  stand.add(box(3.72, 0.07, 0.03, edgeMat, 0, platformY - 0.035, -1.46));
  for (let i = 0; i < 2; i++) {
    stand.add(box(0.55, 0.06, 0.9, MAT.darkSteel, 2.05 + i * 0.28, platformY - 0.06 - i * 0.09, 0.7));
  }
  // railings on the north + west edges (open where she steps down east)
  const railMat = MAT.yellowPaint;
  for (const [rx, rz] of [[-1.78, -1.38], [-0.6, -1.38], [0.6, -1.38], [1.78, -1.38],
    [-1.78, -0.4], [-1.78, 0.6], [-1.78, 1.38]] as const) {
    stand.add(cyl(0.032, 0.032, 0.95, railMat, rx, platformY + 0.475, rz, 10));
    stand.add(cyl(0.07, 0.08, 0.03, MAT.darkSteel, rx, platformY + 0.015, rz, 12));
  }
  for (const ry of [platformY + 0.95, platformY + 0.55]) {
    const north = cyl(0.028, 0.028, 3.56, railMat, 0, ry, -1.38, 10);
    north.rotation.z = Math.PI / 2;
    stand.add(north);
    const west = cyl(0.028, 0.028, 2.76, railMat, -1.78, ry, 0, 10);
    west.rotation.x = Math.PI / 2;
    stand.add(west);
  }
  // desk: top, modesty panel, drawers, cable tray
  const deskY = platformY + 0.78;
  stand.add(rbox(2.5, 0.06, 0.85, woodMaterial(0xe8dcc4), 0, deskY, 0.28, 0.02));
  stand.add(box(2.34, 0.62, 0.05, MAT.darkSteel, 0, deskY - 0.36, 0.62));
  for (const s of [-1, 1]) {
    stand.add(rbox(0.52, 0.68, 0.74, mat(0x2b2e33, 0.6, 0.4), s * 0.94, deskY - 0.4, 0.28, 0.025));
    for (let i = 0; i < 3; i++) {
      stand.add(box(0.44, 0.015, 0.02, MAT.chrome, s * 0.94, deskY - 0.2 - i * 0.2, -0.1));
      stand.add(box(0.2, 0.03, 0.03, MAT.chrome, s * 0.94, deskY - 0.27 - i * 0.2, -0.11));
    }
  }
  const deskSign = sign(["DOCK CONTROL", "CHANTELLE — SHIFT MANAGER"],
    "#4d148c", "#ffffff", 2.1, 0.5, "#ff6200");
  deskSign.position.set(0, deskY - 0.34, 0.66);
  stand.add(deskSign);
  // monitor with live-looking dock board, keyboard, mouse
  const screenTex = canvasTex(512, 320, (g, w, h) => {
    g.fillStyle = "#10141c";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#4d148c";
    g.fillRect(0, 0, w, 52);
    g.fillStyle = "#ffffff";
    g.font = "900 30px Arial";
    g.fillText("FREIGHTLIFE — DOOR BOARD", 18, 37);
    const rows: Array<[string, string, string]> = [
      ["DOOR 21", "INBOUND", "#ff6200"], ["DOOR 23", "TRAP", "#ffb020"],
      ["DOOR 25", "INBOUND", "#ff6200"], ["DOOR 41", "LOADING", "#37e08b"],
      ["DOOR 45", "LOADING", "#37e08b"], ["DOOR 49", "LOADING", "#37e08b"],
    ];
    rows.forEach(([door, state, color], i) => {
      const y = 92 + i * 37;
      g.fillStyle = "#1c222e";
      g.fillRect(14, y - 26, w - 28, 32);
      g.fillStyle = "#e8e6e0";
      g.font = "800 24px Arial";
      g.fillText(door, 26, y);
      g.fillStyle = color;
      g.fillText(state, 210, y);
      g.fillStyle = "#3a4356";
      g.fillRect(370, y - 16, 110, 12);
      g.fillStyle = color;
      g.fillRect(370, y - 16, 30 + (i * 37) % 75, 12);
    });
  });
  stand.add(rbox(0.86, 0.54, 0.045, MAT.blackPlastic, -0.35, deskY + 0.42, 0.42, 0.015));
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.48),
    new THREE.MeshStandardMaterial({
      map: screenTex, emissive: 0xffffff, emissiveMap: screenTex,
      emissiveIntensity: 0.7, roughness: 0.35,
    }),
  );
  screen.position.set(-0.35, deskY + 0.42, 0.395);
  screen.rotation.y = Math.PI;
  stand.add(screen);
  stand.add(box(0.09, 0.3, 0.06, MAT.darkSteel, -0.35, deskY + 0.12, 0.46));
  stand.add(box(0.34, 0.03, 0.24, MAT.darkSteel, -0.35, deskY + 0.045, 0.44));
  const kb = rbox(0.62, 0.03, 0.22, MAT.blackPlastic, -0.35, deskY + 0.045, 0.08, 0.01);
  kb.rotation.x = 0.06;
  stand.add(kb);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 12; c++) {
      stand.add(box(0.04, 0.012, 0.04, mat(0x343945, 0.7),
        -0.62 + c * 0.05, deskY + 0.065, 0.015 + r * 0.05));
    }
  }
  stand.add(ball(0.045, MAT.blackPlastic, 0.12, deskY + 0.055, 0.1, 0.8, 0.55, 1.15));
  // paperwork stack, clipboard, radio + charger, mug, phone, desk lamp
  for (let i = 0; i < 5; i++) {
    const sheet = box(0.32, 0.006, 0.44, MAT.whitePaint, 0.62, deskY + 0.04 + i * 0.007, 0.3);
    sheet.rotation.y = (hash01(i) - 0.5) * 0.22;
    stand.add(sheet);
  }
  const clip = box(0.3, 0.015, 0.42, MAT.woodDark, 0.98, deskY + 0.045, 0.05);
  clip.rotation.y = -0.3;
  stand.add(clip);
  stand.add(box(0.26, 0.008, 0.36, MAT.whitePaint, 0.98, deskY + 0.058, 0.05));
  stand.add(rbox(0.09, 0.2, 0.055, MAT.blackPlastic, -0.95, deskY + 0.13, 0.42, 0.015));
  stand.add(cyl(0.008, 0.012, 0.22, MAT.blackPlastic, -0.98, deskY + 0.32, 0.42, 8));
  stand.add(ball(0.018, MAT.redLamp, -0.92, deskY + 0.21, 0.39));
  stand.add(rbox(0.16, 0.05, 0.12, MAT.darkSteel, -0.95, deskY + 0.055, 0.42, 0.01));
  const mug = cyl(0.045, 0.04, 0.11, mat(0x4d148c, 0.45), 0.3, deskY + 0.085, 0.42, 16);
  stand.add(mug);
  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.009, 8, 16), mat(0x4d148c, 0.45));
  mugHandle.position.set(0.35, deskY + 0.085, 0.42);
  stand.add(mugHandle);
  stand.add(rbox(0.09, 0.02, 0.18, MAT.blackPlastic, 0.48, deskY + 0.04, 0.02, 0.008));
  stand.add(rodBetween(
    new THREE.Vector3(1.12, deskY + 0.03, 0.52),
    new THREE.Vector3(0.92, deskY + 0.52, 0.4), 0.016, MAT.darkSteel,
  ));
  const lampShade = cyl(0.035, 0.09, 0.13, MAT.darkSteel, 0.9, deskY + 0.56, 0.38, 16);
  lampShade.rotation.z = 0.5;
  stand.add(lampShade);
  stand.add(ball(0.035, MAT.headlamp, 0.87, deskY + 0.52, 0.38));
  // office chair behind the desk
  const chair = new THREE.Group();
  chair.position.set(0.15, platformY, -0.62);
  chair.rotation.y = Math.PI + 0.25;
  chair.add(rbox(0.52, 0.09, 0.5, MAT.seatVinyl, 0, 0.5, 0, 0.04));
  const chairBack = rbox(0.5, 0.62, 0.09, MAT.seatVinyl, 0, 0.92, 0.27, 0.04);
  chairBack.rotation.x = 0.12;
  chair.add(chairBack);
  chair.add(cyl(0.035, 0.035, 0.42, MAT.chrome, 0, 0.26, 0, 12));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    chair.add(rodBetween(
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3),
      0.02, MAT.darkSteel,
    ));
    chair.add(ball(0.04, MAT.rubber, Math.cos(a) * 0.32, 0.04, Math.sin(a) * 0.32));
  }
  for (const s of [-1, 1]) {
    chair.add(box(0.05, 0.2, 0.05, MAT.darkSteel, s * 0.3, 0.62, 0.05));
    chair.add(rbox(0.08, 0.04, 0.34, MAT.seatVinyl, s * 0.3, 0.74, 0.02, 0.015));
  }
  stand.add(chair);
  // trash can, spare vest on a hook, whiteboard on the railing
  stand.add(cyl(0.17, 0.14, 0.42, MAT.steel, -1.45, platformY + 0.21, 0.95, 16));
  stand.add(ball(0.06, MAT.whitePaint, -1.3, platformY + 0.05, 1.15));
  const board = sign(["CUTOFF 6:00", "SCAN EVERYTHING"], "#f5f3ec", "#23262b", 1.15, 0.62);
  board.position.set(-1.72, platformY + 0.85, -0.2);
  board.rotation.y = Math.PI / 2;
  stand.add(board);
  // ---- dock radio: boombox on a crate at the stand's east end,
  // speakers out over the dock. This is the live-radio source for
  // the whole floor — walk up on foot to switch Rap/Rock/Country.
  const crate = new THREE.Group();
  crate.position.set(1.38, platformY, -0.92);
  crate.rotation.y = -0.35;
  const crateMat = woodMaterial(0x9a7a4e);
  crate.add(rbox(0.74, 0.42, 0.42, crateMat, 0, 0.21, 0, 0.02));
  for (const sy of [0.08, 0.21, 0.34]) {
    crate.add(box(0.76, 0.045, 0.44, MAT.woodDark, 0, sy, 0));
  }
  for (const sx of [-0.34, 0.34]) {
    crate.add(box(0.05, 0.42, 0.44, MAT.woodDark, sx, 0.21, 0));
  }
  stand.add(crate);
  const boom = new THREE.Group();
  boom.position.set(1.38, platformY + 0.42, -0.92);
  boom.rotation.y = -0.35;
  const boomMat = mat(0x23262b, 0.55, 0.25);
  boom.add(rbox(0.68, 0.36, 0.24, boomMat, 0, 0.18, 0, 0.035));
  boom.add(rbox(0.7, 0.05, 0.26, mat(0xff6200, 0.5), 0, 0.025, 0, 0.015));
  // speakers: woofer cones + rings + tweeters, facing +Z out to the dock
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.016, 8, 28), MAT.chrome);
    ring.position.set(s * 0.21, 0.16, 0.125);
    boom.add(ring);
    const cone = cyl(0.045, 0.1, 0.05, mat(0x343945, 0.85), s * 0.21, 0.16, 0.11, 24);
    cone.rotation.x = Math.PI / 2;
    boom.add(cone);
    boom.add(ball(0.04, mat(0x17181a, 0.7), s * 0.21, 0.16, 0.135, 1, 1, 0.55));
    const tweet = cyl(0.032, 0.032, 0.03, mat(0x343945, 0.7), s * 0.21, 0.315, 0.12, 16);
    tweet.rotation.x = Math.PI / 2;
    boom.add(tweet);
    boom.add(ball(0.016, MAT.chrome, s * 0.21, 0.315, 0.138, 1, 1, 0.6));
    // tuning / volume knobs on the top face
    boom.add(cyl(0.032, 0.036, 0.035, MAT.chrome, s * 0.24, 0.375, 0.02, 14));
  }
  // LCD station display (redrawn live when the station changes)
  const lcdCanvas = document.createElement("canvas");
  lcdCanvas.width = 512;
  lcdCanvas.height = 144;
  const lcdTex = new THREE.CanvasTexture(lcdCanvas);
  lcdTex.colorSpace = THREE.SRGBColorSpace;
  const drawLcd = (genre: string, station: string) => {
    const g = lcdCanvas.getContext("2d");
    if (!g) return;
    g.fillStyle = "#0a1a12";
    g.fillRect(0, 0, 512, 144);
    g.strokeStyle = "#1e5c3a";
    g.lineWidth = 6;
    g.strokeRect(4, 4, 504, 136);
    g.textAlign = "center";
    if (!station) {
      g.fillStyle = "#3f7a58";
      g.font = "900 54px Arial";
      g.fillText("RADIO OFF", 256, 92);
    } else {
      g.fillStyle = "#ff3b30";
      g.beginPath();
      g.arc(52, 40, 13, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#7dffb0";
      g.font = "900 40px Arial";
      g.fillText(`${genre.toUpperCase()} · LIVE`, 276, 56);
      g.fillStyle = "#d8ffe4";
      let size = 44;
      g.font = `800 ${size}px Arial`;
      while (g.measureText(station).width > 470 && size > 22) {
        size -= 2;
        g.font = `800 ${size}px Arial`;
      }
      g.fillText(station, 256, 116);
    }
    lcdTex.needsUpdate = true;
  };
  drawLcd("", "");
  const lcd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.084),
    new THREE.MeshStandardMaterial({
      map: lcdTex, emissive: 0xffffff, emissiveMap: lcdTex,
      emissiveIntensity: 0.85, roughness: 0.35,
    }),
  );
  lcd.position.set(0, 0.285, 0.123);
  boom.add(lcd);
  boom.add(rbox(0.33, 0.11, 0.015, MAT.blackPlastic, 0, 0.285, 0.109, 0.008));
  // preset buttons under the display + carry handle + whip antenna
  const btnColors = [0xff6200, 0x4d148c, 0xf5c518, 0x2ecc71];
  btnColors.forEach((c, i) => {
    boom.add(rbox(0.055, 0.028, 0.02, mat(c, 0.5),
      -0.105 + i * 0.07, 0.205, 0.125, 0.006));
  });
  boom.add(rodBetween(
    new THREE.Vector3(-0.26, 0.36, -0.02),
    new THREE.Vector3(-0.26, 0.47, -0.02), 0.014, MAT.darkSteel,
  ));
  boom.add(rodBetween(
    new THREE.Vector3(0.26, 0.36, -0.02),
    new THREE.Vector3(0.26, 0.47, -0.02), 0.014, MAT.darkSteel,
  ));
  boom.add(rodBetween(
    new THREE.Vector3(-0.26, 0.47, -0.02),
    new THREE.Vector3(0.26, 0.47, -0.02), 0.016, MAT.darkSteel,
  ));
  boom.add(rodBetween(
    new THREE.Vector3(0.3, 0.34, -0.08),
    new THREE.Vector3(0.52, 1.05, -0.2), 0.006, MAT.chrome, 0.003,
  ));
  boom.add(ball(0.014, MAT.redLamp, 0.52, 1.05, -0.2));
  stand.add(boom);
  group.add(stand);
  colliders.push({
    minX: cx - 1.75, maxX: cx + 1.75, minZ: cz - 1.15, maxZ: cz + 1.15,
    top: 1.35,
  });
  return drawLcd;
}

export function buildWarehouse(): WarehouseRig {
  const group = new THREE.Group();
  const colliders: Collider[] = [];
  const airSolids: AirSolid[] = [];
  const solid = (
    minX: number, maxX: number, minY: number, maxY: number,
    minZ: number, maxZ: number, label: string,
  ) => airSolids.push({ minX, maxX, minY, maxY, minZ, maxZ, label });
  const fans: THREE.Group[] = [];
  const doors: DoorRig[] = [];

  // ---- floor
  const floorTex = concreteFloor();
  const floorBump = floorTex.clone();
  floorBump.colorSpace = THREE.NoColorSpace;
  floorBump.needsUpdate = true;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(BUILDING.east - BUILDING.west, HALL.south - HALL.north),
    new THREE.MeshStandardMaterial({
      map: floorTex, roughness: 0.6, metalness: 0.04,
      envMapIntensity: 0.9, // polished-by-tires sheen streaking the lights
      ...(isLowDetail() ? {} : { bumpMap: floorBump, bumpScale: 0.35 }),
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((BUILDING.west + BUILDING.east) / 2, 0, 0);
  floor.receiveShadow = true;
  group.add(floor);
  // wet patches + oil sheen where trailers drip and lifts pivot:
  // glossy ellipses that streak the sodium light back at you
  for (const [px, pz, prx, prz] of [
    [-18, -17.5, 3.4, 1.5], [9, -12, 2.6, 1.2], [24, 4, 3.8, 1.7],
    [-9, 10.5, 2.4, 1.1], [16, 19, 3.0, 1.4], [-30, 2, 2.2, 1.0],
    [34, -8, 2.8, 1.3], [-2, -3.5, 1.9, 0.9],
  ] as const) {
    puddle(group, px, 0.012, pz, prx, prz);
  }
  for (const def of DOORS) {
    puddle(group, def.x + 1.2, 0.011, doorHallZ(def, 2.1), 1.5, 0.8, 0x22262e);
  }

  // ---- walls
  // north wall segments between door openings (3.0m wide each)
  // playable doors + modeled doors 20/27 — every semi door is a
  // real opening into the dock, not a panel on a solid wall
  const openings = [
    ...DOORS.filter((d) => d.side === "north").map((d) => d.x),
    -36, 36,
  ].map((x) => [x - 1.75, x + 1.75] as const).sort((a, b) => a[0] - b[0]);
  let cursor = -HALL.halfW;
  const segments: Array<[number, number]> = [];
  for (const [a, b] of openings) {
    if (a > cursor) segments.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (cursor < HALL.halfW) segments.push([cursor, HALL.halfW]);
  for (const [a, b] of segments) {
    // segments run 0.06 past each opening edge, tucked behind the
    // door frame — the old 0.16 inset left a sky crack beside
    // every door (David's screenshot)
    const w = b - a + 0.12;
    const seg = wallBox(w, HALL.height, 0.3, "#b9bcc0", "#4d148c", (a + b) / 2, HALL.height / 2, HALL.north);
    group.add(seg);
    colliders.push({ minX: a, maxX: b, minZ: HALL.north - 0.4, maxZ: HALL.north + 0.4, top: HALL.height });
  }
  // headers above door openings only — a full-width header band
  // overlapped the wall segments coplanar and z-fought/shimmered
  for (const [a, b] of openings) {
    group.add(wallBox(b - a + 0.24, HALL.height - 4.1, 0.3, "#b9bcc0", "#4d148c",
      (a + b) / 2, 4.1 + (HALL.height - 4.1) / 2, HALL.north));
    solid(a, b, 4.1, HALL.height, HALL.north - 0.2, HALL.north + 0.2, "the wall");
  }
  for (const mx of [-36, 36]) {
    colliders.push({ minX: mx - 1.75, maxX: mx + 1.75,
      minZ: HALL.north - 0.4, maxZ: HALL.north + 0.4, top: HALL.height });
  }
  // south + side walls (west wall has the ramp doorway cut into it).
  // The walk-in office sits against the southwest stretch of the south
  // wall (its own north wall has the door + dock windows); the hall
  // wall runs above the office roof and east of it.
  // south wall segments between the outbound door openings (43-46),
  // header above them; office stretch keeps its raised wall
  const southOpenings = [
    ...DOORS.filter((d) => d.side === "south").map((d) => d.x),
    -18, -6, 6, 18, 30, 36, // modeled doors, real openings too
  ].map((x) => [x - 1.75, x + 1.75] as const).sort((a, b) => a[0] - b[0]);
  let sCursor = -28;
  const sSegments: Array<[number, number]> = [];
  for (const [a, b] of southOpenings) {
    if (a > sCursor) sSegments.push([sCursor, a]);
    sCursor = Math.max(sCursor, b);
  }
  if (sCursor < HALL.halfW) sSegments.push([sCursor, HALL.halfW]);
  for (const [a, b] of sSegments) {
    const w = b - a + 0.12; // sealed seams, as north
    group.add(wallBox(w, HALL.height, 0.3, "#b4b7bb", "#ff6200",
      (a + b) / 2, HALL.height / 2, HALL.south));
    colliders.push({ minX: a, maxX: b, minZ: HALL.south - 0.4, maxZ: HALL.south + 0.4, top: HALL.height });
  }
  for (const [a, b] of southOpenings) {
    group.add(wallBox(b - a + 0.24, HALL.height - 4.1, 0.3, "#b4b7bb", "#ff6200",
      (a + b) / 2, 4.1 + (HALL.height - 4.1) / 2, HALL.south));
    solid(a, b, 4.1, HALL.height, HALL.south - 0.2, HALL.south + 0.2, "the wall");
  }
  for (const mx of [-18, -6, 6, 18, 30, 36]) {
    colliders.push({ minX: mx - 1.75, maxX: mx + 1.75,
      minZ: HALL.south - 0.4, maxZ: HALL.south + 0.4, top: HALL.height });
  }
  group.add(wallBox(14, HALL.height - 3.6, 0.3, "#b4b7bb", "#ff6200",
    -35, 3.6 + (HALL.height - 3.6) / 2, HALL.south));
  solid(-42, -28, 3.6, HALL.height, HALL.south - 0.2, HALL.south + 0.2, "the wall");
  // No wall at x=42 any more (David: use the whole building) — the
  // hall runs open to the east end wall, just the column line and a
  // header beam where the old wall stood.
  group.add(box(0.34, 0.5, 52, MAT.darkSteel, HALL.halfW, 8.3, 0));
  solid(HALL.halfW - 0.2, HALL.halfW + 0.2, 8.05, 8.55, -26, 26, "the header beam");
  const rampOpeningH = 4.4;
  const westSegs: Array<[number, number]> = [
    [-26, RAMP.zMin], [RAMP.zMax, 26],
  ];
  for (const [a, b] of westSegs) {
    group.add(wallBox(0.3, HALL.height, b - a, "#b4b7bb", "#ff6200",
      -HALL.halfW, HALL.height / 2, (a + b) / 2));
    solid(-HALL.halfW - 0.2, -HALL.halfW + 0.2, -1.2, HALL.height, a, b, "the wall");
  }
  group.add(wallBox(0.3, HALL.height - rampOpeningH, RAMP.zMax - RAMP.zMin, "#b4b7bb", "#ff6200",
    -HALL.halfW, rampOpeningH + (HALL.height - rampOpeningH) / 2,
    (RAMP.zMin + RAMP.zMax) / 2));
  solid(-HALL.halfW - 0.2, -HALL.halfW + 0.2, rampOpeningH, HALL.height,
    RAMP.zMin, RAMP.zMax, "the wall");
  // rolled-up overhead door above the ramp opening + frame
  // clean corner posts + caps at all four building corners
  for (const cx of [-HALL.halfW, HALL.halfW]) {
    for (const cz of [HALL.north, HALL.south]) {
      group.add(box(0.46, HALL.height, 0.46, MAT.darkSteel, cx, HALL.height / 2, cz));
      group.add(box(0.6, 0.18, 0.6, MAT.steel, cx, HALL.height + 0.05, cz));
    }
  }
  const rampDoor = box(0.24, 0.9, RAMP.zMax - RAMP.zMin, MAT.steel,
    -HALL.halfW + 0.25, rampOpeningH - 0.2, (RAMP.zMin + RAMP.zMax) / 2);
  group.add(rampDoor);
  for (const zz of [RAMP.zMin, RAMP.zMax]) {
    group.add(box(0.4, rampOpeningH, 0.4, MAT.darkSteel, -HALL.halfW, rampOpeningH / 2, zz));
    bollard(group, -HALL.halfW + 0.9, zz + (zz === RAMP.zMin ? 0.7 : -0.7));
  }
  const rampSign = sign(["CUSTOMER PICKUP", "REVERSE DOWN — LOAD UPHILL"], "#4d148c", "#ffffff", 5.2, 1.0, "#ff6200");
  rampSign.position.set(-HALL.halfW + 0.3, rampOpeningH + 0.85, (RAMP.zMin + RAMP.zMax) / 2);
  rampSign.rotation.y = Math.PI / 2;
  group.add(rampSign);

  // ---- ramp down to the customer yard: a solid concrete wedge.
  // Slab top surface runs from dock level at the wall (xTop, y=0) down
  // to yard level (xBot, yardY) — the same line groundY() reports, so
  // wheels, forks and feet ride the visible surface with no clipping.
  const rampLen = Math.hypot(RAMP.xTop - RAMP.xBot, RAMP.yardY);
  const rampAngle = Math.atan2(-RAMP.yardY, RAMP.xTop - RAMP.xBot);
  const rampMidX = (RAMP.xTop + RAMP.xBot) / 2;
  const rampMidZ = (RAMP.zMin + RAMP.zMax) / 2;
  const concrete = new THREE.MeshStandardMaterial({ color: 0x5c5f63, roughness: 0.92 });
  const concreteDark = new THREE.MeshStandardMaterial({ color: 0x494c50, roughness: 0.95 });
  const rampSlab = box(rampLen, 0.22, RAMP.zMax - RAMP.zMin, concrete,
    rampMidX, RAMP.yardY / 2 - 0.11, rampMidZ);
  rampSlab.rotation.z = rampAngle; // east (dock) end up, west (yard) end down
  rampSlab.receiveShadow = true;
  group.add(rampSlab);
  // solid cheek walls closing the sides of the wedge down to the yard
  for (const zz of [RAMP.zMin - 0.15, RAMP.zMax - 0.15]) {
    const shape = new THREE.Shape();
    shape.moveTo(RAMP.xTop, 0);
    shape.lineTo(RAMP.xBot, RAMP.yardY);
    shape.lineTo(RAMP.xBot, RAMP.yardY - 0.25);
    shape.lineTo(RAMP.xTop, RAMP.yardY - 0.25);
    shape.closePath();
    const cheek = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false }),
      concreteDark,
    );
    cheek.position.z = zz;
    cheek.receiveShadow = true;
    group.add(cheek);
  }
  // transition plates where the slope meets dock floor and yard pad
  group.add(box(0.9, 0.04, RAMP.zMax - RAMP.zMin, MAT.steel,
    RAMP.xTop + 0.3, 0.02, rampMidZ));
  group.add(box(0.9, 0.04, RAMP.zMax - RAMP.zMin, MAT.steel,
    RAMP.xBot - 0.3, RAMP.yardY + 0.02, rampMidZ));
  // traction strips across the slope + painted edge lines along it
  for (let i = 0; i < 8; i++) {
    const t = (i + 0.5) / 8;
    const sx = RAMP.xTop + (RAMP.xBot - RAMP.xTop) * t;
    const strip = box(0.34, 0.025, RAMP.zMax - RAMP.zMin - 0.7, MAT.darkSteel,
      sx, groundY(sx) + 0.012, rampMidZ);
    strip.rotation.z = rampAngle;
    group.add(strip);
  }
  for (const zz of [RAMP.zMin + 0.62, RAMP.zMax - 0.62]) {
    const line = box(rampLen, 0.02, 0.14,
      new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.8 }),
      rampMidX, RAMP.yardY / 2 + 0.012, zz);
    line.rotation.z = rampAngle;
    group.add(line);
  }
  // raised curbs along both edges — you feel these before the rails
  for (const zz of [RAMP.zMin + 0.16, RAMP.zMax - 0.16]) {
    const curb = box(rampLen, 0.2, 0.24, MAT.yellowPaint,
      rampMidX, RAMP.yardY / 2 + 0.08, zz);
    curb.rotation.z = rampAngle;
    group.add(curb);
  }
  // guard rails down both sides, following the slope
  for (const zz of [RAMP.zMin + 0.16, RAMP.zMax - 0.16]) {
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      const px = RAMP.xTop + (RAMP.xBot - RAMP.xTop) * t;
      group.add(cyl(0.045, 0.045, 0.95, MAT.yellowPaint, px, groundY(px) + 0.55, zz, 10));
    }
    for (const h of [1.0, 0.55]) {
      const rail = cyl(0.04, 0.04, rampLen, MAT.yellowPaint,
        rampMidX, RAMP.yardY / 2 + h, zz, 10);
      rail.rotation.z = Math.PI / 2 + rampAngle;
      group.add(rail);
    }
  }
  const yardPad = box(27, 0.12, 56,
    new THREE.MeshStandardMaterial({ color: 0x4c4f52, roughness: 0.95 }),
    -55.5, RAMP.yardY - 0.06, 0);
  group.add(yardPad);
  // customer parking box + safe-zone box painted on the yard
  const paintLine = (w: number, d: number, x: number, z: number, color: number) => {
    const m = box(w, 0.015, d, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }),
      x, RAMP.yardY + 0.01, z);
    m.castShadow = false;
    group.add(m);
  };
  paintLine(3.4, 0.16, CUSTOMER_SPOT.x, CUSTOMER_SPOT.z - 4.6, 0xffffff);
  paintLine(3.4, 0.16, CUSTOMER_SPOT.x, CUSTOMER_SPOT.z + 4.6, 0xffffff);
  paintLine(0.16, 9.4, CUSTOMER_SPOT.x - 1.7, CUSTOMER_SPOT.z, 0xffffff);
  paintLine(0.16, 9.4, CUSTOMER_SPOT.x + 1.7, CUSTOMER_SPOT.z, 0xffffff);
  paintLine(2.6, 0.16, SAFE_ZONE.x, SAFE_ZONE.z - 1.3, 0x2ecc71);
  paintLine(2.6, 0.16, SAFE_ZONE.x, SAFE_ZONE.z + 1.3, 0x2ecc71);
  paintLine(0.16, 2.7, SAFE_ZONE.x - 1.3, SAFE_ZONE.z, 0x2ecc71);
  paintLine(0.16, 2.7, SAFE_ZONE.x + 1.3, SAFE_ZONE.z, 0x2ecc71);
  const safeSign = sign(["CUSTOMERS", "WAIT HERE"], "#1e6b46", "#ffffff", 1.7, 0.95);
  safeSign.position.set(SAFE_ZONE.x + 1.7, RAMP.yardY + 1.5, SAFE_ZONE.z);
  safeSign.rotation.y = Math.PI / 2;
  group.add(safeSign);
  group.add(cyl(0.04, 0.04, 1.5, MAT.steel, SAFE_ZONE.x + 1.7, RAMP.yardY + 0.75, SAFE_ZONE.z, 8));
  const willCallSign = sign(["WILL CALL", "CUSTOMER PICKUP"], "#ff6200", "#ffffff", 3.6, 1.1);
  willCallSign.position.set(-HALL.halfW - 0.3, 3.4, (RAMP.zMin + RAMP.zMax) / 2);
  willCallSign.rotation.y = -Math.PI / 2;
  group.add(willCallSign);
  // yard floodlights: twin heads, halo, and a visible light cone
  for (const [lx, lz] of [[-52, 2], [-52, 20], [-64, 10]] as const) {
    group.add(cyl(0.07, 0.09, 6.2, MAT.darkSteel, lx, RAMP.yardY + 3.1, lz, 10));
    group.add(box(0.9, 0.1, 0.12, MAT.darkSteel, lx, RAMP.yardY + 6.32, lz));
    for (const s of [-1, 1]) {
      const head = box(0.34, 0.2, 0.26, MAT.headlamp,
        lx + s * 0.3, RAMP.yardY + 6.22, lz);
      head.rotation.x = 0.5;
      group.add(head);
    }
    const halo = glowSprite(2.2, 0xffc37a, 0.25);
    halo.position.set(lx, RAMP.yardY + 6.2, lz);
    group.add(halo);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(3.6, 6.1, 22, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffc37a, transparent: true, opacity: 0.05,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    cone.position.set(lx, RAMP.yardY + 3.15, lz);
    cone.castShadow = false;
    cone.receiveShadow = false;
    group.add(cone);
    puddle(group, lx + 1.5, RAMP.yardY + 0.045, lz + 2, 2.6, 1.4, 0x35404e);
  }
  // Clerestory windows all the way round the WHOLE building
  // (David: full building with windows, parts were missing) —
  // framed panes with mullions on both long walls and both end
  // walls, inside and out, at the same rhythm. The old set only
  // covered the south wall and a stub of the north-east.
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x2c3e50, emissive: 0x8fb6d9, emissiveIntensity: 0.55, roughness: 0.2, metalness: 0.4,
  });
  const winFrame = MAT.darkSteel;
  const windowUnit = (
    x: number, z: number, rotY: number,
  ) => {
    const u = new THREE.Group();
    u.position.set(x, 7.2, z);
    u.rotation.y = rotY;
    const pane = box(5.4, 1.6, 0.06, winMat, 0, 0, 0);
    pane.castShadow = false;
    u.add(pane);
    // frame + mullions, both faces read finished
    for (const fy of [-0.83, 0.83]) {
      u.add(box(5.56, 0.09, 0.12, winFrame, 0, fy, 0));
    }
    for (const fx of [-2.74, 2.74]) {
      u.add(box(0.09, 1.74, 0.12, winFrame, fx, 0, 0));
    }
    for (const fx of [-1.8, -0.9, 0, 0.9, 1.8]) {
      u.add(box(0.055, 1.6, 0.1, winFrame, fx, 0, 0));
    }
    u.add(box(5.4, 0.055, 0.1, winFrame, 0, 0, 0));
    group.add(u);
  };
  for (let i = 0; i < 13; i++) {
    const x = -37.8 + i * 8.4;
    windowUnit(x, HALL.south - 0.18, 0);
    windowUnit(x, HALL.north + 0.18, 0);
  }
  for (let i = 0; i < 6; i++) {
    const z = -21 + i * 8.4;
    windowUnit(BUILDING.east - 0.18, z, Math.PI / 2);
    if (z < 2 || z > 16) windowUnit(-HALL.halfW + 0.18, z, Math.PI / 2);
  }
  // personnel doors + canopies on the long walls (east stretch
  // had none — blank wall where people would come and go)
  for (const [dx, dz, rotY] of [
    [52, HALL.north + 0.2, 0], [64, HALL.south - 0.2, Math.PI],
    [-34, HALL.north + 0.2, 0],
  ] as const) {
    const d = new THREE.Group();
    d.position.set(dx, 0, dz);
    d.rotation.y = rotY;
    d.add(rbox(1.05, 2.2, 0.09, mat(0x37424e, 0.55, 0.4), 0, 1.1, 0, 0.02));
    d.add(box(0.34, 0.5, 0.03, winMat, 0, 1.62, -0.055));
    d.add(ball(0.035, MAT.chrome, 0.4, 1.05, -0.08));
    const canopy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 1.7, 20, 1, true,
        Math.PI * 0.55, Math.PI * 0.22),
      new THREE.MeshStandardMaterial({
        color: 0x37424e, roughness: 0.55, metalness: 0.5,
        side: THREE.DoubleSide,
      }));
    canopy.rotation.z = Math.PI / 2;
    canopy.position.set(0, 1.55, 0.1);
    canopy.castShadow = true;
    d.add(canopy);
    const exit = sign(["EXIT"], "#c0272d", "#ffffff", 0.62, 0.3);
    exit.position.set(0, 2.72, -0.1);
    exit.rotation.y = Math.PI;
    d.add(exit);
    group.add(d);
  }
  // corner trim + downspouts so the shell reads finished outside
  for (const [cx, cz] of [
    [-42, -26], [-42, 26], [70, -26], [70, 26],
  ] as const) {
    group.add(cyl(0.24, 0.24, HALL.height, MAT.darkSteel,
      cx, HALL.height / 2, cz, 18));
  }
  for (const dx of [-30, -6, 18, 42, 66]) {
    for (const dz of [HALL.north - 0.32, HALL.south + 0.32]) {
      group.add(cyl(0.07, 0.07, HALL.height, MAT.steel,
        dx, HALL.height / 2, dz, 10));
      group.add(cyl(0.07, 0.07, 0.7, MAT.steel,
        dx, 0.35, dz + (dz < 0 ? -0.3 : 0.3), 10));
    }
  }

  // Wall girts + pilasters so the corrugated walls read as structure.
  // Girts sit ABOVE door height (never across a door opening) and
  // pilasters land between doors on both long walls.
  for (const wz of [HALL.north + 0.22, HALL.south - 0.22]) {
    const south = wz > 0;
    for (const gy of [4.6, 7.0]) {
      // south girts run east of the office only — never across its door
      group.add(box(112, 0.16, 0.1, MAT.steel, 14, gy, wz));
    }
    // north pilasters between playable doors; south between south doors
    const px0 = south ? -21 : -33;
    for (let x = px0; x <= 69; x += 6) {
      group.add(box(0.24, HALL.height, 0.14, MAT.steel, x, HALL.height / 2, wz));
    }
  }
  // end-wall girts + pilasters (east/west), clear of the ramp opening
  for (const wx of [-HALL.halfW + 0.22, BUILDING.east - 0.22]) {
    for (const gy of [4.6, 7.0]) {
      group.add(box(0.1, 0.16, 52, MAT.steel, wx, gy, 0));
    }
    for (let z = -24; z <= 24; z += 8) {
      if (wx < 0 && z > 2 && z < 18) continue; // ramp doorway
      group.add(box(0.14, HALL.height, 0.24, MAT.steel, wx, HALL.height / 2, z));
    }
  }

  // ---- trusses, high-bay lights, ceiling fans (the light-gray roof
  // deck itself is built with the terminal site, spanning the whole
  // long building)
  const trussMat = MAT.darkSteel;
  for (let x = -39; x <= 67; x += 7.8) {
    group.add(box(0.22, 0.22, 52, trussMat, x, 8.55, 0));
    group.add(box(0.18, 0.18, 52, trussMat, x, 7.75, 0));
    solid(x - 0.16, x + 0.16, 7.6, 8.7, -26, 26, "a roof truss");
    for (let z = -24; z <= 24; z += 6) {
      group.add(box(0.1, 0.8, 0.1, trussMat, x, 8.15, z));
      const diag = rodBetween(
        new THREE.Vector3(x, 7.8, z),
        new THREE.Vector3(x, 8.5, z + 3),
        0.045, trussMat,
      );
      group.add(diag);
    }
  }
  const dockLights: WarehouseRig["dockLights"] = [];
  let lampIdx = 0;
  for (let x = -36; x <= 60; x += 12) {
    for (const z of [-16, 0, 16]) {
      group.add(cyl(0.03, 0.03, 1.1, MAT.darkSteel, x, 8.0, z, 8));
      group.add(cyl(0.34, 0.46, 0.3, MAT.steel, x, 7.4, z, 20));
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfff1d6, emissive: 0xffb45e,
        emissiveIntensity: 3.0, roughness: 0.3,
      });
      const bulb = cyl(0.3, 0.3, 0.05, bulbMat, x, 7.24, z, 20);
      bulb.castShadow = false;
      group.add(bulb);
      const halo = glowSprite(1.8, 0xffb45e, 0.22);
      halo.position.set(x, 7.2, z);
      group.add(halo);
      // fake volumetric cone: warm sodium pools you can see
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xffc37a, transparent: true, opacity: 0.06,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(3.4, 7.1, 24, 1, true), coneMat);
      cone.position.set(x, 3.65, z);
      cone.castShadow = false;
      cone.receiveShadow = false;
      group.add(cone);
      // real light on a subset (perf): warm pools over the dock
      let light: THREE.PointLight | null = null;
      if ((x === -24 || x === 0 || x === 24) && z !== 0) {
        light = new THREE.PointLight(0xffb45e, 68, 38, 1.8);
        light.position.set(x, 6.9, z);
        group.add(light);
      }
      solid(x - 0.45, x + 0.45, 7.05, 7.65, z - 0.45, z + 0.45, "a high-bay light");
      dockLights.push({
        bulb: bulbMat, cone: coneMat, light, phase: lampIdx * 0.37,
        meshes: [bulb, cone],
      });
      lampIdx += 1;
    }
  }
  for (const fx of [-24, 0, 24, 48]) {
    const fan = new THREE.Group();
    fan.position.set(fx, 7.0, -6);
    fan.add(cyl(0.05, 0.05, 0.62, MAT.darkSteel, 0, 0.46, 0, 8));
    fan.add(cyl(0.32, 0.32, 0.34, MAT.steel, 0, 0, 0, 18));
    for (let i = 0; i < 6; i++) {
      const blade = box(2.5, 0.03, 0.34, MAT.steel, 1.55, 0, 0);
      const holder = new THREE.Group();
      holder.rotation.y = (i / 6) * Math.PI * 2;
      blade.rotation.x = 0.18;
      holder.add(blade);
      fan.add(holder);
    }
    group.add(fan);
    fans.push(fan);
    solid(fx - 2.9, fx + 2.9, 6.75, 7.3, -8.9, -3.1, "a ceiling fan");
  }

  // ---- columns with yellow bases + bollards
  const colMat = new THREE.MeshStandardMaterial({
    color: 0x6b7076, roughness: 0.5, metalness: 0.7,
  });
  for (const cx of [-28, -14, 14, 28, 42, 56]) {
    for (const cz of [-12, 12]) {
      group.add(rbox(0.42, HALL.height, 0.42, colMat, cx, HALL.height / 2, cz, 0.07));
      group.add(rbox(0.5, 1.1, 0.5, new THREE.MeshStandardMaterial({
        color: 0xf5c518, roughness: 0.55,
      }), cx, 0.55, cz, 0.09));
      colliders.push({ minX: cx - 0.35, maxX: cx + 0.35, minZ: cz - 0.35, maxZ: cz + 0.35, top: HALL.height });
      bollard(group, cx + 0.75, cz + 0.75);
      bollard(group, cx - 0.75, cz - 0.75);
    }
  }

  // ---- dock doors + trailers
  const trailerTex = trailerSideTex();
  const trailerBump = trailerTex.clone();
  trailerBump.colorSpace = THREE.NoColorSpace;
  trailerBump.needsUpdate = true;
  const trailerSide = new THREE.MeshStandardMaterial({
    map: trailerTex, roughness: 0.46, metalness: 0.3,
    envMapIntensity: 1.05,
    ...(isLowDetail() ? {} : { bumpMap: trailerBump, bumpScale: 0.45 }),
  });
  // interior liner: paneled walls with seams, rub-rail line and
  // scuffed lower panels, so the back/sides of the trailer read
  // as a solid finished van from the dock — not flat grey sheets
  // with posts floating on them (David's unloading screenshot)
  const trailerInner = new THREE.MeshStandardMaterial({
    map: canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = "#cfccc2";
      g.fillRect(0, 0, w, h);
      for (let px = 0; px < w; px += 64) {
        const grad = g.createLinearGradient(px, 0, px + 64, 0);
        grad.addColorStop(0, "rgba(0,0,0,0.14)");
        grad.addColorStop(0.18, "rgba(255,255,255,0.10)");
        grad.addColorStop(1, "rgba(0,0,0,0.10)");
        g.fillStyle = grad;
        g.fillRect(px, 0, 64, h);
        g.fillStyle = "rgba(70,68,60,0.55)";
        g.fillRect(px, 0, 2, h);
        // rivet rows down each panel seam
        g.fillStyle = "rgba(90,88,80,0.8)";
        for (let ry = 12; ry < h; ry += 28) {
          g.beginPath(); g.arc(px + 7, ry, 2.2, 0, Math.PI * 2); g.fill();
        }
      }
      // horizontal rub rail + scuffed kick zone at the bottom
      g.fillStyle = "rgba(96,94,86,0.85)";
      g.fillRect(0, h * 0.62, w, 5);
      g.fillStyle = "rgba(255,255,255,0.25)";
      g.fillRect(0, h * 0.62 + 5, w, 2);
      const kick = g.createLinearGradient(0, h * 0.78, 0, h);
      kick.addColorStop(0, "rgba(74,64,50,0.05)");
      kick.addColorStop(1, "rgba(74,64,50,0.45)");
      g.fillStyle = kick;
      g.fillRect(0, h * 0.78, w, h * 0.22);
      for (let i = 0; i < 46; i++) {
        g.strokeStyle = `rgba(60,52,40,${0.10 + rnd() * 0.22})`;
        g.lineWidth = 1 + rnd() * 2;
        const sx = rnd() * w, sy = h * 0.55 + rnd() * h * 0.45;
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + rr(-46, 46), sy + rr(-7, 7));
        g.stroke();
      }
    }, [4, 1]),
    roughness: 0.78, metalness: 0.15, side: THREE.DoubleSide,
  });
  const trailerFloorMat = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = "#8f7350";
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 36) {
        g.fillStyle = `rgba(60,42,22,${0.25 + rnd() * 0.3})`;
        g.fillRect(x, 0, 3, h);
        g.fillStyle = "rgba(255,240,210,0.10)";
        g.fillRect(x + 4, 0, 8, h);
      }
      for (let i = 0; i < 60; i++) {
        g.fillStyle = `rgba(40,32,24,${rnd() * 0.35})`;
        g.fillRect(rnd() * w, rnd() * h, rr(4, 30), rr(3, 10));
      }
    }, [1, 3]),
    roughness: 0.9,
  });

  const etrackMat = new THREE.MeshStandardMaterial({
    map: canvasTex(64, 512, (g, w, h) => {
      g.fillStyle = "#9aa1a8";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#23262b";
      for (let y = 14; y < h - 20; y += 42) {
        g.beginPath();
        g.roundRect(w / 2 - 11, y, 22, 26, 9);
        g.fill();
      }
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(4, 0, 5, h);
    }, [1, 3]),
    roughness: 0.4, metalness: 0.8,
  });

  for (const def of DOORS) {
    const wz = doorWallZ(def);
    const dir = doorDir(def); // outward: -1 north, +1 south
    const faceRot = dir > 0 ? Math.PI : 0; // signs face into the hall
    // door frame + number sign + bumpers + dock plate
    group.add(rbox(3.9, 0.35, 0.42, MAT.darkSteel, def.x, 4.0, (wz - dir * 0.05), 0.06));
    for (const s of [-1, 1]) {
      group.add(rbox(0.32, 4.05, 0.42, MAT.darkSteel, def.x + s * 1.88, 2.0, (wz - dir * 0.05), 0.06));
      group.add(rbox(0.34, 0.55, 0.24, MAT.rubber, def.x + s * 1.35, 0.35, (wz + dir * 0.28), 0.07));
      bollard(group, def.x + s * 2.15, (wz - dir * 1.15));
    }
    // ONE sign per door: number + role together (David: signs
    // are cluttered — no stacked number sign under a role sign).
    // Assignments are randomized each shift; engine toggles which
    // sign shows. Closed doors show no sign (number is painted
    // on the shutter).
    const inSign = sign([`DOOR ${def.num}`, "INBOUND — UNLOAD + SORT"],
      "#ff6200", "#ffffff", 4.2, 1.15);
    inSign.position.set(def.x, 5.3, (wz - dir * 0.34));
    inSign.rotation.y = faceRot;
    group.add(inSign);
    const outSign = sign([`DOOR ${def.num}`, "OUTBOUND — LOAD HERE"],
      "#23262b", "#ffb020", 4.2, 1.15);
    outSign.position.set(def.x, 5.3, (wz - dir * 0.34));
    outSign.rotation.y = faceRot;
    group.add(outSign);
    const trapSign = sign([`DOOR ${def.num}`, "TRAP — LOCAL P&D"],
      "#7a1fa2", "#ffffff", 4.2, 1.15);
    trapSign.position.set(def.x, 5.3, (wz - dir * 0.34));
    trapSign.rotation.y = faceRot;
    group.add(trapSign);
    const roleSigns = { inbound: inSign, outbound: outSign, trap: trapSign };
    inSign.visible = def.side === "north" && INBOUND_DOORS.includes(def.num);
    trapSign.visible = def.num === TRAP_DOOR;
    outSign.visible = def.side === "south";
    const plate = box(3.2, 0.05, 1.1, MAT.steel, def.x, 0.045, (wz - dir * 0.45));
    plate.rotation.x = -dir * 0.045;
    group.add(plate);
    // door tracks + rollers, bumper bolts, dock-plate ribs and hinge
    for (const s of [-1, 1]) {
      group.add(box(0.09, 4.1, 0.14, MAT.darkSteel, def.x + s * 1.72, 2.05, (wz - dir * 0.18)));
      for (const ry of [0.5, 1.7, 2.9, 3.9]) {
        const roller = cyl(0.055, 0.055, 0.05, MAT.steel, def.x + s * 1.72, ry, (wz - dir * 0.27), 12);
        roller.rotation.x = Math.PI / 2;
        group.add(roller);
      }
      for (const by of [0.32, 0.68]) {
        group.add(cyl(0.028, 0.028, 0.04, MAT.chrome, def.x + s * 1.35, by - 0.15, (wz + dir * 0.42), 8));
      }
    }
    for (let i = 0; i < 9; i++) {
      group.add(box(0.06, 0.025, 1.02, MAT.darkSteel,
        def.x - 1.4 + i * 0.35, 0.082, (wz - dir * 0.45)));
    }
    const hinge = cyl(0.035, 0.035, 3.1, MAT.darkSteel, def.x, 0.07, (wz - dir * 0.02), 12);
    hinge.rotation.z = Math.PI / 2;
    group.add(hinge);
    // dock seal pads flush with the trailer sides + top seal
    for (const s of [-1, 1]) {
      group.add(box(0.36, 3.8, 0.3, MAT.blackPlastic, def.x + s * 1.78, 1.95, (wz + dir * 0.08)));
    }
    group.add(box(3.9, 0.42, 0.3, MAT.blackPlastic, def.x, 3.92, (wz + dir * 0.08)));

    // dock lock unit + status light (red until engaged)
    const lockUnit = box(0.34, 0.85, 0.24, MAT.yellowPaint, def.x + 2.15, 0.85, (wz - dir * 0.35));
    group.add(lockUnit);
    const lockLight = cyl(0.075, 0.075, 0.07, MAT.redLamp.clone(), def.x + 2.15, 1.42, (wz - dir * 0.35), 14);
    group.add(lockLight);
    const lockSign = sign(["DOCK", "LOCK"], "#17181a", "#f5c518", 0.52, 0.34);
    lockSign.position.set(def.x + 2.15, 0.85, (wz - dir * 0.48));
    lockSign.rotation.y = faceRot;
    group.add(lockSign);
    colliders.push({
      top: 1.25,
      minX: def.x + 1.95, maxX: def.x + 2.35,
      minZ: Math.min(wz - dir * 0.15, wz - dir * 0.6),
      maxZ: Math.max(wz - dir * 0.15, wz - dir * 0.6),
    });

    const chocks = new THREE.Group();
    for (const s of [-1, 1]) {
      const chock = box(0.34, 0.24, 0.4, new THREE.MeshStandardMaterial({
        color: 0xf5c518, roughness: 0.7,
      }), def.x + s * 1.9, 0.12, (wz - dir * 0.75));
      chock.rotation.x = 0.5;
      chocks.add(chock);
    }
    chocks.visible = false;
    group.add(chocks);

    const deckBars = new THREE.Group();
    deckBars.visible = false;
    group.add(deckBars);

    // plywood deck panel (hidden until a dockhand lays it on the bars):
    // covers the rear load zone of the trailer at deck height
    const deckBoard = new THREE.Group();
    const plyMat = new THREE.MeshStandardMaterial({
      map: canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = "#c8a468";
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 46; i++) {
          g.strokeStyle = `rgba(120,84,40,${0.12 + rnd() * 0.2})`;
          g.lineWidth = 1 + rnd() * 2;
          g.beginPath();
          const y = rnd() * h;
          g.moveTo(0, y);
          g.bezierCurveTo(w * 0.3, y + rr(-6, 6), w * 0.7, y + rr(-6, 6), w, y);
          g.stroke();
        }
        g.strokeStyle = "rgba(70,48,20,0.85)";
        g.lineWidth = 7;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = "rgba(77,20,140,0.9)";
        g.font = "900 34px Arial";
        g.textAlign = "center";
        g.fillText("DECK BOARD", w / 2, h / 2);
      }),
      roughness: 0.85,
    });
    const panel = box(2.85, 0.05, 3.9, plyMat, def.x, TRAILER.deckY + 0.07, (wz + dir * 3.4));
    deckBoard.add(panel);
    for (const s of [-1, 1]) {
      deckBoard.add(box(0.08, 0.09, 3.9, MAT.woodDark,
        def.x + s * 1.36, TRAILER.deckY + 0.02, (wz + dir * 3.4)));
    }
    for (const bz of [1.6, 3.4, 5.2]) {
      deckBoard.add(box(2.8, 0.035, 0.12, MAT.woodDark,
        def.x, TRAILER.deckY + 0.028, (wz + dir * bz)));
    }
    // edge beams under the board's front/rear lips so it reads
    // supported by the bars, not floating over the load
    for (const bz of [1.52, 5.28]) {
      deckBoard.add(box(2.85, 0.13, 0.09, MAT.woodDark,
        def.x, TRAILER.deckY - 0.015, (wz + dir * bz)));
    }
    deckBoard.visible = false;
    group.add(deckBoard);

    // decking supplies staged right at the door: board stack on the west
    // side, a rack of spare decking bars on the east side
    const boardStack = { x: def.x - 2.6, z: (wz - dir * 1.6) };
    const barRack = { x: def.x + 3.35, z: (wz - dir * 1.65) };
    if (def.open) {
      const stack = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const b = box(1.15, 0.045, 2.3, plyMat, 0, 0.12 + i * 0.055, 0);
        b.rotation.y = rr(-0.03, 0.03);
        stack.add(b);
      }
      for (const sx of [-0.45, 0.45]) {
        stack.add(box(0.09, 0.09, 2.2, MAT.woodDark, sx, 0.045, 0));
      }
      stack.position.set(boardStack.x, 0, boardStack.z);
      stack.rotation.y = 0.12;
      group.add(stack);
      const stackSign = sign(["DECK", "BOARDS"], "#17181a", "#ffb020", 0.62, 0.42);
      stackSign.position.set(boardStack.x, 1.05, boardStack.z - dir * 0.4);
      stackSign.rotation.y = faceRot;
    group.add(stackSign);
      group.add(cyl(0.03, 0.03, 1.05, MAT.steel, boardStack.x, 0.52, boardStack.z - dir * 0.42, 8));
      colliders.push({
        top: 1.7,
        minX: boardStack.x - 0.75, maxX: boardStack.x + 0.75,
        minZ: boardStack.z - 1.25, maxZ: boardStack.z + 1.25,
      });
      // rack of spare decking support bars: A-frame ends, bars stacked
      // lengthwise (they're ~2.4m, trailer-width) ready to grab
      const rack = new THREE.Group();
      const barMat = new THREE.MeshStandardMaterial({
        color: 0xc7ccd1, roughness: 0.35, metalness: 0.85,
      });
      for (const ez of [-1.05, 1.05]) {
        for (const sx of [-0.32, 0.32]) {
          const leg = box(0.07, 1.0, 0.07, MAT.darkSteel, sx, 0.5, ez);
          leg.rotation.z = sx > 0 ? 0.18 : -0.18;
          rack.add(leg);
        }
        rack.add(box(0.85, 0.07, 0.07, MAT.darkSteel, 0, 0.28, ez));
        rack.add(box(0.7, 0.07, 0.07, MAT.darkSteel, 0, 0.92, ez));
      }
      for (let i = 0; i < 6; i++) {
        const bx = (i % 2 === 0 ? -0.17 : 0.17) + rr(-0.02, 0.02);
        const by = 0.36 + Math.floor(i / 2) * 0.17;
        rack.add(box(0.1, 0.13, 2.42, barMat, bx, by, rr(-0.04, 0.04)));
        for (const ez of [-1.16, 1.16]) {
          rack.add(box(0.16, 0.2, 0.12, MAT.darkSteel, bx, by, ez));
        }
      }
      // orange ratchet straps coiled on the rack end, ready to grab
      const strapMat = new THREE.MeshStandardMaterial({
        color: 0xff6200, roughness: 0.85,
      });
      for (let i = 0; i < 3; i++) {
        const coil = new THREE.Mesh(
          new THREE.TorusGeometry(0.17, 0.045, 10, 22), strapMat,
        );
        coil.position.set(0.52, 0.72 - i * 0.05, -0.7 + i * 0.55);
        coil.rotation.y = Math.PI / 2;
        rack.add(coil);
        rack.add(box(0.09, 0.14, 0.12, MAT.darkSteel, 0.52, 0.5, -0.7 + i * 0.55));
      }
      rack.position.set(barRack.x, 0, barRack.z);
      group.add(rack);
      const rackSign = sign(["DECK BARS", "+ STRAPS"], "#17181a", "#ffb020", 0.78, 0.42);
      rackSign.position.set(barRack.x, 1.35, barRack.z - dir * 0.55);
      rackSign.rotation.y = faceRot;
    group.add(rackSign);
      group.add(cyl(0.03, 0.03, 1.35, MAT.steel, barRack.x, 0.67, barRack.z - dir * 0.57, 8));
      colliders.push({
        top: 1.9,
        minX: barRack.x - 0.55, maxX: barRack.x + 0.55,
        minZ: barRack.z - 1.3, maxZ: barRack.z + 1.3,
      });
    }

    const interiorLight = new THREE.PointLight(0xfff2d8, 0, 11, 1.4);
    interiorLight.visible = false;
    interiorLight.position.set(def.x, 2.55, (wz + dir * 5));
    group.add(interiorLight);

    // building roll-up door: slatted shutter in side tracks with a
    // coil roll over the opening. Engine animates it up/down.
    const shutter = new THREE.Group();
    shutter.position.set(def.x, 0, wz + dir * 0.04);
    const shutterPanel = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 3.35, 0.09),
      new THREE.MeshStandardMaterial({
        map: rollupDoorTex(def.num), roughness: 0.55, metalness: 0.45,
      }),
    );
    shutterPanel.position.y = 1.675;
    shutterPanel.castShadow = false;
    shutterPanel.receiveShadow = true;
    shutter.add(shutterPanel);
    const shutterBottom = box(3.54, 0.14, 0.13, MAT.darkSteel, 0, -1.62, 0);
    shutterPanel.add(shutterBottom);
    const shutterRoll = cyl(0.17, 0.17, 3.5, MAT.steel, 0, 3.52, 0, 16);
    shutterRoll.rotation.z = Math.PI / 2;
    shutter.add(shutterRoll);
    for (const sx of [-1, 1]) {
      shutter.add(box(0.12, 3.5, 0.14, MAT.darkSteel, sx * 1.72, 1.75, 0));
      shutter.add(box(0.05, 3.5, 0.05, MAT.steel, sx * 1.64, 1.75, -dir * 0.05));
    }
    group.add(shutter);

    if (!def.open) {
      // no trailer: building shutter stays DOWN (animated by engine)
      for (const s of [-1, 1]) {
        group.add(box(0.12, 3.4, 0.12, MAT.darkSteel,
          def.x + s * 1.68, 1.7, wz));
      }
      // sagging safety chain + sign explains why you can't drive out
      for (let i = 0; i <= 10; i++) {
        const fx = -1.6 + i * 0.32;
        const sag = 1.02 - Math.sin((i / 10) * Math.PI) * 0.16;
        group.add(ball(0.035, MAT.yellowPaint, def.x + fx, sag, wz));
      }
      const chainSign = sign(["NO TRAILER"], "#17181a", "#f5c518", 1.1, 0.34);
      chainSign.position.set(def.x, 1.35, wz - dir * 0.06);
      chainSign.rotation.y = faceRot;
      group.add(chainSign);
      colliders.push({
        top: 4.1,
        minX: def.x - 1.55, maxX: def.x + 1.55,
        minZ: wz - 0.4, maxZ: wz + 0.4,
      });
      doors.push({
        def, roleSigns, lockLight, chocks, deckBars, deckBoard,
        boardStack, barRack, interiorLight,
        trailerGroup: new THREE.Group(), chainGroup: new THREE.Group(),
        shutter, shutterPanel, shutterRoll,
      });
      continue;
    }

    // ---- open trailer: interior box extending north (grouped so
    // party mode can hide it until the hostler spots a trailer)
    const trailerGroup = new THREE.Group();
    group.add(trailerGroup);
    const chainGroup = new THREE.Group();
    chainGroup.visible = false;
    for (let i = 0; i <= 10; i++) {
      const fx = -1.6 + i * 0.32;
      const sag = 1.02 - Math.sin((i / 10) * Math.PI) * 0.16;
      chainGroup.add(ball(0.035, MAT.yellowPaint, def.x + fx, sag, wz));
    }
    const waitSign = sign(["NO TRAILER", "HOSTLER SPOTS IT"], "#17181a", "#f5c518", 1.5, 0.5);
    waitSign.position.set(def.x, 1.5, wz - dir * 0.06);
    waitSign.rotation.y = faceRot;
    chainGroup.add(waitSign);
    group.add(chainGroup);
    const tz = wz + dir * (TRAILER.depth / 2);
    const tFloor = box(TRAILER.width, 0.09, TRAILER.depth, trailerFloorMat, def.x, 0.045, tz);
    trailerGroup.add(tFloor);
    for (const s of [-1, 1]) {
      const wall = box(0.06, TRAILER.height, TRAILER.depth, trailerInner,
        def.x + s * (TRAILER.width / 2), TRAILER.height / 2 + 0.09, tz);
      trailerGroup.add(wall);
      // exterior skin with livery (seen at glancing angles)
      const skin = new THREE.Mesh(
        new THREE.PlaneGeometry(TRAILER.depth, TRAILER.height),
        trailerSide,
      );
      skin.position.set(def.x + s * (TRAILER.width / 2 + 0.05), TRAILER.height / 2 + 0.09, tz);
      skin.rotation.y = s * Math.PI / 2;
      trailerGroup.add(skin);
      // slotted E-track rails: decking bars clip into these posts
      for (const off of RAIL_ZOFF) {
        const post = box(0.09, TRAILER.height - 0.1, 0.16, etrackMat,
          def.x + s * (TRAILER.width / 2 - 0.07), TRAILER.height / 2 + 0.04,
          (wz + dir * off));
        trailerGroup.add(post);
        for (const h of DECK_SLOTS) {
          trailerGroup.add(box(0.06, 0.07, 0.2, MAT.darkSteel,
            def.x + s * (TRAILER.width / 2 - 0.13), h, (wz + dir * off)));
        }
      }
      // galvanized rub rail, flush with the liner — not a dark
      // band floating across the wall
      trailerGroup.add(box(0.04, 0.09, TRAILER.depth - 1.2,
        mat(0xa8adb2, 0.45, 0.7),
        def.x + s * (TRAILER.width / 2 - 0.045), 1.32, tz));
      // scuff liner
      trailerGroup.add(box(0.04, 0.5, TRAILER.depth, MAT.woodDark,
        def.x + s * (TRAILER.width / 2 - 0.04), 0.34, tz));
    }
    const tRoof = rbox(TRAILER.width + 0.12, 0.07, TRAILER.depth, trailerInner,
      def.x, TRAILER.height + 0.12, tz, 0.035);
    trailerGroup.add(tRoof);
    for (const s of [-1, 1]) {
      const rail = cyl(0.06, 0.06, TRAILER.depth, MAT.steel,
        def.x + s * (TRAILER.width / 2 + 0.03), TRAILER.height + 0.1, tz, 12);
      rail.rotation.x = Math.PI / 2;
      trailerGroup.add(rail);
      trailerGroup.add(cyl(0.065, 0.065, TRAILER.height, MAT.steel,
        def.x + s * (TRAILER.width / 2 + 0.04), TRAILER.height / 2,
        wz + dir * 0.05, 12));
    }
    // roof bows, wall ribs between E-track posts, floor wear strips
    for (let i = 0; i < 9; i++) {
      const bz = wz + dir * (1.2 + i * 1.75);
      trailerGroup.add(box(TRAILER.width - 0.1, 0.09, 0.09, MAT.steel,
        def.x, TRAILER.height - 0.02, bz));
      for (const s of [-1, 1]) {
        trailerGroup.add(box(0.045, TRAILER.height - 0.15, 0.07, MAT.steel,
          def.x + s * (TRAILER.width / 2 - 0.035), TRAILER.height / 2 + 0.06, bz));
      }
    }
    // floor wear strips where the lift tires run — worn steel,
    // not black mats laid down the trailer
    for (const fx of [-0.85, 0.85]) {
      trailerGroup.add(box(0.24, 0.012, TRAILER.depth - 0.6,
        mat(0x5c564c, 0.6, 0.45), def.x + fx, 0.098, tz));
    }
    // no swing-door panels on the trailer sides (David: removed)
    for (const s of [-1, 1]) {
      // landing gear: housing + leg + foot, down on the apron
      const gearZ = wz + dir * (TRAILER.depth - 2.4);
      trailerGroup.add(box(0.2, 0.85, 0.2, MAT.darkSteel,
        def.x + s * 1.02, -0.46, gearZ));
      trailerGroup.add(box(0.13, 0.95, 0.13, MAT.steel,
        def.x + s * 1.02, -0.78, gearZ));
      trailerGroup.add(box(0.4, 0.07, 0.4, MAT.darkSteel,
        def.x + s * 1.02, RAMP.yardY + 0.04, gearZ));
      trailerGroup.add(box(0.07, 0.07, 0.9, MAT.steel,
        def.x + s * 0.72, -0.35, gearZ - dir * 0.42));
    }
    // gear cross shaft + crank handle on the east leg
    const gearZ2 = wz + dir * (TRAILER.depth - 2.4);
    const shaft = cyl(0.03, 0.03, 2.04, MAT.steel, def.x, -0.28, gearZ2, 10);
    shaft.rotation.z = Math.PI / 2;
    trailerGroup.add(shaft);
    const crank = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.02, 8, 20), MAT.darkSteel);
    crank.position.set(def.x + 1.3, -0.28, gearZ2);
    crank.rotation.y = Math.PI / 2;
    trailerGroup.add(crank);
    const nose = box(TRAILER.width, TRAILER.height, 0.08, trailerInner,
      def.x, TRAILER.height / 2 + 0.09, (wz + dir * TRAILER.depth));
    trailerGroup.add(nose);
    // nose wall finish (the back of the trailer you unload
    // toward): vertical posts, header rail, corner posts and a
    // reflective tape line, all on the interior face
    const noseFaceZ = wz + dir * (TRAILER.depth - 0.07);
    for (const fx of [-1.16, -0.58, 0, 0.58, 1.16]) {
      trailerGroup.add(box(0.09, TRAILER.height - 0.12, 0.05,
        mat(0x9aa0a4, 0.5, 0.65),
        def.x + fx, TRAILER.height / 2 + 0.06, noseFaceZ));
    }
    trailerGroup.add(box(TRAILER.width - 0.08, 0.14, 0.05,
      mat(0x9aa0a4, 0.5, 0.65),
      def.x, TRAILER.height - 0.12, noseFaceZ));
    trailerGroup.add(box(TRAILER.width - 0.08, 0.1, 0.04,
      mat(0x8a6a40, 0.85), def.x, 0.32, noseFaceZ));
    for (let i = 0; i < 6; i++) {
      trailerGroup.add(box(0.34, 0.07, 0.02,
        mat(i % 2 ? 0xf2f0ea : 0xc0272d, 0.5),
        def.x - 1.25 + i * 0.5, 0.58, noseFaceZ - dir * 0.02));
    }
    // kingpin + orange centre line on EVERY trailer (David)
    const kpZ = wz + dir * (TRAILER.depth - 1.2);
    trailerGroup.add(box(1.2, 0.07, 1.5, MAT.darkSteel, def.x, -0.02, kpZ));
    trailerGroup.add(cyl(0.05, 0.062, 0.3, MAT.chrome, def.x, -0.2, kpZ, 14));
    trailerGroup.add(cyl(0.075, 0.075, 0.07, mat(0xc0272d, 0.45, 0.3), def.x, -0.32, kpZ, 14));
    trailerGroup.add(box(0.09, 0.015, 1.6, mat(0xff6200, 0.6), def.x, -0.05, wz + dir * (TRAILER.depth - 0.6)));
    trailerGroup.add(box(0.09, 2.6, 0.015, mat(0xff6200, 0.6), def.x, 1.6, wz + dir * (TRAILER.depth + 0.05)));
    // rear frame + lights + mudflaps hint
    trailerGroup.add(box(TRAILER.width + 0.16, 0.22, 0.1, MAT.steel, def.x, TRAILER.height + 0.05, (wz + dir * 0.05)));
    for (const s of [-1, 1]) {
      trailerGroup.add(box(0.14, TRAILER.height, 0.1, MAT.steel,
        def.x + s * (TRAILER.width / 2 + 0.04), TRAILER.height / 2, (wz + dir * 0.05)));
      // hinge hardware on the rear frame (no rear lights/plate
      // on building trailers — David: they showed in the door)
      for (const hy of [0.8, 1.9, 3.0]) {
        trailerGroup.add(box(0.09, 0.22, 0.07, MAT.darkSteel,
          def.x + s * (TRAILER.width / 2 + 0.06), hy, (wz + dir * 0.02)));
      }
    }
    // decking support bars (hidden until a dockhand installs them):
    // crossbars on the logistic posts, three under the deck-board zone
    const barZ = [1.6, 3.4, 5.2, 7.0, 8.8, 10.6];
    barZ.forEach((off, i) => {
      const bz = (wz + dir * off);
      const barGroup = new THREE.Group();
      barGroup.name = `bar${i}`;
      const bar = box(TRAILER.width - 0.1, 0.09, 0.14, new THREE.MeshStandardMaterial({
        color: 0xc7ccd1, roughness: 0.35, metalness: 0.85,
      }), def.x, TRAILER.deckY, bz);
      barGroup.add(bar);
      for (const s of [-1, 1]) {
        barGroup.add(box(0.09, 0.2, 0.2, MAT.darkSteel,
          def.x + s * (TRAILER.width / 2 - 0.1), TRAILER.deckY, bz));
      }
      barGroup.visible = false;
      deckBars.add(barGroup);
    });
    const strip = box(0.18, 0.04, TRAILER.depth - 1.5, new THREE.MeshStandardMaterial({
      color: 0xfff6dd, emissive: 0xffeec4, emissiveIntensity: 2.4, roughness: 0.4,
    }), def.x, TRAILER.height - 0.06, tz);
    trailerGroup.add(strip);
    doors.push({
      def, roleSigns, lockLight, chocks, deckBars, deckBoard,
      boardStack, barRack, interiorLight, trailerGroup, chainGroup,
      shutter, shutterPanel, shutterRoll,
    });
  }

  // ---- staging lanes (south-center, open floor) + lane numbers on posts.
  // Lanes sit between the travel aisle and the pedestrian walkway,
  // clear of the rework zone (west) and forklift parking (east).
  for (let i = 0; i < 7; i++) {
    const lx = -28.8 + i * 9.6;
    laneBox(group, lx, 17.6, 8.2, 6.4, 0xf5c518);
    // no LANE pole signs (David: clutter) — painted boxes only
  }
  // main travel aisle lines
  floorLine(group, 14, 13.6, 108, 0.14, 0xffffff);
  floorLine(group, 14, -19.5, 108, 0.14, 0xffffff);
  // east-end staging bays so the whole building reads as working dock
  for (const lx of [48, 58.5]) {
    laneBox(group, lx, 17.6, 8.2, 6.4, 0xf5c518);
    laneBox(group, lx, -14.5, 8.2, 6.4, 0x2e7fc2);
  }
  const eastDockSign = sign(["EAST DOCK", "DOORS 27-32 · 50-56"], "#23262b", "#f5c518", 5.2, 1.4);
  eastDockSign.position.set(BUILDING.east - 0.34, 5.6, 8);
  eastDockSign.rotation.y = -Math.PI / 2;
  group.add(eastDockSign);
  for (const def of DOORS) {
    const lz = doorHallZ(def, 3.5);
    floorLine(group, def.x - 2.3, lz, 0.12, 6.5, 0xf5c518);
    floorLine(group, def.x + 2.3, lz, 0.12, 6.5, 0xf5c518);
  }
  // ---- each outbound door's own drop-off area: a hatched painted
  // box in front of the trailer with its door number on the floor.
  // The engine hangs the owner's name over it (YOU / MARCUS / SAM /
  // a co-op teammate) so everyone can see whose area is whose.
  for (const def of DOORS) {
    if (def.side !== "south") continue;
    const dz = dropZoneFor(def);
    laneBox(group, dz.x, dz.z, dz.halfW * 2, dz.halfD * 2, 0xff6200);
    // corner ticks so the box reads at a glance from the aisle
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        floorLine(group, dz.x + sx * (dz.halfW - 0.35), dz.z + sz * dz.halfD,
          0.7, 0.3, 0xff6200);
        floorLine(group, dz.x + sx * dz.halfW, dz.z + sz * (dz.halfD - 0.35),
          0.3, 0.7, 0xff6200);
      }
    }
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(3.9, 1.05),
      new THREE.MeshBasicMaterial({
        map: canvasTex(512, 140, (g, w, h) => {
          g.clearRect(0, 0, w, h);
          g.fillStyle = "rgba(255,98,0,0.92)";
          g.font = "900 64px Arial";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(`DROP-OFF ${def.num}`, w / 2, h / 2);
        }),
        transparent: true, depthWrite: false,
      }),
    );
    label.rotation.x = -Math.PI / 2;
    label.rotation.z = Math.PI; // readable driving south toward the door
    label.position.set(dz.x, 0.02, dz.z + dz.halfD - 0.62);
    label.renderOrder = 2;
    group.add(label);
  }
  // pedestrian walkway (green) along south + crosswalk at scanner
  floorLine(group, 14, 24.6, 110, 1.7, 0x1e6b46);
  for (let i = 0; i < 6; i++) {
    floorLine(group, SCANNER.x - 2.2 + i * 0.9, 12.4, 0.5, 2.6, 0xffffff);
  }
  // rework zone + park spot
  laneBox(group, REWORK.x, REWORK.z, 5.6, 6.4, 0xc0272d);
  // hazmat spill containment pad: bermed, diamond-placarded
  laneBox(group, HAZMAT_PAD.x, HAZMAT_PAD.z, 5.6, 5.6, 0xf5c518);
  const bermMat = new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.8 });
  for (const [bx, bz, bw, bd] of [
    [HAZMAT_PAD.x, HAZMAT_PAD.z - 2.7, 5.6, 0.28],
    [HAZMAT_PAD.x, HAZMAT_PAD.z + 2.7, 5.6, 0.28],
    [HAZMAT_PAD.x - 2.7, HAZMAT_PAD.z, 0.28, 5.6],
    [HAZMAT_PAD.x + 2.7, HAZMAT_PAD.z, 0.28, 5.6],
  ] as const) {
    group.add(box(bw, 0.22, bd, bermMat, bx, 0.11, bz));
  }
  const hzSign = sign(["HAZMAT", "CONTAINMENT"], "#17181a", "#f5c518", 2.8, 1.1);
  hzSign.position.set(HAZMAT_PAD.x, 2.4, HAZMAT_PAD.z + 3.3);
  group.add(hzSign);
  group.add(cyl(0.04, 0.04, 2.2, MAT.steel, HAZMAT_PAD.x, 1.1, HAZMAT_PAD.z + 3.32, 8));
  // no collider on the pad itself: the berm is ankle-high and you
  // have to drive onto it to set leaking hazmat down
  const rwSign = sign(["REWORK", "OVERWEIGHT"], "#c0272d", "#ffffff", 2.6, 1.1);
  rwSign.position.set(REWORK.x, 2.6, REWORK.z + 3.4);
  rwSign.rotation.y = Math.PI;
  group.add(rwSign);
  group.add(cyl(0.04, 0.04, 2.6, MAT.steel, REWORK.x, 1.3, REWORK.z + 3.42, 8));
  laneBox(group, PARK_SPOT.x, PARK_SPOT.z, 5.6, 6.4, 0x2e7fc2);
  const parkSign = sign(["FORKLIFT", "PARKING"], "#1f4e79", "#ffffff", 2.4, 1.05);
  parkSign.position.set(PARK_SPOT.x, 2.6, PARK_SPOT.z + 3.4);
  parkSign.rotation.y = Math.PI;
  group.add(parkSign);
  group.add(cyl(0.04, 0.04, 2.6, MAT.steel, PARK_SPOT.x, 1.3, PARK_SPOT.z + 3.42, 8));

  // ---- DWS dimension scanner arch + scale platform
  const scanner = new THREE.Group();
  scanner.position.set(SCANNER.x, 0, SCANNER.z);
  // flush-mounted scale plate — wheels roll over it, no clipping lip
  const scale = box(3.4, 0.03, 4.6, MAT.steel, 0, 0.015, 0);
  scanner.add(scale);
  for (let i = 0; i < 7; i++) {
    scanner.add(box(3.3, 0.012, 0.07, MAT.darkSteel, 0, 0.034, -1.95 + i * 0.65));
  }
  for (const sx of [-1.55, 1.55]) {
    for (const sz of [-2.15, 2.15]) {
      scanner.add(cyl(0.09, 0.11, 0.05, MAT.darkSteel, sx, 0.03, sz, 14));
    }
  }
  for (const s of [-1, 1]) {
    scanner.add(box(0.16, 0.1, 4.6, new THREE.MeshStandardMaterial({
      color: 0xf5c518, roughness: 0.6,
    }), s * 1.66, 0.05, 0));
    scanner.add(rbox(0.34, 3.6, 0.5, MAT.purplePaint, s * 2.05, 1.8, 0, 0.09));
    scanner.add(box(0.2, 0.5, 0.34, MAT.darkSteel, s * 1.84, 2.5, 0)); // sensor head
    scanner.add(box(0.2, 0.5, 0.34, MAT.darkSteel, s * 1.84, 1.3, 0));
    for (const sy of [1.3, 2.5]) {
      const lens = cyl(0.055, 0.065, 0.05, mat(0x7a1020, 0.25, 0.4), s * 1.72, sy, 0, 14);
      lens.rotation.z = Math.PI / 2;
      scanner.add(lens);
      scanner.add(ball(0.022, MAT.greenLamp, s * 1.74, sy + 0.18, 0.12));
    }
    scanner.add(hose(
      [[s * 2.05, 3.4, 0.18], [s * 2.2, 2.2, 0.3], [s * 2.12, 0.9, 0.26], [s * 2.3, 0.15, 0.7]],
      0.025, MAT.rubber,
    ));
    bollard(scanner, s * 2.5, 2.2);
    bollard(scanner, s * 2.5, -2.2);
    colliders.push({
      top: 3.65,
      minX: SCANNER.x + s * 2.05 - 0.3, maxX: SCANNER.x + s * 2.05 + 0.3,
      minZ: SCANNER.z - 0.4, maxZ: SCANNER.z + 0.4,
    });
  }
  scanner.add(rbox(4.5, 0.5, 0.56, MAT.purplePaint, 0, 3.75, 0, 0.12));
  solid(SCANNER.x - 2.25, SCANNER.x + 2.25, 3.45, 4.05,
    SCANNER.z - 0.32, SCANNER.z + 0.32, "the scanner arch");
  const dwsSign = sign(["WEIGH + DIMENSION", "STOP ON SCALE"], "#4d148c", "#ffffff", 3.6, 0.78, "#ff6200");
  dwsSign.position.set(0, 3.75, 0.3);
  scanner.add(dwsSign);
  const dwsSign2 = dwsSign.clone();
  dwsSign2.rotation.y = Math.PI;
  dwsSign2.position.z = -0.3;
  scanner.add(dwsSign2);
  for (let i = 0; i < 5; i++) {
    scanner.add(box(0.24, 0.18, 0.3, MAT.darkSteel, -1.4 + i * 0.7, 3.42, 0));
  }
  // laser curtain (shown while scanning)
  const scannerLasers = new THREE.Group();
  const laserMat = new THREE.MeshBasicMaterial({
    color: 0xff2a2a, transparent: true, opacity: 0.35,
    side: THREE.DoubleSide, depthWrite: false,
  });
  for (let i = 0; i < 7; i++) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 0.035), laserMat);
    beam.position.set(0, 0.35 + i * 0.45, 0);
    scannerLasers.add(beam);
  }
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 3.3), new THREE.MeshBasicMaterial({
    color: 0xff2a2a, transparent: true, opacity: 0.07,
    side: THREE.DoubleSide, depthWrite: false,
  }));
  sheet.position.y = 1.8;
  scannerLasers.add(sheet);
  scannerLasers.visible = false;
  scanner.add(scannerLasers);
  // status tower light on the arch corner
  scanner.add(cyl(0.03, 0.03, 0.5, MAT.darkSteel, 2.05, 4.25, 0, 10));
  scanner.add(cyl(0.07, 0.07, 0.13, MAT.redLamp, 2.05, 4.56, 0, 14));
  scanner.add(cyl(0.07, 0.07, 0.13, MAT.amberBeacon, 2.05, 4.42, 0, 14));
  scanner.add(cyl(0.07, 0.07, 0.13, MAT.greenLamp, 2.05, 4.28, 0, 14));
  // readout post
  scanner.add(cyl(0.05, 0.05, 1.5, MAT.darkSteel, 2.85, 0.75, 1.6, 10));
  const scannerScreen = box(0.85, 0.6, 0.07, new THREE.MeshStandardMaterial({
    map: canvasTex(256, 180, (g, w, h) => {
      g.fillStyle = "#0b1f16";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#37e08b";
      g.font = "800 30px monospace";
      g.fillText("DWS READY", 18, 48);
      g.font = "700 24px monospace";
      g.fillText("WT ---- LB", 18, 96);
      g.fillText("DIM --x--x--", 18, 134);
    }),
    emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4,
  }), 2.85, 1.72, 1.6);
  scannerScreen.rotation.y = -0.5;
  scannerScreen.rotation.x = -0.12;
  scanner.add(scannerScreen);
  group.add(scanner);
  laneBox(group, SCANNER.x, SCANNER.z, 5.6, 6.2, 0xff6200);

  // No racking, no partitions: this is an open cross-dock. The end
  // walls carry signage, extinguishers and staged supplies only, and
  // the whole floor between the door rows stays clear for travel.
  const westSign = sign(["OPEN DOCK", "KEEP LANES CLEAR"], "#23262b", "#f5c518", 4.2, 1.3);
  westSign.position.set(-HALL.halfW + 0.34, 5.6, -12);
  westSign.rotation.y = Math.PI / 2;
  group.add(westSign);
  const eastSign = sign(["SCAN", "EVERYTHING"], "#4d148c", "#ffffff", 3.6, 1.3, "#ff6200");
  eastSign.position.set(BUILDING.east - 0.34, 5.6, -6);
  eastSign.rotation.y = -Math.PI / 2;
  group.add(eastSign);

  // ---- walk-in office at the southwest end (dispatch, time clock,
  // break area, manager offices) + guard bollards along its dock face
  const officeDoors = buildOffice(group, colliders, airSolids);
  for (const bx of [-40.5, -38.8, -31.2, -29.5]) bollard(group, bx, 24.7);

  // ---- safety signage + props
  const safety1 = sign(["SAFETY FIRST", "SEATBELT ON"], "#f5c518", "#17181a", 3.4, 1.5);
  safety1.position.set(-12, 5.1, HALL.north + 0.34);
  group.add(safety1);
  // No SPEED LIMIT sign: the lift is governed at 8 mph (David).
  // south wall stays clean: door signs only (David: cluttered).
  // The FREIGHTLIFE banner + NO RIDERS sign overlapped them.

  // stretch wrapper, cones (pallet stacks removed — David:
  // no skids sitting on the dock to hit)
  const wrapper = new THREE.Group();
  wrapper.position.set(37.5, 0, 12);
  wrapper.add(cyl(0.95, 1.05, 0.16, MAT.steel, 0, 0.08, 0, 28));
  wrapper.add(box(0.4, 2.4, 0.5, MAT.purplePaint, 1.35, 1.2, 0));
  wrapper.add(cyl(0.16, 0.16, 1.1, MAT.whitePaint, 1.05, 1.2, 0, 16));
  group.add(wrapper);
  colliders.push({ minX: 36.2, maxX: 39.2, minZ: 10.8, maxZ: 13.2, top: 2.45 });
  for (const [cx, cz] of [[-4.5, 12.4], [4.5, 12.4], [-4.5, -0.5], [9, -19], [-9, -19]] as const) {
    const cone = cyl(0.03, 0.19, 0.55, MAT.orangePaint, cx, 0.28, cz, 16);
    group.add(cone);
    group.add(cyl(0.115, 0.145, 0.14, MAT.whitePaint, cx, 0.32, cz, 16));
    group.add(box(0.36, 0.03, 0.36, MAT.orangePaint, cx, 0.015, cz));
  }
  { // one cone knocked over by the dimensioner — dock life
    const tipped = new THREE.Group();
    tipped.position.set(7.6, 0.19, 9.8);
    tipped.rotation.set(0, 0.7, Math.PI / 2 - 0.06);
    tipped.add(cyl(0.03, 0.19, 0.55, MAT.orangePaint, 0, 0, 0, 16));
    tipped.add(cyl(0.115, 0.145, 0.14, MAT.whitePaint, 0, 0.04, 0, 16));
    tipped.add(rbox(0.36, 0.03, 0.36, MAT.orangePaint, 0, -0.29, 0, 0.01));
    group.add(tipped);
  }
  // dumpsters west of the office (clear of door 41's trailer), lids shut, casters + ribs + signage
  for (const [dx, dz, dcol] of [[-43.6, 35.2, 0x2e5b46], [-43.6, 32.6, 0x37424e]] as const) {
    const dump = new THREE.Group();
    dump.position.set(dx, 0, dz);
    const dMat = new THREE.MeshStandardMaterial({
      color: dcol, roughness: 0.62, metalness: 0.45,
    });
    dump.add(rbox(1.15, 1.18, 2.05, dMat, 0, 0.72, 0, 0.05));
    for (const lz of [-0.52, 0.52]) {
      const lid = rbox(1.2, 0.09, 1.0, MAT.blackPlastic, 0, 1.36, lz, 0.035);
      lid.rotation.x = lz > 0 ? 0.045 : -0.02;
      dump.add(lid);
    }
    for (let rib = 0; rib < 4; rib++) {
      dump.add(box(0.04, 1.05, 0.09, dMat, 0.59, 0.72, -0.78 + rib * 0.52));
    }
    for (const [cx2, cz2] of [[-0.42, -0.85], [0.42, -0.85], [-0.42, 0.85], [0.42, 0.85]] as const) {
      const caster = cyl(0.09, 0.09, 0.06, MAT.rubber, cx2, 0.09, cz2, 12);
      caster.rotation.z = Math.PI / 2;
      dump.add(caster);
    }
    const dSign = sign(["FREIGHTLINE", "NO DUMPING"], "#f2f0ea", "#23262b", 0.85, 0.42);
    dSign.position.set(0.6, 0.85, 0);
    dSign.rotation.y = Math.PI / 2;
    dump.add(dSign);
    group.add(dump);
    colliders.push({ minX: dx - 0.65, maxX: dx + 0.65, minZ: dz - 1.1, maxZ: dz + 1.1, top: 1.42 });
  }
  for (let i = 0; i < 5; i++) {
    const bx = -41.1 + (i % 3) * 0.72;
    const bz = 15.4 + Math.floor(i / 3) * 0.72;
    const barrelMat = new THREE.MeshStandardMaterial({
      color: pick([0x2456a6, 0x37424e, 0x2e6b46]), roughness: 0.5, metalness: 0.5,
    });
    group.add(cyl(0.3, 0.3, 0.9, barrelMat, bx, 0.45, bz, 20));
    for (const ry of [0.22, 0.5, 0.78]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.303, 0.013, 8, 26), barrelMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.set(bx, ry, bz);
      group.add(rib);
    }
    group.add(cyl(0.285, 0.285, 0.03, barrelMat, bx, 0.91, bz, 20));
    group.add(cyl(0.04, 0.04, 0.035, MAT.darkSteel, bx + 0.15, 0.935, bz + 0.08, 10));
  }
  // fire extinguisher on column
  const ext = cyl(0.075, 0.075, 0.46, new THREE.MeshStandardMaterial({
    color: 0xc0272d, roughness: 0.4, metalness: 0.4,
  }), 14.35, 1.05, 12, 14);
  group.add(ext);
  group.add(cyl(0.078, 0.078, 0.16, MAT.whitePaint, 14.35, 1.05, 12, 14));
  group.add(cyl(0.02, 0.02, 0.09, MAT.chrome, 14.35, 1.32, 12, 10));
  group.add(hose(
    [[14.35, 1.34, 12], [14.48, 1.22, 12.06], [14.46, 0.98, 12.08]],
    0.014, MAT.rubber,
  ));
  const extSign = sign(["FIRE", "EXTINGUISHER"], "#c0272d", "#ffffff", 0.62, 0.4);
  extSign.position.set(14.35, 1.85, 11.72);
  extSign.rotation.y = Math.PI;
  group.add(extSign);

  // Chantelle's center dock stand (+ its boombox radio display)
  const setRadioDisplay = buildDockStand(group, colliders);

  // The rest of the terminal from David's satellite reference: long
  // building east, door rows + trailers both sides, yard, trailer
  // rows, employee parking, pond, woods, access road.
  buildTerminalSite(group, airSolids);

  // modeling swarm: building services — wall conduit runs with
  // junction boxes, column base plates + anchor bolts, sprinkler
  // main + heads, cable tray. All static, merged in chunks below.
  if (!isLowDetail()) {
    const conduit = mat(0x8a9099, 0.45, 0.7);
    for (const wz of [BUILDING.north + 0.35, BUILDING.south - 0.35]) {
      for (const cy of [3.1, 3.32]) {
        const run = cyl(0.035, 0.035, BUILDING.east - BUILDING.west - 2,
          conduit, (BUILDING.west + BUILDING.east) / 2, cy, wz, 10);
        run.rotation.z = Math.PI / 2;
        group.add(run);
      }
      for (let x = BUILDING.west + 6; x < BUILDING.east - 4; x += 12) {
        group.add(rbox(0.34, 0.44, 0.14, MAT.darkSteel, x, 3.2, wz, 0.03));
        group.add(ball(0.028, MAT.redLamp, x + 0.09, 3.32, wz + (wz < 0 ? 0.08 : -0.08)));
        // column base plate + anchor bolts along both walls
        group.add(box(0.62, 0.05, 0.62, MAT.steel, x, 0.025, wz + (wz < 0 ? 0.55 : -0.55)));
        group.add(boltRow([x - 0.24, 0.06, wz + (wz < 0 ? 0.31 : -0.79)],
          [x + 0.24, 0.06, wz + (wz < 0 ? 0.31 : -0.79)], 2, 0.028));
        group.add(boltRow([x - 0.24, 0.06, wz + (wz < 0 ? 0.79 : -0.31)],
          [x + 0.24, 0.06, wz + (wz < 0 ? 0.79 : -0.31)], 2, 0.028));
      }
    }
    // sprinkler main down the hall centre + branch heads
    const main = cyl(0.07, 0.07, BUILDING.east - BUILDING.west - 4,
      mat(0xa83226, 0.55, 0.4), (BUILDING.west + BUILDING.east) / 2, 8.35, 0, 12);
    main.rotation.z = Math.PI / 2;
    group.add(main);
    for (let x = BUILDING.west + 8; x < BUILDING.east - 6; x += 8) {
      for (const bz of [-9, 0, 9]) {
        group.add(cyl(0.018, 0.018, 0.3, MAT.steel, x, 8.18, bz, 8));
        group.add(cyl(0.055, 0.02, 0.035, mat(0xc9a227, 0.35, 0.8), x, 8.0, bz, 10));
      }
      const branch = cyl(0.04, 0.04, 20, mat(0xa83226, 0.55, 0.4), x, 8.35, 0, 10);
      branch.rotation.x = Math.PI / 2;
      group.add(branch);
    }
    // cable tray along the south wall with cable bundles
    group.add(box(BUILDING.east - BUILDING.west - 6, 0.06, 0.4,
      MAT.darkSteel, (BUILDING.west + BUILDING.east) / 2, 5.6, BUILDING.south - 0.55));
    for (const off of [-0.1, 0, 0.1]) {
      const cable = cyl(0.028, 0.028, BUILDING.east - BUILDING.west - 6,
        MAT.rubber, (BUILDING.west + BUILDING.east) / 2, 5.66, BUILDING.south - 0.55 + off, 8);
      cable.rotation.z = Math.PI / 2;
      group.add(cable);
    }
  }

  // performance: the whole static terminal (dock, office, site, trailer
  // rows, yard) merges to one mesh per material; animated pieces —
  // fans, scanner lasers/screen, office doors, deck bars/boards,
  // chocks, lock lights — keep their own meshes.
  const animated = new Set<THREE.Object3D>([
    ...fans, scannerLasers, scannerScreen, ...officeDoors,
    ...dockLights.flatMap((d) => d.meshes),
  ]);
  for (const d of doors) {
    animated.add(d.deckBars);
    animated.add(d.deckBoard);
    animated.add(d.chocks);
    animated.add(d.lockLight);
    // trailer shell / chain / roll-up shutter toggle and move —
    // merging them baked them always-visible and froze the shutter
    animated.add(d.trailerGroup);
    animated.add(d.chainGroup);
    animated.add(d.shutter);
  }
  mergeStaticMeshes(group, animated, false, 24);

  return {
    group, doors, colliders, airSolids, fans, scannerLasers, scannerScreen,
    officeDoors, dockLights, setRadioDisplay,
    puddleMats: [...puddleMats],
  };
}

// ------------------------------------------------------------- people rigs
export interface PersonRig {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  // real joints (David: nobody has elbows/knees): forearm+hand hang
  // from elbowL/R, shin+boot from kneeL/R. Elbow bend = +rotation.x
  // (forearm swings forward, people face -Z); knee bend =
  // -rotation.x (shin swings back). Never the reverse.
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  // wrist + ankle joints too (David: joints on everybody) —
  // hand hangs from wristL/R, boot from ankleL/R
  wristL: THREE.Group;
  wristR: THREE.Group;
  ankleL: THREE.Group;
  ankleR: THREE.Group;
  head: THREE.Group;
  torso: THREE.Group;
  beerCan?: THREE.Group; // Bryant's can — engine keeps it upright
}

export interface PersonOptions extends CharacterLook {
  backpack?: boolean;
  duffel?: boolean;
  budLight?: boolean; // blue can in the right hand (Bryant)
  hoodie?: boolean;
  badge?: boolean;
}

/**
 * Standing dockhand, facing -Z, feet at y=0. Build, hair, beard, clothing
 * layers and wear all come from the look, so Brendon (skinny, long brown
 * hair), Noah (sturdy — heavy forms at 87% girth, long hair + beard,
 * Bud Light in hand) and Chantelle (black hair, manager clothes) are distinct
 * people built the same detailed way.
 */
export function buildPerson(opts: PersonOptions): PersonRig {
  const group = new THREE.Group();
  const heavy = isHeavyBuild(opts.build);
  const slim = opts.build === "skinny";
  const girth = buildGirth(opts.build); // Noah "sturdy": 87% of heavy
  const limbG = Math.pow(girth, 0.6);
  const spread = opts.build === "sturdy" ? 0.92 : 1;
  const torsoW = (heavy ? 0.62 : slim ? 0.38 : 0.46) * (heavy ? girth : 1);
  const torsoD = (heavy ? 0.4 : slim ? 0.25 : 0.29) * (heavy ? girth : 1);
  const vestMat = mat(opts.vest, 0.85);
  const skinMat = mat(opts.skin, 0.62);
  const shirtMat = mat(opts.shirt ?? 0x3a3f46, 0.92);
  const pantsMat = mat(opts.pants ?? 0x2e4057, 0.95);
  const gloveMat = mat(opts.gloves ?? opts.skin, 0.9);
  const shoeMat = mat(opts.shoes ?? 0x1c1d20, 0.85);

  const torso = new THREE.Group();
  torso.position.y = 0.82; // hip pivot: bending/swaying keeps chest joined
  group.add(torso);
  const torsoIn = new THREE.Group();
  torsoIn.position.y = -0.82;
  torso.add(torsoIn);
  // shirt body: lathed elliptical torso (not a box — box corners
  // clipped through the elliptical vest at every diagonal), with
  // belly/chest forms for Noah/Chantelle. Vest shell below is the
  // same profile family scaled +34mm, same centre and height, so
  // it rides over the shirt with clearance all the way round.
  const chest = shirtTorso(torsoW, torsoD, 0.62, shirtMat);
  chest.position.y = 1.14;
  torsoIn.add(chest);
  if (heavy) {
    torsoIn.add(ball(0.25 * girth, shirtMat, 0, 0.98, -0.14 * girth, 1.22, 1.08, 0.88));
  }
  if (opts.female) {
    // two bumps, not one (David)
    for (const sx of [-1, 1]) {
      torsoIn.add(ball(0.115, shirtMat, sx * 0.098, 1.24, -0.13,
        0.92, 0.95, 0.85));
    }
  }
  if (opts.hoodie || opts.supreme) {
    // Bryant's worn hoodie / Brock's Supreme sweatshirt under the
    // vest: hood lump, kangaroo pocket, drawstrings, frayed hem.
    // Pocket + drawstrings are SHIRT layer under the vest shell —
    // the pocket is bent to the shirt curve so its corners stay
    // inside the vest; only hood lump + hem below the vest show.
    const hoodieMat = opts.supreme ? shirtMat : mat(0x4a4238, 0.98);
    torsoIn.add(ball(0.17, hoodieMat, 0, 1.42, 0.16, 1.15, 0.8, 0.75));
    const pocket = curvedChestPanel(torsoW * 0.66, 0.2, torsoW, torsoD,
      hoodieMat, 0.006, 0, 0.03);
    pocket.position.y = 0.94;
    torsoIn.add(pocket);
    for (const s of [-1, 1]) {
      torsoIn.add(rodBetween(
        new THREE.Vector3(s * 0.06, 1.4, -torsoD / 2 - 0.004),
        new THREE.Vector3(s * 0.09, 1.16, -torsoD / 2 - 0.006),
        0.011, mat(0xc9c2b4, 0.95),
      ));
    }
    torsoIn.add(ellipticalBand(
      torsoW / 2 + 0.012, torsoD / 2 + 0.012, 0.07, hoodieMat, 0.84));
  }
  // vest forms around belly/chest: same shape as the shirt form
  // under it, clearly larger, so it wraps the curve instead of
  // floating a flat panel out in front of the whole torso
  if (heavy) {
    torsoIn.add(ball(0.27 * girth, vestMat, 0, 0.98, -0.14 * girth, 1.22, 1.08, 0.88));
  }
  if (opts.female) {
    for (const sx of [-1, 1]) {
      torsoIn.add(ball(0.133, vestMat, sx * 0.098, 1.24, -0.13,
        0.92, 0.95, 0.85));
    }
  }
  const vest = vestShell(torsoW, torsoD, 0.62, vestMat);
  vest.position.set(0, 1.14, 0);
  torsoIn.add(vest);
  // armhole trim where the sleeves exit the vest
  for (const s of [-1, 1]) {
    const trim = armholeTrim(heavy ? 0.08 + 0.018 * girth : slim ? 0.066 : 0.08, vestMat);
    trim.position.set(s * (torsoW / 2 + 0.014), 1.38, 0);
    torsoIn.add(trim);
  }
  if (opts.worn) {
    for (const s of [-1, 1]) {
      const patch = curvedChestPanel(torsoW * 0.24, 0.14,
        torsoW + 0.068, torsoD + 0.068, mat(0x6e5638, 0.98),
        0.004, s * torsoW * 0.3, 0.01);
      patch.position.y = 1.28;
      torsoIn.add(patch);
    }
  }
  if (heavy || opts.female) {
    // extra reflective ring around the belly/chest form itself
    const [ry, rrx, rrz, rcz] = heavy
      ? [0.98, 0.352 * girth, 0.252 * girth, -0.14 * girth] as const
      : [1.24, 0.282, 0.218, -0.055] as const;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 0.055, 44, 1, true), MAT.chrome);
    band.position.set(0, ry, rcz);
    band.scale.set(rrx, 1, rrz);
    band.receiveShadow = true;
    torsoIn.add(band);
  }
  if (opts.badge) {
    // badge clipped ON the vest, bent flush with the shell front
    const badge = curvedChestPanel(0.09, 0.13,
      torsoW + 0.068, torsoD + 0.068, MAT.whitePaint,
      0.005, torsoW * 0.28, 0.014);
    badge.position.y = 1.3;
    torsoIn.add(badge);
    const badgeTop = curvedChestPanel(0.07, 0.035,
      torsoW + 0.068, torsoD + 0.068, MAT.purplePaint,
      0.014, torsoW * 0.28, 0.008);
    badgeTop.position.y = 1.345;
    torsoIn.add(badgeTop);
    torsoIn.add(rodBetween(
      new THREE.Vector3(0.05, 1.46, -torsoD / 2 - 0.045),
      new THREE.Vector3(torsoW * 0.28, 1.38, -torsoD / 2 - 0.055),
      0.008, mat(0x17181a, 0.9),
    ));
  }
  if (opts.supreme) {
    // Supreme box logo on the sweatshirt, UNDER the vest (David),
    // bent to the shirt so the corners can't clip through
    const logoTex = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = "#c8102e";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffffff";
      g.font = "italic 800 40px Arial, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("Supreme", w / 2, h / 2 + 2);
    });
    const logo = curvedChestPanel(0.34, 0.085, torsoW, torsoD,
      new THREE.MeshStandardMaterial({ map: logoTex, roughness: 0.85 }),
      0.006, 0, 0.016);
    logo.position.y = 1.31;
    torsoIn.add(logo);
  }
  // hips + belt: elliptical bands, no box corners under the vest
  torsoIn.add(ellipticalBand(torsoW * 0.45, torsoD * 0.48, 0.24, pantsMat, 0.76));
  torsoIn.add(ellipticalBand(torsoW * 0.46, torsoD * 0.52, 0.055,
    mat(0x2a2118, 0.85), 0.875));
  torsoIn.add(rbox(0.09, 0.045, 0.02, MAT.chrome, 0, 0.875,
    -torsoD * 0.52 - 0.008, 0.008));

  if (opts.backpack) {
    // Bryant's whole life in one pack: main bag, bedroll, side pockets,
    // straps over the vest, dangling mug
    const packMat = mat(0x3d4a35, 0.98);
    const pack = rbox(0.42, 0.58, 0.26, packMat, 0, 1.16, torsoD / 2 + 0.155, 0.07);
    torsoIn.add(pack);
    torsoIn.add(rbox(0.34, 0.3, 0.1, mat(0x55604a, 0.98), 0, 1.02, torsoD / 2 + 0.315, 0.04));
    const roll = cyl(0.09, 0.09, 0.46, mat(0x7a3b3b, 0.98), 0, 1.52, torsoD / 2 + 0.155, 14);
    roll.rotation.z = Math.PI / 2;
    torsoIn.add(roll);
    for (const s of [-1, 1]) {
      torsoIn.add(rbox(0.1, 0.3, 0.18, packMat, s * 0.25, 1.08, torsoD / 2 + 0.14, 0.035));
      torsoIn.add(rodBetween(
        new THREE.Vector3(s * torsoW * 0.32, 1.44, -torsoD / 2 - 0.055),
        new THREE.Vector3(s * torsoW * 0.36, 0.92, -torsoD / 2 - 0.06),
        0.028, mat(0x2e3628, 0.98),
      ));
      torsoIn.add(rbox(0.07, 0.09, 0.03, MAT.darkSteel, s * torsoW * 0.35, 1.12, -torsoD / 2 - 0.062, 0.01));
    }
    const mug = cyl(0.04, 0.035, 0.09, mat(0xb03a2e, 0.6, 0.3), 0.29, 0.86, torsoD / 2 + 0.17, 14);
    torsoIn.add(rodBetween(
      new THREE.Vector3(0.27, 0.98, torsoD / 2 + 0.16),
      new THREE.Vector3(0.29, 0.91, torsoD / 2 + 0.17),
      0.009, mat(0x2e3628, 0.98),
    ));
    torsoIn.add(mug);
  }

  const head = buildHead(opts);
  head.position.set(0, 1.62, 0);
  group.add(head);
  group.add(cyl(0.055, 0.068, 0.16, skinMat, 0, 1.47, 0, 12));
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.026, 10, 24), shirtMat);
  collar.position.set(0, 1.44, 0);
  collar.rotation.x = Math.PI / 2 - 0.12;
  group.add(collar);

  // arms: shoulder pivot -> upper sleeve -> ELBOW joint -> forearm
  // + glove/hand, so the forearm bends at a real elbow
  function arm(side: -1 | 1): {
    pivot: THREE.Group; elbow: THREE.Group; wrist: THREE.Group;
  } {
    const pivot = new THREE.Group();
    pivot.position.set(side * (torsoW / 2 + 0.045), 1.38, 0);
    const upperR = heavy ? 0.082 * limbG : slim ? 0.052 : 0.066;
    pivot.add(ball(upperR * 1.12, shirtMat, 0, 0.01, 0));
    pivot.add(rodBetween(
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 0.035, -0.34, -0.01),
      upperR, shirtMat, upperR * 0.85,
    ));
    // sleeve cuff
    pivot.add(cyl(upperR * 0.92, upperR * 0.92, 0.07, shirtMat, side * 0.035, -0.33, -0.01, 12));
    pivot.add(ball(upperR * 0.82, shirtMat, side * 0.035, -0.36, -0.01));
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.035, -0.36, -0.01);
    elbow.rotation.x = 0.18; // resting bend, never a straight stick
    elbow.name = side < 0 ? "elbowL" : "elbowR";
    pivot.add(elbow);
    elbow.add(rodBetween(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.01, -0.28, -0.02),
      upperR * 0.78, opts.hoodie ? mat(0x4a4238, 0.98) : skinMat, upperR * 0.66,
    ));
    // real human hand: palm, knuckles, two-segment fingers, thumb.
    // Bryant's right hand curls tight round his Bud Light, his left
    // round the duffel handle; everyone else hangs relaxed.
    const gripping = (opts.budLight && side > 0) ||
      (opts.duffel && side < 0);
    const wrist = new THREE.Group();
    wrist.position.set(side * 0.01, -0.285, -0.022);
    wrist.name = side < 0 ? "wristL" : "wristR";
    elbow.add(wrist);
    const hand = buildHand(gloveMat, side, gripping ? 0.9 : 0.28,
      heavy ? 1.1 : slim ? 0.94 : 1);
    hand.position.set(0, -0.01, -0.003);
    hand.rotation.set(gripping ? -0.35 : 0.06, side * 0.18, side * 0.05);
    hand.name = side < 0 ? "handL" : "handR";
    wrist.add(hand);
    if (opts.gloves !== undefined) {
      elbow.add(cyl(0.052, 0.056, 0.09, gloveMat, side * 0.01, -0.26, -0.02, 12));
      // reflective glove cuff band
      elbow.add(cyl(0.057, 0.057, 0.025, MAT.chrome, side * 0.01, -0.225, -0.02, 12));
    }
    group.add(pivot);
    return { pivot, elbow, wrist };
  }
  const { pivot: armL, elbow: elbowL, wrist: wristL } = arm(-1);
  const { pivot: armR, elbow: elbowR, wrist: wristR } = arm(1);
  if (opts.jeremy) {
    // colourful tattoo sleeve down the right forearm (reference)
    const tatTex = canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = "#c98e64";
      g.fillRect(0, 0, w, h);
      const cols = ["#1f6f6b", "#c7512c", "#274156", "#7a9e43", "#5b2a6e"];
      for (let i = 0; i < 46; i++) {
        g.fillStyle = cols[i % cols.length] ?? "#1f6f6b";
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h,
          8 + Math.random() * 20, 12 + Math.random() * 30,
          Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
    }, [1, 1]);
    const sleeve = cyl(0.052, 0.045, 0.3,
      new THREE.MeshStandardMaterial({ map: tatTex, roughness: 0.8 }),
      0.005, -0.14, -0.01, 14);
    elbowR.add(sleeve);
    // CHILL SO HARD tee graphic on the shirt, UNDER the vest (David)
    const teeTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#2b2e33";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#e8e2d4";
      g.font = "800 34px Arial, sans-serif";
      g.textAlign = "center";
      g.fillText("CHILL SO HARD", w / 2, 52);
      // little striped-shirt guy
      g.fillStyle = "#f2cdb2";
      g.beginPath(); g.arc(w / 2, 96, 17, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#c8102e";
      g.fillRect(w / 2 - 17, 74, 34, 9);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = i % 2 ? "#f2f0ea" : "#c8102e";
        g.fillRect(w / 2 - 24, 116 + i * 13, 48, 13);
      }
      g.fillStyle = "#33507a";
      g.fillRect(w / 2 - 20, 181, 17, 52);
      g.fillRect(w / 2 + 3, 181, 17, 52);
    });
    const tee = curvedChestPanel(0.36, 0.36, torsoW, torsoD,
      new THREE.MeshStandardMaterial({ map: teeTex, roughness: 0.92 }),
      0.006, 0, 0.016);
    tee.position.y = 1.16;
    torsoIn.add(tee);
  }
  let beerCan: THREE.Group | undefined;
  if (opts.budLight) {
    // Bryant's Bud Light: blue can, silver top, white label band —
    // gripped in the right hand, slight tilt like he's mid-shift
    const can = new THREE.Group();
    can.position.set(0, -0.05, -0.01);
    beerCan = can;
    const labelTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#0b3d91"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffffff"; g.fillRect(0, 62, w, 118);
      g.fillStyle = "#0b3d91";
      g.font = "900 52px Arial"; g.textAlign = "center";
      g.fillText("BUD", w / 2, 118);
      g.fillText("LIGHT", w / 2, 168);
      g.fillStyle = "#7fb2e5"; g.fillRect(0, 40, w, 12); g.fillRect(0, 192, w, 12);
    });
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.033, 0.033, 0.115, 20),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.32, metalness: 0.55 }),
    );
    can.add(body);
    can.add(cyl(0.027, 0.032, 0.012, MAT.chrome, 0, 0.062, 0, 20)); // silver top
    can.add(cyl(0.032, 0.028, 0.01, MAT.chrome, 0, -0.06, 0, 20)); // base rim
    can.add(box(0.014, 0.004, 0.026, MAT.chrome, 0, 0.07, 0.004)); // pull tab
    wristR.add(can);
  }
  if (opts.duffel) {
    // battered duffel hanging from Bryant's left hand
    const bag = new THREE.Group();
    bag.name = "duffel";
    bag.position.set(0, -0.07, 0);
    const body = cyl(0.15, 0.15, 0.52, mat(0x5a5148, 0.98), 0, -0.18, 0, 16);
    body.rotation.x = Math.PI / 2;
    bag.add(body);
    for (const zz of [-0.18, 0.18]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.018, 8, 20), mat(0x33291e, 0.98));
      strap.position.set(0, -0.18, zz);
      bag.add(strap);
    }
    bag.add(rodBetween(
      new THREE.Vector3(0, 0, -0.14), new THREE.Vector3(0, -0.1, -0.14),
      0.016, mat(0x33291e, 0.98),
    ));
    bag.add(rodBetween(
      new THREE.Vector3(0, 0, 0.14), new THREE.Vector3(0, -0.1, 0.14),
      0.016, mat(0x33291e, 0.98),
    ));
    bag.add(box(0.16, 0.12, 0.02, mat(0x8a6a40, 0.98), 0.14, -0.18, 0));
    wristL.add(bag);
  }

  // legs: hip pivot -> thigh -> KNEE joint -> shin + boot, so the
  // shin bends back at a real knee (never forwards)
  function leg(side: -1 | 1): {
    pivot: THREE.Group; knee: THREE.Group; ankle: THREE.Group;
  } {
    const pivot = new THREE.Group();
    pivot.position.set(side * (heavy ? 0.17 * spread : 0.13), 0.8, 0);
    const thighR = heavy ? 0.108 * limbG : slim ? 0.068 : 0.086;
    pivot.add(rodBetween(
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.4, -0.01),
      thighR, pantsMat, thighR * 0.82,
    ));
    const knee = new THREE.Group();
    knee.position.set(0, -0.42, -0.01);
    knee.rotation.x = -0.05; // resting bend
    knee.name = side < 0 ? "kneeL" : "kneeR";
    pivot.add(knee);
    knee.add(ball(thighR * 0.82, pantsMat, 0, 0, -0.005));
    // Jeremy's pant leg ends over the top of his brown boot shaft
    // (cuff at ~0.24 m, shaft top 0.22 m) instead of running down
    // inside it and poking through the front of the shaft.
    const shinEndY = opts.jeremy ? -0.17 : -0.32;
    knee.add(rodBetween(
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, shinEndY, 0.015),
      thighR * 0.74, pantsMat, thighR * 0.58,
    ));
    // cuff (one rolled higher on Bryant)
    if (opts.jeremy) {
      knee.add(cyl(0.074, 0.078, 0.09, pantsMat, 0, -0.145, 0.02, 14));
    } else {
      const cuffY = opts.worn && side > 0 ? -0.62 : -0.71;
      knee.add(cyl(thighR * 0.72, thighR * 0.76, 0.08, pantsMat, 0, cuffY + 0.42, 0.012, 14));
    }
    if (opts.worn) {
      pivot.add(box(0.09, 0.13, 0.02, mat(0x6e5638, 0.98),
        side * 0.03, -0.3, -thighR - 0.005));
    }
    // full work boot planted flat: sole bottom exactly at the
    // leg pivot's ground line (pivot y=0.8, boot origin -0.8)
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.3, 0.015);
    ankle.name = side < 0 ? "ankleL" : "ankleR";
    knee.add(ankle);
    const boot = buildBoot(shoeMat,
      { shaft: !!opts.jeremy, leather: !!opts.jeremy });
    boot.position.set(0, -0.08, 0);
    ankle.add(boot);
    group.add(pivot);
    return { pivot, knee, ankle };
  }
  // modeling swarm: personal kit — wristwatch, belt keyring,
  // phone in the back pocket, glove cuffs. Merged with the limbs.
  if (!isLowDetail()) {
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.052, 0.014, 8, 20), mat(0x1c1d20, 0.7));
    strap.position.set(-0.01, -0.24, -0.018);
    strap.rotation.x = Math.PI / 2 - 0.12;
    elbowL.add(strap);
    elbowL.add(rbox(0.055, 0.02, 0.065, MAT.darkSteel, -0.01, -0.24, -0.075, 0.008));
    elbowL.add(box(0.042, 0.008, 0.052,
      new THREE.MeshStandardMaterial({
        color: 0x0e2a3a, roughness: 0.15, metalness: 0.4,
        emissive: 0x1a5a7a, emissiveIntensity: 0.7,
      }), -0.01, -0.24, -0.086));
    // keyring on the belt loop + two keys
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.032, 0.006, 6, 16), MAT.chrome);
    ring.position.set(torsoW * 0.42, 0.82, -torsoD * 0.42);
    torsoIn.add(ring);
    for (const [kx, kr] of [[0, 0.15], [0.025, -0.2]] as const) {
      const key = box(0.016, 0.075, 0.004, MAT.chrome,
        torsoW * 0.42 + kx, 0.745, -torsoD * 0.42);
      key.rotation.z = kr;
      torsoIn.add(key);
    }
    // phone outline in the back pocket
    torsoIn.add(rbox(0.085, 0.16, 0.018, MAT.blackPlastic,
      -torsoW * 0.26, 0.8, torsoD * 0.5, 0.008));
  }
  const { pivot: legL, knee: kneeL, ankle: ankleL } = leg(-1);
  const { pivot: legR, knee: kneeR, ankle: ankleR } = leg(1);
  mergeStaticMeshes(head,
    new Set<THREE.Object3D>(
      (head.userData.lids as THREE.Object3D[] | undefined) ?? []));
  // merge per segment, never across a joint; Bryant's can/duffel
  // stay live groups (the can is counter-rotated upright)
  mergeStaticMeshes(armL, new Set([elbowL]));
  mergeStaticMeshes(armR, new Set([elbowR]));
  mergeStaticMeshes(elbowL, new Set([wristL]));
  mergeStaticMeshes(elbowR, new Set([wristR]));
  mergeStaticMeshes(wristL, new Set(
    wristL.children.filter((c) => c.name === "duffel")));
  mergeStaticMeshes(wristR, new Set(beerCan ? [beerCan] : []));
  mergeStaticMeshes(legL, new Set([kneeL]));
  mergeStaticMeshes(legR, new Set([kneeR]));
  mergeStaticMeshes(kneeL, new Set([ankleL]));
  mergeStaticMeshes(kneeR, new Set([ankleR]));
  mergeStaticMeshes(ankleL);
  mergeStaticMeshes(ankleR);
  mergeStaticMeshes(group, new Set<THREE.Object3D>([head, armL, armR, legL, legR, torso]));
  mergeStaticMeshes(torso);
  group.add(contactShadow(0.85, 0.85, 0.32));
  return { group, legL, legR, armL, armR, elbowL, elbowR, kneeL, kneeR, wristL, wristR, ankleL, ankleR, head, torso, beerCan };
}

export function animateWalk(p: PersonRig, phase: number, amount: number) {
  const s = Math.sin(phase) * 0.55 * amount;
  // slight asymmetry + heel-lift lag so strides read human, not metronome
  p.legL.rotation.x = s + Math.sin(phase * 2 + 0.4) * 0.045 * amount;
  p.legR.rotation.x = -s + Math.sin(phase * 2 + Math.PI + 0.4) * 0.045 * amount;
  // knees soften the swing; arms counter-swing with a little
  // outward sway and elbow bend so nobody marches like a robot
  // elbows stay softly bent: arms ride a touch forward of straight
  p.armL.rotation.x = -s * 0.8 - 0.09 * amount;
  p.armR.rotation.x = s * 0.8 - 0.09 * amount;
  p.armL.rotation.z = -0.09 - Math.sin(phase) * 0.03 * amount;
  p.armR.rotation.z = 0.09 + Math.sin(phase) * 0.03 * amount;
  // elbows: forearm folds as its arm swings forward, relaxes back;
  // a resting bend stays even at amount 0 (idle/preview reset pose)
  p.elbowL.rotation.x = 0.2 + Math.max(0, -Math.sin(phase)) * 0.42 * amount;
  p.elbowR.rotation.x = 0.2 + Math.max(0, Math.sin(phase)) * 0.42 * amount;
  // knees: shin folds through the swing (leg travelling forward),
  // near-straight under load in stance, soft push-off bend behind.
  // Negative only — a knee never bends forwards.
  const swingL = Math.max(0, Math.cos(phase - 0.35));
  const swingR = Math.max(0, Math.cos(phase + Math.PI - 0.35));
  p.kneeL.rotation.x = -(0.05 + Math.pow(swingL, 1.6) * 0.95 * amount +
    Math.max(0, -Math.sin(phase)) * 0.12 * amount);
  p.kneeR.rotation.x = -(0.05 + Math.pow(swingR, 1.6) * 0.95 * amount +
    Math.max(0, Math.sin(phase)) * 0.12 * amount);
  p.torso.rotation.z = Math.sin(phase) * 0.035 * amount;
  p.torso.rotation.x = 0.045 * amount +
    Math.sin(phase * 2) * 0.012 * amount; // forward lean + bounce
  p.torso.rotation.y = Math.sin(phase) * 0.05 * amount;
  p.torso.position.y = 0.82 + Math.abs(Math.cos(phase)) * 0.02 * amount;
  p.torso.position.x = Math.sin(phase) * 0.012 * amount; // weight shift
  p.head.rotation.x = Math.sin(phase * 2 + 0.6) * 0.02 * amount;
  p.head.rotation.z = Math.sin(phase) * 0.018 * amount;
  p.head.rotation.y = -Math.sin(phase) * 0.045 * amount; // counter-turn
  // ankles: heel-strike roll into flat, toe-off push at the back
  const ankle = (ph: number) =>
    (-0.16 * Math.sin(ph - 0.5) -
      0.34 * Math.pow(Math.max(0, -Math.cos(ph)), 2)) * amount;
  p.ankleL.rotation.x = ankle(phase);
  p.ankleR.rotation.x = ankle(phase + Math.PI);
  // wrists lag the arm swing, hands loose
  p.wristL.rotation.x = 0.16 * Math.sin(phase - 0.9) * amount;
  p.wristR.rotation.x = -0.16 * Math.sin(phase - 0.9) * amount;
  p.wristL.rotation.z = 0.08 * Math.sin(phase - 0.6) * amount;
  p.wristR.rotation.z = 0.08 * Math.sin(phase - 0.6) * amount;
  // hips roll a touch with each step
  p.legL.rotation.z = 0.02 + Math.sin(phase) * 0.015 * amount;
  p.legR.rotation.z = -0.02 + Math.sin(phase) * 0.015 * amount;
}

/** Idle life (David): breathing, weight shifting foot to foot,
 *  head looking around, arms hanging with a micro-sway — nobody
 *  stands like a mannequin. weight blends from the current pose
 *  so it can fade in under a walk or a held pose; arms/head can
 *  be left to the caller's pose (vape rip, crossed arms). */
export function animateIdle(
  p: PersonRig, t: number, seed = 0, weight = 1,
  opts: { arms?: boolean; head?: boolean } = {},
) {
  const w = Math.max(0, Math.min(1, weight));
  if (w <= 0) return;
  const mix = (cur: number, target: number) => cur + (target - cur) * w;
  const breath = Math.sin(t * 1.55 + seed * 7.3);
  const shift = Math.sin(t * 0.42 + seed * 3.1); // weight foot to foot
  p.torso.position.y = mix(p.torso.position.y, 0.82 + breath * 0.006);
  p.torso.position.x = mix(p.torso.position.x, shift * 0.018);
  p.torso.rotation.z = mix(p.torso.rotation.z, shift * 0.022);
  p.torso.rotation.x = mix(p.torso.rotation.x, 0.02 + breath * 0.012);
  p.torso.rotation.y = mix(p.torso.rotation.y,
    Math.sin(t * 0.3 + seed * 5.7) * 0.05);
  if (opts.head !== false) {
    // look around in slow glances, never a smooth robot pan
    const glance = Math.sin(t * 0.53 + seed * 9.4) +
      0.6 * Math.sin(t * 1.31 + seed * 4.2);
    p.head.rotation.y = mix(p.head.rotation.y,
      Math.tanh(glance * 1.4) * 0.42);
    p.head.rotation.x = mix(p.head.rotation.x,
      -0.03 + Math.sin(t * 0.71 + seed * 6.1) * 0.07);
    p.head.rotation.z = mix(p.head.rotation.z,
      Math.sin(t * 0.47 + seed * 2.9) * 0.035);
  }
  if (opts.arms !== false) {
    const sway = Math.sin(t * 1.55 + seed * 7.3 - 0.7);
    p.armL.rotation.x = mix(p.armL.rotation.x, -0.04 + sway * 0.025);
    p.armR.rotation.x = mix(p.armR.rotation.x, -0.04 - sway * 0.025);
    p.armL.rotation.z = mix(p.armL.rotation.z,
      -0.1 + shift * 0.02 - breath * 0.008);
    p.armR.rotation.z = mix(p.armR.rotation.z,
      0.1 + shift * 0.02 + breath * 0.008);
    p.elbowL.rotation.x = mix(p.elbowL.rotation.x,
      0.24 + Math.sin(t * 0.9 + seed * 8.3) * 0.05);
    p.elbowR.rotation.x = mix(p.elbowR.rotation.x,
      0.24 + Math.cos(t * 0.83 + seed * 5.2) * 0.05);
    p.wristL.rotation.x = mix(p.wristL.rotation.x,
      Math.sin(t * 1.2 + seed * 3.7) * 0.07);
    p.wristR.rotation.x = mix(p.wristR.rotation.x,
      Math.cos(t * 1.13 + seed * 6.9) * 0.07);
  }
  // soft knees, one leg taking the weight, ankles micro-adjusting
  p.legL.rotation.x = mix(p.legL.rotation.x, 0.03 + shift * 0.02);
  p.legR.rotation.x = mix(p.legR.rotation.x, -0.03 + shift * 0.02);
  p.kneeL.rotation.x = mix(p.kneeL.rotation.x, -0.07 - Math.max(0, shift) * 0.06);
  p.kneeR.rotation.x = mix(p.kneeR.rotation.x, -0.07 - Math.max(0, -shift) * 0.06);
  p.ankleL.rotation.x = mix(p.ankleL.rotation.x, breath * 0.02);
  p.ankleR.rotation.x = mix(p.ankleR.rotation.x, -breath * 0.02);
}

/**
 * Walk-in office attached at the southwest end of the terminal, like
 * the reference: lower roof than the dock, windows overlooking the
 * floor, entrance from the dock and from employee parking. Noah walks
 * in on foot (doors swing open as he approaches); the forklift can't
 * fit through the door. Interior: dispatch counter, desks/computers,
 * bulletin + safety board, time clock, break table, vending machines,
 * glass manager offices for Jon and Chantelle.
 * Footprint: x -42..-28, z 26..38 (south of the dock's south wall).
 */
export const OFFICE = { minX: -42, maxX: -28, minZ: 26, maxZ: 38, doorX: -35 };

function buildOffice(
  group: THREE.Group, colliders: Collider[], airSolids: AirSolid[],
): THREE.Group[] {
  const doors: THREE.Group[] = [];
  const wallIn = mat(0xe6e1d4, 0.92);
  const wallOut = new THREE.MeshStandardMaterial({
    map: corrugated("#c8c4ba", "#4d148c"), roughness: 0.8, metalness: 0.2,
  });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x9fc4d8, transparent: true, opacity: 0.32,
    roughness: 0.12, metalness: 0.4, side: THREE.DoubleSide,
  });
  const H = 3.6;
  // floor: tile with a worn path, ceiling with light panels
  const floor = box(14, 0.06, 12, new THREE.MeshStandardMaterial({
    map: canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#b8b4a8";
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          if ((x + y) % 2) {
            g.fillStyle = "rgba(120,116,104,0.35)";
            g.fillRect(x * 64, y * 64, 64, 64);
          }
        }
      }
      g.strokeStyle = "rgba(90,86,76,0.6)";
      for (let i = 0; i <= 8; i++) {
        g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke();
        g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke();
      }
      for (let i = 0; i < 1600; i++) {
        g.fillStyle = "rgba(80,76,66,0.25)";
        g.fillRect(hash01(i) * w, hash01(i + 4000) * h, 3, 3);
      }
    }, [3, 3]),
    roughness: 0.65,
  }), -35, -0.03, 32);
  floor.castShadow = false;
  group.add(floor);
  group.add(rbox(14.6, 0.18, 12.5, mat(0x8f8c84, 0.9), -35, H + 0.09, 32.05, 0.06)); // lower roof, full overhang
  airSolids.push({
    minX: -42.2, maxX: -27.8, minY: H, maxY: H + 0.2,
    minZ: 26.1, maxZ: 38.2, label: "the office roof",
  });
  group.add(box(14, 0.05, 12, mat(0xf0eee6, 0.95), -35, H - 0.03, 32)); // ceiling, wall to wall
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff6dd, emissive: 0xffedb8, emissiveIntensity: 1.8, roughness: 0.4,
  });
  for (const lx of [-39.5, -35, -30.5]) {
    for (const lz of [29, 35]) {
      group.add(rbox(1.7, 0.05, 0.55, lampMat, lx, H - 0.08, lz, 0.02));
    }
  }
  const officeLight = new THREE.PointLight(0xffe9c4, 26, 17, 1.7);
  officeLight.position.set(-35, 3.1, 32);
  group.add(officeLight);
  // rooftop unit on the office roof
  group.add(rbox(2.2, 0.9, 1.6, MAT.steel, -38.5, H + 0.63, 34, 0.05));
  group.add(cyl(0.45, 0.45, 0.08, MAT.darkSteel, -38.5, H + 1.12, 34, 20));

  const wallSeg = (
    x: number, z: number, w: number, d: number, h = H, y = H / 2,
    material: THREE.Material = wallIn,
  ) => {
    const m = material === wallOut
      ? wallMaterial("#c8c4ba", "#4d148c", Math.max(w, d), h, y - h / 2, H)
      : material;
    group.add(box(w, h, d, m, x, y, z));
  };
  // ---- office shell, complete on all four sides (David: "office
  // door is missing some walls to it" — the north wall had open
  // slots between the windows and the door piers, the south
  // windows were glass decals on a solid wall, and the interior
  // showed raw exterior corrugated). Every wall now runs pier ->
  // window -> pier -> door -> pier with sill + header over each
  // opening, an interior liner, baseboards and framed openings.
  const linerN = (x: number, w: number, h = H, y = H / 2) =>
    group.add(box(w, h, 0.04, wallIn, x, y, 26.16));
  const linerS = (x: number, w: number, h = H, y = H / 2) =>
    group.add(box(w, h, 0.04, wallIn, x, y, 37.84));
  // west + east walls + interior liners
  wallSeg(-42, 32, 0.28, 12, H, H / 2, wallOut);
  wallSeg(-28, 32, 0.28, 12, H, H / 2, wallOut);
  group.add(box(0.04, H, 11.7, wallIn, -41.84, H / 2, 32));
  group.add(box(0.04, H, 11.7, wallIn, -28.16, H / 2, 32));
  colliders.push({ minX: -42.3, maxX: -41.7, minZ: 26, maxZ: 38 , top: H });
  colliders.push({ minX: -28.3, maxX: -27.7, minZ: 26, maxZ: 38 , top: H });

  // window unit: glass + frame + sill + mullions, finished both faces
  const officeWindow = (wx: number, wz: number, w: number, sillY: number, headY: number) => {
    const cy = (sillY + headY) / 2;
    const hh = headY - sillY;
    group.add(box(w, hh, 0.07, glass, wx, cy, wz));
    group.add(rbox(w + 0.16, 0.1, 0.2, MAT.darkSteel, wx, headY + 0.03, wz, 0.03));
    group.add(rbox(w + 0.2, 0.09, 0.26, MAT.darkSteel, wx, sillY - 0.03, wz, 0.03));
    for (const fx of [-w / 2, -w / 6, w / 6, w / 2]) {
      group.add(box(0.07, hh, 0.13, MAT.darkSteel, wx + fx, cy, wz));
    }
    group.add(box(w, 0.06, 0.11, MAT.darkSteel, wx, cy, wz));
  };
  // door frame + threshold + curved canopy over each entrance
  const doorFrame = (wz: number, outDir: 1 | -1) => {
    for (const jx of [-35.71, -34.29]) {
      group.add(rbox(0.13, 2.38, 0.42, MAT.darkSteel, jx, 1.19, wz, 0.03));
    }
    group.add(rbox(1.56, 0.13, 0.42, MAT.darkSteel, -35, 2.38, wz, 0.03));
    group.add(box(1.32, 0.03, 0.56, MAT.steel, -35, 0.015, wz));
    const canopy = new THREE.Group();
    canopy.position.set(-35, 1.58, wz - outDir * 0.08);
    if (outDir > 0) canopy.rotation.y = Math.PI;
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 1.08, 2.3, 22, 1, true,
        Math.PI * 0.55, Math.PI * 0.22),
      new THREE.MeshStandardMaterial({
        color: 0x4d148c, roughness: 0.5, metalness: 0.35,
        side: THREE.DoubleSide,
      }));
    shell.rotation.z = Math.PI / 2;
    shell.castShadow = true;
    canopy.add(shell);
    for (const bx of [-0.95, 0.95]) {
      canopy.add(rodBetween(
        new THREE.Vector3(bx, 0.72, -0.62),
        new THREE.Vector3(bx, 0.18, -0.04), 0.02, MAT.darkSteel));
    }
    const lamp = ball(0.055, MAT.headlamp, 0, 0.86, -0.18);
    canopy.add(lamp);
    const halo = glowSprite(0.85, 0xffd9a0, 0.4);
    halo.position.set(0, 0.86, -0.24);
    canopy.add(halo);
    group.add(canopy);
  };

  // south wall: pier/window/pier/door/pier/window/pier, real
  // openings with sills + headers (was solid wall + glass decals)
  const southPiers: Array<[number, number]> = [
    [-41.6, 0.8], [-36.725, 2.15], [-33.275, 2.15], [-28.4, 0.8],
  ];
  for (const [px, pw] of southPiers) {
    wallSeg(px, 38, pw, 0.28, H, H / 2, wallOut);
    linerS(px, pw);
  }
  for (const wx of [-39.5, -30.5]) {
    wallSeg(wx, 38, 3.4, 0.28, 1.16, 0.58, wallOut);
    wallSeg(wx, 38, 3.4, 0.28, H - 2.74, 2.74 + (H - 2.74) / 2, wallOut);
    linerS(wx, 3.4, 1.16, 0.58);
    linerS(wx, 3.4, H - 2.74, 2.74 + (H - 2.74) / 2);
    officeWindow(wx, 38, 3.4, 1.16, 2.74);
    // blinds, half open, inside face
    for (let b = 0; b < 4; b++) {
      group.add(box(3.25, 0.03, 0.02, MAT.whitePaint, wx, 2.6 - b * 0.13, 37.8));
    }
  }
  wallSeg(-35, 38, 1.3, 0.28, H - 2.3, 2.3 + (H - 2.3) / 2, wallOut);
  linerS(-35, 1.3, H - 2.3, 2.3 + (H - 2.3) / 2);
  doorFrame(38, 1);
  colliders.push({ minX: -42, maxX: -35.7, minZ: 37.7, maxZ: 38.3 , top: H });
  colliders.push({ minX: -34.3, maxX: -28, minZ: 37.7, maxZ: 38.3 , top: H });
  const extSign = sign(["FREIGHTLINE", "EMPLOYEE ENTRANCE"], "#4d148c", "#ffffff", 4.4, 1.0, "#ff6200");
  extSign.position.set(-35, 3.08, 38.22);
  group.add(extSign);

  // north wall (dock side): piers fill the slots that were open
  // between the windows and the door — the missing walls
  const northPiers: Array<[number, number]> = [
    [-40.3, 3.4], [-35.925, 0.55], [-34.025, 0.65], [-29.65, 3.3],
  ];
  for (const [px, pw] of northPiers) {
    wallSeg(px, 26, pw, 0.28, H, H / 2, wallOut);
    linerN(px, pw);
  }
  wallSeg(-35, 26, 1.3, 0.28, H - 2.3, 2.3 + (H - 2.3) / 2, wallOut);
  linerN(-35, 1.3, H - 2.3, 2.3 + (H - 2.3) / 2);
  for (const wx of [-37.4, -32.5]) {
    wallSeg(wx, 26, 2.4, 0.28, 0.95, 0.475, wallOut);
    wallSeg(wx, 26, 2.4, 0.28, H - 2.55, 2.55 + (H - 2.55) / 2, wallOut);
    linerN(wx, 2.4, 0.95, 0.475);
    linerN(wx, 2.4, H - 2.55, 2.55 + (H - 2.55) / 2);
    officeWindow(wx, 26, 2.4, 0.95, 2.55);
    // blinds, half open
    for (let b = 0; b < 4; b++) {
      group.add(box(2.25, 0.03, 0.02, MAT.whitePaint, wx, 2.42 - b * 0.13, 26.2));
    }
  }
  doorFrame(26, -1);
  colliders.push({ minX: -42, maxX: -35.7, minZ: 25.7, maxZ: 26.3 , top: H });
  colliders.push({ minX: -34.3, maxX: -28, minZ: 25.7, maxZ: 26.3 , top: H });

  // baseboards + crown trim inside; corner trim + gutters outside
  const baseMat = mat(0x3c4046, 0.8);
  for (const [bx, bw, bz] of [
    [-38.85, 6.3, 26.21], [-31.15, 6.3, 26.21],
    [-38.85, 6.3, 37.79], [-31.15, 6.3, 37.79],
  ] as const) {
    group.add(box(bw, 0.13, 0.03, baseMat, bx, 0.065, bz));
  }
  group.add(box(0.03, 0.13, 11.7, baseMat, -41.8, 0.065, 32));
  group.add(box(0.03, 0.13, 11.7, baseMat, -28.2, 0.065, 32));
  for (const [cx, cz] of [[-42, 38], [-28, 38], [-28, 26]] as const) {
    group.add(cyl(0.17, 0.17, H, MAT.darkSteel, cx, H / 2, cz, 16));
  }
  const gutterS = cyl(0.07, 0.07, 14.6, MAT.darkSteel, -35, H - 0.04, 38.34, 12);
  gutterS.rotation.z = Math.PI / 2;
  group.add(gutterS);
  for (const gx of [-42.34, -27.66]) {
    const gutter = cyl(0.07, 0.07, 12.5, MAT.darkSteel, gx, H - 0.04, 32.05, 12);
    gutter.rotation.x = Math.PI / 2;
    group.add(gutter);
  }
  for (const dx of [-41.85, -28.15]) {
    group.add(cyl(0.055, 0.055, H, MAT.steel, dx, H / 2, 38.3, 10));
  }

  // swinging doors (dock side + parking side), pivots at the hinge
  const makeDoor = (hingeX: number, z: number, dir: 1 | -1) => {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, z);
    const leaf = rbox(1.24, 2.24, 0.07, MAT.purplePaint, dir * 0.62, 1.12, 0, 0.02);
    pivot.add(leaf);
    pivot.add(box(0.5, 0.72, 0.03, glass, dir * 0.62, 1.62, 0.05));
    pivot.add(box(0.5, 0.72, 0.03, glass, dir * 0.62, 1.62, -0.05));
    pivot.add(box(0.72, 0.07, 0.05, MAT.chrome, dir * 0.62, 1.02, 0.09));
    pivot.add(box(0.72, 0.07, 0.05, MAT.chrome, dir * 0.62, 1.02, -0.09));
    pivot.add(ball(0.045, MAT.chrome, dir * 1.08, 1.02, 0.1));
    group.add(pivot);
    doors.push(pivot);
    return pivot;
  };
  makeDoor(-35.62, 26, 1); // dock entrance
  makeDoor(-35.62, 38, 1); // parking entrance
  const dockSign = sign(["DOCK OFFICE", "DISPATCH • TIME CLOCK"], "#4d148c", "#ffffff", 3.6, 0.85, "#ff6200");
  dockSign.position.set(-35, 2.85, 25.72);
  dockSign.rotation.y = Math.PI;
  group.add(dockSign);

  // ---- dispatch counter facing the dock door
  const counter = new THREE.Group();
  counter.position.set(-35, 0, 29.6);
  counter.add(rbox(4.6, 1.08, 0.85, mat(0x6b5a44, 0.8), 0, 0.54, 0, 0.03));
  counter.add(box(4.85, 0.07, 1.05, mat(0x3c342a, 0.55), 0, 1.12, 0));
  counter.add(box(4.6, 0.16, 0.04, MAT.purplePaint, 0, 0.92, -0.45));
  for (let i = 0; i < 5; i++) {
    counter.add(box(0.5, 0.02, 0.68, MAT.whitePaint, -1.7 + i * 0.85, 1.17, 0.05));
  }
  counter.add(rbox(0.42, 0.3, 0.34, MAT.blackPlastic, 1.95, 1.31, 0.1, 0.03)); // printer
  counter.add(box(0.34, 0.02, 0.24, MAT.whitePaint, 1.95, 1.48, 0.02));
  const bell = ball(0.055, MAT.chrome, -2.0, 1.19, -0.2);
  bell.scale.y = 0.7;
  counter.add(bell);
  group.add(counter);
  colliders.push({ minX: -37.5, maxX: -32.5, minZ: 29.05, maxZ: 30.15 , top: 1.25 });
  const counterSign = sign(["DISPATCH", "CHECK IN HERE"], "#23262b", "#ffffff", 2.4, 0.65, "#f5c518");
  counterSign.position.set(-35, 2.15, 29.05);
  counterSign.rotation.y = Math.PI;
  group.add(counterSign);
  for (const sx of [-36.1, -33.9]) {
    group.add(cyl(0.018, 0.018, 1.08, MAT.darkSteel, sx, 3.0, 29.05, 8));
  }

  // ---- desks with computers + chairs (west row)
  const desk = (x: number, z: number, rotY: number) => {
    const d = new THREE.Group();
    d.position.set(x, 0, z);
    d.rotation.y = rotY;
    d.add(box(1.7, 0.06, 0.8, mat(0x8a7a5f, 0.7), 0, 0.74, 0));
    d.add(box(0.55, 0.68, 0.72, mat(0x5a5e63, 0.6, 0.4), -0.52, 0.37, 0));
    d.add(box(0.06, 0.7, 0.72, mat(0x5a5e63, 0.6, 0.4), 0.8, 0.37, 0));
    for (let i = 0; i < 3; i++) {
      d.add(box(0.42, 0.03, 0.03, MAT.chrome, -0.52, 0.22 + i * 0.22, -0.38));
    }
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.42, 0.04),
      new THREE.MeshStandardMaterial({
        map: canvasTex(256, 160, (g, w, h) => {
          g.fillStyle = "#14202e";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#ff6200";
          g.fillRect(0, 0, w, 22);
          g.fillStyle = "#ffffff";
          g.font = "bold 13px Arial";
          g.fillText("FREIGHTLINE TMS", 8, 16);
          for (let r = 0; r < 6; r++) {
            g.fillStyle = r % 2 ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.07)";
            g.fillRect(8, 32 + r * 20, w - 16, 15);
            g.fillStyle = "#9fc4d8";
            g.fillRect(12, 37 + r * 20, 60 + hash01(r + x) * 90, 5);
          }
        }),
        emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4,
      }),
    );
    screen.position.set(-0.15, 1.12, 0.22);
    screen.rotation.y = Math.PI;
    d.add(screen);
    d.add(box(0.08, 0.3, 0.08, MAT.blackPlastic, -0.15, 0.9, 0.26));
    d.add(box(0.52, 0.03, 0.19, MAT.blackPlastic, -0.15, 0.79, -0.08)); // keyboard
    d.add(rbox(0.09, 0.035, 0.14, MAT.blackPlastic, 0.32, 0.79, -0.08, 0.015));
    d.add(cyl(0.045, 0.04, 0.11, mat(0xc0272d, 0.5), 0.62, 0.83, 0.12, 14)); // mug
    d.add(box(0.3, 0.05, 0.42, MAT.whitePaint, 0.55, 0.8, -0.18)); // paperwork
    // office chair
    const chair = new THREE.Group();
    chair.position.set(-0.1, 0, -0.85);
    chair.rotation.y = Math.PI + (hash01(x * 3) - 0.5) * 0.7;
    chair.add(rbox(0.52, 0.09, 0.5, mat(0x2c2f34, 0.85), 0, 0.5, 0, 0.04));
    chair.add(rbox(0.5, 0.62, 0.09, mat(0x2c2f34, 0.85), 0, 0.95, 0.27, 0.04));
    chair.add(cyl(0.035, 0.035, 0.42, MAT.chrome, 0, 0.26, 0, 10));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      chair.add(rodBetween(
        new THREE.Vector3(0, 0.08, 0),
        new THREE.Vector3(Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3),
        0.022, MAT.darkSteel,
      ));
      chair.add(ball(0.04, MAT.rubber, Math.cos(a) * 0.31, 0.04, Math.sin(a) * 0.31));
    }
    d.add(chair);
    group.add(d);
  };
  desk(-40.6, 28.6, Math.PI / 2);
  desk(-40.6, 31.4, Math.PI / 2);
  desk(-40.6, 33.55, Math.PI / 2);
  colliders.push({ minX: -41.6, maxX: -39.4, minZ: 27.4, maxZ: 34.45 , top: 1.15 });

  // ---- bulletin + safety board on the east wall
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.5, 3.4),
    new THREE.MeshStandardMaterial({
      map: canvasTex(512, 256, (g, w, h) => {
        g.fillStyle = "#a8835c";
        g.fillRect(0, 0, w, h);
        g.fillStyle = "#4d148c";
        g.fillRect(0, 0, w, 42);
        g.fillStyle = "#ffffff";
        g.font = "900 26px Arial";
        g.textAlign = "center";
        g.fillText("SAFETY BOARD — DAYS WITHOUT A WRITE-UP: 0", w / 2, 30);
        const notes = ["SCAN\nEVERYTHING", "FORKS\nDOWN", "HONK!", "NO RIDERS", "CUTOFF\n6:00", "STRAP\nHAZMAT", "BRENDON\nIS WATCHING", "JON: VANILLA\nBABY FRIDAYS"];
        notes.forEach((n, i) => {
          const nx = 18 + (i % 4) * 122;
          const ny = 58 + Math.floor(i / 4) * 96;
          g.fillStyle = ["#ffffff", "#fff3b0", "#d8f3dc", "#ffe5d9"][i % 4] as string;
          g.fillRect(nx, ny, 108, 82);
          g.fillStyle = "#23262b";
          g.font = "bold 17px Arial";
          n.split("\n").forEach((line, li) => g.fillText(line, nx + 54, ny + 34 + li * 20));
          g.fillStyle = "#c0272d";
          g.beginPath();
          g.arc(nx + 54, ny + 8, 5, 0, Math.PI * 2);
          g.fill();
        });
      }),
      roughness: 0.9,
    }),
  );
  board.position.set(-28.08, 1.85, 29.5);
  group.add(board);

  // ---- time clock + badge rack by the dock door
  const clock = new THREE.Group();
  clock.position.set(-33.2, 0, 26.24);
  clock.add(rbox(0.42, 0.62, 0.16, mat(0x37424e, 0.5, 0.4), 0, 1.45, 0, 0.03));
  const clockFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.3),
    new THREE.MeshStandardMaterial({
      map: canvasTex(128, 112, (g, w, h) => {
        g.fillStyle = "#0e2a1a";
        g.fillRect(0, 0, w, h);
        g.fillStyle = "#2ecc71";
        g.font = "900 34px monospace";
        g.textAlign = "center";
        g.fillText("5:58", w / 2, 48);
        g.font = "bold 15px Arial";
        g.fillText("CLOCK IN", w / 2, 78);
      }),
      emissive: 0xffffff, emissiveIntensity: 0.4,
    }),
  );
  clockFace.position.set(0, 1.58, 0.09);
  clock.add(clockFace);
  clock.add(box(0.26, 0.04, 0.03, MAT.blackPlastic, 0, 1.22, 0.09));
  group.add(clock);
  const clockSign = sign(["TIME CLOCK"], "#23262b", "#ffffff", 1.3, 0.4, "#f5c518");
  clockSign.position.set(-33.2, 2.15, 26.24);
  group.add(clockSign);

  // ---- break area: table, chairs, vending, fridge, microwave
  const table = new THREE.Group();
  table.position.set(-30.7, 0, 32.1);
  table.add(cyl(0.85, 0.85, 0.06, mat(0xd9d5cc, 0.6), 0, 0.74, 0, 26));
  table.add(cyl(0.06, 0.08, 0.72, MAT.darkSteel, 0, 0.37, 0, 12));
  table.add(cyl(0.42, 0.46, 0.05, MAT.darkSteel, 0, 0.03, 0, 20));
  table.add(cyl(0.045, 0.04, 0.11, mat(0x2456a6, 0.5), 0.4, 0.83, 0.2, 14));
  table.add(box(0.34, 0.05, 0.24, mat(0xc0272d, 0.7), -0.3, 0.8, -0.15));
  group.add(table);
  colliders.push({ minX: -31.7, maxX: -29.7, minZ: 31.1, maxZ: 33.1 , top: 1.0 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const cx = -30.7 + Math.cos(a) * 1.35;
    const cz = 32.1 + Math.sin(a) * 1.35;
    const ch = new THREE.Group();
    ch.position.set(cx, 0, cz);
    ch.rotation.y = -a + Math.PI / 2;
    ch.add(rbox(0.46, 0.06, 0.44, mat(0x7a3b12, 0.8), 0, 0.46, 0, 0.02));
    ch.add(rbox(0.44, 0.5, 0.05, mat(0x7a3b12, 0.8), 0, 0.78, 0.22, 0.02));
    for (const sx of [-0.19, 0.19]) {
      for (const sz of [-0.18, 0.18]) {
        ch.add(cyl(0.02, 0.02, 0.46, MAT.darkSteel, sx, 0.23, sz, 8));
      }
    }
    group.add(ch);
  }
  const vending = (x: number, z: number, color: number, label: string) => {
    const v = new THREE.Group();
    v.position.set(x, 0, z);
    v.rotation.y = -Math.PI / 2;
    v.add(rbox(1.05, 1.95, 0.78, mat(color, 0.45, 0.3), 0, 0.98, 0, 0.04));
    v.add(box(0.62, 1.3, 0.04, glass, -0.14, 1.15, -0.4));
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        v.add(cyl(0.045, 0.045, 0.13,
          mat([0xc0272d, 0x2456a6, 0x2e6b46, 0xf2a007][(r + c) % 4] as number, 0.4, 0.5),
          -0.36 + c * 0.15, 0.68 + r * 0.32, -0.36, 10));
      }
    }
    v.add(box(0.2, 0.5, 0.03, MAT.blackPlastic, 0.36, 1.35, -0.4));
    v.add(box(0.55, 0.3, 0.03, MAT.blackPlastic, -0.14, 0.32, -0.4));
    const s = sign([label], "#ffffff", "#23262b", 0.9, 0.3);
    s.position.set(0, 1.82, -0.41);
    s.rotation.y = Math.PI;
    v.add(s);
    group.add(v);
  };
  vending(-28.75, 33.6, 0xc0272d, "DRINKS");
  vending(-28.75, 34.85, 0x2456a6, "SNACKS");
  colliders.push({ minX: -29.3, maxX: -28.1, minZ: 32.9, maxZ: 35.6 , top: 1.95 });
  const fridge = rbox(0.85, 1.8, 0.8, mat(0xd9d5cc, 0.4, 0.4), -28.8, 0.9, 32.2, 0.04);
  group.add(fridge);
  group.add(box(0.04, 0.7, 0.05, MAT.chrome, -29.24, 1.15, 31.92));
  group.add(rbox(0.55, 0.34, 0.4, MAT.blackPlastic, -28.85, 1.98, 32.2, 0.03)); // microwave

  // ---- glass manager offices along the south wall (Jon / Chantelle),
  // fully enclosed: front partition wall-to-wall with a real door
  // opening (no knee wall across it), transom glass to the ceiling,
  // side walls, open door leaves. Jon's partition used to stop
  // short of the west wall and Chantelle's east side was missing
  // entirely, so both offices leaked into the open floor.
  const glassRunX = (
    x0: number, x1: number, z: number, door0: number, door1: number,
  ) => {
    const segs: Array<[number, number]> = [];
    if (door0 > x0 + 0.05) segs.push([x0, door0]);
    if (x1 > door1 + 0.05) segs.push([door1, x1]);
    for (const [a, b] of segs) {
      const cx = (a + b) / 2; const w = b - a;
      group.add(box(w, 2.3, 0.06, glass, cx, 1.65, z));
      group.add(box(w, 0.5, 0.09, wallIn, cx, 0.25, z)); // knee wall
      group.add(box(w, 0.62, 0.06, glass, cx, 3.24, z)); // transom
      const mullions = Math.max(1, Math.floor(w / 1.45));
      for (let i = 1; i < mullions; i++) {
        group.add(box(0.06, 2.3, 0.09, MAT.darkSteel,
          a + (w * i) / mullions, 1.65, z));
      }
      colliders.push({ minX: a, maxX: b, minZ: z - 0.22, maxZ: z + 0.22, top: H });
    }
    // header rail + transom rail + posts (ends and door jambs)
    group.add(box(x1 - x0, 0.13, 0.11, MAT.darkSteel, (x0 + x1) / 2, 2.86, z));
    group.add(box(x1 - x0, 0.09, 0.1, MAT.darkSteel, (x0 + x1) / 2, 0.52, z));
    for (const px of [x0, door0, door1, x1]) {
      group.add(box(0.09, 2.93, 0.11, MAT.darkSteel, px, 1.465, z));
    }
    group.add(box(door1 - door0, 0.62, 0.06, glass,
      (door0 + door1) / 2, 3.24, z)); // transom over the door
    // open glass door leaf, swung into the office
    const leaf = new THREE.Group();
    leaf.position.set(door0, 0, z);
    leaf.rotation.y = -1.85;
    const dw = door1 - door0 - 0.06;
    leaf.add(rbox(dw, 2.24, 0.05, glass, dw / 2, 1.14, 0, 0.015));
    leaf.add(box(dw, 0.09, 0.07, MAT.darkSteel, dw / 2, 2.28, 0));
    leaf.add(box(dw, 0.16, 0.07, MAT.darkSteel, dw / 2, 0.1, 0));
    leaf.add(rodBetween(
      new THREE.Vector3(dw - 0.14, 0.85, -0.07),
      new THREE.Vector3(dw - 0.14, 1.35, -0.07), 0.018, MAT.chrome));
    group.add(leaf);
  };
  const glassRunZ = (z0: number, z1: number, x: number) => {
    const cz = (z0 + z1) / 2; const len = z1 - z0;
    group.add(box(0.06, 2.3, len, glass, x, 1.65, cz));
    group.add(box(0.09, 0.5, len, wallIn, x, 0.25, cz));
    group.add(box(0.06, 0.62, len, glass, x, 3.24, cz));
    group.add(box(0.11, 0.13, len, MAT.darkSteel, x, 2.86, cz));
    group.add(box(0.1, 0.09, len, MAT.darkSteel, x, 0.52, cz));
    for (const pz of [z0, cz, z1]) {
      group.add(box(0.11, 2.93, 0.09, MAT.darkSteel, x, 1.465, pz));
    }
    colliders.push({ minX: x - 0.22, maxX: x + 0.22, minZ: z0, maxZ: z1, top: H });
  };
  const managerFurniture = (cx: number, name: string, title: string, plateX: number) => {
    const plate = sign([name, title], "#4d148c", "#ffffff", 1.7, 0.55, "#ff6200");
    plate.position.set(plateX, 2.35, 34.5);
    plate.rotation.y = Math.PI;
    group.add(plate);
    desk(cx + 0.4, 36.9, 0);
    // credenza + plant
    group.add(rbox(1.8, 0.72, 0.45, mat(0x6b5a44, 0.8), cx - 1.1, 0.36, 37.55, 0.03));
    group.add(cyl(0.16, 0.13, 0.3, mat(0x7a3b12, 0.9), cx + 1.75, 0.15, 37.5, 14));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      group.add(rodBetween(
        new THREE.Vector3(cx + 1.75, 0.3, 37.5),
        new THREE.Vector3(cx + 1.75 + Math.cos(a) * 0.34, 0.95 + hash01(i + cx) * 0.3, 37.5 + Math.sin(a) * 0.34),
        0.02, mat(0x2e6b46, 0.9),
      ));
    }
    colliders.push({ minX: cx - 0.6, maxX: cx + 1.4, minZ: 36.2, maxZ: 37.6 , top: 1.15 });
  };
  // Jon: partition runs to the west wall, door at the east end
  glassRunX(-41.84, -36.1, 34.6, -37.3, -36.2);
  managerFurniture(-38.2, "JON", "PLANT MANAGER", -39.6);
  // Chantelle: front partition + east side wall to the south wall
  glassRunX(-35.8, -31.3, 34.6, -35.5, -34.4);
  glassRunZ(34.6, 37.84, -31.3);
  managerFurniture(-33.4, "CHANTELLE", "SHIFT MANAGER", -32.85);
  // partition between the two manager offices
  group.add(box(0.08, H, 3.4, wallIn, -35.8, H / 2, 36.3));
  colliders.push({ minX: -35.95, maxX: -35.65, minZ: 34.6, maxZ: 38 , top: H });
  // entrance corridor east wall: the parking door opens into a lobby
  // corridor, not into Chantelle's office; her door is the gap in it,
  // framed with an open leaf
  group.add(box(0.08, H, 0.7, wallIn, -34.15, H / 2, 34.95));
  group.add(box(0.08, H, 1.7, wallIn, -34.15, H / 2, 37.15));
  group.add(box(0.08, H - 2.3, 1.0, wallIn, -34.15, 2.3 + (H - 2.3) / 2, 35.8));
  for (const jz of [35.28, 36.32]) {
    group.add(box(0.12, 2.34, 0.1, MAT.darkSteel, -34.15, 1.17, jz));
  }
  group.add(box(0.12, 0.1, 1.14, MAT.darkSteel, -34.15, 2.36, 35.8));
  const herDoor = new THREE.Group();
  herDoor.position.set(-34.15, 0, 35.32);
  herDoor.rotation.y = 1.95;
  herDoor.add(rbox(0.05, 2.24, 0.92, glass, 0, 1.14, 0.46, 0.015));
  herDoor.add(box(0.07, 0.09, 0.92, MAT.darkSteel, 0, 2.28, 0.46));
  herDoor.add(box(0.07, 0.16, 0.92, MAT.darkSteel, 0, 0.1, 0.46));
  herDoor.add(ball(0.04, MAT.chrome, -0.07, 1.05, 0.8));
  group.add(herDoor);
  colliders.push({ minX: -34.3, maxX: -34.0, minZ: 34.6, maxZ: 35.3 , top: H });
  colliders.push({ minX: -34.3, maxX: -34.0, minZ: 36.3, maxZ: 38 , top: H });


  // coat rack + lockers near the parking door
  for (let i = 0; i < 4; i++) {
    const locker = rbox(0.42, 1.85, 0.45, mat(0x5a6b7a, 0.55, 0.5), -29.6 + i * 0.46, 0.93, 37.62, 0.02);
    group.add(locker);
    group.add(box(0.3, 0.05, 0.03, MAT.darkSteel, -29.6 + i * 0.46, 1.62, 37.38));
    group.add(ball(0.03, MAT.chrome, -29.45 + i * 0.46, 1.05, 37.38));
  }
  colliders.push({ minX: -29.9, maxX: -28.0, minZ: 37.3, maxZ: 38 , top: 1.75 });
  const clockWall = cyl(0.3, 0.3, 0.05, MAT.whitePaint, -35, 2.9, 26.26, 26);
  clockWall.rotation.x = Math.PI / 2;
  group.add(clockWall);
  group.add(rodBetween(
    new THREE.Vector3(-35, 2.9, 26.3), new THREE.Vector3(-34.88, 3.05, 26.3),
    0.012, MAT.blackPlastic,
  ));
  group.add(rodBetween(
    new THREE.Vector3(-35, 2.9, 26.3), new THREE.Vector3(-35, 2.68, 26.3),
    0.012, MAT.blackPlastic,
  ));
  return doors;
}

/**
 * The terminal site around the playable dock, modelled on David's
 * satellite reference of a real FedEx Freight center: one long narrow
 * cross-dock (office + ramp at the southwest end, building running
 * east), dock doors in rows down BOTH long sides with trailers backed
 * in, employee parking by the office, trailer parking rows along the
 * north and east edges, tractors, fence/gate, retention pond at the
 * northeast corner, woods south and east, access road from the south.
 * Playable doors are the six on the north wall inside; the rest of the
 * door rows are modelled so the building reads at full scale.
 */
let pupBodyMat: THREE.MeshStandardMaterial | null = null;
function pupTrailer(
  group: THREE.Group, x: number, z: number, rotY: number,
  _tint: number, num = "", airSolids?: AirSolid[],
) {
  if (airSolids) {
    const alongX = Math.abs(Math.sin(rotY)) > 0.5;
    airSolids.push({
      minX: x - (alongX ? 4.35 : 1.35), maxX: x + (alongX ? 4.35 : 1.35),
      minY: RAMP.yardY, maxY: RAMP.yardY + 3.95,
      minZ: z - (alongX ? 1.35 : 4.35), maxZ: z + (alongX ? 1.35 : 4.35),
      label: "a trailer",
    });
  }
  const t = new THREE.Group();
  t.position.set(x, RAMP.yardY, z);
  t.rotation.y = rotY;
  if (!pupBodyMat) {
    pupBodyMat = new THREE.MeshStandardMaterial({
      map: canvasTex(512, 128, (g, w, h) => {
        g.fillStyle = "#eceae6";
        g.fillRect(0, 0, w, h);
        for (let px = 0; px < w; px += 26) {
          const rib = g.createLinearGradient(px, 0, px + 26, 0);
          rib.addColorStop(0, "rgba(0,0,0,0.16)");
          rib.addColorStop(0.4, "rgba(255,255,255,0.10)");
          rib.addColorStop(1, "rgba(0,0,0,0.20)");
          g.fillStyle = rib;
          g.fillRect(px, 0, 26, h);
        }
        for (let i = 0; i < 30; i++) {
          const x = rnd() * w;
          const streak = g.createLinearGradient(0, 0, 0, rr(30, 90));
          streak.addColorStop(0, `rgba(74,70,64,${0.1 + rnd() * 0.16})`);
          streak.addColorStop(1, "rgba(74,70,64,0)");
          g.fillStyle = streak;
          g.fillRect(x, 0, rr(2, 6), rr(30, 90));
        }
        const spray = g.createLinearGradient(0, h - 44, 0, h);
        spray.addColorStop(0, "rgba(70,64,56,0)");
        spray.addColorStop(1, "rgba(70,64,56,0.4)");
        g.fillStyle = spray;
        g.fillRect(0, h - 44, w, 44);
        g.fillStyle = "#4d148c";
        g.font = "900 54px Arial";
        g.textAlign = "center";
        g.fillText("FREIGHT", w / 2 - 52, 72);
        g.fillStyle = "#ff6200";
        g.fillText("LINE", w / 2 + 138, 72);
        g.fillStyle = "#3c4046";
        g.fillRect(0, h - 18, w, 8);
        for (let px = 0; px < w; px += 42) {
          g.fillStyle = (px / 42) % 2 ? "#c0272d" : "#f2f0ea";
          g.fillRect(px, h - 10, 42, 7);
        }
      }),
      roughness: 0.55, metalness: 0.25,
    });
  }
  // 28ft pup: body on landing gear + single axle, rear open,
  // no swing-door panels on the sides (David: removed)
  t.add(rbox(2.6, 2.75, 8.6, pupBodyMat, 0, 2.55, 0, 0.1));
  for (const s of [-1, 1]) {
    const rail = cyl(0.055, 0.055, 8.6, MAT.steel, s * 1.3, 3.9, 0, 12);
    rail.rotation.x = Math.PI / 2;
    t.add(rail);
    t.add(cyl(0.06, 0.06, 2.7, MAT.steel, s * 1.3, 2.55, 4.28, 12));
  }
  const pupInner = new THREE.MeshStandardMaterial({
    color: 0x2a2c30, roughness: 0.95, side: THREE.DoubleSide,
  });
  t.add(box(2.44, 2.6, 0.06, pupInner, 0, 2.55, 4.28)); // dark interior
  t.add(box(2.44, 0.08, 0.5, MAT.woodDark, 0, 1.22, 4.12)); // floor lip
  for (const s of [-1, 1]) {
    const wheel = cyl(0.48, 0.48, 0.34, MAT.rubber, s * 1.05, 0.48, 2.9, 18);
    wheel.rotation.z = Math.PI / 2;
    t.add(wheel);
    // landing gear: housing + leg + foot
    t.add(box(0.19, 0.8, 0.19, MAT.darkSteel, s * 1.0, 0.85, -3.4));
    t.add(box(0.12, 0.85, 0.12, MAT.steel, s * 1.0, 0.42, -3.4));
    t.add(box(0.38, 0.06, 0.38, MAT.darkSteel, s * 1.0, 0.03, -3.4));
    t.add(box(0.5, 0.55, 0.04, MAT.rubber, s * 1.05, 0.42, 3.55));
    const flap = sign(["FL"], "#17181a", "#ff6200", 0.3, 0.26);
    flap.position.set(s * 1.05, 0.42, 3.58);
    t.add(flap);
    // side markers + rear light cluster
    for (const [mz, lamp] of [
      [-3.6, MAT.amberBeacon], [0, MAT.amberBeacon], [3.8, MAT.redLamp],
    ] as const) {
      t.add(box(0.03, 0.07, 0.16, lamp, s * 1.32, 1.35, mz));
    }
    t.add(box(0.32, 0.18, 0.06, MAT.blackPlastic, s * 1.08, 1.42, 4.34));
    t.add(ball(0.055, MAT.redLamp, s * 1.16, 1.42, 4.38));
    t.add(ball(0.045, MAT.amberBeacon, s * 1.02, 1.42, 4.38));
    t.add(ball(0.035, MAT.redLamp, s * 1.18, 3.82, 4.34));
  }
  // kingpin + centre line (every trailer, David)
  t.add(box(1.2, 0.07, 1.5, MAT.darkSteel, 0, 1.14, -3.55));
  t.add(cyl(0.05, 0.062, 0.3, MAT.chrome, 0, 0.96, -3.55, 14));
  t.add(cyl(0.075, 0.075, 0.07, mat(0xc0272d, 0.45, 0.3), 0, 0.84, -3.55, 14));
  t.add(box(0.09, 0.015, 1.2, mat(0xff6200, 0.6), 0, 1.1, -3.9));
  t.add(box(0.09, 2.4, 0.015, mat(0xff6200, 0.6), 0, 2.5, -4.32));
  const pupPlate = sign(["MI · FL-2210"], "#f2f0ea", "#23262b", 0.5, 0.16);
  pupPlate.position.set(-0.75, 1.42, 4.36);
  t.add(pupPlate);
  const pupShaft = cyl(0.03, 0.03, 2.0, MAT.steel, 0, 1.05, -3.4, 10);
  pupShaft.rotation.z = Math.PI / 2;
  t.add(pupShaft);
  const pupCrank = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.02, 8, 20), MAT.darkSteel);
  pupCrank.position.set(1.3, 1.05, -3.4);
  pupCrank.rotation.y = Math.PI / 2;
  t.add(pupCrank);
  if (num) {
    // big unit number on both sides + rear, readable from the cab
    const numTex = canvasTex(512, 160, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#23262b";
      g.font = "900 104px Arial";
      g.textAlign = "center";
      g.fillText(num, w / 2, 118);
    });
    const numMat = new THREE.MeshStandardMaterial({
      map: numTex, transparent: true, roughness: 0.6,
    });
    for (const sd of [-1, 1]) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), numMat);
      decal.position.set(sd * 1.32, 3.3, 1.8);
      decal.rotation.y = sd * Math.PI / 2;
      t.add(decal);
    }
    const rear = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.62), numMat);
    rear.position.set(0, 3.55, 4.42);
    t.add(rear);
  }
  group.add(t);
}

function yardTractor(
  group: THREE.Group, x: number, z: number, rotY: number,
  color: number, airSolids?: AirSolid[],
) {
  if (airSolids) {
    const alongX = Math.abs(Math.sin(rotY)) > 0.5;
    airSolids.push({
      minX: x - (alongX ? 4.7 : 1.45), maxX: x + (alongX ? 4.7 : 1.45),
      minY: RAMP.yardY, maxY: RAMP.yardY + 3.5,
      minZ: z - (alongX ? 1.45 : 4.7), maxZ: z + (alongX ? 1.45 : 4.7),
      label: "a tractor",
    });
  }
  const t = new THREE.Group();
  t.position.set(x, RAMP.yardY, z);
  t.rotation.y = rotY;
  const paint = mat(color, 0.35, 0.3);
  t.add(rbox(2.5, 1.5, 4.6, paint, 0, 1.45, 0.4, 0.2)); // cab + sleeper
  t.add(rbox(2.44, 1.1, 1.5, paint, 0, 1.05, -2.5, 0.18)); // hood
  t.add(box(2.2, 0.85, 0.08, mat(0x1a2733, 0.15, 0.6), 0, 1.95, -1.95)); // windshield
  t.add(box(1.7, 0.7, 0.08, MAT.darkSteel, 0, 0.95, -3.28)); // grille
  t.add(rbox(2.5, 0.35, 0.18, MAT.chrome, 0, 0.45, -3.3, 0.08)); // bumper
  for (const s of [-1, 1]) {
    t.add(box(0.42, 0.2, 0.06, MAT.headlamp, s * 0.88, 1.05, -3.27));
    t.add(rbox(0.08, 0.42, 0.2, MAT.blackPlastic, s * 1.38, 1.95, -1.85, 0.03));
    const stack = cyl(0.07, 0.07, 2.2, MAT.chrome, s * 1.18, 2.2, 1.9, 12);
    t.add(stack);
    for (const wz of [-2.35, 1.15, 2.35]) {
      const wheel = cyl(0.52, 0.52, 0.4, MAT.rubber, s * 1.05, 0.52, wz, 22);
      wheel.rotation.z = Math.PI / 2;
      t.add(wheel);
      const hub = cyl(0.26, 0.26, 0.42, MAT.chrome, s * 1.05, 0.52, wz, 14);
      hub.rotation.z = Math.PI / 2;
      t.add(hub);
    }
  }
  t.add(cyl(0.34, 0.34, 1.5, MAT.chrome, 0, 0.75, -0.6, 16)).children;
  const tank = t.children[t.children.length - 1] as THREE.Mesh;
  tank.rotation.x = Math.PI / 2;
  group.add(t);
}

function parkedCar(group: THREE.Group, x: number, z: number, rotY: number, color: number, y = -0.02) {
  const c = new THREE.Group();
  c.position.set(x, y, z);
  c.rotation.y = rotY;
  const paint = mat(color, 0.32, 0.35);
  const wagon = hash01(x * 3.7 + z) > 0.62; // some wagons in the lot
  c.add(rbox(1.82, 0.55, 4.5, paint, 0, 0.55, 0, 0.17));
  c.add(rbox(1.66, 0.52, wagon ? 3.0 : 2.3, mat(0x1a2733, 0.15, 0.6),
    0, 1.05, wagon ? 0.25 : -0.15, 0.17));
  const shield = rbox(1.56, 0.6, 0.06, mat(0x1a2733, 0.12, 0.6), 0, 1.06, -1.32, 0.03);
  shield.rotation.x = 0.5;
  c.add(shield);
  c.add(rbox(1.7, 0.08, wagon ? 2.7 : 2.0, paint, 0, 1.34,
    wagon ? 0.25 : -0.15, 0.04));
  for (const sx of [-1, 1]) {
    c.add(rbox(0.05, 0.16, 0.24, paint, sx * 0.96, 1.02, -1.15, 0.02)); // mirror
    c.add(rbox(0.03, 0.04, 0.2, MAT.chrome, sx * 0.92, 0.82, -0.3, 0.012));
    c.add(rbox(0.03, 0.04, 0.2, MAT.chrome, sx * 0.92, 0.82, 0.75, 0.012));
  }
  for (const sx of [-0.82, 0.82]) {
    for (const wz of [-1.45, 1.45]) {
      const wheel = cyl(0.34, 0.34, 0.24, MAT.rubber, sx, 0.34, wz, 22);
      wheel.rotation.z = Math.PI / 2;
      c.add(wheel);
      const hub = cyl(0.17, 0.17, 0.26, MAT.chrome, sx, 0.34, wz, 16);
      hub.rotation.z = Math.PI / 2;
      c.add(hub);
    }
  }
  c.add(rbox(1.3, 0.14, 0.05, MAT.headlamp, 0, 0.68, -2.26, 0.02));
  c.add(rbox(1.3, 0.14, 0.05, MAT.redLamp, 0, 0.72, 2.26, 0.02));
  group.add(c);
}

function buildTerminalSite(group: THREE.Group, airSolids: AirSolid[]) {
  const solid = (
    minX: number, maxX: number, minY: number, maxY: number,
    minZ: number, maxZ: number, label: string,
  ) => airSolids.push({ minX, maxX, minY, maxY, minZ, maxZ, label });
  const yardY = RAMP.yardY;
  // ---- ground: grass/dirt base, concrete apron, access road
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(980, 820),
    new THREE.MeshStandardMaterial({
      map: canvasTex(512, 512, (g, w, h) => {
        g.fillStyle = "#5c5a44";
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 5200; i++) {
          const v = hash01(i);
          g.fillStyle = v > 0.6 ? "rgba(110,104,70,0.5)" : "rgba(70,72,50,0.5)";
          g.fillRect(hash01(i + 6000) * w, hash01(i + 12000) * h, 4, 4);
        }
        for (let i = 0; i < 24; i++) {
          g.fillStyle = "rgba(96,82,62,0.35)";
          g.beginPath();
          g.ellipse(hash01(i + 99) * w, hash01(i + 199) * h, 26 + hash01(i) * 60, 14 + hash01(i + 9) * 30, hash01(i) * 3, 0, Math.PI * 2);
          g.fill();
        }
      }, [38, 30]),
      roughness: 1,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(15, yardY - 0.08, 0);
  ground.receiveShadow = true;
  group.add(ground);
  // concrete apron spans fence to fence: x -94..124, z -98..86
  const apronTex = concreteFloor().clone();
  apronTex.repeat.set(24, 28); // same slab scale as the hall floor
  apronTex.needsUpdate = true;
  const apronBump = apronTex.clone();
  apronBump.colorSpace = THREE.NoColorSpace;
  apronBump.needsUpdate = true;
  const apron = box(218, 0.1, 184, new THREE.MeshStandardMaterial({
    map: apronTex, roughness: 0.7, metalness: 0.03,
    envMapIntensity: 0.75,
    ...(isLowDetail() ? {} : { bumpMap: apronBump, bumpScale: 0.3 }),
  }), 15, yardY - 0.03, -6);
  apron.castShadow = false;
  group.add(apron);
  // Andrew Park Dr runs NW-SE along the south side of the real JXN
  // terminal; the gate drive meets it south of the fence
  const road = box(300, 0.06, 13, mat(0x33363b, 0.95), 10, yardY + 0.01, SITE.fenceS + 22);
  road.rotation.y = 0.16;
  road.castShadow = false;
  group.add(road);
  for (let i = 0; i < 34; i++) {
    const dash = box(2.6, 0.02, 0.22, MAT.whitePaint,
      -130 + i * 8.4, yardY + 0.055, SITE.fenceS + 22 - (-130 + i * 8.4 - 10) * Math.tan(0.16));
    dash.rotation.y = 0.16;
    group.add(dash);
  }
  const gateDrive = box(13, 0.06, 24, mat(0x3a3d42, 0.95), -52, yardY + 0.012, SITE.fenceS + 10);
  gateDrive.castShadow = false;
  group.add(gateDrive);
  const streetSign = sign(["ANDREW PARK DR"], "#1d5c38", "#ffffff", 4.6, 0.8);
  streetSign.position.set(-38, yardY + 2.6, SITE.fenceS + 13);
  group.add(streetSign);
  group.add(cyl(0.05, 0.05, 2.6, MAT.steel, -38, yardY + 1.3, SITE.fenceS + 13.05, 8));
  { // power lines along Andrew Park Dr: poles, crossarms, sagging
    // wires (one LineSegments draw), transformer cans on two poles
    const poleMat = mat(0x4a3b2c, 0.95);
    const wirePts: number[] = [];
    const tops: Array<Array<[number, number, number]>> = [];
    for (let px = -115; px <= 135; px += 31) {
      const pz = SITE.fenceS + 31 - (px - 10) * Math.tan(0.16);
      group.add(cyl(0.14, 0.19, 10.6, poleMat, px, yardY + 5.3, pz, 10));
      const arm = box(2.6, 0.14, 0.14, poleMat, px, yardY + 10.1, pz);
      arm.rotation.y = 0.16;
      group.add(arm);
      const arm2 = box(1.7, 0.12, 0.12, poleMat, px, yardY + 9.35, pz);
      arm2.rotation.y = 0.16;
      group.add(arm2);
      if (px === -22 || px === 71) {
        group.add(cyl(0.42, 0.42, 1.15, MAT.darkSteel, px + 0.55, yardY + 8.9, pz, 14));
        group.add(cyl(0.46, 0.46, 0.08, MAT.steel, px + 0.55, yardY + 9.5, pz, 14));
      }
      solid(px - 0.22, px + 0.22, yardY, yardY + 10.6, pz - 0.22, pz + 0.22, "a power pole");
      const ca = Math.cos(0.16), sa = Math.sin(0.16);
      tops.push([-1.2, 0, 1.2].map((off) =>
        [px + off * ca, yardY + 10.22, pz - off * sa] as [number, number, number]));
    }
    for (let i = 0; i + 1 < tops.length; i++) {
      const a = tops[i] as Array<[number, number, number]>;
      const b = tops[i + 1] as Array<[number, number, number]>;
      for (let wI = 0; wI < 3; wI++) {
        const p0 = a[wI] as [number, number, number];
        const p1 = b[wI] as [number, number, number];
        let prev = p0;
        for (let seg = 1; seg <= 6; seg++) {
          const t = seg / 6;
          const sag = Math.sin(t * Math.PI) * 1.05;
          const cur: [number, number, number] = [
            p0[0] + (p1[0] - p0[0]) * t,
            p0[1] + (p1[1] - p0[1]) * t - sag,
            p0[2] + (p1[2] - p0[2]) * t,
          ];
          wirePts.push(prev[0], prev[1], prev[2], cur[0], cur[1], cur[2]);
          prev = cur;
        }
      }
    }
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute("position",
      new THREE.BufferAttribute(new Float32Array(wirePts), 3));
    const wires = new THREE.LineSegments(wireGeo,
      new THREE.LineBasicMaterial({ color: 0x14161a, transparent: true, opacity: 0.85 }));
    wires.frustumCulled = false;
    group.add(wires);
  }
  const jxnSign = sign(["JXN · JACKSON", "200 ANDREW PARK DR"], "#4d148c", "#ffffff", 5.2, 1.5, "#ff6200");
  jxnSign.position.set(14, HALL.height - 1.1, HALL.south + 0.35);
  group.add(jxnSign);
  // Yard markings: numbered hostler spots N1-N6 in the north row
  // (15m centres, 53' van length, ~37m of empty apron in front) +
  // three east spots. Nothing else is painted — the apron stays open
  // for swinging a semi + 53'.
  const stallMat = mat(0xf5c518, 0.85);
  // trailer lines at EVERY building door (David: the other
  // trailers at the building had none) — side lines running out
  // from the wall so backing to any door has a stall to aim at
  for (const [doorXs, wallZ, dir] of [
    [Array.from({ length: 18 }, (_, i) => -36 + i * 6), HALL.north, -1],
    [Array.from({ length: 16 }, (_, i) => -24 + i * 6), HALL.south, 1],
  ] as const) {
    for (const dx of doorXs) {
      for (const sx of [dx - 2.6, dx + 2.6]) {
        const line = box(0.14, 0.015, 17.6, stallMat,
          sx, yardY + 0.035, wallZ + dir * 8.8);
        line.castShadow = false;
        group.add(line);
      }
      const end = box(5.34, 0.015, 0.14, stallMat,
        dx, yardY + 0.035, wallZ + dir * 17.6);
      end.castShadow = false;
      group.add(end);
    }
  }
  SITE.northRowX.forEach((cx, i) => {
    for (const sx of [cx - 2.6, cx + 2.6]) {
      const line = box(0.14, 0.015, 17.6, stallMat, sx, yardY + 0.035, SITE.northRowZ);
      line.castShadow = false;
      group.add(line);
    }
    const back = box(5.34, 0.015, 0.14, stallMat, cx, yardY + 0.035, SITE.northRowZ - 8.8);
    back.castShadow = false;
    group.add(back);
    const spotSign = sign([`N${i + 1}`], "#23262b", "#f5c518", 2.6, 1.45);
    spotSign.position.set(cx, yardY + 1.9, SITE.northRowZ - 9.7);
    group.add(spotSign);
    const spotSignBack = sign([`N${i + 1}`], "#23262b", "#f5c518", 2.6, 1.45);
    spotSignBack.position.set(cx, yardY + 1.9, SITE.northRowZ - 9.78);
    spotSignBack.rotation.y = Math.PI;
    group.add(spotSignBack);
    group.add(cyl(0.05, 0.05, 1.9, MAT.steel, cx, yardY + 0.95, SITE.northRowZ - 9.74, 8));
    // huge painted spot number on the concrete at the nose of the
    // spot, readable from the cab coming down the aisle
    const paint = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 2.6),
      new THREE.MeshStandardMaterial({
        map: canvasTex(512, 256, (g, w, h) => {
          g.clearRect(0, 0, w, h);
          g.fillStyle = "rgba(245,197,24,0.92)";
          g.font = "900 190px Arial";
          g.textAlign = "center";
          g.fillText(`N${i + 1}`, w / 2, 195);
        }),
        transparent: true, roughness: 0.9,
      }),
    );
    paint.rotation.x = -Math.PI / 2;
    paint.position.set(cx, yardY + 0.045, SITE.northRowZ + 11.5);
    paint.receiveShadow = true;
    group.add(paint);
  });
  SITE.eastRowZ.forEach((cz, i) => {
    for (const sz of [cz - 2.6, cz + 2.6]) {
      const line = box(11, 0.015, 0.14, stallMat, SITE.eastRowX, yardY + 0.035, sz);
      line.castShadow = false;
      group.add(line);
    }
    const eSign = sign([`E${i + 1}`], "#23262b", "#f5c518", 1.8, 1.0);
    eSign.position.set(SITE.eastRowX + 6.2, yardY + 1.9, cz);
    eSign.rotation.y = -Math.PI / 2;
    group.add(eSign);
    group.add(cyl(0.05, 0.05, 1.9, MAT.steel, SITE.eastRowX + 6.24, yardY + 0.95, cz, 8));
    const paint = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 2.6),
      new THREE.MeshStandardMaterial({
        map: canvasTex(512, 256, (g, w, h) => {
          g.clearRect(0, 0, w, h);
          g.fillStyle = "rgba(245,197,24,0.92)";
          g.font = "900 190px Arial";
          g.textAlign = "center";
          g.fillText(`E${i + 1}`, w / 2, 195);
        }),
        transparent: true, roughness: 0.9,
      }),
    );
    paint.rotation.x = -Math.PI / 2;
    paint.rotation.z = Math.PI / 2;
    paint.position.set(SITE.eastRowX - 9.5, yardY + 0.045, cz);
    paint.receiveShadow = true;
    group.add(paint);
  });
  // traffic flow arrows on the north + south aprons (one-way loop)
  const arrowMat = mat(0xf2f0ea, 0.85);
  for (const [ax, az, rot] of [
    [-20, -54, -Math.PI / 2], [16, -54, -Math.PI / 2], [52, -54, -Math.PI / 2],
    [40, 54, Math.PI / 2], [4, 54, Math.PI / 2],
  ] as const) {
    const shaft = box(0.35, 0.015, 3.2, arrowMat, ax, yardY + 0.035, az);
    shaft.rotation.y = rot;
    shaft.castShadow = false;
    group.add(shaft);
    const head = box(1.3, 0.015, 1.3, arrowMat, ax, yardY + 0.035, az);
    head.rotation.y = rot + Math.PI / 4;
    head.position.x += Math.cos(rot) * 0 + (rot < 0 ? 2.2 : -2.2);
    head.castShadow = false;
    group.add(head);
  }

  // ---- building extension east + door rows both long sides
  const extFloor = box(112, 0.06, 52, mat(0x686a6e, 0.85), 14, -0.035, 0);
  extFloor.castShadow = false;
  group.add(extFloor);
  // foundation skirt: dock-height building sits on a concrete stem
  // wall down to yard level all round (ramp mouth excepted)
  const foundMat = mat(0x55585c, 0.95);
  const skirtH = -yardY;
  group.add(box(112.4, skirtH, 0.4, foundMat, 14, yardY / 2, HALL.north - 0.05));
  group.add(box(98.4, skirtH, 0.4, foundMat, 21, yardY / 2, HALL.south + 0.05));
  group.add(box(0.4, skirtH, 52.4, foundMat, 70.05, yardY / 2, 0));
  group.add(box(0.4, skirtH, 32, foundMat, -HALL.halfW - 0.05, yardY / 2, -10));
  group.add(box(0.4, skirtH, 12, foundMat, -HALL.halfW - 0.05, yardY / 2, 20));
  // east end wall + north/south walls for the extension (x 42..70)
  group.add(wallBox(0.3, HALL.height, 52.6, "#b9bcc0", "#4d148c", 70, HALL.height / 2, 0));
  // extension long walls built as segments around real door
  // openings (42..66 both sides) so the open roll-ups show the
  // dock inside, not a black panel (David)
  for (const wz of [HALL.north - 0.02, HALL.south + 0.02]) {
    let cur = 41.85;
    for (const dx of [42, 48, 54, 60, 66]) {
      const a = dx - 1.75;
      const b = dx + 1.75;
      if (a > cur) {
        group.add(wallBox(a - cur + 0.12, HALL.height, 0.3,
          "#b9bcc0", "#4d148c", (cur + a) / 2, HALL.height / 2, wz));
      }
      group.add(wallBox(b - a + 0.24, HALL.height - 4.1, 0.3,
        "#b9bcc0", "#4d148c", dx, 4.1 + (HALL.height - 4.1) / 2, wz));
      cur = b;
    }
    if (cur < 70.15) {
      group.add(wallBox(70.15 - cur + 0.12, HALL.height, 0.3,
        "#b9bcc0", "#4d148c", (cur + 70.15) / 2, HALL.height / 2, wz));
    }
  }
  solid(69.8, 70.2, -1.2, HALL.height, -26, 26, "the wall");
  solid(42, 70, -1.2, HALL.height, HALL.north - 0.2, HALL.north + 0.2, "the wall");
  solid(42, 70, -1.2, HALL.height, HALL.south - 0.2, HALL.south + 0.2, "the wall");
  const doorPanel = (x: number, z: number, num: number, rotY: number) => {
    // OPEN roll-up (David: all the building's semi doors open):
    // real opening into the dock, slats rolled at the header,
    // side tracks, number plate above. rotY 0 faces north (-z),
    // PI faces south (+z); inside faces pass the opposite rotY.
    const dir = rotY === 0 ? -1 : 1;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    // no recess panel: the opening is real, dock visible inside
    // rolled bundle: stacked slats curling at the header
    const slatMat = new THREE.MeshStandardMaterial({
      map: rollupDoorTex(num), roughness: 0.6, metalness: 0.4,
    });
    const bundle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 3.1, 14), slatMat);
    bundle.rotation.z = Math.PI / 2;
    bundle.position.set(0, 3.95, -0.05);
    g.add(bundle);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.5, 0.08), slatMat);
    lip.position.set(0, 3.62, -0.14);
    g.add(lip);
    for (const sd of [-1, 1]) {
      const track = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 3.9, 0.16), MAT.darkSteel);
      track.position.set(sd * 1.6, 1.95, -0.08);
      g.add(track);
    }
    const plate = sign([String(num)], "#14161c", "#ffb35c", 0.9, 0.55, "#ff6200");
    plate.position.set(0, 4.62, -0.1);
    plate.rotation.y = Math.PI;
    g.add(plate);
    group.add(g);
    const bumperZ = z + dir * 0.22;
    for (const sd of [-1, 1]) {
      group.add(box(0.34, 0.55, 0.24, MAT.rubber, x + sd * 1.35, 0.5, bumperZ));
    }
  };
  // North row: playable Doors 21-26 inside; modelled doors continue
  // the sequence west (20) and east (27-32) at the same 6m rhythm the
  // hostler jobs use. Doors 27-30 stay EMPTY — David spots yard pups
  // into them. Only a couple of trailers are backed in elsewhere.
  doorPanel(-36, HALL.north - 0.22, 20, 0);
  pupTrailer(group, -36, HALL.north - 4.63, 0, 0xffffff, "P-2210", airSolids);
  for (let i = 0; i < 6; i++) {
    const x = 36 + i * 6;
    doorPanel(x, HALL.north - 0.22, 27 + i, 0);
    if (x > 42) { // inside face too — open, same as outside
      doorPanel(x, HALL.north + 0.22, 27 + i, Math.PI);
    }
    if (i >= 4) pupTrailer(group, x, HALL.north - 4.63, 0, 0xffffff, `P-22${31 + i}`, airSolids);
  }
  // South row: Doors 41-56 down the whole long side, same doors inside
  // (behind staging) and out. A few trailers backed in, most doors
  // clear so the south apron reads open. Office occupies the SW stretch.
  for (let i = 0; i < 16; i++) {
    const x = -24 + i * 6;
    if ([41, 43, 45, 47, 49].includes(41 + i)) continue; // playable outbound
    doorPanel(x, HALL.south + 0.22, 41 + i, Math.PI);
    doorPanel(x, HALL.south - 0.22, 41 + i, 0); // inside face, open
    if ([48].includes(x)) {
      pupTrailer(group, x, HALL.south + 4.63, Math.PI, 0xf2f0ea, `P-23${Math.abs(x)}`, airSolids);
    }
  }

  // ---- roof: light-gray membrane, parapet, skylight strips, HVAC
  const roofMat = new THREE.MeshStandardMaterial({
    map: canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#c9c9c4";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const v = 185 + Math.floor(hash01(i) * 45);
        g.fillStyle = `rgba(${v},${v},${v - 4},0.55)`;
        g.fillRect(hash01(i + 3000) * w, hash01(i + 6000) * h, 4, 4);
      }
      g.strokeStyle = "rgba(120,120,116,0.8)";
      g.lineWidth = 3;
      for (let x = 0; x <= w; x += 86) {
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
      }
      for (let i = 0; i < 16; i++) {
        g.fillStyle = "rgba(105,100,92,0.22)";
        g.beginPath();
        g.ellipse(hash01(i + 77) * w, hash01(i + 177) * h, 30 + hash01(i) * 70, 16 + hash01(i + 5) * 34, 0, 0, Math.PI * 2);
        g.fill();
      }
    }, [10, 5]),
    roughness: 0.9,
  });
  const roof = box(113.2, 0.22, 53.2, roofMat, 14, HALL.height + 0.12, 0);
  roof.castShadow = false;
  group.add(roof);
  // the roof is solid from both sides: no punching out from inside,
  // no sinking in from above — and she can land on it
  solid(-42.6, 70.6, HALL.height + 0.01, HALL.height + 0.23, -26.6, 26.6, "the roof");
  // parapet caps
  group.add(box(113.2, 0.34, 0.24, MAT.steel, 14, HALL.height + 0.3, -26.45));
  group.add(box(113.2, 0.34, 0.24, MAT.steel, 14, HALL.height + 0.3, 26.45));
  group.add(box(0.24, 0.34, 53.2, MAT.steel, -42.45, HALL.height + 0.3, 0));
  group.add(box(0.24, 0.34, 53.2, MAT.steel, 70.45, HALL.height + 0.3, 0));
  // skylight strips + rooftop units + vents, in satellite-photo rows
  const skylightMat = mat(0x9fc4d8, 0.25, 0.3);
  for (const rz of [-16, 0, 16]) {
    for (let x = -34; x <= 62; x += 12) {
      group.add(rbox(5.2, 0.22, 1.5, skylightMat, x, HALL.height + 0.34, rz, 0.06));
      solid(x - 2.6, x + 2.6, HALL.height + 0.23, HALL.height + 0.45, rz - 0.75, rz + 0.75, "a skylight");
    }
  }
  for (let x = -28; x <= 60; x += 16) {
    for (const rz of [-8, 8]) {
      if (hash01(x + rz) < 0.25) continue;
      group.add(rbox(3.4, 1.15, 2.2, MAT.steel, x, HALL.height + 0.8, rz, 0.06));
      solid(x - 1.7, x + 1.7, HALL.height + 0.23, HALL.height + 1.45, rz - 1.1, rz + 1.1, "a rooftop unit");
      const fan = cyl(0.62, 0.62, 0.1, MAT.darkSteel, x - 0.8, HALL.height + 1.42, rz, 20);
      group.add(fan);
      const fan2 = cyl(0.62, 0.62, 0.1, MAT.darkSteel, x + 0.8, HALL.height + 1.42, rz, 20);
      group.add(fan2);
    }
  }
  for (let x = -38; x <= 66; x += 9) {
    group.add(cyl(0.22, 0.28, 0.7, MAT.steel, x, HALL.height + 0.55, -23, 12));
    group.add(cyl(0.22, 0.28, 0.7, MAT.steel, x + 4, HALL.height + 0.55, 23, 12));
    solid(x - 0.28, x + 0.28, HALL.height + 0.23, HALL.height + 0.9, -23.28, -22.72, "a roof vent");
    solid(x + 3.72, x + 4.28, HALL.height + 0.23, HALL.height + 0.9, 22.72, 23.28, "a roof vent");
  }

  // ---- trailer parking: three pups on the east edge, well spaced.
  // The north row is David's working row (movable trailers, engine
  // side) — no static trailers crowding it or the door aprons.
  SITE.eastRowZ.forEach((cz, i) => {
    pupTrailer(group, SITE.eastRowX, cz, Math.PI / 2, 0xffffff, `P-24${10 + i}`, airSolids);
  });
  // tight back-in at the north row: pups parked either side of the
  // empty N6 spot, so spotting there means threading between them
  pupTrailer(group, 27.5, SITE.northRowZ, Math.PI, 0xffffff, "P-2461", airSolids);
  pupTrailer(group, 42.5, SITE.northRowZ, Math.PI, 0xffffff, "P-2462", airSolids);
  // two road tractors parked clear of every apron and door swing
  yardTractor(group, 96, 68, -Math.PI / 2, 0x37424e, airSolids);
  yardTractor(group, -80, -70, Math.PI / 2, 0xe9e7e2, airSolids);

  // ---- employee parking: a real lot west of the gate drive.
  // The old pad was a raised square slab sitting in the road
  // drivers' route (gate x=-52) — they drove through the cars.
  // Now: flush asphalt at yard level, clear of the drive, curb
  // border with an entrance gap, two stall rows nose-out to a
  // centre aisle, wheel stops, islands and a sign.
  const lotX0 = -88, lotX1 = -58, lotZ0 = 59.5, lotZ1 = 76.5;
  const lotCx = (lotX0 + lotX1) / 2, lotCz = (lotZ0 + lotZ1) / 2;
  const lot = box(lotX1 - lotX0, 0.06, lotZ1 - lotZ0,
    mat(0x33363b, 0.95), lotCx, yardY + 0.03, lotCz);
  lot.castShadow = false;
  lot.receiveShadow = true;
  group.add(lot);
  // centre aisle paint + direction arrows
  group.add(box(lotX1 - lotX0 - 2, 0.012, 0.14, MAT.yellowPaint,
    lotCx, yardY + 0.07, lotCz));
  for (const ax of [-80, -68]) {
    const arrow = box(1.6, 0.012, 0.4, MAT.whitePaint,
      ax, yardY + 0.07, lotCz - 1.6);
    group.add(arrow);
    const head = box(0.7, 0.012, 0.9, MAT.whitePaint,
      ax + 1.1, yardY + 0.07, lotCz - 1.6);
    head.rotation.y = Math.PI / 4;
    group.add(head);
  }
  // curbs: perimeter with an entrance gap on the east side
  const curbMat = mat(0x8a8d90, 0.9);
  const curb = (w: number, d: number, x: number, z: number) => {
    const c = box(w, 0.16, d, curbMat, x, yardY + 0.08, z);
    c.castShadow = false;
    group.add(c);
  };
  curb(lotX1 - lotX0, 0.24, lotCx, lotZ0);
  curb(lotX1 - lotX0, 0.24, lotCx, lotZ1);
  curb(0.24, lotZ1 - lotZ0, lotX0, lotCz);
  curb(0.24, 5.5, lotX1, lotZ0 + 2.75); // east, north of entrance
  curb(0.24, 5.5, lotX1, lotZ1 - 2.75); // east, south of entrance
  // entrance apron tying the lot to the gate drive
  const lotApron = box(7, 0.05, 6, mat(0x3a3d42, 0.95),
    lotX1 + 3.5, yardY + 0.025, lotCz);
  lotApron.castShadow = false;
  group.add(lotApron);
  const carColors = [0x8c2f26, 0x2456a6, 0xd8d5cd, 0x23262b, 0x5a6b7a, 0x2e6b46, 0x7a3b12, 0xe9e7e2];
  let carIdx = 0;
  for (const rowZ of [63.3, 72.7]) {
    const noseNorth = rowZ < lotCz;
    for (let x = -85.5; x <= -61; x += 2.9) {
      group.add(box(0.12, 0.015, 5.4, MAT.whitePaint,
        x - 1.45, yardY + 0.065, rowZ));
      // wheel stop at the head of each stall
      group.add(box(1.5, 0.13, 0.16, curbMat, x,
        yardY + 0.1, rowZ + (noseNorth ? -2.45 : 2.45)));
      if (hash01(x * rowZ) < 0.3) continue;
      parkedCar(group, x, rowZ, noseNorth ? 0 : Math.PI,
        carColors[carIdx++ % carColors.length] as number, yardY + 0.06);
      solid(x - 0.95, x + 0.95, yardY, yardY + 1.45,
        rowZ - 2.3, rowZ + 2.3, "a parked car");
    }
  }
  // landscaped islands at the aisle ends
  for (const ix of [lotX0 + 1.6, lotX1 - 1.6]) {
    group.add(rbox(2.4, 0.22, 3.2, mat(0x2e4a2a, 0.95),
      ix, yardY + 0.11, lotCz, 0.08));
    group.add(cyl(0.09, 0.13, 1.6, mat(0x4a3826, 0.9),
      ix, yardY + 0.9, lotCz, 8));
    group.add(ball(0.95, mat(0x33582e, 0.9), ix, yardY + 2.1, lotCz));
    solid(ix - 1.2, ix + 1.2, yardY, yardY + 2.6,
      lotCz - 1.6, lotCz + 1.6, "a parking island");
  }
  const lotSign = sign(["EMPLOYEE", "PARKING"], "#1f4e79", "#ffffff", 2.2, 1.0);
  lotSign.position.set(lotX1 + 1.2, yardY + 2.2, lotCz - 4.2);
  lotSign.rotation.y = Math.PI / 2;
  group.add(lotSign);
  group.add(cyl(0.05, 0.05, 2.2, MAT.steel,
    lotX1 + 1.2, yardY + 1.1, lotCz - 4.2, 8));
  for (const [lx, lz] of [[-86, 60.5], [-73, 60.5], [-60, 60.5], [-86, 75.5], [-60, 75.5],
    [-44, -62], [30, -62], [68, -62], [88, -20], [88, 16], [-78, -8]] as const) {
    group.add(cyl(0.07, 0.1, 7.4, MAT.darkSteel, lx, yardY + 3.7, lz, 10));
    solid(lx - 0.14, lx + 0.14, yardY, yardY + 7.55, lz - 0.14, lz + 0.14, "a light pole");
    group.add(box(1.5, 0.09, 0.12, MAT.darkSteel, lx, yardY + 7.52, lz));
    for (const s of [-1, 1]) {
      const head = box(0.42, 0.16, 0.34, MAT.headlamp,
        lx + s * 0.55, yardY + 7.42, lz);
      head.rotation.x = 0.45;
      group.add(head);
    }
    const halo = glowSprite(2.6, 0xffc37a, 0.24);
    halo.position.set(lx, yardY + 7.4, lz);
    group.add(halo);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(4.4, 7.3, 22, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffc37a, transparent: true, opacity: 0.04,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    cone.position.set(lx, yardY + 3.75, lz);
    cone.castShadow = false;
    cone.receiveShadow = false;
    group.add(cone);
  }
  // apron puddles catching the yard lights + dusk sky
  for (const [px, pz, prx, prz] of [
    [-30, -48, 5.5, 2.4], [18, -58, 7, 2.8], [58, -44, 5, 2.2],
    [-16, 52, 6, 2.6], [36, 58, 5.4, 2.3], [84, 34, 4.6, 2],
    [-66, -30, 5, 2.2], [96, -34, 4.4, 1.9], [-58, 34, 4.2, 1.8],
  ] as const) {
    puddle(group, px, yardY + 0.04, pz, prx, prz, 0x3a4656);
  }
  // fence + gate around the yard (posts + top rail, chain-link suggestion)
  const fenceMat = mat(0x8a9096, 0.5, 0.7);
  const fenceRun = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.floor(len / 6);
    for (let i = 0; i <= n; i++) {
      const t = n === 0 ? 0 : i / n;
      group.add(cyl(0.04, 0.04, 2.4, fenceMat,
        x0 + (x1 - x0) * t, yardY + 1.2, z0 + (z1 - z0) * t, 8));
    }
    const rail = rodBetween(
      new THREE.Vector3(x0, yardY + 2.38, z0),
      new THREE.Vector3(x1, yardY + 2.38, z1), 0.025, fenceMat,
    );
    group.add(rail);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(len, 2.25),
      new THREE.MeshStandardMaterial({
        color: 0xaab2ba, transparent: true, opacity: 0.16,
        side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6,
      }),
    );
    mesh.position.set((x0 + x1) / 2, yardY + 1.2, (z0 + z1) / 2);
    mesh.rotation.y = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
    group.add(mesh);
  };
  fenceRun(SITE.fenceW, SITE.fenceN, SITE.fenceE, SITE.fenceN);
  fenceRun(SITE.fenceE, SITE.fenceN, SITE.fenceE, SITE.fenceS);
  fenceRun(SITE.fenceW, SITE.fenceN, SITE.fenceW, SITE.fenceS);
  fenceRun(SITE.fenceW, SITE.fenceS, -60, SITE.fenceS);
  fenceRun(-44, SITE.fenceS, SITE.fenceE, SITE.fenceS);
  // gate house by the access road
  const gateHouse = new THREE.Group();
  gateHouse.position.set(-41.5, yardY, SITE.fenceS + 3);
  gateHouse.add(rbox(2.6, 2.7, 2.6, mat(0xd9d5cc, 0.85), 0, 1.35, 0, 0.04));
  gateHouse.add(box(2.9, 0.16, 2.9, MAT.darkSteel, 0, 2.78, 0));
  gateHouse.add(box(2.2, 0.9, 0.06, mat(0x2c3e50, 0.2, 0.4), 0, 1.75, -1.32));
  const gateSign = sign(["FREIGHTLINE", "CHECK IN"], "#4d148c", "#ffffff", 2.2, 0.7, "#ff6200");
  gateSign.position.set(0, 2.35, -1.36);
  gateSign.rotation.y = Math.PI;
  gateHouse.add(gateSign);
  group.add(gateHouse);
  solid(-42.9, -40.1, yardY, yardY + 2.9, SITE.fenceS + 1.6, SITE.fenceS + 4.4, "the gate house");

  // ---- retention pond northeast + reeds
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(17, 36),
    new THREE.MeshStandardMaterial({
      color: 0x22343c, roughness: 0.12, metalness: 0.55,
    }),
  );
  pond.rotation.x = -Math.PI / 2;
  pond.scale.set(1.25, 0.72, 1);
  pond.position.set(152, yardY + 0.02, -80);
  group.add(pond);
  const pondRim = new THREE.Mesh(
    new THREE.RingGeometry(16.4, 18.6, 36),
    mat(0x6b5f4a, 1),
  );
  pondRim.rotation.x = -Math.PI / 2;
  pondRim.scale.set(1.25, 0.72, 1);
  pondRim.position.set(152, yardY + 0.005, -80);
  group.add(pondRim);
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const rx = 152 + Math.cos(a) * 20.5;
    const rz = -80 + Math.sin(a) * 11.8;
    group.add(rodBetween(
      new THREE.Vector3(rx, yardY, rz),
      new THREE.Vector3(rx + (hash01(i) - 0.5) * 0.5, yardY + 0.9 + hash01(i + 9) * 0.7, rz),
      0.018, mat(0x8a7a52, 1),
    ));
  }

  // ---- woods south + east (bare winter trees + pines), instanced trunks
  const treeSpots: Array<[number, number, number]> = [];
  for (let i = 0; i < 150; i++) {
    const south = hash01(i * 3) > 0.42;
    const x = south ? -100 + hash01(i * 7) * 240 : 132 + hash01(i * 7) * 52;
    const z = south ? 96 + hash01(i * 11) * 56 : -104 + hash01(i * 11) * 200;
    if (Math.hypot(x + 52, z - 100) < 14) continue; // keep the road clear
    treeSpots.push([x, z, 0.75 + hash01(i * 13) * 0.8]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 4.6, 7);
  const trunks = new THREE.InstancedMesh(trunkGeo, mat(0x4a3a2c, 1), treeSpots.length);
  const canopyGeo = new THREE.ConeGeometry(2.1, 5.6, 8);
  const canopies = new THREE.InstancedMesh(canopyGeo, mat(0x3d4a34, 1), treeSpots.length);
  const branchGeo = new THREE.CylinderGeometry(0.035, 0.07, 2.6, 5);
  const branches = new THREE.InstancedMesh(branchGeo, mat(0x54443a, 1), treeSpots.length * 3);
  const tm = new THREE.Matrix4();
  let bi = 0;
  treeSpots.forEach(([x, z, sc], i) => {
    tm.compose(
      new THREE.Vector3(x, yardY + 2.3 * sc, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hash01(i) * 6.3, 0)),
      new THREE.Vector3(sc, sc, sc),
    );
    trunks.setMatrixAt(i, tm);
    const pine = hash01(i * 17) > 0.55;
    tm.compose(
      new THREE.Vector3(x, yardY + (pine ? 6.4 : 5.6) * sc, z),
      new THREE.Quaternion(),
      new THREE.Vector3(sc * (pine ? 1 : 1.25), sc * (pine ? 1 : 0.62), sc * (pine ? 1 : 1.25)),
    );
    canopies.setMatrixAt(i, tm);
    for (let k = 0; k < 3; k++) {
      const a = hash01(i * 19 + k) * Math.PI * 2;
      tm.compose(
        new THREE.Vector3(x + Math.cos(a) * 0.8 * sc, yardY + 4.6 * sc, z + Math.sin(a) * 0.8 * sc),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(
          Math.sin(a) * 0.85, 0, Math.cos(a) * 0.85)),
        new THREE.Vector3(sc, sc, sc),
      );
      branches.setMatrixAt(bi++, tm);
    }
  });
  group.add(trunks);
  group.add(canopies);
  group.add(branches);

  // ---- horizon: low dusk hills, a water tower, distant lit
  // warehouses so the yard sits in a place, not a void
  const hillMat = mat(0x2e3440, 1);
  for (const [hx, hz, hr, hh] of [
    [-190, -120, 130, 17], [40, -205, 170, 21], [230, -90, 140, 18],
    [245, 90, 150, 15], [-60, 215, 180, 14], [-225, 70, 130, 16],
  ] as const) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(hr, hh, 24), hillMat);
    hill.position.set(hx, yardY + hh / 2 - 1.5, hz);
    hill.scale.z = 0.55;
    hill.castShadow = false;
    hill.receiveShadow = false;
    group.add(hill);
  }
  // water tower NW with a red aircraft beacon
  const tower = new THREE.Group();
  tower.position.set(-168, yardY, -148);
  for (const [tx, tz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]] as const) {
    tower.add(rodBetween(
      new THREE.Vector3(tx * 1.5, 0, tz * 1.5),
      new THREE.Vector3(tx, 26, tz), 0.22, MAT.darkSteel));
  }
  tower.add(cyl(7.5, 6.2, 8, mat(0x9aa4ae, 0.6, 0.4), 0, 30, 0, 22));
  const towerRoof = new THREE.Mesh(
    new THREE.ConeGeometry(7.8, 3.2, 22), mat(0x6b727a, 0.7, 0.3));
  towerRoof.position.y = 35.6;
  tower.add(towerRoof);
  const beaconGlow = glowSprite(3.2, 0xff2a2a, 0.65);
  beaconGlow.position.y = 37.6;
  tower.add(beaconGlow);
  tower.add(ball(0.32, MAT.redLamp, 0, 37.6, 0));
  const towerSign = sign(["JACKSON"], "#4d148c", "#ffffff", 9, 2.2, "#ff6200");
  towerSign.position.set(0, 30.5, 7.05);
  tower.add(towerSign);
  group.add(tower);
  // distant warehouses with lit windows E + N
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd9a0, emissive: 0xffb45e, emissiveIntensity: 1.5,
    roughness: 0.4,
  });
  for (const [bx, bz, bw, bh, rot] of [
    [205, -30, 64, 13, 0.2], [190, 62, 52, 11, -0.15],
    [-40, -178, 78, 12, 0.05], [96, -168, 58, 14, -0.1],
    [-198, 26, 56, 11, 0.35],
  ] as const) {
    const bld = new THREE.Group();
    bld.position.set(bx, yardY, bz);
    bld.rotation.y = rot;
    bld.add(box(bw, bh, 26, mat(0x3c424c, 0.9), 0, bh / 2, 0));
    bld.add(box(bw + 1, 0.6, 27, mat(0x2c313a, 0.95), 0, bh + 0.3, 0));
    for (let i = 0; i < Math.floor(bw / 6); i++) {
      if (hash01(bx + i * 7) < 0.35) continue;
      bld.add(box(2.6, 1.7, 0.15, winGlowMat,
        -bw / 2 + 5 + i * 6, 3.2 + (i % 2) * 3.4, 13.1));
    }
    group.add(bld);
  }
}

