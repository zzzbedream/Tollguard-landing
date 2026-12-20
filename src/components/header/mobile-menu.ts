/**
 * Disclosure for the header nav below the desktop breakpoint (the MENU button).
 * The button's aria-expanded is the source of truth; header[data-menu-open] drives the CSS.
 * Escape closes the menu and returns focus to the button. Choosing a link, clicking outside the
 * header, moving focus out of the header, or reaching the desktop layout also close it.
 */

interface ChangeSource {
  readonly matches: boolean;
  addEventListener(type: 'change', listener: () => void): void;
  removeEventListener(type: 'change', listener: () => void): void;
}

export interface MobileMenuOptions {
  readonly header: HTMLElement;
  readonly toggle: HTMLButtonElement;
  readonly panel: HTMLElement;
  /** Matches when the desktop nav applies, e.g. matchMedia('(min-width: 768px)'). */
  readonly desktop: ChangeSource;
}

export function initMobileMenu({ header, toggle, panel, desktop }: MobileMenuOptions): () => void {
  const doc = header.ownerDocument;
  const isOpen = (): boolean => toggle.getAttribute('aria-expanded') === 'true';
  const setOpen = (open: boolean): void => {
    toggle.setAttribute('aria-expanded', String(open));
    header.dataset.menuOpen = String(open);
  };
  const isOutsideHeader = (node: EventTarget | null): boolean =>
    node instanceof Node && !header.contains(node);

  const onToggle = (): void => setOpen(!isOpen());

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !isOpen()) return;
    setOpen(false);
    toggle.focus();
  };

  const onPanelClick = (event: MouseEvent): void => {
    if (event.target instanceof Element && event.target.closest('a[href]')) setOpen(false);
  };

  const onDocumentClick = (event: MouseEvent): void => {
    if (isOpen() && isOutsideHeader(event.target)) setOpen(false);
  };

  const onFocusOut = (event: FocusEvent): void => {
    if (isOpen() && isOutsideHeader(event.relatedTarget)) setOpen(false);
  };

  const onBreakpoint = (): void => {
    if (desktop.matches) setOpen(false);
  };

  setOpen(false);
  toggle.addEventListener('click', onToggle);
  panel.addEventListener('click', onPanelClick);
  header.addEventListener('focusout', onFocusOut);
  doc.addEventListener('keydown', onKeyDown);
  doc.addEventListener('click', onDocumentClick);
  desktop.addEventListener('change', onBreakpoint);

  return () => {
    toggle.removeEventListener('click', onToggle);
    panel.removeEventListener('click', onPanelClick);
    header.removeEventListener('focusout', onFocusOut);
    doc.removeEventListener('keydown', onKeyDown);
    doc.removeEventListener('click', onDocumentClick);
    desktop.removeEventListener('change', onBreakpoint);
  };
}
