// Procedural models + canvas textures for the cross-dock. Everything is
// built from primitives shaped like the real equipment: sit-down
// counterbalance forklifts, rollup dock doors, dry-van trailers with
// logistic posts and decking bars, shrink-wrapped pallet freight.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Merge every static mesh under `root` into one mesh per material.
 * The detailed models are thousands of small primitives; unmerged they
 * swamp phone GPUs (and the audit browser) with draw calls. Animated
 * subtrees (mast, limbs, doors, fans) are passed in `exclude` and keep
 * their own meshes. Instanced meshes and lights are left alone.
 */
export function mergeStaticMeshes(
  root: THREE.Object3D,
  exclude: ReadonlySet<THREE.Object3D> = new Set(),
  castShadow = true,
  chunkSize = 0,
): void {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  // Collect first, transform later. A mesh whose material is unique in
  // its group is NOT merged, so its geometry must stay untouched —
  // baking its transform into the geometry and then leaving the mesh
  // transform in place double-applies the offset (that was the bug
  // behind floating pallet cartons and detached character parts:
  // every unique-material part rendered at twice its intended offset).
  const byMat = new Map<string, {
    material: THREE.Material;
    items: Array<{ mesh: THREE.Mesh; matrix: THREE.Matrix4 }>;
  }>();
  const visit = (o: THREE.Object3D) => {
    if (o !== root && exclude.has(o)) return;
    // Hidden subtrees stay intact: merging them bakes their meshes
    // into an always-visible root mesh (that is how skid highlight
    // frames and PRO labels showed everywhere, all the time).
    if (o !== root && !o.visible) return;
    // A mesh with children is a container (the wheel builders return a
    // placeholder mesh wrapping the real parts). Never merge/remove it:
    // removing it takes every unmerged child (hub, rim rings) with it —
    // that is what ate the forklifts' front tires, whose wrap mesh was
    // the merge root and got removed from the truck entirely.
    if (o instanceof THREE.Mesh && o.children.length === 0 &&
        !(o instanceof THREE.InstancedMesh) &&
        !Array.isArray(o.material)) {
      // spatial chunks keep frustum culling useful on the big terminal
      let key = o.material.uuid;
      if (chunkSize > 0) {
        const c = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
        key += `|${Math.floor(c.x / chunkSize)},${Math.floor(c.z / chunkSize)}`;
      }
      const entry: {
        material: THREE.Material;
        items: Array<{ mesh: THREE.Mesh; matrix: THREE.Matrix4 }>;
      } = byMat.get(key) ?? { material: o.material, items: [] };
      entry.items.push({
        mesh: o,
        matrix: new THREE.Matrix4().multiplyMatrices(rootInv, o.matrixWorld),
      });
      byMat.set(key, entry);
    }
    for (const child of [...o.children]) visit(child);
  };
  visit(root);
  for (const entry of byMat.values()) {
    if (entry.items.length < 2) continue; // singles keep their transform
    const geos = entry.items.map(({ mesh, matrix }) => {
      // always clone: a geometry may be shared with a mesh outside
      // this group (or excluded from merging) and must not be mutated
      const geo = mesh.geometry.clone();
      // keep only the attributes every primitive shares
      for (const name of Object.keys(geo.attributes)) {
        if (name !== "position" && name !== "normal" && name !== "uv") {
          geo.deleteAttribute(name);
        }
      }
      if (!geo.attributes.uv) {
        const count = geo.attributes.position?.count ?? 0;
        geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      geo.applyMatrix4(matrix);
      return geo;
    });
    // mergeGeometries needs consistent indexing; only de-index when mixed
    const merged = mergeGeometries(
      geos.some((g) => !g.index)
        ? geos.map((g) => (g.index ? g.toNonIndexed() : g))
        : geos,
      false,
    );
    if (!merged) continue;
    for (const { mesh } of entry.items) mesh.removeFromParent();
    const mesh = new THREE.Mesh(merged, entry.material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}

export function canvasTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat?: [number, number],
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (g) draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = lowDetail ? 2 : 16; // grazing-angle shimmer without it
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

let seed = 7;
/** Deterministic world seed so every co-op client spawns the same dock. */
export function setSeed(n: number) { seed = n; }
export function rnd(): number {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
export function rr(a: number, b: number): number {
  return a + rnd() * (b - a);
}
export function pick<T>(arr: readonly T[]): T {
  const v = arr[Math.floor(rnd() * arr.length)];
  return v ?? arr[0] as T;
}

/**
 * Software-GL lean mode: the audit VM / ancient-laptop renderer
 * pays CPU for every triangle and texture sample, so the modern
 * detail (chamfers, bump maps, clearcoat, dense curves) would
 * saturate its main thread. The engine flips this on before
 * building the world when it detects software GL; a real GPU
 * never sees it.
 */
let lowDetail = false;
export function isLowDetail(): boolean { return lowDetail; }
export function setLowDetail(v: boolean): void {
  lowDetail = v;
  if (!v) return;
  // MAT was built at import, before the engine could probe the
  // GPU — strip its detail maps/clearcoat before first render
  for (const m of Object.values(MAT)) {
    const sm = m as THREE.MeshStandardMaterial;
    sm.bumpMap = null;
    sm.roughnessMap = null;
    const pm = m as THREE.MeshPhysicalMaterial;
    if ("clearcoat" in pm) pm.clearcoat = 0;
    sm.needsUpdate = true;
  }
}

/**
 * Shared micro-detail maps: one procedural noise pair (bump +
 * roughness variation) reused by every flat-colour material, so
 * paint/metal/rubber/cloth stop reading as perfectly smooth CG
 * plastic under the dock lights. Two extra texture samples per
 * material, no extra draw calls, no external assets.
 */
let microCache:
  | { bump: THREE.CanvasTexture; rough: THREE.CanvasTexture }
  | null
  | undefined;
function microDetail() {
  if (microCache !== undefined) return microCache;
  if (typeof document === "undefined") {
    microCache = null;
    return null;
  }
  const make = (base: number, amp: number) => {
    const t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = `rgb(${base},${base},${base})`;
      g.fillRect(0, 0, w, h);
      // fbm-ish octaves of soft blotches (wrapped copies keep the
      // tile seamless at the repeat edges)
      for (const [cell, alpha] of [
        [64, 0.16], [32, 0.14], [16, 0.12], [8, 0.1], [4, 0.08],
      ] as const) {
        for (let y = 0; y < h; y += cell) {
          for (let x = 0; x < w; x += cell) {
            const v = Math.round(
              base + (hash01(x * 3.1 + y * 7.7 + cell) - 0.5) * 2 * amp);
            g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
            for (const ox of [-w, 0, w]) {
              for (const oy of [-h, 0, h]) {
                g.fillRect(x + ox, y + oy, cell, cell);
              }
            }
          }
        }
      }
      for (let i = 0; i < 5000; i++) {
        const v = Math.round(base + (hash01(i * 1.3) - 0.5) * 2 * amp);
        g.fillStyle = `rgba(${v},${v},${v},0.35)`;
        g.fillRect(hash01(i * 2.9) * w, hash01(i * 4.1) * h, 1.6, 1.6);
      }
    }, [4, 4]);
    t.colorSpace = THREE.NoColorSpace; // data map, not colour
    return t;
  };
  microCache = { bump: make(128, 46), rough: make(232, 26) };
  return microCache;
}
/** Spread into a material's params for micro bump + roughness breakup. */
export function detailMaps(bumpScale = 0.1): {
  bumpMap?: THREE.Texture; bumpScale?: number;
  roughnessMap?: THREE.Texture;
} {
  if (lowDetail) return {};
  const m = microDetail();
  return m
    ? { bumpMap: m.bump, bumpScale, roughnessMap: m.rough }
    : {};
}

/** Vehicle paint: clearcoat over colour, like real enamel — the
 *  highlight rolls across the panel instead of sitting flat on it. */
export function paintMat(
  color: number, roughness = 0.38,
): THREE.MeshStandardMaterial {
  if (lowDetail) {
    return new THREE.MeshStandardMaterial({
      color, roughness, metalness: 0.12,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color, roughness, metalness: 0.12,
    clearcoat: 0.65, clearcoatRoughness: 0.26,
    envMapIntensity: 1.15, ...detailMaps(0.035),
  });
}

export const MAT = {
  steel: new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.42, metalness: 0.85, envMapIntensity: 1.1, ...detailMaps(0.08) }),
  darkSteel: new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.52, metalness: 0.7, envMapIntensity: 1.0, ...detailMaps(0.1) }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xc9ced4, roughness: 0.14, metalness: 1, envMapIntensity: 1.45 }),
  // mirror glass: near-perfect reflector so mirrors read as mirrors
  // (env-mapped; true planar reflections would cost real frames)
  mirror: new THREE.MeshStandardMaterial({ color: 0xe8f1f8, roughness: 0.04, metalness: 1, envMapIntensity: 2.2 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.94, metalness: 0, ...detailMaps(0.3) }),
  yellowPaint: paintMat(0xf2a007),
  orangePaint: paintMat(0xe85d04),
  purplePaint: paintMat(0x4d148c, 0.4),
  whitePaint: paintMat(0xe9e7e2, 0.42),
  blackPlastic: new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.78, metalness: 0, ...detailMaps(0.14) }),
  seatVinyl: new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.88, metalness: 0, ...detailMaps(0.16) }),
  wood: new THREE.MeshStandardMaterial({ color: 0xb08a56, roughness: 0.9, metalness: 0, ...detailMaps(0.18) }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x8a6a40, roughness: 0.92, metalness: 0, ...detailMaps(0.18) }),
  hivis: new THREE.MeshStandardMaterial({
    color: 0xd7e021, roughness: 0.85, metalness: 0,
    emissive: 0xd7e021, emissiveIntensity: 0.1, ...detailMaps(0.1),
  }),
  skin: new THREE.MeshStandardMaterial({ color: 0xc98e64, roughness: 0.66, metalness: 0, ...detailMaps(0.04) }),
  denim: new THREE.MeshStandardMaterial({ color: 0x2e4057, roughness: 0.95, metalness: 0, ...detailMaps(0.14) }),
  amberBeacon: new THREE.MeshStandardMaterial({
    color: 0xffa200, emissive: 0xff8c00, emissiveIntensity: 1.3,
    roughness: 0.3, transparent: true, opacity: 0.92,
  }),
  headlamp: new THREE.MeshStandardMaterial({
    color: 0xfff3cf, emissive: 0xffe9a8, emissiveIntensity: 1.5, roughness: 0.25,
  }),
  redLamp: new THREE.MeshStandardMaterial({
    color: 0xaa1111, emissive: 0xdd2222, emissiveIntensity: 1.7, roughness: 0.3,
  }),
  greenLamp: new THREE.MeshStandardMaterial({
    color: 0x117733, emissive: 0x22cc66, emissiveIntensity: 1.9, roughness: 0.3,
  }),
};

/**
 * Chamfered box: the de-blockifier. A plain BoxGeometry's razor
 * 90° edges are the #1 "old game" tell — real crates, panels,
 * machine housings and wall segments all have a small bevel that
 * catches a highlight line. This builds the 6 inset faces + 12
 * edge bevels + 8 corner facets (44 tris vs the rounded box's
 * 108+, so thousands of merged static boxes stay cheap), with
 * BoxGeometry-compatible UVs so existing textures land unchanged.
 */
export function chamferBoxGeometry(
  w: number, h: number, d: number, r: number,
): THREE.BufferGeometry {
  const half = [w / 2, h / 2, d / 2];
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  type P = [number, number, number];
  const uvFor = (axis: number, sign: number, p: P): [number, number] => {
    const fx = p[0] / w + 0.5;
    const fy = p[1] / h + 0.5;
    const fz = p[2] / d + 0.5;
    if (axis === 2) return [sign > 0 ? fx : 1 - fx, fy];
    if (axis === 0) return [sign > 0 ? 1 - fz : fz, fy];
    return [fx, sign > 0 ? 1 - fz : fz];
  };
  const tri = (a: P, b: P, c: P, outward: P, uvAxis: number, uvSign: number) => {
    // wind so the face normal points outward, whatever order the
    // caller produced — one less class of inside-out bevel bug
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const flip = nx * outward[0] + ny * outward[1] + nz * outward[2] < 0;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const pts = flip ? [a, c, b] : [a, b, c];
    for (const p of pts) {
      pos.push(p[0], p[1], p[2]);
      nor.push(nx, ny, nz);
      const [u, v] = uvFor(uvAxis, uvSign, p);
      uv.push(u, v);
    }
  };
  const quad = (
    a: P, b: P, c: P, e: P, outward: P, uvAxis: number, uvSign: number,
  ) => {
    tri(a, b, c, outward, uvAxis, uvSign);
    tri(a, c, e, outward, uvAxis, uvSign);
  };
  const pt = (axis: number, sign: number, uAxis: number, su: number,
    vAxis: number, sv: number, insetU: boolean, insetV: boolean): P => {
    const p: P = [0, 0, 0];
    p[axis] = sign * (half[axis] ?? 0);
    p[uAxis] = su * ((half[uAxis] ?? 0) - (insetU ? r : 0));
    p[vAxis] = sv * ((half[vAxis] ?? 0) - (insetV ? r : 0));
    return p;
  };
  // 6 inset faces
  for (let axis = 0; axis < 3; axis++) {
    const uAxis = (axis + 1) % 3;
    const vAxis = (axis + 2) % 3;
    for (const sign of [-1, 1]) {
      const outward: P = [0, 0, 0];
      outward[axis] = sign;
      quad(
        pt(axis, sign, uAxis, -1, vAxis, -1, true, true),
        pt(axis, sign, uAxis, 1, vAxis, -1, true, true),
        pt(axis, sign, uAxis, 1, vAxis, 1, true, true),
        pt(axis, sign, uAxis, -1, vAxis, 1, true, true),
        outward, axis, sign,
      );
    }
  }
  // 12 edge bevels
  for (let a = 0; a < 3; a++) {
    for (let b = a + 1; b < 3; b++) {
      const c = 3 - a - b;
      for (const sa of [-1, 1]) {
        for (const sb of [-1, 1]) {
          const outward: P = [0, 0, 0];
          outward[a] = sa;
          outward[b] = sb;
          const mk = (onA: boolean, sc: number): P => {
            const p: P = [0, 0, 0];
            p[a] = sa * ((half[a] ?? 0) - (onA ? 0 : r));
            p[b] = sb * ((half[b] ?? 0) - (onA ? r : 0));
            p[c] = sc * ((half[c] ?? 0) - r);
            return p;
          };
          quad(mk(true, -1), mk(false, -1), mk(false, 1), mk(true, 1),
            outward, a, sa);
        }
      }
    }
  }
  // 8 corner facets
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        tri(
          [sx * (half[0] ?? 0), sy * ((half[1] ?? 0) - r), sz * ((half[2] ?? 0) - r)],
          [sx * ((half[0] ?? 0) - r), sy * (half[1] ?? 0), sz * ((half[2] ?? 0) - r)],
          [sx * ((half[0] ?? 0) - r), sy * ((half[1] ?? 0) - r), sz * (half[2] ?? 0)],
          [sx, sy, sz], 2, sz,
        );
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

export function box(
  w: number, h: number, d: number,
  mat: THREE.Material,
  x = 0, y = 0, z = 0,
): THREE.Mesh {
  // bevel anything chunky enough to read; thin panels/signs/fork
  // blades stay razor-flat like the real sheet metal they are
  const minDim = Math.min(w, h, d);
  // de-squared (David): a deeper bevel on chunky parts so edges
  // roll a highlight instead of reading as razor-cut CG cubes —
  // same triangle count, the chamfer is just wider
  const geo = !lowDetail && minDim >= 0.07
    ? chamferBoxGeometry(w, h, d, Math.min(0.05, minDim * 0.27))
    : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function cyl(
  rTop: number, rBot: number, h: number,
  mat: THREE.Material,
  x = 0, y = 0, z = 0, seg = 22,
): THREE.Mesh {
  // was capped at 14 segments — drums, wheels and tanks read as
  // faceted prisms; honour the caller's count up to a smooth 28
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(
      rTop, rBot, h,
      lowDetail ? Math.min(seg, 14)
        : Math.max(14, Math.min(seg, 36))), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function mat(
  color: number, roughness = 0.8, metalness = 0, bump = 0.07,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color, roughness, metalness, envMapIntensity: 1.05,
    ...detailMaps(bump),
  });
}

/** Rounded box — bevelled edges catch light like real cast / moulded parts. */
export function rbox(
  w: number, h: number, d: number,
  material: THREE.Material,
  x = 0, y = 0, z = 0, radius = 0.025,
): THREE.Mesh {
  const r = Math.min(radius, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  // big-radius parts (cab shells, counterweights, cushions) get an
  // extra segment ring so the curve itself is smooth, not faceted
  const segs = lowDetail ? 1 : r > 0.07 ? 3 : 2;
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, segs, Math.max(0.004, r)), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function ball(
  r: number, material: THREE.Material, x = 0, y = 0, z = 0,
  sx = 1, sy = 1, sz = 1,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, lowDetail ? 14 : 28, lowDetail ? 10 : 20), material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Cylinder limb / rod stretched exactly between two points (no floating ends). */
export function rodBetween(
  a: THREE.Vector3, b: THREE.Vector3, r: number,
  material: THREE.Material, rEnd?: number,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.001, dir.length());
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(rEnd ?? r, r, len, lowDetail ? 8 : 16), material,
  );
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), dir.normalize(),
  );
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Flexible hose / cable along a curve. */
export function hose(
  points: Array<[number, number, number]>, r: number, material: THREE.Material,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, lowDetail ? 16 : 24, r, lowDetail ? 6 : 10), material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Human hand (David: actual hands, not mitts). Origin at the wrist,
 * fingers extending -Y, palm facing +Z. Tapered palm with thenar
 * (thumb) mound, knuckle row, four two-segment fingers with joint
 * balls + nails, and an opposing two-segment thumb. `curl` 0 =
 * relaxed open hand, 1 = full grip (wheel / can / release handle /
 * transmitter). `side` +1 = right hand (thumb on -X), -1 = left.
 * Everything merges static with the arm it hangs from.
 */
export function buildHand(
  material: THREE.Material, side: -1 | 1, curl = 0.25, scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  const c = Math.max(0, Math.min(1, curl));
  // wrist taper into the palm
  const wrist = cyl(0.034, 0.04, 0.05, material, 0, 0.012, 0, 12);
  g.add(wrist);
  // palm: rounded, slightly cupped (thenar + hypothenar mounds)
  const palm = rbox(0.088, 0.108, 0.034, material, 0, -0.058, 0, 0.016);
  palm.rotation.x = c * 0.18;
  g.add(palm);
  g.add(ball(0.034, material, -side * 0.026, -0.045, 0.012, 0.85, 1.25, 0.62));
  g.add(ball(0.028, material, side * 0.03, -0.062, 0.01, 0.8, 1.2, 0.58));
  // finger lengths: index, middle, ring, pinky (from thumb side out)
  const lens = [0.072, 0.082, 0.076, 0.056];
  for (let f = 0; f < 4; f++) {
    // x across the knuckle row; index nearest the thumb
    const fx = -side * 0.033 + side * f * 0.022;
    const len = lens[f] ?? 0.07;
    const r0 = f === 3 ? 0.0095 : 0.0115;
    // knuckle bump
    g.add(ball(r0 * 1.18, material, fx, -0.112, -0.004, 1, 0.9, 0.9));
    // two segments curling toward the palm (+Z)
    let p = new THREE.Vector3(fx, -0.112, 0.002);
    const segLens = [len * 0.55, len * 0.45];
    const segCurl = [c * 1.15 + 0.08, c * 1.5 + 0.14];
    let ang = 0;
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      ang += segCurl[sIdx] ?? 0;
      const sl = segLens[sIdx] ?? 0.03;
      const q = new THREE.Vector3(
        p.x + (f - 1.5) * 0.0022 * (1 - c),
        p.y - Math.cos(ang) * sl,
        p.z + Math.sin(ang) * sl,
      );
      g.add(rodBetween(p, q, r0 * (sIdx === 0 ? 1 : 0.86), material,
        r0 * (sIdx === 0 ? 0.88 : 0.7)));
      g.add(ball(r0 * 0.92, material, q.x, q.y, q.z));
      p = q;
    }
    // nail on the back of the fingertip (visible when open)
    if (c < 0.75) {
      const nail = ball(r0 * 0.72, mat(0xe8d8c8, 0.45),
        p.x, p.y + 0.004, p.z - r0 * 0.85, 0.9, 1.15, 0.4);
      g.add(nail);
    }
  }
  // thumb: two segments opposing across the palm front
  {
    const base = new THREE.Vector3(-side * 0.04, -0.042, 0.012);
    const mid = new THREE.Vector3(
      -side * (0.058 - c * 0.02), -0.082 - c * 0.012, 0.026 + c * 0.014);
    const tip = new THREE.Vector3(
      -side * (0.052 - c * 0.045), -0.122 - c * 0.004, 0.03 + c * 0.02);
    g.add(ball(0.016, material, base.x, base.y, base.z));
    g.add(rodBetween(base, mid, 0.0145, material, 0.0125));
    g.add(ball(0.013, material, mid.x, mid.y, mid.z));
    g.add(rodBetween(mid, tip, 0.012, material, 0.0095));
    g.add(ball(0.0105, material, tip.x, tip.y, tip.z));
    if (c < 0.75) {
      g.add(ball(0.008, mat(0xe8d8c8, 0.45),
        tip.x - side * 0.006, tip.y + 0.005, tip.z - 0.006, 0.9, 1.1, 0.4));
    }
  }
  g.scale.setScalar(scale);
  return g;
}

/**
 * Work boot (David: feet/shoes with toes and soles). Origin at the
 * ground contact point under the ankle, toe toward -Z, sole bottom
 * at y=0 so standing feet plant flat with no floating/sinking.
 * Toe box + steel-toe sheen, sloped vamp, tongue + crossed laces,
 * ankle collar, heel counter, welt stitching, tread lugs.
 */
export function buildBoot(
  shoeMat: THREE.Material,
  opts: { shaft?: boolean; scale?: number; leather?: boolean } = {},
): THREE.Group {
  const g = new THREE.Group();
  const soleMat = MAT.rubber;
  // Jeremy's brown leather boots: plain flattened toe (no steel-cap
  // ball reading as a clown shoe), dark laces, shaft forward enough
  // that the pant leg stays inside it instead of poking through the
  // front and leaving the laces crossed over black pants.
  const leather = !!opts.leather;
  // outsole + tread lugs + heel block
  g.add(rbox(0.128, 0.034, 0.325, soleMat, 0, 0.02, -0.055, 0.016));
  for (let i = 0; i < 6; i++) {
    g.add(box(0.132, 0.016, 0.034, soleMat, 0, 0.006, -0.185 + i * 0.055));
  }
  g.add(rbox(0.12, 0.055, 0.09, soleMat, 0, 0.032, 0.075, 0.014)); // heel
  // welt line where upper meets sole
  g.add(rbox(0.132, 0.014, 0.33,
    mat(leather ? 0x5a4028 : 0x8a6a40, 0.9), 0, 0.042, -0.055, 0.006));
  // upper: heel counter, quarter, sloped vamp down to the toe box
  g.add(rbox(0.118, 0.115, 0.15, shoeMat, 0, 0.1, 0.045, 0.04));
  const vamp = rbox(0.115, 0.085, 0.2, shoeMat, 0, 0.082, -0.085, 0.038);
  vamp.rotation.x = 0.22;
  g.add(vamp);
  if (leather) {
    // plain leather toe: flattened and tucked back into the vamp,
    // with a stitched cap seam instead of a steel-cap dome
    g.add(ball(0.058, shoeMat, 0, 0.052, -0.172, 0.98, 0.6, 0.98));
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(0.052, 0.0035, 6, 20), mat(0x4a3018, 0.95));
    seam.position.set(0, 0.055, -0.148);
    seam.scale.set(1.05, 0.68, 1);
    seam.castShadow = true;
    g.add(seam);
  } else {
    // toe box: rounded, wider than tall, steel-toe cap sheen on top
    g.add(ball(0.06, shoeMat, 0, 0.058, -0.185, 1.02, 0.72, 1.05));
    g.add(ball(0.052, mat(0x3a3f46, 0.32, 0.65), 0, 0.068, -0.19, 0.95, 0.55, 0.85));
  }
  // ankle collar + padded rim. Jeremy's shaft tops out at ~0.22 m
  // (a real 6-inch work boot), centred over the ankle so its front
  // covers the shin instead of sitting behind it.
  const collarH = opts.shaft ? 0.12 : 0.13;
  const shaftZ = leather ? 0.012 : 0.03;
  const shaftR = leather ? 0.07 : 0.066;
  g.add(cyl(shaftR, shaftR + 0.008, collarH, shoeMat,
    0, 0.1 + collarH / 2, shaftZ, 14));
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(shaftR, 0.013, 8, 18), shoeMat);
  rim.position.set(0, 0.1 + collarH, shaftZ);
  rim.rotation.x = Math.PI / 2;
  rim.castShadow = true;
  g.add(rim);
  // tongue + crossed laces up the vamp. On the leather boot the
  // lace run follows the tongue slope all the way to the shaft top
  // and stays in front of the shaft; dark laces, dark eyelets.
  const tongue = leather
    ? rbox(0.066, 0.018, 0.17, shoeMat, 0, 0.145, -0.105, 0.008)
    : rbox(0.07, 0.02, 0.16, shoeMat, 0, 0.135, -0.075, 0.008);
  tongue.rotation.x = leather ? 0.52 : 0.42;
  g.add(tongue);
  const laceMat = mat(leather ? 0x3a2a1a : 0xc9c2b4, 0.95);
  const laceR = leather ? 0.0045 : 0.006;
  for (let i = 0; i < 4; i++) {
    const ly = leather ? 0.095 + i * 0.032 : 0.105 + i * 0.024;
    const lz = leather ? -0.152 + i * 0.028 : -0.145 + i * 0.038;
    g.add(rodBetween(
      new THREE.Vector3(-0.036, ly, lz),
      new THREE.Vector3(0.036, ly + 0.014, lz + 0.014), laceR, laceMat));
    g.add(rodBetween(
      new THREE.Vector3(0.036, ly, lz),
      new THREE.Vector3(-0.036, ly + 0.014, lz + 0.014), laceR, laceMat));
    // eyelets
    for (const sx of [-1, 1]) {
      g.add(ball(0.006, leather ? MAT.darkSteel : MAT.chrome,
        sx * 0.042, ly, lz, 0.6, 1, 1));
    }
  }
  // reflective heel strip + pull loop
  g.add(box(0.09, 0.028, 0.012, MAT.chrome, 0, 0.1, 0.122));
  const loop = new THREE.Mesh(
    new THREE.TorusGeometry(0.02, 0.006, 6, 14), shoeMat);
  loop.position.set(0, 0.12 + collarH, 0.1);
  loop.castShadow = true;
  g.add(loop);
  g.scale.setScalar(opts.scale ?? 1);
  return g;
}

/** Hex bolt heads along a line (instanced: one draw call for the
 *  whole row). `axis` is the direction the bolt heads face. The
 *  modeling-swarm hardware kit — panel bolts, guard foot bolts,
 *  dock bumper bolts — all read as real fasteners up close. */
export function boltRow(
  from: [number, number, number], to: [number, number, number],
  count: number, r = 0.016, material: THREE.Material = MAT.steel,
): THREE.InstancedMesh {
  const geo = new THREE.CylinderGeometry(r, r, r * 0.9, 6);
  const inst = new THREE.InstancedMesh(geo, material, Math.max(1, count));
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const p = a.clone().lerp(b, count === 1 ? 0 : i / (count - 1));
    m4.makeRotationZ(Math.PI / 2).setPosition(p);
    inst.setMatrixAt(i, m4);
  }
  inst.castShadow = true;
  inst.receiveShadow = true;
  return inst;
}

/** Rivet / screw line along a panel edge (instanced domes). */
export function rivetLine(
  from: [number, number, number], to: [number, number, number],
  count: number, r = 0.011, material: THREE.Material = MAT.chrome,
): THREE.InstancedMesh {
  const geo = new THREE.SphereGeometry(r, lowDetail ? 6 : 10, lowDetail ? 5 : 8);
  const inst = new THREE.InstancedMesh(geo, material, Math.max(1, count));
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const p = a.clone().lerp(b, count === 1 ? 0 : i / (count - 1));
    m4.identity().setPosition(p);
    inst.setMatrixAt(i, m4);
  }
  inst.castShadow = false;
  inst.receiveShadow = true;
  return inst;
}

/** Weld bead: a rippled seam where two steel parts join (instanced
 *  overlapping beads, slightly irregular like a real MIG pass). */
export function weldBead(
  from: [number, number, number], to: [number, number, number],
  r = 0.014,
): THREE.InstancedMesh {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const count = Math.max(3, Math.round(a.distanceTo(b) / (r * 1.5)));
  const geo = new THREE.SphereGeometry(r, lowDetail ? 6 : 10, lowDetail ? 5 : 8);
  const inst = new THREE.InstancedMesh(geo, MAT.steel, count);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1);
    const p = a.clone().lerp(b, t);
    p.x += (hash01(i * 3.7) - 0.5) * r * 0.5;
    p.y += (hash01(i * 5.1) - 0.5) * r * 0.5;
    const sc = 0.85 + hash01(i * 7.3) * 0.4;
    m4.compose(p, q, new THREE.Vector3(sc, sc * 0.75, sc));
    inst.setMatrixAt(i, m4);
  }
  inst.castShadow = false;
  inst.receiveShadow = true;
  return inst;
}

let blobTexCache: THREE.CanvasTexture | null = null;
/** Soft radial contact shadow: grounds lifts, people and freight
 *  even where the real shadow map is coarse or switched off. */
export function contactShadow(w: number, d: number, opacity = 0.34): THREE.Mesh {
  if (!blobTexCache) {
    blobTexCache = canvasTex(128, 128, (g, gw, gh) => {
      const grad = g.createRadialGradient(gw / 2, gh / 2, 4, gw / 2, gh / 2, gw / 2);
      grad.addColorStop(0, "rgba(0,0,0,0.85)");
      grad.addColorStop(0.62, "rgba(0,0,0,0.42)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, gw, gh);
    });
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      map: blobTexCache, transparent: true, opacity,
      depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.015;
  m.renderOrder = 1;
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

let glowTexCache: THREE.CanvasTexture | null = null;
/** Additive lamp halo sprite (yard floods, dock lights, markers). */
export function glowSprite(scale: number, color = 0xffc37a, opacity = 0.5): THREE.Sprite {
  if (!glowTexCache) {
    glowTexCache = canvasTex(128, 128, (g, gw, gh) => {
      const grad = g.createRadialGradient(gw / 2, gh / 2, 2, gw / 2, gh / 2, gw / 2);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.25, "rgba(255,255,255,0.45)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, gw, gh);
    });
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexCache, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  s.scale.setScalar(scale);
  return s;
}

/** Volumetric-looking headlight beam: open cone, apex at the lamp,
 *  opening toward -Z and tipping down at the floor. */
export function headlightCone(
  len = 5.2, radius = 1.05, opacity = 0.07,
): THREE.Mesh {
  const geo = new THREE.ConeGeometry(radius, len, 20, 1, true);
  geo.translate(0, -len / 2, 0); // apex at origin, opens along -Y
  // FrontSide only: DoubleSide stacked two additive layers and,
  // from behind the lamps (operator view), the cone's inner walls
  // washed the whole frame and flickered mega as the truck bounced
  // (David). Single layer reads the same from outside; from behind
  // the apex the inner walls cull away entirely.
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: 0xffe2ae, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
    side: THREE.FrontSide, fog: false,
  }));
  // -Y (beam axis) -> -Z with a slight downward tip
  m.rotation.x = Math.PI / 2 - 0.13;
  m.castShadow = false;
  m.receiveShadow = false;
  m.renderOrder = 3;
  return m;
}

/** Deterministic pseudo-random from an index (stable detail placement). */
export function hash01(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

export function signTexture(
  lines: string[],
  bg: string,
  fg: string,
  accent?: string,
): THREE.CanvasTexture {
  return canvasTex(1024, 640, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    if (accent) {
      g.fillStyle = accent;
      g.fillRect(0, 0, w, 108);
    }
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const n = lines.length;
    lines.forEach((line, i) => {
      let size = line.length > 14 ? 104 : line.length > 8 ? 144 : 192;
      g.font = `800 ${size}px Arial, sans-serif`;
      while (g.measureText(line).width > w - 96 && size > 40) {
        size -= 8;
        g.font = `800 ${size}px Arial, sans-serif`;
      }
      g.fillText(line, w / 2, ((i + 0.5) / n) * h + (accent ? 28 : 0));
    });
    g.strokeStyle = fg;
    g.lineWidth = 20;
    g.strokeRect(16, 16, w - 32, h - 32);
  });
}

export function nameSprite(name: string, color = "#ffffff"): THREE.Sprite {
  const tex = canvasTex(384, 96, (g, w, h) => {
    g.fillStyle = "rgba(10,10,14,0.72)";
    g.beginPath();
    g.roundRect(6, 14, w - 12, h - 28, 16);
    g.fill();
    g.fillStyle = color;
    let size = 44;
    g.font = `800 ${size}px Arial, sans-serif`;
    while (g.measureText(name.toUpperCase()).width > w - 36 && size > 18) {
      size -= 2;
      g.font = `800 ${size}px Arial, sans-serif`;
    }
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(name.toUpperCase(), w / 2, h / 2 + 2);
  });
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  sp.scale.set(1.45, 0.36, 1); // was 1.9m — read as a billboard
  return sp;
}

/** Overhead player indicator (David: "an indicator above the other
 *  players so I can see where they are"): name + what they're in +
 *  distance, with a chevron pointing down at them. Depth-test off
 *  so it reads through walls/trailers; the engine scales it with
 *  distance so it stays legible clear across the yard. One canvas
 *  per player, redrawn only when the label actually changes. */
export interface PlayerMarker {
  sprite: THREE.Sprite;
  set(name: string, distM: number, modeLabel: string, color: string): void;
}
export function playerMarker(): PlayerMarker {
  const W = 512;
  const H = 176;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, depthTest: false,
  }));
  sprite.center.set(0.5, 0); // anchor = bottom centre (the chevron tip)
  sprite.renderOrder = 999;
  let lastKey = "";
  const set = (name: string, distM: number, modeLabel: string,
    color: string) => {
    const dist = distM < 30 ? Math.round(distM)
      : Math.round(distM / 5) * 5;
    const key = `${name}|${dist}|${modeLabel}|${color}`;
    if (key === lastKey || !g) return;
    lastKey = key;
    g.clearRect(0, 0, W, H);
    // pill
    g.fillStyle = "rgba(8,10,15,0.82)";
    g.beginPath();
    g.roundRect(56, 6, W - 112, 118, 26);
    g.fill();
    g.strokeStyle = color;
    g.lineWidth = 5;
    g.stroke();
    // name
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = 56;
    const label = name.toUpperCase().slice(0, 18);
    g.font = `900 ${size}px Arial, sans-serif`;
    while (g.measureText(label).width > W - 150 && size > 26) {
      size -= 4;
      g.font = `900 ${size}px Arial, sans-serif`;
    }
    g.fillText(label, W / 2, 46);
    // mode + distance
    g.fillStyle = color;
    g.font = "800 38px Arial, sans-serif";
    g.fillText(`${modeLabel} · ${dist}m`, W / 2, 96);
    // chevron down to the player
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(W / 2 - 30, 128);
    g.lineTo(W / 2 + 30, 128);
    g.lineTo(W / 2, H - 4);
    g.closePath();
    g.fill();
    tex.needsUpdate = true;
  };
  return { sprite, set };
}

