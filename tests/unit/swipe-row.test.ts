import { SWIPE_ROW_QUERY, initSwipeRow } from '../../src/components/use-cases/swipe-row';

function fakeMediaQuery(matches: boolean) {
  const events = new EventTarget();
  return {
    matches,
    addEventListener: vi.fn((type: string, listener: () => void) =>
      events.addEventListener(type, listener),
    ),
    removeEventListener: vi.fn((type: string, listener: () => void) =>
      events.removeEventListener(type, listener),
    ),
    emit(next: boolean) {
      this.matches = next;
      events.dispatchEvent(new Event('change'));
    },
  };
}

function renderViewport(): HTMLElement {
  document.body.innerHTML = `
    <div data-gallery-viewport tabindex="0" role="region" aria-label="Use cases">
      <ol><li>Card</li></ol>
    </div>`;
  return document.querySelector<HTMLElement>('[data-gallery-viewport]')!;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('initSwipeRow', () => {
  it('matches the layout breakpoint: the row swipes below 1024px', () => {
    expect(SWIPE_ROW_QUERY).toBe('(max-width: 1023.98px)');
  });

  it('keeps the viewport a tab stop while the row scrolls sideways', () => {
    const viewport = renderViewport();

    initSwipeRow(viewport, fakeMediaQuery(true));

    expect(viewport.getAttribute('tabindex')).toBe('0');
  });

  // From 1024px the cards sit in a grid or a pinned gallery: the viewport itself never scrolls,
  // so a tab stop there would lead nowhere.
  it('drops the tab stop where the viewport does not scroll', () => {
    const viewport = renderViewport();

    initSwipeRow(viewport, fakeMediaQuery(false));

    expect(viewport.hasAttribute('tabindex')).toBe(false);
  });

  it('follows the window across the breakpoint', () => {
    const viewport = renderViewport();
    const query = fakeMediaQuery(false);
    initSwipeRow(viewport, query);

    query.emit(true);
    expect(viewport.getAttribute('tabindex')).toBe('0');

    query.emit(false);
    expect(viewport.hasAttribute('tabindex')).toBe(false);
  });

  it('stops following on cleanup and restores the tab stop from the markup', () => {
    const viewport = renderViewport();
    const query = fakeMediaQuery(false);

    initSwipeRow(viewport, query)();
    query.emit(false);

    expect(viewport.getAttribute('tabindex')).toBe('0');
    expect(query.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });
});
