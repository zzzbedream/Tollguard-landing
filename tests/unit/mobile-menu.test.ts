import { initMobileMenu } from '../../src/components/header/mobile-menu';

function fakeMediaQuery() {
  const events = new EventTarget();
  return {
    matches: false,
    addEventListener: vi.fn((type: string, listener: () => void) =>
      events.addEventListener(type, listener),
    ),
    removeEventListener: vi.fn((type: string, listener: () => void) =>
      events.removeEventListener(type, listener),
    ),
    emit(matches: boolean) {
      this.matches = matches;
      events.dispatchEvent(new Event('change'));
    },
  };
}

function render() {
  document.body.innerHTML = `
    <header data-site-header>
      <a id="home" href="#top">Tollguard</a>
      <button id="toggle" type="button" aria-expanded="false" aria-controls="site-nav">MENU</button>
      <nav id="site-nav" aria-label="Main">
        <a id="protocol-link" href="#protocol">PROTOCOL</a>
        <span id="nav-gap">·</span>
      </nav>
    </header>
    <main><button id="outside" type="button">Outside</button></main>`;
  const header = document.querySelector<HTMLElement>('[data-site-header]')!;
  const toggle = document.querySelector<HTMLButtonElement>('#toggle')!;
  const panel = document.querySelector<HTMLElement>('#site-nav')!;
  const desktop = fakeMediaQuery();
  const cleanup = initMobileMenu({ header, toggle, panel, desktop });
  return { header, toggle, desktop, cleanup };
}

const byId = (id: string): HTMLElement => document.getElementById(id)!;

function isOpen(header: HTMLElement, toggle: HTMLButtonElement): boolean {
  const expanded = toggle.getAttribute('aria-expanded') === 'true';
  expect(header.dataset.menuOpen).toBe(String(expanded));
  return expanded;
}

function pressEscape(target: EventTarget = document): void {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('initMobileMenu', () => {
  it('starts closed and toggles open and closed from the button', () => {
    const { header, toggle, cleanup } = render();
    expect(isOpen(header, toggle)).toBe(false);

    toggle.click();
    expect(isOpen(header, toggle)).toBe(true);

    toggle.click();
    expect(isOpen(header, toggle)).toBe(false);
    cleanup();
  });

  it('closes on Escape and returns focus to the button', () => {
    const { header, toggle, cleanup } = render();
    toggle.click();
    byId('protocol-link').focus();

    pressEscape(byId('protocol-link'));

    expect(isOpen(header, toggle)).toBe(false);
    expect(document.activeElement).toBe(toggle);
    cleanup();
  });

  it('ignores Escape while closed', () => {
    const { toggle, cleanup } = render();
    byId('outside').focus();

    pressEscape();

    expect(document.activeElement).toBe(byId('outside'));
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    cleanup();
  });

  it('closes once a link in the menu is chosen', () => {
    const { header, toggle, cleanup } = render();
    toggle.click();

    byId('protocol-link').click();

    expect(isOpen(header, toggle)).toBe(false);
    cleanup();
  });

  it('closes on a click outside the header but not inside the menu', () => {
    const { header, toggle, cleanup } = render();
    toggle.click();

    byId('nav-gap').click();
    expect(isOpen(header, toggle)).toBe(true);

    byId('outside').click();
    expect(isOpen(header, toggle)).toBe(false);
    cleanup();
  });

  it('closes when keyboard focus leaves the header', () => {
    const { header, toggle, cleanup } = render();
    toggle.click();
    byId('protocol-link').focus();

    byId('outside').focus();

    expect(isOpen(header, toggle)).toBe(false);
    cleanup();
  });

  it('stays open while focus moves within the header', () => {
    const { header, toggle, cleanup } = render();
    toggle.click();
    toggle.focus();

    byId('protocol-link').focus();

    expect(isOpen(header, toggle)).toBe(true);
    cleanup();
  });

  it('closes when the desktop layout takes over', () => {
    const { header, toggle, desktop, cleanup } = render();
    toggle.click();

    desktop.emit(true);

    expect(isOpen(header, toggle)).toBe(false);
    cleanup();
  });

  it('stops responding after cleanup', () => {
    const { toggle, desktop, cleanup } = render();

    cleanup();
    toggle.click();

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(desktop.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });
});