/** Shared cockpit gauge faces: every heli rig (yours + each
 *  teammate's three) used to mint its own 512x256 canvas texture —
 *  one shared texture + backlit panel material for all of them. */
let gaugeTexCache: THREE.CanvasTexture | null = null;
let attitudeTexCache: THREE.CanvasTexture | null = null;
export function gaugeTexture(): THREE.CanvasTexture {
  if (!gaugeTexCache) {
    gaugeTexCache = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = "#191d23"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#333a44"; g.lineWidth = 4;
      g.strokeRect(4, 4, w - 8, h - 8);
      const labels = ["SPEED", "ALT", "ATT", "COLL", "ROTOR", "VSI"];
      labels.forEach((label, i) => {
        const cx = (0.18 + (i % 3) * 0.32) * w;
        const cy = (i < 3 ? 0.28 : 0.72) * h;
        g.beginPath(); g.arc(cx, cy, 52, 0, Math.PI * 2);
        g.fillStyle = "#0c0f13"; g.fill();
        g.strokeStyle = "#9fb4c4"; g.lineWidth = 3; g.stroke();
        for (let t = 0; t <= 10; t++) {
          const a = Math.PI * 0.75 + t / 10 * Math.PI * 1.5;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42);
          g.lineTo(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50);
          g.strokeStyle = t > 8 ? "#ff5544" : "#dfe9f2";
          g.lineWidth = 3; g.stroke();
        }
        g.fillStyle = "#ffb35c";
        g.font = "bold 19px sans-serif";
        g.textAlign = "center";
        g.fillText(label, cx, cy + 38);
      });
    });
  }
  return gaugeTexCache;
}
export function attitudeTexture(): THREE.CanvasTexture {
  if (!attitudeTexCache) {
    attitudeTexCache = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = "#3a7bd5"; g.fillRect(0, 0, w, h / 2);
      g.fillStyle = "#7a5a34"; g.fillRect(0, h / 2, w, h / 2);
      g.fillStyle = "#ffffff"; g.fillRect(0, h / 2 - 2, w, 4);
      g.fillRect(w / 2 - 22, h / 2 - 2, 16, 4);
      g.fillRect(w / 2 + 6, h / 2 - 2, 16, 4);
    });
  }
  return attitudeTexCache;
}
/** Backlit instrument panel: emissive map keeps the gauges readable
 *  in the dusk cockpit instead of going black in shadow. */
export function panelMaterial(): THREE.MeshStandardMaterial {
  const tex = gaugeTexture();
  return new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.65, metalness: 0.05,
    emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5,
  });
}

// ------------------------------------------------------------- characters
export type BodyBuild = "skinny" | "normal" | "sturdy" | "heavy";
/** "sturdy" = Noah (David: slightly less fat): the heavy forms —
 *  belly, vest formed round it, reflective ring — at 87% girth, so
 *  he stays the heavier build without the full heavy bulk. Every
 *  Noah surface (preview, on foot, seated, AI) reads NOAH_LOOK, so
 *  this one scale slims him everywhere; Sam/random heavy drivers
 *  keep "heavy" untouched. */
export const isHeavyBuild = (b?: BodyBuild) => b === "heavy" || b === "sturdy";
export const buildGirth = (b?: BodyBuild) => (b === "sturdy" ? 0.87 : 1);
export type HairStyle = "long" | "messy" | "short" | "ponytail" | "none";
export interface CharacterLook {
  vest: number;
  skin: number;
  shirt?: number;
  pants?: number;
  build?: BodyBuild;
  hat?: "hard" | "cap" | "beanie" | "bucket" | "none";
  hatColor?: number;
  hairColor?: number;
  hairStyle?: HairStyle;
  hairLength?: number; // metres past the chin for long styles
  beardColor?: number;
  beardLength?: number; // 0 = clean shaven
  beardScruffy?: boolean;
  female?: boolean;
  supreme?: boolean; // Driver Brock's Supreme sweatshirt
  jeremy?: boolean; // Driver Jeremy: camo bucket, stache+goatee, tattoo sleeve
  glassesOnHead?: boolean; // Noah: sunglasses worn on his eyes
  tired?: boolean;
  worn?: boolean;
  gloves?: number;
  shoes?: number;
}

export const NOAH_LOOK: CharacterLook = {
  vest: 0xd7e021, skin: 0xe8b48f, shirt: 0x33475e, pants: 0x2b3440,
  build: "sturdy", hat: "cap", hatColor: 0x23262b,
  hairColor: 0x4a2c14, hairStyle: "long", hairLength: 0.42,
  beardColor: 0x4a2c14, beardLength: 0.4,
  gloves: 0x6e5638, shoes: 0x2a2118, glassesOnHead: true,
};

/**
 * Detailed head facing -Z: face, ears, hair and beard built from shaped
 * parts so Brendon / Noah / Bryant / Chantelle read as different people
 * up close, not spheres with a cap.
 */
export function buildHead(look: CharacterLook): THREE.Group {
  const head = new THREE.Group();
  const skin = mat(look.skin, 0.62);
  const skinShade = mat(new THREE.Color(look.skin).multiplyScalar(0.88).getHex(), 0.68);
  const hair = mat(look.hairColor ?? 0x2a1a12, 0.94);
  const beard = mat(look.beardColor ?? look.hairColor ?? 0x2a1a12, 0.96);
  const slim = look.build === "skinny";
  const heavy = isHeavyBuild(look.build);
  const girth = buildGirth(look.build);
  const r = slim ? 0.128 : look.build === "sturdy" ? 0.146 : heavy ? 0.15 : 0.14;

  const skull = ball(r, skin, 0, 0.01, 0, 0.92, 1.06, 0.98);
  head.add(skull);
  // jaw / chin mass (heavier under a beard, softer for Chantelle)
  head.add(ball(r * 0.72, skin, 0, -r * 0.62, -r * 0.22,
    heavy ? 1.02 : 0.9, 0.78, 0.9));
  if (heavy) {
    // full cheeks
    for (const s of [-1, 1]) {
      head.add(ball(r * 0.42 * girth, skin, s * r * 0.62, -r * 0.34, -r * 0.62, 1, 0.9, 0.8));
    }
  }
  // ears
  for (const s of [-1, 1]) {
    head.add(ball(r * 0.3, skinShade, s * r * 0.94, -r * 0.08, r * 0.05, 0.42, 0.72, 0.55));
  }
  // nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(r * 0.2, r * 0.52, 12), skinShade);
  nose.position.set(0, -r * 0.12, -r * 1.02);
  nose.rotation.x = -Math.PI / 2 + 0.25;
  nose.castShadow = true;
  head.add(nose);
  head.add(ball(r * 0.16, skinShade, 0, -r * 0.3, -r * 0.96, 1.25, 0.62, 0.7));
  // nostrils + nose bridge shading + cheek warmth: faces read as
  // faces at conversational distance, not painted spheres
  for (const s of [-1, 1]) {
    head.add(ball(r * 0.055, mat(0x4a3226, 0.8),
      s * r * 0.13, -r * 0.36, -r * 1.0, 1, 0.7, 0.5));
    const cheek = ball(r * 0.3,
      mat(new THREE.Color(look.skin).multiplyScalar(0.94).getHex(), 0.66),
      s * r * 0.58, -r * 0.3, -r * 0.72, 1, 0.8, 0.55);
    head.add(cheek);
    // inner ear shadow
    head.add(ball(r * 0.13, mat(0x8a5f42, 0.8),
      s * r * 1.02, -r * 0.08, r * 0.02, 0.3, 0.62, 0.42));
  }
  head.add(rodBetween(
    new THREE.Vector3(0, r * 0.34, -r * 0.9),
    new THREE.Vector3(0, -r * 0.08, -r * 1.0),
    r * 0.09, skinShade, r * 0.13,
  ));
  // eyes, brows, lids
  const eyeWhite = mat(0xf4f1ea, 0.35);
  const iris = mat(0x241812, 0.3);
  const lids: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    head.add(ball(r * 0.17, eyeWhite, s * r * 0.38, r * 0.16, -r * 0.88, 1, 0.82, 0.5));
    head.add(ball(r * 0.085, iris, s * r * 0.38, r * 0.16, -r * 0.99, 1, 1, 0.45));
    // catchlight: the tiny specular dot that makes eyes look alive
    head.add(ball(r * 0.032, mat(0xffffff, 0.2),
      s * r * 0.35, r * 0.21, -r * 1.05, 1, 1, 0.4));
    // eyelid: rests open above the eye, scales down to blink
    // (engine updateIdleLife drives it; excluded from head merge)
    const lid = ball(r * 0.19, skin, s * r * 0.38, r * 0.27, -r * 0.9,
      1.08, 0.32, 0.5);
    lid.userData.baseY = lid.scale.y;
    lid.userData.basePosY = lid.position.y;
    lid.userData.r = r;
    head.add(lid);
    lids.push(lid);
    const brow = box(r * 0.42, r * 0.09, r * 0.1, hair,
      s * r * 0.4, r * 0.42, -r * 0.9);
    brow.rotation.z = s * (look.tired ? 0.16 : -0.06);
    head.add(brow);
    if (look.female) {
      const lash = box(r * 0.34, r * 0.05, r * 0.06, mat(0x14100e, 0.7),
        s * r * 0.38, r * 0.3, -r * 0.94);
      lash.rotation.z = s * 0.1;
      head.add(lash);
    }
    if (look.tired) {
      // heavy lids + under-eye bags: Bryant has seen some nights
      head.add(ball(r * 0.2, skinShade, s * r * 0.38, r * 0.26, -r * 0.9, 1.05, 0.5, 0.45));
      head.add(ball(r * 0.19, mat(0x8a6a58, 0.8), s * r * 0.38, -r * 0.02, -r * 0.88, 1.05, 0.42, 0.4));
    }
  }
  // mouth (hidden under a long beard / moustache; Jeremy gets his
  // own mouth line under the mustache below — the generic smile arc
  // peeked out under his mustache wings like fangs)
  if (!look.jeremy && (!look.beardLength || look.beardLength < 0.12)) {
    if (look.female) {
      head.add(ball(r * 0.24, mat(0xb04a52, 0.55), 0, -r * 0.58, -r * 0.9, 1.25, 0.42, 0.5));
    } else {
      const mouth = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.3, r * 0.055, 6, 14, Math.PI),
        mat(0x7a4a3a, 0.7),
      );
      mouth.position.set(0, -r * 0.52, -r * 0.92);
      mouth.rotation.z = Math.PI;
      head.add(mouth);
    }
  }

  if (look.jeremy) {
    // Driver Jeremy (reference): thick brows, mustache, goatee.
    // The mustache is two tapered sweeps hugging the face above the
    // lip — the old flattened balls merged with the goatee into one
    // black bat shape that swallowed his whole mouth. Mouth line
    // stays visible between mustache and chin patch.
    for (const s of [-1, 1]) {
      const brow = box(r * 0.46, r * 0.12, r * 0.12, hair,
        s * r * 0.4, r * 0.44, -r * 0.92);
      brow.rotation.z = s * -0.12;
      head.add(brow);
      head.add(rodBetween(
        new THREE.Vector3(s * r * 0.05, -r * 0.44, -r * 0.96),
        new THREE.Vector3(s * r * 0.34, -r * 0.5, -r * 0.92),
        r * 0.13, hair, r * 0.11));
      head.add(rodBetween(
        new THREE.Vector3(s * r * 0.34, -r * 0.5, -r * 0.92),
        new THREE.Vector3(s * r * 0.56, -r * 0.62, -r * 0.82),
        r * 0.11, hair, r * 0.06));
    }
    // mouth line under the mustache
    head.add(ball(r * 0.13, mat(0x7a4a3a, 0.7), 0, -r * 0.63, -r * 0.9,
      1.5, 0.34, 0.42));
    // goatee: chin patch + short tapered tip, clear of the mouth
    head.add(ball(r * 0.26, hair, 0, -r * 0.88, -r * 0.72, 0.85, 0.85, 0.62));
    head.add(ball(r * 0.17, hair, 0, -r * 1.06, -r * 0.62, 0.72, 0.78, 0.52));
  }
  // ---- hair
  const style = look.hairStyle ?? "short";
  const hairLen = look.hairLength ?? 0.34;
  if (style !== "none") {
    // crown swept back so the face stays clear
    const crown = ball(r * 1.04, hair, 0, r * 0.34, r * 0.24, 0.98, 0.92, 1.02);
    head.add(crown);
    head.add(ball(r * 0.9, hair, 0, r * 0.62, -r * 0.18, 0.96, 0.62, 0.9));
    if (style === "long" || style === "ponytail") {
      // sheet of hair down the back, built from tapered strands
      const backLen = style === "ponytail" ? hairLen * 0.9 : hairLen + r * 1.6;
      const strands: number = style === "ponytail" ? 3 : 7;
      for (let i = 0; i < strands; i++) {
        const t = strands === 1 ? 0 : i / (strands - 1) - 0.5;
        const sway = (hash01(i * 3 + 1) - 0.5) * 0.03;
        const top = new THREE.Vector3(t * r * 1.25, r * 0.55, r * (0.82 - Math.abs(t) * 0.3));
        const bot = new THREE.Vector3(
          t * r * 1.45 + sway, r * 0.55 - backLen, r * 0.98,
        );
        head.add(rodBetween(top, bot, r * 0.21, hair, r * 0.1));
      }
      if (style === "long") {
        // face-framing strands over the shoulders
        for (const s of [-1, 1]) {
          head.add(rodBetween(
            new THREE.Vector3(s * r * 0.92, r * 0.5, -r * 0.25),
            new THREE.Vector3(s * r * 1.02, r * 0.5 - hairLen - r * 0.9, -r * 0.32),
            r * 0.2, hair, r * 0.09,
          ));
          head.add(rodBetween(
            new THREE.Vector3(s * r * 1.0, r * 0.35, r * 0.35),
            new THREE.Vector3(s * r * 1.08, r * 0.35 - hairLen - r * 0.7, r * 0.42),
            r * 0.22, hair, r * 0.1,
          ));
        }
      } else {
        // ponytail tie
        const tie = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.34, r * 0.11, 8, 16),
          mat(0xff6200, 0.7),
        );
        tie.position.set(0, r * 0.62, r * 0.92);
        tie.rotation.x = 0.5;
        head.add(tie);
      }
    } else if (style === "messy") {
      // unkempt spikes + straggly side locks (Bryant)
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        const spike = new THREE.Mesh(
          new THREE.ConeGeometry(r * 0.2, r * (0.75 + hash01(i) * 0.7), 7), hair,
        );
        spike.position.set(
          Math.cos(a) * r * 0.62, r * (0.95 + hash01(i + 20) * 0.25),
          Math.sin(a) * r * 0.55 + r * 0.15,
        );
        spike.rotation.set(
          (hash01(i + 40) - 0.5) * 1.1, 0, (hash01(i + 60) - 0.5) * 1.1,
        );
        spike.castShadow = true;
        head.add(spike);
      }
      for (const s of [-1, 1]) {
        head.add(rodBetween(
          new THREE.Vector3(s * r * 0.95, r * 0.45, r * 0.1),
          new THREE.Vector3(s * r * 1.1, -r * (0.9 + hash01(s * 7) * 0.5), r * 0.2),
          r * 0.17, hair, r * 0.07,
        ));
      }
      head.add(rodBetween(
        new THREE.Vector3(0, r * 0.5, r * 0.9),
        new THREE.Vector3(r * 0.2, -r * 1.5, r * 1.0),
        r * 0.3, hair, r * 0.12,
      ));
    }
  }

  // ---- beard
  const beardLen = look.beardLength ?? 0;
  if (beardLen > 0.02) {
    // moustache
    for (const s of [-1, 1]) {
      const mo = rodBetween(
        new THREE.Vector3(s * r * 0.08, -r * 0.46, -r * 0.98),
        new THREE.Vector3(s * r * 0.52, -r * 0.62, -r * 0.86),
        r * 0.14, beard, r * 0.09,
      );
      head.add(mo);
      // sideburns joining hair to beard
      head.add(rodBetween(
        new THREE.Vector3(s * r * 0.9, r * 0.25, -r * 0.3),
        new THREE.Vector3(s * r * 0.82, -r * 0.75, -r * 0.45),
        r * 0.16, beard, r * 0.13,
      ));
    }
    // layered chin mass tapering to a point
    const layers = look.beardScruffy ? 4 : 6;
    for (let i = 0; i < layers; i++) {
      const t = i / Math.max(1, layers - 1);
      const w = r * (1.55 - t * 0.95) * (look.build === "sturdy" ? 1.06 : heavy ? 1.12 : 1);
      const y = -r * 0.78 - t * beardLen;
      const seg = ball(r * 0.62, beard,
        look.beardScruffy ? (hash01(i * 5) - 0.5) * r * 0.3 : 0,
        y, -r * (0.62 - t * 0.18), w / (r * 1.24), 0.78, 0.82);
      head.add(seg);
    }
    if (look.beardScruffy) {
      // patchy stragglers
      for (let i = 0; i < 7; i++) {
        const x = (hash01(i * 11) - 0.5) * r * 1.5;
        head.add(rodBetween(
          new THREE.Vector3(x, -r * 0.8, -r * 0.85),
          new THREE.Vector3(x * 1.1, -r * 0.8 - beardLen * (0.7 + hash01(i) * 0.6), -r * 0.8),
          r * 0.07, beard, r * 0.03,
        ));
      }
    }
  }

  // ---- hat
  const hat = look.hat ?? "none";
  const hatMat = mat(look.hatColor ?? 0x4d148c, 0.82);
  if (hat === "hard") {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(r * 1.18, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      MAT.whitePaint,
    );
    dome.position.y = r * 0.42;
    dome.castShadow = true;
    head.add(dome);
    head.add(cyl(r * 1.42, r * 1.42, r * 0.14, MAT.whitePaint, 0, r * 0.42, 0, 26));
    head.add(box(r * 0.34, r * 0.26, r * 1.05, MAT.whitePaint, 0, r * 1.24, 0));
  } else if (hat === "cap") {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(r * 1.12, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      hatMat,
    );
    dome.position.set(0, r * 0.52, r * 0.08);
    dome.scale.set(0.96, 0.82, 1.02);
    dome.castShadow = true;
    head.add(dome);
    const brim = rbox(r * 1.45, r * 0.12, r * 1.15, hatMat, 0, r * 0.52, -r * 1.28, r * 0.05);
    brim.rotation.x = 0.1;
    head.add(brim);
    head.add(ball(r * 0.16, hatMat, 0, r * 1.42, r * 0.08));
    // stitched panels: curved seams hugging the dome (straight
    // bars poked out through the cap — David's screenshot)
    for (const s of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 12; i++) {
        const phi = -1.12 + (i / 12) * 2.24;
        pts.push(new THREE.Vector3(
          s * r * 0.52,
          r * 0.52 + r * 0.815 * Math.cos(phi),
          r * 0.08 + r * 1.005 * Math.sin(phi),
        ));
      }
      const seam = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(pts), 16, r * 0.022, 6),
        mat(0x17181a, 0.9));
      head.add(seam);
    }
  } else if (hat === "bucket") {
    // camo bucket hat with chin strap (Driver Jeremy's reference)
    const camoTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#6b6248";
      g.fillRect(0, 0, w, h);
      const cols = ["#4a4632", "#7d7355", "#3a3826", "#8a7d5c", "#55503a"];
      for (let i = 0; i < 90; i++) {
        g.fillStyle = cols[i % cols.length] ?? "#4a4632";
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h,
          14 + Math.random() * 30, 8 + Math.random() * 18,
          Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
    }, [2, 1]);
    const camo = new THREE.MeshStandardMaterial({
      map: camoTex, roughness: 0.95,
    });
    const crown = cyl(r * 1.02, r * 1.14, r * 0.85, camo, 0, r * 0.85, r * 0.05, 24);
    head.add(crown);
    const brim = cyl(r * 1.75, r * 1.9, r * 0.1, camo, 0, r * 0.48, r * 0.05, 28);
    brim.rotation.x = 0.06;
    head.add(brim);
    head.add(cyl(r * 1.16, r * 1.18, r * 0.18, mat(0x2e2c22, 0.9),
      0, r * 0.58, r * 0.05, 24)); // hat band
    for (const s of [-1, 1]) {
      head.add(rodBetween(
        new THREE.Vector3(s * r * 1.05, r * 0.45, r * 0.05),
        new THREE.Vector3(s * r * 0.25, -r * 1.18, -r * 0.3),
        r * 0.045, mat(0x3a3826, 0.9)));
    }
    // toggle tucked under the chin, behind the goatee
    head.add(ball(r * 0.09, mat(0x2e2c22, 0.8), 0, -r * 1.2, -r * 0.3));
  } else if (hat === "beanie") {
    const dome = ball(r * 1.14, hatMat, 0, r * 0.48, r * 0.1, 0.98, 0.88, 1.02);
    head.add(dome);
    head.add(cyl(r * 1.12, r * 1.16, r * 0.42, hatMat, 0, r * 0.42, r * 0.05, 22));
    // ribbed cuff + worn patch
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      head.add(box(r * 0.07, r * 0.4, r * 0.07,
        mat(new THREE.Color(look.hatColor ?? 0x3a3f46).multiplyScalar(0.75).getHex(), 0.95),
        Math.cos(a) * r * 1.13, r * 0.42, Math.sin(a) * r * 1.13 + r * 0.05));
    }
    head.add(box(r * 0.5, r * 0.36, r * 0.06, mat(0x7a5c3a, 0.95),
      r * 0.72, r * 0.72, -r * 0.78));
  }
  if (look.glassesOnHead) {
    // Noah's sunglasses ON HIS EYES (David, corrected) — lenses
    // over the eyes, bridge on the nose, temples back to the ears.
    // Built in head space so preview, on foot and seated all wear
    // the same pair. Nothing floats, nothing clips the beard.
    const shades = new THREE.Group();
    shades.name = "noahGlasses";
    const frame = mat(0x14161a, 0.32, 0.35);
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x10151c, roughness: 0.06, metalness: 0.1,
      transparent: true, opacity: 0.82,
      clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.9,
    });
    // lens pair: rounded-rectangle rims (torus squashed to a
    // wayfarer-ish oval) with tinted glass + a sky glint strip
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.34, r * 0.055, 10, lowDetail ? 18 : 30),
        frame);
      rim.position.set(s * r * 0.42, 0, 0);
      rim.scale.set(1.18, 0.86, 1);
      rim.castShadow = true;
      shades.add(rim);
      const lens = ball(r * 0.33, lensMat, s * r * 0.42, 0, r * 0.012,
        1.16, 0.84, 0.16);
      lens.castShadow = false;
      shades.add(lens);
      const glint = box(r * 0.34, r * 0.05, r * 0.012,
        new THREE.MeshBasicMaterial({
          color: 0xbfe0ff, transparent: true, opacity: 0.5,
        }), s * r * 0.4, r * 0.13, -r * 0.045);
      glint.rotation.z = s * -0.35;
      glint.castShadow = false;
      shades.add(glint);
      // hinge block + temple arm sweeping back over the cap side,
      // ear hook curling down behind the ear
      shades.add(rbox(r * 0.12, r * 0.14, r * 0.16, frame,
        s * r * 0.86, r * 0.1, r * 0.02, r * 0.04));
      // temple arms are built in head space below (they have to
      // hug the cap, which the tilted lens group can't describe)
      // tiny hinge screw
      const screw = cyl(r * 0.035, r * 0.035, r * 0.03, MAT.chrome,
        s * r * 0.9, r * 0.1, -r * 0.05, 8);
      screw.rotation.x = Math.PI / 2;
      shades.add(screw);
    }
    // bridge + nose pads resting on the cap front
    shades.add(rodBetween(
      new THREE.Vector3(-r * 0.14, r * 0.14, 0),
      new THREE.Vector3(r * 0.14, r * 0.14, 0), r * 0.05, frame));
    for (const s of [-1, 1]) {
      shades.add(ball(r * 0.06, mat(0x2a2d33, 0.7),
        s * r * 0.13, -r * 0.08, r * 0.06, 0.8, 1.1, 0.6));
    }
    // worn ON HIS EYES (David, corrected): lenses centred on the
    // eyes, bridge resting on the nose, slight downward tilt like
    // real shades. Cap brim sits above the top rim, beard below.
    shades.position.set(0, r * 0.18, -r * 0.94);
    shades.rotation.x = 0.1;
    head.add(shades);
    // temples in head space: hinge at the lens corner -> straight
    // back over the hair to the ear, hook curling behind it
    for (const s of [-1, 1]) {
      const pts: Array<[number, number, number]> = [
        [s * r * 0.86, r * 0.28, -r * 0.9],
        [s * r * 0.98, r * 0.24, -r * 0.35],
        [s * r * 1.0, r * 0.16, r * 0.12],
        [s * r * 0.97, -r * 0.16, r * 0.2],
      ];
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i] as [number, number, number];
        const b = pts[i + 1] as [number, number, number];
        head.add(rodBetween(
          new THREE.Vector3(...a), new THREE.Vector3(...b),
          r * 0.045, frame, r * 0.036));
      }
    }
  }
  if (look.female) {
    for (const s of [-1, 1]) {
      head.add(ball(r * 0.09, mat(0xd8b25a, 0.3, 0.9),
        s * r * 1.0, -r * 0.42, r * 0.05));
    }
  }
  head.userData.lids = lids;
  return head;
}

// ---------------------------------------------------------------- forklift
export interface ForkliftRig {
  group: THREE.Group;
  mast: THREE.Group; // tilts
  carriage: THREE.Group; // rides up the mast, holds forks
  frontWheels: THREE.Mesh[];
  rearWheels: THREE.Group[]; // steer pivots
  steerWheel: THREE.Mesh;
  beacon: THREE.Mesh;
  beaconLight: THREE.PointLight;
  operator: THREE.Group;
  loadBackrest: THREE.Group;
  forkGroups: THREE.Group[]; // [left, right] — slide on carriage for spread
  cupCan: THREE.Group; // Bryant's Bud Light in the cupholder
  headlightFx: THREE.Object3D[]; // beam cones + halos (hidden in operator view)
  /** Live mirror glass (David: mirrors actually work) — engine
   *  feeds these a rear-facing render target. userData.side ±1. */
  mirrors: THREE.Mesh[];
}

function wheel(r: number, width: number): THREE.Mesh {
  const g = new THREE.Group();
  const tire = cyl(r, r, width, MAT.rubber, 0, 0, 0, 28);
  tire.rotation.z = Math.PI / 2;
  g.add(tire);
  // sidewall rings + raised lettering band on both faces
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.78, r * 0.045, 8, 32), MAT.rubber);
    ring.position.x = s * (width / 2 + 0.002);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
    const bead = new THREE.Mesh(new THREE.TorusGeometry(r * 0.56, r * 0.035, 8, 28), MAT.darkSteel);
    bead.position.x = s * (width / 2 + 0.004);
    bead.rotation.y = Math.PI / 2;
    g.add(bead);
  }
  // orange rim ring so the wheel reads against the dark floor/body
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.6, r * 0.07, 8, 30),
      new THREE.MeshStandardMaterial({ color: 0xff6200, roughness: 0.55 }),
    );
    rim.position.x = s * (width / 2 + 0.006);
    rim.rotation.y = Math.PI / 2;
    g.add(rim);
  }
  const hub = cyl(r * 0.52, r * 0.52, width + 0.015, MAT.steel, 0, 0, 0, 22);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  const cap = cyl(r * 0.2, r * 0.2, width + 0.05, MAT.darkSteel, 0, 0, 0, 16);
  cap.rotation.z = Math.PI / 2;
  g.add(cap);
  // lug nuts, instanced around both hub faces
  const lugGeo = new THREE.CylinderGeometry(r * 0.055, r * 0.055, 0.03, 6);
  const lugs = new THREE.InstancedMesh(lugGeo, MAT.chrome, 12);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
  let li = 0;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      m4.compose(
        new THREE.Vector3(s * (width / 2 + 0.018), Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36),
        q, new THREE.Vector3(1, 1, 1),
      );
      lugs.setMatrixAt(li++, m4);
    }
  }
  g.add(lugs);
  // flat smooth solid cushion tire (David): no tread blocks, just a
  // clean flat band with a faint centre wear line
  const wear = new THREE.Mesh(
    new THREE.TorusGeometry(r + 0.001, 0.004, 6, 40), MAT.darkSteel);
  wear.rotation.y = Math.PI / 2;
  g.add(wear);
  const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.001, 0.001), MAT.rubber);
  wrap.add(g);
  return wrap;
}


/**
 * Smooth lathed body volume: an elliptical cross-section swept
 * through a hem/waist/chest/shoulder profile (Catmull-Rom sampled
 * so the silhouette curves instead of kinking at profile points).
 * This is the anti-square torso — and, crucially, the shirt and
 * the vest are now the SAME family of surface, the vest simply
 * scaled a uniform clearance larger. The old shirt was a rounded
 * BOX inside an elliptical vest: the box corners sat outside the
 * ellipse at every diagonal, so shirt corners clipped through
 * the vest front, sides and waist no matter how wide the vest
 * got at the centre lines (David: "still some shirts clipping").
 */
function bodyLathe(
  halfW: number, halfD: number, height: number,
  profile: Array<[number, number]>, material: THREE.Material,
): THREE.Mesh {
  const radiusAt = (y01: number): number => {
    const n = profile.length;
    for (let i = 0; i + 1 < n; i++) {
      const a = profile[i]; const b = profile[i + 1];
      if (!a || !b || y01 < a[1] || y01 > b[1]) continue;
      const p0 = profile[Math.max(0, i - 1)] ?? a;
      const p3 = profile[Math.min(n - 1, i + 2)] ?? b;
      const t = (y01 - a[1]) / Math.max(0.001, b[1] - a[1]);
      const t2 = t * t; const t3 = t2 * t;
      // Catmull-Rom through the profile radii
      return 0.5 * (
        2 * a[0]
        + (-p0[0] + b[0]) * t
        + (2 * p0[0] - 5 * a[0] + 4 * b[0] - p3[0]) * t2
        + (-p0[0] + 3 * a[0] - 3 * b[0] + p3[0]) * t3
      );
    }
    return profile[n - 1]?.[0] ?? 1;
  };
  const pts: THREE.Vector2[] = [];
  const samples = 34;
  for (let i = 0; i <= samples; i++) {
    const y01 = i / samples;
    pts.push(new THREE.Vector2(
      Math.max(0.012, radiusAt(y01)), (y01 - 0.5) * height));
  }
  const m = new THREE.Mesh(
    new THREE.LatheGeometry(pts, lowDetail ? 24 : 44), material);
  m.scale.set(halfW, 1, halfD);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Shirt torso: closed lathed body (caps tucked under the collar
 *  and into the hips), sized exactly torsoW x torsoD so the vest
 *  shell — same profile family, +34mm — clears it everywhere. */
export function shirtTorso(
  torsoW: number, torsoD: number, height: number,
  material: THREE.Material,
): THREE.Mesh {
  return bodyLathe(torsoW / 2, torsoD / 2, height, [
    [0.05, 0], [0.72, 0.004], [0.92, 0.05], [0.965, 0.16],
    [0.95, 0.38], [0.985, 0.62], [1.0, 0.78], [0.95, 0.9],
    [0.74, 0.975], [0.42, 0.998], [0.05, 1.0],
  ], material);
}

/** Elliptical band (belt, hoodie hem, waistband): a cylinder
 *  scaled to the torso ellipse instead of a box whose corners
 *  poke through the vest at the diagonals. */
export function ellipticalBand(
  halfW: number, halfD: number, height: number,
  material: THREE.Material, y = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, height, lowDetail ? 24 : 44),
    material);
  m.scale.set(halfW, 1, halfD);
  m.position.y = y;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Chest panel bent to hug the torso ellipse (front = -Z): shirt
 * graphics, kangaroo pockets, badges, worn patches. The flat
 * planes these used to be had corners well in front of the
 * curved vest, so the graphic itself clipped through the vest
 * at its edges. `lift` is how far the panel centre sits proud
 * of the nominal ellipse (shirt graphics: small, under the
 * vest; badge/patches: on the vest ellipse, passed in as
 * ellipseW/D = torso + vest clearance).
 */
export function curvedChestPanel(
  w: number, h: number, ellipseW: number, ellipseD: number,
  material: THREE.Material, lift = 0.008, centerX = 0,
  thick = 0.02,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, thick, 18, 1, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const t = Math.min(0.98, Math.max(-0.98,
      (centerX + vx) / (ellipseW / 2)));
    const zSurf = -(ellipseD / 2) * Math.sqrt(1 - t * t);
    pos.setZ(i, pos.getZ(i) + zSurf - lift);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material);
  m.position.x = centerX;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Vest armhole trim: a rolled ring where the shirt sleeve exits
 *  the vest, so the shoulder intersection reads as a sewn armhole
 *  instead of shirt clipping through the shell. Ring lies in the
 *  YZ plane (facing ±X); caller positions it on the torso. */
export function armholeTrim(
  radius: number, material: THREE.Material,
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.017, 10, lowDetail ? 20 : 32),
    material);
  m.rotation.y = Math.PI / 2;
  m.scale.set(1, 1.1, 1);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Curved fender shell over a wheel (axis = X, arc on top):
 * replaces the flat slab fenders that read as squared planks
 * floating over round tires. Rolled edge beads both sides.
 * Origin at the wheel centre.
 */
