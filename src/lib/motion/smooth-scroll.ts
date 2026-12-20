/**
 * Smooth scrolling with Lenis, driven by the GSAP ticker so Lenis and ScrollTrigger share one
 * frame loop. In-page links scroll smoothly, stop clear of the fixed header, and move focus to
 * their target straight away so keyboard and screen-reader users land where they asked to go.
 * They also record their fragment in the address bar, as a native anchor would.
 *
 * Header clearance has one source: the root's scroll-padding-top in base.css. Native anchors
 * honour it, and Lenis subtracts it (plus the target's scroll-margin-top) in scrollTo, so no
 * offset is passed here; adding one would leave every section a header-height too low.
 *
 * Callers skip this module under prefers-reduced-motion: native anchors plus the CSS
 * scroll-padding-top then do the same job without animation.
 */

export interface LenisLike {
  raf(timeMs: number): void;
  on(event: 'scroll', callback: () => void): () => void;
  scrollTo(target: HTMLElement): void;
  destroy(): void;
}

export interface TickerLike {
  add(callback: (timeSeconds: number) => void): void;
  remove(callback: (timeSeconds: number) => void): void;
  lagSmoothing(threshold: number): void;
}

export interface SmoothScrollOptions {
  readonly createLenis: () => LenisLike;
  readonly ticker: TickerLike;
  /** Called on every Lenis scroll, typically ScrollTrigger.update. */
  readonly onScroll: () => void;
}

export interface SmoothScroll {
  scrollTo(target: HTMLElement): void;
  destroy(): void;
}

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]';

/** Finds the element a same-page fragment ("#contact") points at, or null. */
export function resolveHashTarget(doc: Document, hash: string): HTMLElement | null {
  if (!hash.startsWith('#') || hash.length < 2) return null;
  try {
    return doc.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    // Malformed percent-encoding (URIError): not a fragment we can resolve.
    return null;
  }
}

function focusWithoutJump(target: HTMLElement): void {
  if (!target.matches(FOCUSABLE)) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

function isPlainPrimaryClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

interface InPageLink {
  readonly hash: string;
  readonly target: HTMLElement;
}

function inPageLink(doc: Document, event: MouseEvent): InPageLink | null {
  if (event.defaultPrevented || !isPlainPrimaryClick(event)) return null;
  const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
  const hash = link?.getAttribute('href') ?? '';
  const target = resolveHashTarget(doc, hash);
  return target ? { hash, target } : null;
}

/** Puts the fragment in the address bar, adding no history entry when it is already there. */
function recordHash(doc: Document, hash: string): void {
  const view = doc.defaultView;
  if (!view) return;
  // Compared as the browser stores it: location.hash comes back percent-encoded.
  const { hash: encoded } = new URL(hash, view.location.href);
  if (view.location.hash === encoded) return;
  view.history.pushState(null, '', encoded);
}

export function initSmoothScroll(doc: Document, options: SmoothScrollOptions): SmoothScroll {
  const lenis = options.createLenis();
  const tick = (timeSeconds: number): void => lenis.raf(timeSeconds * 1000);
  options.ticker.add(tick);
  options.ticker.lagSmoothing(0);
  const unsubscribe = lenis.on('scroll', options.onScroll);

  const scrollTo = (target: HTMLElement): void => {
    focusWithoutJump(target);
    lenis.scrollTo(target);
  };

  const onClick = (event: MouseEvent): void => {
    const link = inPageLink(doc, event);
    if (!link) return;
    event.preventDefault();
    scrollTo(link.target);
    recordHash(doc, link.hash);
  };

  doc.addEventListener('click', onClick);

  return {
    scrollTo,
    destroy() {
      doc.removeEventListener('click', onClick);
      unsubscribe();
      options.ticker.remove(tick);
      lenis.destroy();
    },
  };
}
