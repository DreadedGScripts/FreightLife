// David's semi tractor (day cab, FedEx Freight style) + 53' dry vans
// for the yard job: back trailers squarely into dock doors and yard
// spots with the real coupling procedure — kingpin, tug test, crank
// landing gear, glad hands + light cord, chocks.
// A human drives David first; AI Walt only fills in when nobody does.
import * as THREE from "three";
import {
  MAT, ball, boltRow, box, buildOperator, fenderShell, canvasTex, contactShadow, cyl, glowSprite,
  headlightCone, hose, isLowDetail, mat, paintMat, rivetLine, weldBead,
  mergeStaticMeshes, nameSprite, rbox, rodBetween, type CharacterLook,
} from "./builders";
import { RAMP } from "./warehouse";

export interface HostlerRig {
  group: THREE.Group;
  fifthWheel: THREE.Group;
  beacon: THREE.Mesh;
  operator: THREE.Group;
  frontWheels: THREE.Group[];
  rearWheels: THREE.Group[];
  steerWheel: THREE.Mesh;
  /** Live main mirror glass L/R (engine feeds rear render targets). */
  mirrors: THREE.Mesh[];
  /** Spotter + rearview materials sharing the main mirror feed. */
  mirrorShareMats: Array<{ mat: THREE.MeshStandardMaterial; side: number }>;
  /** Fifth-wheel release handle group (animated on disconnect). */
  releaseHandle: THREE.Group;
  /** Dash radio display — same station as the dock boombox. */
  setRadioDisplay: (genre: string, station: string) => void;
  /** Headlight beam cones + halos; engine fades them by viewing
   *  angle so they never shine backwards at the camera. */
  headlightFx: THREE.Object3D[];
}

/** Semi geometry (metres, forward = -Z): steer axle z=-2.9, drive
 *  tandems z=1.7/3.0, fifth wheel z=2.35, bumper z=-4.6. */
export const SEMI = { fifthWheelZ: 2.19, wheelbase: 4.0, steerMax: 0.88 }; // x0.93 rig scale
/** 53' van: kingpin 6.9m ahead of centre, tandem centre 5.65m behind. */
export const VAN = { halfLen: 8.1, kingpin: 6.9, axle: 5.65 };

function semiWheel(r: number, w: number, dual: boolean): THREE.Group {
  const g = new THREE.Group();
  const tire = cyl(r, r, w, MAT.rubber, 0, 0, 0, 26);
  tire.rotation.z = Math.PI / 2;
  g.add(tire);
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.8, r * 0.05, 8, 30), MAT.rubber);
    ring.position.x = s * (w / 2 + 0.002);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
  }
  const hub = cyl(r * 0.52, r * 0.52, w + 0.02, MAT.chrome, 0, 0, 0, 20);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  const cap = cyl(r * 0.2, r * 0.2, w + 0.06, MAT.darkSteel, 0, 0, 0, 14);
  cap.rotation.z = Math.PI / 2;
  g.add(cap);
  // lug nuts both faces
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(cyl(0.028, 0.028, 0.035, MAT.darkSteel,
        s * (w / 2 + 0.015), Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, 6));
    }
  }
  // tread blocks
  const treadGeo = new THREE.BoxGeometry(w * 0.92, 0.035, r * 0.3);
  const treads = new THREE.InstancedMesh(treadGeo, MAT.rubber, 20);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    m4.compose(
      new THREE.Vector3(0, Math.cos(a) * (r + 0.004), Math.sin(a) * (r + 0.004)),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-a, dual ? 0.3 : 0, 0, "YXZ")),
      new THREE.Vector3(1, 1, 1),
    );
    treads.setMatrixAt(i, m4);
  }
  treads.castShadow = true;
  g.add(treads);
  mergeStaticMeshes(g);
  return g;
}

/**
 * Detailed day-cab semi tractor in FreightLine white/purple/orange:
 * hood + grille, glass cab with interior, mirrors, exhaust stack,
 * fuel tanks, steps, tandem drives, fifth wheel, air lines.
 */