export function fenderShell(
  radius: number, width: number, material: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const src = material as THREE.MeshStandardMaterial;
  const shellMat = src.side === THREE.DoubleSide
    ? src
    : (() => {
        const c = src.clone();
        c.side = THREE.DoubleSide;
        c.name = src.name; // keep "lift-paint" so recolours land
        return c;
      })();
  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(
      radius, radius, width, lowDetail ? 14 : 26, 1, true, 0, Math.PI),
    shellMat);
  shell.rotation.z = Math.PI / 2; // cylinder axis Y -> X, arc on top
  shell.castShadow = true;
  shell.receiveShadow = true;
  g.add(shell);
  for (const s of [-1, 1]) {
    const bead = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.017, 8, lowDetail ? 16 : 28, Math.PI),
      shellMat);
    bead.rotation.y = Math.PI / 2;
    bead.position.x = s * (width / 2);
    bead.castShadow = true;
    g.add(bead);
  }
  return g;
}

/** Fitted hi-vis vest shell (David: vests were too square — they
 *  need to fit each character properly, and ride OVER the shirt
 *  with nothing clipping through). Same lathed profile family as
 *  the shirt torso, scaled a uniform +34mm clear on every side,
 *  so slim/normal/heavy all get a vest that follows their body.
 *  Rolled hem + neck trim, reflective bands and over-shoulder
 *  stripes hugging the profile, front zipper, curved pockets.
 *  Origin at vest centre; align centre + height with the shirt. */
export function vestShell(
  torsoW: number, torsoD: number, height: number,
  vestMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const sx = torsoW / 2 + 0.034;
  const sz = torsoD / 2 + 0.034;
  const profile: Array<[number, number]> = [
    [0.985, 0], [0.972, 0.14], [0.972, 0.38], [1.005, 0.66],
    [1.02, 0.82], [0.972, 0.93], [0.7, 1.0],
  ];
  // hi-vis cloth glows a touch under the dock lights
  const vm = vestMat as THREE.MeshStandardMaterial;
  if (vm.emissive && vm.color) {
    vm.emissive.copy(vm.color);
    vm.emissiveIntensity = 0.13;
  }
  g.add(bodyLathe(sx, sz, height, profile, vestMat));
  const radiusAt = (y01: number) => {
    for (let i = 0; i + 1 < profile.length; i++) {
      const a = profile[i]; const b = profile[i + 1];
      if (a && b && y01 >= a[1] && y01 <= b[1]) {
        const t = (y01 - a[1]) / Math.max(0.001, b[1] - a[1]);
        return a[0] + (b[0] - a[0]) * t;
      }
    }
    return 0.97;
  };
  // rolled hem + neck trim: elliptical torus rings finishing the
  // shell edges instead of a raw lathe cut
  const trimRing = (y01: number, tube: number) => {
    const r = radiusAt(y01);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1, tube, 10, lowDetail ? 28 : 48),
      vestMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(sx * r, sz * r, 0.38);
    ring.position.y = (y01 - 0.5) * height;
    ring.castShadow = true;
    ring.receiveShadow = true;
    g.add(ring);
  };
  trimRing(0.012, 0.075);
  trimRing(0.995, 0.06);
  // reflective bands hugging the profile (tapered with it)
  for (const y01 of [0.22, 0.68]) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(
        radiusAt(y01 + 0.045) + 0.014, radiusAt(y01 - 0.045) + 0.014,
        0.055, lowDetail ? 28 : 48, 1, true),
      MAT.chrome);
    band.position.y = (y01 - 0.5) * height;
    band.scale.set(sx, 1, sz);
    band.receiveShadow = true;
    g.add(band);
  }
  // over-shoulder reflective stripes, front band to back band
  for (const sd of [-1, 1]) {
    const x = sd * torsoW * 0.27;
    const pts: THREE.Vector3[] = [];
    for (const [y01, zSign] of [
      [0.66, -1], [0.8, -1], [0.92, -1], [1.0, 0],
      [0.92, 1], [0.8, 1], [0.66, 1],
    ] as const) {
      const r = radiusAt(y01);
      const t = Math.min(0.92, Math.abs(x) / (sx * r));
      const zMag = sz * r * Math.sqrt(1 - t * t) + 0.007;
      pts.push(new THREE.Vector3(
        x, (y01 - 0.5) * height + (zSign === 0 ? 0.012 : 0),
        zSign * zMag));
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]; const b = pts[i + 1];
      if (a && b) g.add(rodBetween(a, b, 0.014, MAT.chrome));
    }
  }
  // zipper down the front curve (front = -Z) + pull tab
  const zipPts: THREE.Vector3[] = [];
  for (const y01 of [0.98, 0.85, 0.7, 0.55, 0.4, 0.25, 0.1, 0.02]) {
    zipPts.push(new THREE.Vector3(
      0, (y01 - 0.5) * height,
      -(radiusAt(y01) * sz + 0.006)));
  }
  for (let i = 0; i + 1 < zipPts.length; i++) {
    const a = zipPts[i]; const b = zipPts[i + 1];
    if (a && b) g.add(rodBetween(a, b, 0.01, MAT.darkSteel));
  }
  const pull = rbox(0.03, 0.07, 0.012, MAT.chrome,
    0, height * 0.42, -(radiusAt(0.92) * sz + 0.016), 0.005);
  pull.rotation.x = 0.25;
  g.add(pull);
  // chest pockets bent to the shell curve
  for (const sd of [-1, 1]) {
    const pocket = curvedChestPanel(
      torsoW * 0.3, 0.12, torsoW + 0.068, torsoD + 0.068,
      vestMat, 0.008, sd * torsoW * 0.24, 0.022);
    pocket.position.y = height * 0.08;
    g.add(pocket);
  }
  return g;
}

/**
 * Seated operator, origin at the seat cushion centre. Hands land on the
 * steering wheel, boots on the pedals — aligned to the truck's controls.
 */
export function buildOperator(look: CharacterLook = NOAH_LOOK): THREE.Group {
  const op = new THREE.Group();
  const heavy = isHeavyBuild(look.build);
  const slim = look.build === "skinny";
  const girth = buildGirth(look.build);
  const limbG = Math.pow(girth, 0.6); // limbs slim less than the belly
  const spread = look.build === "sturdy" ? 0.92 : 1;
  const torsoW = (heavy ? 0.6 : slim ? 0.4 : 0.47) * (heavy ? girth : 1);
  const torsoD = (heavy ? 0.38 : slim ? 0.26 : 0.3) * (heavy ? girth : 1);
  const vest = mat(look.vest, 0.85);
  const shirt = mat(look.shirt ?? 0x3a3f46, 0.92);
  const skin = mat(look.skin, 0.62);
  const pants = mat(look.pants ?? 0x2e4057, 0.95);
  const glove = mat(look.gloves ?? look.skin, 0.9);

  // torso: lathed shirt body with the fitted vest shell over it,
  // same centre/height/lean so the vest clearance holds at every
  // angle (the old mismatched tilts + box shirt clipped through)
  const lean = new THREE.Group();
  lean.position.set(0, 0.34, 0.015);
  lean.rotation.x = 0.06;
  op.add(lean);
  lean.add(shirtTorso(torsoW, torsoD, 0.62, shirt));
  if (heavy) {
    lean.add(ball(0.24 * girth, shirt, 0, -0.14, -0.145 * girth, 1.18, 1.05, 0.85));
    // vest forms around the belly: same shape, clearly larger —
    // not a bigger flat panel floating in front of the chest
    lean.add(ball(0.262 * girth, vest, 0, -0.14, -0.145 * girth, 1.18, 1.05, 0.85));
  }
  lean.add(vestShell(torsoW, torsoD, 0.62, vest));
  if (look.supreme) {
    const logoTex = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = "#c8102e";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffffff";
      g.font = "italic 800 40px Arial, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("Supreme", w / 2, h / 2 + 2);
    });
    // shirt graphic UNDER the vest (David: vest above the shirt),
    // bent to the shirt curve so its corners can't clip through
    const logo = curvedChestPanel(0.34, 0.085, torsoW, torsoD,
      new THREE.MeshStandardMaterial({ map: logoTex, roughness: 0.85 }),
      0.006, 0, 0.016);
    logo.position.y = 0.17;
    lean.add(logo);
  }
  if (heavy) {
    // extra reflective ring around the belly itself, low
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 0.055, 44, 1, true), MAT.chrome);
    band.position.set(0, -0.16, -0.145 * girth);
    band.scale.set(0.34 * girth, 1, 0.235 * girth);
    band.receiveShadow = true;
    lean.add(band);
  }
  // armhole trim where the sleeves exit the vest
  for (const s of [-1, 1]) {
    const trim = armholeTrim(heavy ? 0.082 + 0.018 * girth : 0.082, vest);
    trim.position.set(s * (torsoW / 2 + 0.012), 0.22, -0.035);
    lean.add(trim);
  }
  // hips on the cushion: elliptical, no box corners under the vest
  const hips = ellipticalBand(torsoW * 0.46, torsoD * 0.48, 0.24, pants, 0.02);
  hips.position.z = 0.03;
  op.add(hips);

  const head = buildHead(look);
  head.position.set(0, 0.84, -0.02);
  op.add(head);
  // neck + collar
  op.add(cyl(0.055, 0.065, 0.14, skin, 0, 0.68, 0, 12));
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.025, 10, 24), shirt);
  collar.position.set(0, 0.645, -0.01);
  collar.rotation.x = Math.PI / 2 - 0.15;
  op.add(collar);

  // arms: shoulder -> elbow -> hand on the wheel rim (wheel at local
  // x ±0.15, y 0.34, z -0.50 relative to the seat)
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Vector3(s * (torsoW / 2 + 0.03), 0.56, -0.02);
    const elbow = new THREE.Vector3(s * (torsoW / 2 + 0.09), 0.3, -0.24);
    const hand = new THREE.Vector3(s * 0.15, 0.34, -0.5);
    op.add(ball(heavy ? 0.095 * limbG : 0.075, shirt, shoulder.x, shoulder.y, shoulder.z));
    op.add(rodBetween(shoulder, elbow, heavy ? 0.078 * limbG : 0.06, shirt, heavy ? 0.066 * limbG : 0.052));
    op.add(ball(heavy ? 0.066 * limbG : 0.052, shirt, elbow.x, elbow.y, elbow.z));
    // ELBOW joint (David): forearm + gripping hand hang from a real
    // elbow group, bent forward to the wheel — not one straight rod
    // shoulder-to-wheel. Geometry is authored in the bent pose so
    // the hand stays planted on the rim.
    const elbowJoint = new THREE.Group();
    elbowJoint.position.copy(elbow);
    elbowJoint.name = s < 0 ? "elbowL" : "elbowR";
    op.add(elbowJoint);
    elbowJoint.add(rodBetween(
      new THREE.Vector3(0, 0, 0), hand.clone().sub(elbow),
      heavy ? 0.058 * limbG : 0.046, skin, heavy ? 0.05 * limbG : 0.04));
    // real gripping hand wrapped on the wheel rim: fingers curl
    // over the rim, thumb opposes — not a fist ball
    const gripHand = buildHand(glove, s as -1 | 1, 0.92, heavy ? 1.08 : 1);
    gripHand.position.set(hand.x - elbow.x, hand.y + 0.055 - elbow.y,
      hand.z + 0.028 - elbow.z);
    gripHand.rotation.set(-0.55, s * 0.25, s * 0.35);
    elbowJoint.add(gripHand);
    // legs: hip -> knee -> boot on the pedal
    const hip = new THREE.Vector3(s * (heavy ? 0.18 * spread : 0.14), 0.02, -0.08);
    const knee = new THREE.Vector3(s * (heavy ? 0.21 * spread : 0.16), 0.0, -0.46);
    const ankle = new THREE.Vector3(s * (heavy ? 0.21 * spread : 0.16), -0.4, -0.54);
    op.add(rodBetween(hip, knee, heavy ? 0.105 * limbG : 0.08, pants, heavy ? 0.09 * limbG : 0.068));
    // KNEE joint: shin + boot hang from a real knee group, folded
    // back under the thigh to the pedal (seated knee bend)
    const kneeJoint = new THREE.Group();
    kneeJoint.position.copy(knee);
    kneeJoint.name = s < 0 ? "kneeL" : "kneeR";
    op.add(kneeJoint);
    kneeJoint.add(ball(heavy ? 0.09 * limbG : 0.068, pants, 0, 0, 0));
    kneeJoint.add(rodBetween(
      new THREE.Vector3(0, 0, 0), ankle.clone().sub(knee),
      heavy ? 0.078 * limbG : 0.06, pants, heavy ? 0.062 * limbG : 0.048));
    // full work boot on the pedal: toe box, sole, laces, collar —
    // sole planted at floorboard height, toe reaching the pedal
    const boot = buildBoot(mat(look.shoes ?? 0x1c1d20, 0.85),
      { shaft: !!look.jeremy, leather: !!look.jeremy });
    boot.position.set(ankle.x - knee.x, -0.525 - knee.y, -0.545 - knee.z);
    boot.rotation.x = -0.14;
    kneeJoint.add(boot);
  }
  // wristwatch on the left wrist + belt keyring (same kit as the
  // on-foot rig, so the person reads continuous seat <-> foot)
  if (!lowDetail) {
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.052, 0.014, 8, 20), mat(0x1c1d20, 0.7));
    strap.position.set(-0.185, 0.335, -0.44);
    strap.rotation.set(1.1, 0, 0.5);
    op.add(strap);
    op.add(rbox(0.055, 0.02, 0.065, MAT.darkSteel, -0.2, 0.375, -0.46, 0.008));
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.032, 0.006, 6, 16), MAT.chrome);
    ring.position.set(torsoW * 0.42, 0.02, -torsoD * 0.42);
    op.add(ring);
    op.add(box(0.016, 0.075, 0.004, MAT.chrome,
      torsoW * 0.42, -0.055, -torsoD * 0.42));
  }
  return op;
}

