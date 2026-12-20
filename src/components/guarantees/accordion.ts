/**
 * WAI-ARIA accordion for the production-guarantees index: one row open at a time,
 * Arrow / Home / End move between triggers, and collapsed panels use
 * hidden="until-found" so find-in-page can reveal (and open) them.
 * Height changes instantly; CSS animates only the panel content (transform / opacity).
 */

interface AccordionItem {
  readonly root: HTMLElement;
  readonly trigger: HTMLButtonElement;
  readonly panel: HTMLElement;
}

const NAVIGATION_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End']);

function collectItems(root: HTMLElement): readonly AccordionItem[] {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('[data-accordion-trigger]')).flatMap(
    (trigger) => {
      const panelId = trigger.getAttribute('aria-controls');
      const panel = panelId ? root.querySelector<HTMLElement>(`#${CSS.escape(panelId)}`) : null;
      const itemRoot = trigger.closest<HTMLElement>('[data-accordion-item]');
      return panel && itemRoot ? [{ root: itemRoot, trigger, panel }] : [];
    },
  );
}

function setOpen(item: AccordionItem, open: boolean): void {
  item.trigger.setAttribute('aria-expanded', String(open));
  item.root.dataset.state = open ? 'open' : 'closed';
  if (open) item.panel.removeAttribute('hidden');
  else item.panel.setAttribute('hidden', 'until-found');
}

/** Opens `target` (or closes everything when target is null) and closes every other row. */
function showOnly(items: readonly AccordionItem[], target: AccordionItem | null): void {
  items.forEach((item) => setOpen(item, item === target));
}

function nextIndex(key: string, current: number, count: number): number {
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  const step = key === 'ArrowDown' ? 1 : -1;
  return (current + step + count) % count;
}

export function initAccordion(root: HTMLElement): () => void {
  const items = collectItems(root);
  const initiallyOpen = items.find((item) => item.trigger.getAttribute('aria-expanded') === 'true');
  showOnly(items, initiallyOpen ?? null);

  const onClick = (event: Event): void => {
    const item = items.find((candidate) => candidate.trigger === event.currentTarget);
    if (!item) return;
    const isOpen = item.trigger.getAttribute('aria-expanded') === 'true';
    showOnly(items, isOpen ? null : item);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!NAVIGATION_KEYS.has(event.key)) return;
    const current = items.findIndex((item) => item.trigger === event.currentTarget);
    if (current < 0) return;
    event.preventDefault();
    items[nextIndex(event.key, current, items.length)]?.trigger.focus();
  };

  const onBeforeMatch = (event: Event): void => {
    const item = items.find((candidate) => candidate.panel === event.currentTarget);
    if (item) showOnly(items, item);
  };

  items.forEach((item) => {
    item.trigger.addEventListener('click', onClick);
    item.trigger.addEventListener('keydown', onKeyDown);
    item.panel.addEventListener('beforematch', onBeforeMatch);
  });

  return () => {
    items.forEach((item) => {
      item.trigger.removeEventListener('click', onClick);
      item.trigger.removeEventListener('keydown', onKeyDown);
      item.panel.removeEventListener('beforematch', onBeforeMatch);
    });
  };
}