export function buildHostler(look: CharacterLook, label: string): HostlerRig {
  const g = new THREE.Group();
  const white = paintMat(0xf2f0ea, 0.3);
  const purple = paintMat(0x4d148c, 0.34);
  const orange = paintMat(0xff6200, 0.38);
  const dark = mat(0x23262b, 0.7, 0.3);
  // tinted but SEE-THROUGH glass (David: first person must see out
  // the window) — opaque glass made the cab view blind
  const glass = new THREE.MeshStandardMaterial({
    color: 0x33506b, roughness: 0.05, metalness: 0.25,
    envMapIntensity: 1.8,
    transparent: true, opacity: 0.34, depthWrite: false,
  });

  // frame rails + rear deck/catwalk
  for (const sx of [-0.42, 0.42]) {
    g.add(box(0.16, 0.3, 8.2, dark, sx, 0.88, -0.3));
  }
  g.add(box(1.5, 0.06, 1.1, MAT.darkSteel, 0, 1.06, 0.75)); // catwalk
  for (let i = 0; i < 5; i++) {
    g.add(box(1.4, 0.025, 0.1, MAT.steel, 0, 1.1, 0.35 + i * 0.2));
  }
  // fifth wheel on sliding rails between the tandems
  const fifthWheel = new THREE.Group();
  fifthWheel.position.set(0, 1.16, SEMI.fifthWheelZ);
  const plate = cyl(0.46, 0.5, 0.09, MAT.darkSteel, 0, 0.1, 0, 26);
  fifthWheel.add(plate);
  fifthWheel.add(box(0.16, 0.06, 0.55, MAT.blackPlastic, 0, 0.16, 0.3)); // slot
  fifthWheel.add(box(0.7, 0.14, 0.5, dark, 0, -0.02, 0)); // pivot mount
  // locking jaws either side of the kingpin slot — they swing shut
  // around the pin during the coupling animation (engine drives
  // jawL/jawR rotation; open = angled out, locked = closed in)
  for (const sd of [-1, 1]) {
    const jaw = new THREE.Group();
    jaw.name = sd < 0 ? "jawL" : "jawR";
    jaw.position.set(sd * 0.14, 0.17, 0.1);
    const jawArm = rbox(0.09, 0.07, 0.34, MAT.steel, sd * -0.03, 0, -0.1, 0.02);
    jaw.add(jawArm);
    jaw.add(ball(0.045, MAT.darkSteel, 0, 0.01, 0.06));
    jaw.rotation.y = sd * -0.55; // open
    fifthWheel.add(jaw);
  }
  g.add(fifthWheel);
  // fifth-wheel release handle on the driver's side frame rail —
  // the character reaches under and pulls this to uncouple
  const releaseHandle = new THREE.Group();
  releaseHandle.name = "releaseHandle";
  releaseHandle.position.set(-0.58, 0.98, SEMI.fifthWheelZ - 0.25);
  releaseHandle.add(rodBetween(
    new THREE.Vector3(0.3, 0.06, 0), new THREE.Vector3(0, 0, 0),
    0.018, MAT.steel));
  const grip = cyl(0.028, 0.028, 0.22, mat(0xc0272d, 0.55), -0.06, 0, 0, 12);
  grip.rotation.z = Math.PI / 2;
  releaseHandle.add(grip);
  g.add(releaseHandle);
  for (const sx of [-0.45, 0.45]) {
    g.add(box(0.12, 0.1, 1.6, MAT.steel, sx, 1.08, SEMI.fifthWheelZ));
  }
  // mudflaps + rear light bar
  for (const sx of [-1, 1]) {
    g.add(rbox(0.62, 0.66, 0.05, MAT.rubber, sx * 0.98, 0.44, 3.68, 0.02));
    g.add(box(0.3, 0.16, 0.05, MAT.redLamp, sx * 0.85, 0.92, 3.82));
    g.add(rbox(0.9, 0.1, 1.9, white, sx * 0.98, 1.14, 2.35, 0.045)); // tandem fenders
  }
  g.add(box(2.0, 0.14, 0.08, dark, 0, 0.92, 3.82));

  // ---- hood, grille, bumper, headlights, fenders
  const hood = rbox(2.28, 0.92, 2.25, white, 0, 1.62, -3.32, 0.22);
  hood.rotation.x = 0.045;
  g.add(hood);
  g.add(rbox(2.3, 0.3, 2.2, purple, 0, 1.18, -3.32, 0.1)); // lower band
  g.add(rbox(1.7, 0.95, 0.14, MAT.chrome, 0, 1.5, -4.46, 0.07)); // grille
  for (let i = 0; i < 6; i++) {
    g.add(box(1.55, 0.07, 0.04, dark, 0, 1.18 + i * 0.14, -4.54));
  }
  g.add(rbox(2.44, 0.34, 0.16, MAT.chrome, 0, 0.62, -4.56, 0.08)); // bumper
  for (const sx of [-1, 1]) {
    g.add(rbox(0.52, 0.24, 0.08, MAT.headlamp, sx * 0.88, 1.32, -4.48, 0.03));
    g.add(box(0.4, 0.12, 0.06, MAT.amberBeacon, sx * 0.88, 1.08, -4.5));
    const fender = fenderShell(0.7, 0.54, white);
    fender.position.set(sx * 1.02, 0.56, -2.9);
    g.add(fender);
    g.add(box(0.06, 0.5, 0.9, purple, sx * 1.16, 1.62, -3.5)); // hood stripe
  }

  // ---- cab shell: HOLLOW, panel-built (David: proper interior,
  // not a block). Floor, cowl, door skins + inner trim, back wall,
  // raked pillars, roof + headliner — the driver sits IN it and
  // the cab camera sees dash/wheel/mirrors, not solid geometry.
  const mirrors: THREE.Mesh[] = [];
  const mirrorShareMats: Array<{
    mat: THREE.MeshStandardMaterial; side: number;
  }> = [];
  const cab = new THREE.Group();
  cab.position.set(0, 0, -0.95);
  const trim = mat(0x3a3f46, 0.92); // interior trim grey
  const trimDark = mat(0x26292f, 0.95);
  cab.add(rbox(2.44, 0.12, 2.26, trimDark, 0, 1.08, 0, 0.04)); // floor pan
  cab.add(box(2.3, 0.03, 2.1, mat(0x1c1d20, 0.98), 0, 1.16, 0)); // floor mat
  cab.add(rbox(2.5, 1.24, 0.12, white, 0, 1.66, -1.1, 0.05)); // front cowl
  cab.add(rbox(2.5, 2.34, 0.1, white, 0, 2.22, 1.12, 0.05)); // back wall
  cab.add(box(1.5, 0.62, 0.04, glass, 0, 2.78, 1.1)); // rear window
  cab.add(box(2.34, 2.2, 0.04, trim, 0, 2.2, 1.05)); // back wall trim
  cab.add(box(1.5, 0.62, 0.03, glass, 0, 2.78, 1.06));
  for (const sx of [-1, 1]) {
    // door skin + rear quarter skin, purple/orange livery bands
    cab.add(rbox(0.08, 1.24, 1.06, white, sx * 1.22, 1.66, -0.42, 0.035));
    cab.add(rbox(0.08, 1.24, 1.1, white, sx * 1.22, 1.66, 0.6, 0.035));
    cab.add(box(0.03, 0.34, 2.26, purple, sx * 1.27, 1.24, 0));
    cab.add(box(0.03, 0.12, 2.26, orange, sx * 1.27, 1.47, 0));
    cab.add(box(2.52, 0.34, 0.03, purple, 0, 1.24, -1.17));
    cab.add(box(2.52, 0.12, 0.03, orange, 0, 1.47, -1.17));
    // inner door trim: panel, armrest, pocket, speaker, pull handle
    cab.add(rbox(0.05, 1.05, 0.98, trim, sx * 1.16, 1.72, -0.42, 0.02));
    cab.add(rbox(0.09, 0.07, 0.55, trimDark, sx * 1.12, 1.98, -0.35, 0.03));
    cab.add(box(0.04, 0.28, 0.6, trimDark, sx * 1.14, 1.38, -0.4));
    const speaker = cyl(0.11, 0.11, 0.03, MAT.blackPlastic, sx * 1.13, 1.32, -0.78, 18);
    speaker.rotation.z = Math.PI / 2;
    cab.add(speaker);
    cab.add(box(0.04, 0.05, 0.24, MAT.chrome, sx * 1.12, 2.14, -0.05));
    cab.add(box(0.04, 0.16, 0.05, trimDark, sx * 1.13, 2.2, -0.82)); // window switches
    // raked A-pillar + B/C pillars (shaped, not a glass box)
    const aPillar = rbox(0.09, 1.2, 0.11, white, sx * 1.2, 2.78, -1.0, 0.035);
    aPillar.rotation.x = 0.16;
    cab.add(aPillar);
    cab.add(rbox(0.08, 1.14, 0.1, white, sx * 1.22, 2.78, 0.12, 0.03));
    cab.add(rbox(0.09, 1.14, 0.12, white, sx * 1.22, 2.78, 1.08, 0.03));
    cab.add(box(0.06, 0.09, 2.2, white, sx * 1.22, 3.3, 0.02)); // cant rail
    // interior grab handle on the A-pillar
    cab.add(rodBetween(
      new THREE.Vector3(sx * 1.1, 2.95, -0.92),
      new THREE.Vector3(sx * 1.1, 2.55, -0.98), 0.016, MAT.chrome));
  }
  cab.add(rbox(2.58, 0.17, 2.4, white, 0, 3.38, 0, 0.085)); // roof
  cab.add(box(2.36, 0.05, 2.2, mat(0x9aa0a8, 0.95), 0, 3.27, 0)); // headliner
  // overhead console + dome light + sun visors + rearview mirror
  cab.add(rbox(1.1, 0.12, 0.34, trimDark, 0, 3.2, -0.85, 0.04));
  cab.add(ball(0.045, MAT.headlamp, 0, 3.13, -0.85));
  for (const sx of [-1, 1]) {
    const visor = rbox(0.72, 0.03, 0.3, trim, sx * 0.52, 3.18, -1.0, 0.012);
    visor.rotation.x = -0.35;
    cab.add(visor);
  }
  cab.add(rbox(0.44, 0.15, 0.04, MAT.blackPlastic, 0, 3.08, -1.02, 0.02));
  const rearviewMat = MAT.mirror.clone();
  mirrorShareMats.push({ mat: rearviewMat, side: -1 });
  const rearview = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.12), rearviewMat);
  rearview.position.set(0, 3.08, -0.995);
  cab.add(rearview);
  cab.add(rbox(2.3, 0.07, 0.42, purple, 0, 3.24, -1.28, 0.03)); // sun visor
  for (let i = 0; i < 5; i++) {
    cab.add(ball(0.035, MAT.amberBeacon, -0.72 + i * 0.36, 3.3, -1.22));
  }
  // windshield + side glass frames
  const shield = box(2.2, 0.98, 0.05, glass, 0, 2.78, -1.1);
  shield.rotation.x = 0.1;
  cab.add(shield);
  for (const sx of [-1, 1]) {
    cab.add(box(0.05, 0.92, 1.0, glass, sx * 1.22, 2.78, -0.42)); // door glass
    cab.add(box(0.05, 0.7, 0.62, glass, sx * 1.22, 2.82, 0.62)); // rear side glass
    // door outline, handle, steps, grab rail
    cab.add(box(0.03, 1.9, 0.04, dark, sx * 1.26, 2.1, -0.95));
    cab.add(box(0.03, 1.9, 0.04, dark, sx * 1.26, 2.1, 0.08));
    cab.add(box(0.05, 0.05, 0.3, MAT.chrome, sx * 1.28, 2.02, -0.18));
    cab.add(rbox(0.46, 0.06, 0.78, MAT.darkSteel, sx * 1.34, 0.52, -0.45, 0.025));
    cab.add(rbox(0.42, 0.06, 0.78, MAT.darkSteel, sx * 1.3, 0.9, -0.45, 0.025));
    cab.add(rodBetween(
      new THREE.Vector3(sx * 1.28, 1.05, 0.18),
      new THREE.Vector3(sx * 1.28, 2.5, 0.18), 0.022, MAT.chrome,
    ));
    // mirrors: main + convex spotter on arms
    cab.add(rodBetween(
      new THREE.Vector3(sx * 1.2, 3.05, -1.02),
      new THREE.Vector3(sx * 1.58, 2.98, -1.14), 0.024, dark,
    ));
    cab.add(rbox(0.1, 0.64, 0.38, MAT.blackPlastic, sx * 1.58, 2.7, -1.14, 0.03));
    // live mirror glass angled at the driver, big enough to read
    // in first person (David); engine renders the trailer behind
    const mGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.58), MAT.mirror.clone());
    mGlass.position.set(sx * 1.52, 2.7, -1.14);
    mGlass.rotation.y = sx < 0 ? Math.PI / 2 - 0.22 : -Math.PI / 2 + 0.22;
    mGlass.userData.side = sx;
    mGlass.userData.fov = 58;
    cab.add(mGlass);
    mirrors.push(mGlass);
    cab.add(ball(0.11, MAT.blackPlastic, sx * 1.58, 2.36, -1.12, 0.55, 1, 1));
    const spotMat = MAT.mirror.clone();
    mirrorShareMats.push({ mat: spotMat, side: sx });
    cab.add(ball(0.095, spotMat, sx * 1.545, 2.36, -1.12, 0.4, 0.92, 0.92));
    // door decal
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.42),
      new THREE.MeshStandardMaterial({
        map: canvasTex(384, 170, (gc, w, h) => {
          gc.fillStyle = "#f2f0ea";
          gc.fillRect(0, 0, w, h);
          gc.font = "900 52px Arial";
          gc.textAlign = "center";
          gc.fillStyle = "#4d148c";
          gc.fillText("FREIGHT", w / 2 - 52, 68);
          gc.fillStyle = "#ff6200";
          gc.fillText("LINE", w / 2 + 118, 68);
          gc.fillStyle = "#3c4046";
          gc.font = "700 30px Arial";
          gc.fillText("YD-7 · DAVID", w / 2, 122);
        }),
        roughness: 0.55,
      }),
    );
    decal.position.set(sx * 1.265, 1.82, -0.45);
    decal.rotation.y = sx * Math.PI / 2;
    cab.add(decal);
  }
  // air horns + beacon on the roof
  for (const sx of [-0.55, 0.55]) {
    const horn = cyl(0.1, 0.045, 0.42, MAT.chrome, sx, 3.54, -0.55, 12);
    horn.rotation.x = Math.PI / 2;
    cab.add(horn);
  }
  const beacon = cyl(0.09, 0.11, 0.16, mat(0xff9500, 0.35, 0.1), 0, 3.55, 0.55, 14);
  cab.add(beacon);
  g.add(cab);

  // exhaust stack behind cab (right), heat shield, curved tip
  g.add(cyl(0.075, 0.075, 2.7, MAT.chrome, 1.16, 2.35, 0.42, 14));
  g.add(cyl(0.105, 0.105, 1.5, MAT.steel, 1.16, 2.5, 0.42, 14));
  const stackTip = cyl(0.075, 0.075, 0.4, MAT.chrome, 1.16, 3.78, 0.34, 12);
  stackTip.rotation.x = 0.5;
  g.add(stackTip);
  // fuel tanks, battery box, DEF tank
  for (const sx of [-1, 1]) {
    const tank = cyl(0.34, 0.34, 1.7, MAT.chrome, sx * 1.02, 0.78, 0.15, 20);
    tank.rotation.x = Math.PI / 2;
    g.add(tank);
    for (const tz of [-0.45, 0.15, 0.75]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.02, 8, 24), dark);
      strap.position.set(sx * 1.02, 0.78, tz);
      g.add(strap);
    }
    g.add(cyl(0.06, 0.06, 0.08, dark, sx * 1.02, 1.14, -0.3, 10)); // filler cap
  }
  g.add(rbox(0.55, 0.55, 0.9, dark, -1.0, 0.82, 1.15, 0.08)); // battery box
  // pogo stick + coiled air lines behind the cab
  g.add(cyl(0.025, 0.025, 0.85, MAT.steel, 0, 1.5, 0.55, 10));
  for (const [hx, hc] of [[-0.22, 0xc0272d], [0.22, 0x2456a6], [0, 0x17181a]] as const) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 22), mat(hc, 0.85));
    coil.position.set(hx, 1.72, 0.58);
    g.add(coil);
    g.add(ball(0.045, MAT.chrome, hx, 1.52, 0.58));
  }

  // ---- wheels: steer + tandem drives
  const frontWheels: THREE.Group[] = [];
  const rearWheels: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const fw = semiWheel(0.56, 0.44, false);
    fw.position.set(sx * 1.02, 0.56, -2.9);
    fw.rotation.order = "YXZ";
    g.add(fw);
    frontWheels.push(fw);
    for (const wz of [1.7, 3.0]) {
      const rw = semiWheel(0.51, 0.62, true);
      rw.position.set(sx * 0.98, 0.51, wz);
      g.add(rw);
      rearWheels.push(rw);
    }
  }

  // ---- driver in the LEFT seat (US day cab), wheel/dash aligned
  // to his hands and to the first-person cab camera eye
  const operator = buildOperator(look);
  operator.position.set(-0.52, 1.84, -0.72); // LEFT seat (David)
  operator.scale.setScalar(0.96);
  g.add(operator);
  for (const seatX of [-0.52, 0.52]) { // driver + passenger seats
    g.add(rbox(0.7, 0.15, 0.6, MAT.seatVinyl, seatX, 1.78, -0.72, 0.05));
    const seatBack = rbox(0.7, 0.85, 0.15, MAT.seatVinyl, seatX, 2.24, -0.38, 0.05);
    seatBack.rotation.x = 0.1;
    g.add(seatBack);
    g.add(box(0.52, 0.62, 0.52, dark, seatX, 1.4, -0.72)); // air-ride pedestal
  }
  const wheelY = 1.84 + 0.34 * 0.96;
  const wheelZ = -0.72 - 0.5 * 0.96;
  const steerWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.23, 0.03, 12, 36), MAT.blackPlastic,
  );
  steerWheel.position.set(-0.52, wheelY, wheelZ);
  steerWheel.rotation.x = Math.PI / 2 - 0.5;
  steerWheel.castShadow = true;
  // spokes + hub + horn pad as children: they turn with the rim
  for (const a of [Math.PI / 2, Math.PI / 2 + 2.25, Math.PI / 2 - 2.25]) {
    const spoke = box(0.045, 0.21, 0.03, MAT.blackPlastic,
      Math.cos(a) * 0.105, Math.sin(a) * 0.105, 0);
    spoke.rotation.z = a - Math.PI / 2;
    steerWheel.add(spoke);
  }
  const hornPad = cyl(0.075, 0.085, 0.045, MAT.blackPlastic, 0, 0, 0.012, 18);
  hornPad.rotation.x = Math.PI / 2;
  steerWheel.add(hornPad);
  g.add(steerWheel);
  g.add(rodBetween(
    new THREE.Vector3(-0.52, 1.92, -1.72),
    new THREE.Vector3(-0.52, wheelY, wheelZ), 0.04, dark, 0.034,
  ));
  // dash with gauge cluster
  const dash = rbox(2.2, 0.42, 0.5, MAT.blackPlastic, 0, 2.12, -1.78, 0.06);
  g.add(dash);
  const gauges = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.34),
    new THREE.MeshStandardMaterial({
      map: canvasTex(384, 140, (gc, w, h) => {
        gc.fillStyle = "#14181e";
        gc.fillRect(0, 0, w, h);
        for (const [cx, label] of [[70, "RPM"], [170, "MPH"], [270, "AIR"], [345, "FUEL"]] as const) {
          gc.strokeStyle = "#e8e6e0";
          gc.lineWidth = 4;
          gc.beginPath();
          gc.arc(cx, 62, 42, Math.PI * 0.75, Math.PI * 2.25);
          gc.stroke();
          gc.strokeStyle = "#ff6200";
          gc.lineWidth = 5;
          gc.beginPath();
          gc.moveTo(cx, 62);
          gc.lineTo(cx + 26, 62 - 26);
          gc.stroke();
          gc.fillStyle = "#e8e6e0";
          gc.font = "800 20px Arial";
          gc.textAlign = "center";
          gc.fillText(label, cx, 128);
        }
      }),
      emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4,
    }),
  );
  gauges.position.set(-0.52, 2.2, -1.52);
  gauges.rotation.x = -0.25;
  g.add(gauges);
  // dash radio (David): same station as the dock boombox, synced,
  // playing in the cab at 3%. Display shows what's on.
  const radioCanvas = document.createElement("canvas");
  radioCanvas.width = 384;
  radioCanvas.height = 128;
  const radioTex = new THREE.CanvasTexture(radioCanvas);
  radioTex.colorSpace = THREE.SRGBColorSpace;
  const setRadioDisplay = (genre: string, station: string) => {
    const gc = radioCanvas.getContext("2d");
    if (!gc) return;
    gc.fillStyle = "#0d1410";
    gc.fillRect(0, 0, 384, 128);
    gc.textAlign = "center";
    gc.fillStyle = "#7dff9a";
    gc.font = "900 44px Arial";
    gc.fillText(genre ? genre.toUpperCase() : "RADIO OFF", 192, 54);
    gc.font = "700 25px Arial";
    gc.fillStyle = "#c9ffd6";
    const label = station.length > 30 ? `${station.slice(0, 29)}…` : station;
    gc.fillText(label || "—", 192, 96);
    radioTex.needsUpdate = true;
  };
  setRadioDisplay("Paradise Rock", "Radio Paradise Rock Mix (ad-free)");
  const radioUnit = rbox(0.62, 0.3, 0.1, MAT.blackPlastic, 0.42, 2.18, -1.56, 0.03);
  radioUnit.rotation.x = -0.25;
  g.add(radioUnit);
  const radioScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 0.17),
    new THREE.MeshStandardMaterial({
      map: radioTex, emissive: 0xffffff, emissiveMap: radioTex,
      emissiveIntensity: 0.75, roughness: 0.35,
    }),
  );
  radioScreen.position.set(0.42, 2.2, -1.505);
  radioScreen.rotation.x = -0.25;
  g.add(radioScreen);
  for (const kx of [0.18, 0.66]) { // volume / tune knobs
    const knob = cyl(0.035, 0.035, 0.04, MAT.chrome, kx, 2.08, -1.52, 14);
    knob.rotation.x = Math.PI / 2 - 0.25;
    g.add(knob);
  }
  // shifter, parking brake valves, pedals
  g.add(rodBetween(
    new THREE.Vector3(0.42, 1.55, -1.05),
    new THREE.Vector3(0.46, 2.02, -1.12), 0.022, MAT.chrome,
  ));
  g.add(ball(0.045, MAT.blackPlastic, 0.46, 2.05, -1.12));
  g.add(ball(0.04, mat(0xf5c518, 0.5), 0.62, 2.08, -1.55));
  g.add(ball(0.04, mat(0xc0272d, 0.5), 0.78, 2.08, -1.55));
  // pedals under the operator's actual boots (left boot x~-0.53
  // clutch, right boot x~-0.23 brake/throttle), toe height matched
  for (const [px, pw] of [[-0.54, 0.15], [-0.3, 0.17], [-0.1, 0.11]] as const) {
    const pedal = rbox(pw, 0.03, 0.27, MAT.rubber, px, 1.3, -1.48, 0.01);
    pedal.rotation.x = -0.55;
    g.add(pedal);
    g.add(rodBetween(
      new THREE.Vector3(px, 1.42, -1.58),
      new THREE.Vector3(px, 1.32, -1.47), 0.016, MAT.steel));
    for (let rib = 0; rib < 3; rib++) {
      g.add(box(pw * 0.8, 0.012, 0.03, MAT.darkSteel,
        px, 1.315 + rib * 0.028, -1.53 + rib * 0.045));
    }
  }

  // ---- interior finish: seat bolsters/headrests/armrests/belts,
  // air-ride bellows, dash top pad + vents + switch row, console
  for (const seatX of [-0.38, 0.48]) {
    for (const sd of [-1, 1]) {
      g.add(rbox(0.09, 0.62, 0.16, MAT.seatVinyl, seatX + sd * 0.32, 2.22, -0.42, 0.04));
      g.add(rbox(0.1, 0.12, 0.5, MAT.seatVinyl, seatX + sd * 0.3, 1.86, -0.72, 0.045));
    }
    g.add(rbox(0.34, 0.2, 0.11, MAT.seatVinyl, seatX, 2.82, -0.34, 0.045)); // headrest
    g.add(cyl(0.018, 0.018, 0.14, MAT.chrome, seatX - 0.09, 2.66, -0.36, 8));
    g.add(cyl(0.018, 0.018, 0.14, MAT.chrome, seatX + 0.09, 2.66, -0.36, 8));
    // armrest (inner) + seatbelt diagonal + buckle
    g.add(rbox(0.08, 0.06, 0.44, MAT.seatVinyl,
      seatX + (seatX < 0 ? 0.42 : -0.42), 2.08, -0.66, 0.025));
    const belt = box(0.055, 0.78, 0.015, mat(0x2a2d33, 0.9), seatX + 0.08, 2.28, -0.5);
    belt.rotation.z = seatX < 0 ? 0.42 : -0.42;
    belt.rotation.x = 0.1;
    g.add(belt);
    g.add(rbox(0.07, 0.1, 0.04, MAT.darkSteel, seatX - 0.14, 1.92, -0.52, 0.012));
    // air-ride bellows under the pedestal
    for (let bI = 0; bI < 3; bI++) {
      const bel = cyl(0.21 - bI * 0.015, 0.23 - bI * 0.015, 0.07, MAT.rubber,
        seatX, 1.24 + bI * 0.075, -0.72, 16);
      g.add(bel);
    }
  }
  g.add(rbox(2.24, 0.07, 0.56, trimDark, 0, 2.36, -1.78, 0.03)); // dash top pad
  g.add(rbox(1.06, 0.3, 0.1, trimDark, -0.52, 2.32, -1.66, 0.04)); // cluster hood
  for (const vx of [-0.95, -0.05, 0.85]) { // dash vents
    g.add(rbox(0.24, 0.09, 0.04, MAT.blackPlastic, vx, 2.28, -1.56, 0.015));
    for (let slat = 0; slat < 3; slat++) {
      g.add(box(0.2, 0.012, 0.015, MAT.darkSteel, vx, 2.255 + slat * 0.025, -1.535));
    }
  }
  for (let sw = 0; sw < 6; sw++) { // switch row + telltales
    g.add(rbox(0.055, 0.075, 0.03, MAT.blackPlastic, -0.02 + sw * 0.085, 2.02, -1.54, 0.008));
    g.add(ball(0.011, sw % 3 === 0 ? MAT.amberBeacon : MAT.greenLamp,
      -0.02 + sw * 0.085, 2.075, -1.52));
  }
  g.add(rbox(0.62, 0.34, 0.05, trim, 0.72, 1.95, -1.58, 0.02)); // glovebox door
  g.add(box(0.18, 0.025, 0.03, MAT.chrome, 0.72, 2.06, -1.55));
  // centre console between seats: cupholders, storage, CB mic
  g.add(rbox(0.42, 0.42, 0.95, trimDark, 0.05, 1.62, -0.95, 0.05));
  for (const cz of [-1.22, -0.98]) {
    const cup = cyl(0.055, 0.048, 0.05, MAT.blackPlastic, 0.05, 1.85, cz, 16);
    g.add(cup);
  }
  g.add(rbox(0.3, 0.05, 0.4, trim, 0.05, 1.85, -0.62, 0.02));
  g.add(rbox(0.07, 0.16, 0.05, MAT.blackPlastic, 0.3, 2.05, -1.5, 0.015)); // CB mic
  g.add(hose([[0.3, 1.98, -1.5], [0.36, 1.8, -1.42], [0.28, 1.66, -1.3]], 0.008, MAT.rubber));

  // ---- exterior shaping: sloped hood nose, side vents, wheel-arch
  // flares, grille surround/badge, headlight buckets, bumper valance
  // + fog lamps, roof/side air deflectors (not a block)
  const hoodNose = rbox(2.1, 0.34, 0.7, white, 0, 1.86, -4.18, 0.14);
  hoodNose.rotation.x = 0.32;
  g.add(hoodNose);
  g.add(rbox(1.86, 1.08, 0.08, MAT.darkSteel, 0, 1.5, -4.5, 0.06)); // grille surround
  g.add(ball(0.11, orange, 0, 1.98, -4.56, 1.25, 0.75, 0.35)); // badge
  for (const sx of [-1, 1]) {
    for (let vI = 0; vI < 4; vI++) { // hood side vents
      g.add(box(0.03, 0.035, 0.55, dark, sx * 1.155, 1.78 - vI * 0.09, -3.55));
    }
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.07, 10, 24, Math.PI), purple);
    arch.position.set(sx * 1.14, 0.58, -2.9);
    arch.rotation.y = Math.PI / 2;
    arch.castShadow = true;
    g.add(arch);
    g.add(rbox(0.58, 0.3, 0.1, MAT.blackPlastic, sx * 0.88, 1.32, -4.44, 0.04));
    const lensRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.022, 8, 22), MAT.chrome);
    lensRing.position.set(sx * 0.88, 1.32, -4.51);
    g.add(lensRing);
    g.add(ball(0.075, MAT.headlamp, sx * 0.62, 0.62, -4.66, 1, 0.85, 0.45)); // fog
    // side air deflector behind cab + roof deflector
    const sideDef = rbox(0.05, 1.7, 0.55, white, sx * 1.24, 2.45, 0.32, 0.02);
    sideDef.rotation.y = sx * -0.12;
    g.add(sideDef);
  }
  g.add(rbox(2.3, 0.22, 0.3, dark, 0, 0.38, -4.5, 0.06)); // bumper valance
  const roofDef = rbox(2.2, 0.65, 0.07, white, 0, 3.72, -1.55, 0.03);
  roofDef.rotation.x = -0.42;
  g.add(roofDef);

  // ---- finishing details: wipers, cab marker lights, tow hooks,
  // quarter fenders, air bags + driveshaft, plate, reflective tape
  for (const sx of [-1, 1]) {
    const wiper = box(0.035, 0.62, 0.02, dark, sx * 0.52, 2.62, -1.16);
    wiper.rotation.z = sx * 0.5;
    g.add(wiper);
    g.add(box(0.16, 0.1, 0.22, MAT.darkSteel, sx * 0.72, 0.42, -4.62));
    const qf = rbox(0.72, 0.08, 1.15, white, sx * 0.98, 1.06, 4.05, 0.035);
    qf.rotation.x = 0.18;
    g.add(qf);
    for (const az of [1.7, 3.0]) {
      g.add(cyl(0.17, 0.2, 0.34, MAT.rubber, sx * 0.72, 0.72, az, 14));
    }
    g.add(box(0.5, 0.09, 0.03, MAT.redLamp, sx * 0.85, 0.62, -4.66));
  }
  for (const mx of [-0.8, -0.4, 0, 0.4, 0.8]) {
    g.add(ball(0.04, MAT.amberBeacon, mx, 3.5, -1.14));
  }
  const shaft = cyl(0.055, 0.055, 3.4, MAT.darkSteel, 0, 0.62, 0.9, 10);
  shaft.rotation.x = Math.PI / 2;
  g.add(shaft);
  g.add(ball(0.24, MAT.darkSteel, 0, 0.55, 2.35, 1, 0.9, 1.15));
  for (const cz of [-1.6, 0.2, 1.9]) {
    g.add(box(0.95, 0.12, 0.16, dark, 0, 0.92, cz));
  }
  const frontPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.16),
    new THREE.MeshStandardMaterial({
      map: canvasTex(256, 84, (gc, w, h) => {
        gc.fillStyle = "#f2f0ea"; gc.fillRect(0, 0, w, h);
        gc.fillStyle = "#23262b";
        gc.font = "900 46px Arial"; gc.textAlign = "center";
        gc.fillText("MI · JXN-114", w / 2, 58);
      }),
      roughness: 0.6,
    }),
  );
  frontPlate.position.set(0, 0.62, -4.66);
  frontPlate.rotation.y = Math.PI;
  g.add(frontPlate);

  // modeling swarm: tractor hardware — bumper/grille bolts, hood
  // latches, hinge bolts, catwalk + mudflap fasteners, air tank,
  // battery box, fifth-wheel grease ring, mirror clamps
  if (!isLowDetail()) {
    for (const sx of [-1, 1]) {
      g.add(boltRow([sx * 0.35, 0.62, -4.65], [sx * 1.05, 0.62, -4.65], 3, 0.022));
      g.add(rivetLine([sx * 0.82, 1.95, -4.54], [sx * 0.82, 1.05, -4.54], 6, 0.014));
      // hood side latch + hinge
      g.add(rbox(0.05, 0.16, 0.07, MAT.chrome, sx * 1.16, 1.5, -2.35, 0.015));
      g.add(box(0.04, 0.06, 0.3, MAT.darkSteel, sx * 1.15, 2.02, -3.4));
      // mudflap bolts + tandem fender rivets
      g.add(boltRow([sx * 0.75, 0.72, 3.72], [sx * 1.2, 0.72, 3.72], 3, 0.016));
      g.add(rivetLine([sx * 1.44, 1.16, 1.5], [sx * 1.44, 1.16, 3.2], 7, 0.012));
      // cab step tread bolts + grab-rail mounts
      g.add(boltRow([sx * 1.58, 0.56, -1.25], [sx * 1.58, 0.56, -0.65], 3, 0.014));
      g.add(ball(0.035, MAT.darkSteel, sx * 1.28, 1.05, -0.77));
      g.add(ball(0.035, MAT.darkSteel, sx * 1.28, 2.5, -0.77));
      // frame rail rivets
      g.add(rivetLine([sx * 0.51, 0.88, -3.6], [sx * 0.51, 0.88, 3.4], 14, 0.016));
      // exhaust heat-shield perforation rivets (right side stack)
      if (sx > 0) {
        g.add(rivetLine([1.27, 1.85, 0.42], [1.27, 3.15, 0.42], 8, 0.012));
      }
    }
    // catwalk perimeter bolts + fifth-wheel grease ring + jaw
    g.add(boltRow([-0.65, 1.11, 0.3], [0.65, 1.11, 0.3], 5, 0.015));
    const grease = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.025, 8, 30), mat(0x14161a, 0.35, 0.2));
    grease.rotation.x = Math.PI / 2;
    grease.position.set(0, 1.32, SEMI.fifthWheelZ);
    g.add(grease);
    g.add(weldBead([-0.45, 1.14, SEMI.fifthWheelZ - 0.7],
      [-0.45, 1.14, SEMI.fifthWheelZ + 0.7], 0.016));
    g.add(weldBead([0.45, 1.14, SEMI.fifthWheelZ - 0.7],
      [0.45, 1.14, SEMI.fifthWheelZ + 0.7], 0.016));
    // air reservoir + battery box under the cab
    const airTank = cyl(0.19, 0.19, 0.85, MAT.steel, -0.72, 0.62, -0.4, 18);
    airTank.rotation.x = Math.PI / 2;
    g.add(airTank);
    g.add(rbox(0.55, 0.42, 0.7, MAT.blackPlastic, 0.78, 0.66, -0.35, 0.04));
    g.add(box(0.57, 0.05, 0.72, MAT.darkSteel, 0.78, 0.9, -0.35));
  }

  const tag = nameSprite(label, "#ffd27f");
  tag.position.y = 4.15;
  g.add(tag);
  mergeStaticMeshes(g, new Set<THREE.Object3D>([
    fifthWheel, operator, beacon, steerWheel, releaseHandle,
    ...frontWheels, ...rearWheels, ...mirrors,
  ]));
  // headlight beams + halos + contact shadow (post-merge, transparent)
  const headlightFx: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const beam = headlightCone(8, 1.3, 0.02);
    beam.position.set(sx * 0.88, 1.32, -4.55);
    beam.userData.baseOpacity = 0.02;
    g.add(beam);
    headlightFx.push(beam);
    const halo = glowSprite(0.5, 0xffe2ae, 0.3);
    halo.position.set(sx * 0.88, 1.32, -4.6);
    halo.userData.baseOpacity = 0.3;
    g.add(halo);
    headlightFx.push(halo);
  }
  // pair with the trailers (David: semi looked too big): day cab
  // scaled to 93% — cab 2.4m wide under the 2.6m van, roof ~3.2m
  // under the van's 4.26m, length ~7.8m like a real yard tractor
  g.scale.setScalar(0.93);
  const semiShadow = contactShadow(3.4, 9.6, 0.34);
  semiShadow.position.z = -0.3;
  g.add(semiShadow);
  return {
    group: g, fifthWheel, beacon, operator, frontWheels, rearWheels,
    steerWheel, mirrors, mirrorShareMats, releaseHandle, setRadioDisplay,
    headlightFx,
  };
}