function paintMaterial(base: THREE.Material): THREE.MeshStandardMaterial {
  const src = base as THREE.MeshStandardMaterial;
  const tex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#f2f2f2";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const v = 215 + Math.floor(hash01(i) * 40);
      g.fillStyle = `rgba(${v},${v},${v},0.5)`;
      g.fillRect(hash01(i + 900) * w, hash01(i + 1800) * h, 3, 3);
    }
    // scuffs, dock rash, grime low on the panels
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(70,66,60,${0.12 + hash01(i + 50) * 0.25})`;
      g.lineWidth = 1 + hash01(i + 80) * 2.5;
      g.beginPath();
      const x = hash01(i + 110) * w, y = h * 0.45 + hash01(i + 140) * h * 0.55;
      g.moveTo(x, y);
      g.lineTo(x + (hash01(i + 170) - 0.5) * 90, y + (hash01(i + 200) - 0.5) * 26);
      g.stroke();
    }
    const grad = g.createLinearGradient(0, h * 0.7, 0, h);
    grad.addColorStop(0, "rgba(50,46,40,0)");
    grad.addColorStop(1, "rgba(50,46,40,0.34)");
    g.fillStyle = grad;
    g.fillRect(0, h * 0.7, w, h * 0.3);
  }, [2, 1]);
  // clearcoat enamel over the scuffed colour map: dock rash under
  // a glossy skin, the way a worked truck actually looks
  if (lowDetail) {
    const lean = new THREE.MeshStandardMaterial({
      color: src.color?.getHex() ?? 0xf2a007,
      map: tex, roughness: 0.42, metalness: 0.18,
    });
    lean.name = "lift-paint";
    return lean;
  }
  const m = new THREE.MeshPhysicalMaterial({
    color: src.color?.getHex() ?? 0xf2a007,
    map: tex, roughness: 0.38, metalness: 0.14,
    clearcoat: 0.7, clearcoatRoughness: 0.24,
    envMapIntensity: 1.2, ...detailMaps(0.03),
  });
  // named so the engine can recolour a truck live (lift colour
  // picker) — clones made for the ghost-lift fade keep the name
  m.name = "lift-paint";
  return m;
}

function hazardTex(): THREE.CanvasTexture {
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = "#f5c518";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#17181a";
    for (let x = -h; x < w + h; x += 42) {
      g.beginPath();
      g.moveTo(x, h); g.lineTo(x + 21, 0); g.lineTo(x + 42, 0); g.lineTo(x + 21, h);
      g.fill();
    }
  }, [3, 1]);
}

/**
 * Sit-down counterbalance forklift, forks facing -Z, origin at floor centre.
 * Squared and aligned: every paired part is mirrored about x=0, fork blades
 * centred at x=±0.27 with heels at z=-1.125 and tips at z=-2.245, mast
 * vertical and centred, guard posts plumb, axles square to the frame.
 * Front axle z=-0.54, rear (steer) axle z=+0.92.
 */
export function buildForklift(
  bodyMat: THREE.Material, unitNo: string, operatorLook: CharacterLook = NOAH_LOOK,
): ForkliftRig {
  const group = new THREE.Group();
  const paint = paintMaterial(bodyMat);
  const hazard = new THREE.MeshStandardMaterial({ map: hazardTex(), roughness: 0.65 });

  // ---- chassis + counterweight
  group.add(rbox(1.04, 0.6, 1.86, paint, 0, 0.56, 0.16, 0.12)); // main body
  group.add(rbox(0.96, 0.34, 0.72, paint, 0, 0.95, -0.4, 0.11)); // dash cowl
  const counter = rbox(1.04, 0.82, 0.62, paint, 0, 0.64, 1.12, 0.21);
  group.add(counter);
  group.add(rbox(0.92, 0.09, 0.52, MAT.darkSteel, 0, 1.06, 0.98, 0.04)); // rear deck
  // tow pin + rear panel + hazard stripe, all centred on the counterweight
  group.add(cyl(0.035, 0.035, 0.22, MAT.steel, 0, 0.42, 1.46, 12)).children;
  const towPin = group.children[group.children.length - 1] as THREE.Mesh;
  towPin.rotation.x = Math.PI / 2;
  const rearStripe = rbox(0.86, 0.13, 0.02, hazard, 0, 0.3, 1.435, 0.008);
  group.add(rearStripe);
  // side covers: panel seams, vents, access doors — mirrored pair
  for (const s of [-1, 1]) {
    group.add(rbox(0.04, 0.44, 1.24, paint, s * 0.53, 0.52, 0.28, 0.02));
    for (let i = 0; i < 5; i++) {
      group.add(box(0.02, 0.035, 0.52, MAT.darkSteel, s * 0.556, 0.66 - i * 0.075, 0.62));
    }
    group.add(box(0.02, 0.4, 0.025, MAT.darkSteel, s * 0.556, 0.52, -0.18));
    group.add(box(0.02, 0.025, 1.1, MAT.darkSteel, s * 0.556, 0.74, 0.28));
    // step with anti-slip strips + support brackets, square to the body
    group.add(rbox(0.26, 0.05, 0.54, MAT.darkSteel, s * 0.63, 0.3, 0.16, 0.015));
    for (let i = 0; i < 4; i++) {
      group.add(box(0.22, 0.015, 0.05, MAT.rubber, s * 0.63, 0.332, -0.02 + i * 0.12));
    }
    for (const zz of [-0.04, 0.36]) {
      group.add(box(0.2, 0.16, 0.04, MAT.darkSteel, s * 0.58, 0.2, zz));
    }
    // curved fender shells centred exactly over each wheel
    const fenderF = fenderShell(0.45, 0.36, paint);
    fenderF.position.set(s * 0.57, 0.36, -0.54);
    group.add(fenderF);
    const fenderR = fenderShell(0.36, 0.32, paint);
    fenderR.position.set(s * 0.53, 0.27, 0.92);
    group.add(fenderR);
    group.add(rbox(0.32, 0.2, 0.04, MAT.rubber, s * 0.57, 0.6, -0.11, 0.018)); // mud flap
  }
  // axles + differential, square across the frame
  const frontAxle = cyl(0.07, 0.07, 1.0, MAT.darkSteel, 0, 0.34, -0.54, 14);
  frontAxle.rotation.z = Math.PI / 2;
  group.add(frontAxle);
  group.add(rbox(0.34, 0.3, 0.34, MAT.darkSteel, 0, 0.36, -0.54, 0.06));
  const rearAxle = cyl(0.055, 0.055, 0.96, MAT.darkSteel, 0, 0.27, 0.92, 14);
  rearAxle.rotation.z = Math.PI / 2;
  group.add(rearAxle);
  group.add(rbox(0.26, 0.24, 0.28, MAT.darkSteel, 0, 0.3, 0.92, 0.05));

  // propane tank behind the seat: straps, valve, hose to the engine
  const tank = cyl(0.17, 0.17, 0.74, MAT.chrome, 0, 1.24, 0.82, 24);
  tank.rotation.z = Math.PI / 2;
  group.add(tank);
  for (const s of [-1, 1]) {
    const capEnd = ball(0.17, MAT.chrome, s * 0.37, 1.24, 0.82, 0.45, 1, 1);
    group.add(capEnd);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.018, 8, 24), MAT.darkSteel);
    strap.position.set(s * 0.22, 1.24, 0.82);
    strap.rotation.y = Math.PI / 2;
    group.add(strap);
  }
  group.add(cyl(0.045, 0.045, 0.09, MAT.steel, 0.3, 1.43, 0.82, 12));
  const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 18), MAT.redLamp);
  valveWheel.position.set(0.3, 1.5, 0.82);
  valveWheel.rotation.x = Math.PI / 2;
  group.add(valveWheel);
  group.add(hose([[0.3, 1.4, 0.82], [0.42, 1.18, 0.7], [0.4, 0.92, 0.55]], 0.02, MAT.rubber));
  // exhaust stack with muffler + rain cap, clear of the guard post
  group.add(cyl(0.055, 0.06, 0.34, MAT.darkSteel, -0.4, 1.02, 0.68, 14));
  group.add(cyl(0.032, 0.032, 0.62, MAT.steel, -0.4, 1.42, 0.68, 12));
  const rainCap = cyl(0.005, 0.055, 0.07, MAT.darkSteel, -0.4, 1.78, 0.68, 14);
  group.add(rainCap);

  // ---- seat: wide cushion for Noah, contoured back, belt + buckle
  group.add(rbox(0.5, 0.34, 0.46, MAT.darkSteel, 0, 0.78, 0.36, 0.04)); // pedestal
  group.add(rbox(0.66, 0.13, 0.56, MAT.seatVinyl, 0, 1.0, 0.34, 0.062));
  const seatBack = rbox(0.66, 0.62, 0.13, MAT.seatVinyl, 0, 1.36, 0.64, 0.062);
  seatBack.rotation.x = 0.1;
  group.add(seatBack);
  for (const s of [-1, 1]) {
    group.add(rbox(0.09, 0.5, 0.16, MAT.seatVinyl, s * 0.3, 1.34, 0.6, 0.045));
  }
  group.add(box(0.6, 0.025, 0.02, MAT.darkSteel, 0, 1.14, 0.565)); // stitch line
  const beltMat = mat(0xff6200, 0.85);
  const belt = box(0.07, 0.018, 0.62, beltMat, 0.04, 1.085, 0.34);
  belt.rotation.y = 0.42;
  group.add(belt);
  group.add(rbox(0.09, 0.04, 0.12, MAT.darkSteel, -0.16, 1.09, 0.2, 0.015)); // buckle
  group.add(rbox(0.12, 0.2, 0.16, MAT.blackPlastic, 0.38, 1.02, 0.58, 0.03)); // retractor
  // armrest on the right, level with the lever console
  group.add(box(0.05, 0.22, 0.05, MAT.darkSteel, 0.42, 1.12, 0.52));
  group.add(rbox(0.1, 0.045, 0.42, MAT.seatVinyl, 0.42, 1.25, 0.38, 0.02));

  // ---- steering column + wheel, centred; spokes + hub + spinner knob
  const column = rodBetween(
    new THREE.Vector3(0, 0.98, -0.42), new THREE.Vector3(0, 1.4, -0.17),
    0.038, MAT.darkSteel, 0.032,
  );
  group.add(column);
  const steerWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.027, 12, 36), MAT.blackPlastic,
  );
  steerWheel.position.set(0, 1.42, -0.16);
  steerWheel.rotation.x = Math.PI / 2 - 0.55;
  steerWheel.castShadow = true;
  group.add(steerWheel);
  const wheelHub = cyl(0.055, 0.055, 0.07, MAT.darkSteel, 0, 1.42, -0.16, 16);
  wheelHub.rotation.x = 0.55;
  group.add(wheelHub);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const spoke = box(0.035, 0.19, 0.025, MAT.darkSteel,
      Math.cos(a) * 0.1, 1.42 + Math.sin(a) * 0.085, -0.16 - Math.sin(a) * 0.052);
    spoke.rotation.z = a - Math.PI / 2;
    spoke.rotation.x = -0.55;
    group.add(spoke);
  }
  group.add(ball(0.035, MAT.blackPlastic, 0.17, 1.5, -0.21)); // spinner knob
  // dash with gauge cluster screen, buttons, warning lamps
  group.add(rbox(0.62, 0.18, 0.26, MAT.blackPlastic, 0, 1.22, -0.52, 0.04));
  const dashTex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = "#0a1410";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#37e08b";
    g.lineWidth = 5;
    g.beginPath(); g.arc(58, 66, 40, Math.PI * 0.8, Math.PI * 2.1); g.stroke();
    g.beginPath(); g.arc(150, 66, 40, Math.PI * 0.8, Math.PI * 2.1); g.stroke();
    g.strokeStyle = "#ffb020";
    g.beginPath(); g.moveTo(58, 66); g.lineTo(84, 40); g.stroke();
    g.beginPath(); g.moveTo(150, 66); g.lineTo(128, 38); g.stroke();
    g.fillStyle = "#37e08b";
    g.font = "800 25px monospace";
    g.fillText("8.0", 196, 58);
    g.font = "700 17px monospace";
    g.fillText("MPH", 198, 82);
    g.fillStyle = "#ff6200";
    g.fillRect(196, 94, 44, 10);
  });
  const dashScreen = box(0.34, 0.15, 0.02, new THREE.MeshStandardMaterial({
    map: dashTex, emissive: 0xffffff, emissiveMap: dashTex, emissiveIntensity: 0.55,
    roughness: 0.35,
  }), -0.08, 1.26, -0.4);
  dashScreen.rotation.x = -0.42;
  group.add(dashScreen);
  for (let i = 0; i < 3; i++) {
    group.add(cyl(0.018, 0.018, 0.02,
      [MAT.redLamp, MAT.amberBeacon, MAT.greenLamp][i] as THREE.Material,
      0.16 + i * 0.07, 1.3, -0.41, 10));
  }
  // hydraulic lever console on the right cowl, levers in a straight row
  group.add(rbox(0.3, 0.12, 0.34, MAT.blackPlastic, 0.42, 1.12, -0.42, 0.03));
  for (let i = 0; i < 3; i++) {
    const lx = 0.33 + i * 0.09;
    group.add(rodBetween(
      new THREE.Vector3(lx, 1.16, -0.4), new THREE.Vector3(lx, 1.42, -0.47),
      0.013, MAT.chrome,
    ));
    group.add(ball(0.032, MAT.blackPlastic, lx, 1.44, -0.475));
    group.add(cyl(0.028, 0.034, 0.05, MAT.rubber, lx, 1.17, -0.4, 12)); // boot
  }
  // pedals on the floorboard, aligned under the operator's boots
  group.add(rbox(0.72, 0.04, 0.5, MAT.darkSteel, 0, 0.52, -0.42, 0.015));
  for (const [px, pw] of [[-0.2, 0.16], [0.02, 0.2], [0.24, 0.13]] as const) {
    const pedal = rbox(pw, 0.025, 0.24, MAT.rubber, px, 0.6, -0.46, 0.01);
    pedal.rotation.x = -0.5;
    group.add(pedal);
    group.add(rodBetween(
      new THREE.Vector3(px, 0.54, -0.36), new THREE.Vector3(px, 0.62, -0.44),
      0.016, MAT.steel,
    ));
  }
  // parking brake lever left of the seat
  group.add(rodBetween(
    new THREE.Vector3(-0.42, 0.92, 0.18), new THREE.Vector3(-0.44, 1.18, 0.3),
    0.016, MAT.steel,
  ));
  group.add(ball(0.032, MAT.redLamp, -0.44, 1.2, 0.31));

  // ---- overhead guard: four plumb posts, square top frame
  for (const sx of [-1, 1]) {
    for (const zz of [-0.64, 0.74]) {
      group.add(rbox(0.075, 1.3, 0.075, MAT.darkSteel, sx * 0.5, 1.62, zz, 0.032));
      group.add(box(0.13, 0.05, 0.13, MAT.darkSteel, sx * 0.5, 0.99, zz)); // foot plate
    }
    group.add(rbox(0.075, 0.07, 1.46, MAT.darkSteel, sx * 0.5, 2.29, 0.05, 0.032));
  }
  for (const zz of [-0.64, -0.37, -0.1, 0.17, 0.44, 0.74]) {
    group.add(rbox(1.075, 0.055, 0.075, MAT.darkSteel, 0, 2.29, zz, 0.026));
  }
  // beacon on a centred mount plate, work lights bracketed to front posts,
  // mirrors on arms, rear lights flush in the counterweight panel
  group.add(box(0.16, 0.03, 0.16, MAT.darkSteel, -0.42, 2.34, 0.66));
  const beacon = cyl(0.055, 0.07, 0.14, MAT.amberBeacon, -0.42, 2.43, 0.66, 16);
  group.add(beacon);
  group.add(cyl(0.075, 0.08, 0.035, MAT.blackPlastic, -0.42, 2.37, 0.66, 16));
  const beaconLight = new THREE.PointLight(0xff9500, 0, 9, 1.6);
  beaconLight.position.set(-0.42, 2.56, 0.66);
  group.add(beaconLight);
  const mirrors: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    group.add(box(0.16, 0.04, 0.04, MAT.darkSteel, s * 0.44, 2.12, -0.64)); // bracket
    group.add(rbox(0.15, 0.12, 0.12, MAT.darkSteel, s * 0.4, 2.06, -0.69, 0.02));
    group.add(box(0.12, 0.09, 0.02, MAT.headlamp, s * 0.4, 2.06, -0.755));
    // lamp shield (David: block the light shining backwards):
    // hood over the lens + side cheeks, so the emissive lens is
    // only visible from in front of the truck, never from the
    // operator's seat or the rear chase camera
    const hood = box(0.17, 0.02, 0.17, MAT.darkSteel, s * 0.4, 2.135, -0.76);
    hood.rotation.x = 0.18;
    group.add(hood);
    for (const cs of [-1, 1]) {
      group.add(box(0.018, 0.13, 0.15, MAT.darkSteel,
        s * 0.4 + cs * 0.082, 2.06, -0.76));
    }
    group.add(box(0.17, 0.018, 0.13, MAT.darkSteel, s * 0.4, 1.99, -0.75));
    group.add(rodBetween(
      new THREE.Vector3(s * 0.5, 1.95, -0.64), new THREE.Vector3(s * 0.66, 1.92, -0.7),
      0.014, MAT.darkSteel,
    ));
    const mirror = rbox(0.04, 0.2, 0.13, MAT.blackPlastic, s * 0.68, 1.9, -0.7, 0.015);
    group.add(mirror);
    // live mirror glass: plane facing the operator (normal toward
    // cab centre), kept out of the static merge so the engine can
    // swap in the rear render-target texture
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.105, 0.175),
      MAT.mirror.clone(),
    );
    glass.position.set(s * 0.655, 1.9, -0.7);
    glass.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    glass.userData.side = s;
    glass.userData.fov = 62;
    group.add(glass);
    mirrors.push(glass);
    group.add(rbox(0.17, 0.13, 0.05, MAT.darkSteel, s * 0.36, 0.82, 1.42, 0.02));
    group.add(box(0.13, 0.09, 0.02, MAT.redLamp, s * 0.36, 0.82, 1.45));
  }

  // ---- decals: capacity data plate, unit number, brand, warnings
  const plateTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#f4f1e8";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#141414";
    g.textAlign = "center";
    g.font = "800 40px Arial";
    g.fillText("CAPACITY", w / 2, 48);
    g.font = "900 62px Arial";
    g.fillText("5,000 LB", w / 2, 118);
    g.font = "700 32px Arial";
    g.fillText("@ 24 in LOAD CENTER", w / 2, 166);
    g.font = "700 28px Arial";
    g.fillText(`UNIT ${unitNo} · LPG`, w / 2, 208);
    g.fillStyle = "#c0272d";
    g.font = "900 25px Arial";
    g.fillText("NO RIDERS", w / 2, 240);
    g.strokeStyle = "#141414";
    g.lineWidth = 8;
    g.strokeRect(6, 6, w - 12, h - 12);
  });
  const brandTex = canvasTex(512, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#ffffff";
    g.font = "900 74px Arial";
    g.textAlign = "center";
    g.fillText(`FREIGHTLINE ${unitNo}`, w / 2, 88);
  });
  for (const s of [-1, 1]) {
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.32),
      new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.55 }),
    );
    plate.position.set(s * 0.557, 0.56, 0.86);
    plate.rotation.y = s * Math.PI / 2;
    group.add(plate);
    const brand = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.195),
      new THREE.MeshStandardMaterial({ map: brandTex, transparent: true, roughness: 0.55 }),
    );
    brand.position.set(s * 0.557, 0.8, -0.05);
    brand.rotation.y = s * Math.PI / 2;
    group.add(brand);
    const warn = box(0.015, 0.09, 0.5, hazard, s * 0.557, 0.34, -0.42);
    group.add(warn);
  }

  // ---- wheels: front drive pair + rear steer pair on kingpin pivots
  const frontWheels: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const w = wheel(0.36, 0.27);
    w.position.set(s * 0.57, 0.36, -0.54); // outboard, proud of body
    group.add(w);
    frontWheels.push(w);
  }
  const rearWheels: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.53, 0.27, 0.92);
    const w = wheel(0.27, 0.2);
    pivot.add(w);
    const kingpin = cyl(0.035, 0.035, 0.34, MAT.steel, 0, 0.3, 0, 12);
    pivot.add(kingpin);
    pivot.add(box(0.16, 0.05, 0.2, MAT.darkSteel, 0, 0.16, 0));
    group.add(pivot);
    rearWheels.push(pivot);
  }

  // ---- mast assembly: vertical, centred, tilts about the front axle line
  const mast = new THREE.Group();
  mast.position.set(0, 0.34, -0.98);
  group.add(mast);
  for (const s of [-1, 1]) {
    // outer C-channel rail + inner rail nested square inside it
    mast.add(rbox(0.12, 2.92, 0.14, MAT.darkSteel, s * 0.46, 1.46, 0, 0.03));
    mast.add(box(0.035, 2.92, 0.05, MAT.darkSteel, s * 0.385, 1.46, -0.055));
    mast.add(rbox(0.09, 2.72, 0.1, MAT.steel, s * 0.355, 1.52, -0.035, 0.025));
    mast.add(box(0.03, 2.72, 0.04, MAT.steel, s * 0.3, 1.52, -0.085));
    // mast rollers top and bottom of the inner rail
    for (const ry of [0.32, 2.72]) {
      const roller = cyl(0.055, 0.055, 0.05, MAT.blackPlastic, s * 0.4, ry, -0.02, 16);
      roller.rotation.z = Math.PI / 2;
      mast.add(roller);
    }
    // side lift cylinders + chrome rods, plumb with the rails
    mast.add(cyl(0.062, 0.068, 0.95, MAT.darkSteel, s * 0.26, 0.55, 0.07, 16));
    mast.add(cyl(0.04, 0.04, 1.65, MAT.chrome, s * 0.26, 1.75, 0.07, 14));
    mast.add(cyl(0.075, 0.075, 0.09, MAT.steel, s * 0.26, 1.05, 0.07, 16)); // gland nut
  }
  mast.add(rbox(1.04, 0.15, 0.13, MAT.darkSteel, 0, 2.94, 0, 0.04)); // top crossbar
  mast.add(rbox(1.04, 0.17, 0.13, MAT.darkSteel, 0, 0.1, 0, 0.04)); // bottom crossbar
  mast.add(box(0.72, 0.1, 0.08, MAT.darkSteel, 0, 2.6, 0.05)); // cylinder tie bar
  // centre free-lift cylinder
  mast.add(cyl(0.07, 0.076, 1.25, MAT.darkSteel, 0, 0.72, 0.08, 18));
  mast.add(cyl(0.045, 0.045, 1.5, MAT.chrome, 0, 1.95, 0.08, 14));
  // lift chains over sprockets, link texture, dead vertical
  const chainTex = canvasTex(32, 128, (g, w, h) => {
    g.fillStyle = "#1c1d20";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#9aa1a8";
    g.lineWidth = 3;
    for (let y = 4; y < h; y += 16) {
      g.strokeRect(6, y, w - 12, 11);
    }
  }, [1, 14]);
  const chainMat = new THREE.MeshStandardMaterial({
    map: chainTex, roughness: 0.45, metalness: 0.8,
  });
  for (const s of [-1, 1]) {
    mast.add(box(0.04, 2.62, 0.018, chainMat, s * 0.19, 1.58, -0.078));
    const sprocket = cyl(0.07, 0.07, 0.045, MAT.steel, s * 0.19, 2.88, -0.05, 18);
    sprocket.rotation.z = Math.PI / 2;
    mast.add(sprocket);
    mast.add(box(0.05, 0.16, 0.04, MAT.darkSteel, s * 0.19, 0.24, -0.078)); // anchor
  }
  // hydraulic hoses routed up the mast side, clipped square
  mast.add(hose(
    [[0.52, 0.15, 0.1], [0.55, 1.1, 0.12], [0.54, 2.2, 0.1], [0.44, 2.86, 0.05]],
    0.021, MAT.rubber,
  ));
  mast.add(hose(
    [[0.48, 0.15, 0.14], [0.5, 1.2, 0.16], [0.49, 2.3, 0.13], [0.38, 2.86, 0.08]],
    0.016, mat(0x2e4057, 0.8),
  ));
  for (const hy of [0.7, 1.6, 2.5]) {
    mast.add(box(0.05, 0.06, 0.12, MAT.darkSteel, 0.525, hy, 0.11));
  }
  // tilt rams: barrel low on the frame, rod up to the mast — correct slant,
  // pinned at both ends
  for (const s of [-1, 1]) {
    const base = new THREE.Vector3(s * 0.54, 0.44, -0.5);
    const mid = new THREE.Vector3(s * 0.54, 0.78, -0.76);
    const top = new THREE.Vector3(s * 0.54, 1.12, -0.95);
    group.add(rodBetween(base, mid, 0.052, paint, 0.048));
    group.add(rodBetween(mid, top, 0.033, MAT.chrome));
    for (const p of [base, top]) {
      const pin = cyl(0.032, 0.032, 0.13, MAT.steel, p.x, p.y, p.z, 12);
      pin.rotation.z = Math.PI / 2;
      group.add(pin);
    }
    group.add(box(0.06, 0.2, 0.12, MAT.darkSteel, s * 0.54, 0.4, -0.48));
  }

  // ---- carriage + load backrest + forks, all square to the mast
  const carriage = new THREE.Group();
  // local y is set from fork height each frame; -0.34 = blades on the floor
  carriage.position.set(0, -0.34, -0.115);
  mast.add(carriage);
  carriage.add(rbox(1.0, 0.11, 0.05, MAT.steel, 0, 0.58, 0, 0.024)); // top carriage bar
  carriage.add(rbox(1.0, 0.11, 0.05, MAT.steel, 0, 0.1, 0, 0.024)); // bottom carriage bar
  // NO solid backplate between the bars (David: "theres this
  // backplate we cant see around") — a real ITA carriage is open
  // between its two bars, so the operator sees straight through
  // to the forks/freight at any fork height, in every camera.
  for (const s of [-1, 1]) {
    for (const ry of [0.1, 0.58]) {
      const roller = cyl(0.05, 0.05, 0.045, MAT.blackPlastic, s * 0.44, ry, 0.055, 16);
      roller.rotation.z = Math.PI / 2;
      carriage.add(roller);
    }
  }
  const loadBackrest = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    loadBackrest.add(rodBetween(
      new THREE.Vector3(-0.45 + i * 0.15, 0.6, 0.035),
      new THREE.Vector3(-0.45 + i * 0.15, 1.52, 0.035),
      0.024, MAT.darkSteel));
  }
  for (const ry of [0.64, 1.06, 1.48]) {
    loadBackrest.add(rodBetween(
      new THREE.Vector3(-0.5, ry, 0.035),
      new THREE.Vector3(0.5, ry, 0.035),
      0.026, MAT.darkSteel));
  }
  carriage.add(loadBackrest);
  // forks: extruded L profile. The extrusion runs +X from the position, so
  // offset by half the blade width to centre each blade exactly at ±0.27 —
  // parallel, level, evenly spaced, heels flush with the carriage face.
  // FLAT forks (David): uniform-thickness blade, top surface dead
  // flat from heel to tip — no tapered wedge.
  const forkShape = new THREE.Shape();
  forkShape.moveTo(0, 0);
  forkShape.lineTo(1.12, 0);
  forkShape.lineTo(1.12, 0.045);
  forkShape.lineTo(0.1, 0.045);
  forkShape.lineTo(0.1, 0.64);
  forkShape.lineTo(0, 0.64);
  forkShape.closePath();
  const forkGeo = new THREE.ExtrudeGeometry(forkShape, {
    depth: 0.125, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004,
    bevelSegments: 1,
  });
  const forkMat = new THREE.MeshStandardMaterial({
    color: 0x565d66, roughness: 0.38, metalness: 0.9,
  });
  const forkGroups: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    // each fork is its own group so the pair can slide apart/together
    // on the carriage bars (fork spread / fork positioner)
    const fg = new THREE.Group();
    fg.position.set(s * 0.27, 0, 0);
    const fork = new THREE.Mesh(forkGeo, forkMat);
    fork.rotation.y = Math.PI / 2; // blade extends toward -Z
    fork.position.set(-0.0625, 0, -0.03);
    fork.castShadow = true;
    fork.receiveShadow = true;
    fg.add(fork);
    // top hook over the carriage bar + position lock pin
    fg.add(box(0.125, 0.07, 0.09, forkMat, 0, 0.66, -0.005));
    fg.add(cyl(0.016, 0.016, 0.16, MAT.chrome, 0, 0.7, -0.005, 10));
    // hi-vis fork tip cap: the tip must read against floor/skid;
    // flush with the flat blade top so nothing bumps above it
    const tipCap = box(0.13, 0.045, 0.24,
      new THREE.MeshStandardMaterial({
        color: 0xffd21f, roughness: 0.4,
        emissive: 0x8a6a00, emissiveIntensity: 0.55,
      }), 0, 0.0225, -1.04);
    fg.add(tipCap);
    carriage.add(fg);
    forkGroups.push(fg);
  }

  // ---- modeling swarm: hardware pass (bolts, welds, gussets,
  // seams, grease points) — the small stuff that makes a truck
  // read as assembled steel instead of moulded plastic. All of it
  // merges with the static body below; skipped in lowDetail.
  if (!lowDetail) {
    for (const s of [-1, 1]) {
      // side-cover bolt rows top + bottom, access-door screws
      group.add(boltRow([s * 0.558, 0.72, -0.28], [s * 0.558, 0.72, 0.84], 6, 0.013));
      group.add(boltRow([s * 0.558, 0.32, -0.28], [s * 0.558, 0.32, 0.84], 6, 0.013));
      // overhead-guard foot bolts + triangular gussets post->frame
      for (const zz of [-0.62, 0.72]) {
        group.add(boltRow(
          [s * 0.5, 1.02, zz - 0.045], [s * 0.5, 1.02, zz + 0.045], 2, 0.014));
        const gusset = box(0.02, 0.3, 0.3, MAT.darkSteel,
          s * 0.5, 1.14, zz + (zz < 0 ? 0.13 : -0.13));
        gusset.rotation.x = zz < 0 ? -0.6 : 0.6;
        group.add(gusset);
        group.add(weldBead(
          [s * 0.462, 1.0, zz - 0.05], [s * 0.462, 1.0, zz + 0.05], 0.011));
      }
      // mast rail base welds + tilt-ram bracket bolts
      group.add(weldBead([s * 0.44, 0.16, -0.86], [s * 0.44, 0.16, -0.7], 0.013));
      group.add(boltRow([s * 0.575, 0.32, -0.48], [s * 0.575, 0.48, -0.48], 2, 0.013));
      // grease nipples on the steer kingpins + lift-cylinder gland
      group.add(cyl(0.008, 0.011, 0.035, MAT.chrome, s * 0.5, 0.52, 0.92, 8));
      // counterweight side seam + rear panel screws
      group.add(box(0.015, 0.02, 0.5, MAT.darkSteel, s * 0.525, 0.86, 1.12));
      group.add(rivetLine([s * 0.4, 0.98, 1.435], [s * 0.4, 0.34, 1.435], 4, 0.01));
      // fender edge bolts
      group.add(boltRow([s * 0.72, 0.78, -0.82], [s * 0.72, 0.78, -0.26], 4, 0.011));
      // hydraulic hose clamps up the guard post
      for (const cy of [1.2, 1.55, 1.9]) {
        const clamp = new THREE.Mesh(
          new THREE.TorusGeometry(0.052, 0.009, 6, 16), MAT.steel);
        clamp.position.set(s * 0.5, cy, -0.62);
        clamp.rotation.x = Math.PI / 2;
        group.add(clamp);
      }
    }
    // dash cowl seam + gauge bezel screws, seat rail bolts
    group.add(box(0.9, 0.015, 0.02, MAT.darkSteel, 0, 1.1, -0.74));
    group.add(boltRow([-0.24, 0.62, 0.16], [-0.24, 0.62, 0.52], 3, 0.012));
    group.add(boltRow([0.24, 0.62, 0.16], [0.24, 0.62, 0.52], 3, 0.012));
    // tow-pin cotter + safety chain loop on the counterweight
    const cotter = new THREE.Mesh(
      new THREE.TorusGeometry(0.035, 0.008, 6, 14), MAT.chrome);
    cotter.position.set(0.05, 0.42, 1.5);
    cotter.rotation.y = Math.PI / 2;
    group.add(cotter);
  }

  const operator = buildOperator(operatorLook);
  operator.position.set(0, 1.08, 0.34);
  group.add(operator);

  // performance: merge static detail into one mesh per material,
  // keeping mast/carriage/wheels/steering/operator animated
  mergeStaticMeshes(carriage, new Set(forkGroups));
  mergeStaticMeshes(mast, new Set([carriage]));
  mergeStaticMeshes(operator);
  for (const w of frontWheels) mergeStaticMeshes(w);
  for (const w of rearWheels) mergeStaticMeshes(w);
  // cupholder on the right cowl by the seat + Bryant's Bud Light
  const cupCan = new THREE.Group();
  cupCan.position.set(0.44, 1.06, 0.18);
  const cupRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.052, 0.012, 8, 24), MAT.blackPlastic);
  cupRing.rotation.x = Math.PI / 2;
  cupCan.add(cupRing);
  const cupBase = cyl(0.05, 0.042, 0.03, MAT.blackPlastic, 0, -0.055, 0, 20);
  cupCan.add(cupBase);
  const can = new THREE.Group();
  can.position.y = 0.045;
  const canBody = cyl(0.033, 0.033, 0.122,
    new THREE.MeshStandardMaterial({ color: 0x1450b4, roughness: 0.35, metalness: 0.55 }),
    0, 0, 0, 20);
  can.add(canBody);
  const canBand = cyl(0.034, 0.034, 0.05, MAT.whitePaint, 0, 0.005, 0, 20);
  can.add(canBand);
  can.add(cyl(0.03, 0.033, 0.012, MAT.chrome, 0, 0.066, 0, 20));
  cupCan.add(can);
  cupCan.visible = false; // shown when Bryant is driving
  group.add(cupCan);
  mergeStaticMeshes(group, new Set<THREE.Object3D>([
    mast, operator, steerWheel, beacon, cupCan, ...frontWheels, ...rearWheels,
    ...mirrors,
  ]));
  // work-light beams from the guard-post lamps + a soft contact
  // shadow under the truck (added after merging so they stay
  // transparent and unmerged)
  const headlightFx: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const beam = headlightCone(3.4, 0.55, 0.02);
    beam.position.set(s * 0.4, 2.06, -0.78);
    beam.userData.baseOpacity = 0.02;
    group.add(beam);
    headlightFx.push(beam);
    const halo = glowSprite(0.2, 0xffe2ae, 0.22);
    halo.position.set(s * 0.4, 2.06, -0.8);
    halo.userData.baseOpacity = 0.22;
    group.add(halo);
    headlightFx.push(halo);
  }
  const truckShadow = contactShadow(2.1, 3.6, 0.36);
  truckShadow.position.z = 0.15;
  group.add(truckShadow);

  return {
    group, mast, carriage, frontWheels, rearWheels,
    steerWheel, beacon, beaconLight, operator, loadBackrest, forkGroups, cupCan,
    headlightFx, mirrors,
  };
}

// ---------------------------------------------------------- lift colours
/** Public lift paint choices (menu picker). Index is what syncs in
 *  co-op rooms; keep the order stable. */
export const LIFT_COLORS: Array<{ name: string; hex: number; css: string }> = [
  { name: "Freight Orange", hex: 0xe85d04, css: "#e85d04" },
  { name: "Royal Purple", hex: 0x4d148c, css: "#4d148c" },
  { name: "Dock White", hex: 0xe9e7e2, css: "#e9e7e2" },
  { name: "Hi-Vis Yellow", hex: 0xf2a007, css: "#f2a007" },
  { name: "Signal Red", hex: 0xc0272d, css: "#c0272d" },
  { name: "Yard Blue", hex: 0x1f5fa8, css: "#1f5fa8" },
  { name: "Safety Green", hex: 0x1e9e57, css: "#1e9e57" },
  { name: "Midnight Black", hex: 0x1c1e24, css: "#1c1e24" },
  { name: "Bubblegum Pink", hex: 0xff5fa2, css: "#ff5fa2" },
  { name: "Lagoon Teal", hex: 0x0e9594, css: "#0e9594" },
];
/** The admin troll lift. Never in the public picker — the App only
 *  offers it to the Space owner / code holder (David). */
export const FANCY_LIFT = 99;

export interface FancyTrim {
  group: THREE.Group;
  /** trim parented elsewhere (mast strips, wheel rings) — toggle
   *  visible together with group */
  extras: THREE.Object3D[];
  /** neon materials the engine hue-cycles */
  neon: THREE.MeshStandardMaterial[];
  /** exhaust flame cones, scaled by throttle/boost */
  flames: THREE.Mesh[];
  crown: THREE.Group;
  underglow: THREE.PointLight;
}

/** Dress a plain truck up as the admin troll lift: carbon spoiler,
 *  neon underglow + side skirts + mast strips, roof light bar, gold
 *  crown on the guard, twin exhaust flames, glowing wheel rings.
 *  Pure dressing — speed/drift/trails live in the engine. Built
 *  once per rig and toggled visible, so switching back to a normal
 *  colour is instant. */
export function buildFancyTrim(rig: ForkliftRig): FancyTrim {
  const group = new THREE.Group();
  const neonMat = (color: number) => new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 2.4,
    roughness: 0.3, metalness: 0.1,
  });
  const neonA = neonMat(0xff2fd6); // magenta
  const neonB = neonMat(0x22d3ee); // cyan
  const carbon = new THREE.MeshStandardMaterial({
    color: 0x101216, roughness: 0.32, metalness: 0.65,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xf5c518, roughness: 0.22, metalness: 0.95,
    emissive: 0x6a4d00, emissiveIntensity: 0.35,
  });

  // ---- rear spoiler on the counterweight: two uprights + wing
  for (const s of [-1, 1]) {
    const up = box(0.05, 0.42, 0.16, carbon, s * 0.42, 1.28, 1.3);
    up.rotation.x = 0.18;
    group.add(up);
    group.add(box(0.02, 0.3, 0.34, carbon, s * 0.72, 1.56, 1.38)); // end plate
  }
  const wing = rbox(1.46, 0.045, 0.36, carbon, 0, 1.56, 1.38, 0.02);
  wing.rotation.x = 0.22;
  group.add(wing);
  const wingLip = box(1.46, 0.03, 0.03, neonA, 0, 1.6, 1.55);
  wingLip.rotation.x = 0.22;
  group.add(wingLip);

  // ---- neon side skirts + front splitter + underglow pool
  for (const s of [-1, 1]) {
    group.add(box(0.03, 0.07, 1.9, neonB, s * 0.56, 0.16, 0.1));
    group.add(box(0.03, 0.05, 0.7, neonA, s * 0.56, 0.88, -0.35));
  }
  group.add(box(1.06, 0.06, 0.22, carbon, 0, 0.14, -0.86)); // splitter
  group.add(box(1.06, 0.025, 0.03, neonA, 0, 0.18, -0.97));
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 3.9),
    new THREE.MeshBasicMaterial({
      color: 0xff2fd6, transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.03, 0.15);
  pool.renderOrder = 2;
  group.add(pool);
  const underglow = new THREE.PointLight(0xff2fd6, 14, 6.5, 1.8);
  underglow.position.set(0, 0.35, 0.15);
  group.add(underglow);

  // ---- roof light bar across the overhead guard front
  group.add(rbox(1.06, 0.09, 0.09, carbon, 0, 2.42, -0.66, 0.03));
  for (let i = 0; i < 5; i++) {
    const pod = cyl(0.045, 0.045, 0.05, i % 2 ? neonB : neonA,
      -0.4 + i * 0.2, 2.42, -0.72, 14);
    pod.rotation.x = Math.PI / 2;
    group.add(pod);
    const halo = glowSprite(0.42, i % 2 ? 0x22d3ee : 0xff2fd6, 0.5);
    halo.position.set(-0.4 + i * 0.2, 2.42, -0.78);
    group.add(halo);
  }

  // ---- gold crown perched on the guard (troll royalty)
  const crown = new THREE.Group();
  const band = cyl(0.21, 0.23, 0.13, gold, 0, 0, 0, 20);
  crown.add(band);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = cyl(0.001, 0.055, 0.2, gold,
      Math.cos(a) * 0.19, 0.15, Math.sin(a) * 0.19, 8);
    crown.add(spike);
    crown.add(ball(0.032, i % 2 ? neonA : neonB,
      Math.cos(a) * 0.19, 0.27, Math.sin(a) * 0.19));
  }
  crown.position.set(0.28, 2.48, 0.55);
  crown.rotation.z = 0.12;
  group.add(crown);

  // ---- twin exhaust stacks with boost flames out the back
  const flames: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const stack = cyl(0.045, 0.055, 0.5, MAT.chrome, s * 0.34, 0.52, 1.42, 14);
    stack.rotation.x = Math.PI / 2 - 0.25;
    group.add(stack);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.62, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38b6ff, transparent: true, opacity: 0.75,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide, fog: false,
      }),
    );
    flame.rotation.x = -Math.PI / 2 - 0.25; // cone tip points +Z, out the back
    flame.position.set(s * 0.34, 0.46, 1.78);
    flame.visible = false;
    group.add(flame);
    flames.push(flame);
  }

  // ---- neon mast strips (ride the tilt with the mast)
  const extras: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const strip = box(0.03, 2.7, 0.03, s < 0 ? neonA : neonB,
      s * 0.535, 1.5, -0.02);
    strip.visible = false;
    rig.mast.add(strip);
    extras.push(strip);
  }
  // ---- glowing wheel rings, spinning with the wheels
  const ring = (r: number, m: THREE.Material, x: number) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.02, 8, 36), m);
    t.rotation.y = Math.PI / 2;
    t.position.x = x;
    return t;
  };
  rig.frontWheels.forEach((w, i) => {
    const r = ring(0.3, i ? neonB : neonA, i ? 0.15 : -0.15);
    r.visible = false;
    w.add(r);
    extras.push(r);
  });
  rig.rearWheels.forEach((pivot, i) => {
    const w = pivot.children[0];
    if (w) {
      const r = ring(0.21, i ? neonA : neonB, i ? 0.12 : -0.12);
      r.visible = false;
      w.add(r);
      extras.push(r);
    }
  });

  group.visible = false;
  rig.group.add(group);
  return { group, extras, neon: [neonA, neonB], flames, crown, underglow };
}


/** Modeling-swarm aircraft hardware: rivet lines along panel
 *  breaks, pitot/static ports, antennas, fuel caps, step handles,
 *  tie-down rings — per airframe, merged with the static body. */
export function aircraftDetail(kind: string): THREE.Group {
  const g = new THREE.Group();
  if (lowDetail) return g;
  const dark = mat(0x1c1f24, 0.5, 0.5);
  if (kind === "quad") {
    for (const sx of [-1, 1]) {
      g.add(rivetLine([sx * 0.16, 0.1, -0.2], [sx * 0.16, 0.1, 0.2], 6, 0.008));
      g.add(boltRow([sx * 0.3, 0.06, -0.3], [sx * 0.3, 0.06, 0.3], 4, 0.009));
      // GPS puck + rear antenna whips
      g.add(cyl(0.045, 0.055, 0.03, dark, sx * 0.08, 0.17, 0.12, 14));
      g.add(rodBetween(new THREE.Vector3(sx * 0.1, 0.05, 0.24),
        new THREE.Vector3(sx * 0.16, -0.16, 0.34), 0.006, dark));
    }
    g.add(rbox(0.2, 0.02, 0.3, dark, 0, 0.145, -0.02, 0.008)); // top plate seam
    return g;
  }
  if (kind === "plane") {
    for (const sx of [-1, 1]) {
      // wing rivet rows + fuel cap + step handle + tie-down ring
      g.add(rivetLine([sx * 0.18, 0.265, -0.16], [sx * 0.9, 0.265, -0.16], 10, 0.007));
      g.add(rivetLine([sx * 0.18, 0.265, 0.06], [sx * 0.9, 0.265, 0.06], 10, 0.007));
      const cap = cyl(0.035, 0.035, 0.012, MAT.chrome, sx * 0.55, 0.268, -0.05, 14);
      g.add(cap);
      g.add(rodBetween(new THREE.Vector3(sx * 0.16, -0.12, 0.28),
        new THREE.Vector3(sx * 0.3, -0.12, 0.28), 0.011, MAT.steel));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 14), MAT.steel);
      ring.position.set(sx * 0.82, 0.2, 0.02);
      g.add(ring);
      // fuselage panel rivets + exhaust stub
      g.add(rivetLine([sx * 0.145, 0.08, -0.3], [sx * 0.145, 0.08, 0.45], 8, 0.006));
    }
    // pitot under the left wing + dorsal antenna + tail tie-down
    g.add(rodBetween(new THREE.Vector3(-0.5, 0.2, -0.14),
      new THREE.Vector3(-0.5, 0.2, -0.34), 0.007, MAT.chrome));
    g.add(rodBetween(new THREE.Vector3(0, 0.24, 0.3),
      new THREE.Vector3(0, 0.42, 0.38), 0.006, dark));
    return g;
  }
  // helicopters (heli / bubble / huey): cabin rivets, door handles,
  // steps, fuel cap, pitot, wire cutters, tie-downs
  const big = kind === "huey" ? 1.35 : kind === "bubble" ? 1.05 : 1;
  const tailZ = kind === "bubble" ? 2.3 : kind === "huey" ? 2.45 : 1.45;
  for (const sx of [-1, 1]) {
    g.add(rivetLine(
      [sx * 0.27 * big, 0.18 * big, -0.42], [sx * 0.27 * big, 0.18 * big, 0.42], 9, 0.008));
    g.add(rivetLine(
      [sx * 0.27 * big, -0.22 * big, -0.42], [sx * 0.27 * big, -0.22 * big, 0.42], 9, 0.008));
    // door handle + hinges
    g.add(box(0.02, 0.025, 0.14, MAT.chrome, sx * 0.285 * big, 0.02, 0.18));
    for (const hy of [0.24, -0.18]) {
      g.add(box(0.025, 0.07, 0.04, dark, sx * 0.28 * big, hy * big, -0.4));
    }
    // cabin step + grab handle
    g.add(rbox(0.16, 0.025, 0.3, dark, sx * 0.36 * big, -0.42 * big, 0.05, 0.01));
    g.add(rodBetween(
      new THREE.Vector3(sx * 0.28 * big, 0.3 * big, 0.34),
      new THREE.Vector3(sx * 0.28 * big, -0.05, 0.34), 0.011, MAT.steel));
    // tail boom rivet line
    g.add(rivetLine(
      [sx * 0.09 * big, 0.16, 0.7], [sx * 0.035, 0.3, tailZ - 0.25], 10, 0.007));
  }
  const fuelCap = cyl(0.05, 0.05, 0.02, MAT.chrome, 0.28 * big, 0.28 * big, 0.3, 16);
  fuelCap.rotation.z = Math.PI / 2;
  g.add(fuelCap);
  // pitot on the nose + roof wire cutter + belly antenna
  g.add(rodBetween(new THREE.Vector3(0.12, 0.05, -0.55 * big),
    new THREE.Vector3(0.12, 0.05, -0.85 * big), 0.008, MAT.chrome));
  const cutter = box(0.02, 0.22, 0.1, dark, 0, 0.62 * big, -0.3);
  cutter.rotation.x = -0.35;
  g.add(cutter);
  g.add(rodBetween(new THREE.Vector3(0, -0.4 * big, 0.25),
    new THREE.Vector3(0, -0.58 * big, 0.32), 0.007, dark));
  return g;
}

// ------------------------------------------------------------------ drone
export interface DroneRig {
  group: THREE.Group;
  props: THREE.Group[]; // spin these
  strobe: THREE.Mesh;
  gimbal: THREE.Group;
}

/** Quadcopter survey drone (David's HOTAS toy): carbon X frame,
 *  four motors with blurred prop discs + real blades, gimbal
 *  camera underneath, nav LEDs (red left / green right / white
 *  strobe rear), landing legs. Origin at body centre, nose -Z. */
export function buildDrone(opts?: { spot?: boolean }): DroneRig {
  const group = new THREE.Group();
  group.scale.setScalar(0.75); // real-RC size (David)
  const carbon = new THREE.MeshStandardMaterial({
    color: 0x171a20, roughness: 0.35, metalness: 0.6,
  });
  carbon.name = "custom-body";
  const accent = new THREE.MeshStandardMaterial({
    color: 0xff6200, roughness: 0.4, metalness: 0.3,
    emissive: 0x431a00, emissiveIntensity: 0.5,
  });
  accent.name = "custom-accent";
  // body: rounded shell + top battery hump + nose sensor bar
  group.add(rbox(0.34, 0.13, 0.46, carbon, 0, 0, 0, 0.05));
  group.add(rbox(0.24, 0.07, 0.3, carbon, 0, 0.09, 0.03, 0.03));
  group.add(box(0.2, 0.02, 0.05, accent, 0, 0.135, -0.1));
  group.add(rbox(0.26, 0.07, 0.06, MAT.blackPlastic, 0, -0.01, -0.25, 0.02));
  for (const sx of [-1, 1]) {
    const eye = ball(0.028, MAT.chrome, sx * 0.07, -0.01, -0.285);
    group.add(eye);
  }
  // DG tail fin so it reads as ours from behind
  const fin = box(0.02, 0.14, 0.12, accent, 0, 0.1, 0.24);
  fin.rotation.x = -0.35;
  group.add(fin);

  const props: THREE.Group[] = [];
  const propDiscMat = new THREE.MeshBasicMaterial({
    color: 0xcfd6de, transparent: true, opacity: 0.16,
    side: THREE.DoubleSide, depthWrite: false,
  });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const mx = sx * 0.34;
      const mz = sz * 0.34;
      // arm out to the motor, angled in plan (X quad)
      const arm = rodBetween(
        new THREE.Vector3(sx * 0.1, 0.02, sz * 0.12),
        new THREE.Vector3(mx, 0.05, mz), 0.028, carbon, 0.024);
      group.add(arm);
      group.add(cyl(0.045, 0.055, 0.07, MAT.darkSteel, mx, 0.07, mz, 14));
      group.add(cyl(0.02, 0.02, 0.05, MAT.chrome, mx, 0.12, mz, 10));
      const prop = new THREE.Group();
      prop.position.set(mx, 0.145, mz);
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(0.21, 28), propDiscMat);
      disc.rotation.x = -Math.PI / 2;
      prop.add(disc);
      for (let b = 0; b < 2; b++) {
        const blade = box(0.4, 0.006, 0.045, MAT.blackPlastic, 0, 0, 0);
        blade.rotation.y = b * Math.PI / 2 + 0.4;
        blade.rotation.z = 0.12;
        prop.add(blade);
      }
      const tipA = box(0.05, 0.008, 0.05, accent, 0.185, 0, 0);
      const tipB = box(0.05, 0.008, 0.05, accent, -0.185, 0, 0);
      prop.add(tipA, tipB);
      group.add(prop);
      props.push(prop);
      // landing leg under each motor
      group.add(rodBetween(
        new THREE.Vector3(mx * 0.82, -0.04, mz * 0.82),
        new THREE.Vector3(mx * 0.9, -0.24, mz * 0.9), 0.016, carbon));
      group.add(ball(0.026, MAT.rubber, mx * 0.9, -0.25, mz * 0.9));
    }
  }
  // nav LEDs: red port / green starboard on the front arms
  const led = (color: number, x: number, z: number) => {
    const m = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 2.6, roughness: 0.3,
    });
    const s = ball(0.032, m, x, 0.02, z);
    group.add(s);
    const halo = glowSprite(0.34, color, 0.55);
    halo.position.set(x, 0.02, z);
    group.add(halo);
    return s;
  };
  led(0xff2222, -0.36, -0.36);
  led(0x22ff66, 0.36, -0.36);
  const strobe = led(0xffffff, 0, 0.27);
  // gimbal camera underneath, lens forward-down
  const gimbal = new THREE.Group();
  gimbal.position.set(0, -0.1, -0.14);
  gimbal.add(ball(0.075, MAT.blackPlastic, 0, 0, 0));
  const lens = cyl(0.04, 0.045, 0.05, MAT.chrome, 0, -0.01, -0.06, 16);
  lens.rotation.x = Math.PI / 2 - 0.5;
  gimbal.add(lens);
  const glass = ball(0.032, new THREE.MeshStandardMaterial({
    color: 0x0a1a2e, roughness: 0.1, metalness: 0.8,
    emissive: 0x113355, emissiveIntensity: 0.7,
  }), 0, -0.03, -0.085);
  gimbal.add(glass);
  group.add(gimbal);
  // downward spotlight pool so it reads at dusk — local drone only:
  // every extra light taxes every material in the scene, so remote
  // teammates' drones skip it (their nav LEDs still read)
  if (opts?.spot !== false) {
    const spot = new THREE.SpotLight(0xfff2d8, 30, 16, 0.6, 0.7, 1.4);
    spot.position.set(0, -0.08, 0);
    spot.target.position.set(0, -6, 0);
    group.add(spot);
    group.add(spot.target);
  }
  // merge the static airframe: ~40 primitives -> a handful of draws
  group.add(aircraftDetail("quad"));
  mergeStaticMeshes(group, new Set<THREE.Object3D>([...props, gimbal]));
  return { group, props, strobe, gimbal };
}

export interface HeliRig {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  strobe: THREE.Mesh;
  /** Cockpit (David: first person through the windshield, sitting
   *  in it): animated controls + pilot. Engine poses these from
   *  the live inputs; pilotBody (torso/head) hides in cockpit view
   *  so it never blocks the lens, limbs stay. */
  cyclic: THREE.Group;
  collectiveLever: THREE.Group;
  pedalL: THREE.Group;
  pedalR: THREE.Group;
  needleSpeed: THREE.Group;
  needleAlt: THREE.Group;
  needleColl: THREE.Group;
  attitude: THREE.Mesh;
  pilotBody: THREE.Group;
  rotorDisc: THREE.MeshBasicMaterial;
  /** Canopy glass — hidden for the local pilot in cockpit view so
   *  the double-layer bubble never hazes the view out. */
  glassParts: THREE.Object3D[];
}

/** RC helicopter (David's second HOTAS toy): glossy canopy pod,
 *  tail boom + fin + tail rotor, skid gear, two-blade main rotor
 *  with a blur disc. Origin at body centre, nose -Z. Scaled 0.8
 *  (David: a bit smaller) — still bigger than the quad, a proper
 *  600-size RC heli. Detail pass: FLIR turret, bench planks,
 *  exhausts/intake, hub + pitch links, wire cutters, antennas,
 *  pitot, door outlines, boom decals, blade markings. */
export function buildHeli(): HeliRig {
  const group = new THREE.Group();
  group.scale.setScalar(0.44); // real-RC size (David): ~700-class
  const shell = new THREE.MeshStandardMaterial({
    color: 0xc0272d, roughness: 0.2, metalness: 0.12,
    emissive: 0x2a0505, emissiveIntensity: 0.4, envMapIntensity: 1.3,
  });
  shell.name = "custom-body";
  const carbon = new THREE.MeshStandardMaterial({
    color: 0x171a20, roughness: 0.35, metalness: 0.6,
  });
  const white = new THREE.MeshStandardMaterial({
    color: 0xf2f0ea, roughness: 0.3, metalness: 0.2,
  });
  white.name = "custom-accent";
  // canopy pod sits aft of the cockpit now: the bubble IS the
  // windshield (real glass you can see the panel/pilot through,
  // and sit behind in first person), shell chin under the panel
  const body = ball(0.34, shell, 0, 0, 0.14, 0.78, 0.82, 1.3);
  group.add(body);
  const bubble = ball(0.27, new THREE.MeshStandardMaterial({
    color: 0x9fd4e8, roughness: 0.04, metalness: 0.1, envMapIntensity: 1.9,
    transparent: true, opacity: 0.08, depthWrite: false,
    side: THREE.DoubleSide,
    emissive: 0x1a3a4a, emissiveIntensity: 0.35,
  }), 0, 0.08, -0.28, 0.8, 0.95, 1.05);
  bubble.castShadow = false;
  group.add(bubble);
  group.add(rbox(0.44, 0.2, 0.42, shell, 0, -0.24, -0.34, 0.06)); // chin
  group.add(rbox(0.56, 0.07, 0.7, white, 0, -0.16, 0.08, 0.03));
  group.add(box(0.1, 0.05, 0.3, carbon, 0, 0.3, 0.05)); // doghouse
  // tail boom + fins + tail rotor
  const boom = rodBetween(
    new THREE.Vector3(0, 0.05, 0.32),
    new THREE.Vector3(0, 0.14, 1.55), 0.055, carbon, 0.032);
  group.add(boom);
  group.add(box(0.34, 0.025, 0.16, shell, 0, 0.1, 1.28)); // stab
  const fin = box(0.025, 0.42, 0.2, shell, 0, 0.22, 1.56);
  fin.rotation.x = 0.15;
  group.add(fin);
  group.add(box(0.025, 0.2, 0.14, white, 0, -0.05, 1.58));
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.06, 0.24, 1.56);
  for (let b = 0; b < 2; b++) {
    const blade = box(0.012, 0.44, 0.05, carbon, 0, 0, 0);
    blade.rotation.x = b * Math.PI / 2;
    tailRotor.add(blade);
  }
  const tailDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.23, 24),
    new THREE.MeshBasicMaterial({
      color: 0xcfd6de, transparent: true, opacity: 0.14,
      side: THREE.DoubleSide, depthWrite: false,
    }));
  tailDisc.rotation.y = Math.PI / 2;
  tailRotor.add(tailDisc);
  group.add(tailRotor);
  // mast + swashplate + main rotor
  group.add(cyl(0.035, 0.035, 0.3, MAT.chrome, 0, 0.42, 0, 12));
  group.add(cyl(0.11, 0.11, 0.035, MAT.darkSteel, 0, 0.4, 0, 18));
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 0.58, 0);
  mainRotor.add(cyl(0.07, 0.07, 0.07, carbon, 0, 0, 0, 14));
  const rotorDisc = new THREE.MeshBasicMaterial({
    color: 0xdfe6ee, transparent: true, opacity: 0.13,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.45, 40), rotorDisc);
  disc.rotation.x = -Math.PI / 2;
  mainRotor.add(disc);
  for (let b = 0; b < 2; b++) {
    const blade = rbox(2.9, 0.015, 0.11, carbon, 0, 0, 0, 0.006);
    blade.rotation.y = b * Math.PI / 2 + 0.3;
    mainRotor.add(blade);
    for (const e of [-1, 1]) {
      const tip = box(0.16, 0.018, 0.11, shell,
        Math.cos(b * Math.PI / 2 + 0.3) * e * 1.38, 0,
        -Math.sin(b * Math.PI / 2 + 0.3) * e * 1.38);
      tip.rotation.y = b * Math.PI / 2 + 0.3;
      mainRotor.add(tip);
      const stripe = box(0.07, 0.019, 0.112, white,
        Math.cos(b * Math.PI / 2 + 0.3) * e * 1.24, 0,
        -Math.sin(b * Math.PI / 2 + 0.3) * e * 1.24);
      stripe.rotation.y = b * Math.PI / 2 + 0.3;
      mainRotor.add(stripe);
    }
  }
  group.add(mainRotor);
  // skid gear
  for (const sx of [-1, 1]) {
    const skid = cyl(0.028, 0.028, 1.05, carbon, sx * 0.3, -0.52, -0.02, 12);
    skid.rotation.x = Math.PI / 2;
    group.add(skid);
    const toe = cyl(0.028, 0.028, 0.3, carbon, sx * 0.3, -0.46, -0.62, 12);
    toe.rotation.x = Math.PI / 2 - 0.6;
    group.add(toe);
    for (const zz of [-0.32, 0.3]) {
      group.add(rodBetween(
        new THREE.Vector3(sx * 0.16, -0.24, zz),
        new THREE.Vector3(sx * 0.3, -0.5, zz), 0.02, carbon));
    }
  }
  // ---- cockpit: panel, controls, pilot (first-person seat) ----
  const cockpit = new THREE.Group();
  group.add(cockpit);
  const darkTrim = mat(0x22262c, 0.85, 0.1);
  const suit = mat(0x4a5238, 0.95);
  const glove = mat(0x8a6f4d, 0.9);
  const skin = mat(0xd9a678, 0.8);
  // windshield frame over the glass: centre post, pillars, roof
  // bar, sills — the frame you look through from the seat
  const frameRod = (a: number[], b: number[], r = 0.011) =>
    cockpit.add(rodBetween(
      new THREE.Vector3(a[0] ?? 0, a[1] ?? 0, a[2] ?? 0),
      new THREE.Vector3(b[0] ?? 0, b[1] ?? 0, b[2] ?? 0), r, carbon));
  frameRod([0, -0.02, -0.54], [0, 0.3, -0.36], 0.01);
  for (const sx of [-1, 1]) {
    frameRod([sx * 0.21, -0.1, -0.48], [sx * 0.2, 0.29, -0.34]);
    frameRod([sx * 0.2, 0.29, -0.34], [sx * 0.22, 0.27, 0.24]);
    frameRod([sx * 0.24, -0.24, -0.42], [sx * 0.24, -0.24, 0.26], 0.024);
    frameRod([sx * 0.22, 0.27, 0.24], [sx * 0.24, -0.24, 0.26]);
  }
  frameRod([-0.2, 0.29, -0.34], [0.2, 0.29, -0.34]);
  // instrument panel: shared backlit gauge faces + live needles
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.2), panelMaterial());
  panel.position.set(0, 0.01, -0.5);
  panel.rotation.x = -0.16;
  panel.castShadow = false;
  cockpit.add(panel);
  cockpit.add(rbox(0.44, 0.24, 0.05, darkTrim, 0, 0, -0.525, 0.02));
  cockpit.add(rbox(0.46, 0.035, 0.15, darkTrim, 0, 0.135, -0.48, 0.015));
  // gauge needle pivots in panel space (u,v -> panel local)
  const needleAt = (col: number, row: number) => {
    const pivot = new THREE.Group();
    const px = (0.18 + col * 0.32 - 0.5) * 0.4;
    const py = (0.5 - (row === 0 ? 0.28 : 0.72)) * 0.2;
    // ride the panel's tilt: offset along its normal (+z local)
    pivot.position.set(
      px, 0.01 + py * Math.cos(0.16) + 0.012, -0.5 + py * Math.sin(0.16));
    pivot.rotation.x = -0.16;
    const n = box(0.006, 0.042, 0.003,
      new THREE.MeshBasicMaterial({ color: 0xffcc33 }), 0, 0.016, 0);
    n.castShadow = false;
    pivot.add(n);
    cockpit.add(pivot);
    return pivot;
  };
  const needleSpeed = needleAt(0, 0);
  const needleAlt = needleAt(1, 0);
  const needleColl = needleAt(0, 1);
  // attitude ball (top-right gauge): sky over ground, rolls with her
  const attitude = new THREE.Mesh(
    new THREE.CircleGeometry(0.042, 24),
    new THREE.MeshBasicMaterial({ map: attitudeTexture() }));
  {
    const px = (0.18 + 2 * 0.32 - 0.5) * 0.4;
    const py = (0.5 - 0.28) * 0.2;
    attitude.position.set(
      px, 0.01 + py * Math.cos(0.16) + 0.01, -0.5 + py * Math.sin(0.16));
    attitude.rotation.x = -0.16;
  }
  cockpit.add(attitude);
  // centre console + seat + harness
  cockpit.add(rbox(0.15, 0.2, 0.42, darkTrim, 0, -0.3, -0.26, 0.03));
  for (let i = 0; i < 4; i++) {
    cockpit.add(box(0.02, 0.012, 0.02,
      mat([0xff5544, 0xffcc33, 0x44dd88, 0x44aaff][i] ?? 0xffffff, 0.5),
      -0.045 + i * 0.03, -0.195, -0.34));
  }
  const seatMat = mat(0x3d4a3a, 0.95);
  cockpit.add(rbox(0.36, 0.08, 0.36, seatMat, 0, -0.28, 0.14, 0.03));
  const seatBack = rbox(0.36, 0.52, 0.08, seatMat, 0, -0.02, 0.32, 0.03);
  seatBack.rotation.x = 0.12;
  cockpit.add(seatBack);
  cockpit.add(rbox(0.2, 0.14, 0.07, seatMat, 0, 0.27, 0.34, 0.03));
  // pilot: torso/head/helmet hide in cockpit view; limbs stay
  const pilotBody = new THREE.Group();
  cockpit.add(pilotBody);
  const torso = rbox(0.31, 0.38, 0.19, suit, 0, 0.0, 0.2, 0.06);
  torso.rotation.x = 0.1;
  pilotBody.add(torso);
  for (const sx of [-1, 1]) {
    const strap = box(0.055, 0.34, 0.012, mat(0x2c3324, 0.9),
      sx * 0.08, 0.02, 0.095);
    strap.rotation.x = 0.1;
    pilotBody.add(strap);
  }
  pilotBody.add(box(0.07, 0.06, 0.02, MAT.chrome, 0, -0.1, 0.09));
  pilotBody.add(ball(0.082, skin, 0, 0.24, 0.17));
  const helmet = ball(0.095, white, 0, 0.265, 0.185, 1, 0.92, 1.05);
  pilotBody.add(helmet);
  pilotBody.add(rbox(0.13, 0.055, 0.03,
    new THREE.MeshStandardMaterial({
      color: 0x14202c, roughness: 0.1, metalness: 0.6,
    }), 0, 0.245, 0.085, 0.01)); // visor
  pilotBody.add(box(0.03, 0.1, 0.16, shell, 0, 0.345, 0.19)); // crest stripe
  // legs: thighs to knees either side of the cyclic, shins to pedals
  for (const sx of [-1, 1]) {
    cockpit.add(rodBetween(
      new THREE.Vector3(sx * 0.11, -0.2, 0.14),
      new THREE.Vector3(sx * 0.15, -0.15, -0.22), 0.058, suit));
    cockpit.add(rodBetween(
      new THREE.Vector3(sx * 0.15, -0.15, -0.22),
      new THREE.Vector3(sx * 0.11, -0.33, -0.42), 0.045, suit));
    // upper arms shoulder -> elbow (forearms ride the controls)
    cockpit.add(rodBetween(
      new THREE.Vector3(sx * 0.17, 0.1, 0.18),
      new THREE.Vector3(sx * 0.24, -0.09, 0.03), 0.048, suit));
  }
  // cyclic: pivot at the floor, stick + grip + right forearm/hand
  const cyclic = new THREE.Group();
  cyclic.position.set(0, -0.32, -0.14);
  cockpit.add(cyclic);
  cyclic.add(rodBetween(
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.23, -0.05),
    0.016, carbon));
  cyclic.add(rbox(0.045, 0.11, 0.055, darkTrim, 0, 0.27, -0.06, 0.015));
  const cyclicHand = buildHand(glove, 1, 0.95, 0.92);
  cyclicHand.position.set(0.01, 0.315, -0.02);
  cyclicHand.rotation.set(-0.5, 0.2, 0.3);
  cyclic.add(cyclicHand);
  cyclic.add(rodBetween(
    new THREE.Vector3(0.24, 0.23, 0.17),
    new THREE.Vector3(0.03, 0.26, -0.04), 0.04, suit));
  // collective: left-side lever, pivot aft, grip + left forearm/hand
  const collectiveLever = new THREE.Group();
  collectiveLever.position.set(-0.24, -0.28, 0.04);
  cockpit.add(collectiveLever);
  collectiveLever.add(rodBetween(
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.15, -0.3),
    0.017, carbon));
  const collGrip = cyl(0.026, 0.026, 0.13, darkTrim, 0, 0.16, -0.33, 10);
  collGrip.rotation.x = Math.PI / 2.4;
  collectiveLever.add(collGrip);
  const collHand = buildHand(glove, -1, 0.95, 0.92);
  collHand.position.set(0, 0.215, -0.29);
  collHand.rotation.set(-0.5, -0.2, -0.3);
  collectiveLever.add(collHand);
  collectiveLever.add(rodBetween(
    new THREE.Vector3(0, 0.19, 0.01),
    new THREE.Vector3(0, 0.16, -0.3), 0.04, suit));
  // pedals with boots on them
  const pedalAt = (sx: number) => {
    const pedal = new THREE.Group();
    pedal.position.set(sx * 0.11, -0.38, -0.44);
    const plate = rbox(0.09, 0.13, 0.02, carbon, 0, 0.05, 0, 0.01);
    plate.rotation.x = -0.5;
    pedal.add(plate);
    const boot = buildBoot(mat(0x1c1a17, 0.9), { scale: 0.62 });
    boot.position.set(0, 0.005, 0.1);
    boot.rotation.x = -0.3;
    pedal.add(boot);
    cockpit.add(pedal);
    return pedal;
  };
  const pedalL = pedalAt(-1);
  const pedalR = pedalAt(1);
  // cockpit tub: floor pan, rear bulkhead, side consoles, overhead
  // switch strip — the seat sits IN something, not in open air
  cockpit.add(rbox(0.5, 0.035, 1.05, darkTrim, 0, -0.42, -0.05, 0.015));
  cockpit.add(rbox(0.5, 0.62, 0.045, mat(0x2e332a, 0.9), 0, -0.08, 0.44, 0.02));
  for (const sx of [-1, 1]) {
    cockpit.add(rbox(0.09, 0.16, 0.62, darkTrim, sx * 0.245, -0.3, -0.08, 0.02));
  }
  const overhead = rbox(0.3, 0.035, 0.2, darkTrim, 0, 0.35, 0.14, 0.012);
  overhead.rotation.x = 0.35;
  cockpit.add(overhead);
  for (let i = 0; i < 5; i++) {
    cockpit.add(box(0.028, 0.014, 0.028,
      mat([0xff5544, 0xffcc33, 0x44dd88, 0x44aaff, 0xff8844][i] ?? 0xffffff, 0.5),
      -0.1 + i * 0.05, 0.332, 0.09));
  }

  // ---- detail pass (David: more detail on the helicopter) ----
  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x2c3138, roughness: 0.42, metalness: 0.65,
  });
  // engine deck: intake screen, exhaust stacks, cooling vents
  group.add(rbox(0.3, 0.09, 0.34, gunmetal, 0, 0.33, 0.16, 0.03));
  for (let i = 0; i < 5; i++) {
    group.add(box(0.24, 0.012, 0.03, carbon, 0, 0.382, 0.05 + i * 0.055));
  }
  for (const sx of [-1, 1]) {
    const stack = cyl(0.045, 0.055, 0.22, gunmetal, sx * 0.17, 0.3, 0.3, 12);
    stack.rotation.x = 0.9;
    stack.rotation.z = sx * 0.35;
    group.add(stack);
    const stackLip = cyl(0.052, 0.052, 0.03, carbon, sx * 0.2, 0.34, 0.39, 12);
    stackLip.rotation.x = 0.9;
    stackLip.rotation.z = sx * 0.35;
    group.add(stackLip);
    // cheek vents + door outline + handle + step
    for (let i = 0; i < 3; i++) {
      group.add(box(0.012, 0.02, 0.16, carbon, sx * 0.265, 0.12 - i * 0.05, 0.22));
    }
    const doorFrame = new THREE.Mesh(
      new THREE.TorusGeometry(0.21, 0.008, 6, 28), carbon);
    doorFrame.position.set(sx * 0.245, -0.02, -0.08);
    doorFrame.rotation.y = Math.PI / 2;
    doorFrame.scale.set(1, 1.15, 1);
    group.add(doorFrame);
    group.add(box(0.02, 0.025, 0.09, MAT.chrome, sx * 0.26, -0.02, 0.08));
    group.add(box(0.16, 0.025, 0.3, gunmetal, sx * 0.34, -0.42, -0.05));
    // bench plank (Little Bird external seats) + support struts
    group.add(rbox(0.2, 0.035, 0.85, mat(0x4a5238, 0.9), sx * 0.42, -0.28, 0.02, 0.012));
    for (const zz of [-0.32, 0.36]) {
      group.add(rodBetween(
        new THREE.Vector3(sx * 0.2, -0.34, zz),
        new THREE.Vector3(sx * 0.5, -0.29, zz), 0.014, gunmetal));
    }
    // ammo can + tie-down rings on the bench
    group.add(rbox(0.13, 0.11, 0.24, mat(0x55603e, 0.8, 0.2), sx * 0.42, -0.205, 0.28, 0.015));
    group.add(box(0.14, 0.02, 0.25, carbon, sx * 0.42, -0.145, 0.28));
  }
  // white cheatline + tail band
  for (const sx of [-1, 1]) {
    const line = box(0.012, 0.07, 0.72, white, sx * 0.255, -0.1, 0.05);
    line.rotation.x = 0.04;
    group.add(line);
  }
  const tailBand = cyl(0.052, 0.046, 0.14, white, 0, 0.125, 1.32, 14);
  tailBand.rotation.x = Math.PI / 2 - 0.06;
  group.add(tailBand);
  // boom decals both sides
  const boomTex = canvasTex(512, 80, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#f2f0ea";
    g.font = "900 52px Arial";
    g.textAlign = "center";
    g.fillText("LITTLE BIRD · DG-27", w / 2, 58);
  });
  for (const sx of [-1, 1]) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.13),
      new THREE.MeshStandardMaterial({
        map: boomTex, transparent: true, roughness: 0.5,
      }));
    decal.position.set(sx * 0.052, 0.1, 0.95);
    decal.rotation.y = sx * Math.PI / 2;
    decal.rotation.x = 0; // boom tapers; decal rides the side
    group.add(decal);
  }
  // FLIR turret under the chin + landing/search light
  const flir = new THREE.Group();
  flir.position.set(0.12, -0.36, -0.42);
  flir.add(cyl(0.05, 0.06, 0.07, gunmetal, 0, 0.05, 0, 12));
  flir.add(ball(0.075, gunmetal, 0, -0.03, 0));
  flir.add(ball(0.032, new THREE.MeshStandardMaterial({
    color: 0x0e2a3a, roughness: 0.08, metalness: 0.7,
    emissive: 0x1a5a7a, emissiveIntensity: 0.8,
  }), 0, -0.045, -0.055));
  group.add(flir);
  const search = cyl(0.045, 0.055, 0.07, gunmetal, -0.13, -0.37, -0.4, 12);
  search.rotation.x = Math.PI / 2 - 0.35;
  group.add(search);
  group.add(ball(0.036, MAT.headlamp, -0.13, -0.385, -0.435));
  // wire cutters above/below the bubble + pitot tube
  const cutterTop = box(0.015, 0.16, 0.05, gunmetal, 0, 0.42, -0.3);
  cutterTop.rotation.x = -0.5;
  group.add(cutterTop);
  const cutterBot = box(0.015, 0.14, 0.05, gunmetal, 0, -0.42, -0.32);
  cutterBot.rotation.x = 0.5;
  group.add(cutterBot);
  group.add(rodBetween(
    new THREE.Vector3(0.24, -0.08, -0.42),
    new THREE.Vector3(0.3, -0.06, -0.68), 0.008, MAT.chrome));
  // antennas: blade under boom, whip on fin, GPS puck on deck
  const bladeAnt = box(0.012, 0.11, 0.07, carbon, 0, -0.02, 0.85);
  bladeAnt.rotation.x = 0.35;
  group.add(bladeAnt);
  group.add(rodBetween(
    new THREE.Vector3(0, 0.42, 1.58),
    new THREE.Vector3(0, 0.72, 1.66), 0.006, carbon));
  group.add(cyl(0.045, 0.05, 0.025, white, 0.1, 0.39, -0.05, 14));
  // fuel cap + formation light strips
  const fuelCap = cyl(0.035, 0.035, 0.012, MAT.chrome, 0.24, 0.05, 0.34, 14);
  fuelCap.rotation.z = Math.PI / 2;
  group.add(fuelCap);
  for (const sx of [-1, 1]) {
    group.add(box(0.012, 0.025, 0.3, new THREE.MeshStandardMaterial({
      color: 0x9fe8c8, emissive: 0x2a7a52, emissiveIntensity: 1.1,
      roughness: 0.4,
    }), sx * 0.05, 0.16, 1.05));
  }
  // swashplate detail: stationary star + rotating ring + pitch links
  group.add(cyl(0.085, 0.085, 0.02, gunmetal, 0, 0.455, 0, 18));
  const swashRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.012, 8, 24), MAT.chrome);
  swashRing.rotation.x = Math.PI / 2;
  swashRing.position.y = 0.475;
  group.add(swashRing);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + 0.5;
    group.add(rodBetween(
      new THREE.Vector3(Math.cos(a) * 0.1, 0.47, Math.sin(a) * 0.1),
      new THREE.Vector3(Math.cos(a) * 0.05, 0.56, Math.sin(a) * 0.05),
      0.007, MAT.chrome));
  }
  // hub grips + teeter bolt
  for (const e of [-1, 1]) {
    const grip = rbox(0.22, 0.045, 0.07, gunmetal,
      Math.cos(0.3) * e * 0.16, 0.58, -Math.sin(0.3) * e * 0.16, 0.015);
    grip.rotation.y = 0.3;
    group.add(grip);
  }
  group.add(cyl(0.028, 0.028, 0.12, MAT.chrome, 0, 0.58, 0, 10));
  // skid wear plates + cross-tube fairings
  for (const sx of [-1, 1]) {
    group.add(box(0.07, 0.015, 0.7, gunmetal, sx * 0.3, -0.555, -0.02));
    for (const zz of [-0.32, 0.3]) {
      const fair = cyl(0.035, 0.035, 0.34, shell, sx * 0.23, -0.38, zz, 10);
      fair.rotation.z = Math.PI / 2 - sx * 0.5;
      group.add(fair);
    }
  }
  // horizontal stab endplates
  for (const sx of [-1, 1]) {
    group.add(box(0.015, 0.11, 0.15, shell, sx * 0.17, 0.13, 1.28));
  }
  // nav LEDs + strobe
  const led = (color: number, x: number, y: number, z: number) => {
    const m = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 2.6, roughness: 0.3,
    });
    const s = ball(0.035, m, x, y, z);
    group.add(s);
    const halo = glowSprite(0.36, color, 0.55);
    halo.position.set(x, y, z);
    group.add(halo);
    return s;
  };
  led(0xff2222, -0.28, -0.05, -0.3);
  led(0x22ff66, 0.28, -0.05, -0.3);
  const strobe = led(0xffffff, 0, 0.46, 1.56);
  group.add(aircraftDetail("heli"));
  mergeStaticMeshes(group, new Set<THREE.Object3D>([
    mainRotor, tailRotor, cyclic, collectiveLever, pedalL, pedalR,
    needleSpeed, needleAlt, needleColl, attitude, pilotBody, bubble,
  ]));
  return {
    group, mainRotor, tailRotor, strobe,
    cyclic, collectiveLever, pedalL, pedalR,
    needleSpeed, needleAlt, needleColl, attitude, pilotBody,
    rotorDisc, glassParts: [bubble],
  };
}



/** Shared cockpit kit for the Bubble + UH-1Y: panel with live
 *  needles, cyclic/collective/pedals, pilot — same HeliRig
 *  contract as the Little Bird so engine posing just works.
 *  `at` positions the seat in airframe space, `w` panel width. */
function cockpitKit(
  group: THREE.Group, at: THREE.Vector3, w: number,
  suitColor: number, helmetColor: number,
  opts?: { sills?: boolean },
): Pick<HeliRig,
  "cyclic" | "collectiveLever" | "pedalL" | "pedalR" |
  "needleSpeed" | "needleAlt" | "needleColl" | "attitude" | "pilotBody"> {
  const cockpit = new THREE.Group();
  cockpit.position.copy(at);
  group.add(cockpit);
  const darkTrim = mat(0x22262c, 0.85, 0.1);
  const suit = mat(suitColor, 0.95);
  const glove = mat(0x8a6f4d, 0.9);
  const skin = mat(0xd9a678, 0.8);
  const carbon = new THREE.MeshStandardMaterial({
    color: 0x171a20, roughness: 0.4, metalness: 0.5,
  });
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(w, w / 2), panelMaterial());
  panel.position.set(0, 0.01, -0.5);
  panel.rotation.x = -0.16;
  panel.castShadow = false;
  cockpit.add(panel);
  cockpit.add(rbox(w + 0.04, w / 2 + 0.04, 0.05, darkTrim, 0, 0, -0.525, 0.02));
  cockpit.add(rbox(w + 0.06, 0.035, 0.15, darkTrim, 0, 0.135, -0.48, 0.015));
  const needleAt = (col: number, row: number) => {
    const pivot = new THREE.Group();
    const px = (0.18 + col * 0.32 - 0.5) * w;
    const py = (0.5 - (row === 0 ? 0.28 : 0.72)) * (w / 2);
    pivot.position.set(
      px, 0.01 + py * Math.cos(0.16) + 0.012, -0.5 + py * Math.sin(0.16));
    pivot.rotation.x = -0.16;
    const n = box(0.006, 0.042, 0.003,
      new THREE.MeshBasicMaterial({ color: 0xffcc33 }), 0, 0.016, 0);
    n.castShadow = false;
    pivot.add(n);
    cockpit.add(pivot);
    return pivot;
  };
  const needleSpeed = needleAt(0, 0);
  const needleAlt = needleAt(1, 0);
  const needleColl = needleAt(0, 1);
  const attitude = new THREE.Mesh(
    new THREE.CircleGeometry(0.042, 24),
    new THREE.MeshBasicMaterial({
      map: canvasTex(128, 128, (g, gw, gh) => {
        g.fillStyle = "#3a7bd5"; g.fillRect(0, 0, gw, gh / 2);
        g.fillStyle = "#7a5a34"; g.fillRect(0, gh / 2, gw, gh / 2);
        g.fillStyle = "#ffffff"; g.fillRect(0, gh / 2 - 2, gw, 4);
      }),
    }));
  {
    const px = (0.18 + 2 * 0.32 - 0.5) * w;
    const py = (0.5 - 0.28) * (w / 2);
    attitude.position.set(
      px, 0.01 + py * Math.cos(0.16) + 0.01, -0.5 + py * Math.sin(0.16));
    attitude.rotation.x = -0.16;
  }
  cockpit.add(attitude);
  cockpit.add(rbox(0.15, 0.2, 0.42, darkTrim, 0, -0.3, -0.26, 0.03));
  const seatMat = mat(0x3d4a3a, 0.95);
  cockpit.add(rbox(0.36, 0.08, 0.36, seatMat, 0, -0.28, 0.14, 0.03));
  const seatBack = rbox(0.36, 0.52, 0.08, seatMat, 0, -0.02, 0.32, 0.03);
  seatBack.rotation.x = 0.12;
  cockpit.add(seatBack);
  const pilotBody = new THREE.Group();
  cockpit.add(pilotBody);
  const torso = rbox(0.31, 0.38, 0.19, suit, 0, 0.0, 0.2, 0.06);
  torso.rotation.x = 0.1;
  pilotBody.add(torso);
  for (const sx of [-1, 1]) {
    const strap = box(0.055, 0.34, 0.012, mat(0x2c3324, 0.9),
      sx * 0.08, 0.02, 0.095);
    strap.rotation.x = 0.1;
    pilotBody.add(strap);
  }
  pilotBody.add(ball(0.082, skin, 0, 0.24, 0.17));
  pilotBody.add(ball(0.095, mat(helmetColor, 0.4, 0.2), 0, 0.265, 0.185, 1, 0.92, 1.05));
  pilotBody.add(rbox(0.13, 0.055, 0.03,
    new THREE.MeshStandardMaterial({
      color: 0x14202c, roughness: 0.1, metalness: 0.6,
    }), 0, 0.245, 0.085, 0.01));
  for (const sx of [-1, 1]) {
    cockpit.add(rodBetween(
      new THREE.Vector3(sx * 0.11, -0.2, 0.14),
      new THREE.Vector3(sx * 0.15, -0.15, -0.22), 0.058, suit));
    cockpit.add(rodBetween(
      new THREE.Vector3(sx * 0.15, -0.15, -0.22),
      new THREE.Vector3(sx * 0.11, -0.33, -0.42), 0.045, suit));
    cockpit.add(rodBetween(
      new THREE.Vector3(sx * 0.17, 0.1, 0.18),
      new THREE.Vector3(sx * 0.24, -0.09, 0.03), 0.048, suit));
  }
  const cyclic = new THREE.Group();
  cyclic.position.set(0, -0.32, -0.14);
  cockpit.add(cyclic);
  cyclic.add(rodBetween(
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.23, -0.05),
    0.016, carbon));
  cyclic.add(rbox(0.045, 0.11, 0.055, darkTrim, 0, 0.27, -0.06, 0.015));
  const cyclicHand = buildHand(glove, 1, 0.95, 0.92);
  cyclicHand.position.set(0.01, 0.315, -0.02);
  cyclicHand.rotation.set(-0.5, 0.2, 0.3);
  cyclic.add(cyclicHand);
  cyclic.add(rodBetween(
    new THREE.Vector3(0.24, 0.23, 0.17),
    new THREE.Vector3(0.03, 0.26, -0.04), 0.04, suit));
  const collectiveLever = new THREE.Group();
  collectiveLever.position.set(-0.24, -0.28, 0.04);
  cockpit.add(collectiveLever);
  collectiveLever.add(rodBetween(
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.15, -0.3),
    0.017, carbon));
  const collGrip = cyl(0.026, 0.026, 0.13, darkTrim, 0, 0.16, -0.33, 10);
  collGrip.rotation.x = Math.PI / 2.4;
  collectiveLever.add(collGrip);
  const collHand = buildHand(glove, -1, 0.95, 0.92);
  collHand.position.set(0, 0.215, -0.29);
  collHand.rotation.set(-0.5, -0.2, -0.3);
  collectiveLever.add(collHand);
  collectiveLever.add(rodBetween(
    new THREE.Vector3(0, 0.19, 0.01),
    new THREE.Vector3(0, 0.16, -0.3), 0.04, suit));
  const pedalAt = (sx: number) => {
    const pedal = new THREE.Group();
    pedal.position.set(sx * 0.11, -0.38, -0.44);
    const plate = rbox(0.09, 0.13, 0.02, carbon, 0, 0.05, 0, 0.01);
    plate.rotation.x = -0.5;
    pedal.add(plate);
    const boot = buildBoot(mat(0x1c1a17, 0.9), { scale: 0.62 });
    boot.position.set(0, 0.005, 0.1);
    boot.rotation.x = -0.3;
    pedal.add(boot);
    cockpit.add(pedal);
    return pedal;
  };
  const pedalL = pedalAt(-1);
  const pedalR = pedalAt(1);
  // cockpit tub: floor pan, rear bulkhead, glare-shield warning
  // strip, side sills on the open cockpits (the Huey gets a full
  // cabin shell instead, so its kit skips the sills)
  cockpit.add(rbox(w + 0.12, 0.035, 1.05, darkTrim, 0, -0.42, -0.05, 0.015));
  cockpit.add(rbox(w + 0.12, 0.62, 0.045, mat(0x2e332a, 0.9), 0, -0.08, 0.44, 0.02));
  for (let i = 0; i < 4; i++) {
    cockpit.add(box(0.03, 0.016, 0.02,
      mat([0xff5544, 0xffcc33, 0x44dd88, 0x44aaff][i] ?? 0xffffff, 0.5),
      -0.075 + i * 0.05, 0.158, -0.5));
  }
  if (opts?.sills !== false) {
    for (const sx of [-1, 1]) {
      cockpit.add(rbox(0.07, 0.2, 0.78, darkTrim,
        sx * (w / 2 + 0.03), -0.3, -0.06, 0.02));
    }
  }
  return {
    cyclic, collectiveLever, pedalL, pedalR,
    needleSpeed, needleAlt, needleColl, attitude, pilotBody,
  };
}

function heliNavLeds(
  group: THREE.Group, lx: number, ly: number, lz: number,
  strobePos: [number, number, number],
): THREE.Mesh {
  const led = (color: number, x: number, y: number, z: number) => {
    const m = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 2.6, roughness: 0.3,
    });
    const s = ball(0.035, m, x, y, z);
    group.add(s);
    const halo = glowSprite(0.36, color, 0.55);
    halo.position.set(x, y, z);
    group.add(halo);
    return s;
  };
  led(0xff2222, -lx, ly, lz);
  led(0x22ff66, lx, ly, lz);
  return led(0xffffff, strobePos[0], strobePos[1], strobePos[2]);
}

/** DG Bubble (David's reference): Bell-47-style bubble canopy,
 *  red/white, exposed engine + round fuel tank, lattice tail boom,
 *  long teetering two-blade rotor, skid gear, N47DG. Light and
 *  floaty handling in the engine. Origin body centre, nose -Z. */
export function buildBubbleHeli(): HeliRig {
  const group = new THREE.Group();
  group.scale.setScalar(0.46); // real-RC size (David)
  const red = new THREE.MeshStandardMaterial({
    color: 0xc0272d, roughness: 0.2, metalness: 0.12,
    emissive: 0x2a0505, emissiveIntensity: 0.35, envMapIntensity: 1.3,
  });
  red.name = "custom-body";
  const white = new THREE.MeshStandardMaterial({
    color: 0xf2f0ea, roughness: 0.3, metalness: 0.18,
  });
  white.name = "custom-accent";
  const steel = mat(0x9aa2ae, 0.35, 0.75);
  const dark = mat(0x23262b, 0.6, 0.4);
  // lower body shell red/white with panel stripe
  group.add(ball(0.34, red, 0, -0.12, 0.05, 0.82, 0.72, 1.35));
  group.add(rbox(0.52, 0.2, 0.85, white, 0, -0.13, -0.02, 0.05));
  group.add(box(0.54, 0.035, 0.87, red, 0, -0.015, -0.02));
  // the BUBBLE: big glass sphere, frame hoops + centre post
  const bubble = ball(0.37, new THREE.MeshStandardMaterial({
    color: 0xbfe0ee, roughness: 0.03, metalness: 0.08, envMapIntensity: 1.9,
    transparent: true, opacity: 0.07, depthWrite: false,
    side: THREE.DoubleSide,
    emissive: 0x1a3a4a, emissiveIntensity: 0.3,
  }), 0, 0.14, -0.22, 0.88, 0.95, 1.12);
  bubble.castShadow = false;
  group.add(bubble);
  for (const [rz, rr2] of [[-0.52, 0.26], [-0.3, 0.345], [-0.02, 0.33]] as const) {
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(rr2, 0.012, 8, 36), dark);
    hoop.position.set(0, 0.14, rz);
    hoop.scale.set(0.88, 0.95, 1);
    group.add(hoop);
  }
  group.add(rodBetween(
    new THREE.Vector3(0, -0.14, -0.58),
    new THREE.Vector3(0, 0.46, -0.34), 0.012, dark));
  for (const sx of [-1, 1]) {
    group.add(rodBetween(
      new THREE.Vector3(sx * 0.3, -0.12, -0.42),
      new THREE.Vector3(sx * 0.29, 0.42, -0.18), 0.012, dark));
    group.add(rodBetween(
      new THREE.Vector3(sx * 0.3, 0.42, -0.18),
      new THREE.Vector3(sx * 0.26, 0.3, 0.3), 0.012, dark));
  }
  // exposed engine + round red fuel tank + exhaust, behind bubble
  group.add(rbox(0.34, 0.3, 0.36, dark, 0, 0.18, 0.34, 0.04));
  for (let i = 0; i < 4; i++) {
    group.add(box(0.36, 0.03, 0.3, steel, 0, 0.08 + i * 0.07, 0.34));
  }
  group.add(ball(0.19, red, 0, 0.34, 0.52, 1, 0.92, 1));
  group.add(cyl(0.045, 0.045, 0.05, MAT.chrome, 0, 0.52, 0.52, 12));
  const exh = cyl(0.04, 0.05, 0.34, mat(0xb08a4a, 0.45, 0.7), 0.2, 0.02, 0.5, 12);
  exh.rotation.x = Math.PI / 2.3;
  group.add(exh);
  // side grille panel + registration (reference details)
  for (const sx of [-1, 1]) {
    group.add(rbox(0.03, 0.2, 0.42, dark, sx * 0.28, -0.2, 0.12, 0.01));
    for (let i = 0; i < 4; i++) {
      group.add(box(0.035, 0.025, 0.4, steel, sx * 0.285, -0.27 + i * 0.05, 0.12));
    }
    const reg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.11),
      new THREE.MeshStandardMaterial({
        map: canvasTex(256, 64, (g, w, h) => {
          g.clearRect(0, 0, w, h);
          g.fillStyle = "#23262b";
          g.font = "900 44px Arial";
          g.textAlign = "center";
          g.fillText("N47DG", w / 2, 46);
        }),
        transparent: true, roughness: 0.5,
      }));
    reg.position.set(sx * 0.272, -0.1, -0.28);
    reg.rotation.y = sx * Math.PI / 2;
    group.add(reg);
  }
  // lattice tail boom: 4 longerons + cross braces, tapering
  const boomZ0 = 0.45;
  const boomZ1 = 2.35;
  const corner = (sx: number, sy: number, t: number) =>
    new THREE.Vector3(
      sx * (0.17 - t * 0.12), 0.22 + sy * (0.15 - t * 0.1) + t * 0.06,
      boomZ0 + (boomZ1 - boomZ0) * t);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      group.add(rodBetween(corner(sx, sy, 0), corner(sx, sy, 1), 0.016, red));
    }
  }
  for (let i = 0; i < 7; i++) {
    const t0 = i / 7;
    const t1 = (i + 1) / 7;
    for (const sx of [-1, 1]) {
      group.add(rodBetween(corner(sx, -1, t0), corner(sx, 1, t1), 0.009, steel));
      group.add(rodBetween(corner(sx, 1, t0), corner(sx, -1, t1), 0.009, steel));
    }
    group.add(rodBetween(corner(-1, 1, t0), corner(1, 1, t0), 0.009, steel));
    group.add(rodBetween(corner(-1, -1, t0), corner(1, -1, t0), 0.009, steel));
  }
  // tail fin red/white + DG BUBBLE, stabilizer, tail rotor
  const fin = rbox(0.035, 0.52, 0.34, red, 0, 0.42, 2.38, 0.02);
  fin.rotation.x = 0.1;
  group.add(fin);
  group.add(box(0.04, 0.18, 0.35, white, 0, 0.34, 2.38));
  group.add(box(0.04, 0.3, 0.2, white, 0, 0.02, 2.42));
  for (const sx of [-1, 1]) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.09),
      new THREE.MeshStandardMaterial({
        map: canvasTex(320, 80, (g, w, h) => {
          g.clearRect(0, 0, w, h);
          g.fillStyle = "#ffffff";
          g.font = "900 52px Arial";
          g.textAlign = "center";
          g.fillText("DG BUBBLE", w / 2, 58);
        }),
        transparent: true, roughness: 0.5,
      }));
    decal.position.set(sx * 0.025, 0.52, 2.38);
    decal.rotation.y = sx * Math.PI / 2;
    group.add(decal);
  }
  group.add(box(0.55, 0.025, 0.18, red, 0, 0.3, 2.15));
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.07, 0.42, 2.4);
  for (let b = 0; b < 2; b++) {
    const blade = box(0.014, 0.62, 0.06, dark, 0, 0, 0);
    blade.rotation.x = b * Math.PI / 2 + 0.5;
    tailRotor.add(blade);
    const tip = box(0.016, 0.1, 0.062, mat(0xffd21f, 0.5),
      0, Math.cos(b * Math.PI / 2 + 0.5) * 0.28,
      Math.sin(b * Math.PI / 2 + 0.5) * -0.28);
    tip.rotation.x = b * Math.PI / 2 + 0.5;
    tailRotor.add(tip);
  }
  const tailDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 24),
    new THREE.MeshBasicMaterial({
      color: 0xcfd6de, transparent: true, opacity: 0.12,
      side: THREE.DoubleSide, depthWrite: false,
    }));
  tailDisc.rotation.y = Math.PI / 2;
  tailRotor.add(tailDisc);
  group.add(tailRotor);
  group.add(rodBetween(
    new THREE.Vector3(0, 0.05, 2.45),
    new THREE.Vector3(0, -0.28, 2.62), 0.014, steel)); // tail skid
  // mast, teeter hub, stabilizer bar, LONG two-blade rotor
  group.add(cyl(0.035, 0.045, 0.42, steel, 0, 0.52, 0.12, 12));
  group.add(cyl(0.1, 0.1, 0.035, dark, 0, 0.5, 0.12, 18));
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 0.74, 0.12);
  mainRotor.add(ball(0.075, white, 0, 0.03, 0, 1, 0.7, 1));
  mainRotor.add(cyl(0.03, 0.03, 0.14, steel, 0, 0, 0, 10));
  const rotorDisc = new THREE.MeshBasicMaterial({
    color: 0xdfe6ee, transparent: true, opacity: 0.1,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.85, 44), rotorDisc);
  disc.rotation.x = -Math.PI / 2;
  mainRotor.add(disc);
  for (let b = 0; b < 2; b++) {
    const blade = rbox(3.7, 0.014, 0.1, dark, 0, 0, 0, 0.006);
    blade.rotation.y = b * Math.PI / 2 + 0.25;
    mainRotor.add(blade);
    for (const e of [-1, 1]) {
      const tip = box(0.2, 0.017, 0.1, red,
        Math.cos(b * Math.PI / 2 + 0.25) * e * 1.74, 0,
        -Math.sin(b * Math.PI / 2 + 0.25) * e * 1.74);
      tip.rotation.y = b * Math.PI / 2 + 0.25;
      mainRotor.add(tip);
    }
  }
  // Bell stabilizer bar with end weights, perpendicular-ish
  const stabBar = cyl(0.012, 0.012, 1.1, steel, 0, -0.09, 0, 8);
  stabBar.rotation.z = Math.PI / 2;
  stabBar.rotation.y = 0.25;
  mainRotor.add(stabBar);
  for (const e of [-1, 1]) {
    mainRotor.add(ball(0.04, dark,
      Math.cos(0.25) * e * 0.55, -0.09, -Math.sin(0.25) * e * 0.55));
  }
  group.add(mainRotor);
  // skid gear, tall + splayed like the reference
  for (const sx of [-1, 1]) {
    const skid = cyl(0.026, 0.026, 1.35, steel, sx * 0.38, -0.62, -0.05, 12);
    skid.rotation.x = Math.PI / 2;
    group.add(skid);
    const toe = cyl(0.026, 0.026, 0.34, steel, sx * 0.38, -0.55, -0.82, 12);
    toe.rotation.x = Math.PI / 2 - 0.62;
    group.add(toe);
    for (const zz of [-0.38, 0.34]) {
      group.add(rodBetween(
        new THREE.Vector3(sx * 0.18, -0.3, zz),
        new THREE.Vector3(sx * 0.38, -0.6, zz), 0.02, steel));
    }
    group.add(rodBetween(
      new THREE.Vector3(sx * 0.38, -0.6, -0.38),
      new THREE.Vector3(-sx * 0.38, -0.6, -0.38), 0.016, steel));
  }
  const kit = cockpitKit(
    group, new THREE.Vector3(0, -0.02, 0.08), 0.42, 0x6b4a2f, 0xc0272d);
  const strobe = heliNavLeds(group, 0.3, -0.05, -0.42, [0, 0.72, 2.42]);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material !== bubble.material) {
      o.castShadow = true;
    }
  });
  group.add(aircraftDetail("bubble"));
  mergeStaticMeshes(group, new Set<THREE.Object3D>([
    mainRotor, tailRotor, bubble,
    kit.cyclic, kit.collectiveLever, kit.pedalL, kit.pedalR,
    kit.needleSpeed, kit.needleAlt, kit.needleColl, kit.attitude,
    kit.pilotBody,
  ]));
  return {
    group, mainRotor, tailRotor, strobe, rotorDisc,
    glassParts: [bubble], ...kit,
  };
}

/** UH-1Y Venom (David): twin-engine Huey — big cabin, four-blade
 *  rotor, twin exhausts, door guns' mounts, wire cutters, FLIR.
 *  HEAVY handling in the engine: lots of inertia, slow rates,
 *  strong thrust. Origin body centre, nose -Z. Bigger than the
 *  Little Bird. */
export function buildHuey(): HeliRig {
  const group = new THREE.Group();
  group.scale.setScalar(0.52); // real-RC size (David), biggest of the fleet
  const olive = new THREE.MeshStandardMaterial({
    color: 0x4c5548, roughness: 0.38, metalness: 0.15, envMapIntensity: 1.15,
  });
  olive.name = "custom-body";
  const oliveDark = mat(0x39413a, 0.5, 0.3);
  oliveDark.name = "custom-accent";
  const dark = mat(0x1e2126, 0.55, 0.45);
  const glass = new THREE.MeshStandardMaterial({
    color: 0x8fc4dc, roughness: 0.04, metalness: 0.15, envMapIntensity: 1.8,
    transparent: true, opacity: 0.1, depthWrite: false,
    side: THREE.DoubleSide,
    emissive: 0x14303e, emissiveIntensity: 0.35,
  });
  // cabin: boxy Huey fuselage, rounded nose, roof doghouse
  group.add(rbox(0.78, 0.72, 1.5, olive, 0, 0, 0.05, 0.14));
  group.add(ball(0.36, olive, 0, -0.08, -0.68, 1.05, 0.85, 0.9));
  group.add(rbox(0.62, 0.22, 1.05, oliveDark, 0, 0.44, 0.12, 0.06));
  // windshield pair + chin bubbles + side windows/doors
  const glassParts: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const shield = rbox(0.34, 0.44, 0.04, glass, sx * 0.2, 0.16, -0.72, 0.02);
    shield.rotation.x = -0.22;
    shield.rotation.y = sx * 0.18;
    shield.castShadow = false;
    group.add(shield);
    glassParts.push(shield);
    const chin = ball(0.13, glass, sx * 0.24, -0.26, -0.66, 1, 0.9, 1);
    chin.castShadow = false;
    group.add(chin);
    glassParts.push(chin);
    group.add(box(0.03, 0.4, 0.05, oliveDark, sx * 0.4, 0.14, -0.7));
    // cabin door outline + window + handle, open-door rail
    group.add(rbox(0.03, 0.52, 0.62, oliveDark, sx * 0.4, 0.02, 0.08, 0.02));
    const doorGlass = box(0.035, 0.26, 0.4, glass, sx * 0.405, 0.16, 0.08);
    doorGlass.castShadow = false;
    group.add(doorGlass);
    glassParts.push(doorGlass);
    group.add(box(0.04, 0.03, 0.12, MAT.chrome, sx * 0.41, -0.02, -0.16));
    group.add(box(0.03, 0.04, 0.95, dark, sx * 0.41, 0.34, 0.12));
    // door gun mount + stub winglet with rocket pod
    group.add(rodBetween(
      new THREE.Vector3(sx * 0.4, -0.05, 0.42),
      new THREE.Vector3(sx * 0.62, -0.12, 0.42), 0.025, dark));
    group.add(rbox(0.09, 0.13, 0.5, dark, sx * 0.66, -0.1, 0.42, 0.02));
    const barrel = cyl(0.018, 0.018, 0.42, dark, sx * 0.66, -0.08, 0.08, 8);
    barrel.rotation.x = Math.PI / 2;
    group.add(barrel);
    const pod = cyl(0.11, 0.11, 0.62, oliveDark, sx * 0.58, -0.3, -0.05, 16);
    pod.rotation.x = Math.PI / 2;
    group.add(pod);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2;
      const tube = cyl(0.026, 0.026, 0.03, dark,
        sx * 0.58 + Math.cos(a) * 0.06, -0.3 + Math.sin(a) * 0.06,
        -0.37, 8);
      tube.rotation.x = Math.PI / 2;
      group.add(tube);
    }
    // twin exhausts angled out/up
    const exh = cyl(0.09, 0.11, 0.34, dark, sx * 0.34, 0.42, 0.62, 14);
    exh.rotation.x = Math.PI / 2.4;
    exh.rotation.z = sx * 0.4;
    group.add(exh);
    // intake screens on the doghouse
    group.add(box(0.2, 0.1, 0.3, dark, sx * 0.2, 0.56, -0.18));
  }
  group.add(box(0.05, 0.5, 0.05, oliveDark, 0, 0.16, -0.76)); // centre post
  // wire cutters + FLIR ball + pitot + antennas
  const cutter = box(0.02, 0.2, 0.06, dark, 0, 0.52, -0.62);
  cutter.rotation.x = -0.5;
  group.add(cutter);
  const cutter2 = box(0.02, 0.16, 0.06, dark, 0, -0.48, -0.6);
  cutter2.rotation.x = 0.5;
  group.add(cutter2);
  group.add(ball(0.11, dark, 0.16, -0.42, -0.62));
  group.add(ball(0.045, new THREE.MeshStandardMaterial({
    color: 0x0e2a3a, roughness: 0.08, metalness: 0.7,
    emissive: 0x1a5a7a, emissiveIntensity: 0.9,
  }), 0.16, -0.46, -0.71));
  group.add(rodBetween(
    new THREE.Vector3(-0.3, 0.05, -0.78),
    new THREE.Vector3(-0.36, 0.08, -1.05), 0.009, MAT.chrome));
  group.add(rodBetween(
    new THREE.Vector3(0, 0.56, 0.5),
    new THREE.Vector3(0, 0.78, 0.62), 0.008, dark));
  // tail boom, fin, stab, tail rotor (left side like the real Y)
  const boom = rodBetween(
    new THREE.Vector3(0, 0.12, 0.75),
    new THREE.Vector3(0, 0.3, 2.5), 0.17, olive, 0.07);
  group.add(boom);
  for (const sx of [-1, 1]) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.16),
      new THREE.MeshStandardMaterial({
        map: canvasTex(512, 96, (g, w, h) => {
          g.clearRect(0, 0, w, h);
          g.fillStyle = "#e8e4d8";
          g.font = "900 58px Arial";
          g.textAlign = "center";
          g.fillText("MARINES · DG-1Y", w / 2, 66);
        }),
        transparent: true, roughness: 0.55,
      }));
    decal.position.set(sx * 0.135, 0.2, 1.55);
    decal.rotation.y = sx * Math.PI / 2;
    group.add(decal);
  }
  group.add(box(0.85, 0.035, 0.24, olive, 0, 0.34, 1.95)); // stab
  const fin = rbox(0.05, 0.62, 0.36, olive, 0, 0.52, 2.52, 0.03);
  fin.rotation.x = 0.14;
  group.add(fin);
  group.add(box(0.055, 0.16, 0.37, mat(0xc0272d, 0.45), 0, 0.74, 2.52));
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-0.09, 0.56, 2.54);
  for (let b = 0; b < 2; b++) {
    const blade = box(0.016, 0.78, 0.07, dark, 0, 0, 0);
    blade.rotation.x = b * Math.PI / 2 + 0.4;
    tailRotor.add(blade);
  }
  const tailDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 24),
    new THREE.MeshBasicMaterial({
      color: 0xcfd6de, transparent: true, opacity: 0.12,
      side: THREE.DoubleSide, depthWrite: false,
    }));
  tailDisc.rotation.y = Math.PI / 2;
  tailRotor.add(tailDisc);
  group.add(tailRotor);
  group.add(rodBetween(
    new THREE.Vector3(0, 0.12, 2.6),
    new THREE.Vector3(0, -0.3, 2.78), 0.016, dark));
  // mast + FOUR-blade main rotor
  group.add(cyl(0.05, 0.06, 0.34, dark, 0, 0.62, 0.05, 12));
  group.add(cyl(0.14, 0.14, 0.045, dark, 0, 0.58, 0.05, 18));
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 0.82, 0.05);
  mainRotor.add(ball(0.11, oliveDark, 0, 0.02, 0, 1, 0.65, 1));
  const rotorDisc = new THREE.MeshBasicMaterial({
    color: 0xdfe6ee, transparent: true, opacity: 0.1,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.95, 44), rotorDisc);
  disc.rotation.x = -Math.PI / 2;
  mainRotor.add(disc);
  for (let b = 0; b < 4; b++) {
    const blade = rbox(3.9, 0.016, 0.13, dark, 0, 0, 0, 0.006);
    blade.rotation.y = b * Math.PI / 4 + 0.2;
    mainRotor.add(blade);
    for (const e of [-1, 1]) {
      const tip = box(0.22, 0.019, 0.13, mat(0xffd21f, 0.5),
        Math.cos(b * Math.PI / 4 + 0.2) * e * 1.82, 0,
        -Math.sin(b * Math.PI / 4 + 0.2) * e * 1.82);
      tip.rotation.y = b * Math.PI / 4 + 0.2;
      mainRotor.add(tip);
    }
  }
  group.add(mainRotor);
  // skid gear, wide + sturdy
  for (const sx of [-1, 1]) {
    const skid = cyl(0.035, 0.035, 1.5, dark, sx * 0.46, -0.62, -0.05, 12);
    skid.rotation.x = Math.PI / 2;
    group.add(skid);
    const toe = cyl(0.035, 0.035, 0.36, dark, sx * 0.46, -0.54, -0.92, 12);
    toe.rotation.x = Math.PI / 2 - 0.6;
    group.add(toe);
    for (const zz of [-0.42, 0.38]) {
      group.add(rodBetween(
        new THREE.Vector3(sx * 0.3, -0.34, zz),
        new THREE.Vector3(sx * 0.46, -0.6, zz), 0.028, dark));
    }
  }
  const kit = cockpitKit(
    group, new THREE.Vector3(-0.18, 0.02, -0.18), 0.46, 0x4c5548, 0x39413a,
    { sills: false });
  // cabin interior (the fuselage shell is a solid box; from the
  // seat its faces cull away, so line the inside properly: floor,
  // walls, roof, rear bulkhead, empty co-pilot seat, centre console)
  const cabinMat = mat(0x3a4038, 0.92);
  const cabinDark = mat(0x272b26, 0.95);
  const wall = (w2: number, h2: number, x: number, y: number, z: number,
    ry: number, rx = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w2, h2), cabinMat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  wall(1.42, 0.7, -0.37, 0, 0.02, Math.PI / 2); // left wall, faces in
  wall(1.42, 0.7, 0.37, 0, 0.02, -Math.PI / 2); // right wall
  wall(0.74, 1.42, 0, 0.345, 0.02, 0, Math.PI / 2); // roof liner
  wall(0.74, 0.7, 0, 0, 0.68, Math.PI); // rear bulkhead
  group.add(rbox(0.74, 0.04, 1.42, cabinDark, 0, -0.35, 0.02, 0.01)); // floor
  group.add(rbox(0.16, 0.22, 0.7, cabinDark, 0.02, -0.24, -0.3, 0.03)); // console
  const seatMat2 = mat(0x46523e, 0.95);
  group.add(rbox(0.34, 0.08, 0.34, seatMat2, 0.2, -0.26, -0.02, 0.03));
  const copBack = rbox(0.34, 0.5, 0.08, seatMat2, 0.2, 0.0, 0.16, 0.03);
  copBack.rotation.x = 0.12;
  group.add(copBack);
  // (no overhead console: at this scale it sat right in the
  // pilot's forward view — switches are on the glare shield)
  const strobe = heliNavLeds(group, 0.42, 0.1, -0.5, [0, 0.88, 2.56]);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material !== glass) {
      o.castShadow = true;
    }
  });
  group.add(aircraftDetail("huey"));
  mergeStaticMeshes(group, new Set<THREE.Object3D>([
    mainRotor, tailRotor, ...glassParts,
    kit.cyclic, kit.collectiveLever, kit.pedalL, kit.pedalR,
    kit.needleSpeed, kit.needleAlt, kit.needleColl, kit.attitude,
    kit.pilotBody,
  ]));
  return {
    group, mainRotor, tailRotor, strobe, rotorDisc, glassParts, ...kit,
  };
}

export interface PlaneRig {
  group: THREE.Group;
  prop: THREE.Group;
  propDisc: THREE.MeshBasicMaterial;
  elevator: THREE.Group;
  rudder: THREE.Group;
  aileronL: THREE.Group;
  aileronR: THREE.Group;
  strobe: THREE.Mesh;
}

/** Mini RC plane (David): high-wing trainer in FreightLine colours,
 *  detailed like the heli — spinning prop + blur disc, animated
 *  elevator/rudder/ailerons, tricycle gear, canopy with pilot,
 *  wing struts, decals, nav lights. Origin at body centre, nose -Z,
 *  wingspan ~1.05m after the tiny scale (we are small — the world is the obstacle). */
export function buildPlane(): PlaneRig {
  const group = new THREE.Group();
  group.scale.setScalar(0.36); // David: tiny park-flyer RC
  const paint = paintMat(0xf2f0ea, 0.26);
  paint.name = "custom-body";
  const purple = paintMat(0x4d148c, 0.3);
  purple.name = "custom-accent";
  const orange = paintMat(0xff6200, 0.32);
  const carbon = new THREE.MeshStandardMaterial({
    color: 0x171a20, roughness: 0.4, metalness: 0.5,
  });
  // fuselage: tapered pod, cowl, spinner
  const fuse = ball(0.21, paint, 0, 0, 0.08, 0.82, 0.88, 2.6);
  group.add(fuse);
  group.add(ball(0.17, purple, 0, 0.01, -0.42, 0.92, 0.95, 0.9)); // cowl
  for (const sx of [-1, 1]) {
    group.add(box(0.02, 0.07, 0.2, carbon, sx * 0.14, -0.03, -0.44)); // cowl vents
    const cheat = box(0.012, 0.055, 0.95, orange, sx * 0.165, -0.02, 0.05);
    cheat.rotation.x = 0.03;
    group.add(cheat);
  }
  const spinner = new THREE.Mesh(
    new THREE.ConeGeometry(0.07, 0.16, 18), orange);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.set(0, 0.01, -0.62);
  group.add(spinner);
  const prop = new THREE.Group();
  prop.position.set(0, 0.01, -0.56);
  for (let b = 0; b < 2; b++) {
    const blade = rbox(0.055, 0.78, 0.014, carbon, 0, 0, 0, 0.02);
    blade.rotation.z = b * Math.PI / 2 + 0.4;
    blade.rotation.y = 0.35;
    prop.add(blade);
    for (const e of [-1, 1]) {
      const tip = box(0.057, 0.09, 0.015, orange,
        Math.sin(b * Math.PI / 2 + 0.4) * -e * 0.35,
        Math.cos(b * Math.PI / 2 + 0.4) * e * 0.35, 0);
      tip.rotation.z = b * Math.PI / 2 + 0.4;
      prop.add(tip);
    }
  }
  const propDisc = new THREE.MeshBasicMaterial({
    color: 0xdfe6ee, transparent: true, opacity: 0.1,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), propDisc);
  prop.add(disc);
  group.add(prop);
  // canopy + pilot head/shoulders
  const canopy = ball(0.15, new THREE.MeshStandardMaterial({
    color: 0x9fd4e8, roughness: 0.04, metalness: 0.15, envMapIntensity: 1.9,
    transparent: true, opacity: 0.35, depthWrite: false,
    side: THREE.DoubleSide,
    emissive: 0x1a3a4a, emissiveIntensity: 0.3,
  }), 0, 0.13, -0.08, 0.85, 0.8, 1.5);
  canopy.castShadow = false;
  group.add(canopy);
  group.add(rbox(0.2, 0.16, 0.2, mat(0x4a5238, 0.95), 0, 0.05, 0.02, 0.05));
  group.add(ball(0.07, mat(0xd9a678, 0.8), 0, 0.17, 0.0));
  group.add(ball(0.078, orange, 0, 0.19, 0.015, 1, 0.85, 1.05)); // helmet
  // high wing with ailerons, struts, tip tanks/lights
  const wing = rbox(1.9, 0.045, 0.34, paint, 0, 0.24, -0.05, 0.02);
  group.add(wing);
  group.add(box(1.9, 0.048, 0.09, purple, 0, 0.24, -0.19)); // leading edge band
  for (const sx of [-1, 1]) {
    group.add(box(0.34, 0.05, 0.35, orange, sx * 0.78, 0.24, -0.05)); // tip panels
    group.add(rodBetween(
      new THREE.Vector3(sx * 0.14, -0.14, -0.02),
      new THREE.Vector3(sx * 0.62, 0.22, -0.05), 0.014, carbon));
    group.add(rodBetween(
      new THREE.Vector3(sx * 0.14, -0.14, 0.1),
      new THREE.Vector3(sx * 0.62, 0.22, 0.06), 0.014, carbon));
  }
  const mkAileron = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.62, 0.24, 0.12);
    pivot.add(rbox(0.52, 0.03, 0.11, orange, sx * 0.0, 0, 0.055, 0.01));
    group.add(pivot);
    return pivot;
  };
  const aileronL = mkAileron(-1);
  const aileronR = mkAileron(1);
  // wing decal
  const wingTex = canvasTex(512, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#4d148c";
    g.font = "900 62px Arial";
    g.textAlign = "center";
    g.fillText("FREIGHTLINE AIR", w / 2, 68);
  });
  const wingDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.21),
    new THREE.MeshStandardMaterial({
      map: wingTex, transparent: true, roughness: 0.5,
    }));
  wingDecal.rotation.x = -Math.PI / 2;
  wingDecal.position.set(0, 0.266, -0.05);
  group.add(wingDecal);
  // tail: fin + rudder, stab + elevator
  const fin = rbox(0.035, 0.34, 0.3, purple, 0, 0.2, 0.58, 0.02);
  fin.rotation.x = 0.18;
  group.add(fin);
  group.add(box(0.04, 0.1, 0.3, orange, 0, 0.34, 0.6));
  const rudder = new THREE.Group();
  rudder.position.set(0, 0.18, 0.72);
  rudder.add(rbox(0.03, 0.3, 0.14, orange, 0, 0.02, 0.07, 0.012));
  group.add(rudder);
  group.add(rbox(0.72, 0.035, 0.22, paint, 0, 0.06, 0.62, 0.015));
  const elevator = new THREE.Group();
  elevator.position.set(0, 0.06, 0.73);
  elevator.add(rbox(0.7, 0.028, 0.12, purple, 0, 0, 0.06, 0.01));
  group.add(elevator);
  // tricycle gear with wheel pants + steerable nose wheel
  const wheelAt = (x: number, z: number, r: number) => {
    const w = cyl(r, r, 0.055, MAT.rubber, x, -0.34, z, 18);
    w.rotation.z = Math.PI / 2;
    group.add(w);
    const hub = cyl(r * 0.45, r * 0.45, 0.06, MAT.chrome, x, -0.34, z, 12);
    hub.rotation.z = Math.PI / 2;
    group.add(hub);
    group.add(rbox(0.09, r * 1.15, r * 2.6, purple, x, -0.3, z, 0.03));
  };
  wheelAt(-0.3, 0.02, 0.105);
  wheelAt(0.3, 0.02, 0.105);
  wheelAt(0, -0.42, 0.08);
  for (const sx of [-1, 1]) {
    group.add(rodBetween(
      new THREE.Vector3(sx * 0.12, -0.16, 0.02),
      new THREE.Vector3(sx * 0.3, -0.32, 0.02), 0.018, carbon));
  }
  group.add(rodBetween(
    new THREE.Vector3(0, -0.16, -0.42),
    new THREE.Vector3(0, -0.32, -0.42), 0.016, carbon));
  // exhaust, antenna, pitot, steps, tie-downs
  const exh = cyl(0.025, 0.03, 0.14, MAT.darkSteel, 0.13, -0.14, -0.36, 10);
  exh.rotation.x = 0.7;
  group.add(exh);
  group.add(rodBetween(
    new THREE.Vector3(0, 0.26, 0.18),
    new THREE.Vector3(0, 0.44, 0.3), 0.006, carbon));
  group.add(rodBetween(
    new THREE.Vector3(-0.55, 0.2, -0.16),
    new THREE.Vector3(-0.55, 0.12, -0.3), 0.007, MAT.chrome));
  // nav LEDs + strobe
  const led = (color: number, x: number, y: number, z: number) => {
    const m = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 2.6, roughness: 0.3,
    });
    const s = ball(0.03, m, x, y, z);
    group.add(s);
    const halo = glowSprite(0.3, color, 0.5);
    halo.position.set(x, y, z);
    group.add(halo);
    return s;
  };
  led(0xff2222, -0.96, 0.24, -0.05);
  led(0x22ff66, 0.96, 0.24, -0.05);
  const strobe = led(0xffffff, 0, 0.4, 0.68);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  group.add(aircraftDetail("plane"));
  mergeStaticMeshes(group, new Set<THREE.Object3D>([
    prop, elevator, rudder, aileronL, aileronR, canopy,
  ]));
  return { group, prop, propDisc, elevator, rudder, aileronL, aileronR, strobe };
}

/** RC pilot gear (David): FPV/VR goggles + a twin-stick RC
 *  transmitter on a neck strap, built in person-local space
 *  (feet y=0, facing -Z) so it drops onto any character rig.
 *  Stick pivots animate with the pilot's actual inputs. */
export interface RcPilotGear {
  group: THREE.Group;
  stickL: THREE.Group;
  stickR: THREE.Group;
}
export function buildRcPilotGear(): RcPilotGear {
  const group = new THREE.Group();
  const shellMat = mat(0x23272e, 0.55, 0.25);
  const accent = new THREE.MeshStandardMaterial({
    color: 0x0e2a33, emissive: 0x14c8dc, emissiveIntensity: 1.1,
    roughness: 0.3,
  });
  // ---- FPV goggles over the eyes (head centre ~y1.62)
  const goggles = new THREE.Group();
  goggles.position.set(0, 1.66, -0.1);
  goggles.add(rbox(0.26, 0.12, 0.11, shellMat, 0, 0, -0.03, 0.03));
  goggles.add(rbox(0.22, 0.085, 0.02, accent, 0, 0, -0.095, 0.01));
  goggles.add(rbox(0.1, 0.03, 0.05, shellMat, 0, 0.075, -0.02, 0.01));
  for (const sx of [-1, 1]) {
    // strap around the head + stubby antennas angled up/out
    goggles.add(box(0.03, 0.055, 0.24, mat(0x15171c, 0.9),
      sx * 0.135, 0.01, 0.08));
    const ant = cyl(0.008, 0.011, 0.17, shellMat, sx * 0.1, 0.13, -0.02, 8);
    ant.rotation.z = -sx * 0.35;
    goggles.add(ant);
    goggles.add(ball(0.016, accent, sx * 0.13, 0.21, -0.02));
    const dial = cyl(0.028, 0.028, 0.02, shellMat, sx * 0.14, -0.01, -0.03, 12);
    dial.rotation.z = Math.PI / 2;
    goggles.add(dial);
  }
  goggles.add(box(0.24, 0.055, 0.03, mat(0x15171c, 0.9), 0, 0.01, 0.2));
  group.add(goggles);
  // ---- transmitter held in both hands, neck strap to the collar
  const tx = new THREE.Group();
  tx.position.set(0, 0.98, -0.4);
  tx.rotation.x = -0.42;
  tx.add(rbox(0.37, 0.06, 0.25, shellMat, 0, 0, 0, 0.025));
  tx.add(rbox(0.15, 0.015, 0.1, accent, 0, 0.035, 0.045, 0.008));
  for (const sx of [-1, 1]) {
    tx.add(cyl(0.045, 0.05, 0.025, mat(0x111318, 0.7), sx * 0.115, 0.035, -0.045, 16));
    // grip horns under the palms
    const horn = rbox(0.07, 0.13, 0.09, shellMat, sx * 0.16, -0.07, 0.05, 0.02);
    horn.rotation.x = 0.35;
    tx.add(horn);
    for (let i = 0; i < 3; i++) {
      tx.add(box(0.018, 0.03, 0.012, mat(0xc8ccd4, 0.4, 0.6),
        sx * (0.05 + i * 0.045), 0.04, -0.105));
    }
  }
  const txAnt = cyl(0.006, 0.009, 0.24, shellMat, 0.13, 0.1, -0.14, 8);
  txAnt.rotation.x = -0.9;
  tx.add(txAnt);
  const mkStick = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.115, 0.045, -0.045);
    pivot.add(cyl(0.006, 0.008, 0.075, mat(0x9aa2ae, 0.35, 0.7), 0, 0.037, 0, 8));
    pivot.add(ball(0.02, mat(0x15171c, 0.8), 0, 0.082, 0, 1, 0.75, 1));
    tx.add(pivot);
    return pivot;
  };
  const stickL = mkStick(-1);
  const stickR = mkStick(1);
  group.add(tx);
  for (const sx of [-1, 1]) {
    group.add(rodBetween(
      new THREE.Vector3(sx * 0.05, 1.44, -0.1),
      new THREE.Vector3(sx * 0.14, 1.02, -0.34), 0.011,
      mat(0x15171c, 0.9)));
  }
  group.visible = false;
  return { group, stickL, stickR };
}

// ------------------------------------------------------------------ freight
export type FreightKind = "boxes" | "drums" | "crate" | "machinery" | "tires" | "totes" | "flat" | "long";

let woodTexCache: THREE.CanvasTexture | null = null;
export function woodTexture(): THREE.CanvasTexture {
  if (woodTexCache) return woodTexCache;
  woodTexCache = canvasTex(512, 512, (g) => {
    g.scale(2, 2); // drawn in 256-space, rendered at 512 for grain detail
    const w = 256;
    const h = 256;
    g.fillStyle = "#b08a56";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(96,64,32,${0.12 + hash01(i) * 0.3})`;
      g.lineWidth = 0.8 + hash01(i + 70) * 2.2;
      g.beginPath();
      const y = hash01(i + 140) * h;
      g.moveTo(0, y);
      g.bezierCurveTo(w * 0.3, y + (hash01(i + 210) - 0.5) * 14,
        w * 0.7, y + (hash01(i + 280) - 0.5) * 14, w, y);
      g.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const x = hash01(i + 350) * w, y = hash01(i + 420) * h;
      g.strokeStyle = "rgba(80,52,26,0.55)";
      g.lineWidth = 2;
      g.beginPath(); g.ellipse(x, y, 7 + hash01(i) * 8, 4 + hash01(i + 9) * 5, 0.4, 0, Math.PI * 2); g.stroke();
    }
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `rgba(70,48,24,${hash01(i + 500) * 0.18})`;
      g.fillRect(hash01(i + 1000) * w, hash01(i + 1500) * h, 3, 2);
    }
  }, [1, 1]);
  return woodTexCache;
}
export function woodMaterial(tint = 0xffffff): THREE.MeshStandardMaterial {
  const tex = woodTexture();
  return new THREE.MeshStandardMaterial({
    map: tex, color: tint, roughness: 0.92,
    ...(lowDetail ? {} : { bumpMap: tex, bumpScale: 0.25 }),
  });
}

