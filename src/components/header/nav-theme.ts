/**
 * Keeps the fixed header in step with the page beneath it:
 * - data-section-theme: theme of the section under the header bar (the light inversion is
 *   styled only once the light logo exists, see HAS_LIGHT_LOGO in src/config/site.ts);
 * - data-compact: set once the page has scrolled, so CSS can tighten the bar;
 * - aria-current="true" on the nav link whose section crosses the reading line.
 * Work is throttled to one layout read per animation frame.
 */

export type SectionTheme = 'dark' | 'light';

export interface SectionBox {
  readonly id: string;
  readonly theme: SectionTheme;
  readonly top: number;
  readonly bottom: number;
}

/** Vertical centre of the compact header bar, in viewport pixels. */
export const HEADER_PROBE_PX = 28;
/** Scroll distance after which the header compacts. */
export const COMPACT_AFTER_PX = 24;
/** Reading line for the current nav link, as a fraction of the viewport height. */
export const READING_LINE_RATIO = 0.4;

interface FrameWindow {
  readonly innerHeight: number;
  readonly scrollY: number;
  addEventListener(type: string, listener: () => void, options?: AddEventListenerOptions): void;
  removeEventListener(type: string, listener: () => void): void;
  requestAnimationFrame(callback: FrameRequestCallback): number;
  cancelAnimationFrame(handle: number): void;
}

export interface NavThemeOptions {
  readonly header: HTMLElement;
  /** Sections carrying data-theme="dark" | "light", in page order. */
  readonly sections: readonly HTMLElement[];
  /** In-page nav links (href="#section-id"). */
  readonly links: readonly HTMLAnchorElement[];
  readonly win?: FrameWindow;
}

function sectionAt(sections: readonly SectionBox[], y: number): SectionBox | undefined {
  return sections.find((section) => section.top <= y && section.bottom > y);
}

export function themeAt(
  sections: readonly SectionBox[],
  y: number,
  fallback: SectionTheme = 'dark',
): SectionTheme {
  return sectionAt(sections, y)?.theme ?? fallback;
}

export function activeIdAt(sections: readonly SectionBox[], y: number): string | null {
  return sectionAt(sections, y)?.id ?? null;
}

export function isCompact(scrollY: number, threshold = COMPACT_AFTER_PX): boolean {
  return scrollY > threshold;
}

function toBox(section: HTMLElement): SectionBox {
  const { top, bottom } = section.getBoundingClientRect();
  const theme: SectionTheme = section.dataset.theme === 'light' ? 'light' : 'dark';
  return { id: section.id, theme, top, bottom };
}

function markCurrent(links: readonly HTMLAnchorElement[], activeId: string | null): void {
  const currentHref = activeId === null ? null : `#${activeId}`;
  links.forEach((link) => {
    if (link.getAttribute('href') === currentHref) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
}

export function initNavTheme({
  header,
  sections,
  links,
  win = window,
}: NavThemeOptions): () => void {
  let frame = 0;

  const update = (): void => {
    frame = 0;
    const boxes = sections.map(toBox);
    header.dataset.sectionTheme = themeAt(boxes, HEADER_PROBE_PX);
    header.dataset.compact = String(isCompact(win.scrollY));
    markCurrent(links, activeIdAt(boxes, win.innerHeight * READING_LINE_RATIO));
  };

  const schedule = (): void => {
    if (frame === 0) frame = win.requestAnimationFrame(update);
  };

  update();
  win.addEventListener('scroll', schedule, { passive: true });
  win.addEventListener('resize', schedule);

  return () => {
    if (frame !== 0) win.cancelAnimationFrame(frame);
    frame = 0;
    win.removeEventListener('scroll', schedule);
    win.removeEventListener('resize', schedule);
  };
}
