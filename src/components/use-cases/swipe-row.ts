/**
 * Below 1024px the use cases are a native swipe row, and its viewport is a tab stop (in the
 * markup) so keyboard users can scroll it. From 1024px up the cards sit in a grid or in the
 * pinned gallery, where the viewport itself never scrolls: there the tab stop would lead
 * nowhere, so it is dropped until the window narrows again.
 */

/** Mirrors the layout breakpoint in UseCases.astro, where the grid takes over at 1024px. */
export const SWIPE_ROW_QUERY = '(max-width: 1023.98px)';

interface MediaQueryLike {
  readonly matches: boolean;
  addEventListener(type: 'change', listener: () => void): void;
  removeEventListener(type: 'change', listener: () => void): void;
}

export function initSwipeRow(viewport: HTMLElement, swipes: MediaQueryLike): () => void {
  const sync = (): void => {
    if (swipes.matches) viewport.setAttribute('tabindex', '0');
    else viewport.removeAttribute('tabindex');
  };
  sync();
  swipes.addEventListener('change', sync);

  return () => {
    swipes.removeEventListener('change', sync);
    viewport.setAttribute('tabindex', '0');
  };
}
