/**
 * Rolling digits for the figures band. Each digit is a vertical strip holding 0–9 twice; CSS
 * parks it on its final digit, so the value reads correctly without JavaScript or motion. With
 * motion, strips below the fold start on zero and roll a full turn to their digit when they
 * scroll into view, moving with transform only.
 *
 * The strips are aria-hidden: the figure carries its value as plain text for assistive
 * technology. GSAP and ScrollTrigger are injected so the wiring can be unit tested.
 */
import { isBelowFold, type Killable } from './reveals';

export type OdometerCell =
  | { readonly kind: 'digit'; readonly digit: number }
  | { readonly kind: 'glyph'; readonly char: string };

/** Cells per strip: two runs of 0–9, so even a zero rolls a full turn. */
export const STRIP_LENGTH = 20;

export interface OdometerDeps {
  readonly gsap: {
    set(targets: Element | readonly Element[], vars: Record<string, unknown>): unknown;
    to(targets: Element, vars: Record<string, unknown>): unknown;
  };
  readonly ScrollTrigger: {
    create(vars: {
      readonly trigger: Element;
      readonly start: string;
      readonly once: boolean;
      readonly onEnter: () => void;
    }): Killable;
  };
  readonly viewportHeight: number;
}

const ROLL_SECONDS = 1.6;
const STAGGER_SECONDS = 0.12;

export function odometerCells(value: string): readonly OdometerCell[] {
  return Array.from(value, (char) =>
    /\d/.test(char) ? { kind: 'digit', digit: Number(char) } : { kind: 'glyph', char },
  );
}

/** yPercent of a strip that brings cell `index` into view. */
export function cellOffset(index: number): number {
  return -(index / STRIP_LENGTH) * 100;
}

function rollIn(strips: readonly HTMLElement[], deps: OdometerDeps): void {
  strips.forEach((strip, order) => {
    const digit = Number(strip.dataset.digit ?? 0);
    deps.gsap.to(strip, {
      yPercent: cellOffset(STRIP_LENGTH / 2 + digit),
      duration: ROLL_SECONDS,
      delay: order * STAGGER_SECONDS,
      ease: 'expo.out',
      clearProps: 'transform',
    });
  });
}

export function initOdometers(root: ParentNode, deps: OdometerDeps): () => void {
  const figures = Array.from(root.querySelectorAll<HTMLElement>('[data-odometer]')).filter(
    (figure) => isBelowFold(figure, deps.viewportHeight),
  );
  const allStrips: HTMLElement[] = [];

  const triggers = figures.map((figure) => {
    const strips = Array.from(figure.querySelectorAll<HTMLElement>('[data-odometer-strip]'));
    allStrips.push(...strips);
    // GSAP reads the CSS parking transform as a pixel y offset; zero it so yPercent alone counts.
    deps.gsap.set(strips, { y: 0, yPercent: 0 });
    return deps.ScrollTrigger.create({
      trigger: figure,
      start: 'top 85%',
      once: true,
      onEnter: () => rollIn(strips, deps),
    });
  });

  return () => {
    triggers.forEach((trigger) => trigger.kill());
    if (allStrips.length > 0) deps.gsap.set(allStrips, { clearProps: 'transform' });
  };
}
