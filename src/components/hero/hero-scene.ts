/**
 * WebGL centrepiece for the hero: obsidian glass slabs set in depth, crossed by vertical signal
 * rays. Loaded with a dynamic import only when WebGL is available and Save-Data is off; the CSS
 * poster underneath covers every other case. The canvas is decorative (its host is aria-hidden).
 *
 * The render loop runs only while the hero is on screen and the tab is visible. The rays'
 * shimmer runs for five seconds after the scene starts and then holds (WCAG 2.2.2); after that
 * only the visitor's pointer and scroll move the scene. With reduced motion the scene renders
 * single still frames and ignores the pointer.
 *
 * Failure always ends at the poster: no WebGL2 context throws SceneUnavailableError before
 * anything is added to the page, a build that fails part-way releases its context and
 * rethrows, and a shader the driver rejects or a lost context disposes the scene.
 */
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  Color,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshPhysicalMaterial,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ambientSeconds,
  clamp,
  damp,
  gateStateAt,
  pointerToTilt,
  sceneStateAt,
  toNormalizedPointer,
  type SceneState,
  type Tilt,
} from './scene-math';

/**
 * 'hero': the cluster sits right of centre on wide screens and setProgress is the hero's scroll
 * exit. 'gate': the "How it works" stage, cluster centred, setProgress is the progress through
 * the steps and the gate opens as the payment is released.
 */
export type SceneVariant = 'hero' | 'gate';

export interface HeroSceneOptions {
  readonly reducedMotion: boolean;
  readonly variant?: SceneVariant;
}

interface VariantConfig {
  readonly stateAt: (progress: number) => SceneState;
  readonly isCentred: boolean;
  readonly canvasClass: string;
}

const VARIANTS: Readonly<Record<SceneVariant, VariantConfig>> = {
  hero: { stateAt: sceneStateAt, isCentred: false, canvasClass: 'hero__canvas' },
  gate: { stateAt: gateStateAt, isCentred: true, canvasClass: 'steps__canvas' },
};

export interface HeroScene {
  /** Hero scroll progress, 0 (in view) to 1 (scrolled away). */
  setProgress(progress: number): void;
  dispose(): void;
}

const MAX_PIXEL_RATIO = 1.75;
const MAX_FRAME_SECONDS = 0.05;
const TILT_RATE = 4;
const SCROLL_RATE = 6;
const SLAB_COUNT = 6;
const CLUSTER_WIDTH = 3.8;
const SIGNAL_HEX = '#fc6432';

interface Slab {
  readonly mesh: Mesh;
  readonly baseX: number;
  readonly baseZ: number;
}

interface Ray {
  readonly material: ShaderMaterial;
  readonly strength: number;
}

/** This browser cannot run the scene; the CSS poster stays. */
export class SceneUnavailableError extends Error {
  override readonly name = 'SceneUnavailableError';
}

const CONTEXT_ATTRIBUTES: WebGLContextAttributes = {
  alpha: true,
  antialias: true,
  powerPreference: 'low-power',
};

interface RendererHandle {
  readonly renderer: WebGLRenderer;
  /** True once the driver has rejected a shader program. */
  readonly hasShaderError: () => boolean;
}

interface World extends RendererHandle {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly cluster: Group;
  readonly slabs: readonly Slab[];
  readonly rays: readonly Ray[];
  readonly environment: Texture;
}

const RAY_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// A hairline core with a faint gaussian glow, fading out towards both ends of the ray. The lower
// fade ends well above the bottom of the frame, so no ray crosses the hero's lower copy.
const RAY_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    float x = abs(vUv.x - 0.5) * 2.0;
    float core = exp(-x * x * 160.0);
    float glow = exp(-x * x * 7.0) * 0.26;
    float ends = smoothstep(0.3, 0.48, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
    float shimmer = 0.92 + 0.08 * sin(uTime * 0.7 + vUv.y * 5.0);
    gl_FragColor = vec4(uColor, clamp((core + glow) * ends * shimmer * uIntensity, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

function createRenderer(canvasClass: string): RendererHandle {
  const canvas = document.createElement('canvas');
  // Created here rather than inside Three so that "no context" is a quiet fallback, not a
  // console error from the renderer.
  const context = canvas.getContext('webgl2', CONTEXT_ATTRIBUTES);
  if (!context) throw new SceneUnavailableError('A WebGL2 context could not be created.');
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, context, ...CONTEXT_ATTRIBUTES });
  } catch (error) {
    loseContext(context);
    throw error;
  }
  let hasShaderError = false;
  // Replaces Three's console report; the next render sees the flag and falls back to the poster.
  renderer.debug.onShaderError = () => {
    hasShaderError = true;
  };
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  canvas.classList.add(canvasClass);
  return { renderer, hasShaderError: () => hasShaderError };
}

/** Frees a WebGL context now, rather than whenever its canvas is garbage collected. */
function loseContext(context: WebGL2RenderingContext): void {
  if (!context.isContextLost()) context.getExtension('WEBGL_lose_context')?.loseContext();
}