export function buildPallet(): THREE.Group {
  const g = new THREE.Group();
  const deckA = woodMaterial(0xffffff);
  const deckB = woodMaterial(0xd8c2a4);
  const stringerMat = woodMaterial(0xbfae96);
  // 48x40 GMA pallet: deck boards, stringers, bottom boards — square,
  // fork channels either side of the centre stringer at x=±0.27
  for (let i = 0; i < 5; i++) {
    g.add(rbox(1.22, 0.025, 0.14, i % 2 ? deckA : deckB, 0, 0.135, -0.44 + i * 0.22, 0.011));
  }
  for (const sx of [-0.53, 0, 0.53]) {
    g.add(rbox(0.09, 0.09, 1.02, stringerMat, sx, 0.075, 0, 0.02));
    // stringer end grain + stencil mark
    g.add(box(0.092, 0.07, 0.012, MAT.woodDark, sx, 0.075, -0.515));
    g.add(box(0.092, 0.07, 0.012, MAT.woodDark, sx, 0.075, 0.515));
  }
  for (let i = 0; i < 3; i++) {
    g.add(rbox(1.22, 0.025, 0.14, deckB, 0, 0.013, -0.42 + i * 0.42, 0.011));
  }
  // nail heads where deck boards meet stringers
  const nailGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.006, 8);
  const nails = new THREE.InstancedMesh(nailGeo, MAT.darkSteel, 30);
  const m4 = new THREE.Matrix4();
  let ni = 0;
  for (let i = 0; i < 5; i++) {
    for (const sx of [-0.53, 0, 0.53]) {
      for (const off of [-0.035, 0.035]) {
        m4.makeTranslation(sx + off, 0.15, -0.44 + i * 0.22);
        nails.setMatrixAt(ni++, m4);
      }
    }
  }
  g.add(nails);
  // dark fork-channel interiors: openings read black against the
  // wood so hi-vis fork tips are visible entering them
  const channelMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 1 });
  for (const sx of [-0.27, 0.27]) {
    g.add(box(0.36, 0.082, 0.94, channelMat, sx, 0.075, 0));
  }
  mergeStaticMeshes(g);
  // fork-entry highlights: glowing frames around both openings on
  // both faces, shown while lining up (amber = not lined up,
  // green = both blades will go in). Engine toggles/colours them.
  const hl = new THREE.Group();
  hl.name = "forkHighlights";
  const hlMat = new THREE.MeshBasicMaterial({
    color: 0xffb020, transparent: true, opacity: 0.95,
    depthTest: false, // openings read through the skid face
  });
  for (const fz of [-0.525, 0.525]) {
    for (const ox of [-0.27, 0.27]) {
      for (const oy of [0.009, 0.141]) {
        hl.add(box(0.42, 0.024, 0.016, hlMat, ox, oy, fz));
      }
      for (const sx of [-0.21, 0.21]) {
        hl.add(box(0.024, 0.156, 0.016, hlMat, ox + sx, 0.075, fz));
      }
    }
  }
  // hi-vis edge strips live INSIDE the highlight group (David:
  // skids only light up while you're approaching on the lift —
  // no always-on orange strips from the yard or on foot)
  const edgeMat2 = new THREE.MeshStandardMaterial({
    color: 0xff6200, roughness: 0.6, emissive: 0x5a2400, emissiveIntensity: 0.4,
  });
  for (const sz of [-0.518, 0.518]) {
    hl.add(box(1.22, 0.028, 0.012, edgeMat2, 0, 0.148, sz));
  }
  hl.visible = false;
  g.add(hl);
  return g;
}

