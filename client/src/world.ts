import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { dishIds, type DishId, type GameCommand, type HawkerProgression, type NormalizedEvent, type PlacedObject, type WorldSnapshot } from "../../server/src/events";

type IslandEffect = Extract<GameCommand, { kind: "effect" }>["effect"];
type HawkerCommand = Extract<GameCommand, { kind: "hawker" }>;
type TimePresetName = "day" | "dusk" | "night";
type LightingControl = "sun" | "ambient" | "exposure" | "bloom";
type TimePreset = {
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  fogColor: string;
  hemiSky: string;
  hemiGround: string;
  sunColor: string;
  fillColor: string;
  floorTint: string;
  wallTint: string;
  steelTint: string;
  darkSteelTint: string;
  concreteTint: string;
  outsideTint: string;
  stoolTint: string;
  woodTint: string;
  practicalColor: string;
  windowTint: string;
  roofTint: string;
  fogDensity: number;
  hemiIntensity: number;
  sunIntensity: number;
  sunElevation: number;
  fillIntensity: number;
  exposure: number;
  bloom: number;
  bloomThreshold: number;
  emissiveScale: number;
  practicalScale: number;
  floorRoughness: number;
  floorClearcoat: number;
  cloudStrength: number;
  rainFactor: number;
  showNightSkyline: number;
  starStrength: number;
  roofOpacity: number;
};

const timePresets: Record<TimePresetName, TimePreset> = {
  day: {
    skyTop: "#7EC8F2", skyHorizon: "#F6E7C8", skyBottom: "#EADFC8", fogColor: "#EADFC8",
    hemiSky: "#BFE3FF", hemiGround: "#E8D9BC", sunColor: "#FFF2D6", fillColor: "#8AAED0",
    floorTint: "#fffdf5", wallTint: "#fffaf0", steelTint: "#c6c2b7", darkSteelTint: "#5e5b60",
    concreteTint: "#8c8173", outsideTint: "#8799a7", stoolTint: "#D63A2F", woodTint: "#d3bb94",
    practicalColor: "#FFF1D6", windowTint: "#514b4c", roofTint: "#d8d4ca", fogDensity: 0.0007, hemiIntensity: 1.2, sunIntensity: 2.8,
    sunElevation: 50, fillIntensity: 0.48, exposure: 1, bloom: 0.012, bloomThreshold: 1.45,
    emissiveScale: 0.12, practicalScale: 0.07, floorRoughness: 0.78, floorClearcoat: 0.12,
    cloudStrength: 0.34, rainFactor: 0, showNightSkyline: 0, starStrength: 0, roofOpacity: 0.48,
  },
  dusk: {
    skyTop: "#54456f", skyHorizon: "#e7a878", skyBottom: "#bb7d74", fogColor: "#716078",
    hemiSky: "#625783", hemiGround: "#d08e61", sunColor: "#ffd9ad", fillColor: "#7888b6",
    floorTint: "#fbf0d9", wallTint: "#f1e2c8", steelTint: "#aaa49b", darkSteelTint: "#494655",
    concreteTint: "#71676a", outsideTint: "#68667d", stoolTint: "#C0392B", woodTint: "#b29470",
    practicalColor: "#FFD9A0", windowTint: "#c89568", roofTint: "#665c6c", fogDensity: 0.0019, hemiIntensity: 1.35, sunIntensity: 1.75,
    sunElevation: 20, fillIntensity: 0.6, exposure: 0.88, bloom: 0.045, bloomThreshold: 1.15,
    emissiveScale: 0.62, practicalScale: 0.5, floorRoughness: 0.64, floorClearcoat: 0.3,
    cloudStrength: 0.18, rainFactor: 0.16, showNightSkyline: 0.65, starStrength: 0, roofOpacity: 0.82,
  },
  night: {
    skyTop: "#292544", skyHorizon: "#51425f", skyBottom: "#362d4c", fogColor: "#2E2A4F",
    hemiSky: "#4A4A7A", hemiGround: "#C99A6B", sunColor: "#FFE2B5", fillColor: "#6F86B8",
    floorTint: "#fffdf7", wallTint: "#f0e4d0", steelTint: "#a7a49b", darkSteelTint: "#34313b",
    concreteTint: "#665f5a", outsideTint: "#77768c", stoolTint: "#C0392B", woodTint: "#a98762",
    practicalColor: "#FFD9A0", windowTint: "#ffc77a", roofTint: "#373541", fogDensity: 0.002, hemiIntensity: 1.4, sunIntensity: 1.15,
    sunElevation: 30, fillIntensity: 0.62, exposure: 0.8, bloom: 0.08, bloomThreshold: 1.12,
    emissiveScale: 1, practicalScale: 1, floorRoughness: 0.52, floorClearcoat: 0.42,
    cloudStrength: 0, rainFactor: 0.24, showNightSkyline: 1, starStrength: 0.48, roofOpacity: 0.92,
  },
};

const timePresetColorKeys: (keyof TimePreset)[] = [
  "skyTop", "skyHorizon", "skyBottom", "fogColor", "hemiSky", "hemiGround", "sunColor", "fillColor",
  "floorTint", "wallTint", "steelTint", "darkSteelTint", "concreteTint", "outsideTint", "stoolTint",
  "woodTint", "practicalColor", "windowTint", "roofTint",
];
const timePresetNumberKeys: (keyof TimePreset)[] = [
  "fogDensity", "hemiIntensity", "sunIntensity", "sunElevation", "fillIntensity", "exposure",
  "bloom", "bloomThreshold", "emissiveScale", "practicalScale", "floorRoughness", "floorClearcoat",
  "cloudStrength", "rainFactor", "showNightSkyline", "starStrength",
  "roofOpacity",
];

function blendTimePresets(from: TimePreset, to: TimePreset, progress: number): TimePreset {
  const t = THREE.MathUtils.clamp(progress, 0, 1);
  const blended = { ...from } as Record<keyof TimePreset, string | number>;
  for (const key of timePresetColorKeys) {
    const color = new THREE.Color(from[key] as string).lerp(new THREE.Color(to[key] as string), t);
    blended[key] = `#${color.getHexString()}`;
  }
  for (const key of timePresetNumberKeys) {
    blended[key] = THREE.MathUtils.lerp(from[key] as number, to[key] as number, t);
  }
  return blended as TimePreset;
}

export interface IslandScene {
  updateWorld(world: WorldSnapshot): void;
  spawn(object: PlacedObject, flyover?: boolean): void;
  customer(event: NormalizedEvent): void;
  react(event: NormalizedEvent): void;
  hawker(command: HawkerCommand): void;
  effect(effect: IslandEffect, user?: string): void;
  unlockDistrict(district: WorldSnapshot["districts"][number]): void;
  setNamesVisible(visible: boolean): void;
  setForcedTime(time: TimePresetName | null): void;
  setLightingControl(control: LightingControl, value: number): void;
  skipAnimation(): void;
  setRainEnabled(enabled: boolean): void;
  setCameraDrift(enabled: boolean): void;
  showMoment(text: string): void;
}

type CustomerSeat = { x: number; z: number; yaw: number; table: number };
type FloatingReaction = {
  sprite: THREE.Sprite;
  group: THREE.Group;
  startedAt: number;
  duration: number;
  phase: number;
};
type CustomerActor = {
  id: string;
  name: string;
  seat: number;
  group: THREE.Group;
  head: THREE.Group;
  legPivots: THREE.Group[];
  arms: THREE.Mesh[];
  hands: THREE.Mesh[];
  ticket: THREE.Sprite;
  chatBubble: THREE.Sprite | null;
  chatBubbleUntil: number;
  ticketOrderUntil: number;
  ticketShowsDish: boolean;
  startedAt: number;
  path: THREE.Vector3[];
  pathLength: number;
  targetYaw: number;
  order: DishId;
  seated: boolean;
  isWandering: boolean;
  nextWanderAt: number;
};
type TicketRecord = { id: string; sprite: THREE.Sprite };

const dishVisuals: Record<DishId, { label: string; station: number }> = {
  nasiLemak: { label: "NASI LEMAK", station: 0 },
  chickenRice: { label: "CHICKEN RICE", station: 0 },
  rotiCanai: { label: "ROTI CANAI", station: 1 },
  tehTarik: { label: "TEH TARIK", station: 2 },
  satay: { label: "SATAY", station: 3 },
  charKwayTeow: { label: "CHAR KWAY TEOW", station: 3 },
};

const postProcessShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    varying vec2 vUv;
    void main() {
      vec2 centered = vUv - 0.5;
      float edge = smoothstep(0.9, 0.18, dot(centered * vec2(0.86, 1.0), centered * vec2(0.86, 1.0)));
      float shift = 0.00055 * smoothstep(0.25, 0.72, abs(centered.x) + abs(centered.y));
      vec2 ca = normalize(centered + vec2(0.0001)) * shift;
      vec3 color;
      color.r = texture2D(tDiffuse, vUv + ca).r;
      color.g = texture2D(tDiffuse, vUv).g;
      color.b = texture2D(tDiffuse, vUv - ca).b;
      float grain = fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      color += vec3(0.004, 0.004, 0.012) + grain * 0.004;
      color *= vec3(1.015, 1.0, 0.99);
      gl_FragColor = vec4(color * mix(0.94, 1.0, edge), 1.0);
    }
  `,
};

function makeCanvasTexture(
  draw: (context: CanvasRenderingContext2D, width: number, height: number) => void,
  width = 1024,
  height = 1024,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D context is unavailable");
  draw(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeTileTextures(): {
  color: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const tile = 256;
  const color = makeCanvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#A4A099";
    ctx.fillRect(0, 0, width, height);
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        const offset = (y % 2) * 32;
        const px = x * 256 - offset;
        const py = y * 256;
        const shade = Math.floor(Math.random() * 5);
        ctx.fillStyle = `rgb(${233 + shade}, ${223 + shade}, ${203 + shade})`;
        ctx.fillRect(px + 4, py + 4, 248, 248);
        const glaze = ctx.createLinearGradient(px, py, px + 256, py + 256);
        glaze.addColorStop(0, "rgba(255, 255, 250, 0.09)");
        glaze.addColorStop(0.5, "rgba(245, 242, 233, 0.01)");
        glaze.addColorStop(1, "rgba(90, 78, 71, 0.06)");
        ctx.fillStyle = glaze;
        ctx.fillRect(px + 4, py + 4, 248, 248);
      }
    }
    for (let i = 0; i < 420; i += 1) {
      ctx.fillStyle = `rgba(116, 105, 91, ${Math.random() * 0.025})`;
      ctx.beginPath();
      ctx.ellipse(Math.random() * width, Math.random() * height, 2 + Math.random() * 19, 1 + Math.random() * 7, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(104, 92, 80, 0.17)";
    ctx.lineWidth = 1.4;
    for (let crack = 0; crack < 7; crack += 1) {
      let x = Math.random() * width;
      let y = Math.random() * height;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let segment = 0; segment < 4; segment += 1) {
        x += (Math.random() - 0.5) * 28;
        y += (Math.random() - 0.5) * 24;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = "#A4A099";
    ctx.lineWidth = 8;
    for (let x = -tile; x <= width + tile; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += tile) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  });
  const roughness = makeCanvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#D0D0D0";
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 18; i += 1) {
      const gradient = ctx.createRadialGradient(
        Math.random() * width,
        Math.random() * height,
        4,
        Math.random() * width,
        Math.random() * height,
        35 + Math.random() * 90,
      );
      gradient.addColorStop(0, "rgba(30, 30, 30, 0.55)");
      gradient.addColorStop(0.55, "rgba(80, 80, 80, 0.25)");
      gradient.addColorStop(1, "rgba(150, 150, 150, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }
    for (let i = 0; i < 180; i += 1) {
      ctx.fillStyle = `rgba(35, 35, 35, ${Math.random() * 0.16})`;
      ctx.beginPath();
      ctx.ellipse(Math.random() * width, Math.random() * height, 2 + Math.random() * 30, 1 + Math.random() * 8, Math.random(), 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const bump = makeCanvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#777";
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 1600; i += 1) {
      const shade = 75 + Math.floor(Math.random() * 110);
      ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.12)`;
      ctx.fillRect(Math.random() * width, Math.random() * height, 1 + Math.random() * 3, 1 + Math.random() * 2);
    }
  });
  for (const texture of [color, roughness, bump]) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3.2, 2.2);
  }
  roughness.colorSpace = THREE.NoColorSpace;
  bump.colorSpace = THREE.NoColorSpace;
  return { color, roughness, bump };
}

function makeWallTexture(): THREE.CanvasTexture {
  return makeCanvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#C7B99F";
    ctx.fillRect(0, 0, width, height);
    for (let row = 0; row < 8; row += 1) {
      const offset = row % 2 ? 64 : 0;
      for (let col = -1; col < 9; col += 1) {
        const x = col * 128 + offset;
        const y = row * 128;
        const grime = Math.floor(Math.random() * 14);
        ctx.fillStyle = `rgb(${225 + grime}, ${211 + grime}, ${187 + grime})`;
        ctx.fillRect(x + 3, y + 3, 122, 122);
        const stain = ctx.createRadialGradient(x + 62, y + 65, 4, x + 70, y + 65, 85);
        stain.addColorStop(0, "rgba(117, 91, 73, 0.13)");
        stain.addColorStop(1, "rgba(117, 91, 73, 0)");
        ctx.fillStyle = stain;
        ctx.fillRect(x, y, 128, 128);
      }
    }
    ctx.strokeStyle = "#B7A78E";
    ctx.lineWidth = 5;
    for (let y = 0; y <= height; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    for (let row = 0; row < 8; row += 1) {
      const offset = row % 2 ? 64 : 0;
      for (let x = offset; x <= width; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x, row * 128);
        ctx.lineTo(x, (row + 1) * 128);
        ctx.stroke();
      }
    }
  });
}

function makeStreetTexture(): THREE.CanvasTexture {
  return makeCanvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#323348";
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 3600; i += 1) {
      const shade = Math.random() > 0.5 ? 190 : 28;
      const alpha = 0.025 + Math.random() * 0.08;
      ctx.fillStyle = `rgba(${shade}, ${shade + 5}, ${shade + 3}, ${alpha})`;
      ctx.fillRect(Math.random() * width, Math.random() * height, 1 + Math.random() * 5, 1 + Math.random() * 3);
    }
    for (let i = 0; i < 34; i += 1) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      const radius = 12 + Math.random() * 65;
      const stain = ctx.createRadialGradient(x, y, 1, x, y, radius);
      stain.addColorStop(0, "rgba(29, 17, 26, 0.2)");
      stain.addColorStop(1, "rgba(29, 17, 26, 0)");
      ctx.fillStyle = stain;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    ctx.strokeStyle = "rgba(198, 150, 113, 0.14)";
    ctx.lineWidth = 3;
    for (let x = 0; x <= width; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }, 512, 512);
}

