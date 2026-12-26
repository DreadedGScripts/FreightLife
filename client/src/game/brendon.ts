// FedEx Brendon from David's supplied worker model (man-work zip).
// The GLB is a static scan: no rig, no animations, 346k tris, 17 MB.
// It was decimated to ~41.6k tris, retextured hi-vis yellow/navy ->
// FedEx orange/purple, textures shrunk (1.7 MB shipped), then segmented
// here into head / torso / legs with pivots so the existing supervisor
// behaviour (patrol, point-and-yell, stumble, vape rip) animates him.
// His hands stay in his pockets, like the scan — clipboard and vape are
// props on shoulder pivots. Restyled 2026-12-26 to David's reference
// photo: young, skinny, long wavy dirty-blond hair past the shoulders,
// clean-shaven/light chin scruff, FedEx supervisor clothes (orange
// vest + stripes, purple lanyard/badge; radio/clipboard from engine).
// No scout uniform/sash/badges from the photo.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { PersonRig } from "./warehouse";
import brendonUrl from "../assets/brendon.glb";

function segment(
  geo: THREE.BufferGeometry,
  keep: (x: number, y: number, z: number) => boolean,
): THREE.BufferGeometry {
  const pos = geo.getAttribute("position");
  const nor = geo.getAttribute("normal");
  const uv = geo.getAttribute("uv");
  const index = geo.getIndex();
  if (!index) return geo;
  const outPos: number[] = [];
  const outNor: number[] = [];
  const outUv: number[] = [];
  const idx = index.array;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] ?? 0, b = idx[i + 1] ?? 0, c = idx[i + 2] ?? 0;
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    if (!keep(cx, cy, cz)) continue;
    for (const v of [a, b, c]) {
      outPos.push(pos.getX(v), pos.getY(v), pos.getZ(v));
      if (nor) outNor.push(nor.getX(v), nor.getY(v), nor.getZ(v));
      if (uv) outUv.push(uv.getX(v), uv.getY(v));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(outPos, 3));
  if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(outNor, 3));
  if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(outUv, 2));
  return g;
}

