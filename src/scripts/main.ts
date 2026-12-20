/**
 * Page entry (bundled by Astro into a same-origin module script; the CSP allows nothing else).
 *
 * 1. Progressive enhancement that every visitor gets: accordion, contact form, header state,
 *    the mobile menu and the use-case row's tab stop. The page works without any of it.
 * 2. Motion (GSAP + Lenis), loaded only when the visitor allows motion.
 * 3. The WebGL scenes, only with WebGL and without Save-Data: the hero centrepiece once the page
 *    settles, and the "How it works" gate (wide screens only) as its stage comes near. WebGL is
 *    probed then, not during start-up: creating a context is a long task on phones. Turning on
 *    reduced motion mid-visit disposes the scenes. The CSS poster covers every other case.
 */
import { initAccordion } from '../components/guarantees/accordion';
import { initMobileMenu } from '../components/header/mobile-menu';
import { initNavTheme } from '../components/header/nav-theme';
import type { HeroScene, HeroSceneOptions } from '../components/hero/hero-scene';
import { GATE_RELEASE_START } from '../components/hero/scene-math';
import { SWIPE_ROW_QUERY, initSwipeRow } from '../components/use-cases/swipe-row';
import { initContactForm } from '../lib/contact/form-controller';
import {
  isSaveData,
  onReducedMotionChange,
  prefersReducedMotion,
  supportsWebGL,
} from '../lib/motion/preferences';

const DESKTOP_NAV_QUERY = '(min-width: 768px)';
const IDLE_TIMEOUT_MS = 2000;
const IDLE_FALLBACK_MS = 300;
/** The gate scene joins only where its stage is sticky beside the steps. */
const STAGE_SCENE_QUERY = '(min-width: 1024px)';
/** Start building the gate scene about one screen before its stage scrolls into view. */
const STAGE_PRELOAD_MARGIN = '100% 0px';

let heroScene: HeroScene | null = null;
let latestHeroProgress = 0;
let stepsScene: HeroScene | null = null;
let latestStepsProgress = 0;
/** Set once reduced motion turns on mid-visit: no scene starts after that. */
let scenesStopped = false;
/** WebGL2 support, probed the first time a scene is about to start (see the header). */
let webGLSupport: boolean | undefined;

function initHeader(): void {
  const header = document.querySelector<HTMLElement>('[data-site-header]');
  if (!header) return;
  initNavTheme({
    header,
    sections: Array.from(document.querySelectorAll<HTMLElement>('[data-theme]')),
    links: Array.from(header.querySelectorAll<HTMLAnchorElement>('[data-nav-link]')),
  });
  const toggle = header.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  const panel = header.querySelector<HTMLElement>('[data-menu-panel]');
  if (toggle && panel) {
    initMobileMenu({ header, toggle, panel, desktop: window.matchMedia(DESKTOP_NAV_QUERY) });
  }
}

function initUseCases(): void {
  const viewport = document.querySelector<HTMLElement>('[data-gallery-viewport]');
  if (viewport) initSwipeRow(viewport, window.matchMedia(SWIPE_ROW_QUERY));
}

function whenIdle(callback: () => void): void {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(callback, { timeout: IDLE_TIMEOUT_MS });
  } else {
    window.setTimeout(callback, IDLE_FALLBACK_MS);
  }
}

function whenNear(element: Element, callback: () => void): void {
  const observer = new IntersectionObserver(
    (entries) => {
      // Several entries can queue up between callbacks: any one of them near means near.
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      callback();
    },
    { rootMargin: STAGE_PRELOAD_MARGIN },
  );
  observer.observe(element);
}

function canStartScene(): boolean {
  if (scenesStopped) return false;
  webGLSupport ??= supportsWebGL();
  return webGLSupport;
}

/** Loads the scene module (one shared chunk) and builds a scene in `host`. */
function startScene(
  host: HTMLElement,
  options: HeroSceneOptions,
  onReady: (scene: HeroScene) => void,
): void {
  if (!canStartScene()) return;
  import('../components/hero/hero-scene')
    .then(({ createHeroScene }) => {
      // Reduced motion may have turned on while the chunk was loading.
      if (scenesStopped) return;
      onReady(createHeroScene(host, options));
    })
    .catch((error: unknown) => {
      // The scenes are decorative and the poster is their designed fallback: a warning only.
      console.warn('[hero] A WebGL scene could not start; the static artwork stays.', error);
    });
}

/** Disposes both scenes for good: their posters show again. */
function stopScenes(): void {
  scenesStopped = true;
  heroScene?.dispose();
  stepsScene?.dispose();
  heroScene = null;
  stepsScene = null;
}

function loadScenes(reducedMotion: boolean): void {
  if (isSaveData()) return;

  const heroHost = document.querySelector<HTMLElement>('[data-hero-art]');
  if (heroHost) {
    whenIdle(() =>
      startScene(heroHost, { reducedMotion }, (scene) => {
        heroScene = scene;
        scene.setProgress(latestHeroProgress);
      }),
    );
  }

  const stageHost = document.querySelector<HTMLElement>('[data-steps-art]');
  if (stageHost && window.matchMedia(STAGE_SCENE_QUERY).matches) {
    whenNear(stageHost, () =>
      startScene(stageHost, { reducedMotion, variant: 'gate' }, (scene) => {
        stepsScene = scene;
        // Without motion nothing reports progress: show the still gate with its rays at full.
        scene.setProgress(reducedMotion ? GATE_RELEASE_START : latestStepsProgress);
      }),
    );
  }
}

function loadMotion(): void {
  import('./motion')
    .then(({ startMotion }) =>
      startMotion({
        onHeroProgress: (progress) => {
          latestHeroProgress = progress;
          heroScene?.setProgress(progress);
        },
        onStepsProgress: (progress) => {
          latestStepsProgress = progress;
          stepsScene?.setProgress(progress);
        },
      }),
    )
    .catch((error: unknown) => {
      console.error('[motion] Motion could not start; the page stays fully usable.', error);
    });
}

document.querySelectorAll<HTMLElement>('[data-accordion]').forEach((root) => initAccordion(root));

const contactForm = document.querySelector<HTMLFormElement>('form[data-contact-form]');
if (contactForm) initContactForm(contactForm);

initHeader();
initUseCases();

const reducedMotion = prefersReducedMotion();
if (!reducedMotion) loadMotion();
loadScenes(reducedMotion);
// The motion layer reverts itself (gsap.matchMedia); the scenes go back to their posters.
onReducedMotionChange((reduced) => {
  if (reduced) stopScenes();
});
