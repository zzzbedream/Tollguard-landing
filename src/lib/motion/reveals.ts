/**
 * Scroll-driven motion: block reveals, split-line heading reveals and the hero exit.
 *
 * - Only content that starts below the fold is hidden, so nothing visible on first paint
 *   flickers and the hero heading (the LCP element) renders untouched.
 * - Hidden content uses opacity / transform / clip-path only. It stays in the accessibility tree
 *   and focusable, and focusing it scrolls it into view, which triggers its reveal.
 * - Callers run this inside gsap.matchMedia('(prefers-reduced-motion: no-preference)'), which
 *   reverts every tween, trigger and split if the visitor turns reduced motion on.
 *
 * GSAP, ScrollTrigger and SplitText are injected so the wiring can be unit tested.
 */

type Targets = Element | readonly Element[];
type TweenVars = Record<string, unknown>;

export interface TweenEngine {
  set(targets: Targets, vars: TweenVars): unknown;
  to(targets: Targets, vars: TweenVars): unknown;
  from(targets: Targets, vars: TweenVars): unknown;
}

export interface Killable {
  kill(): void;
}

export interface BatchVars {
  readonly start: string;
  readonly once: boolean;
  readonly onEnter: (batch: Element[]) => void;
}

export interface ProgressVars {
  readonly trigger: Element;
  readonly start: string;
  readonly end: string;
  readonly onUpdate: (self: { readonly progress: number }) => void;
}

export interface LineSplit {
  readonly lines: Element[];
  revert(): void;
}

export interface SplitVars {
  readonly type: 'lines';
  readonly mask?: 'lines';
  readonly autoSplit: true;
  /** Returning the animation lets SplitText carry its progress over when it re-splits. */
  readonly onSplit: (split: LineSplit) => unknown;
}

export interface RevealDeps {
  readonly gsap: TweenEngine;
  readonly ScrollTrigger: { batch(targets: Element[], vars: BatchVars): Killable[] };
  readonly SplitText: { create(target: Element, vars: SplitVars): LineSplit };
  readonly viewportHeight: number;
}

export interface HeroExitDeps {
  readonly gsap: Pick<TweenEngine, 'to'>;
  readonly ScrollTrigger: { create(vars: ProgressVars): Killable };
  readonly SplitText: { create(target: Element, vars: SplitVars): LineSplit };
}

interface Variant {
  readonly from: TweenVars;
  readonly to: TweenVars;
  /** Inline styles to drop once revealed, so CSS states (hover, focus) apply untouched. */
  readonly clear: string;
}

export const REVEAL_VARIANTS = {
  rise: { from: { opacity: 0, y: 24 }, to: { opacity: 1, y: 0 }, clear: 'opacity,transform' },
  wipe: {
    from: { clipPath: 'inset(0% 100% 0% 0%)' },
    to: { clipPath: 'inset(0% 0% 0% 0%)' },
    clear: 'clipPath',
  },
  rule: { from: { scaleY: 0 }, to: { scaleY: 1 }, clear: 'transform' },
} as const satisfies Record<string, Variant>;

export type RevealVariant = keyof typeof REVEAL_VARIANTS;

const VARIANT_NAMES = Object.keys(REVEAL_VARIANTS) as RevealVariant[];
const EASE = 'expo.out';

function isVariant(value: string | null): value is RevealVariant {
  return value !== null && (VARIANT_NAMES as string[]).includes(value);
}

export function variantOf(element: Element): RevealVariant {
  const value = element.getAttribute('data-reveal');
  return isVariant(value) ? value : 'rise';
}

export function isBelowFold(element: Element, viewportHeight: number): boolean {
  return element.getBoundingClientRect().top >= viewportHeight;
}

function revealBlocks(blocks: readonly Element[], deps: RevealDeps): Killable[] {
  return VARIANT_NAMES.flatMap((name) => {
    const group = blocks.filter((block) => variantOf(block) === name);
    if (group.length === 0) return [];
    const { from, to, clear } = REVEAL_VARIANTS[name];
    deps.gsap.set(group, from);
    return deps.ScrollTrigger.batch(group, {
      start: 'top 88%',
      once: true,
      onEnter: (batch) =>
        deps.gsap.to(batch, {
          ...to,
          duration: 0.8,
          ease: EASE,
          stagger: 0.08,
          overwrite: true,
          clearProps: clear,
        }),
    });
  });
}

function revealHeading(heading: Element, deps: RevealDeps): LineSplit {
  return deps.SplitText.create(heading, {
    type: 'lines',
    mask: 'lines',
    autoSplit: true,
    onSplit: (split) =>
      deps.gsap.from(split.lines, {
        yPercent: 110,
        duration: 0.9,
        ease: EASE,
        stagger: 0.09,
        scrollTrigger: { trigger: heading, start: 'top 85%', once: true },
      }),
  });
}

/** Hides below-the-fold [data-reveal] blocks and [data-split] headings, revealing them on scroll. */
export function initReveals(root: ParentNode, deps: RevealDeps): () => void {
  const isHidden = (element: Element): boolean => isBelowFold(element, deps.viewportHeight);
  const blocks = Array.from(root.querySelectorAll('[data-reveal]')).filter(isHidden);
  const headings = Array.from(root.querySelectorAll('[data-split]')).filter(isHidden);

  const triggers = revealBlocks(blocks, deps);
  const splits = headings.map((heading) => revealHeading(heading, deps));

  return () => {
    triggers.forEach((trigger) => trigger.kill());
    splits.forEach((split) => split.revert());
  };
}

/**
 * As the hero scrolls away, its heading lines drift up and fade (scrubbed to scroll), the lower
 * anchors fade, and `onProgress` receives 0 → 1 for the WebGL scene.
 */
export function initHeroExit(
  hero: HTMLElement,
  deps: HeroExitDeps,
  onProgress: (progress: number) => void,
): () => void {
  const scrub = { trigger: hero, start: 'top top', end: 'bottom top', scrub: true };
  const heading = hero.querySelector('[data-hero-heading]');
  const split = heading
    ? deps.SplitText.create(heading, {
        type: 'lines',
        autoSplit: true,
        onSplit: ({ lines }) =>
          deps.gsap.to(lines, {
            yPercent: -40,
            opacity: 0,
            stagger: 0.06,
            ease: 'none',
            scrollTrigger: scrub,
          }),
      })
    : null;

  const anchors = Array.from(hero.querySelectorAll('[data-hero-fade]'));
  if (anchors.length > 0) {
    deps.gsap.to(anchors, {
      opacity: 0,
      y: -24,
      ease: 'none',
      scrollTrigger: { ...scrub, end: 'center top' },
    });
  }

  const progress = deps.ScrollTrigger.create({
    trigger: hero,
    start: 'top top',
    end: 'bottom top',
    onUpdate: (self) => onProgress(self.progress),
  });

  return () => {
    progress.kill();
    split?.revert();
  };
}
