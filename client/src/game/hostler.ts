// David's semi tractor (day cab, FedEx Freight style) + 53' dry vans
// for the yard job: back trailers squarely into dock doors and yard
// spots with the real coupling procedure — kingpin, tug test, crank
// landing gear, glad hands + light cord, chocks.
// A human drives David first; AI David only fills in when nobody does.
import * as THREE from "three";
import {
  MAT, ball, box, buildOperator, fenderShell, canvasTex, contactShadow, cyl, glowSprite,
  headlightCone, mat, paintMat,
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
  /** Dash radio display — same station as the dock boombox. */
  setRadioDisplay: (genre: string, station: string) => void;
}

/** Semi geometry (metres, forward = -Z): steer axle z=-2.9, drive
 *  tandems z=1.7/3.0, fifth wheel z=2.35, bumper z=-4.6. */
export const SEMI = { fifthWheelZ: 2.19, wheelbase: 4.0, steerMax: 0.72 }; // x0.93 rig scale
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
  g.add(fifthWheel);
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

  // ---- cab shell
  const cab = new THREE.Group();
  cab.position.set(0, 0, -0.95);
  cab.add(rbox(2.5, 1.2, 2.3, white, 0, 1.66, 0, 0.16)); // lower cab
  cab.add(rbox(2.52, 0.34, 2.32, purple, 0, 1.24, 0, 0.12)); // purple band
  cab.add(rbox(2.52, 0.12, 2.32, orange, 0, 1.47, 0, 0.05)); // orange pinstripe
  cab.add(rbox(2.42, 1.08, 2.16, glass, 0, 2.76, 0.02, 0.18)); // glasshouse
  cab.add(rbox(2.58, 0.17, 2.4, white, 0, 3.38, 0, 0.085)); // roof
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
    cab.add(box(0.07, 1.06, 0.09, white, sx * 1.23, 2.76, -1.02)); // A pillar
    cab.add(box(0.07, 1.06, 0.09, white, sx * 1.23, 2.76, 0.12)); // B pillar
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
    cab.add(rbox(0.08, 0.52, 0.3, MAT.blackPlastic, sx * 1.6, 2.72, -1.14, 0.03));
    cab.add(box(0.02, 0.46, 0.24, MAT.mirror, sx * 1.555, 2.72, -1.14));
    cab.add(ball(0.11, MAT.blackPlastic, sx * 1.58, 2.36, -1.12, 0.55, 1, 1));
    cab.add(ball(0.095, MAT.mirror, sx * 1.545, 2.36, -1.12, 0.4, 0.92, 0.92));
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
  operator.position.set(-0.38, 1.84, -0.72);
  operator.scale.setScalar(0.96);
  g.add(operator);
  for (const seatX of [-0.38, 0.48]) { // driver + passenger seats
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
  steerWheel.position.set(-0.38, wheelY, wheelZ);
  steerWheel.rotation.x = Math.PI / 2 - 0.5;
  steerWheel.castShadow = true;
  g.add(steerWheel);
  g.add(rodBetween(
    new THREE.Vector3(-0.38, 1.92, -1.72),
    new THREE.Vector3(-0.38, wheelY, wheelZ), 0.04, dark, 0.034,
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
  gauges.position.set(-0.38, 2.2, -1.52);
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
  for (const px of [-0.25, 0.05, 0.32]) {
    const pedal = rbox(0.14, 0.03, 0.26, MAT.rubber, px, 1.28, -1.62, 0.01);
    pedal.rotation.x = -0.55;
    g.add(pedal);
  }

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

  const tag = nameSprite(label, "#ffd27f");
  tag.position.y = 4.15;
  g.add(tag);
  mergeStaticMeshes(g, new Set<THREE.Object3D>([
    fifthWheel, operator, beacon, steerWheel, ...frontWheels, ...rearWheels,
  ]));
  // headlight beams + halos + contact shadow (post-merge, transparent)
  for (const sx of [-1, 1]) {
    const beam = headlightCone(8, 1.45, 0.03);
    beam.position.set(sx * 0.88, 1.32, -4.55);
    g.add(beam);
    const halo = glowSprite(1.1, 0xffe2ae, 0.55);
    halo.position.set(sx * 0.88, 1.32, -4.6);
    g.add(halo);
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
    steerWheel, setRadioDisplay,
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
  wheels: THREE.Group[]; // tandem wheels — roll when the van moves
  spot: string; // where it currently sits ("Yard N3", "Door 28", "coupled")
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
  // kingpin plate + pin, glad hands + coiled lines on the nose
  g.add(box(1.2, 0.07, 1.5, MAT.darkSteel, 0, 1.24, -kp));
  g.add(cyl(0.045, 0.055, 0.24, MAT.chrome, 0, 1.1, -kp, 12));
  g.add(ball(0.07, mat(0xc0272d, 0.5, 0.4), -0.35, 1.62, -hl - 0.04));
  g.add(ball(0.07, mat(0x2456a6, 0.5, 0.4), 0.35, 1.62, -hl - 0.04));
  for (const [hx, hc] of [[-0.35, 0xc0272d], [0.35, 0x2456a6], [0, 0x17181a]] as const) {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.028, 8, 20), mat(hc, 0.85),
    );
    coil.position.set(hx, 1.34, -hl - 0.06);
    g.add(coil);
  }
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
  };
}