export async function buildBrendonRig(): Promise<PersonRig> {
  const gltf = await new GLTFLoader().loadAsync(brendonUrl);
  let mesh: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => {
    if (o instanceof THREE.Mesh && !mesh) mesh = o;
  });
  if (!mesh) throw new Error("brendon model has no mesh");
  const src = mesh as THREE.Mesh;
  const geo = src.geometry.clone();
  // scan is centred at origin, 1.90 m tall, front facing +Z.
  // Normalise: feet at y=0, 1.79 m, slimmed, facing -Z like the cast.
  geo.computeBoundingBox();
  const bb = geo.boundingBox ?? new THREE.Box3();
  const h = bb.max.y - bb.min.y;
  const s = 1.79 / h;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  geo.scale(s * 0.88, s, s);
  geo.rotateY(Math.PI);
  const mat = src.material as THREE.MeshStandardMaterial;
  mat.metalness = 0;
  mat.roughness = 0.85;

  const group = new THREE.Group();
  const mk = (
    keep: (x: number, y: number, z: number) => boolean,
    pivot: THREE.Vector3,
  ) => {
    const g = segment(geo, keep);
    g.translate(-pivot.x, -pivot.y, -pivot.z);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    const holder = new THREE.Group();
    holder.position.copy(pivot);
    holder.add(m);
    group.add(holder);
    return holder;
  };
  // Overlapping bands so joints never gap open. Arms are segmented out
  // of the torso (|x| > 0.15 below the shoulders) with real shoulder
  // pivots, so patrol swing / point / vape move his actual arms — and
  // the clipboard + vape parented to them — instead of props orbiting
  // empty pivots while the scan arms stay frozen in his pockets.
  const legL = mk((x, y) => y < 1.04 && x < 0.02, new THREE.Vector3(-0.11, 0.98, 0));
  const legR = mk((x, y) => y < 1.04 && x >= -0.02, new THREE.Vector3(0.11, 0.98, 0));
  const torso = mk(
    (x, y) => y >= 0.9 && y < 1.58 && (Math.abs(x) < 0.168 || y >= 1.5),
    new THREE.Vector3(0, 0.82, 0),
  );
  const armL = mk(
    (x, y) => x < -0.15 && y >= 0.96 && y < 1.52,
    new THREE.Vector3(-0.19, 1.44, 0),
  );
  const armR = mk(
    (x, y) => x > 0.15 && y >= 0.96 && y < 1.52,
    new THREE.Vector3(0.19, 1.44, 0),
  );
  const head = mk((_, y) => y >= 1.46, new THREE.Vector3(0, 1.52, 0));

  // Reference-photo hair: long, wavy, dirty-blond, past the
  // shoulders with real volume — crown mass swept back, wavy back
  // sheet in three columns, face-framing strands over both
  // shoulders. No cap: the hair IS the look. Parented to the head
  // pivot so it moves with patrol/bark/stumble animation.
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xa87f4e, roughness: 0.95 });
  const hairDark = new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.95 });
  const strand = (
    x: number, y: number, z: number, len: number, w: number,
    tiltZ: number, mat: THREE.Material,
  ) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w, w * 0.45, len, 8), mat);
    m.position.set(x, y, z);
    m.rotation.z = tiltZ;
    m.castShadow = true;
    head.add(m);
    return m;
  };
  // crown volume swept back off the face
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 14), hairMat);
  crown.position.set(0, 0.17, 0.045);
  crown.scale.set(0.98, 0.9, 1.05);
  crown.castShadow = true;
  head.add(crown);
  const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 12), hairMat);
  sweep.position.set(0.02, 0.24, -0.03);
  sweep.scale.set(1, 0.62, 0.95);
  sweep.rotation.z = -0.18;
  head.add(sweep);
  // wavy back sheet: three columns, alternating tilt = wave
  for (const cx of [-0.085, 0, 0.085]) {
    strand(cx, -0.02, 0.135, 0.34, 0.052, cx * 1.4, hairMat);
    strand(cx * 1.25, -0.32, 0.15, 0.32, 0.046, -cx * 1.8, hairDark);
    strand(cx * 1.4, -0.58, 0.155, 0.26, 0.038, cx * 2.2, hairMat);
  }
  // face-framing strands over the shoulders, wavy in two segments
  for (const sx of [-1, 1]) {
    strand(sx * 0.125, 0.02, -0.02, 0.36, 0.05, sx * 0.1, hairMat);
    strand(sx * 0.145, -0.3, -0.045, 0.34, 0.044, -sx * 0.14, hairDark);
    strand(sx * 0.135, -0.56, -0.05, 0.24, 0.036, sx * 0.18, hairMat);
    // side volume behind the jaw
    strand(sx * 0.13, -0.08, 0.07, 0.4, 0.055, sx * 0.06, hairDark);
  }
  // light chin scruff only (clean-shaven look from the photo)
  const scruff = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 14, 10), hairDark,
  );
  scruff.position.set(0, -0.045, -0.105);
  scruff.scale.set(1.05, 0.72, 0.62);
  head.add(scruff);

  // FedEx supervisor clothes over the scan: orange safety vest with
  // silver reflective stripes (front panels + back), purple lanyard
  // with badge card. Radio + clipboard are added by the engine.
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xff6200, roughness: 0.85 });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde2, roughness: 0.35, metalness: 0.55,
  });
  const vestPanel = (x: number, z: number, w: number) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, 0.46, 0.018), vestMat);
    panel.position.set(x, 0.42, z);
    panel.castShadow = true;
    torso.add(panel);
    for (const sy of [0.3, 0.52]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, 0.006), stripeMat);
      stripe.position.set(x, sy, z + (z < 0 ? -0.012 : 0.012));
      torso.add(stripe);
    }
  };
  vestPanel(-0.085, -0.145, 0.15);
  vestPanel(0.085, -0.145, 0.15);
  vestPanel(0, 0.15, 0.32);
  const lanyardMat = new THREE.MeshStandardMaterial({ color: 0x4d148c, roughness: 0.8 });
  for (const sx of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.3, 0.006), lanyardMat);
    strap.position.set(sx * 0.045, 0.52, -0.16);
    strap.rotation.z = -sx * 0.3;
    torso.add(strap);
  }
  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.11, 0.008),
    new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 }),
  );
  badge.position.set(0, 0.34, -0.165);
  torso.add(badge);
  const badgeStripe = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.004), vestMat);
  badgeStripe.position.set(0, 0.375, -0.17);
  torso.add(badgeStripe);

  return { group, legL, legR, armL, armR, head, torso };
}
