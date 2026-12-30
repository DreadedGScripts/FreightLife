// Modern render pipeline (David: "feels blocky, needs to be more
// up to date in graphics with todays games"): HDR post chain —
// GTAO contact occlusion, threshold bloom for lamps/beacons/neon,
// ACES output, then a filmic grade (split-tone, vignette, grain,
// mild sharpen). Everything is procedural; no external assets.
//
// The chain only exists on a real GPU. Software GL (audit VMs,
// ancient laptops) keeps the direct renderer so it stays usable.
// The adaptive quality ladder sheds effects before resolution:
// GTAO first (it re-renders the scene for normals/depth), then
// bloom, so a weaker GPU degrades gracefully instead of hitching.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

export type GraphicsMode = "auto" | "ultra" | "high" | "medium" | "low";
export const GRAPHICS_MODES: GraphicsMode[] = [
  "auto", "ultra", "high", "medium", "low",
];

export interface QualityStep {
  label: string;
  /** drawing-buffer ceiling (the old fixed 1440x900 cap made the
   *  game look soft/upscaled on a modern PC monitor) */
  maxW: number;
  maxH: number;
  /** pixel-ratio ceiling before the buffer ceiling applies */
  prCap: number;
  /** GTAO resolution scale, 0 = off */
  ao: number;
  /** bloom resolution scale, 0 = off */
  bloom: number;
  shadow: number;
}

// Retuned for FPS (David: "fps is terrible"): GTAO re-renders the
// whole scene and full-res bloom/MSAA/shadows stack up fast, so
// every step now runs the expensive passes at half res or off and
// shadow maps top out at 2048. Ultra is still the pretty one —
// it's just no longer allowed to melt the frame rate by default.
export const QUALITY_STEPS: QualityStep[] = [
  { label: "Ultra", maxW: 2560, maxH: 1440, prCap: 1.5, ao: 0.5, bloom: 0.5, shadow: 2048 },
  { label: "High", maxW: 1920, maxH: 1080, prCap: 1.25, ao: 0.5, bloom: 0.5, shadow: 2048 },
  { label: "Balanced", maxW: 1920, maxH: 1080, prCap: 1.25, ao: 0, bloom: 0.5, shadow: 1536 },
  { label: "Medium", maxW: 1600, maxH: 900, prCap: 1, ao: 0, bloom: 0.5, shadow: 1024 },
  { label: "Low", maxW: 1366, maxH: 768, prCap: 1, ao: 0, bloom: 0, shadow: 1024 },
  { label: "Low", maxW: 1152, maxH: 648, prCap: 0.85, ao: 0, bloom: 0, shadow: 768 },
];

/** Fixed graphics modes pin one ladder step; Auto walks the ladder. */
export const GRAPHICS_MODE_STEP: Record<Exclude<GraphicsMode, "auto">, number> = {
  ultra: 0, high: 1, medium: 3, low: 5,
};

/**
 * Image-based lighting from a purpose-built dusk terminal instead
 * of the generic room: ember horizon west, cool sky east, bright
 * high-bay strips overhead, faint purple brand bounce. Paint,
 * glass, polished concrete and puddles pick up streaks that match
 * the scene they're standing in — the single cheapest "modern
 * game" cue there is.
 */