const cardboardCache: THREE.CanvasTexture[] = [];
const cardboardTex = () => {
  if (cardboardCache.length < 6) {
    cardboardCache.push(makeCardboardTex(cardboardCache.length));
  }
  return pick(cardboardCache);
};
// variant 0-1: full shipping label + stamp; 2-3: stamp only;
// 4-5: plain taped carton — a skid of identical labelled faces
// read as duplicates (David); real freight mixes labelled and
// plain cartons, and the PRO placard is the one label per side
const makeCardboardTex = (variant: number) =>
  canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = pick(["#b98a5a", "#a87c4f", "#c39a68", "#9c7448"]);
    g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(0,0,0,0.08)";
    for (let i = 0; i < 260; i++) g.fillRect(rnd() * w, rnd() * h, 3, 3);
    g.fillStyle = "rgba(235,230,220,0.85)"; // tape
    g.fillRect(w / 2 - 17, 0, 34, h);
    g.strokeStyle = "rgba(60,40,20,0.55)";
    g.lineWidth = 5;
    g.strokeRect(3, 3, w - 6, h - 6);
    if (variant < 2) {
      // shipping label (only some cartons carry one)
      g.fillStyle = "#f5f3ec";
      g.fillRect(26, 150, 92, 72);
      g.fillStyle = "#222";
      for (let i = 0; i < 12; i++) g.fillRect(34 + i * 6.4, 192, rnd() > 0.5 ? 3.4 : 1.8, 22);
      g.font = "800 17px Arial";
      g.fillText("FREIGHT", 34, 172);
    }
    if (variant < 4) {
      g.fillStyle = "#c0392b";
      g.font = "900 30px Arial";
      g.fillText("↑↑", 196, 52);
    }
    // handling stamps + scuffs: every carton has been somewhere
    if (variant < 4) {
    g.save();
    g.translate(178, 196);
    g.rotate(-0.14);
    g.strokeStyle = "rgba(192,57,43,0.85)";
    g.lineWidth = 3;
    g.strokeRect(-52, -24, 104, 44);
    g.fillStyle = "rgba(192,57,43,0.9)";
    g.font = "900 25px Arial";
    g.textAlign = "center";
    g.fillText(pick(["FRAGILE", "THIS SIDE UP", "DO NOT STACK", "HEAVY"]), 0, 8);
    g.restore();
    }
    g.fillStyle = "rgba(52,38,22,0.75)";
    g.font = "800 19px Arial";
    g.textAlign = "left";
    g.fillText(pick(["JXN → ORD", "JXN → DTW", "JXN → CLE", "JXN → IND"]), 26, 52);
    for (let i = 0; i < 22; i++) {
      g.fillStyle = `rgba(60,44,26,${0.08 + rnd() * 0.16})`;
      g.fillRect(rnd() * w, h - rnd() * 40, rr(6, 30), rr(2, 6));
    }
    // crushed corner shading
    const corner = g.createLinearGradient(0, h - 60, 60, h);
    corner.addColorStop(0, "rgba(0,0,0,0)");
    corner.addColorStop(1, "rgba(40,28,16,0.35)");
    g.fillStyle = corner;
    g.fillRect(0, h - 60, 60, 60);
  });