/**
 * Releases the renderer, its context and its canvas. Three's own context-lost listener goes
 * with dispose(), so losing the context afterwards logs nothing.
 */
function releaseRenderer(renderer: WebGLRenderer): void {
  const context = renderer.getContext() as WebGL2RenderingContext;
  renderer.dispose();
  loseContext(context);
  renderer.domElement.remove();
}

function createEnvironment(renderer: WebGLRenderer): Texture {
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const texture = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  return texture;
}

function createSlabs(cluster: Group): Slab[] {
  const geometry = new BoxGeometry(0.9, 3.4, 0.035);
  const material = new MeshPhysicalMaterial({
    color: '#16171a',
    metalness: 0.15,
    roughness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: 0.8,
    envMapIntensity: 0.55,
  });
  const edges = new EdgesGeometry(geometry);
  const edgeMaterial = new LineBasicMaterial({
    color: '#3a3c41',
    transparent: true,
    opacity: 0.85,
  });
  return Array.from({ length: SLAB_COUNT }, (_, index) => {
    const t = index / (SLAB_COUNT - 1);
    const mesh = new Mesh(geometry, material);
    mesh.add(new LineSegments(edges, edgeMaterial));
    mesh.rotation.y = -0.45 + t * 0.14;
    const slab = { mesh, baseX: (t - 0.5) * 2.6, baseZ: -t * 2.2 };
    mesh.position.set(slab.baseX, 0, slab.baseZ);
    cluster.add(mesh);
    return slab;
  });
}

function createRays(cluster: Group): Ray[] {
  const geometry = new PlaneGeometry(0.16, 9);
  const placements = [
    { x: -0.5, z: -0.55, strength: 1 },
    { x: 0.8, z: -1.45, strength: 0.7 },
  ];
  return placements.map(({ x, z, strength }) => {
    const material = new ShaderMaterial({
      uniforms: {
        uColor: { value: new Color(SIGNAL_HEX) },
        uIntensity: { value: strength },
        uTime: { value: 0 },
      },
      vertexShader: RAY_VERTEX,
      fragmentShader: RAY_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, 0, z);
    cluster.add(mesh);
    return { material, strength };
  });
}

function createWorld(host: HTMLElement, canvasClass: string): World {
  const { renderer, hasShaderError } = createRenderer(canvasClass);
  try {
    const scene = new Scene();
    const environment = createEnvironment(renderer);
    scene.environment = environment;
    const camera = new PerspectiveCamera(35, 1, 0.1, 50);
    camera.position.set(0, 0, 7);
    const cluster = new Group();
    scene.add(cluster);
    const world = {
      renderer,
      hasShaderError,
      scene,
      camera,
      cluster,
      slabs: createSlabs(cluster),
      rays: createRays(cluster),
      environment,
    };
    // Joins the page only once everything above has been built.
    host.append(renderer.domElement);
    return world;
  } catch (error) {
    // A half-built world still holds a live context: release it before the poster takes over.
    releaseRenderer(renderer);
    throw error;
  }
}

/** Sizes the drawing buffer and places the cluster: right of centre on wide screens unless
 * the variant keeps it centred. */
function layout(world: World, width: number, height: number, isCentred: boolean): void {
  if (width === 0 || height === 0) return;
  world.renderer.setSize(width, height, false);
  world.camera.aspect = width / height;
  world.camera.updateProjectionMatrix();
  const visibleHeight = 2 * world.camera.position.z * Math.tan((world.camera.fov * Math.PI) / 360);
  const visibleWidth = visibleHeight * world.camera.aspect;
  const isWide = !isCentred && world.camera.aspect >= 1.1;
  world.cluster.scale.setScalar(clamp(visibleWidth / CLUSTER_WIDTH, 0.45, 1));
  const dropY = isCentred ? 0 : -visibleHeight * 0.1;
  world.cluster.position.set(isWide ? visibleWidth * 0.17 : 0, isWide ? 0 : dropY, 0);
}

function applyState(world: World, tilt: Tilt, state: SceneState, timeSeconds: number): void {
  world.cluster.rotation.set(tilt.rotateX, tilt.rotateY, 0);
  world.slabs.forEach(({ mesh, baseX, baseZ }) => {
    mesh.position.x = baseX * (1 + state.spread * 0.6);
    mesh.position.z = baseZ * (1 + state.spread * 1.4);
  });
  world.rays.forEach(({ material, strength }) => {
    material.uniforms.uIntensity!.value = strength * state.rayIntensity;
    material.uniforms.uTime!.value = timeSeconds;
  });
}

function disposeWorld(world: World): void {
  const disposed = new Set<{ dispose(): void }>();
  world.scene.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof LineSegments)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    [object.geometry, ...materials].forEach((resource) => disposed.add(resource));
  });
  disposed.forEach((resource) => resource.dispose());
  world.environment.dispose();
  releaseRenderer(world.renderer);
}

function dampTilt(current: Tilt, target: Tilt, dt: number): Tilt {
  return {
    rotateX: damp(current.rotateX, target.rotateX, TILT_RATE, dt),
    rotateY: damp(current.rotateY, target.rotateY, TILT_RATE, dt),
  };
}