export function makeDuskEnvironment(
  renderer: THREE.WebGLRenderer,
): THREE.Texture {
  const env = new THREE.Scene();
  const disposables: Array<{ dispose(): void }> = [];
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(30, 24, 14),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix *
            vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, -1.0, 1.0);
          float west = clamp(-vDir.x * 0.5 + 0.5, 0.0, 1.0);
          vec3 top = vec3(0.10, 0.13, 0.26);
          vec3 mid = vec3(0.24, 0.18, 0.34);
          vec3 ember = vec3(1.9, 0.62, 0.18);
          vec3 ground = vec3(0.16, 0.12, 0.09);
          vec3 col = mix(mid, top, smoothstep(0.05, 0.7, h));
          float glow = pow(1.0 - abs(h), 4.0) * (0.25 + 0.75 * west);
          col = mix(col, ember, clamp(glow, 0.0, 1.0));
          col = mix(col, ground, smoothstep(-0.02, -0.35, h));
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  env.add(sky);
  disposables.push(sky.geometry, sky.material as THREE.Material);
  const panel = (
    w: number, h: number, color: THREE.Color,
    pos: [number, number, number], rot: [number, number, number],
  ) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    );
    m.position.set(...pos);
    m.rotation.set(...rot);
    env.add(m);
    disposables.push(m.geometry, m.material as THREE.Material);
  };
  // high-bay strips overhead (the streaks in paint + floor)
  for (const z of [-9, 0, 9]) {
    panel(26, 1.6, new THREE.Color(4.2, 3.9, 3.4),
      [0, 12, z], [Math.PI / 2, 0, 0]);
  }
  // low sun slab west, cool fill east, purple dock bounce south
  panel(16, 5, new THREE.Color(3.4, 1.25, 0.42),
    [-20, 3.2, -4], [0, Math.PI / 2, 0]);
  panel(18, 7, new THREE.Color(0.35, 0.5, 0.95),
    [20, 5, 4], [0, -Math.PI / 2, 0]);
  panel(24, 3, new THREE.Color(0.55, 0.18, 1.05),
    [0, 2.2, 18], [0, Math.PI, 0]);
  panel(24, 2.4, new THREE.Color(1.5, 0.55, 0.14),
    [0, 1.8, -18], [0, 0, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.06).texture;
  pmrem.dispose();
  for (const d of disposables) d.dispose();
  return tex;
}

/**
 * GTAO re-renders the scene with a normal override. Transparent
 * helpers that never write depth (headlight cones, contact-shadow
 * planes, glow sprites, player markers) would become solid
 * occluders in that buffer and smear AO streaks across the dock,
 * so they're hidden for the AO pass only and restored after.
 */
