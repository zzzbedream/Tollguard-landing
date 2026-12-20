/**
 * Horizontal gallery for the use cases on wide screens: data-gallery-mode="pinned" switches CSS
 * to a sticky viewport inside a container tall enough for the track's overflow
 * (--gallery-distance), and the vertical scroll moves the track sideways (transform only). The
 * [data-gallery] marker itself is never touched, so the gallery can be set up again after a
 * revert.
 * Without this module (no JavaScript, reduced motion, narrow screens, short windows) CSS shows a
 * grid or a native swipe row instead.
 *
 * Callers run this inside gsap.matchMedia('(min-width: 1024px) and (min-height: 640px) and
 * (prefers-reduced-motion: no-preference)'), so crossing any condition reverts it. GSAP and
 * ScrollTrigger are injected so the wiring can be unit tested.
 */
import type { Killable } from './reveals';

export interface GalleryDeps {
  readonly gsap: { to(target: Element, vars: Record<string, unknown>): Killable };
  readonly ScrollTrigger: {
    addEventListener(type: 'refreshInit', callback: () => void): void;
    removeEventListener(type: 'refreshInit', callback: () => void): void;
    refresh(): void;
  };
}

/** How far the track overflows its viewport, in pixels: the distance the scroll moves it. */
export function galleryDistance(trackWidth: number, viewportWidth: number): number {
  return Math.max(0, trackWidth - viewportWidth);
}

export function initGallery(root: HTMLElement, deps: GalleryDeps): () => void {
  const viewport = root.querySelector<HTMLElement>('[data-gallery-viewport]');
  const track = root.querySelector<HTMLElement>('[data-gallery-track]');
  if (!viewport || !track) return () => {};

  root.dataset.galleryMode = 'pinned';
  let distance = 0;
  const measure = (): void => {
    distance = galleryDistance(track.scrollWidth, viewport.clientWidth);
    root.style.setProperty('--gallery-distance', `${distance}px`);
  };
  measure();
  deps.ScrollTrigger.addEventListener('refreshInit', measure);

  const tween = deps.gsap.to(track, {
    x: () => -distance,
    ease: 'none',
    scrollTrigger: {
      trigger: root,
      start: 'top top',
      end: () => `+=${distance}`,
      scrub: true,
      invalidateOnRefresh: true,
    },
  });
  // The container just grew by the overflow: everything below it moved down.
  deps.ScrollTrigger.refresh();

  return () => {
    tween.kill();
    deps.ScrollTrigger.removeEventListener('refreshInit', measure);
    root.style.removeProperty('--gallery-distance');
    delete root.dataset.galleryMode;
  };
}