let placardSeq = 0;
export function buildFreight(kind: FreightKind, height: number): THREE.Group {
  const g = new THREE.Group();
  let longLen = 0; // long loads: actual length, for end placards
  if (kind !== "long") g.add(buildPallet()); // long loads: own side-entry skid
  const top = 0.15;
  const loadH = Math.max(0.45, height - top);
  if (kind === "boxes") {
    // Tight, fully-supported stacking: every layer is a complete grid
    // that fills the pallet footprint (1.18 x 0.98, inside the 1.22 x
    // 1.02 deck) with hairline seams — no skipped cartons, no jitter,
    // no overhang, nothing floating. Pattern varies by skid.
    const layers = Math.max(2, Math.round(loadH / 0.42));
    const lh = loadH / layers;
    const pattern = pick([[2, 2], [3, 2], [2, 3], [3, 3]] as const);
    const [nx, nz] = pattern;
    const cw = 1.18 / nx, cd = 0.98 / nz;
    for (let l = 0; l < layers; l++) {
      for (let ix = 0; ix < nx; ix++) {
        for (let iz = 0; iz < nz; iz++) {
          // box() = chamfered edges: cartons read as crushed-edge
          // cardboard, not razor-sharp CG cubes
          g.add(box(
            cw - 0.008, lh - 0.006, cd - 0.008,
            new THREE.MeshStandardMaterial({
              map: cardboardTex(), roughness: 0.9, ...detailMaps(0.06),
            }),
            -0.59 + cw * (ix + 0.5),
            top + lh * (l + 0.5),
            -0.49 + cd * (iz + 0.5),
          ));
        }
      }
    }
    // stretch wrap sheen
    const wrap = rbox(1.19, loadH, 0.99,
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff, transparent: true, opacity: 0.14,
        roughness: 0.16, metalness: 0,
        clearcoat: lowDetail ? 0 : 1, clearcoatRoughness: 0.12,
        envMapIntensity: 1.7, // plastic film streaking the high-bays
      }), 0, top + loadH / 2, 0, 0.045);
    g.add(wrap);
    // cardboard corner protectors + stretch-wrap bands, square to the stack
    const edgeMat = mat(0x8a6a40, 0.9);
    for (const sx of [-0.588, 0.588]) {
      for (const sz of [-0.488, 0.488]) {
        g.add(cyl(0.028, 0.028, loadH, edgeMat, sx, top + loadH / 2, sz, 12));
      }
    }
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, transparent: true, opacity: 0.3, roughness: 0.3,
    });
    for (const fy of [0.22, 0.55, 0.88]) {
      g.add(rbox(1.2, 0.09, 1.0, bandMat, 0, top + loadH * fy, 0, 0.04));
    }
    // stretch-wrap wrinkles catching the light + two poly straps
    const wrinkleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, transparent: true, opacity: 0.2, roughness: 0.18,
    });
    for (let i = 0; i < 5; i++) {
      const wr = box(1.21, 0.035, 1.01, wrinkleMat,
        0, top + loadH * (0.14 + i * 0.19), 0);
      wr.rotation.y = (hash01(i * 7) - 0.5) * 0.02;
      g.add(wr);
    }
    for (const sx of [-0.36, 0.36]) {
      g.add(box(0.045, loadH + 0.02, 1.01, mat(0x2e6b46, 0.6),
        sx, top + loadH / 2, 0));
      g.add(box(0.07, 0.05, 0.1, MAT.darkSteel, sx, top + loadH + 0.02, -0.3));
    }
    g.add(rbox(1.17, 0.02, 0.97, mat(0xc9c2b4, 0.9), 0, top + loadH + 0.01, 0, 0.009));
  } else if (kind === "drums") {
    const drumColors = [0x2456a6, 0x37424e, 0x7a1f1f, 0x2e6b46, 0xd8d5cd, 0x8c5a1f];
    for (const sx of [-0.245, 0.245]) {
      for (const sz of [-0.245, 0.245]) {
        // mixed drums on one skid, like real chemical freight
        const drumMat = new THREE.MeshStandardMaterial({
          color: pick(drumColors), roughness: 0.42, metalness: 0.55,
        });
        const d = cyl(0.24, 0.24, loadH, drumMat, sx, top + loadH / 2, sz, 22);
        g.add(d);
        for (const fy of [0.25, 0.55, 0.82]) {
          const rib = new THREE.Mesh(
            new THREE.TorusGeometry(0.243, 0.012, 8, 28), drumMat,
          );
          rib.rotation.x = Math.PI / 2;
          rib.position.set(sx, top + loadH * fy, sz);
          g.add(rib);
        }
        // lid with rolled chime + two bung caps
        g.add(cyl(0.228, 0.228, 0.025, drumMat, sx, top + loadH + 0.008, sz, 24));
        const chime = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.014, 8, 28), drumMat);
        chime.rotation.x = Math.PI / 2;
        chime.position.set(sx, top + loadH + 0.015, sz);
        g.add(chime);
        g.add(cyl(0.035, 0.035, 0.03, MAT.darkSteel, sx + 0.13, top + loadH + 0.03, sz + 0.08, 12));
        g.add(cyl(0.025, 0.025, 0.028, MAT.darkSteel, sx - 0.14, top + loadH + 0.028, sz - 0.07, 12));
        // stencilled contents label facing out
        const dLabel = new THREE.Mesh(
          new THREE.PlaneGeometry(0.3, 0.2),
          new THREE.MeshStandardMaterial({
            map: signTexture(["UN1203", "55 GAL"], "#f5f3ec", "#222222"),
            roughness: 0.7,
          }),
        );
        dLabel.position.set(sx, top + loadH * 0.62, sz - 0.243);
        dLabel.rotation.y = Math.PI;
        g.add(dLabel);
        // rust weep under the chime + a forklift dent low on the shell
        g.add(box(0.05, loadH * 0.34, 0.012, mat(0x6e4526, 0.95),
          sx + 0.14, top + loadH * 0.8, sz - 0.238));
        g.add(ball(0.09, mat(0x2a2c30, 0.7, 0.4),
          sx - 0.16, top + loadH * 0.24, sz - 0.2, 1, 0.8, 0.45));
      }
    }
    // banding strap around all four drums
    g.add(box(1.0, 0.05, 1.0, mat(0x23262b, 0.6), 0, top + loadH * 0.42, 0));
  } else if (kind === "crate") {
    const crateMat = new THREE.MeshStandardMaterial({
      map: canvasTex(256, 256, (gg, w, h) => {
        gg.fillStyle = "#a8835c";
        gg.fillRect(0, 0, w, h);
        gg.strokeStyle = "rgba(70,48,24,0.8)";
        gg.lineWidth = 4;
        for (let i = 0; i <= 4; i++) {
          gg.beginPath(); gg.moveTo(0, (i * h) / 4); gg.lineTo(w, (i * h) / 4); gg.stroke();
        }
        gg.fillStyle = "#3a2a16";
        gg.font = "900 34px Arial";
        gg.textAlign = "center";
        gg.fillText("THIS SIDE UP", w / 2, 60);
        gg.font = "900 44px Arial";
        gg.fillText("↑ ↑", w / 2, 112);
        gg.fillStyle = "rgba(160,32,32,0.9)";
        gg.font = "900 36px Arial";
        gg.fillText("FRAGILE", w / 2, 178);
        gg.fillStyle = "#3a2a16";
        gg.font = "800 26px Arial";
        gg.fillText("NET 412 LB · JXN", w / 2, 222);
        for (let i = 0; i < 26; i++) {
          gg.fillStyle = `rgba(70,48,24,${0.1 + rnd() * 0.2})`;
          gg.fillRect(rnd() * w, h - rnd() * 34, rr(8, 36), rr(2, 6));
        }
      }),
      roughness: 0.9,
    });
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.16, loadH, 0.98), crateMat);
    crate.position.y = top + loadH / 2;
    crate.castShadow = true;
    crate.receiveShadow = true;
    g.add(crate);
    const batten = woodMaterial(0xcbb693);
    for (const sx of [-0.56, 0.56]) {
      g.add(box(0.07, loadH, 1.0, batten, sx, top + loadH / 2, 0));
    }
    g.add(box(1.18, 0.07, 1.0, batten, 0, top + loadH - 0.035, 0));
    g.add(box(1.18, 0.07, 1.0, batten, 0, top + 0.035, 0));
    // face battens + diagonal brace on both broad faces
    for (const sz of [-0.49, 0.49]) {
      for (const sx of [-0.52, 0, 0.52]) {
        g.add(box(0.09, loadH, 0.03, batten, sx, top + loadH / 2, sz));
      }
      for (const fy of [0.08, 0.5, 0.92]) {
        g.add(box(1.16, 0.09, 0.03, batten, 0, top + loadH * fy, sz));
      }
      const diagLen = Math.hypot(1.04, loadH * 0.84);
      const diag = box(0.09, diagLen, 0.025, batten, 0, top + loadH / 2, sz);
      diag.rotation.z = Math.atan2(1.04, loadH * 0.84) * (sz > 0 ? 1 : -1);
      g.add(diag);
    }
    // steel corner brackets + lag bolts
    for (const sx of [-0.56, 0.56]) {
      for (const sz of [-0.47, 0.47]) {
        for (const fy of [0.06, 0.94]) {
          g.add(box(0.1, 0.14, 0.1, MAT.darkSteel, sx, top + loadH * fy, sz));
        }
      }
    }
  } else if (kind === "machinery") {
    const machineMat = new THREE.MeshStandardMaterial({
      color: pick([0x2f6b4f, 0x8c2f26, 0x33526e]), roughness: 0.4, metalness: 0.6,
    });
    g.add(box(1.05, loadH * 0.55, 0.85, machineMat, 0, top + loadH * 0.28, 0));
    const motor = cyl(0.24, 0.24, 0.7, MAT.darkSteel, -0.15, top + loadH * 0.72, 0, 20);
    motor.rotation.z = Math.PI / 2;
    g.add(motor);
    for (let i = 0; i < 8; i++) {
      const fin = box(0.66, 0.03, 0.52, MAT.darkSteel, -0.15, top + loadH * 0.72, 0);
      fin.rotation.x = (i / 8) * Math.PI;
      g.add(fin);
    }
    g.add(box(0.34, loadH * 0.4, 0.5, machineMat, 0.36, top + loadH * 0.75, 0));
    g.add(cyl(0.07, 0.07, 0.2, MAT.chrome, 0.36, top + loadH * 0.9, 0.12, 12));
    // bolted skid rails, vent slots, control panel, lifting eyes, pipework
    for (const sz of [-0.36, 0.36]) {
      g.add(box(1.12, 0.09, 0.12, MAT.darkSteel, 0, top + 0.045, sz));
    }
    for (let i = 0; i < 6; i++) {
      g.add(box(0.5, 0.025, 0.02, MAT.darkSteel, -0.18, top + loadH * (0.18 + i * 0.06), -0.435));
    }
    g.add(rbox(0.3, 0.36, 0.05, MAT.blackPlastic, 0.36, top + loadH * 0.78, -0.27, 0.015));
    g.add(box(0.2, 0.12, 0.015, MAT.greenLamp, 0.36, top + loadH * 0.86, -0.3));
    for (let i = 0; i < 3; i++) {
      g.add(cyl(0.02, 0.02, 0.025,
        [MAT.redLamp, MAT.amberBeacon, MAT.greenLamp][i] as THREE.Material,
        0.28 + i * 0.08, top + loadH * 0.7, -0.3, 10));
    }
    for (const sx of [-0.42, 0.42]) {
      const eye = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 18), MAT.steel);
      eye.position.set(sx, top + loadH * 0.6, 0.3);
      g.add(eye);
    }
    g.add(hose(
      [[0.36, top + loadH * 0.92, 0.12], [0.1, top + loadH * 0.97, 0.3], [-0.2, top + loadH * 0.88, 0.28]],
      0.028, MAT.rubber,
    ));
    g.add(cyl(0.09, 0.09, 0.22, MAT.chrome, -0.42, top + loadH * 0.62, -0.28, 16));
    // shrink wrap
    const wrap = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, loadH, 1.0),
      new THREE.MeshStandardMaterial({
        color: 0xdfe8ee, transparent: true, opacity: 0.16, roughness: 0.3,
      }),
    );
    wrap.position.y = top + loadH / 2;
    g.add(wrap);
  } else if (kind === "tires") {
    const n = Math.max(2, Math.floor((loadH - 0.28) / 0.27) + 1);
    for (let i = 0; i < n; i++) {
      const tire = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.14, 14, 30), MAT.rubber,
      );
      tire.rotation.x = Math.PI / 2;
      tire.position.y = top + 0.14 + i * 0.27;
      tire.castShadow = true;
      g.add(tire);
      const sidewall = new THREE.Mesh(
        new THREE.TorusGeometry(0.4, 0.028, 8, 34), MAT.rubber,
      );
      sidewall.rotation.x = Math.PI / 2;
      sidewall.position.y = top + 0.14 + i * 0.27 + 0.1;
      g.add(sidewall);
      const treadGeo = new THREE.BoxGeometry(0.07, 0.16, 0.045);
      const tread = new THREE.InstancedMesh(treadGeo, MAT.rubber, 24);
      const tm = new THREE.Matrix4();
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        tm.compose(
          new THREE.Vector3(Math.cos(a) * 0.452, top + 0.14 + i * 0.27, Math.sin(a) * 0.452),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0.35)),
          new THREE.Vector3(1, 1, 1),
        );
        tread.setMatrixAt(k, tm);
      }
      g.add(tread);
      g.add(cyl(0.42, 0.42, 0.015, mat(0xa8835c, 0.92),
        0, top + 0.015 + i * 0.27, 0, 28));
      // raised white-letter ring + size sticker on the top tire
      if (i === n - 1) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.38, 0.016, 8, 36), mat(0xd8d5cd, 0.8));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = top + 0.14 + i * 0.27 + 0.125;
        g.add(ring);
        const sticker = new THREE.Mesh(
          new THREE.PlaneGeometry(0.3, 0.18),
          new THREE.MeshStandardMaterial({
            map: signTexture(["245/45R20", "99V · M+S"], "#f5f3ec", "#222222"),
            roughness: 0.7,
          }),
        );
        sticker.position.set(0, top + 0.14 + i * 0.27 + 0.06, -0.47);
        sticker.rotation.y = Math.PI;
        sticker.rotation.x = 0.35;
        g.add(sticker);
      }
    }
    const wrap = cyl(0.5, 0.5, loadH, new THREE.MeshStandardMaterial({
      color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.3,
    }), 0, top + loadH / 2, 0, 24);
    g.add(wrap);
  } else if (kind === "flat") {
    // flat skid: sheet goods / lumber bundle, low and stable —
    // the double-stackable one
    // sheet goods vary: plywood, drywall, or banded metal plate
    const sheetKind = pick(["plywood", "drywall", "plate"] as const);
    const sheetMat = sheetKind === "plywood" ? woodMaterial(0xd8c2a4)
      : sheetKind === "drywall" ? mat(0xe6e2d8, 0.95)
      : mat(0x7d858e, 0.35, 0.85);
    const sheetAlt = sheetKind === "plywood" ? woodMaterial(0xcbb693)
      : sheetKind === "drywall" ? mat(0xd8d2c4, 0.95)
      : mat(0x6b727a, 0.4, 0.85);
    const layers = Math.max(3, Math.round(loadH / 0.09));
    for (let l = 0; l < layers; l++) {
      g.add(box(1.18, 0.055, 0.98, l % 2 ? sheetMat : sheetAlt,
        0, top + 0.04 + l * (loadH / layers), 0));
    }
    // cardboard edge protectors under the banding
    for (const sx of [-0.57, 0.57]) {
      g.add(box(0.05, loadH, 0.99, mat(0x8a6a40, 0.92),
        sx, top + loadH / 2, 0));
    }
    for (const sx of [-0.4, 0.4]) {
      g.add(box(0.07, loadH + 0.04, 1.0, MAT.darkSteel, sx, top + loadH / 2, 0));
    }
    g.add(box(1.19, 0.03, 0.99, mat(0x2e6b46, 0.7), 0, top + loadH + 0.015, 0));
  } else if (kind === "long") {
    // LONG LOAD, SIDE ENTRY (David: "long loads we move it from the
    // sides not the front of the pallet"): the load runs ACROSS the
    // forks (length along X), fork openings on the long sides (±Z
    // faces) either side of centre, carried crosswise like real
    // pipe/lumber. Length capped so it fits across a trailer.
    const variant = pick(["pipes", "lumber", "crate"] as const);
    const len = rr(2.6, 2.95);
    longLen = len;
    const skidWood = woodMaterial(0xbfae96);
    const deckWood = woodMaterial(0xd8c2a4);
    // long skid: bottom runners + blocks + deck boards, channels
    // open through both long sides at x=±0.27
    for (const sz of [-0.32, 0.32]) {
      g.add(box(len, 0.025, 0.15, deckWood, 0, 0.013, sz));
    }
    for (const bx of [-len / 2 + 0.28, 0, len / 2 - 0.28]) {
      for (const sz of [-0.32, 0.32]) {
        g.add(box(0.2, 0.09, 0.15, skidWood, bx, 0.075, sz));
      }
    }
    for (const sz of [-0.36, -0.12, 0.12, 0.36]) {
      g.add(box(len, 0.025, 0.17, deckWood, 0, 0.135, sz));
    }
    const channelMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 1 });
    for (const sx of [-0.27, 0.27]) {
      g.add(box(0.36, 0.082, 0.82, channelMat, sx, 0.075, 0));
    }
    // fork-entry highlights on the LONG sides
    const hl = new THREE.Group();
    hl.name = "forkHighlights";
    const hlMat = new THREE.MeshBasicMaterial({
      color: 0xffb020, transparent: true, opacity: 0.95,
    });
    for (const fz of [-0.465, 0.465]) {
      for (const ox of [-0.27, 0.27]) {
        for (const oy of [0.009, 0.141]) {
          hl.add(box(0.42, 0.024, 0.016, hlMat, ox, oy, fz));
        }
        for (const sx of [-0.21, 0.21]) {
          hl.add(box(0.024, 0.156, 0.016, hlMat, ox + sx, 0.075, fz));
        }
      }
    }
    // edge strips inside the highlight group too (see buildPallet)
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0xff6200, roughness: 0.6, emissive: 0x5a2400, emissiveIntensity: 0.4,
    });
    for (const sz of [-0.458, 0.458]) {
      hl.add(box(len, 0.028, 0.012, edgeMat, 0, 0.148, sz));
    }
    hl.visible = false;
    g.add(hl);
    if (variant === "pipes") {
      const pipeMat = new THREE.MeshStandardMaterial({
        color: pick([0x8c2f26, 0x37424e, 0x2e6b46, 0x9aa1a8]),
        roughness: 0.4, metalness: 0.6,
      });
      for (let i = 0; i < 7; i++) {
        const pz = -0.24 + (i % 4) * 0.16;
        const py = top + 0.13 + Math.floor(i / 4) * 0.15;
        const pipe = cyl(0.072, 0.072, len, pipeMat, 0, py, pz, 14);
        pipe.rotation.z = Math.PI / 2;
        g.add(pipe);
        for (const ex of [-len / 2, len / 2]) {
          // hollow bore: dark inner disc + rolled rim ring
          const bore = cyl(0.058, 0.058, 0.02, mat(0x0c0d0f, 1), ex, py, pz, 14);
          bore.rotation.z = Math.PI / 2;
          g.add(bore);
          const rim = new THREE.Mesh(
            new THREE.TorusGeometry(0.066, 0.011, 8, 18), pipeMat);
          rim.position.set(ex + (ex > 0 ? 0.008 : -0.008), py, pz);
          rim.rotation.y = Math.PI / 2;
          g.add(rim);
        }
      }
    } else if (variant === "lumber") {
      const boardMat = woodMaterial(0xd8b98a);
      const layers = Math.max(3, Math.round(loadH / 0.11));
      for (let l = 0; l < layers; l++) {
        for (const sz of [-0.19, 0, 0.19]) {
          g.add(box(len - (l % 2) * 0.12, 0.085, 0.17, boardMat,
            (l % 2 ? 0.05 : -0.05), top + 0.06 + l * 0.1, sz));
        }
      }
    } else {
      const crateMat = woodMaterial(0xc9a86f);
      g.add(box(len, loadH * 0.82, 0.58, crateMat, 0, top + loadH * 0.41, 0));
      for (const bx of [-len / 2 + 0.2, -len / 6, len / 6, len / 2 - 0.2]) {
        g.add(box(0.09, loadH * 0.88, 0.64, woodMaterial(0xa8835c),
          bx, top + loadH * 0.44, 0));
      }
      g.add(box(len, 0.06, 0.62, woodMaterial(0xb08a56), 0, top + loadH * 0.85, 0));
    }
    // steel banding + red end flags (long-load warning, both ends)
    for (const bx of [-len / 3, len / 3]) {
      g.add(box(0.05, loadH * 0.95, 0.68, MAT.darkSteel, bx, top + loadH * 0.45, 0));
    }
    for (const ex of [-len / 2 - 0.07, len / 2 + 0.07]) {
      const flag = box(0.015, 0.2, 0.3,
        new THREE.MeshStandardMaterial({
          color: 0xd92b32, roughness: 0.8,
          emissive: 0x8a1218, emissiveIntensity: 0.85,
        }), ex, top + loadH * 0.55, 0);
      g.add(flag);
      g.add(box(0.017, 0.05, 0.3, MAT.whitePaint,
        ex, top + loadH * 0.55, 0));
    }
  } else {
    // totes
    const toteMat = new THREE.MeshStandardMaterial({
      color: pick([0x1f4e79, 0x595959, 0x7a3b12]), roughness: 0.65,
    });
    const layers = Math.max(2, Math.round(loadH / 0.34));
    for (let l = 0; l < layers; l++) {
      const lh = loadH / layers;
      const tote = rbox(1.08, lh - 0.012, 0.88, toteMat, 0, top + lh * (l + 0.5), 0, 0.03);
      g.add(tote);
      g.add(rbox(1.14, 0.05, 0.94, MAT.darkSteel, 0, top + lh * (l + 1) - 0.025, 0, 0.02));
      // moulded ribs, hand-holds, lid latches, contents label
      for (let i = 0; i < 7; i++) {
        const rx = -0.45 + i * 0.15;
        g.add(box(0.035, lh - 0.09, 0.025, toteMat, rx, top + lh * (l + 0.5), -0.45));
        g.add(box(0.035, lh - 0.09, 0.025, toteMat, rx, top + lh * (l + 0.5), 0.45));
      }
      for (const sx of [-0.55, 0.55]) {
        g.add(rbox(0.03, 0.07, 0.34, MAT.blackPlastic, sx, top + lh * (l + 0.72), 0, 0.012));
      }
      for (const sx of [-0.34, 0.34]) {
        g.add(box(0.09, 0.11, 0.03, MAT.chrome, sx, top + lh * (l + 0.9), -0.465));
      }
      const tLabel = new THREE.Mesh(
        new THREE.PlaneGeometry(0.34, 0.16),
        new THREE.MeshStandardMaterial({
          map: signTexture(["PARTS", "BIN " + (l + 1)], "#f5f3ec", "#222222"),
          roughness: 0.7,
        }),
      );
      tLabel.position.set(-0.3, top + lh * (l + 0.48), -0.468);
      tLabel.rotation.y = Math.PI;
      g.add(tLabel);
    }
  }
  // PRO placards on ALL FOUR sides (David), exactly one per side,
  // visible from the moment the skid exists — real freight arrives
  // labelled; scanning reads the placard, it doesn't create it.
  // Every skid gets its OWN PRO number + barcode (no duplicates),
  // derived from a build counter so the shared co-op RNG stream
  // is untouched. The four planes share one material/geometry and
  // are excluded from the merge below by name, so no second copy
  // ever gets baked into the merged mesh.
  const placards = new THREE.Group();
  placards.name = "proLabels";
  const seq = ++placardSeq;
  const proNo = `884-${String(2200 + seq * 37 % 700).padStart(4, "0")}-${seq % 10}`;
  const placardMat = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 180, (gg, w, h) => {
      gg.fillStyle = "#ffffff";
      gg.fillRect(0, 0, w, h);
      gg.fillStyle = "#4d148c";
      gg.fillRect(0, 0, w, 44);
      gg.fillStyle = "#fff";
      gg.font = "900 30px Arial";
      gg.fillText("FREIGHTLINE", 12, 33);
      gg.fillStyle = "#111";
      for (let i = 0; i < 26; i++) {
        gg.fillRect(14 + i * 8.6, 96,
          hash01(seq * 131 + i * 7) > 0.5 ? 4.6 : 2.2, 62);
      }
      gg.font = "700 24px Arial";
      gg.fillText(`PRO ${proNo}`, 14, 82);
      gg.fillStyle = "#ff6200";
      gg.fillRect(0, h - 14, w, 14);
    }),
    roughness: 0.7,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  // half-extents of the LOAD surface each kind actually presents,
  // + ~12mm so the placard sits on the wrap/face, never buried in
  // it and never floating off it (long ends use the real length;
  // tires are round, so the placard tangents the stack)
  const halfW = kind === "long" ? longLen / 2 + 0.012
    : kind === "crate" ? 0.607
    : kind === "totes" ? 0.582
    : kind === "drums" || kind === "tires" ? 0.497
    : kind === "machinery" ? 0.612 : 0.607;
  const halfD = kind === "long" ? 0.432
    : kind === "crate" ? 0.517
    : kind === "totes" ? 0.482
    : kind === "drums" || kind === "tires" ? 0.497
    : kind === "machinery" ? 0.512 : 0.507;
  // placard shrinks on low loads so it always fits ON the load,
  // and its centre stays inside the load band
  const placardH = Math.min(0.24, Math.max(0.13, loadH * 0.55));
  const placardW = placardH * 1.42;
  const placardY = Math.min(
    Math.max(top + placardH / 2 + 0.03, Math.min(0.85, height - 0.3)),
    top + loadH - placardH / 2 - 0.02);
  const placardGeo = new THREE.PlaneGeometry(placardW, placardH);
  // front/back placards sit right-of-centre, side placards
  // rear-of-centre: the engine's hazmat diamond takes the other
  // half of each face, so the two never overlap
  const off = kind === "long" ? 0.45 : 0.18;
  for (const [px, pz, ry] of [
    [off, -halfD, Math.PI], [-off, halfD, 0],
    [-halfW, -0.14, -Math.PI / 2],
    [halfW, -0.14, Math.PI / 2],
  ] as const) {
    const p = new THREE.Mesh(placardGeo, placardMat);
    p.position.set(px, placardY, pz);
    p.rotation.y = ry;
    placards.add(p);
  }
  g.add(placards);
  // modeling swarm: corner edge-protectors, strap buckles and a
  // document pouch on boxy freight (round/long loads keep their
  // own banding) — sits on the same surface the placards use
  if (!lowDetail && kind !== "drums" && kind !== "tires" && kind !== "long") {
    const surfW = halfW - 0.012;
    const surfD = halfD - 0.012;
    const protector = mat(0x8a6a40, 0.92);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(box(0.055, loadH * 0.96, 0.014, protector,
          sx * (surfW - 0.028), top + loadH / 2, sz * (surfD + 0.004)));
        g.add(box(0.014, loadH * 0.96, 0.055, protector,
          sx * (surfW + 0.004), top + loadH / 2, sz * (surfD - 0.028)));
      }
      // strap buckle + tensioner on front/back faces
      for (const sz of [-1, 1]) {
        g.add(rbox(0.09, 0.13, 0.03, MAT.darkSteel,
          sx * surfW * 0.66, top + loadH * 0.62, sz * (surfD + 0.012), 0.01));
        g.add(box(0.05, 0.05, 0.014, MAT.chrome,
          sx * surfW * 0.66, top + loadH * 0.62, sz * (surfD + 0.03)));
      }
    }
    // clear document pouch beside the front placard
    const pouch = box(0.2, 0.26, 0.012,
      new THREE.MeshStandardMaterial({
        color: 0xdfe8ee, roughness: 0.25, transparent: true, opacity: 0.55,
      }), -surfW * 0.55, placardY, -(surfD + 0.008));
    pouch.castShadow = false;
    g.add(pouch);
    g.add(box(0.17, 0.22, 0.006, MAT.whitePaint,
      -surfW * 0.55, placardY, -(surfD + 0.004)));
  }
  // engine reads these to place hazmat diamonds on the same faces
  g.userData.placardHalf = [halfW, halfD];
  g.userData.placardY = placardY;
  mergeStaticMeshes(g, new Set([placards]));
  g.add(contactShadow(kind === "long" ? 3.3 : 1.65,
    kind === "long" ? 1.35 : 1.45, 0.3));
  return g;
}