class DockGTAOPass extends GTAOPass {
  private hidden: THREE.Object3D[] = [];
  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
    maskActive: boolean,
  ): void {
    this.hidden.length = 0;
    this.scene.traverse((o) => {
      if (!o.visible) return;
      if (o instanceof THREE.Sprite) {
        o.visible = false;
        this.hidden.push(o);
        return;
      }
      if (o instanceof THREE.Mesh && !Array.isArray(o.material)) {
        const m = o.material as THREE.Material;
        if (m.transparent && !m.depthWrite) {
          o.visible = false;
          this.hidden.push(o);
        }
      }
    });
    try {
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    } finally {
      for (const o of this.hidden) o.visible = true;
      this.hidden.length = 0;
    }
  }
}

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
    uAspect: { value: 16 / 9 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix *
        vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uTexel;
    uniform float uAspect;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      // mild unsharp: restores the crispness MSAA + bloom soften,
      // well under the halo threshold on signage text
      vec3 blur = (
        texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb +
        texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb +
        texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb +
        texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb) * 0.25;
      c += (c - blur) * 0.42;

      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // saturation + gentle S-curve contrast
      c = mix(vec3(luma), c, 1.13);
      c = clamp((c - 0.5) * 1.07 + 0.5, 0.0, 1.0);
      // split-tone: cool blue shadows, warm dusk highlights
      float sh = (1.0 - luma) * (1.0 - luma);
      float hi = luma * luma;
      c += vec3(-0.012, 0.004, 0.030) * sh;
      c += vec3(0.028, 0.010, -0.014) * hi;
      // vignette (aspect-corrected so phones don't get a tunnel)
      vec2 d = vUv - 0.5;
      d.x *= uAspect;
      float vig = smoothstep(1.05, 0.42, length(d) * 1.55);
      c *= mix(0.72, 1.0, vig);
      // fine animated grain, strongest in the shadows where banding
      // would otherwise show in the dusk sky
      float grain = hash(vUv * vec2(1920.0, 1080.0) +
        fract(uTime) * 271.0) - 0.5;
      c += grain * 0.028 * (1.0 - luma * 0.65);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

export class PostPipeline {
  private composer: EffectComposer;
  private ao: DockGTAOPass;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private aoScale = 1;
  private bloomScale = 1;
  private lastW = 0;
  private lastH = 0;
  private lastPr = 1;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
  ) {
    // HDR buffer with 2x MSAA: the composer would otherwise throw
    // away antialiasing and every mast edge would crawl. 2x (was
    // 4x) — at these buffer sizes the grade pass's sharpen hides
    // the difference and the resolve bandwidth halves.
    const rt = new THREE.WebGLRenderTarget(1280, 720, {
      type: THREE.HalfFloatType,
      samples: 2,
    });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));

    this.ao = new DockGTAOPass(scene, camera, 1280, 720);
    this.ao.output = GTAOPass.OUTPUT.Default;
    this.ao.blendIntensity = 0.88;
    this.ao.updateGtaoMaterial({
      radius: 0.55,
      distanceExponent: 1.15,
      thickness: 0.7,
      distanceFallOff: 1.0,
      scale: 1.1,
      samples: 8,
    });
    this.ao.updatePdMaterial({ radius: 6 });
    this.composer.addPass(this.ao);

    // threshold above 1.0 and a tight radius: only things that
    // actually emit (headlamps, beacons, neon, dock high-bays, the
    // sun) bloom, and the halo stays on the lamp — the old
    // 0.55/0.55 washed the whole area around every light out
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(1280, 720), 0.34, 0.38, 1.05);
    this.composer.addPass(this.bloom);

    // ACES tonemap + sRGB, then the grade in display space where
    // saturation/vignette/grain behave predictably
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
  }

  /** Apply a ladder step. Menu/pause keeps bloom + grade for the
   *  preview but never pays for GTAO's second scene render. */
  setQuality(step: QualityStep, menu: boolean): void {
    this.aoScale = step.ao;
    this.bloomScale = step.bloom;
    this.ao.enabled = step.ao > 0 && !menu;
    this.bloom.enabled = step.bloom > 0;
    this.bloom.strength = menu ? 0.28 : 0.34;
    if (this.lastW > 0) this.resize(this.lastW, this.lastH, this.lastPr);
  }

  resize(cssW: number, cssH: number, pixelRatio: number): void {
    this.lastW = cssW;
    this.lastH = cssH;
    this.lastPr = pixelRatio;
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(cssW, cssH);
    const effW = Math.max(2, Math.round(cssW * pixelRatio));
    const effH = Math.max(2, Math.round(cssH * pixelRatio));
    // composer.setSize just sized every pass at full buffer res;
    // pull the expensive ones back to their ladder scale
    if (this.aoScale > 0 && this.aoScale < 1) {
      this.ao.setSize(
        Math.round(effW * this.aoScale), Math.round(effH * this.aoScale));
    }
    if (this.bloomScale > 0 && this.bloomScale < 1) {
      this.bloom.setSize(
        Math.round(effW * this.bloomScale),
        Math.round(effH * this.bloomScale));
    }
    const texel = this.grade.uniforms.uTexel as
      { value: THREE.Vector2 } | undefined;
    texel?.value.set(1 / effW, 1 / effH);
    const aspect = this.grade.uniforms.uAspect as
      { value: number } | undefined;
    if (aspect) aspect.value = cssW / Math.max(1, cssH);
  }

  render(timeSec: number): void {
    const t = this.grade.uniforms.uTime as { value: number } | undefined;
    if (t) t.value = timeSec;
    this.composer.render();
  }

  dispose(): void {
    this.composer.dispose();
  }
}
