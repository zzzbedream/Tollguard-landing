/** Environment probes that decide which motion and rendering features may run. */

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

interface MediaQueryHost {
  readonly matchMedia?: (query: string) => { readonly matches: boolean };
}

type MediaChangeListener = (event: { readonly matches: boolean }) => void;

interface WatchableMediaHost {
  readonly matchMedia?: (query: string) => {
    addEventListener(type: 'change', listener: MediaChangeListener): void;
    removeEventListener(type: 'change', listener: MediaChangeListener): void;
  };
}

interface ConnectionHost {
  readonly connection?: { readonly saveData?: boolean };
}

interface WebGLProbeContext {
  getExtension(name: 'WEBGL_lose_context'): { loseContext(): void } | null;
}

interface CanvasHost {
  createElement(tagName: 'canvas'): { getContext(kind: string): unknown };
}

export function prefersReducedMotion(host: MediaQueryHost = window): boolean {
  return typeof host.matchMedia === 'function' && host.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Calls `onChange` with the new setting whenever the visitor turns reduced motion on or off
 * mid-visit. Returns a function that stops listening.
 */
export function onReducedMotionChange(
  onChange: (reduced: boolean) => void,
  host: WatchableMediaHost = window,
): () => void {
  if (typeof host.matchMedia !== 'function') return () => {};
  const query = host.matchMedia(REDUCED_MOTION_QUERY);
  const listener: MediaChangeListener = (event) => onChange(event.matches);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

/** True when the browser reports a data-saver preference (Network Information API). */
export function isSaveData(host: ConnectionHost = navigator as ConnectionHost): boolean {
  return host.connection?.saveData === true;
}

/**
 * Probes for WebGL2 on a throwaway canvas and releases the probe context right away so it does
 * not count against the browser's context limit. WebGL1 counts as unsupported: the Three.js
 * renderer needs WebGL2. Any failure means "unsupported".
 */
export function supportsWebGL(host: CanvasHost = document): boolean {
  try {
    const canvas = host.createElement('canvas');
    const context = canvas.getContext('webgl2') as WebGLProbeContext | null;
    if (!context) return false;
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    // Canvas creation or context probing is blocked (privacy settings, sandboxing): no WebGL.
    return false;
  }
}