// ---------------------------------------------------------- customer rigs
export interface CustomerRig {
  group: THREE.Group;
  kind: "pickup" | "trailer";
  bed: { cz: number; halfW: number; halfD: number; floorY: number };
  wheels: THREE.Mesh[];
}

function roadWheel(r: number, w: number): THREE.Mesh {
  const g = new THREE.Group();
  const tire = cyl(r, r, w, MAT.rubber, 0, 0, 0, 26);
  tire.rotation.z = Math.PI / 2;
  g.add(tire);
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.8, r * 0.04, 8, 30), MAT.rubber);
    ring.position.x = s * (w / 2 + 0.002);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
    // five-spoke alloy face
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spoke = box(0.03, r * 0.52, r * 0.2, MAT.chrome,
        s * (w / 2 + 0.008), Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3);
      spoke.rotation.x = -a;
      g.add(spoke);
    }
    const hubCap = cyl(r * 0.17, r * 0.17, 0.035, MAT.darkSteel, s * (w / 2 + 0.01), 0, 0, 14);
    hubCap.rotation.z = Math.PI / 2;
    g.add(hubCap);
  }
  const hub = cyl(r * 0.55, r * 0.55, w + 0.01, MAT.darkSteel, 0, 0, 0, 18);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  const treadGeo = new THREE.BoxGeometry(w * 0.92, 0.028, r * 0.26);
  const tread = new THREE.InstancedMesh(treadGeo, MAT.rubber, 22);
  const tm = new THREE.Matrix4();
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    tm.compose(
      new THREE.Vector3(0, Math.cos(a) * (r + 0.004), Math.sin(a) * (r + 0.004)),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-a, (i % 2 ? 1 : -1) * 0.3, 0, "YXZ")),
      new THREE.Vector3(1, 1, 1),
    );
    tread.setMatrixAt(i, tm);
  }
  g.add(tread);
  const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.001, 0.001), MAT.rubber);
  wrap.add(g);
  return wrap;
}

const glassMat = new THREE.MeshStandardMaterial({
  color: 0x1a2733, roughness: 0.07, metalness: 0.4, envMapIntensity: 1.7,
});

/** Customer pickup, nose toward -Z, open bed at the rear (+Z). */
export function buildPickup(color: number): CustomerRig {
  const g = new THREE.Group();
  const paint = paintMat(color, 0.3);
  const wheels: THREE.Mesh[] = [];
  for (const sx of [-0.88, 0.88]) {
    for (const zz of [-1.75, 1.72]) {
      const w = roadWheel(0.39, 0.28);
      w.position.set(sx, 0.39, zz);
      g.add(w);
      wheels.push(w);
    }
  }
  g.add(rbox(1.96, 0.52, 5.3, paint, 0, 0.68, 0, 0.14)); // lower body
  const hood = rbox(1.9, 0.3, 1.25, paint, 0, 1.0, -2.05, 0.12);
  hood.rotation.x = 0.07; // nose slopes down
  g.add(hood);
  g.add(rbox(1.86, 0.78, 1.85, paint, 0, 1.32, -0.85, 0.16)); // cab
  g.add(rbox(1.7, 0.52, 1.7, glassMat, 0, 1.42, -0.85, 0.14)); // glasshouse
  const shield = rbox(1.62, 0.62, 0.06, glassMat, 0, 1.44, -1.72, 0.03);
  shield.rotation.x = 0.42; // raked windshield
  g.add(shield);
  g.add(rbox(1.88, 0.09, 1.9, paint, 0, 1.74, -0.85, 0.045)); // roof
  // open bed: floor + walls + tailgate down flat
  g.add(rbox(1.72, 0.07, 2.15, MAT.darkSteel, 0, 0.84, 1.5, 0.03));
  for (const sx of [-0.9, 0.9]) {
    g.add(rbox(0.09, 0.52, 2.3, paint, sx, 1.12, 1.42, 0.04));
    g.add(rbox(0.14, 0.06, 2.3, MAT.blackPlastic, sx, 1.4, 1.42, 0.028));
  }
  g.add(rbox(1.86, 0.52, 0.09, paint, 0, 1.12, 0.32, 0.04)); // bed front wall
  const tailgate = rbox(1.8, 0.05, 0.55, paint, 0, 0.86, 2.85, 0.024);
  g.add(tailgate);
  for (const sx of [-0.72, 0.72]) {
    g.add(box(0.34, 0.16, 0.06, MAT.headlamp, sx, 0.92, -2.66));
    g.add(box(0.3, 0.34, 0.06, MAT.redLamp, sx * 1.18, 1.05, 2.62));
  }
  g.add(rbox(1.9, 0.22, 0.14, MAT.chrome, 0, 0.42, -2.68, 0.07));
  g.add(rbox(1.9, 0.2, 0.14, MAT.chrome, 0, 0.45, 2.68, 0.07));
  const plate = box(0.44, 0.22, 0.02, MAT.whitePaint, 0, 0.62, 2.76);
  g.add(plate);
  // grille, door seams/handles, mirrors, arches, bed ribs, tailgate cables
  g.add(rbox(1.15, 0.34, 0.06, MAT.darkSteel, 0, 0.86, -2.67, 0.03));
  for (let i = 0; i < 4; i++) {
    g.add(box(1.05, 0.035, 0.02, MAT.chrome, 0, 0.74 + i * 0.085, -2.705));
  }
  for (const sx of [-1, 1]) {
    g.add(box(0.02, 0.78, 0.025, MAT.darkSteel, sx * 0.945, 1.05, -1.72));
    g.add(box(0.02, 0.78, 0.025, MAT.darkSteel, sx * 0.945, 1.05, 0.02));
    g.add(rbox(0.03, 0.045, 0.22, MAT.chrome, sx * 0.95, 1.18, -0.25, 0.012));
    g.add(rodBetween(
      new THREE.Vector3(sx * 0.93, 1.42, -1.62), new THREE.Vector3(sx * 1.08, 1.46, -1.66),
      0.018, MAT.blackPlastic,
    ));
    g.add(rbox(0.05, 0.24, 0.15, MAT.blackPlastic, sx * 1.1, 1.44, -1.66, 0.02));
    g.add(box(0.02, 0.2, 0.11, MAT.chrome, sx * 1.075, 1.44, -1.66));
    for (const wz of [-1.75, 1.72]) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.47, 0.055, 8, 20, Math.PI), MAT.blackPlastic,
      );
      arch.position.set(sx * 0.96, 0.42, wz);
      arch.rotation.y = Math.PI / 2;
      g.add(arch);
    }
    g.add(rbox(0.16, 0.05, 1.1, MAT.darkSteel, sx * 0.98, 0.34, -0.85, 0.015)); // step bar
    g.add(rodBetween(
      new THREE.Vector3(sx * 0.86, 1.05, 2.55), new THREE.Vector3(sx * 0.86, 0.9, 3.05),
      0.012, MAT.steel,
    ));
  }
  for (let i = 0; i < 7; i++) {
    g.add(box(0.09, 0.025, 2.05, MAT.steel, -0.72 + i * 0.24, 0.885, 1.5));
  }
  for (const sx of [-0.55, 0.55]) {
    g.add(box(0.16, 0.05, 0.05, MAT.darkSteel, sx, 1.0, 0.4)); // tie-downs
  }
  mergeStaticMeshes(g, new Set<THREE.Object3D>(wheels));
  return {
    group: g, kind: "pickup",
    bed: { cz: 1.5, halfW: 0.8, halfD: 1.0, floorY: 0.88 },
    wheels,
  };
}

/** Customer SUV towing a utility trailer, nose toward -Z, trailer bed rear. */
export function buildCarTrailer(color: number): CustomerRig {
  const g = new THREE.Group();
  const paint = paintMat(color, 0.3);
  const wheels: THREE.Mesh[] = [];
  for (const sx of [-0.86, 0.86]) {
    for (const zz of [-2.75, -1.15]) {
      const w = roadWheel(0.37, 0.26);
      w.position.set(sx, 0.37, zz);
      g.add(w);
      wheels.push(w);
    }
  }
  g.add(rbox(1.9, 0.62, 3.1, paint, 0, 0.72, -1.95, 0.16));
  g.add(rbox(1.76, 0.62, 2.2, glassMat, 0, 1.32, -1.95, 0.16));
  const suvShield = rbox(1.64, 0.66, 0.06, glassMat, 0, 1.34, -3.02, 0.03);
  suvShield.rotation.x = 0.45;
  g.add(suvShield);
  g.add(rbox(1.84, 0.09, 2.35, paint, 0, 1.66, -1.95, 0.045));
  const suvHood = rbox(1.84, 0.34, 0.85, paint, 0, 0.98, -3.35, 0.13);
  suvHood.rotation.x = 0.1;
  g.add(suvHood);
  for (const sx of [-0.68, 0.68]) {
    g.add(box(0.32, 0.15, 0.06, MAT.headlamp, sx, 0.88, -3.52));
    g.add(box(0.28, 0.3, 0.06, MAT.redLamp, sx * 1.22, 0.95, -0.42));
  }
  // hitch + tongue
  const tongue = box(0.09, 0.09, 1.15, MAT.darkSteel, 0, 0.42, 0.05);
  g.add(tongue);
  // utility trailer: deck, rails, fenders, ramp gate down at rear
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x6e5638, roughness: 0.9 });
  g.add(rbox(1.8, 0.07, 2.7, deckMat, 0, 0.52, 1.95, 0.03));
  g.add(box(1.86, 0.1, 2.76, MAT.darkSteel, 0, 0.45, 1.95));
  for (const sx of [-0.88, 0.88]) {
    const w = roadWheel(0.32, 0.2);
    w.position.set(sx, 0.32, 2.15);
    g.add(w);
    wheels.push(w);
    g.add(rbox(0.16, 0.3, 0.85, MAT.darkSteel, sx, 0.62, 2.15, 0.07)); // fender
    // side rails
    g.add(box(0.05, 0.05, 2.7, MAT.steel, sx * 0.98, 1.02, 1.95));
    for (let i = 0; i < 4; i++) {
      g.add(box(0.05, 0.5, 0.05, MAT.steel, sx * 0.98, 0.78, 0.75 + i * 0.8));
    }
  }
  g.add(box(1.8, 0.05, 0.05, MAT.steel, 0, 1.02, 0.62)); // front rail
  // SUV grille, seams, mirrors, roof rails, arches
  g.add(rbox(1.05, 0.3, 0.06, MAT.darkSteel, 0, 0.82, -3.72, 0.03));
  for (const sx of [-1, 1]) {
    g.add(box(0.02, 0.72, 0.025, MAT.darkSteel, sx * 0.915, 1.02, -2.95));
    g.add(box(0.02, 0.72, 0.025, MAT.darkSteel, sx * 0.915, 1.02, -1.0));
    g.add(rbox(0.03, 0.045, 0.2, MAT.chrome, sx * 0.92, 1.14, -1.3, 0.012));
    g.add(rbox(0.05, 0.22, 0.14, MAT.blackPlastic, sx * 1.04, 1.38, -2.85, 0.02));
    g.add(box(0.045, 0.045, 2.0, MAT.chrome, sx * 0.72, 1.76, -1.95));
    for (const wz of [-2.75, -1.15]) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.05, 8, 20, Math.PI), MAT.blackPlastic,
      );
      arch.position.set(sx * 0.93, 0.4, wz);
      arch.rotation.y = Math.PI / 2;
      g.add(arch);
    }
  }
  // hitch ball, safety chains, trailer jack with wheel
  g.add(ball(0.055, MAT.chrome, 0, 0.5, -0.42));
  for (const sx of [-1, 1]) {
    g.add(hose(
      [[sx * 0.18, 0.42, -0.42], [sx * 0.3, 0.26, 0.05], [sx * 0.12, 0.42, 0.5]],
      0.014, MAT.steel,
    ));
  }
  g.add(cyl(0.035, 0.035, 0.62, MAT.steel, 0.34, 0.42, 0.62, 12));
  const jackWheel = cyl(0.11, 0.11, 0.06, MAT.rubber, 0.34, 0.11, 0.62, 16);
  jackWheel.rotation.z = Math.PI / 2;
  g.add(jackWheel);
  g.add(rodBetween(
    new THREE.Vector3(0.34, 0.74, 0.62), new THREE.Vector3(0.52, 0.82, 0.62),
    0.014, MAT.steel,
  ));
  // deck planks with gaps + tie-down rings
  for (let i = 0; i < 6; i++) {
    g.add(box(0.26, 0.025, 2.62, woodMaterial(i % 2 ? 0xe2d2b8 : 0xffffff),
      -0.72 + i * 0.29, 0.565, 1.95));
  }
  for (const sx of [-0.78, 0.78]) {
    for (const zz of [0.85, 3.05]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 16), MAT.steel);
      ring.position.set(sx, 0.6, zz);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
    }
  }
  // mesh ramp gate down at the rear
  const gate = new THREE.Group();
  gate.position.set(0, 0.52, 3.32);
  gate.rotation.x = 0.52;
  for (const sx of [-0.85, 0.85]) {
    gate.add(box(0.055, 0.055, 0.95, MAT.darkSteel, sx, 0, 0.46));
  }
  for (let i = 0; i < 5; i++) {
    gate.add(box(1.74, 0.04, 0.04, MAT.darkSteel, 0, 0, 0.06 + i * 0.21));
  }
  for (let i = 0; i < 9; i++) {
    gate.add(box(0.028, 0.028, 0.9, MAT.steel, -0.76 + i * 0.19, 0.012, 0.46));
  }
  g.add(gate);
  for (const sx of [-0.8, 0.8]) {
    g.add(box(0.2, 0.14, 0.05, MAT.redLamp, sx, 0.5, 3.34));
  }
  mergeStaticMeshes(g, new Set<THREE.Object3D>(wheels));
  return {
    group: g, kind: "trailer",
    bed: { cz: 1.95, halfW: 0.82, halfD: 1.28, floorY: 0.56 },
    wheels,
  };
}

/** Garage accessories (David: pimp it out) — same kit fits the
 *  lift and every aircraft, anchored per vehicle in rig-local
 *  space. Accent-coloured parts use a material named
 *  "custom-accent" so the garage repaints them live. */
export const ACCESSORIES: Array<{ id: string; label: string }> = [
  { id: "lightbar", label: "💡 LED light bar" },
  { id: "underglow", label: "🌈 Neon underglow" },
  { id: "flag", label: "🚩 Pennant flag" },
  { id: "streamers", label: "🎀 Streamers" },
  { id: "spoiler", label: "🏎 Rear spoiler" },
  { id: "stack", label: "✨ Chrome stack" },
];

export function buildAccessories(
  vehicle: string,
): Map<string, THREE.Group> {
  const aircraftKit = buildAircraftAccessories(vehicle);
  if (aircraftKit) return aircraftKit;
  const accent = new THREE.MeshStandardMaterial({
    color: 0xff6200, roughness: 0.35, metalness: 0.25,
    emissive: 0xff6200, emissiveIntensity: 0.35,
  });
  accent.name = "custom-accent";
  const glow = new THREE.MeshBasicMaterial({
    color: 0xff6200, transparent: true, opacity: 0.5,
    side: THREE.DoubleSide, depthWrite: false,
  });
  glow.name = "custom-accent";
  const chrome = MAT.chrome;
  const dark = mat(0x1c1f24, 0.5, 0.5);
  // anchors: [lightbar, underglow, flag, streamerL, spoiler, stack]
  const A: Record<string, Array<[number, number, number]>> = {
    lift: [[0, 2.2, -0.52], [0, 0.04, 0.2], [0.48, 1.45, 1.42],
      [0.52, 2.05, -0.55], [0, 1.34, 1.58], [0.62, 1.1, 0.95]],
    quad: [[0, 0.24, -0.3], [0, -0.24, 0], [0, 0.28, 0.36],
      [0.46, 0, 0.3], [0, 0.26, 0.44], [0.32, 0.08, 0.26]],
    heli: [[0, 0.52, -0.42], [0, -0.78, 0.05], [0, 0.72, 1.56],
      [0.42, -0.55, 0.5], [0, 0.34, 1.42], [0.44, 0.22, 0.42]],
    bubble: [[0, 0.58, -0.3], [0, -0.78, 0], [0, 0.82, 2.42],
      [0.4, -0.58, 0.45], [0, 0.42, 2.2], [0.4, 0.3, 0.5]],
    huey: [[0, 0.62, -0.55], [0, -0.84, 0.05], [0, 0.95, 2.55],
      [0.5, -0.6, 0.55], [0, 0.5, 2.3], [0.52, 0.3, 0.55]],
    plane: [[0, 0.36, -0.08], [0, -0.32, 0.1], [0, 0.48, 0.98],
      [1.08, 0.26, 0.06], [0, 0.34, 0.98], [0.24, 0.02, -0.38]],
  };
  const at = A[vehicle] ?? A.lift as Array<[number, number, number]>;
  const S = vehicle === "lift" ? 1 : 0.62; // accessory scale
  const parts = new Map<string, THREE.Group>();
  const mk = (id: string, i: number) => {
    const g = new THREE.Group();
    const p = at[i] ?? [0, 0, 0];
    g.position.set(p[0], p[1], p[2]);
    g.visible = false;
    parts.set(id, g);
    return g;
  };
  // LED light bar
  {
    const g = mk("lightbar", 0);
    g.add(rbox(1.05 * S, 0.09 * S, 0.12 * S, dark, 0, 0, 0, 0.02));
    for (let i = -2; i <= 2; i++) {
      const led = ball(0.045 * S, new THREE.MeshStandardMaterial({
        color: 0xffffff, emissive: 0xcfe8ff, emissiveIntensity: 3,
      }), i * 0.2 * S, 0, -0.07 * S);
      g.add(led);
      const halo = glowSprite(0.34 * S, 0xbfdcff, 0.5);
      halo.position.set(i * 0.2 * S, 0, -0.1 * S);
      g.add(halo);
    }
    for (const sx of [-1, 1]) {
      g.add(box(0.05 * S, 0.16 * S, 0.05 * S, dark,
        sx * 0.42 * S, -0.1 * S, 0));
    }
  }
  // neon underglow: glowing pool under the vehicle
  {
    const g = mk("underglow", 1);
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(1.05 * S, 28), glow);
    pool.rotation.x = -Math.PI / 2;
    pool.scale.set(1, 1.7, 1);
    g.add(pool);
    const stripGlow = box(0.7 * S, 0.04 * S, 1.4 * S, accent, 0, 0.05, 0);
    g.add(stripGlow);
  }
  // pennant flag on a whip pole
  {
    const g = mk("flag", 2);
    g.add(cyl(0.016 * S, 0.016 * S, 1.15 * S, chrome, 0, 0.5 * S, 0, 8));
    g.add(ball(0.04 * S, accent, 0, 1.1 * S, 0));
    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0);
    flagShape.lineTo(0.62 * S, -0.11 * S);
    flagShape.lineTo(0, -0.24 * S);
    flagShape.closePath();
    const flag = new THREE.Mesh(
      new THREE.ShapeGeometry(flagShape),
      new THREE.MeshStandardMaterial({
        color: 0xff6200, roughness: 0.7, side: THREE.DoubleSide,
      }));
    (flag.material as THREE.MeshStandardMaterial).name = "custom-accent";
    flag.position.set(0.02, 1.06 * S, 0);
    g.add(flag);
  }
  // streamers: ribbon tails both sides
  {
    const g = mk("streamers", 3);
    const p = at[3] ?? [0.5, 0, 0];
    for (const sx of [-1, 1]) {
      const base = new THREE.Group();
      base.position.set(sx * Math.abs(p[0]) - p[0], 0, 0);
      for (let i = 0; i < 3; i++) {
        const rib = box(0.05 * S, 0.02, 0.85 * S, accent,
          (i - 1) * 0.07 * S, -0.05 * i * S, 0.42 * S);
        rib.rotation.y = (i - 1) * 0.16;
        rib.rotation.x = 0.12;
        base.add(rib);
      }
      g.add(base);
    }
  }
  // rear spoiler on two uprights
  {
    const g = mk("spoiler", 4);
    const wing = rbox(1.15 * S, 0.05 * S, 0.3 * S, accent, 0, 0.16 * S, 0, 0.02);
    wing.rotation.x = -0.18;
    g.add(wing);
    for (const sx of [-1, 1]) {
      g.add(box(0.05 * S, 0.2 * S, 0.16 * S, dark,
        sx * 0.42 * S, 0.02, 0));
      g.add(box(0.03 * S, 0.16 * S, 0.32 * S, accent,
        sx * 0.58 * S, 0.16 * S, 0));
    }
  }
  // chrome exhaust stack with rain cap
  {
    const g = mk("stack", 5);
    g.add(cyl(0.055 * S, 0.065 * S, 1.25 * S, chrome, 0, 0.45 * S, 0, 14));
    g.add(cyl(0.075 * S, 0.075 * S, 0.12 * S, accent, 0, 0.1 * S, 0, 14));
    const cap = cyl(0.001, 0.09 * S, 0.12 * S, chrome, 0.05 * S, 1.12 * S, 0, 14);
    cap.rotation.z = -0.5;
    g.add(cap);
  }
  return parts;
}

/** Aircraft accessory kits (David: different from the forklift's).
 *  Drone / heli / plane each get their own pimp parts. */
export const ACCESSORY_SETS: Record<
  string, Array<{ id: string; label: string }>
> = {
  lift: ACCESSORIES,
  quad: [
    { id: "propguards", label: "⭕ Prop guards" },
    { id: "antennas", label: "📡 FPV antenna array" },
    { id: "armleds", label: "💡 LED arm strips" },
    { id: "gimbal", label: "🎥 Cinema gimbal" },
    { id: "bigbattery", label: "🔋 Extended battery" },
    { id: "legs", label: "🦵 Tall landing legs" },
  ],
  heli: [
    { id: "searchlight", label: "🔦 Searchlight" },
    { id: "flir", label: "🎯 FLIR turret" },
    { id: "pods", label: "🚀 Rocket pods" },
    { id: "bench", label: "🪑 External benches" },
    { id: "floats", label: "🛟 Float pontoons" },
    { id: "hoist", label: "🪝 Rescue hoist" },
  ],
  bubble: [
    { id: "searchlight", label: "🔦 Searchlight" },
    { id: "flir", label: "🎯 FLIR turret" },
    { id: "pods", label: "🚀 Rocket pods" },
    { id: "bench", label: "🪑 External benches" },
    { id: "floats", label: "🛟 Float pontoons" },
    { id: "hoist", label: "🪝 Rescue hoist" },
  ],
  huey: [
    { id: "searchlight", label: "🔦 Searchlight" },
    { id: "flir", label: "🎯 FLIR turret" },
    { id: "pods", label: "🚀 Rocket pods" },
    { id: "bench", label: "🪑 External benches" },
    { id: "floats", label: "🛟 Float pontoons" },
    { id: "hoist", label: "🪝 Rescue hoist" },
  ],
  plane: [
    { id: "tiptanks", label: "⛽ Wing tip tanks" },
    { id: "droptank", label: "💣 Belly drop tank" },
    { id: "smoke", label: "💨 Smoke system" },
    { id: "spinner", label: "✨ Chrome spinner" },
    { id: "wheelpants", label: "🎨 Accent wheel pants" },
    { id: "exhausts", label: "🔥 Side exhausts" },
  ],
};

function buildAircraftAccessories(
  vehicle: string,
): Map<string, THREE.Group> | null {
  if (vehicle === "lift") return null;
  const accent = new THREE.MeshStandardMaterial({
    color: 0xff6200, roughness: 0.35, metalness: 0.25,
    emissive: 0xff6200, emissiveIntensity: 0.35,
  });
  accent.name = "custom-accent";
  const dark = mat(0x1c1f24, 0.5, 0.5);
  const olive = mat(0x4c5548, 0.5, 0.3);
  const parts = new Map<string, THREE.Group>();
  const mk = (id: string, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.visible = false;
    parts.set(id, g);
    return g;
  };
  if (vehicle === "quad") {
    const guards = mk("propguards", 0, 0.06, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.24, 0.025, 8, 28), accent);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(sx * 0.34, 0.02, sz * 0.34);
        guards.add(ring);
        guards.add(rodBetween(
          new THREE.Vector3(sx * 0.12, 0, sz * 0.12),
          new THREE.Vector3(sx * 0.34, 0.02, sz * 0.34), 0.014, dark));
      }
    }
    const ants = mk("antennas", 0, 0.16, 0.18);
    for (const sx of [-1, 1]) {
      ants.add(rodBetween(
        new THREE.Vector3(sx * 0.06, 0, 0),
        new THREE.Vector3(sx * 0.2, 0.34, 0.14), 0.012, dark));
      ants.add(ball(0.045, accent, sx * 0.2, 0.36, 0.15));
    }
    ants.add(cyl(0.05, 0.07, 0.12, dark, 0, 0.08, 0.05, 12));
    const leds = mk("armleds", 0, -0.02, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const strip = box(0.3, 0.025, 0.05, accent,
          sx * 0.24, -0.03, sz * 0.24);
        strip.rotation.y = sx * sz * Math.PI / 4;
        leds.add(strip);
        const halo = glowSprite(0.4, 0xff6200, 0.45);
        halo.position.set(sx * 0.36, -0.04, sz * 0.36);
        leds.add(halo);
      }
    }
    const gim = mk("gimbal", 0, -0.16, -0.3);
    gim.add(rbox(0.16, 0.1, 0.12, dark, 0, 0.06, 0, 0.02));
    gim.add(ball(0.085, dark, 0, -0.04, -0.02));
    gim.add(ball(0.04, new THREE.MeshStandardMaterial({
      color: 0x0e2a3a, roughness: 0.08, metalness: 0.7,
      emissive: 0x1a5a7a, emissiveIntensity: 1.2,
    }), 0, -0.04, -0.1));
    gim.add(box(0.17, 0.03, 0.13, accent, 0, 0.12, 0));
    const batt = mk("bigbattery", 0, 0.2, 0.02);
    batt.add(rbox(0.3, 0.14, 0.44, accent, 0, 0, 0, 0.03));
    batt.add(box(0.31, 0.04, 0.1, dark, 0, 0.02, -0.1));
    batt.add(box(0.31, 0.04, 0.1, dark, 0, 0.02, 0.12));
    const legs = mk("legs", 0, -0.1, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        legs.add(rodBetween(
          new THREE.Vector3(sx * 0.2, 0, sz * 0.2),
          new THREE.Vector3(sx * 0.34, -0.42, sz * 0.34), 0.018, dark));
        legs.add(ball(0.045, accent, sx * 0.34, -0.44, sz * 0.34));
      }
    }
    return parts;
  }
  if (vehicle === "plane") {
    const tips = mk("tiptanks", 0, 0.26, 0.02);
    for (const sx of [-1, 1]) {
      const tank = ball(0.09, accent, sx * 1.12, 0, 0, 0.8, 0.8, 2.6);
      tips.add(tank);
      tips.add(cyl(0.035, 0.035, 0.1, dark, sx * 1.12, 0.07, 0.1, 10));
    }
    const drop = mk("droptank", 0, -0.3, 0.02);
    drop.add(ball(0.13, accent, 0, 0, 0, 0.85, 0.85, 3.1));
    drop.add(box(0.04, 0.14, 0.3, dark, 0, 0.14, 0));
    drop.add(box(0.02, 0.16, 0.2, accent, 0, 0.02, 0.38));
    const smoke = mk("smoke", 0, -0.05, 0.55);
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const puff = ball(0.07 + i * 0.045,
          new THREE.MeshBasicMaterial({
            color: 0xf2f0ea, transparent: true,
            opacity: 0.5 - i * 0.1, depthWrite: false,
          }), sx * 0.16, -0.02 - i * 0.015, 0.18 + i * 0.24);
        puff.castShadow = false;
        smoke.add(puff);
      }
      const pipe = cyl(0.025, 0.025, 0.3, MAT.chrome,
        sx * 0.16, 0, -0.05, 10);
      pipe.rotation.x = Math.PI / 2;
      smoke.add(pipe);
    }
    const spin = mk("spinner", 0, 0.01, -0.66);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.24, 20), MAT.chrome);
    cone.rotation.x = -Math.PI / 2;
    spin.add(cone);
    const spinRing = cyl(0.09, 0.09, 0.04, accent, 0, 0, 0.12, 18);
    spinRing.rotation.x = Math.PI / 2;
    spin.add(spinRing);
    const pants = mk("wheelpants", 0, -0.42, -0.05);
    for (const sx of [-1, 1]) {
      pants.add(ball(0.11, accent, sx * 0.34, 0, 0, 0.55, 0.95, 1.7));
    }
    pants.add(ball(0.08, accent, 0, 0.02, -0.42, 0.55, 0.9, 1.6));
    const exh = mk("exhausts", 0, -0.06, -0.4);
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const pipe = cyl(0.028, 0.034, 0.34, MAT.chrome,
          sx * 0.2, -i * 0.045, 0.05 + i * 0.03, 10);
        pipe.rotation.x = Math.PI / 2.25;
        pipe.rotation.z = sx * 0.25;
        exh.add(pipe);
      }
    }
    return parts;
  }
  // helicopters: searchlight / FLIR / pods / benches / floats / hoist
  const big = vehicle === "huey" ? 1.25 : 1;
  const tailZ = vehicle === "bubble" ? 2.4 : vehicle === "huey" ? 2.55 : 1.56;
  const light = mk("searchlight", 0.3 * big, -0.42 * big, -0.45);
  light.add(cyl(0.13, 0.16, 0.2, dark, 0, 0, 0, 16));
  const lens = ball(0.11, new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 3.2,
  }), 0, -0.06, -0.06);
  light.add(lens);
  const halo = glowSprite(0.85, 0xfff2cc, 0.55);
  halo.position.set(0, -0.08, -0.14);
  light.add(halo);
  light.add(box(0.3, 0.05, 0.08, accent, 0, 0.13, 0));
  const flir = mk("flir", -0.24 * big, -0.4 * big, -0.5);
  flir.add(ball(0.14, dark, 0, 0, 0));
  flir.add(ball(0.06, new THREE.MeshStandardMaterial({
    color: 0x0e2a3a, roughness: 0.08, metalness: 0.7,
    emissive: 0x1a5a7a, emissiveIntensity: 1.4,
  }), 0, -0.03, -0.12));
  flir.add(cyl(0.05, 0.05, 0.14, accent, 0, 0.15, 0, 10));
  const pods = mk("pods", 0, -0.18 * big, 0.05);
  for (const sx of [-1, 1]) {
    pods.add(rodBetween(
      new THREE.Vector3(sx * 0.3 * big, 0.08, 0),
      new THREE.Vector3(sx * 0.62 * big, 0, 0), 0.03, dark));
    const pod = cyl(0.13, 0.13, 0.72, olive, sx * 0.68 * big, -0.04, 0, 16);
    pod.rotation.x = Math.PI / 2;
    pods.add(pod);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2;
      const tube = cyl(0.03, 0.03, 0.04, dark,
        sx * 0.68 * big + Math.cos(a) * 0.07,
        -0.04 + Math.sin(a) * 0.07, -0.37, 8);
      tube.rotation.x = Math.PI / 2;
      pods.add(tube);
    }
    pods.add(box(0.05, 0.16, 0.3, accent, sx * 0.68 * big, 0.12, 0.18));
  }
  const bench = mk("bench", 0, -0.34 * big, 0.1);
  for (const sx of [-1, 1]) {
    bench.add(rbox(0.34, 0.05, 0.95, accent, sx * 0.52 * big, 0, 0, 0.02));
    for (const zz of [-0.38, 0.38]) {
      bench.add(rodBetween(
        new THREE.Vector3(sx * 0.28 * big, 0.22, zz),
        new THREE.Vector3(sx * 0.62 * big, 0, zz), 0.018, dark));
    }
  }
  const floats = mk("floats", 0, -0.78 * big, 0.02);
  for (const sx of [-1, 1]) {
    floats.add(ball(0.16, accent, sx * 0.44 * big, 0, 0, 0.75, 0.75, 4.4));
    for (const zz of [-0.45, 0.45]) {
      floats.add(rodBetween(
        new THREE.Vector3(sx * 0.2 * big, 0.42, zz),
        new THREE.Vector3(sx * 0.44 * big, 0.08, zz), 0.02, dark));
    }
  }
  const hoist = mk("hoist", 0.48 * big, 0.3 * big, 0.15);
  hoist.add(rbox(0.16, 0.2, 0.3, accent, 0, 0, 0, 0.03));
  hoist.add(rodBetween(
    new THREE.Vector3(0, 0.05, 0),
    new THREE.Vector3(0.34, 0.12, 0), 0.025, dark));
  hoist.add(rodBetween(
    new THREE.Vector3(0.34, 0.12, 0),
    new THREE.Vector3(0.34, -0.75, 0), 0.008, MAT.chrome));
  hoist.add(ball(0.05, dark, 0.34, -0.8, 0));
  void tailZ;
  return parts;
}
