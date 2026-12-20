import { initSmoothScroll, resolveHashTarget } from '../../src/lib/motion/smooth-scroll';

function fakeLenis() {
  const unsubscribe = vi.fn();
  return {
    raf: vi.fn(),
    on: vi.fn(() => unsubscribe),
    scrollTo: vi.fn(),
    destroy: vi.fn(),
    unsubscribe,
  };
}

const handles: { destroy(): void }[] = [];

function setup() {
  document.body.innerHTML = `
    <a id="to-contact" href="#contact"><span id="to-contact-label">Contact</span></a>
    <a id="to-cta" href="#cta">CTA</a>
    <a id="to-missing" href="#nowhere">Missing</a>
    <a id="to-page" href="/about">Page</a>
    <a id="to-bare" href="#">Top</a>
    <a id="to-encoded" href="#caf%C3%A9">Encoded</a>
    <a id="to-unencoded" href="#café">Unencoded</a>
    <section id="contact"><h2>Contact</h2></section>
    <button id="cta" type="button">CTA</button>
    <section id="café"></section>`;
  const lenis = fakeLenis();
  const ticker = { add: vi.fn(), remove: vi.fn(), lagSmoothing: vi.fn() };
  const onScroll = vi.fn();
  const handle = initSmoothScroll(document, {
    createLenis: () => lenis,
    ticker,
    onScroll,
  });
  handles.push(handle);
  return { lenis, ticker, onScroll, handle };
}

function click(id: string, init: MouseEventInit = {}): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
  document.getElementById(id)!.dispatchEvent(event);
  return event;
}

const byId = (id: string): HTMLElement => document.getElementById(id)!;

afterEach(() => {
  // A failed assertion skips a test's own destroy(); never leak its click listener to the next.
  handles.splice(0).forEach((handle) => handle.destroy());
  document.body.innerHTML = '';
  history.replaceState(null, '', location.pathname);
  vi.restoreAllMocks();
});

describe('initSmoothScroll', () => {
  it('drives Lenis from the GSAP ticker and forwards its scroll events', () => {
    const { lenis, ticker, onScroll, handle } = setup();

    expect(ticker.lagSmoothing).toHaveBeenCalledWith(0);
    expect(lenis.on).toHaveBeenCalledWith('scroll', onScroll);
    const tick = ticker.add.mock.calls[0]?.[0] as (seconds: number) => void;
    tick(1.5);
    expect(lenis.raf).toHaveBeenCalledWith(1500);
    handle.destroy();
  });

  // Lenis subtracts the root's scroll-padding-top (the compact header height in base.css) on its
  // own, so no extra offset is passed: one would park every section a header-height too low.
  it('smooth-scrolls in-page links to their target and lets CSS keep it clear of the header', () => {
    const { lenis, handle } = setup();

    const event = click('to-contact-label');

    expect(event.defaultPrevented).toBe(true);
    expect(lenis.scrollTo).toHaveBeenCalledWith(byId('contact'));
    handle.destroy();
  });

  it('moves focus to a non-focusable target without a native scroll jump', () => {
    const { handle } = setup();
    const focus = vi.spyOn(byId('contact'), 'focus');

    click('to-contact');

    expect(byId('contact').getAttribute('tabindex')).toBe('-1');
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    handle.destroy();
  });

  it('keeps focusable targets as they are', () => {
    const { lenis, handle } = setup();

    click('to-cta');

    expect(byId('cta').hasAttribute('tabindex')).toBe(false);
    expect(document.activeElement).toBe(byId('cta'));
    expect(lenis.scrollTo).toHaveBeenCalledWith(byId('cta'));
    handle.destroy();
  });

  it('leaves modified, non-primary and already-handled clicks to the browser', () => {
    const { lenis, handle } = setup();

    expect(click('to-contact', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(click('to-contact', { metaKey: true }).defaultPrevented).toBe(false);
    expect(click('to-contact', { shiftKey: true }).defaultPrevented).toBe(false);
    expect(click('to-contact', { altKey: true }).defaultPrevented).toBe(false);
    expect(click('to-contact', { button: 1 }).defaultPrevented).toBe(false);
    byId('to-cta').addEventListener('click', (event) => event.preventDefault());
    click('to-cta');

    expect(lenis.scrollTo).not.toHaveBeenCalled();
    handle.destroy();
  });

  it('ignores links to other pages, a bare "#" and missing targets', () => {
    const { lenis, handle } = setup();

    expect(click('to-page').defaultPrevented).toBe(false);
    expect(click('to-bare').defaultPrevented).toBe(false);
    expect(click('to-missing').defaultPrevented).toBe(false);
    expect(lenis.scrollTo).not.toHaveBeenCalled();
    handle.destroy();
  });

  // Without this the address bar keeps the old hash: a copied link or a reload lands elsewhere.
  it('records the fragment in the address bar as one new history entry', () => {
    const { handle } = setup();
    const push = vi.spyOn(history, 'pushState');

    click('to-contact');

    expect(push).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledWith(null, '', '#contact');
    expect(location.hash).toBe('#contact');
    handle.destroy();
  });

  it('adds no duplicate history entry when the fragment is already in the address bar', () => {
    const { lenis, handle } = setup();
    history.replaceState(null, '', '#contact');
    const push = vi.spyOn(history, 'pushState');

    click('to-contact');

    expect(push).not.toHaveBeenCalled();
    expect(lenis.scrollTo).toHaveBeenCalledWith(byId('contact'));
    handle.destroy();
  });

  // location.hash comes back percent-encoded, so "#café" must count as the hash already shown.
  it('adds no duplicate entry for a fragment written without percent-encoding', () => {
    const { handle } = setup();
    const push = vi.spyOn(history, 'pushState');

    click('to-unencoded');
    click('to-unencoded');

    expect(push).toHaveBeenCalledOnce();
    handle.destroy();
  });

  it('keeps the address bar as it is for programmatic moves', () => {
    const { handle } = setup();
    const push = vi.spyOn(history, 'pushState');

    handle.scrollTo(byId('contact'));

    expect(push).not.toHaveBeenCalled();
    handle.destroy();
  });

  it('resolves percent-encoded fragments', () => {
    const { lenis, handle } = setup();

    click('to-encoded');

    expect(lenis.scrollTo).toHaveBeenCalledWith(byId('café'));
    handle.destroy();
  });

  it('exposes scrollTo for programmatic moves', () => {
    const { lenis, handle } = setup();

    handle.scrollTo(byId('contact'));

    expect(lenis.scrollTo).toHaveBeenCalledWith(byId('contact'));
    expect(document.activeElement).toBe(byId('contact'));
    handle.destroy();
  });

  it('releases Lenis, the ticker and the click listener on destroy', () => {
    const { lenis, ticker, handle } = setup();
    const tick = ticker.add.mock.calls[0]?.[0];

    handle.destroy();
    const event = click('to-contact');

    expect(ticker.remove).toHaveBeenCalledWith(tick);
    expect(lenis.unsubscribe).toHaveBeenCalledOnce();
    expect(lenis.destroy).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('resolveHashTarget', () => {
  it('returns null for empty, bare and malformed fragments', () => {
    document.body.innerHTML = '<section id="contact"></section>';
    expect(resolveHashTarget(document, '')).toBeNull();
    expect(resolveHashTarget(document, '#')).toBeNull();
    expect(resolveHashTarget(document, 'contact')).toBeNull();
    expect(resolveHashTarget(document, '#%E0%A4%A')).toBeNull();
    expect(resolveHashTarget(document, '#contact')).toBe(document.getElementById('contact'));
  });
});
