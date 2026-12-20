import {
  REDUCED_MOTION_QUERY,
  isSaveData,
  onReducedMotionChange,
  prefersReducedMotion,
  supportsWebGL,
} from '../../src/lib/motion/preferences';

describe('prefersReducedMotion', () => {
  it('returns true when the reduced-motion media query matches', () => {
    const matchMedia = vi.fn((query: string) => ({ matches: query === REDUCED_MOTION_QUERY }));

    expect(prefersReducedMotion({ matchMedia })).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });

  it('returns false when the media query does not match', () => {
    expect(prefersReducedMotion({ matchMedia: () => ({ matches: false }) })).toBe(false);
  });

  it('returns false when matchMedia is unavailable', () => {
    expect(prefersReducedMotion({})).toBe(false);
  });
});

describe('onReducedMotionChange', () => {
  type Listener = (event: { readonly matches: boolean }) => void;

  function mediaHost() {
    const listeners = new Set<Listener>();
    const query = {
      matches: false,
      addEventListener: vi.fn((_type: 'change', listener: Listener) => listeners.add(listener)),
      removeEventListener: vi.fn((_type: 'change', listener: Listener) =>
        listeners.delete(listener),
      ),
    };
    const matchMedia = vi.fn(() => query);
    const change = (matches: boolean) => listeners.forEach((listener) => listener({ matches }));
    return { host: { matchMedia }, matchMedia, change, listeners };
  }

  it('reports each change of the reduced-motion setting', () => {
    const { host, matchMedia, change } = mediaHost();
    const callback = vi.fn();

    onReducedMotionChange(callback, host);
    change(true);
    change(false);

    expect(matchMedia).toHaveBeenCalledWith(REDUCED_MOTION_QUERY);
    expect(callback.mock.calls).toEqual([[true], [false]]);
  });

  it('stops listening when the returned function is called', () => {
    const { host, change, listeners } = mediaHost();
    const callback = vi.fn();

    onReducedMotionChange(callback, host)();
    change(true);

    expect(callback).not.toHaveBeenCalled();
    expect(listeners.size).toBe(0);
  });

  it('does nothing when matchMedia is unavailable', () => {
    const callback = vi.fn();

    expect(() => onReducedMotionChange(callback, {})()).not.toThrow();
    expect(callback).not.toHaveBeenCalled();
  });
});

describe('isSaveData', () => {
  it('returns true when the connection asks to save data', () => {
    expect(isSaveData({ connection: { saveData: true } })).toBe(true);
  });

  it('returns false when the connection does not ask to save data', () => {
    expect(isSaveData({ connection: { saveData: false } })).toBe(false);
  });

  it('returns false when the Network Information API is missing', () => {
    expect(isSaveData({})).toBe(false);
  });
});

describe('supportsWebGL', () => {
  function canvasHost(getContext: (kind: string) => unknown) {
    return { createElement: () => ({ getContext }) };
  }

  it('returns true for WebGL2 and releases the probe context', () => {
    const loseContext = vi.fn();
    const context = { getExtension: vi.fn(() => ({ loseContext })) };
    const getContext = vi.fn((kind: string) => (kind === 'webgl2' ? context : null));

    expect(supportsWebGL(canvasHost(getContext))).toBe(true);
    expect(context.getExtension).toHaveBeenCalledWith('WEBGL_lose_context');
    expect(loseContext).toHaveBeenCalledOnce();
  });

  // Three.js dropped WebGL 1 in r163: a WebGL1-only browser must keep the poster instead of
  // downloading the scene chunk only for the renderer to throw.
  it('returns false when only WebGL1 is available', () => {
    const context = { getExtension: () => null };
    const getContext = vi.fn((kind: string) => (kind === 'webgl' ? context : null));

    expect(supportsWebGL(canvasHost(getContext))).toBe(false);
    expect(getContext).toHaveBeenCalledWith('webgl2');
  });

  it('returns false when no WebGL context can be created', () => {
    expect(supportsWebGL(canvasHost(() => null))).toBe(false);
  });

  it('returns false when creating the probe throws', () => {
    const host = {
      createElement: () => {
        throw new Error('canvas blocked');
      },
    };
    expect(supportsWebGL(host)).toBe(false);
  });
});