function dampState(current: SceneState, target: SceneState, dt: number): SceneState {
  return {
    spread: damp(current.spread, target.spread, SCROLL_RATE, dt),
    rayIntensity: damp(current.rayIntensity, target.rayIntensity, SCROLL_RATE, dt),
  };
}

interface Animator {
  pointTo(tilt: Tilt): void;
  scrollTo(progress: number): void;
  setOnScreen(isOnScreen: boolean): void;
  /** Starts or stops the frame loop to match motion, on-screen and tab visibility. */
  sync(): void;
  renderStill(): void;
  stop(): void;
}

interface AnimatorOptions {
  readonly animate: boolean;
  readonly stateAt: (progress: number) => SceneState;
  /** Called instead of marking the scene ready when a frame hit a shader error. */
  readonly onBroken: () => void;
}

/** Owns the eased scene state and the frame loop. */
function createAnimator(
  world: World,
  host: HTMLElement,
  { animate, stateAt, onBroken }: AnimatorOptions,
): Animator {
  let tilt: Tilt = { rotateX: 0, rotateY: 0 };
  let targetTilt = tilt;
  let state = stateAt(0);
  let targetState = state;
  let isOnScreen = true;
  let isStopped = false;
  let frame = 0;
  let lastTime = 0;
  /** When the scene first rendered: the ambient shimmer counts from here. */
  let startedAt: number | null = null;

  const render = (now: number): void => {
    startedAt ??= now;
    applyState(world, tilt, state, animate ? ambientSeconds((now - startedAt) / 1000) : 0);
    world.renderer.render(world.scene, world.camera);
    if (world.hasShaderError()) {
      onBroken();
      return;
    }
    host.dataset.sceneReady = 'true';
  };

  const step = (now: number): void => {
    const dt = Math.min((now - lastTime) / 1000, MAX_FRAME_SECONDS);
    lastTime = now;
    tilt = dampTilt(tilt, targetTilt, dt);
    state = dampState(state, targetState, dt);
    render(now);
    // render() may have disposed a broken scene; never schedule a frame after that.
    if (!isStopped) frame = window.requestAnimationFrame(step);
  };

  const shouldRun = (): boolean =>
    animate && isOnScreen && !isStopped && document.visibilityState === 'visible';

  const sync = (): void => {
    if (shouldRun() && frame === 0) {
      lastTime = performance.now();
      frame = window.requestAnimationFrame(step);
    } else if (!shouldRun() && frame !== 0) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  const renderStill = (): void => {
    if (frame === 0 && !isStopped) render(performance.now());
  };

  return {
    pointTo(next) {
      targetTilt = next;
    },
    scrollTo(progress) {
      targetState = stateAt(progress);
      if (animate) return;
      state = targetState;
      renderStill();
    },
    setOnScreen(next) {
      isOnScreen = next;
      sync();
    },
    sync,
    renderStill,
    stop() {
      isStopped = true;
      sync();
    },
  };
}

export function createHeroScene(host: HTMLElement, options: HeroSceneOptions): HeroScene {
  const config = VARIANTS[options.variant ?? 'hero'];
  const world = createWorld(host, config.canvasClass);
  const animate = !options.reducedMotion;
  const onBroken = (): void => {
    console.warn('[hero] A shader failed to compile; the static artwork stays.');
    dispose();
  };
  const animator = createAnimator(world, host, { animate, stateAt: config.stateAt, onBroken });
  let isDisposed = false;

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    const { innerWidth, innerHeight } = window;
    animator.pointTo(
      pointerToTilt(toNormalizedPointer(event.clientX, event.clientY, innerWidth, innerHeight)),
    );
  };
  const onVisibilityChange = (): void => animator.sync();
  const resizeObserver = new ResizeObserver(([entry]) => {
    if (!entry) return;
    layout(world, entry.contentRect.width, entry.contentRect.height, config.isCentred);
    animator.renderStill();
  });
  // Several entries can queue up between callbacks: the newest one is the current state.
  const visibilityObserver = new IntersectionObserver((entries) =>
    animator.setOnScreen(entries.at(-1)?.isIntersecting ?? false),
  );

  const dispose = (): void => {
    if (isDisposed) return;
    isDisposed = true;
    animator.stop();
    resizeObserver.disconnect();
    visibilityObserver.disconnect();
    window.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', onPageHide);
    // A lost context is not rebuilt: the CSS poster underneath takes over again.
    world.renderer.domElement.removeEventListener('webglcontextlost', dispose);
    delete host.dataset.sceneReady;
    disposeWorld(world);
  };
  const onPageHide = (event: PageTransitionEvent): void => {
    if (!event.persisted) dispose();
  };

  try {
    layout(world, host.clientWidth, host.clientHeight, config.isCentred);
    resizeObserver.observe(host);
    visibilityObserver.observe(host);
    if (animate) window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    world.renderer.domElement.addEventListener('webglcontextlost', dispose);
    animator.renderStill();
    animator.sync();
  } catch (error) {
    dispose();
    throw error;
  }

  return { setProgress: (progress) => animator.scrollTo(progress), dispose };
}
