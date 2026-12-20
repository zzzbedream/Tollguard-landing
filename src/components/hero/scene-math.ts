/** Pure math for the hero scene: smoothing, pointer mapping and scroll-driven state. */

/** Largest pointer-driven tilt of the glass planes, in degrees. */
export const MAX_TILT_DEGREES = 3;

/** Ray strength left once the hero has scrolled fully away. */
const MIN_RAY_INTENSITY = 0.25;

/** How long the rays' shimmer runs on its own before it holds still (WCAG 2.2.2). */
export const AMBIENT_MOTION_SECONDS = 5;

export interface Pointer {
  readonly x: number;
  readonly y: number;
}

export interface Tilt {
  readonly rotateX: number;
  readonly rotateY: number;
}

export interface SceneState {
  /** 0 = planes gathered into the gate, 1 = fully spread in depth. */
  readonly spread: number;
  /** Multiplier for the signal rays' brightness. */
  readonly rayIntensity: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/**
 * Exponential smoothing toward `target` that gives the same result at any frame rate.
 * `lambda` is the approach rate per second; `deltaSeconds` is the frame time.
 */
export function damp(
  current: number,
  target: number,
  lambda: number,
  deltaSeconds: number,
): number {
  return lerp(current, target, 1 - Math.exp(-lambda * deltaSeconds));
}

/**
 * The time that drives the ambient shimmer, from the scene's own start: it runs for the first
 * five seconds and then holds, so after that only the visitor's pointer and scroll move the
 * scene. A clock that has not started (negative or NaN) reads as zero.
 */
export function ambientSeconds(elapsedSeconds: number): number {
  if (!(elapsedSeconds > 0)) return 0;
  return Math.min(elapsedSeconds, AMBIENT_MOTION_SECONDS);
}

export function degToRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Maps a pointer position to [-1, 1] on both axes, y pointing up, clamped to the viewport. */
export function toNormalizedPointer(
  clientX: number,
  clientY: number,
  width: number,
  height: number,
): Pointer {
  if (width <= 0 || height <= 0) return { x: 0, y: 0 };
  return {
    x: clamp((clientX / width) * 2 - 1, -1, 1),
    y: clamp(1 - (clientY / height) * 2, -1, 1),
  };
}

/** Converts a normalized pointer into plane rotations (radians), capped at `maxDegrees`. */
export function pointerToTilt(pointer: Pointer, maxDegrees = MAX_TILT_DEGREES): Tilt {
  const max = degToRad(maxDegrees);
  return { rotateX: -pointer.y * max, rotateY: pointer.x * max };
}

/** Scene state for a hero scroll progress (0 = hero in view, 1 = hero scrolled away). */
export function sceneStateAt(progress: number): SceneState {
  const p = clamp(progress, 0, 1);
  return {
    spread: 1 - (1 - p) ** 2,
    rayIntensity: lerp(1, MIN_RAY_INTENSITY, p),
  };
}

/** Progress through "How it works" at which the payment is released and the gate opens. */
export const GATE_RELEASE_START = 0.75;

/** Ray strength while the request has not been priced yet. */
const GATE_MIN_RAY_INTENSITY = 0.3;

/**
 * Scene state for the "How it works" stage (0 = first step, 1 = last): the rays brighten through
 * request, price and pay with the planes still gathered, then the planes part once the payment
 * is released.
 */
export function gateStateAt(progress: number): SceneState {
  const p = clamp(progress, 0, 1);
  const release = clamp((p - GATE_RELEASE_START) / (1 - GATE_RELEASE_START), 0, 1);
  return {
    spread: 1 - (1 - release) ** 2,
    rayIntensity: lerp(GATE_MIN_RAY_INTENSITY, 1, clamp(p / GATE_RELEASE_START, 0, 1)),
  };
}