export interface YardTrailer {
  id: number;
  num: string;
  /** 28' pup vs 53' long van (David: mix in the yard — pups react
   *  quicker backing, longs swing wide; both take real skill). */
  pup: boolean;
  halfLen: number;
  kingpin: number; // kingpin distance ahead of centre
  axle: number; // axle centre behind centre
  group: THREE.Group;
  x: number;
  z: number;
  heading: number; // trailer forward = -Z local, rear doors at +Z
  coupled: boolean;
  tugTested: boolean;
  gearDown: boolean;
  gearT: number; // 0 = gear down, 1 = cranked up (animated)
  gladHands: boolean;
  chocked: boolean;
  /** He cranked the gear back down = dropping, not hooking —
   *  tells the option list which way the checklist runs. */
  dropPrep?: boolean;
  /** Full hook-up finished once (tug passed, gear up, glad on,
   *  chocks out). The kingpin release stays locked until this is
   *  true AND he cranks the gear back down to drop — so getting
   *  out right after the tug test can never pull the release. */
  rolledReady?: boolean;
  wheels: THREE.Group[]; // tandem wheels — roll when the van moves
  spot: string; // where it currently sits ("Yard N3", "Door 28", "coupled")
  /** Gross trailer weight (lb) — varies per trailer (David);
   *  drives semi accel/braking feel and shows on dispatch. */
  weightLb: number;
  /** FULL or EMPTY — building pulls are mostly empty, sometimes
   *  full; shown on the dispatch queue either way. */
  loadState: "FULL" | "EMPTY";
}

