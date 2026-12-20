import {
  AMBIENT_MOTION_SECONDS,
  GATE_RELEASE_START,
  MAX_TILT_DEGREES,
  ambientSeconds,
  clamp,
  damp,
  degToRad,
  gateStateAt,
  lerp,
  pointerToTilt,
  sceneStateAt,
  toNormalizedPointer,
} from '../../src/components/hero/scene-math';

describe('clamp', () => {
  it('keeps values inside the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });
});

describe('lerp', () => {
  it('interpolates between two values', () => {
    expect(lerp(0, 10, 0)).toBe(0);
    expect(lerp(0, 10, 0.25)).toBe(2.5);
    expect(lerp(0, 10, 1)).toBe(10);
  });
});

describe('damp', () => {
  it('moves toward the target without overshooting', () => {
    const next = damp(0, 1, 8, 1 / 60);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(1);
  });

  it('is frame-rate independent', () => {
    const oneLongStep = damp(0, 1, 8, 2 / 60);
    const twoShortSteps = damp(damp(0, 1, 8, 1 / 60), 1, 8, 1 / 60);
    expect(oneLongStep).toBeCloseTo(twoShortSteps, 10);
  });

  it('stays put for a zero time step', () => {
    expect(damp(0.4, 1, 8, 0)).toBe(0.4);
  });
});

describe('degToRad', () => {
  it('converts degrees to radians', () => {
    expect(degToRad(180)).toBeCloseTo(Math.PI);
  });
});

describe('toNormalizedPointer', () => {
  it('maps the viewport to [-1, 1] with y pointing up', () => {
    expect(toNormalizedPointer(0, 0, 200, 100)).toEqual({ x: -1, y: 1 });
    expect(toNormalizedPointer(100, 50, 200, 100)).toEqual({ x: 0, y: 0 });
    expect(toNormalizedPointer(200, 100, 200, 100)).toEqual({ x: 1, y: -1 });
  });

  it('clamps positions outside the viewport and survives a zero-size viewport', () => {
    expect(toNormalizedPointer(-50, 500, 200, 100)).toEqual({ x: -1, y: -1 });
    expect(toNormalizedPointer(10, 10, 0, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe('pointerToTilt', () => {
  it('caps the tilt at the maximum angle', () => {
    const max = degToRad(MAX_TILT_DEGREES);
    expect(pointerToTilt({ x: 1, y: 1 })).toEqual({ rotateX: -max, rotateY: max });
    const level = pointerToTilt({ x: 0, y: 0 });
    expect(Math.abs(level.rotateX)).toBe(0);
    expect(Math.abs(level.rotateY)).toBe(0);
  });

  it('accepts a custom maximum', () => {
    expect(pointerToTilt({ x: -1, y: 0 }, 10).rotateY).toBeCloseTo(-degToRad(10));
  });
});

describe('sceneStateAt', () => {
  it('starts gathered with full-strength rays', () => {
    expect(sceneStateAt(0)).toEqual({ spread: 0, rayIntensity: 1 });
  });

  it('spreads the planes and dims the rays as the hero scrolls away', () => {
    const halfway = sceneStateAt(0.5);
    const end = sceneStateAt(1);
    expect(halfway.spread).toBeGreaterThan(0);
    expect(halfway.rayIntensity).toBeLessThan(1);
    expect(end.spread).toBe(1);
    expect(end.rayIntensity).toBeCloseTo(0.25);
  });

  it('clamps progress outside [0, 1]', () => {
    expect(sceneStateAt(-2)).toEqual(sceneStateAt(0));
    expect(sceneStateAt(3)).toEqual(sceneStateAt(1));
  });
});

describe('gateStateAt', () => {
  it('starts with the gate closed and the rays faint', () => {
    const start = gateStateAt(0);
    expect(start.spread).toBe(0);
    expect(start.rayIntensity).toBeCloseTo(0.3);
  });

  it('brightens the rays through request, price and pay while the gate stays closed', () => {
    const paid = gateStateAt(GATE_RELEASE_START);
    expect(gateStateAt(GATE_RELEASE_START / 2).rayIntensity).toBeGreaterThan(0.3);
    expect(paid.rayIntensity).toBe(1);
    expect(paid.spread).toBe(0);
  });

  it('opens the gate once the payment is released', () => {
    expect(gateStateAt((GATE_RELEASE_START + 1) / 2).spread).toBeGreaterThan(0);
    expect(gateStateAt(1)).toEqual({ spread: 1, rayIntensity: 1 });
  });

  it('clamps progress outside [0, 1]', () => {
    expect(gateStateAt(-1)).toEqual(gateStateAt(0));
    expect(gateStateAt(2)).toEqual(gateStateAt(1));
  });
});

// WCAG 2.2.2: motion that starts by itself stops within five seconds. The pointer tilt and the
// scroll response are driven by the visitor and keep working.
describe('ambientSeconds', () => {
  it('lets the ambient shimmer run for its first five seconds', () => {
    expect(AMBIENT_MOTION_SECONDS).toBe(5);
    expect(ambientSeconds(0)).toBe(0);
    expect(ambientSeconds(2.5)).toBe(2.5);
  });

  it('then holds it still for good', () => {
    expect(ambientSeconds(5)).toBe(5);
    expect(ambientSeconds(60)).toBe(5);
  });

  it('treats a clock that has not started as zero', () => {
    expect(ambientSeconds(-1)).toBe(0);
    expect(ambientSeconds(Number.NaN)).toBe(0);
  });
});
