/**
 * Kinetic statement: a [data-scrub-words] heading starts dimmed and lights up word by word as it
 * scrolls through the viewport, scrubbed to the scroll position (opacity only). Statements that
 * are already visible on first paint are left alone, as with every other reveal.
 *
 * Callers run this inside gsap.matchMedia('(prefers-reduced-motion: no-preference)'). GSAP and
 * SplitText are injected so the wiring can be unit tested.
 */
import { isBelowFold } from './reveals';

/**
 * Opacity of the words the reader has not reached yet. Dimmed text is still text on screen
 * (WCAG 1.4.3): at 0.5 white on the base background keeps 5.3:1.
 */
export const DIM_OPACITY = 0.5;

export interface WordSplit {
  readonly words: Element[];
  revert(): void;
}

export interface WordSplitVars {
  readonly type: 'words';
  readonly autoSplit: true;
  /** Returning the tween lets SplitText carry its progress over when it re-splits. */
  readonly onSplit: (split: WordSplit) => unknown;
}

export interface WordScrubDeps {
  readonly gsap: {
    fromTo(
      targets: readonly Element[],
      fromVars: Record<string, unknown>,
      toVars: Record<string, unknown>,
    ): unknown;
  };
  readonly SplitText: { create(target: Element, vars: WordSplitVars): WordSplit };
  readonly viewportHeight: number;
}

export function initWordScrub(root: ParentNode, deps: WordScrubDeps): () => void {
  const statements = Array.from(root.querySelectorAll('[data-scrub-words]')).filter((statement) =>
    isBelowFold(statement, deps.viewportHeight),
  );

  const splits = statements.map((statement) =>
    deps.SplitText.create(statement, {
      type: 'words',
      autoSplit: true,
      onSplit: ({ words }) =>
        deps.gsap.fromTo(
          words,
          { opacity: DIM_OPACITY },
          {
            opacity: 1,
            ease: 'none',
            stagger: 0.1,
            scrollTrigger: { trigger: statement, start: 'top 80%', end: 'bottom 50%', scrub: true },
          },
        ),
    }),
  );

  return () => splits.forEach((split) => split.revert());
}
