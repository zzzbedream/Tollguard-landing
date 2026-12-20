/**
 * Motion layer, loaded only when the visitor allows motion: Lenis smooth scrolling on the GSAP
 * ticker, scroll reveals, the hero exit, the manifesto's word scrub and rolling figures, the
 * "How it works" steps and, on wide screens, the horizontal use-case gallery. Everything is
 * created inside gsap.matchMedia, so turning on reduced motion (or narrowing the window, for the
 * gallery) mid-visit reverts it.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { initGallery } from '../lib/motion/gallery';
import { initOdometers } from '../lib/motion/odometer';
import { initHeroExit, initReveals } from '../lib/motion/reveals';
import { initSmoothScroll } from '../lib/motion/smooth-scroll';
import { startAll } from '../lib/motion/start-all';
import { initSteps } from '../lib/motion/steps';
import { initWordScrub } from '../lib/motion/word-scrub';

const MOTION_QUERY = '(prefers-reduced-motion: no-preference)';
/**
 * The pinned gallery is one screen tall and clips what does not fit: its heading and cards need
 * about 590px under the compact header, so shorter windows keep the grid and narrower screens
 * the swipe row.
 */
const GALLERY_QUERY =
  '(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)';

export interface MotionOptions {
  /** Receives the hero's scroll progress (0 → 1), e.g. for the WebGL scene. */
  readonly onHeroProgress: (progress: number) => void;
  /** Receives the progress through the "How it works" steps (0 → 1), for the gate scene. */
  readonly onStepsProgress: (progress: number) => void;
}

/** Starts the page motion in order; a module that throws stops the ones before it again. */
function startPageMotion({ onHeroProgress, onStepsProgress }: MotionOptions): () => void {
  const viewportHeight = window.innerHeight;
  const hero = document.querySelector<HTMLElement>('[data-hero]');
  const stepsRoot = document.querySelector<HTMLElement>('[data-steps-root]');

  return startAll([
    () => {
      const smoothScroll = initSmoothScroll(document, {
        createLenis: () => new Lenis({ autoRaf: false, anchors: false }),
        ticker: gsap.ticker,
        onScroll: ScrollTrigger.update,
      });
      return () => smoothScroll.destroy();
    },
    () => initReveals(document, { gsap, ScrollTrigger, SplitText, viewportHeight }),
    () => initWordScrub(document, { gsap, SplitText, viewportHeight }),
    () => initOdometers(document, { gsap, ScrollTrigger, viewportHeight }),
    () =>
      hero ? initHeroExit(hero, { gsap, ScrollTrigger, SplitText }, onHeroProgress) : undefined,
    () => (stepsRoot ? initSteps(stepsRoot, { ScrollTrigger }, onStepsProgress) : undefined),
  ]);
}

export function startMotion(options: MotionOptions): () => void {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  const media = gsap.matchMedia();

  try {
    media.add(MOTION_QUERY, () => startPageMotion(options));
    media.add(GALLERY_QUERY, () => {
      const gallery = document.querySelector<HTMLElement>('[data-gallery]');
      return gallery ? initGallery(gallery, { gsap, ScrollTrigger }) : undefined;
    });
  } catch (error) {
    // Restore every tween and split made before the failure, so no text is left hidden.
    media.revert();
    throw error;
  }

  return () => media.revert();
}