export function createIsland(container: HTMLElement, transparentBackground: boolean): IslandScene {
  const search = new URLSearchParams(location.search);
  const requestedTime = search.get("time");
  let forcedTime: TimePresetName = requestedTime === "day" || requestedTime === "dusk" || requestedTime === "night"
    ? requestedTime
    : "night";
  const cycleEnabled = search.get("cycle") === "1";
  let activePreset: TimePreset = { ...timePresets[forcedTime] };
  let transitionFrom: TimePreset = { ...activePreset };
  let presetTransitionStarted = 0;
  const lightingOverrides: Partial<Record<LightingControl, number>> = {};
  const scene = new THREE.Scene();
  const initialPreset = timePresets[forcedTime];
  const night = new THREE.Color(initialPreset.skyHorizon);
  scene.background = transparentBackground ? null : night.clone();
  const sceneFog = new THREE.FogExp2(initialPreset.fogColor, initialPreset.fogDensity);
  scene.fog = sceneFog;

  const skyUniforms = {
    uTop: { value: new THREE.Color(initialPreset.skyTop) },
    uHorizon: { value: new THREE.Color(initialPreset.skyHorizon) },
    uBottom: { value: new THREE.Color(initialPreset.skyBottom) },
    uCloudStrength: { value: initialPreset.cloudStrength },
  };
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vSkyDirection;
      void main() {
        vSkyDirection = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uBottom;
      uniform float uCloudStrength;
      varying vec3 vSkyDirection;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec3 direction = normalize(vSkyDirection);
        float height = direction.y;
        vec3 sky = height < 0.0
          ? mix(uBottom, uHorizon, smoothstep(-0.56, 0.04, height))
          : mix(uHorizon, uTop, smoothstep(0.02, 0.62, height));
        vec2 uv = vec2(atan(direction.z, direction.x) / 6.28318 + 0.5,
          asin(clamp(height, -1.0, 1.0)) / 3.14159 + 0.5);
        float cloudNoise = noise(vec2(uv.x * 18.0, uv.y * 7.0));
        float cloudBand = smoothstep(0.58, 0.78, cloudNoise) *
          smoothstep(0.08, 0.25, uv.y) * (1.0 - smoothstep(0.69, 0.9, uv.y));
        sky = mix(sky, vec3(1.0, 0.97, 0.9), cloudBand * uCloudStrength);
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 24), skyMaterial);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -100;
  skyDome.visible = !transparentBackground;
  scene.add(skyDome);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 180);
  camera.position.set(13, 18, 20);
  const lookTarget = new THREE.Vector3(0, 2.45, 0.4);
  camera.lookAt(lookTarget);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: transparentBackground, powerPreference: "high-performance" });
  renderer.setClearColor(night, transparentBackground ? 0 : 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = initialPreset.exposure;
  renderer.domElement.setAttribute("aria-label", "Midnight Hawker 3D scene");
  container.append(renderer.domElement);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const ssaoPass = new SSAOPass(scene, camera, 1, 1, 12);
  ssaoPass.output = SSAOPass.OUTPUT.Default;
  ssaoPass.kernelRadius = 3.5;
  ssaoPass.minDistance = 0.001;
  ssaoPass.maxDistance = 0.005;
  composer.addPass(ssaoPass);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), initialPreset.bloom, 0.28, initialPreset.bloomThreshold);
  composer.addPass(bloomPass);
  const gradePass = new ShaderPass(postProcessShader);
  composer.addPass(gradePass);

  const hemi = new THREE.HemisphereLight(initialPreset.hemiSky, initialPreset.hemiGround, initialPreset.hemiIntensity);
  scene.add(hemi);
  const moonlight = new THREE.DirectionalLight(initialPreset.sunColor, initialPreset.sunIntensity);
  moonlight.position.set(-22, Math.sin(THREE.MathUtils.degToRad(initialPreset.sunElevation)) * 50,
    Math.cos(THREE.MathUtils.degToRad(initialPreset.sunElevation)) * 50);
  moonlight.castShadow = true;
  moonlight.shadow.mapSize.set(forcedTime === "day" ? 4096 : 2048, forcedTime === "day" ? 4096 : 2048);
  moonlight.shadow.radius = 4;
  moonlight.shadow.camera.left = -23;
  moonlight.shadow.camera.right = 23;
  moonlight.shadow.camera.top = 23;
  moonlight.shadow.camera.bottom = -23;
  moonlight.shadow.bias = -0.0004;
  scene.add(moonlight);
  const coolStreetFill = new THREE.DirectionalLight(initialPreset.fillColor, initialPreset.fillIntensity);
  coolStreetFill.position.set(18, 10, 22);
  coolStreetFill.castShadow = false;
  scene.add(coolStreetFill);

  const materials = {
    steel: new THREE.MeshPhysicalMaterial({ color: initialPreset.steelTint, metalness: 0.28, roughness: 0.48, clearcoat: 0.28, clearcoatRoughness: 0.35 }),
    darkSteel: new THREE.MeshPhysicalMaterial({ color: initialPreset.darkSteelTint, metalness: 0.12, roughness: 0.56 }),
    concrete: new THREE.MeshPhysicalMaterial({ color: initialPreset.concreteTint, metalness: 0.03, roughness: 0.86, clearcoat: 0.06 }),
    wall: new THREE.MeshPhysicalMaterial({ map: makeWallTexture(), color: initialPreset.wallTint, roughness: 0.76, metalness: 0.01 }),
    redPaint: new THREE.MeshPhysicalMaterial({ color: "#8f3430", metalness: 0.08, roughness: 0.5, clearcoat: 0.2 }),
    redPlastic: new THREE.MeshPhysicalMaterial({ color: initialPreset.stoolTint, roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.18 }),
    wood: new THREE.MeshPhysicalMaterial({ color: initialPreset.woodTint, roughness: 0.68, clearcoat: 0.08 }),
    tabletop: new THREE.MeshPhysicalMaterial({ color: "#e3d4b8", roughness: 0.62, clearcoat: 0.18 }),
    glass: new THREE.MeshPhysicalMaterial({ color: "#efc58c", roughness: 0.18, metalness: 0.02, transparent: true, opacity: 0.18, depthWrite: false }),
    warmBulb: new THREE.MeshBasicMaterial({ color: "#FFD9A0", toneMapped: true }),
  };
  const tileTextures = makeTileTextures();
  const floorMaterial = new THREE.MeshPhysicalMaterial({
    map: tileTextures.color,
    roughnessMap: tileTextures.roughness,
    bumpMap: tileTextures.bump,
    bumpScale: 0.055,
    color: initialPreset.floorTint,
    emissive: "#514a40",
    emissiveIntensity: initialPreset.emissiveScale * 0.12,
    metalness: 0.015,
    roughness: initialPreset.floorRoughness,
    clearcoat: initialPreset.floorClearcoat,
    clearcoatRoughness: 0.19,
  });

  const geometryCache = new Map<string, THREE.BufferGeometry>();
  function cachedGeometry(key: string, create: () => THREE.BufferGeometry): THREE.BufferGeometry {
    const cached = geometryCache.get(key);
    if (cached) return cached;
    const geometry = create();
    geometryCache.set(key, geometry);
    return geometry;
  }

  function box(
    parent: THREE.Object3D,
    size: [number, number, number],
    position: [number, number, number],
    material: THREE.Material,
    bevel = 0.035,
  ): THREE.Mesh {
    const minSide = Math.min(...size);
    const radius = Math.min(bevel, minSide * 0.18);
    const key = `box:${size.map((side) => side.toFixed(3)).join(",")}:${radius.toFixed(3)}`;
    const geometry = cachedGeometry(key, () => bevel > 0 && minSide > 0.06
      ? new RoundedBoxGeometry(...size, 2, radius)
      : new THREE.BoxGeometry(...size));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function makeSignTexture(
    headline: string,
    subtitle: string,
    accent: string,
    width = 1024,
    height = 256,
  ): THREE.CanvasTexture {
    return makeCanvasTexture((ctx, w, h) => {
      ctx.fillStyle = "#24191d";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#743126";
      ctx.fillRect(0, 0, w, 18);
      ctx.fillRect(0, h - 18, w, 18);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.strokeRect(22, 22, w - 44, h - 44);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = accent;
      ctx.shadowBlur = 20;
      ctx.fillStyle = accent;
      ctx.font = `900 ${Math.floor(h * 0.39)}px "Arial Narrow", Impact, sans-serif`;
      ctx.fillText(headline, w / 2, h * 0.43, w - 90);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#f2dfbd";
      ctx.font = `700 ${Math.floor(h * 0.11)}px "Segoe UI", Arial, sans-serif`;
      ctx.letterSpacing = "5px";
      ctx.fillText(subtitle, w / 2, h * 0.76, w - 80);
    }, width, height);
  }

  const signMaterials: THREE.MeshBasicMaterial[] = [];

  function sign(
    parent: THREE.Object3D,
    headline: string,
    subtitle: string,
    accent: string,
    size: [number, number],
    position: [number, number, number],
    rotationY = 0,
  ): { material: THREE.MeshBasicMaterial; texture: THREE.CanvasTexture } {
    const texture = makeSignTexture(headline, subtitle, accent);
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: true, side: THREE.DoubleSide });
    signMaterials.push(material);
    const panel = new THREE.Mesh(new RoundedBoxGeometry(size[0], size[1], 0.18, 3, 0.06), materials.darkSteel);
    panel.position.set(...position);
    panel.rotation.y = rotationY;
    panel.castShadow = true;
    panel.receiveShadow = true;
    parent.add(panel);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(size[0] - 0.18, size[1] - 0.16), material);
    face.position.set(position[0], position[1], position[2] + 0.105);
    face.rotation.y = rotationY;
    parent.add(face);
    return { material, texture };
  }

  const world = new THREE.Group();
  scene.add(world);
  const fanRotors: Array<{ group: THREE.Group; speed: number; axis: "x" | "y" | "z" }> = [];
  const wokAnimations: Array<{ group: THREE.Group; station: number }> = [];
  const nasiDishGroups: THREE.Group[] = [];
  const teaKettles: THREE.Group[] = [];
  const sataySkewers: THREE.Group[] = [];
  const stationActivityUntil = [0, 0, 0, 0];
  const stationLights: THREE.PointLight[] = [];
  const lanternLights: THREE.PointLight[] = [];
  const streetLights: THREE.PointLight[] = [];
  const facadeWindowMaterials: THREE.MeshBasicMaterial[] = [];
  const practicalEmissiveMaterials: THREE.MeshPhysicalMaterial[] = [];
  const burnerFlames: Array<{ group: THREE.Group; light: THREE.PointLight; phase: number }> = [];
  let fluorescentFlicker = 1;
  const steamSprites: Array<{
    sprite: THREE.Sprite;
    base: THREE.Vector3;
    phase: number;
    size: number;
  }> = [];

  const streetTexture = makeStreetTexture();
  streetTexture.wrapS = THREE.RepeatWrapping;
  streetTexture.wrapT = THREE.RepeatWrapping;
  streetTexture.repeat.set(30, 30);
  const outsideMaterial = new THREE.MeshPhysicalMaterial({
    map: streetTexture,
    color: initialPreset.outsideTint,
    emissive: "#241a2d",
    emissiveIntensity: initialPreset.emissiveScale * 0.42,
    metalness: 0.04,
    roughness: 0.86,
    clearcoat: 0.12,
    clearcoatRoughness: 0.48,
  });
  const outside = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 150),
    outsideMaterial,
  );
  outside.rotation.x = -Math.PI / 2;
  outside.position.y = -0.29;
  outside.receiveShadow = true;
  world.add(outside);

  box(world, [32, 0.72, 22], [0, -0.12, 0], materials.concrete, 0.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(31.3, 21.3), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.255;
  floor.receiveShadow = true;
  floor.castShadow = false;
  floorMaterial.map!.repeat.set(12, 8);
  floorMaterial.roughnessMap!.repeat.set(12, 8);
  floorMaterial.bumpMap!.repeat.set(12, 8);
  world.add(floor);
  let floorIsDry = false;
  const sunTexture = makeCanvasTexture((ctx, width, height) => {
    const gradient = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2);
    gradient.addColorStop(0, "rgba(255, 244, 211, 0.46)");
    gradient.addColorStop(0.5, "rgba(255, 244, 211, 0.18)");
    gradient.addColorStop(1, "rgba(255, 244, 211, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }, 128, 128);
  const sunPatchMaterial = new THREE.MeshBasicMaterial({
    map: sunTexture,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    toneMapped: true,
  });
  const sunPatches: THREE.Mesh[] = [];
  for (const [x, z, width, depth] of [
    [-8, -1.5, 3.8, 2.2], [-3.2, 1.1, 2.5, 1.6], [5.8, -0.7, 3.4, 2.2], [10, 2.2, 2.8, 1.8],
  ] as const) {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), sunPatchMaterial);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(x, 0.258, z);
    patch.visible = false;
    world.add(patch);
    sunPatches.push(patch);
  }

  const rearWall = box(world, [32, 7.6, 0.48], [0, 4.05, -10.55], materials.wall, 0.05);
  rearWall.castShadow = false;
  box(world, [32, 0.6, 0.55], [0, 0.55, -10.22], materials.redPaint);
  box(world, [32, 0.28, 0.65], [0, 7.86, -10.22], materials.steel);
  box(world, [0.35, 7.2, 0.55], [-15.72, 4.1, -10.15], materials.darkSteel);
  box(world, [0.35, 7.2, 0.55], [15.72, 4.1, -10.15], materials.darkSteel);

  const roof = new THREE.Group();
  scene.add(roof);
  const roofSheetMaterial = new THREE.MeshPhysicalMaterial({
    color: initialPreset.roofTint,
    metalness: 0.2,
    roughness: 0.62,
    transparent: true,
    opacity: initialPreset.roofOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const roofSheet = box(roof, [34, 0.32, 7.2], [0, 12.8, -5.7], roofSheetMaterial, 0.1);
  roofSheet.castShadow = false;
  const ribMaterial = new THREE.MeshStandardMaterial({ color: "#8c8478", metalness: 0.44, roughness: 0.58 });
  for (let i = 0; i < 46; i += 1) {
    const x = -16.3 + i * 0.725;
    const rib = box(roof, [0.075, 0.12, 7.05], [x, 13.02, -5.7], ribMaterial, 0.02);
    rib.castShadow = false;
  }
  for (const x of [-15.25, 15.25]) {
    box(roof, [0.34, 12.7, 0.38], [x, 6.5, 2.7], materials.darkSteel);
    box(roof, [0.68, 0.5, 0.72], [x, 0.55, 2.7], materials.redPaint);
  }
  for (const z of [-8.7, -2.3, 3]) {
    box(roof, [32, 0.28, 0.32], [0, 12.45, z], materials.steel);
  }
  const awning = new THREE.Group();
  scene.add(awning);
  for (let i = 0; i < 18; i += 1) {
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(1.82, 2.25),
      new THREE.MeshPhysicalMaterial({
        color: i % 2 === 0 ? "#B5453B" : "#EFE3C8",
        roughness: 0.82,
        side: THREE.DoubleSide,
      }),
    );
    stripe.rotation.x = -Math.PI / 2.35;
    stripe.position.set(-15.3 + i * 1.8, 12.1, -2.15);
    stripe.castShadow = true;
    awning.add(stripe);
  }
  box(awning, [33, 0.26, 0.45], [0, 11.25, -2.05], materials.redPaint);

  const cableMaterial = new THREE.MeshStandardMaterial({ color: "#382321", roughness: 0.88 });
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-15, 8.35, -1.5),
    new THREE.Vector3(-8, 7.8, -1.2),
    new THREE.Vector3(0, 8.15, -1.5),
    new THREE.Vector3(8, 7.7, -1.2),
    new THREE.Vector3(15, 8.2, -1.5),
  ]);
  const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 64, 0.045, 6, false), cableMaterial);
  world.add(cable);

  const mainSign = sign(world, "TEMPAT MAKAN", "MAKAN • TIDOQ • SANTAI", "#ffc77a", [8.8, 1.9], [0, 10.8, 3.1]);
  const mainSignBaseTexture = mainSign.texture;
  const menuSigns = [
    sign(world, "NASI LEMAK", "NASI LEMAK • CHICKEN RICE", "#ff7090", [4.7, 1.22], [-10.5, 4.85, -9.93]),
    sign(world, "ROTI CANAI", "TEBAR • LEPER • GORENG", "#ffcb68", [4.7, 1.22], [-3.5, 4.85, -9.93]),
    sign(world, "TEH TARIK", "KAW • BERBUIH • TARIK", "#f2bc77", [4.7, 1.22], [3.5, 4.85, -9.93]),
    sign(world, "CHAR KWAY TEOW", "WOK HEI • SATAY GRILL", "#c2d081", [4.7, 1.22], [10.5, 4.85, -9.93]),
  ];
  const goalSign = sign(world, "NEXT: OPEN SATAY STALL", "340 / 500 SUPPORT", "#ffc77a", [7.6, 1.55], [0, 3.55, -9.93]);
  for (const x of [-3.6, 3.6]) {
    box(world, [0.07, 0.7, 0.07], [x, 12.1, 3.1], materials.steel, 0.02);
  }

  const backboard = box(world, [15.5, 1.24, 0.4], [0, 1.55, -9.92], materials.darkSteel);
  backboard.castShadow = false;
  const subtitleBoards: Array<{ material: THREE.MeshBasicMaterial; texture: THREE.CanvasTexture }> = [];
  for (let i = 0; i < 5; i += 1) {
    const wood = new THREE.MeshPhysicalMaterial({ color: i % 2 ? "#57392a" : "#744630", roughness: 0.72 });
    const board = box(world, [2.4, 1.25, 0.24], [-13 + i * 6.5, 2.2, -9.73], wood);
    board.castShadow = false;
  }
  const leaderboard = sign(world, "TONIGHT'S REGULARS", "AHMAD  •  MEI LIN  •  KUMAR", "#ffbd69", [8.2, 1.08], [-10.95, 2.2, -9.53]);
  subtitleBoards.push(leaderboard);

  function cylinder(
    parent: THREE.Object3D,
    radiusTop: number,
    radiusBottom: number,
    height: number,
    position: [number, number, number],
    material: THREE.Material,
    segments = 20,
  ): THREE.Mesh {
    const key = `cylinder:${radiusTop.toFixed(3)}:${radiusBottom.toFixed(3)}:${height.toFixed(3)}:${segments}`;
    const mesh = new THREE.Mesh(cachedGeometry(key, () =>
      new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
    ), material);
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function sphere(
    parent: THREE.Object3D,
    radius: number,
    position: [number, number, number],
    material: THREE.Material,
    scale: [number, number, number] = [1, 1, 1],
  ): THREE.Mesh {
    const key = `sphere:${radius.toFixed(3)}`;
    const mesh = new THREE.Mesh(cachedGeometry(key, () => new THREE.SphereGeometry(radius, 18, 12)), material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const bowlMaterial = new THREE.MeshPhysicalMaterial({ color: "#e5d7b8", roughness: 0.3, clearcoat: 0.45 });
  const eggMaterial = new THREE.MeshPhysicalMaterial({ color: "#f4d36c", roughness: 0.55 });
  const riceMaterial = new THREE.MeshPhysicalMaterial({ color: "#eee4cc", roughness: 0.88 });
  const leafMaterial = new THREE.MeshPhysicalMaterial({ color: "#687045", roughness: 0.77 });
  const sauceMaterial = new THREE.MeshPhysicalMaterial({ color: "#b84727", roughness: 0.26, clearcoat: 0.5 });
  const teaMaterial = new THREE.MeshPhysicalMaterial({ color: "#9b522a", roughness: 0.22, clearcoat: 0.6 });
  const kettleMaterial = new THREE.MeshPhysicalMaterial({ color: "#b7a48c", metalness: 0.58, roughness: 0.28 });
  const darkPlastic = new THREE.MeshPhysicalMaterial({ color: "#342723", roughness: 0.4, clearcoat: 0.35 });
  const hotPlateMaterial = new THREE.MeshPhysicalMaterial({ color: "#332521", metalness: 0.42, roughness: 0.3, clearcoat: 0.5 });
  const flameMaterial = new THREE.MeshBasicMaterial({ color: "#ff7d32", toneMapped: false });
  const flameTipMaterial = new THREE.MeshBasicMaterial({ color: "#ffd05a", toneMapped: false });

  const steamTexture = makeCanvasTexture((ctx, width, height) => {
    const gradient = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2);
    gradient.addColorStop(0, "rgba(255, 231, 198, 0.55)");
    gradient.addColorStop(0.38, "rgba(255, 222, 189, 0.24)");
    gradient.addColorStop(1, "rgba(255, 222, 189, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }, 128, 128);

  function addSteam(origin: [number, number, number], count = 4): void {
    for (let i = 0; i < count; i += 1) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: steamTexture,
        color: "#ffe2c3",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }));
      const size = 0.48 + Math.random() * 0.38;
      sprite.position.set(origin[0], origin[1] + Math.random() * 1.8, origin[2]);
      sprite.scale.set(size, size * 1.32, 1);
      world.add(sprite);
      steamSprites.push({
        sprite,
        base: new THREE.Vector3(...origin),
        phase: Math.random(),
        size,
      });
    }
  }

  function addNasiLemak(cx: number, xOffset: number): void {
    const dish = new THREE.Group();
    dish.position.set(cx + xOffset, 0, -6.12);
    world.add(dish);
    cylinder(dish, 0.62, 0.62, 0.07, [0, 1.96, 0], bowlMaterial, 32);
    box(dish, [0.8, 0.025, 0.72], [0, 2.01, 0], leafMaterial, 0.04);
    sphere(dish, 0.34, [-0.1, 2.15, 0.02], riceMaterial, [1.15, 0.48, 0.9]);
    sphere(dish, 0.19, [0.25, 2.15, -0.18], eggMaterial, [1.05, 0.42, 0.84]);
    sphere(dish, 0.13, [0.19, 2.26, -0.17], sauceMaterial, [1, 0.16, 1]);
    sphere(dish, 0.12, [-0.34, 2.08, -0.22], sauceMaterial, [1.5, 0.3, 0.7]);
    nasiDishGroups.push(dish);
  }

  function addKettle(cx: number, xOffset: number, tea: boolean): void {
    const kettle = new THREE.Group();
    kettle.position.set(cx, 0, -6.08);
    world.add(kettle);
    cylinder(kettle, 0.35, 0.42, 0.73, [xOffset, 2.23, 0], kettleMaterial, 24);
    sphere(kettle, 0.34, [xOffset, 2.6, 0], kettleMaterial, [1, 0.35, 1]);
    cylinder(kettle, 0.24, 0.24, 0.08, [xOffset, 2.78, 0], darkPlastic, 18);
    cylinder(kettle, 0.29, 0.34, 0.13, [xOffset, 1.84, 0], darkPlastic, 20);
    const spout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 12), kettleMaterial);
    spout.position.set(xOffset + 0.39, 2.38, 0);
    spout.rotation.z = -Math.PI / 2.8;
    kettle.add(spout);
    if (tea) {
      for (let i = 0; i < 3; i += 1) {
        cylinder(kettle, 0.18, 0.22, 0.3, [-1.35 + i * 0.58, 1.96, 0.2], bowlMaterial, 18);
        cylinder(kettle, 0.14, 0.16, 0.18, [-1.35 + i * 0.58, 2.18, 0.2], teaMaterial, 18);
      }
      teaKettles.push(kettle);
    }
  }

  function addSatayGrill(cx: number): void {
    const grill = new THREE.Group();
    grill.position.set(cx - 1.65, 0, -6.42);
    world.add(grill);
    box(grill, [1.85, 0.22, 0.86], [0, 1.98, 0], materials.darkSteel, 0.06);
    box(grill, [1.62, 0.1, 0.62], [0, 2.13, 0], materials.redPaint, 0.04);
    for (let index = 0; index < 5; index += 1) {
      const skewer = new THREE.Group();
      skewer.position.set(0, 2.28, -0.28 + index * 0.14);
      grill.add(skewer);
      const stick = cylinder(skewer, 0.018, 0.024, 1.2, [0, 0, 0], materials.wood, 8);
      stick.rotation.z = Math.PI / 2;
      for (let piece = 0; piece < 3; piece += 1) {
        box(skewer, [0.2, 0.16, 0.14], [-0.26 + piece * 0.26, 0.1, 0], piece % 2 ? sauceMaterial : eggMaterial, 0.045);
      }
      sataySkewers.push(skewer);
    }
    addSteam([cx - 1.65, 2.2, -6.42], 3);
  }

  function addHawkerStall(cx: number, kind: number): void {
    const counterZ = -6.45;
    box(world, [6.25, 1.35, 1.55], [cx, 1.05, counterZ], materials.darkSteel, 0.08);
    box(world, [6.35, 0.14, 1.72], [cx, 1.79, counterZ], materials.steel, 0.06);
    box(world, [6.17, 0.16, 0.07], [cx, 1.52, counterZ + 0.79], materials.redPaint, 0.025);
    box(world, [6.15, 0.09, 0.12], [cx, 0.42, counterZ + 0.82], materials.steel, 0.025);
    for (let drawer = 0; drawer < 4; drawer += 1) {
      const x = cx - 2.25 + drawer * 1.5;
      box(world, [1.36, 0.42, 0.06], [x, 1.02, counterZ + 0.79], materials.steel, 0.035);
      cylinder(world, 0.055, 0.055, 0.11, [x, 1.03, counterZ + 0.87], materials.redPlastic, 10).rotation.x = Math.PI / 2;
    }
    box(world, [1.65, 0.62, 0.72], [cx - 2.18, 2.15, counterZ - 0.18], materials.steel, 0.055);
    if (kind === 0) {
      const glassTop = box(world, [2.75, 0.09, 1.13], [cx - 0.95, 3.04, counterZ - 0.2], materials.steel, 0.04);
      glassTop.castShadow = false;
      for (const xOffset of [-2.25, 0.35]) {
        box(world, [0.08, 0.82, 0.08], [cx + xOffset, 2.58, counterZ - 0.2], materials.steel, 0.025);
      }
      box(world, [2.55, 0.7, 0.035], [cx - 0.95, 2.57, counterZ + 0.36], materials.glass, 0.01);
      box(world, [2.55, 0.7, 0.035], [cx - 0.95, 2.57, counterZ - 0.76], materials.glass, 0.01);
      for (const xOffset of [-1.7, -0.95, -0.2]) addNasiLemak(cx, xOffset);
    } else if (kind === 1) {
      cylinder(world, 0.93, 1.02, 0.2, [cx + 0.65, 1.98, counterZ - 0.1], hotPlateMaterial, 32);
      cylinder(world, 0.75, 0.75, 0.035, [cx + 0.65, 2.09, counterZ - 0.1], eggMaterial, 36);
      for (let i = 0; i < 3; i += 1) {
        const dough = new THREE.Mesh(
          new THREE.CircleGeometry(0.33 + i * 0.025, 28),
          new THREE.MeshPhysicalMaterial({ color: i === 1 ? "#e5bd70" : "#f2d89e", roughness: 0.72 }),
        );
        dough.rotation.x = -Math.PI / 2;
        dough.position.set(cx - 1.5 + i * 0.58, 1.91, counterZ - 0.05);
        world.add(dough);
      }
      const tossing = new THREE.Group();
      tossing.position.set(cx + 0.65, 2.14, counterZ - 0.1);
      world.add(tossing);
      const roti = new THREE.Mesh(new THREE.CircleGeometry(0.39, 32), eggMaterial);
      roti.rotation.x = -Math.PI / 2;
      roti.position.y = 0.05;
      tossing.add(roti);
      wokAnimations.push({ group: tossing, station: 1 });
      addSteam([cx + 0.65, 2.2, counterZ - 0.1], 4);
    } else if (kind === 2) {
      addKettle(cx, 1.25, true);
      addKettle(cx, -1.5, false);
      addSteam([cx + 1.25, 2.85, counterZ - 0.08], 5);
      addSteam([cx - 1.5, 2.8, counterZ - 0.08], 3);
    } else {
      const wok = new THREE.Group();
      wok.position.set(cx + 0.8, 1.93, counterZ - 0.15);
      world.add(wok);
      cylinder(wok, 0.86, 0.7, 0.18, [0, 0.08, 0], hotPlateMaterial, 32);
      const pan = new THREE.Mesh(new THREE.SphereGeometry(0.82, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.48), kettleMaterial);
      pan.scale.y = 0.55;
      pan.position.y = 0.22;
      wok.add(pan);
      cylinder(wok, 0.75, 0.75, 0.045, [0, 0.38, 0], darkPlastic, 32);
      const handle = box(wok, [0.9, 0.11, 0.15], [1.1, 0.2, 0], materials.steel, 0.045);
      handle.rotation.z = -0.08;
      wokAnimations.push({ group: wok, station: 3 });
      addSatayGrill(cx);
      const flameGroup = new THREE.Group();
      flameGroup.position.set(cx + 0.8, 1.9, counterZ - 0.15);
      world.add(flameGroup);
      for (let flame = 0; flame < 3; flame += 1) {
        const lick = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.78 + flame * 0.1, 7), flame === 1 ? flameTipMaterial : flameMaterial);
        lick.position.set(-0.4 + flame * 0.4, 0.55 + (flame % 2) * 0.12, 0);
        lick.scale.set(0.7, 1, 0.7);
        flameGroup.add(lick);
      }
      const cookLight = new THREE.PointLight("#ffd9a0", 14, 8.5, 2.1);
      cookLight.position.set(cx + 0.8, 2.5, counterZ - 0.15);
      scene.add(cookLight);
      burnerFlames.push({ group: flameGroup, light: cookLight, phase: cx * 0.25 });
      addSteam([cx + 0.8, 2.45, counterZ - 0.15], 5);
    }
    for (let bottle = 0; bottle < 3; bottle += 1) {
      const x = cx - 0.85 + bottle * 0.34;
      cylinder(world, 0.12, 0.14, 0.38, [x, 2.06, counterZ + 0.45], bottle === 1 ? leafMaterial : sauceMaterial, 14);
      cylinder(world, 0.06, 0.06, 0.12, [x, 2.31, counterZ + 0.45], materials.redPlastic, 12);
    }
    const towel = box(world, [0.42, 0.28, 0.33], [cx + 2.1, 1.99, counterZ + 0.42], bowlMaterial, 0.04);
    towel.rotation.y = Math.PI * 0.1;
    cylinder(world, 0.14, 0.17, 0.42, [cx - 2.2, 2.02, counterZ + 0.43], darkPlastic, 18);
    for (let stick = 0; stick < 5; stick += 1) {
      const chopstick = cylinder(world, 0.018, 0.022, 0.72, [cx - 2.2 + (stick - 2) * 0.045, 2.52, counterZ + 0.43], materials.wood, 6);
      chopstick.rotation.z = (stick - 2) * 0.035;
    }
  }

  for (const [kind, cx] of [-10.5, -3.5, 3.5, 10.5].entries()) addHawkerStall(cx, kind);
  for (const [station, x] of [-10.5, -3.5, 3.5, 10.5].entries()) {
    const light = new THREE.PointLight(["#ffd9a0", "#fff1d6", "#ffd9a0", "#c3cf7c"][station], 4.5, 11, 2);
    light.position.set(x, 2.95, -5.35);
    scene.add(light);
    stationLights.push(light);
  }

  function addStool(x: number, z: number, rotation = 0): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotation;
    world.add(group);
    box(group, [0.94, 0.2, 0.88], [0, 0.72, 0], materials.redPlastic, 0.14);
    box(group, [0.66, 0.12, 0.62], [0, 0.57, 0], materials.redPaint, 0.07);
    for (const [dx, dz] of [[-0.31, -0.27], [0.31, -0.27], [-0.31, 0.27], [0.31, 0.27]]) {
      const leg = cylinder(group, 0.06, 0.075, 0.57, [dx, 0.29, dz], materials.redPlastic, 12);
      leg.rotation.z = dx * -0.12;
    }
  }

  function addChair(x: number, z: number, rotation: number): void {
    const chair = new THREE.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = rotation;
    world.add(chair);
    box(chair, [0.95, 0.18, 0.86], [0, 0.84, 0], materials.redPlastic, 0.13);
    for (const [dx, dz] of [[-0.34, -0.3], [0.34, -0.3], [-0.34, 0.3], [0.34, 0.3]]) {
      cylinder(chair, 0.055, 0.065, 0.76, [dx, 0.41, dz], materials.redPlastic, 12);
    }
  }

  function addBottle(x: number, z: number, material: THREE.Material): void {
    cylinder(world, 0.105, 0.16, 0.38, [x, 1.66, z], material, 16);
    cylinder(world, 0.05, 0.07, 0.13, [x, 1.91, z], materials.redPlastic, 12);
  }

  function addStoolNameLabel(x: number, z: number, yaw: number, name: string): void {
    const texture = makeCanvasTexture((context, width, height) => {
      context.fillStyle = "#2d211f";
      context.fillRect(0, 0, width, height);
      context.strokeStyle = "#f3ca74";
      context.lineWidth = 6;
      context.strokeRect(5, 5, width - 10, height - 10);
      context.fillStyle = "#ffe39b";
      context.font = "700 30px Arial Narrow, Arial, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(name.toLocaleUpperCase().slice(0, 16), width / 2, height / 2, width - 20);
    }, 256, 64);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.23),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    );
    label.position.set(x, 0.94, z);
    label.rotation.y = yaw;
    world.add(label);
  }

  function addDiningTable(x: number, z: number, chairs = false, owner?: string): void {
    cylinder(world, 0.54, 0.68, 0.12, [x, 0.38, z], materials.steel, 24);
    cylinder(world, 0.2, 0.25, 0.92, [x, 0.9, z], materials.steel, 18);
    cylinder(world, 1.25, 1.17, 0.17, [x, 1.4, z], materials.darkSteel, 36);
    cylinder(world, 1.18, 1.18, 0.06, [x, 1.51, z], materials.tabletop, 36);
    for (const [seatIndex, angle] of [0.3, 2.4, 4.5].entries()) {
      const sx = x + Math.cos(angle) * 1.75;
      const sz = z + Math.sin(angle) * 1.55;
      if (chairs && angle < 1) addChair(sx, sz, -angle + Math.PI / 2);
      else addStool(sx, sz, angle);
      if (owner && seatIndex === 0) {
        addStoolNameLabel(sx, sz, Math.atan2(x - sx, z - sz), owner);
      }
    }
    box(world, [0.42, 0.22, 0.32], [x - 0.18, 1.66, z - 0.08], bowlMaterial, 0.055);
    box(world, [0.16, 0.035, 0.12], [x - 0.18, 1.79, z - 0.08], materials.darkSteel, 0.02);
    addBottle(x + 0.35, z - 0.08, sauceMaterial);
    addBottle(x + 0.63, z - 0.08, leafMaterial);
    cylinder(world, 0.14, 0.18, 0.38, [x - 0.63, 1.7, z + 0.08], darkPlastic, 18);
    for (let stick = 0; stick < 4; stick += 1) {
      const chopstick = cylinder(world, 0.014, 0.019, 0.72, [x - 0.71 + stick * 0.05, 2.18, z + 0.08], materials.wood, 6);
      chopstick.rotation.z = (stick - 1.5) * 0.04;
    }
    const tissue = box(world, [0.28, 0.27, 0.3], [x + 0.1, 1.69, z + 0.45], new THREE.MeshPhysicalMaterial({ color: "#e6dec9", roughness: 0.75 }), 0.045);
    tissue.rotation.y = 0.15;
    box(world, [0.09, 0.08, 0.17], [x + 0.1, 1.84, z + 0.45], bowlMaterial, 0.025);
  }

  const diningTables = [
    { x: -4, z: 3.2, chairs: false },
    { x: 4, z: 3.2, chairs: true },
    { x: -4.4, z: 7.25, chairs: true },
    { x: 4.4, z: 7.25, chairs: false },
    { x: -11, z: 3.2, chairs: true },
    { x: 11, z: 3.2, chairs: false },
  ];
  const maxActiveCustomers = 24;
  let unlockedTableCount = diningTables.length;
  let unlockedTableOwners: string[] = [];
  const customerSeats: CustomerSeat[] = [];
  for (const [table, layout] of diningTables.entries()) {
    addDiningTable(layout.x, layout.z, layout.chairs);
    for (const angle of [0.3, 2.4, 4.5]) {
      const x = layout.x + Math.cos(angle) * 1.75;
      const z = layout.z + Math.sin(angle) * 1.55;
      customerSeats.push({ x, z, yaw: Math.atan2(layout.x - x, layout.z - z), table });
    }
  }

  const extraTableLocations = [
    { x: 0, z: -0.5 },
    { x: -4.7, z: -0.4 },
    { x: 4.7, z: -0.4 },
    { x: -9.4, z: -0.5 },
    { x: 9.4, z: -0.5 },
    { x: 0, z: 2.2 },
  ];

  function addFollowerTable(tableIndex: number, owner: string): void {
    if (tableIndex < 6 || tableIndex >= 12 || diningTables.length > tableIndex) return;
    const location = extraTableLocations[tableIndex - 6];
    if (!location) return;
    addDiningTable(location.x, location.z, false, owner);
    const table = diningTables.length;
    diningTables.push({ ...location, chairs: false });
    for (const angle of [0.3, 2.4, 4.5]) {
      const x = location.x + Math.cos(angle) * 1.75;
      const z = location.z + Math.sin(angle) * 1.55;
      customerSeats.push({ x, z, yaw: Math.atan2(location.x - x, location.z - z), table });
    }
  }

  function addUnlockedTableOnDemand(): boolean {
    if (diningTables.length >= unlockedTableCount || diningTables.length >= 12) return false;
    if ((diningTables.length + 1) * 3 > maxActiveCustomers) return false;
    const tableIndex = diningTables.length;
    addFollowerTable(tableIndex, unlockedTableOwners[tableIndex - 6] ?? "Regulars");
    return diningTables.length > tableIndex;
  }

  const ticketRail = new THREE.Group();
  ticketRail.position.z = -5.3;
  world.add(ticketRail);
  box(ticketRail, [22.2, 0.075, 0.075], [0, 3.58, 0], materials.steel, 0.025);
  for (const x of [-10.8, -3.6, 3.6, 10.8]) {
    box(ticketRail, [0.08, 0.62, 0.08], [x, 3.82, 0], materials.steel, 0.02);
  }

  const catGroup = new THREE.Group();
  catGroup.position.set(-9.65, 0.27, 5.45);
  world.add(catGroup);
  const catMaterial = new THREE.MeshPhysicalMaterial({ color: "#48342e", roughness: 0.42, clearcoat: 0.25 });
  const catEye = new THREE.MeshBasicMaterial({ color: "#e3d577", toneMapped: false });
  sphere(catGroup, 0.36, [0, 0.24, 0], catMaterial, [1.45, 0.68, 0.72]);
  sphere(catGroup, 0.27, [0.37, 0.34, 0], catMaterial, [0.9, 0.9, 0.85]);
  for (const earX of [0.23, 0.5]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 8), catMaterial);
    ear.position.set(earX, 0.63, 0);
    ear.rotation.z = earX > 0.3 ? 0.25 : -0.25;
    catGroup.add(ear);
  }
  sphere(catGroup, 0.035, [0.52, 0.4, 0.17], catEye);
  sphere(catGroup, 0.035, [0.52, 0.4, -0.17], catEye);
  const catTailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.43, 0.28, 0),
    new THREE.Vector3(-0.72, 0.38, 0),
    new THREE.Vector3(-0.85, 0.8, 0),
    new THREE.Vector3(-0.65, 1.0, 0),
  ]);
  const catTail = new THREE.Mesh(new THREE.TubeGeometry(catTailCurve, 18, 0.065, 8, false), catMaterial);
  catGroup.add(catTail);
  catGroup.userData.tail = catTail;

  function addCeilingFan(x: number, z: number): void {
    const rod = cylinder(world, 0.045, 0.045, 1.05, [x, 12.02, z], cableMaterial, 10);
    rod.castShadow = false;
    const rotor = new THREE.Group();
    rotor.position.set(x, 11.48, z);
    world.add(rotor);
    cylinder(rotor, 0.2, 0.28, 0.22, [0, 0, 0], materials.steel, 18);
    for (let blade = 0; blade < 4; blade += 1) {
      const bladeArm = new THREE.Group();
      bladeArm.rotation.y = blade * Math.PI / 2;
      rotor.add(bladeArm);
      box(bladeArm, [2.2, 0.08, 0.32], [0.98, 0, 0], materials.darkSteel, 0.06);
    }
    fanRotors.push({ group: rotor, speed: 0.9 + x * 0.008, axis: "y" });
  }

  for (const x of [-10.5, 0, 10.5]) addCeilingFan(x, 0.45);

  function addWallFan(x: number): void {
    const mount = box(world, [0.38, 0.55, 0.3], [x, 6.5, -10.12], materials.darkSteel, 0.06);
    mount.castShadow = false;
    const rotor = new THREE.Group();
    rotor.position.set(x, 6.5, -9.9);
    world.add(rotor);
    const hub = cylinder(rotor, 0.16, 0.16, 0.18, [0, 0, 0], materials.steel, 18);
    hub.rotation.x = Math.PI / 2;
    for (let blade = 0; blade < 3; blade += 1) {
      const bladeArm = new THREE.Group();
      bladeArm.rotation.z = blade * Math.PI * 2 / 3;
      rotor.add(bladeArm);
      box(bladeArm, [0.15, 1.25, 0.06], [0, 0.63, 0], materials.steel, 0.05);
    }
    fanRotors.push({ group: rotor, speed: 1.7 + x * 0.01, axis: "z" });
  }

  addWallFan(-14.1);
  addWallFan(14.1);
  for (const [x, z] of [[-9.65, 5.45], [-4, 7.25], [4, 7.25]]) addSteam([x, 0.8, z], 2);

  const neonSpill = new THREE.PointLight("#e25299", 8, 15, 2);
  neonSpill.position.set(0, 6.6, -7.5);
  scene.add(neonSpill);
  const amberSpill = new THREE.PointLight("#ffd9a0", 5, 14, 2);
  amberSpill.position.set(0, 3, -7.7);
  scene.add(amberSpill);
  const signLight = new THREE.PointLight("#ffd9a0", 10, 18, 2);
  signLight.position.set(-1, 7.5, -8);
  scene.add(signLight);
  const rushSpill = new THREE.PointLight("#ffd9a0", 0, 20, 1.8);
  rushSpill.position.set(0, 3.2, -2.6);
  scene.add(rushSpill);
  const outageCandleLight = new THREE.PointLight("#ffd9a0", 0, 12, 2);
  outageCandleLight.position.set(0, 2.2, 1.2);
  scene.add(outageCandleLight);

  const lanternMaterial = new THREE.MeshPhysicalMaterial({
    color: "#b83a2d",
    emissive: "#e14b31",
    emissiveIntensity: initialPreset.emissiveScale * 0.5,
    roughness: 0.38,
    clearcoat: 0.45,
  });
  practicalEmissiveMaterials.push(lanternMaterial);
  for (const x of [-7.8, 0, 7.8]) {
    cylinder(world, 0.055, 0.055, 0.55, [x, 6.88, -2.5], cableMaterial, 8);
    sphere(world, 0.34, [x, 6.4, -2.5], lanternMaterial, [0.8, 1.2, 0.8]);
    cylinder(world, 0.14, 0.14, 0.08, [x, 6.02, -2.5], materials.darkSteel, 10);
    const lanternGlow = new THREE.PointLight("#ffd9a0", 4.5, 10, 2);
    lanternGlow.position.set(x, 6.35, -2.5);
    scene.add(lanternGlow);
    lanternLights.push(lanternGlow);
  }

  const hangingBulbs: THREE.Mesh[] = [];
  const bulbLights: THREE.PointLight[] = [];
  const bulbPositions = [
    [-13.1, 7.12, -0.4], [-8.2, 6.8, -0.1], [-3.1, 7, -0.25],
    [2.8, 6.78, -0.2], [8, 6.98, -0.05], [13.1, 6.76, -0.2],
  ];
  for (const [index, position] of bulbPositions.entries()) {
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 5.6, 6),
      cableMaterial,
    );
    cord.position.set(position[0], position[1] + 2.8, position[2]);
    world.add(cord);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.34, 18, 1, true),
      new THREE.MeshPhysicalMaterial({ color: index % 2 ? "#b53930" : "#d3b279", roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide }),
    );
    shade.position.set(position[0], position[1] - 0.04, position[2]);
    shade.rotation.x = Math.PI;
    world.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), materials.warmBulb);
    bulb.position.set(position[0], position[1] - 0.26, position[2]);
    world.add(bulb);
    hangingBulbs.push(bulb);
    const light = new THREE.PointLight("#ffd9a0", index % 2 ? 12 : 14, 18, 2.2);
    light.position.copy(bulb.position);
    scene.add(light);
    bulbLights.push(light);
  }
  const bulbBaseIntensities = bulbLights.map((light) => light.intensity);

  const fluorescentMaterial = new THREE.MeshBasicMaterial({ color: "#FFF1D6", toneMapped: false });
  const fluorescentLights: THREE.Mesh[] = [];
  for (const x of [-11, -5.5, 0, 5.5, 11]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.2, 12), fluorescentMaterial);
    tube.rotation.z = Math.PI / 2;
    tube.position.set(x, 8.56, -4.7);
    world.add(tube);
    fluorescentLights.push(tube);
  }
  const fluorescentSpill = new THREE.PointLight("#FFF1D6", 6, 24, 2);
  fluorescentSpill.position.set(0, 8.1, -4);
  scene.add(fluorescentSpill);

  const rainCount = 520;
  const rainPositions = new Float32Array(rainCount * 3);
  const rainVelocity = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i += 1) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 60;
    rainPositions[i * 3 + 1] = Math.random() * 18;
    rainPositions[i * 3 + 2] = 4 + Math.random() * 18;
    rainVelocity[i] = 0.08 + Math.random() * 0.12;
  }
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
  const rainMaterial = new THREE.PointsMaterial({ color: "#ffd0ad", size: 0.055, transparent: true, opacity: 0.24, depthWrite: false });
  const rain = new THREE.Points(
    rainGeometry,
    rainMaterial,
  );
  scene.add(rain);
  rain.visible = true;

  const skyline = new THREE.Group();
  scene.add(skyline);
  const buildingMaterial = new THREE.MeshPhysicalMaterial({ color: "#493747", roughness: 0.88, metalness: 0.02 });
  const windowMaterial = new THREE.MeshBasicMaterial({ color: "#ffc77a", toneMapped: false });
  facadeWindowMaterials.push(windowMaterial);
  for (let i = 0; i < 20; i += 1) {
    const width = 2 + Math.random() * 4;
    const height = 5 + Math.random() * 13;
    const x = -39 + i * 4.1;
    const building = new THREE.Mesh(new THREE.BoxGeometry(width, height, 3), buildingMaterial);
    building.position.set(x, height / 2 - 0.4, -26 - Math.random() * 8);
    skyline.add(building);
    for (let row = 0; row < Math.floor(height / 2); row += 1) {
      if (Math.random() < 0.3) continue;
      const windowMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.42), windowMaterial);
      windowMesh.position.set(x + (Math.random() - 0.5) * width * 0.7, 1 + row * 1.6, building.position.z + 1.52);
      skyline.add(windowMesh);
    }
  }
  const towerMaterial = new THREE.MeshPhysicalMaterial({
    color: "#c9b99e",
    emissive: "#ffc77a",
    emissiveIntensity: 0.28,
    metalness: 0.38,
    roughness: 0.34,
  });
  for (const x of [-1.15, 1.15]) {
    box(skyline, [1.25, 23, 1.25], [x, 11.5, -58], towerMaterial, 0.08);
    box(skyline, [1.65, 0.28, 1.65], [x, 4.5, -58], materials.steel, 0.08);
    cylinder(skyline, 0.045, 0.09, 3.1, [x, 24.55, -58], towerMaterial, 10);
  }
  box(skyline, [4.6, 0.55, 0.75], [0, 15.8, -58], towerMaterial, 0.08);
  skyline.visible = true;

  const neighborhood = new THREE.Group();
  scene.add(neighborhood);
  const asphaltMaterial = new THREE.MeshPhysicalMaterial({
    color: "#3d3b50",
    metalness: 0.14,
    roughness: 0.38,
    clearcoat: 0.6,
    clearcoatRoughness: 0.22,
  });
  const curbMaterial = new THREE.MeshPhysicalMaterial({ color: "#806653", roughness: 0.72 });
  const laneMaterial = new THREE.MeshBasicMaterial({ color: "#dbb982", toneMapped: false });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(120, 14), asphaltMaterial);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.255, 21);
  road.receiveShadow = true;
  neighborhood.add(road);
  for (const z of [13.7, 28.3]) {
    box(neighborhood, [120, 0.16, 1.7], [0, -0.22, z], curbMaterial, 0.04);
    box(neighborhood, [120, 0.08, 2.2], [0, -0.31, z + (z < 20 ? -1.6 : 1.6)], materials.concrete, 0.02);
  }
  for (let x = -56; x <= 56; x += 7) {
    box(neighborhood, [3.1, 0.012, 0.12], [x, -0.244, 21], laneMaterial, 0);
  }
  function addNeighborShop(
    x: number,
    z: number,
    width: number,
    depth: number,
    height: number,
    title: string,
    accent: string,
    wallColor: string,
  ): void {
    const wall = new THREE.MeshPhysicalMaterial({ color: wallColor, roughness: 0.72, metalness: 0.08 });
    const front = z + depth / 2;
    box(neighborhood, [width, height, depth], [x, height / 2 - 0.25, z], wall, 0.08);
    box(neighborhood, [width + 0.25, 0.2, depth + 0.25], [x, height - 0.18, z], materials.darkSteel, 0.035);
    box(neighborhood, [width + 0.1, 1.25, 0.24], [x, 1.0, front + 0.13], materials.darkSteel, 0.035);
    const windows = new THREE.MeshBasicMaterial({ color: "#ffc77a", toneMapped: false });
    facadeWindowMaterials.push(windows);
    const panes = Math.max(2, Math.floor(width / 1.6));
    for (let pane = 0; pane < panes; pane += 1) {
      const paneX = x - width / 2 + (pane + 0.5) * (width / panes);
      const floors = Math.max(2, Math.floor((height - 2.2) / 2.2));
      for (let floor = 0; floor < floors; floor += 1) {
        const y = 2.55 + floor * 2.15;
        const lit = (pane + floor) % 4 !== 0;
        const paneMaterial = lit
          ? windows
          : new THREE.MeshBasicMaterial({ color: "#6a4744", toneMapped: false });
        facadeWindowMaterials.push(paneMaterial);
        const windowMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.2), paneMaterial);
        windowMesh.position.set(paneX, y, front + 0.025);
        neighborhood.add(windowMesh);
        box(neighborhood, [0.055, 1.3, 0.055], [paneX, y, front + 0.06], materials.steel, 0.012);
        for (let slat = 0; slat < 4; slat += 1) {
          box(neighborhood, [0.76, 0.035, 0.035], [paneX, y - 0.38 + slat * 0.25, front + 0.085], materials.darkSteel, 0.01);
        }
        if (floor > 0 && pane % 2 === 0) {
          box(neighborhood, [0.56, 0.34, 0.42], [paneX + 0.58, y - 0.44, front + 0.22], materials.steel, 0.025);
          box(neighborhood, [0.48, 0.08, 0.36], [paneX + 0.58, y - 0.25, front + 0.23], materials.darkSteel, 0.015);
        }
      }
    }
    box(neighborhood, [width + 0.45, 0.24, 1.25], [x, 3.78, front + 0.55], materials.redPaint, 0.04);
    sign(
      neighborhood,
      title,
      "OPEN LATE · KUALA LUMPUR",
      accent,
      [Math.min(width + 0.2, 5.8), 0.75],
      [x, 4.48, front + 0.58],
    );
    for (const side of [-1, 1]) {
      box(neighborhood, [0.08, height, 0.08], [x + side * (width / 2 - 0.08), height / 2 - 0.24, front + 0.18], materials.steel, 0.015);
    }
  }

  addNeighborShop(-23, -5.3, 6.4, 7, 12.2, "KEDAI RUNCIT", "#ffc77a", "#E3C77A");
  addNeighborShop(23, -5.3, 6.4, 7, 11.2, "MOTOR WORKS", "#c2d081", "#6FA39B");
  addNeighborShop(-23.4, 4.1, 5.2, 6.2, 10.4, "KOPITIAM", "#ff9c91", "#D9A5A0");
  addNeighborShop(23.4, 4.1, 5.2, 6.2, 11.1, "KEDAI 24 JAM", "#f2d6ac", "#E8D9BC");

  const motorRubber = new THREE.MeshPhysicalMaterial({ color: "#111719", roughness: 0.8 });
  const motorChrome = new THREE.MeshPhysicalMaterial({ color: "#82918e", metalness: 0.72, roughness: 0.28 });
  const motorPaint = new THREE.MeshPhysicalMaterial({ color: "#a83b37", metalness: 0.24, roughness: 0.28, clearcoat: 0.8 });
  for (const [index, x] of [-7, 0, 7].entries()) {
    const bike = new THREE.Group();
    bike.position.set(x, 0, 17.4 + (index % 2) * 1.2);
    neighborhood.add(bike);
    for (const wheelX of [-0.82, 0.82]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.075, 8, 18), motorRubber);
      wheel.position.set(wheelX, 0.08, 0);
      bike.add(wheel);
      const hub = cylinder(bike, 0.08, 0.08, 0.16, [wheelX, 0.08, 0], motorChrome, 12);
      hub.rotation.x = Math.PI / 2;
    }
    box(bike, [1.32, 0.13, 0.12], [0, 0.43, 0], motorChrome, 0.035);
    box(bike, [0.8, 0.38, 0.46], [-0.1, 0.65, 0], index === 1 ? materials.redPaint : motorPaint, 0.1);
    box(bike, [0.72, 0.12, 0.38], [0.35, 0.98, 0], materials.darkSteel, 0.06);
    const handlebar = box(bike, [0.72, 0.08, 0.08], [-0.85, 0.82, 0], motorChrome, 0.02);
    handlebar.rotation.z = -0.18;
    sphere(bike, 0.09, [-1.12, 0.57, 0], materials.warmBulb);
  }

  for (const x of [-19, 19]) {
    cylinder(neighborhood, 0.07, 0.11, 6.7, [x, 3.1, 18.4], materials.darkSteel, 12);
    const arm = box(neighborhood, [1.4, 0.08, 0.08], [x + (x < 0 ? 0.6 : -0.6), 6.35, 18.4], materials.darkSteel, 0.025);
    const lamp = new THREE.MeshPhysicalMaterial({ color: "#d8aa65", emissive: "#ffad5c", emissiveIntensity: 2.1, roughness: 0.3 });
    const shade = sphere(neighborhood, 0.19, [arm.position.x, 6.22, 18.4], lamp, [1.25, 0.52, 0.75]);
    shade.castShadow = false;
    const streetLight = new THREE.PointLight("#ffe1b8", 8, 14, 2.2);
    streetLight.position.copy(shade.position);
    scene.add(streetLight);
    streetLights.push(streetLight);
  }

  const palmMaterial = new THREE.MeshPhysicalMaterial({ color: "#24483d", roughness: 0.86 });
  const trunkMaterial = new THREE.MeshPhysicalMaterial({ color: "#634b37", roughness: 0.92 });
  for (const x of [-29, 29]) {
    const palm = new THREE.Group();
    palm.position.set(x, -0.28, 12.5);
    neighborhood.add(palm);
    const trunk = cylinder(palm, 0.2, 0.33, 6.4, [0, 3.2, 0], trunkMaterial, 10);
    trunk.rotation.z = x < 0 ? -0.08 : 0.08;
    for (let frond = 0; frond < 7; frond += 1) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.24, 3.2, 5), palmMaterial);
      leaf.position.set(Math.cos(frond * Math.PI * 2 / 7) * 1.15, 6.2, Math.sin(frond * Math.PI * 2 / 7) * 1.15);
      leaf.rotation.z = Math.cos(frond * Math.PI * 2 / 7) * 0.82;
      leaf.rotation.x = Math.sin(frond * Math.PI * 2 / 7) * 0.82;
      palm.add(leaf);
    }
  }

  const starsGeometry = new THREE.BufferGeometry();
  const starPositions = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i += 1) {
    starPositions[i * 3] = (Math.random() - 0.5) * 150;
    starPositions[i * 3 + 1] = 13 + Math.random() * 55;
    starPositions[i * 3 + 2] = -75 - Math.random() * 35;
  }
  starsGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starsGeometry,
    new THREE.PointsMaterial({ color: "#9bc5cc", size: 0.14, transparent: true, opacity: 0.48, sizeAttenuation: true }),
  );
  scene.add(stars);

  const viewerVisits = new Map<string, { visits: number; seat: number }>();
  const occupiedSeats = new Map<number, string>();
  const activeCustomers: CustomerActor[] = [];
  const floatingReactions: FloatingReaction[] = [];
  const maxFloatingReactions = 24;
  const crowdedWalkThreshold = 8;
  const maxTrackedViewers = 2_000;
  let namesVisible = true;
  const railTickets: TicketRecord[] = [];
  const dynamicObstacles: Array<{ x: number; z: number; radius: number }> = [];
  const appliedDecorations = new Set<string>();
  const builtStalls = new Set<string>(["nasiLemak", "rotiCanai", "tehTarik", "charKwayTeow"]);
  let rushUntil = 0;
  let heavyRainUntil = 0;
  let powerFlickerUntil = 0;
  let powerOutageUntil = 0;
  let catStealUntil = 0;

  function refreshCustomerTags(): void {
    const firstVisible = Math.max(0, activeCustomers.length - 12);
    activeCustomers.forEach((customer, index) => {
      customer.ticket.visible = namesVisible && index >= firstVisible;
    });
  }

  function makeTicket(name: string, dish: DishId, regular: boolean, showDish = true): THREE.Sprite {
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = showDish ? 88 : 52;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context is unavailable");
    context.fillStyle = "rgba(39, 36, 48, 0.82)";
    context.beginPath();
    context.roundRect(3, 3, canvas.width - 6, canvas.height - 6, 23);
    context.fill();
    context.strokeStyle = regular ? "rgba(255, 217, 160, 0.72)" : "rgba(242, 234, 221, 0.56)";
    context.lineWidth = 3;
    context.stroke();
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#fffaf1";
    context.font = "700 40px Arial Narrow, Arial, sans-serif";
    context.fillText(name.toLocaleUpperCase().slice(0, 19), canvas.width / 2, showDish ? 29 : 26, canvas.width - 32);
    if (showDish) {
      context.fillStyle = "#ffd9a0";
      context.font = "700 24px Arial, sans-serif";
      context.fillText(dishVisuals[dish].label, canvas.width / 2, 62, canvas.width - 32);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }));
    sprite.scale.set(showDish ? 1.7 : 1.52, showDish ? 0.42 : 0.3, 1);
    return sprite;
  }

  function disposeTicket(ticket: THREE.Sprite): void {
    const material = ticket.material as THREE.SpriteMaterial;
    material.map?.dispose();
    material.dispose();
    ticket.removeFromParent();
  }

  function makeChatBubble(message: string): THREE.Sprite {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 192;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context is unavailable");
    context.fillStyle = "rgba(255, 249, 235, 0.94)";
    context.strokeStyle = "rgba(75, 59, 58, 0.82)";
    context.lineWidth = 6;
    context.beginPath();
    context.roundRect(6, 6, 628, 154, 26);
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(303, 158);
    context.lineTo(337, 158);
    context.lineTo(320, 187);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = "#322c32";
    context.font = "600 52px Arial, sans-serif";
    context.textBaseline = "middle";
    context.textAlign = "center";
    const words = message.replace(/\s+/g, " ").trim().slice(0, 72).split(" ");
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (context.measureText(candidate).width > 558 && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
    const visibleLines = lines.slice(0, 2);
    if (lines.length > 2 && visibleLines[1]) visibleLines[1] = `${visibleLines[1].slice(0, 35)}…`;
    visibleLines.forEach((text, index) => {
      context.fillText(text, canvas.width / 2, visibleLines.length === 1 ? 82 : 58 + index * 58, 558);
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }));
    sprite.scale.set(2.75, 0.92, 1);
    return sprite;
  }

  function replaceChatBubble(actor: CustomerActor, message: string): void {
    if (actor.chatBubble) disposeTicket(actor.chatBubble);
    actor.chatBubble = makeChatBubble(message || "Hello!");
    actor.chatBubble.position.set(0, 3.82, 0);
    actor.chatBubbleUntil = performance.now() / 1000 + 4.5;
    actor.group.add(actor.chatBubble);
  }

  function makeReactionSprite(icon: string): THREE.Sprite {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D context is unavailable");
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = "100px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif";
    context.shadowColor = "rgba(44, 36, 48, 0.55)";
    context.shadowBlur = 12;
    context.fillText(icon, 64, 66, 118);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }));
  }

  function showReaction(event: NormalizedEvent): void {
    let icon: string | undefined;
    if (event.type === "like") icon = "❤️";
    else if (event.type === "share") icon = "🔗";
    else if (event.type === "gift") icon = "🎁";
    else if (event.type === "follow" || event.type === "subscribe") icon = "💖";
    else if (event.type === "join") icon = "👋";
    if (!icon) return;

    const target = activeCustomers.find((customer) => customer.id === event.user.id)?.group;
    if (!target) return;

    const sprite = makeReactionSprite(icon);
    sprite.position.set(0, 4.24, 0);
    target.add(sprite);
    floatingReactions.push({
      sprite,
      group: target,
      startedAt: performance.now() / 1000,
      duration: 1.7,
      phase: Math.random() * Math.PI * 2,
    });
    while (floatingReactions.length > maxFloatingReactions) {
      const oldest = floatingReactions.shift();
      if (oldest) disposeTicket(oldest.sprite);
    }
  }

  function setRailOrder(id: string, name: string, dish: DishId, regular: boolean): void {
    const existingIndex = railTickets.findIndex((ticket) => ticket.id === id);
    if (existingIndex >= 0) {
      disposeTicket(railTickets[existingIndex].sprite);
      railTickets.splice(existingIndex, 1);
    }
    const sprite = makeTicket(name, dish, regular);
    ticketRail.add(sprite);
    railTickets.push({ id, sprite });
    if (railTickets.length > 6) {
      const oldest = railTickets.shift();
      if (oldest) disposeTicket(oldest.sprite);
    }
    railTickets.forEach((ticket, index) => {
      ticket.sprite.position.set((index - (railTickets.length - 1) / 2) * 3.35, 3.93, 0.08);
    });
  }

  const customerOutfits = ["#3E638A", "#597A60", "#C59B43", "#E6DDC7", "#777780", "#7E4B53"]
    .map((color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.46, clearcoat: 0.16 }));
  const customerSkins = ["#efbd97", "#d69a72", "#b77855", "#895740"]
    .map((color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.58 }));
  const customerHairs = ["#17191b", "#30251f", "#4b3022", "#292d32"]
    .map((color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.74 }));
  const customerTrousers = new THREE.MeshPhysicalMaterial({ color: "#3d302e", roughness: 0.7 });
  const customerShoes = new THREE.MeshPhysicalMaterial({ color: "#352926", roughness: 0.52, clearcoat: 0.28 });
  const customerEyes = new THREE.MeshBasicMaterial({ color: "#15191b" });

  function makeCustomerFigure(id: string): {
    group: THREE.Group;
    head: THREE.Group;
    legPivots: THREE.Group[];
    arms: THREE.Mesh[];
    hands: THREE.Mesh[];
  } {
    let seed = 0;
    for (const character of id) seed = (seed * 31 + character.charCodeAt(0)) >>> 0;
    const outfit = customerOutfits[seed % customerOutfits.length]!;
    const skin = customerSkins[(seed >>> 4) % customerSkins.length]!;
    const hair = customerHairs[(seed >>> 8) % customerHairs.length]!;
    const group = new THREE.Group();
    box(group, [0.58, 0.72, 0.38], [0, 1.37, 0], outfit, 0.13);
    cylinder(group, 0.14, 0.15, 0.2, [0, 1.83, 0], skin, 16);
    const head = new THREE.Group();
    head.position.set(0, 2.2, 0.02);
    group.add(head);
    sphere(head, 0.41, [0, 0, 0], skin, [1, 1.04, 0.95]);
    sphere(head, 0.4, [0, 0.22, -0.06], hair, [1.1, 0.72, 1]);
    for (const eyeX of [-0.13, 0.13]) sphere(head, 0.033, [eyeX, 0, 0.358], customerEyes);
    box(head, [0.11, 0.025, 0.018], [0, -0.14, 0.381], hair, 0.006);
    const arms: THREE.Mesh[] = [];
    const hands: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const arm = box(group, [0.19, 0.57, 0.2], [side * 0.36, 1.38, 0.08], outfit, 0.075);
      arm.rotation.z = side * -0.12;
      arms.push(arm);
      hands.push(sphere(group, 0.105, [side * 0.34, 1.09, 0.21], skin));
    }
    const legPivots: THREE.Group[] = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.16, 0.97, 0.03);
      group.add(hip);
      box(hip, [0.19, 0.7, 0.2], [0, -0.34, 0], customerTrousers, 0.055);
      box(hip, [0.22, 0.14, 0.34], [0, -0.72, 0.12], customerShoes, 0.04);
      legPivots.push(hip);
    }
    return { group, head, legPivots, arms, hands };
  }

  const ambientCooks = [-10.5, -3.5, 3.5, 10.5].map((x, index) => {
    const cook = makeCustomerFigure(`hawker-cook-${index}`);
    cook.group.position.set(x, 0.28, -7.55);
    cook.arms[0].rotation.x = -0.24;
    cook.arms[1].rotation.x = -0.18;
    world.add(cook.group);
    return cook;
  });

  function disposeCustomer(actor: CustomerActor): void {
    actor.group.removeFromParent();
    disposeTicket(actor.ticket);
    if (actor.chatBubble) disposeTicket(actor.chatBubble);
  }

  function findWalkPath(start: THREE.Vector3, seatIndex: number, ignoreSeatIndex = -1): THREE.Vector3[] {
    const targetSeat = customerSeats[seatIndex];
    const target = new THREE.Vector3(targetSeat.x, 0, targetSeat.z);
    const step = 0.5;
    const minX = -15.5;
    const minZ = -9.5;
    const columns = 63;
    const rows = 41;
    const cellIndex = (column: number, row: number): number => row * columns + column;
    const cellPoint = (index: number): THREE.Vector3 => new THREE.Vector3(
      minX + (index % columns) * step,
      0,
      minZ + Math.floor(index / columns) * step,
    );
    const blocked = (x: number, z: number): boolean => {
      if (x < minX || x > 15.5 || z < minZ || z > 10.5) return true;
      if (x > -13.9 && x < 13.9 && z > -7.5 && z < -5.45) return true;
      if ([-15.25, 15.25].some((postX) => Math.hypot(x - postX, z - 2.7) < 0.56)) return true;
      if (Math.hypot(x + 9.65, z - 5.45) < 0.48) return true;
      if (diningTables.some((table) => Math.hypot(x - table.x, z - table.z) < 1.38)) return true;
      if (dynamicObstacles.some((obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.radius)) return true;
      return customerSeats.some((seat, index) =>
        index !== seatIndex && index !== ignoreSeatIndex && Math.hypot(x - seat.x, z - seat.z) < 0.72,
      );
    };

    function searchPath(entry: THREE.Vector3): THREE.Vector3[] | undefined {
      const startColumn = Math.round((entry.x - minX) / step);
      const startRow = Math.round((entry.z - minZ) / step);
      const targetColumn = Math.round((target.x - minX) / step);
      const targetRow = Math.round((target.z - minZ) / step);
      if (
        startColumn < 0 || startColumn >= columns || startRow < 0 || startRow >= rows ||
        targetColumn < 0 || targetColumn >= columns || targetRow < 0 || targetRow >= rows ||
        blocked(entry.x, entry.z) || blocked(target.x, target.z)
      ) return undefined;
      const startIndex = cellIndex(startColumn, startRow);
      const targetIndex = cellIndex(targetColumn, targetRow);
      const total = columns * rows;
      const costs = new Float32Array(total);
      costs.fill(Number.POSITIVE_INFINITY);
      const estimates = new Float32Array(total);
      estimates.fill(Number.POSITIVE_INFINITY);
      const previous = new Int32Array(total);
      previous.fill(-1);
      const open = [startIndex];
      const inOpen = new Uint8Array(total);
      const closed = new Uint8Array(total);
      costs[startIndex] = 0;
      estimates[startIndex] = Math.hypot(targetColumn - startColumn, targetRow - startRow);
      inOpen[startIndex] = 1;
      const directions = [
        [-1, -1], [0, -1], [1, -1],
        [-1, 0],              [1, 0],
        [-1, 1],  [0, 1],  [1, 1],
      ];

      while (open.length > 0) {
        let bestPosition = 0;
        for (let index = 1; index < open.length; index += 1) {
          if (estimates[open[index]] < estimates[open[bestPosition]]) bestPosition = index;
        }
        const [current] = open.splice(bestPosition, 1);
        inOpen[current] = 0;
        if (current === targetIndex) {
          const route: number[] = [current];
          for (let cursor = previous[current]; cursor >= 0; cursor = previous[cursor]) route.push(cursor);
          route.reverse();
          const points = [entry, ...route.slice(1, -1).map(cellPoint), target];
          const simplified = [points[0]];
          const clearSegment = (from: THREE.Vector3, to: THREE.Vector3): boolean => {
            const samples = Math.ceil(from.distanceTo(to) / (step * 0.4));
            for (let sample = 1; sample < samples; sample += 1) {
              const t = sample / samples;
              if (blocked(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t)) return false;
            }
            return true;
          };
          let anchor = 0;
          while (anchor < points.length - 1) {
            let next = points.length - 1;
            while (next > anchor + 1 && !clearSegment(points[anchor], points[next])) next -= 1;
            simplified.push(points[next]);
            anchor = next;
          }
          return simplified;
        }
        closed[current] = 1;
        const column = current % columns;
        const row = Math.floor(current / columns);
        for (const [deltaX, deltaZ] of directions) {
          const nextX = column + deltaX;
          const nextZ = row + deltaZ;
          if (nextX < 0 || nextX >= columns || nextZ < 0 || nextZ >= rows) continue;
          const nextIndex = cellIndex(nextX, nextZ);
          if (closed[nextIndex] || blocked(minX + nextX * step, minZ + nextZ * step)) continue;
          if (
            deltaX !== 0 && deltaZ !== 0 &&
            (blocked(minX + nextX * step, minZ + row * step) ||
              blocked(minX + column * step, minZ + nextZ * step))
          ) continue;
          const moveCost = deltaX !== 0 && deltaZ !== 0 ? Math.SQRT2 : 1;
          const candidateCost = costs[current] + moveCost;
          if (candidateCost >= costs[nextIndex]) continue;
          previous[nextIndex] = current;
          costs[nextIndex] = candidateCost;
          estimates[nextIndex] = candidateCost + Math.hypot(targetColumn - nextX, targetRow - nextZ);
          if (!inOpen[nextIndex]) {
            open.push(nextIndex);
            inOpen[nextIndex] = 1;
          }
        }
      }
      return undefined;
    }

    const entries = [
      start,
      new THREE.Vector3(-14.2, 0, 10.1),
      new THREE.Vector3(14.2, 0, 10.1),
      new THREE.Vector3(0, 0, 10.1),
    ];
    for (const entry of entries) {
      const path = searchPath(entry);
      if (path) return path;
    }
    throw new Error(`Could not find a clear route to customer seat ${seatIndex}.`);
  }

  function retireCustomer(actor: CustomerActor): void {
    const index = activeCustomers.indexOf(actor);
    if (index >= 0) activeCustomers.splice(index, 1);
    if (occupiedSeats.get(actor.seat) === actor.id) occupiedSeats.delete(actor.seat);
    disposeCustomer(actor);
    refreshCustomerTags();
  }

  function chooseSeat(preferred: number): number {
    let freeSeats = customerSeats
      .map((seat, index) => ({ seat, index }))
      .filter(({ index }) => !occupiedSeats.has(index));
    if (freeSeats.length === 0) {
      if (!addUnlockedTableOnDemand()) {
        const oldest = activeCustomers[0];
        if (oldest) retireCustomer(oldest);
      }
      freeSeats = customerSeats
        .map((seat, index) => ({ seat, index }))
        .filter(({ index }) => !occupiedSeats.has(index));
    }
    if (preferred >= 0) {
      const favorite = freeSeats.find(({ index }) => index === preferred);
      if (favorite) return favorite.index;
      const favoriteTable = customerSeats[preferred]?.table;
      const sameTable = freeSeats.filter(({ seat }) => seat.table === favoriteTable);
      if (sameTable.length > 0) return sameTable[Math.floor(Math.random() * sameTable.length)].index;
    }
    return freeSeats[Math.floor(Math.random() * freeSeats.length)].index;
  }

  function startRandomWander(actor: CustomerActor, now: number): boolean {
    const available = customerSeats
      .map((seat, index) => ({ seat, index }))
      .filter(({ index }) => index !== actor.seat && !occupiedSeats.has(index));
    if (available.length === 0) return false;
    const destination = available[Math.floor(Math.random() * available.length)];
    if (!destination) return false;

    const start = actor.group.position.clone();
    start.y = 0;
    let path: THREE.Vector3[];
    try {
      path = findWalkPath(start, destination.index, actor.seat);
    } catch {
      return false;
    }
    if (path[0]?.distanceTo(start) > 0.25) return false;
    const pathLength = path.slice(1).reduce(
      (length, point, index) => length + path[index].distanceTo(point),
      0,
    );
    if (occupiedSeats.get(actor.seat) === actor.id) occupiedSeats.delete(actor.seat);
    occupiedSeats.set(destination.index, actor.id);
    actor.seat = destination.index;
    actor.targetYaw = destination.seat.yaw;
    actor.path = path;
    actor.pathLength = pathLength;
    actor.startedAt = now;
    actor.seated = false;
    actor.isWandering = true;
    actor.nextWanderAt = Number.POSITIVE_INFINITY;
    return true;
  }

  function welcomeCustomer(event: NormalizedEvent, forcedSeat?: number, announce = true, transient = false): void {
    if (event.type !== "chat" && event.type !== "join") return;
    const isChat = event.type === "chat";
    const id = event.user.id;
    const name = event.user.name || "A regular";
    let visit = viewerVisits.get(id);
    if (!visit) {
      visit = { visits: 0, seat: -1 };
      if (!transient) {
        if (viewerVisits.size >= maxTrackedViewers) {
          const oldestViewer = viewerVisits.keys().next().value;
          if (oldestViewer !== undefined) viewerVisits.delete(oldestViewer);
        }
        viewerVisits.set(id, visit);
      }
    }
    if (!transient) visit.visits += 1;
    const regular = !transient && visit.visits > 1;
    const dish = event.dishId ?? dishIds[Math.floor(Math.random() * dishIds.length)];
    let actor = activeCustomers.find((customer) => customer.id === id);
    if (actor) {
      actor.name = name;
      if (isChat || !actor.ticketShowsDish) {
        disposeTicket(actor.ticket);
        actor.ticket = makeTicket(name, dish, regular, isChat);
        actor.ticket.position.set(0, 3.03, 0);
        actor.group.add(actor.ticket);
      }
      if (isChat) {
        actor.order = dish;
        actor.ticketOrderUntil = performance.now() / 1000 + 3.5;
        actor.ticketShowsDish = true;
      }
    } else {
      if (occupiedSeats.size >= customerSeats.length) addUnlockedTableOnDemand();
      while (activeCustomers.length >= maxActiveCustomers) {
        const oldest = activeCustomers[0];
        if (!oldest) break;
        retireCustomer(oldest);
      }
      const seatIndex = forcedSeat !== undefined && !occupiedSeats.has(forcedSeat)
        ? forcedSeat
        : chooseSeat(visit.seat);
      if (!transient && visit.seat < 0) visit.seat = seatIndex;
      const seat = customerSeats[seatIndex];
      const figure = makeCustomerFigure(id);
      const start = new THREE.Vector3(-13.4 + Math.random() * 26.8, 0, 10.1);
      const path = activeCustomers.length >= crowdedWalkThreshold
        ? [new THREE.Vector3(seat.x, 0, seat.z)]
        : findWalkPath(start, seatIndex);
      const pathLength = path.slice(1).reduce((length, point, index) => length + path[index].distanceTo(point), 0);
      actor = {
        id,
        name,
        seat: seatIndex,
        group: figure.group,
        head: figure.head,
        legPivots: figure.legPivots,
        arms: figure.arms,
        hands: figure.hands,
        ticket: makeTicket(name, dish, regular, isChat),
        chatBubble: null,
        chatBubbleUntil: 0,
        ticketOrderUntil: isChat ? performance.now() / 1000 + 3.5 : 0,
        ticketShowsDish: isChat,
        startedAt: performance.now() / 1000,
        path,
        pathLength,
        targetYaw: seat.yaw,
        order: dish,
        seated: false,
        isWandering: false,
        nextWanderAt: 0,
      };
      actor.group.position.copy(path[0]);
      actor.group.rotation.y = Math.PI;
      actor.ticket.position.set(0, 3.03, 0);
      actor.group.add(actor.ticket);
      scene.add(actor.group);
      activeCustomers.push(actor);
      occupiedSeats.set(seatIndex, id);
      refreshCustomerTags();
    }
    if (isChat) {
      replaceChatBubble(actor, event.text?.trim() || "Hello!");
      actor.order = dish;
      const station = dishVisuals[dish].station;
      stationActivityUntil[station] = Math.max(stationActivityUntil[station], performance.now() / 1000 + 5.5);
      setRailOrder(id, name, dish, regular);
      if (announce) showMoment(`${name.slice(0, 18)}: ${dishVisuals[dish].label}`);
    }
  }

  function buildStallVisual(stall: string): void {
    if (builtStalls.has(stall)) return;
    builtStalls.add(stall);
    if (stall === "satay") {
      sign(world, "SATAY", "FRESH OFF THE GRILL", "#ff9c59", [2.4, 0.72], [12.1, 3.2, -6.2]);
      stationActivityUntil[3] = Math.max(stationActivityUntil[3], performance.now() / 1000 + 5);
      return;
    }

    const isIceKacang = stall === "iceKacang";
    const x = isIceKacang ? -12.4 : 12.4;
    const z = -0.75;
    const cart = new THREE.Group();
    cart.position.set(x, 0, z);
    world.add(cart);
    box(cart, [2.7, 1.05, 1.5], [0, 0.87, 0], materials.darkSteel, 0.08);
    box(cart, [2.82, 0.16, 1.62], [0, 1.48, 0], materials.steel, 0.055);
    box(cart, [2.75, 0.18, 1.68], [0, 2.0, -0.04], materials.redPaint, 0.06);
    for (const wheelX of [-0.9, 0.9]) {
      cylinder(cart, 0.22, 0.22, 0.12, [wheelX, 0.28, 0.78], materials.darkSteel, 16).rotation.x = Math.PI / 2;
      cylinder(cart, 0.22, 0.22, 0.12, [wheelX, 0.28, -0.78], materials.darkSteel, 16).rotation.x = Math.PI / 2;
    }
    if (isIceKacang) {
      const bowl = new THREE.MeshPhysicalMaterial({ color: "#b65b9b", roughness: 0.24, clearcoat: 0.8 });
      sphere(cart, 0.62, [0, 1.9, 0.08], bowl, [1.15, 0.72, 0.95]);
      sphere(cart, 0.34, [0.08, 2.36, 0.08], new THREE.MeshPhysicalMaterial({ color: "#ead9c7", roughness: 0.82 }), [1, 0.72, 1]);
      sign(cart, "AIS KACANG", "ICE • BEANS • SYRUP", "#ffc77a", [2.7, 0.68], [0, 2.82, -0.9]);
    } else {
      const durian = new THREE.MeshPhysicalMaterial({ color: "#92a54e", roughness: 0.82 });
      for (let index = 0; index < 3; index += 1) {
        sphere(cart, 0.42, [-0.65 + index * 0.65, 1.95, 0.05], durian, [1.1, 0.75, 0.92]);
      }
      sign(cart, "DURIAN CART", "MUSANG KING TONIGHT", "#c5e874", [2.7, 0.68], [0, 2.82, -0.9]);
    }
    dynamicObstacles.push({ x, z, radius: 1.55 });
    const buildLight = new THREE.PointLight(isIceKacang ? "#ffe1b8" : "#c3cf7c", 15, 8, 2);
    buildLight.position.set(x, 3.1, z);
    scene.add(buildLight);
    window.setTimeout(() => scene.remove(buildLight), 1_800);
  }

  function addGiftDecoration(decoration: string, user: string, quiet = false): void {
    if (!appliedDecorations.has(decoration)) {
      if (decoration === "lantern") {
        const lantern = new THREE.MeshPhysicalMaterial({
          color: "#c33e32",
          emissive: "#ef4c24",
          emissiveIntensity: 1.8,
          roughness: 0.32,
          clearcoat: 0.7,
        });
        sphere(world, 0.38, [0, 6.15, -0.15], lantern, [0.8, 1.2, 0.8]);
        const light = new THREE.PointLight("#ffd9a0", 9, 8, 2);
        light.position.set(0, 6.1, -0.05);
        scene.add(light);
      } else if (decoration === "fairyLights") {
        const colors = ["#ff7996", "#ffc77a", "#f1ae62", "#c3cf7c"];
        for (let index = 0; index < 16; index += 1) {
          sphere(world, 0.08, [-7.5 + index, 6.82 + Math.sin(index * 0.55) * 0.2, -0.3],
            new THREE.MeshBasicMaterial({ color: colors[index % colors.length], toneMapped: false }));
        }
      } else if (decoration === "extraFan") {
        addCeilingFan(5.2, 2.6);
      } else if (decoration === "kitten") {
        catStealUntil = performance.now() / 1000 + 8;
      } else if (decoration === "specialPlate") {
        cylinder(world, 0.66, 0.72, 0.1, [0, 1.62, -6.2], materials.steel, 32);
        sphere(world, 0.36, [0, 1.82, -6.2], new THREE.MeshPhysicalMaterial({
          color: "#e5ad51",
          emissive: "#8a431d",
          emissiveIntensity: 0.7,
          roughness: 0.32,
        }), [1.1, 0.45, 0.86]);
      }
      appliedDecorations.add(decoration);
    }
    if (!quiet) showMoment(`${user} upgraded the stall: ${decoration}`);
  }

  function triggerRandomEvent(event: string, durationSec: number): void {
    const until = performance.now() / 1000 + durationSec;
    const moments: Record<string, string> = {
      "heavier-rain": "Rain drums harder on the awning",
      "ingredient-shortage": "The kitchen is running low on ingredients",
      "roti-argument": "Two regulars debate the last roti",
      "cat-steals-fish": "The cat just stole a fish",
      "power-flicker": "The fluorescent lights flicker",
      "birthday-customer": "A birthday regular gets a warm welcome",
    };
    if (event === "heavier-rain") heavyRainUntil = until;
    if (event === "power-flicker") powerFlickerUntil = until;
    if (event === "cat-steals-fish") catStealUntil = until;
    if (event === "ingredient-shortage") {
      stationActivityUntil[Math.floor(Math.random() * stationActivityUntil.length)] = until;
    }
    showMoment(moments[event] ?? event.replaceAll("-", " "));
  }

  function triggerBigGiftEvent(event: string, user: string): void {
    const moments: Record<string, string> = {
      lionDance: `${user} brings the lion dance`,
      vipCritic: `${user} invites a food critic`,
      fireworks: `${user} lights the night sky`,
      powerOutage: `${user} turns the stall candlelit`,
      motorcycleConvoy: `${user} brings a convoy by`,
    };
    if (event === "powerOutage") powerOutageUntil = performance.now() / 1000 + 10;
    if (event === "vipCritic") {
      welcomeCustomer({
        type: "chat",
        ts: Date.now(),
        user: { id: `critic-${Date.now()}`, name: "Midnight Food Critic" },
        dishId: "nasiLemak",
      }, undefined, true, true);
    }
    showMoment(moments[event] ?? `${user} made tonight unforgettable`);
  }

  let rainEnabled = true;
  let cameraDrift = true;
  let momentUntil = 0;
  let nextFlicker = 0;
  const cameraHome = new THREE.Vector3();
  const clock = new THREE.Clock();
  let lastGoalSignText = "";

  function getTimePreset(elapsed: number): TimePreset {
    if (cycleEnabled) {
      const names: TimePresetName[] = ["day", "dusk", "night"];
      const cyclePosition = ((elapsed % 60) / 60) * names.length;
      const index = Math.floor(cyclePosition);
      const from = timePresets[names[index] ?? "day"];
      const to = timePresets[names[(index + 1) % names.length] ?? "dusk"];
      const segment = cyclePosition - index;
      const eased = segment * segment * (3 - 2 * segment);
      return blendTimePresets(from, to, eased);
    }
    const progress = THREE.MathUtils.clamp((elapsed - presetTransitionStarted) / 1.5, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    return blendTimePresets(transitionFrom, timePresets[forcedTime], eased);
  }

  function resize(): void {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;
    camera.aspect = aspect;
    const portraitMode = new URLSearchParams(location.search).get("ratio") === "9:16";
    const distance = portraitMode || aspect < 0.8 ? 28 : aspect < 1.3 ? 27 : 23;
    camera.position.set(distance * (portraitMode ? 0.38 : 0.5), distance * 0.74, distance * 0.9);
    cameraHome.copy(camera.position);
    camera.lookAt(lookTarget);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    composer.setSize(width, height);
    ssaoPass.setSize(width, height);
    gradePass.uniforms.uResolution.value.set(width, height);
  }

  function updateWorld(snapshot: WorldSnapshot): void {
    const stallNames: Record<string, string> = {
      satay: "SATAY STALL",
      iceKacang: "ICE KACANG",
      durianCart: "DURIAN CART",
    };
    const nextStall = ["satay", "iceKacang", "durianCart"].find(
      (stall) => !snapshot.hawker.unlockedStalls.includes(stall as HawkerProgression["unlockedStalls"][number]),
    );
    const headline = nextStall
      ? `NEXT: OPEN ${stallNames[nextStall]}`
      : `HAWKER LEVEL ${snapshot.hawker.level}`;
    const subtitle = `RUSH ${snapshot.hawker.rushMeter}/${snapshot.hawker.rushGoal} LIKES · ${snapshot.hawker.xp} XP`;
    const goalText = `${headline}|${subtitle}`;
    if (goalText !== lastGoalSignText) {
      goalSign.texture.dispose();
      goalSign.texture = makeSignTexture(headline, subtitle, "#ffc77a");
      goalSign.material.map = goalSign.texture;
      goalSign.material.needsUpdate = true;
      lastGoalSignText = goalText;
    }
    unlockedTableCount = Math.max(diningTables.length, Math.min(12, snapshot.hawker.tables));
    unlockedTableOwners = [...snapshot.hawker.tableOwners];
    for (const stall of snapshot.hawker.unlockedStalls) buildStallVisual(stall);
    for (const decoration of snapshot.hawker.decorations) addGiftDecoration(decoration, "Regulars", true);
    if (snapshot.supporters.length > 0) {
      const top = snapshot.supporters.slice(0, 3).map((person) => person.name.toLocaleUpperCase()).join("  •  ");
      const oldTexture = subtitleBoards[0].texture;
      subtitleBoards[0].texture = makeSignTexture("TONIGHT'S REGULARS", top, "#ffbd69");
      subtitleBoards[0].material.map = subtitleBoards[0].texture;
      subtitleBoards[0].material.needsUpdate = true;
      oldTexture.dispose();
    }
    snapshot.structures.forEach(spawnObject);
  }

  function showMoment(text: string): void {
    const oldTexture = mainSign.texture;
    mainSign.texture = makeSignTexture("TEMPAT MAKAN", text.toLocaleUpperCase().slice(0, 38), "#ffc77a");
    mainSign.material.map = mainSign.texture;
    mainSign.material.needsUpdate = true;
    if (oldTexture !== mainSignBaseTexture) oldTexture.dispose();
    momentUntil = performance.now() + 3_000;
  }

  function applyTimePreset(preset: TimePreset, powerOutage: boolean): void {
    const practical = preset.practicalScale;
    const sunElevation = THREE.MathUtils.degToRad(preset.sunElevation);
    skyUniforms.uTop.value.set(preset.skyTop);
    skyUniforms.uHorizon.value.set(preset.skyHorizon);
    skyUniforms.uBottom.value.set(preset.skyBottom);
    skyUniforms.uCloudStrength.value = preset.cloudStrength;
    sceneFog.color.set(preset.fogColor);
    sceneFog.density = preset.fogDensity;
    if (scene.background instanceof THREE.Color) scene.background.set(preset.skyHorizon);
    hemi.color.set(preset.hemiSky);
    hemi.groundColor.set(preset.hemiGround);
    hemi.intensity = lightingOverrides.ambient ?? preset.hemiIntensity;
    moonlight.color.set(preset.sunColor);
    moonlight.intensity = lightingOverrides.sun ?? preset.sunIntensity;
    moonlight.position.set(-22, Math.sin(sunElevation) * 50, Math.cos(sunElevation) * 50);
    coolStreetFill.color.set(preset.fillColor);
    coolStreetFill.intensity = preset.fillIntensity;

    const shadowSize = preset.sunElevation >= 40 ? 4096 : 2048;
    if (moonlight.shadow.mapSize.x !== shadowSize) {
      moonlight.shadow.map?.dispose();
      moonlight.shadow.map = null;
      moonlight.shadow.mapSize.set(shadowSize, shadowSize);
      moonlight.shadow.needsUpdate = true;
    }
    renderer.toneMappingExposure = lightingOverrides.exposure ?? preset.exposure;
    bloomPass.strength = lightingOverrides.bloom ?? preset.bloom;
    bloomPass.threshold = preset.bloomThreshold;

    outsideMaterial.color.set(preset.outsideTint);
    outsideMaterial.emissiveIntensity = preset.emissiveScale * 0.42;
    materials.darkSteel.color.set(preset.darkSteelTint);
    materials.steel.color.set(preset.steelTint);
    materials.concrete.color.set(preset.concreteTint);
    materials.wall.color.set(preset.wallTint);
    materials.redPlastic.color.set(preset.stoolTint);
    materials.wood.color.set(preset.woodTint);
    materials.tabletop.color.set(preset.woodTint);
    roofSheetMaterial.color.set(preset.roofTint);
    roofSheetMaterial.opacity = preset.roofOpacity;
    floorMaterial.color.set(preset.floorTint);
    floorMaterial.roughness = preset.floorRoughness;
    floorMaterial.clearcoat = preset.floorClearcoat;
    floorMaterial.emissiveIntensity = preset.emissiveScale * 0.12;
    ribMaterial.color.set(preset.steelTint);

    const dryDay = preset.rainFactor < 0.001;
    if (dryDay !== floorIsDry) {
      floorMaterial.roughnessMap = dryDay ? null : tileTextures.roughness;
      floorMaterial.needsUpdate = true;
      floorIsDry = dryDay;
    }
    sunPatches.forEach((patch) => { patch.visible = preset.sunElevation >= 40; });
    sunPatchMaterial.opacity = preset.sunElevation >= 40 ? 0.22 : 0;
    rain.visible = rainEnabled && preset.rainFactor > 0.001;
    rainMaterial.opacity = preset.rainFactor;
    skyline.visible = preset.showNightSkyline > 0.45;
    stars.visible = preset.starStrength > 0.01;
    (stars.material as THREE.PointsMaterial).opacity = 0.48 * preset.starStrength;
    facadeWindowMaterials.forEach((material) => material.color.set(preset.windowTint));
    signMaterials.forEach((material) => material.color.setScalar(0.28 + practical * 0.72));

    const practicalTint = new THREE.Color(preset.practicalColor);
    bulbLights.forEach((light, index) => {
      light.color.copy(practicalTint);
      light.intensity = powerOutage ? 0 : (bulbBaseIntensities[index] ?? 0) * practical;
    });
    lanternLights.forEach((light) => {
      light.color.copy(practicalTint);
      light.intensity = 4.5 * practical;
    });
    practicalEmissiveMaterials.forEach((material) => {
      material.emissiveIntensity = preset.emissiveScale * 0.5;
    });
    const bulbMaterial = materials.warmBulb;
    bulbMaterial.color.copy(practicalTint).multiplyScalar(0.22 + practical * 0.78);
    fluorescentMaterial.color.copy(practicalTint).multiplyScalar(0.32 + practical * 0.68);
    fluorescentSpill.color.copy(practicalTint);
    fluorescentSpill.intensity = powerOutage ? 0 : 6 * practical * fluorescentFlicker;
    neonSpill.intensity = powerOutage ? 0 : 8 * practical;
    amberSpill.intensity = powerOutage ? 0 : 5 * practical;
    signLight.intensity = powerOutage ? 0 : 10 * practical;
    outageCandleLight.intensity = powerOutage ? 15 : 0;
    rushSpill.intensity = !powerOutage && performance.now() / 1000 < rushUntil ? 18 * practical : 0;
    streetLights.forEach((light) => {
      light.color.copy(practicalTint);
      light.intensity = 8 * practical;
    });
  }

  function animate(): void {
    const elapsed = clock.getElapsedTime();
    const now = performance.now();
    const time = now / 1000;
    activePreset = getTimePreset(elapsed);
    const rushActive = time < rushUntil;
    if (cameraDrift) {
      const pushIn = rushActive ? 0.965 : 1;
      camera.position.x = cameraHome.x * pushIn + Math.sin(elapsed * 0.12) * 0.34;
      camera.position.y = cameraHome.y * pushIn;
      camera.position.z = cameraHome.z * pushIn + Math.cos(elapsed * 0.1) * 0.28;
      camera.lookAt(lookTarget.x + Math.sin(elapsed * 0.09) * 0.1, lookTarget.y, lookTarget.z);
    }
    for (const fan of fanRotors) fan.group.rotation[fan.axis] += fan.speed * 0.016;
    ambientCooks.forEach((cook, index) => {
      const stir = Math.sin(elapsed * 2.4 + index * 1.5);
      const secondStir = Math.sin(elapsed * 2.4 + index * 1.5 + Math.PI);
      cook.group.position.y = 0.28 + Math.sin(elapsed * 1.25 + index * 1.7) * 0.025;
      cook.group.rotation.y = Math.sin(elapsed * 0.55 + index) * 0.035;
      cook.head.rotation.z = Math.sin(elapsed * 1.05 + index * 1.35) * 0.12;
      cook.head.rotation.x = 0.055 + Math.sin(elapsed * 1.65 + index) * 0.035;
      cook.arms[0].rotation.x = -0.34 + stir * 0.2;
      cook.arms[1].rotation.x = -0.34 + secondStir * 0.2;
      cook.hands[0].position.y = 1.09;
      cook.hands[0].position.z = 0.21 + (0.5 + stir * 0.5) * 0.06;
      cook.hands[1].position.y = 1.09;
      cook.hands[1].position.z = 0.21 + (0.5 + secondStir * 0.5) * 0.06;
    });
    for (let index = floatingReactions.length - 1; index >= 0; index -= 1) {
      const reaction = floatingReactions[index];
      const progress = (time - reaction.startedAt) / reaction.duration;
      if (progress >= 1) {
        disposeTicket(reaction.sprite);
        floatingReactions.splice(index, 1);
        continue;
      }
      const pop = progress < 0.18
        ? 0.45 + (progress / 0.18) * 0.8
        : progress < 0.36
          ? 1.25 - ((progress - 0.18) / 0.18) * 0.25
          : 1;
      const fade = progress > 0.72 ? (1 - progress) / 0.28 : 1;
      reaction.sprite.position.set(
        Math.sin(elapsed * 3 + reaction.phase) * 0.045,
        4.24 + progress * 0.55,
        0,
      );
      reaction.sprite.scale.setScalar(0.72 * pop);
      (reaction.sprite.material as THREE.SpriteMaterial).opacity = fade;
    }
    for (const customer of activeCustomers) {
      if (customer.ticketShowsDish && time >= customer.ticketOrderUntil) {
        const wasVisible = customer.ticket.visible;
        disposeTicket(customer.ticket);
        customer.ticket = makeTicket(customer.name, customer.order, false, false);
        customer.ticket.position.set(0, 3.03, 0);
        customer.ticket.visible = wasVisible;
        customer.group.add(customer.ticket);
        customer.ticketShowsDish = false;
      }
      if (customer.chatBubble) {
        const remaining = customer.chatBubbleUntil - time;
        if (remaining <= 0) {
          disposeTicket(customer.chatBubble);
          customer.chatBubble = null;
        } else {
          (customer.chatBubble.material as THREE.SpriteMaterial).opacity = Math.min(1, remaining / 0.35);
          customer.chatBubble.position.y = 3.82 + Math.sin(elapsed * 2 + customer.seat) * 0.035;
        }
      }
      if (customer.seated) {
        if (time < customer.nextWanderAt || !startRandomWander(customer, time)) {
          if (time >= customer.nextWanderAt) customer.nextWanderAt = time + 4 + Math.random() * 6;
          const idle = elapsed * 0.72 + customer.seat * 0.83;
          customer.group.position.y = Math.sin(idle * 1.3) * 0.012;
          customer.head.rotation.z = Math.sin(idle) * 0.045;
          customer.head.rotation.x = 0.035 + Math.sin(idle * 0.8) * 0.022;
          customer.arms[0].rotation.x = Math.sin(idle * 1.1) * 0.045;
          customer.arms[1].rotation.x = Math.sin(idle * 1.1 + 1.2) * 0.045;
          customer.hands[0].position.z = 0.21 + Math.sin(idle * 1.1) * 0.025;
          customer.hands[1].position.z = 0.21 + Math.sin(idle * 1.1 + 1.2) * 0.025;
          continue;
        }
      }
      const speed = 1.75;
      const elapsedWalk = Math.max(0, time - customer.startedAt);
      const standDuration = customer.isWandering ? 0.38 : 0;
      const standProgressRaw = customer.isWandering
        ? THREE.MathUtils.clamp(elapsedWalk / standDuration, 0, 1)
        : 1;
      const standProgress = standProgressRaw * standProgressRaw * (3 - 2 * standProgressRaw);
      const travelElapsed = Math.max(0, elapsedWalk - standDuration);
      const distance = Math.min(customer.pathLength, travelElapsed * speed);
      let remaining = distance;
      let position = customer.path[0].clone();
      let heading = customer.targetYaw;
      for (let point = 1; point < customer.path.length; point += 1) {
        const from = customer.path[point - 1];
        const to = customer.path[point];
        const segmentLength = from.distanceTo(to);
        if (remaining <= segmentLength) {
          const progress = segmentLength > 0 ? remaining / segmentLength : 1;
          position = from.clone().lerp(to, progress);
          heading = Math.atan2(to.x - from.x, to.z - from.z);
          break;
        }
        remaining -= segmentLength;
        position = to.clone();
        heading = Math.atan2(to.x - from.x, to.z - from.z);
      }
      const sitProgress = Math.min(1, Math.max(0, (travelElapsed - customer.pathLength / speed) / 0.65));
      const seated = sitProgress * sitProgress * (3 - 2 * sitProgress);
      const stride = distance * 4.8;
      customer.group.position.set(
        position.x,
        Math.abs(Math.sin(stride)) * 0.045 * (1 - seated),
        position.z,
      );
      let yawDelta = customer.targetYaw - heading;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      const desiredYaw = heading + yawDelta * seated;
      let turn = desiredYaw - customer.group.rotation.y;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      customer.group.rotation.y += turn * 0.16;
      for (const [index, leg] of customer.legPivots.entries()) {
        const swing = Math.sin(stride + index * Math.PI);
        const seatedLeg = -Math.PI / 2;
        const movingLeg = swing * 0.52;
        leg.rotation.x = THREE.MathUtils.lerp(seatedLeg, movingLeg, standProgress) * (1 - seated) + seatedLeg * seated;
        const armSwing = Math.sin(stride + (1 - index) * Math.PI);
        customer.arms[index].rotation.x = THREE.MathUtils.lerp(0, armSwing * 0.4, standProgress) * (1 - seated);
        customer.arms[index].rotation.z = rushActive ? (index === 0 ? 0.45 : -0.45) : (index === 0 ? 0.12 : -0.12);
        customer.hands[index].position.z = 0.21 - armSwing * 0.07 * (1 - seated);
      }
      if (seated >= 0.999) {
        customer.seated = true;
        customer.isWandering = false;
        customer.nextWanderAt = time + 8 + Math.random() * 18;
      }
    }
    for (const [index, dish] of nasiDishGroups.entries()) {
      const active = rushActive || time < stationActivityUntil[0];
      dish.position.y = active ? Math.sin(elapsed * 7 + index) * 0.045 : 0;
    }
    for (const wok of wokAnimations) {
      const active = rushActive || time < stationActivityUntil[wok.station];
      const speed = active ? 3.2 : 1.8;
      wok.group.rotation.z = Math.sin(elapsed * speed + wok.station) * (active ? 0.09 : 0.045);
      wok.group.rotation.x = Math.sin(elapsed * speed * 0.7 + wok.station) * (active ? 0.07 : 0.035);
    }
    for (const kettle of teaKettles) {
      const active = rushActive || time < stationActivityUntil[2];
      kettle.rotation.z = Math.sin(elapsed * (active ? 5 : 1)) * (active ? 0.045 : 0.008);
      kettle.position.y = active ? Math.max(0, Math.sin(elapsed * 5) * 0.025) : 0;
    }
    for (const [index, skewer] of sataySkewers.entries()) {
      const active = rushActive || time < stationActivityUntil[3];
      skewer.rotation.y = Math.sin(elapsed * (active ? 5.2 : 0.8) + index) * (active ? 0.15 : 0.025);
    }
    for (const [station, light] of stationLights.entries()) {
      const remaining = stationActivityUntil[station] - time;
      light.intensity = (rushActive ? 12 : remaining > 0 ? 18 * Math.min(1, remaining / 0.9) : 4.5) *
        activePreset.practicalScale;
    }
    for (const flame of burnerFlames) {
      const heat = 0.78 + Math.sin(elapsed * 13 + flame.phase) * 0.18 + Math.sin(elapsed * 21) * 0.06;
      flame.group.scale.y = heat;
      flame.light.intensity = (22 + heat * 10) * activePreset.practicalScale;
    }
    for (const puff of steamSprites) {
      const rise = (elapsed * 0.32 + puff.phase) % 1;
      puff.sprite.position.set(
        puff.base.x + Math.sin(elapsed * 0.7 + puff.phase * 9) * 0.22,
        puff.base.y + rise * 2.6,
        puff.base.z + Math.cos(elapsed * 0.62 + puff.phase * 7) * 0.12,
      );
      const material = puff.sprite.material as THREE.SpriteMaterial;
      material.opacity = Math.sin(rise * Math.PI) * 0.62 * (0.58 + activePreset.practicalScale * 0.42);
      const scale = puff.size * (0.8 + rise * 1.5);
      puff.sprite.scale.set(scale, scale * 1.32, 1);
    }
    const tail = catGroup.userData.tail as THREE.Mesh;
    tail.rotation.z = Math.sin(elapsed * 0.95) * 0.12;
    if (rainEnabled && activePreset.rainFactor > 0.001) {
      const position = rainGeometry.getAttribute("position") as THREE.BufferAttribute;
      const points = position.array as Float32Array;
      for (let i = 0; i < rainCount; i += 1) {
        points[i * 3 + 1] -= rainVelocity[i] * (time < heavyRainUntil ? 3.2 : 1.6);
        points[i * 3] += 0.018;
        if (points[i * 3 + 1] < 0.35) {
          points[i * 3 + 1] = 17 + Math.random() * 3;
          points[i * 3] = (Math.random() - 0.5) * 60;
          points[i * 3 + 2] = 4 + Math.random() * 18;
        }
      }
      position.needsUpdate = true;
    }
    rainMaterial.opacity = (time < heavyRainUntil ? 0.72 : 0.48) * activePreset.rainFactor / 0.24;
    rushSpill.intensity = rushActive ? 18 : 0;
    catGroup.position.x = -9.65 + (time < catStealUntil ? Math.sin(elapsed * 1.8) * 1.25 : 0);
    if (now > nextFlicker) {
      const intensity = time < powerFlickerUntil
        ? Math.random() > 0.45 ? 0.25 : 0.65
        : Math.random() > 0.91 ? 0.7 : 1;
      fluorescentFlicker = intensity;
      for (const tube of fluorescentLights) {
        (tube.material as THREE.MeshBasicMaterial).color.set(intensity === 1 ? "#FFF1D6" : "#d8bb8d");
      }
      nextFlicker = now + 800 + Math.random() * 2800;
    }
    const powerOutage = time < powerOutageUntil;
    bulbLights.forEach((light, index) => {
      light.intensity = powerOutage ? 0 : (bulbBaseIntensities[index] ?? 0) * activePreset.practicalScale;
    });
    if (powerOutage) {
      neonSpill.intensity = 0;
      amberSpill.intensity = 0;
      signLight.intensity = 0;
      fluorescentSpill.intensity = 0;
      outageCandleLight.intensity = 15;
    } else {
      neonSpill.intensity = 8;
      amberSpill.intensity = 5;
      signLight.intensity = 10;
      outageCandleLight.intensity = 0;
    }
    if (now > momentUntil && mainSign.texture !== mainSignBaseTexture) {
      const oldTexture = mainSign.texture;
      mainSign.texture = mainSignBaseTexture;
      mainSign.material.map = mainSignBaseTexture;
      mainSign.material.needsUpdate = true;
      oldTexture.dispose();
      mainSign.material.color.set("#ffffff");
    }
    applyTimePreset(activePreset, powerOutage);
    gradePass.uniforms.uTime.value = elapsed;
    composer.render();
    requestAnimationFrame(animate);
  }

  function handleVisibility(): void {
    if (document.visibilityState === "visible") clock.getDelta();
  }
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", handleVisibility);
  resize();
  animate();

  const objects = new Map<string, THREE.Object3D>();
  function spawnObject(object: PlacedObject): void {
    if (objects.has(object.id)) return;
    const colors: Record<PlacedObject["kind"], string> = {
      flower: "#ff8992",
      house: "#d48c55",
      decoration: "#d8a25f",
      building: "#bc6651",
      landmark: "#ffd46a",
    };
    const marker = new THREE.Mesh(
      new RoundedBoxGeometry(0.55, 0.78, 0.44, 3, 0.08),
      new THREE.MeshPhysicalMaterial({ color: colors[object.kind], roughness: 0.24, clearcoat: 0.8 }),
    );
    marker.position.set(object.position.x, 0.78, object.position.z);
    marker.castShadow = true;
    marker.name = namesVisible ? object.owner : "";
    scene.add(marker);
    objects.set(object.id, marker);
  }

  return {
    updateWorld,
    spawn: spawnObject,
    customer: welcomeCustomer,
    react: showReaction,
    hawker(command) {
      if (command.action === "rush") {
        rushUntil = Math.max(rushUntil, performance.now() / 1000 + command.durationSec);
        for (let station = 0; station < stationActivityUntil.length; station += 1) {
          stationActivityUntil[station] = Math.max(stationActivityUntil[station], rushUntil);
        }
        showMoment("RUSH HOUR · THE WOKS ARE FLYING");
      } else if (command.action === "buildTable") {
        unlockedTableCount = Math.max(unlockedTableCount, Math.min(12, command.tableIndex + 1));
        if (command.tableIndex >= 6) unlockedTableOwners[command.tableIndex - 6] = command.user;
        showMoment(`${command.user} saved a table for the next rush`);
      } else if (command.action === "decoration") {
        addGiftDecoration(command.decoration, command.user);
      } else if (command.action === "unlockStall") {
        buildStallVisual(command.stall);
        showMoment(`${command.user} opened the ${command.stall} stall`);
      } else if (command.action === "bigEvent") {
        triggerBigGiftEvent(command.event, command.user);
      } else if (command.action === "randomEvent") {
        triggerRandomEvent(command.event, command.durationSec);
      } else if (command.action === "share") {
        showMoment(`${command.user} shared the live`);
      }
    },
    effect(effect, user) {
      void effect;
      if (user) showMoment(`${user} sent the kitchen a gift`);
    },
    unlockDistrict() {
      showMoment("A new stall is coming soon");
    },
    setNamesVisible(visible) {
      namesVisible = visible;
      for (const object of objects.values()) object.name = visible ? "regular" : "";
      refreshCustomerTags();
    },
    setForcedTime(time) {
      transitionFrom = { ...activePreset };
      forcedTime = time ?? "night";
      presetTransitionStarted = clock.getElapsedTime();
    },
    setLightingControl(control, value) {
      lightingOverrides[control] = value;
    },
    skipAnimation() {
      momentUntil = 0;
    },
    setRainEnabled(enabled) {
      rainEnabled = enabled;
      rain.visible = enabled && activePreset.rainFactor > 0.001;
    },
    setCameraDrift(enabled) {
      cameraDrift = enabled;
    },
    showMoment,
  };
}