let vanSideMat: THREE.MeshStandardMaterial | null = null;
let pupSideMat: THREE.MeshStandardMaterial | null = null;
export function buildYardTrailer(
  id: number, num: string, pup = false,
): YardTrailer {
  const hl = pup ? 4.27 : VAN.halfLen; // 28' pup / 53' long
  const kp = pup ? 3.55 : VAN.kingpin;
  const axle = pup ? 2.85 : VAN.axle;
  const gearZ = pup ? -3.0 : -6.2;
  const g = new THREE.Group();
  const sideMat = () => pup ? pupSideMat : vanSideMat;
  if (!sideMat()) {
    const made = new THREE.MeshStandardMaterial({
      map: canvasTex(1024, 190, (gc, w, h) => {
        gc.fillStyle = "#eceae6";
        gc.fillRect(0, 0, w, h);
        // logistic-post ribs + grime streaks + road spray
        for (let px = 0; px < w; px += 34) {
          const rib = gc.createLinearGradient(px, 0, px + 34, 0);
          rib.addColorStop(0, "rgba(0,0,0,0.16)");
          rib.addColorStop(0.38, "rgba(255,255,255,0.10)");
          rib.addColorStop(1, "rgba(0,0,0,0.20)");
          gc.fillStyle = rib;
          gc.fillRect(px, 0, 34, h);
        }
        for (let i = 0; i < 52; i++) {
          const x = (i * 197) % w;
          const streak = gc.createLinearGradient(0, 0, 0, 60 + (i % 5) * 22);
          streak.addColorStop(0, "rgba(74,70,64,0.22)");
          streak.addColorStop(1, "rgba(74,70,64,0)");
          gc.fillStyle = streak;
          gc.fillRect(x, 0, 3 + (i % 4) * 2, 60 + (i % 5) * 22);
        }
        const spray = gc.createLinearGradient(0, h - 58, 0, h);
        spray.addColorStop(0, "rgba(70,64,56,0)");
        spray.addColorStop(1, "rgba(70,64,56,0.42)");
        gc.fillStyle = spray;
        gc.fillRect(0, h - 58, w, 58);
        // patched panel with rivets
        gc.fillStyle = "rgba(196,198,200,0.85)";
        gc.fillRect(w * 0.12, 26, 96, 74);
        gc.strokeStyle = "rgba(90,94,100,0.9)";
        gc.lineWidth = 3;
        gc.strokeRect(w * 0.12, 26, 96, 74);
        gc.fillStyle = "#4d148c";
        gc.font = "900 84px Arial";
        gc.textAlign = "center";
        gc.fillText("FREIGHT", w / 2 - 110, 105);
        gc.fillStyle = "#ff6200";
        gc.fillText("LINE", w / 2 + 205, 105);
        gc.fillStyle = "#4d148c";
        gc.fillRect(50, 128, w - 100, 10);
        gc.fillStyle = "#555a61";
        gc.font = "700 30px Arial";
        gc.fillText(pup ? "28' PUP · AIR RIDE" : "53' DRY VAN · AIR RIDE", w / 2, 172);
        for (let px = 0; px < w; px += 64) {
          gc.fillStyle = (px / 64) % 2 ? "#c0272d" : "#f2f0ea";
          gc.fillRect(px, h - 14, 64, 9);
        }
      }),
      roughness: 0.55, metalness: 0.25,
    });
    if (pup) pupSideMat = made; else vanSideMat = made;
  }
  const bodyMat = mat(0xeceae6, 0.55, 0.2);
  // 53' dry van: body, roof, side livery, rear doors, tandems, gear
  g.add(rbox(2.6, 2.9, hl * 2, bodyMat, 0, 2.72, 0, 0.1));
  g.add(rbox(2.66, 0.12, hl * 2 + 0.06, MAT.steel, 0, 4.2, 0, 0.055));
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(
      new THREE.PlaneGeometry(hl * 2 - 0.4, 2.7), sideMat() as THREE.MeshStandardMaterial,
    );
    side.position.set(s * 1.315, 2.72, 0);
    side.rotation.y = s * Math.PI / 2;
    g.add(side);
    // aero skirt + reflective tape
    g.add(rbox(0.04, 0.62, pup ? 3.2 : 6.5, mat(0xd8d5cd, 0.7), s * 1.24, 0.78, pup ? 0.2 : 0.6, 0.018));
    g.add(box(0.03, 0.09, hl * 2 - 0.6, MAT.redLamp, s * 1.32, 1.42, 0));
    // side marker lamps + white conspicuity segments
    for (const [mz, lamp] of [
      [-hl + 0.9, MAT.amberBeacon], [-hl * 0.3, MAT.amberBeacon],
      [hl * 0.3, MAT.amberBeacon], [hl - 0.7, MAT.redLamp],
    ] as const) {
      g.add(box(0.03, 0.07, 0.18, lamp, s * 1.33, 1.62, mz));
    }
    for (const mz of [-hl * 0.6, 0, hl * 0.6]) {
      g.add(box(0.025, 0.09, 0.9, MAT.whitePaint, s * 1.325, 1.42, mz));
    }
    // rounded roof edge rail
    const rail = cyl(0.055, 0.055, hl * 2, MAT.steel, s * 1.3, 4.14, 0, 12);
    rail.rotation.x = Math.PI / 2;
    g.add(rail);
    // rounded rear corner post
    g.add(cyl(0.06, 0.06, 2.85, MAT.steel, s * 1.3, 2.72, hl - 0.02, 12));
  }
  // rear open (David: no swing-door panels on the sides — removed),
  // dark interior + floor lip
  const vanInner = new THREE.MeshStandardMaterial({
    color: 0x24262a, roughness: 0.95, side: THREE.DoubleSide,
  });
  g.add(box(2.44, 2.78, 0.06, vanInner, 0, 2.72, hl - 0.04));
  g.add(box(2.44, 0.09, 0.55, MAT.woodDark, 0, 1.3, hl - 0.2));
  for (const rz of [0.5, 1.5, 2.5]) {
    g.add(box(2.44, 0.07, 0.04, MAT.steel, 0, 1.55 + rz * 0.72,
      hl - 0.01));
  }
  for (const sx of [-1, 1]) {
    // rear light cluster in a black housing
    g.add(box(0.4, 0.22, 0.06, MAT.blackPlastic, sx * 1.04, 1.5, hl + 0.07));
    g.add(ball(0.065, MAT.redLamp, sx * 1.16, 1.5, hl + 0.11));
    g.add(ball(0.052, MAT.amberBeacon, sx * 1.02, 1.5, hl + 0.11));
    g.add(ball(0.045, MAT.headlamp, sx * 0.9, 1.5, hl + 0.11));
    g.add(ball(0.04, MAT.redLamp, sx * 1.18, 4.05, hl + 0.05));
    g.add(rbox(0.62, 0.66, 0.05, MAT.rubber, sx * 0.98, 0.44, axle + 1.45, 0.02)); // mudflaps
    // hinge hardware on the rear frame edges
    for (const hy of [1.9, 2.9, 3.8]) {
      g.add(box(0.1, 0.24, 0.08, MAT.darkSteel, sx * 1.3, hy, hl + 0.02));
    }
  }
  g.add(rbox(2.3, 0.18, 0.1, MAT.darkSteel, 0, 0.62, hl + 0.12, 0.045)); // ICC bumper
  // license plate + registration sticker
  const vanPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.18),
    new THREE.MeshStandardMaterial({
      map: canvasTex(256, 84, (gc, w, h) => {
        gc.fillStyle = "#f2f0ea";
        gc.fillRect(0, 0, w, h);
        gc.fillStyle = "#23262b";
        gc.font = "900 44px Arial";
        gc.textAlign = "center";
        gc.fillText("MI · FL-8842", w / 2, 56);
        gc.fillStyle = "#c0272d";
        gc.fillRect(w - 42, 6, 34, 24);
      }),
      roughness: 0.6,
    }),
  );
  vanPlate.position.set(-0.72, 0.95, hl + 0.1);
  g.add(vanPlate);
  // landing gear (crank on the right side): static outer housing,
  // telescoping inner leg + foot named so they crank up/down
  const gearParts: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    g.add(box(0.21, 0.9, 0.21, MAT.darkSteel, sx * 1.0, 0.95, gearZ));
    g.add(box(0.26, 0.14, 0.26, MAT.steel, sx * 1.0, 1.42, gearZ));
    const gear = box(0.13, 1.1, 0.13, MAT.steel, sx * 1.0, 0.55, gearZ);
    gear.name = sx < 0 ? "gearL" : "gearR";
    gearParts.push(gear);
    g.add(gear);
    const foot = box(0.4, 0.07, 0.4, MAT.darkSteel, sx * 1.0, 0.035, gearZ);
    foot.name = sx < 0 ? "gearFootL" : "gearFootR";
    gearParts.push(foot);
    g.add(foot);
    const brace = box(0.07, 0.85, 0.07, MAT.steel, sx * 0.68, 0.85, gearZ);
    brace.rotation.z = sx * 0.5;
    g.add(brace);
  }
  const crossShaft = cyl(0.03, 0.03, 2.0, MAT.steel, 0, 1.12, gearZ, 10);
  crossShaft.rotation.z = Math.PI / 2;
  g.add(crossShaft);
  const crank = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 20), MAT.darkSteel);
  crank.position.set(1.32, 0.95, gearZ);
  crank.rotation.y = Math.PI / 2;
  crank.name = "gearCrank";
  gearParts.push(crank);
  g.add(crank);
  // tandem axles + wheels + chocks. Wheels stay unmerged with live
  // references so they actually roll when the van is pulled/backed.
  const wheels: THREE.Group[] = [];
  for (const wz of pup ? [axle] : [axle - 0.65, axle + 0.65]) {
    const axle = cyl(0.07, 0.07, 2.0, MAT.darkSteel, 0, 0.51, wz, 10);
    axle.rotation.z = Math.PI / 2;
    g.add(axle);
    for (const sx of [-1, 1]) {
      const wheel = semiWheel(0.51, 0.62, true);
      wheel.position.set(sx * 0.98, 0.51, wz);
      g.add(wheel);
      wheels.push(wheel);
    }
  }
  for (const sx of [-1, 1]) {
    const chock = box(0.3, 0.22, 0.36, MAT.yellowPaint, sx * 0.98, 0.11, axle + 1.35);
    chock.name = sx < 0 ? "chockL" : "chockR";
    chock.rotation.x = -0.45;
    gearParts.push(chock);
    g.add(chock);
  }
  // kingpin plate + REAL kingpin (David: show me the pin and a
  // line where it is): flanged steel pin hanging below the apron,
  // red/white target ring around it, centre stripe running the
  // apron and up the nose face so the driver can line up on it
  g.add(box(1.2, 0.07, 1.5, MAT.darkSteel, 0, 1.24, -kp));
  g.add(cyl(0.16, 0.16, 0.05, MAT.steel, 0, 1.19, -kp, 20)); // flange
  g.add(cyl(0.05, 0.062, 0.3, MAT.chrome, 0, 1.02, -kp, 14)); // pin shaft
  g.add(cyl(0.075, 0.075, 0.07, mat(0xc0272d, 0.45, 0.3), 0, 0.9, -kp, 14)); // red collar
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.42, 28),
    new THREE.MeshBasicMaterial({ color: 0xff6200, side: THREE.DoubleSide }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 1.2, -kp);
  g.add(ring);
  // centre line: apron stripe nose->pin + vertical stripe up the nose
  g.add(box(0.09, 0.015, hl - kp + 0.4, mat(0xff6200, 0.6), 0, 1.2, -(kp + hl) / 2 + 0.1));
  g.add(box(0.09, 2.6, 0.015, mat(0xff6200, 0.6), 0, 2.6, -hl - 0.02));
  g.add(box(0.5, 0.09, 0.015, mat(0xff6200, 0.6), 0, 1.32, -hl - 0.02));
  g.add(ball(0.07, mat(0xc0272d, 0.5, 0.4), -0.35, 1.62, -hl - 0.04));
  g.add(ball(0.07, mat(0x2456a6, 0.5, 0.4), 0.35, 1.62, -hl - 0.04));
  // stowed glad-hand coils on the nose — hidden once the lines
  // are hooked up to the semi (syncTrailerVisual)
  const gladCoils = new THREE.Group();
  gladCoils.name = "gladCoils";
  for (const [hx, hc] of [[-0.35, 0xc0272d], [0.35, 0x2456a6], [0, 0x17181a]] as const) {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.028, 8, 20), mat(hc, 0.85),
    );
    coil.position.set(hx, 1.34, -hl - 0.06);
    gladCoils.add(coil);
  }
  g.add(gladCoils);
  gearParts.push(gladCoils as unknown as THREE.Mesh);
  // nose marker lights + unit number
  for (const sx of [-1.1, -0.55, 0, 0.55, 1.1]) {
    g.add(ball(0.035, MAT.amberBeacon, sx, 4.02, -hl - 0.03));
  }
  // big unit number decals: both sides near the rear + rear doors,
  // readable from the cab when hunting a spot
  const numTex = canvasTex(640, 180, (gc, w, h) => {
    gc.clearRect(0, 0, w, h);
    gc.fillStyle = "#23262b";
    gc.font = "900 128px Arial";
    gc.textAlign = "center";
    gc.fillText(num, w / 2, 138);
  });
  const numMat = new THREE.MeshStandardMaterial({
    map: numTex, transparent: true, roughness: 0.6,
  });
  for (const sd of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.18), numMat);
    decal.position.set(sd * 1.335, 3.62, hl - 3.5);
    decal.rotation.y = sd * Math.PI / 2;
    g.add(decal);
  }
  const rearNum = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.65), numMat);
  rearNum.position.set(0, 3.72, hl + 0.1);
  g.add(rearNum);
  const tag = nameSprite(num, "#ffffff");
  tag.position.set(0, 4.75, 0);
  tag.scale.setScalar(0.85);
  g.add(tag);

  // modeling swarm: van hardware — side-rail rivet lines, rear
  // hinge bolts, ICC bumper bolts, skirt fasteners, nose plate
  // screws, landing-gear brace bolts (all merged static)
  if (!isLowDetail()) {
    for (const sd of [-1, 1]) {
      g.add(rivetLine([sd * 1.315, 4.08, -hl + 0.4], [sd * 1.315, 4.08, hl - 0.4],
        pup ? 16 : 30, 0.013));
      g.add(rivetLine([sd * 1.315, 1.36, -hl + 0.4], [sd * 1.315, 1.36, hl - 0.4],
        pup ? 16 : 30, 0.013));
      g.add(boltRow([sd * 1.27, 0.52, (pup ? 0.2 : 0.6) - (pup ? 1.4 : 3.0)],
        [sd * 1.27, 0.52, (pup ? 0.2 : 0.6) + (pup ? 1.4 : 3.0)], pup ? 6 : 12, 0.014));
      for (const hy of [1.7, 2.45, 3.2, 3.85]) {
        g.add(boltRow([sd * 1.3, hy - 0.07, hl + 0.07],
          [sd * 1.3, hy + 0.07, hl + 0.07], 2, 0.015));
      }
      g.add(rivetLine([sd * 1.1, 3.95, -hl - 0.02], [sd * 1.1, 1.7, -hl - 0.02], 8, 0.013));
    }
    g.add(boltRow([-0.95, 0.62, hl + 0.18], [0.95, 0.62, hl + 0.18], 7, 0.02));
    g.add(weldBead([-1.1, 0.52, hl + 0.1], [1.1, 0.52, hl + 0.1], 0.015));
  }
  mergeStaticMeshes(g, new Set<THREE.Object3D>(
    [...gearParts, ...wheels]));
  g.add(contactShadow(3.6, hl * 2 + 1.2, 0.32));
  g.position.y = RAMP.yardY;
  return {
    id, num, pup, halfLen: hl, kingpin: kp, axle,
    group: g, x: 0, z: 0, heading: 0,
    coupled: false, tugTested: false, gearDown: true, gearT: 0,
    gladHands: false,
    chocked: true, wheels, spot: "yard",
    weightLb: pup ? 14000 : 24000, loadState: "EMPTY",
  };
}
