import {
  COMPACT_AFTER_PX,
  activeIdAt,
  initNavTheme,
  isCompact,
  themeAt,
  type SectionBox,
} from '../../src/components/header/nav-theme';

const BOXES: readonly SectionBox[] = [
  { id: 'top', theme: 'dark', top: 0, bottom: 800 },
  { id: 'protocol', theme: 'light', top: 800, bottom: 2000 },
];

describe('themeAt', () => {
  it('returns the theme of the section crossing the probe line', () => {
    expect(themeAt(BOXES, 10)).toBe('dark');
    expect(themeAt(BOXES, 800)).toBe('light');
    expect(themeAt(BOXES, 1999)).toBe('light');
  });

  it('falls back when no section crosses the line', () => {
    expect(themeAt(BOXES, 2000)).toBe('dark');
    expect(themeAt(BOXES, 2000, 'light')).toBe('light');
  });
});

describe('activeIdAt', () => {
  it('returns the id of the section crossing the line, or null', () => {
    expect(activeIdAt(BOXES, 900)).toBe('protocol');
    expect(activeIdAt(BOXES, -1)).toBeNull();
  });
});

describe('isCompact', () => {
  it('compacts once the page has scrolled past the threshold', () => {
    expect(isCompact(0)).toBe(false);
    expect(isCompact(COMPACT_AFTER_PX)).toBe(false);
    expect(isCompact(COMPACT_AFTER_PX + 1)).toBe(true);
  });
});

// Page layout in document coordinates; rects are derived from the fake scroll position.
const PAGE = [
  { id: 'top', theme: 'dark', top: 0, height: 800 },
  { id: 'protocol', theme: 'light', top: 800, height: 1200 },
  { id: 'ecosystem', theme: 'dark', top: 2000, height: 800 },
  { id: 'about', theme: 'dark', top: 2800, height: 800 },
] as const;

function fakeWindow() {
  const events = new EventTarget();
  const frames: FrameRequestCallback[] = [];
  return {
    innerHeight: 800,
    scrollY: 0,
    addEventListener: vi.fn((type: string, listener: () => void) =>
      events.addEventListener(type, listener),
    ),
    removeEventListener: vi.fn((type: string, listener: () => void) =>
      events.removeEventListener(type, listener),
    ),
    requestAnimationFrame: vi.fn((callback: FrameRequestCallback) => frames.push(callback)),
    cancelAnimationFrame: vi.fn(),
    emit(type: string) {
      events.dispatchEvent(new Event(type));
    },
    flush() {
      frames.splice(0).forEach((callback) => callback(0));
    },
  };
}

function render() {
  document.body.innerHTML = `
    <header data-site-header>
      <a href="#protocol" data-nav-link>PROTOCOL</a>
      <a href="#ecosystem" data-nav-link>ECOSYSTEM</a>
      <a href="#about" data-nav-link>ABOUT US</a>
    </header>
    ${PAGE.map(({ id, theme }) => `<section id="${id}" data-theme="${theme}"></section>`).join('')}`;
  const win = fakeWindow();
  const sections = PAGE.map(({ id }) => document.getElementById(id)!);
  const layout = (scrollY: number): void => {
    win.scrollY = scrollY;
    PAGE.forEach(({ top, height }, index) => {
      vi.spyOn(sections[index]!, 'getBoundingClientRect').mockReturnValue({
        top: top - scrollY,
        bottom: top + height - scrollY,
      } as DOMRect);
    });
  };
  layout(0);
  const header = document.querySelector<HTMLElement>('[data-site-header]')!;
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-nav-link]'));
  const cleanup = initNavTheme({ header, sections, links, win });
  return { win, header, links, layout, cleanup };
}

const current = (links: readonly HTMLAnchorElement[]): string[] =>
  links.filter((link) => link.getAttribute('aria-current') === 'true').map((link) => link.text);

afterEach(() => {
  document.body.innerHTML = '';
});

describe('initNavTheme', () => {
  it('reflects the initial scroll position right away', () => {
    const { header, links, cleanup } = render();

    expect(header.dataset.sectionTheme).toBe('dark');
    expect(header.dataset.compact).toBe('false');
    expect(current(links)).toEqual([]);
    cleanup();
  });

  it('turns light over the protocol section, compacts and marks the protocol link', () => {
    const { win, header, links, layout, cleanup } = render();

    layout(900);
    win.emit('scroll');
    win.flush();

    expect(header.dataset.sectionTheme).toBe('light');
    expect(header.dataset.compact).toBe('true');
    expect(current(links)).toEqual(['PROTOCOL']);
    cleanup();
  });

  it('moves the current link as the reader moves on', () => {
    const { win, header, links, layout, cleanup } = render();

    layout(2100);
    win.emit('scroll');
    win.flush();

    expect(header.dataset.sectionTheme).toBe('dark');
    expect(current(links)).toEqual(['ECOSYSTEM']);
    cleanup();
  });

  it('does at most one update per animation frame', () => {
    const { win, cleanup } = render();

    win.emit('scroll');
    win.emit('scroll');
    win.emit('resize');

    expect(win.requestAnimationFrame).toHaveBeenCalledOnce();
    cleanup();
  });

  it('listens passively and cleans up, cancelling a pending frame', () => {
    const { win, cleanup } = render();
    expect(win.addEventListener).toHaveBeenCalledWith('scroll', expect.any(Function), {
      passive: true,
    });

    win.emit('scroll');
    cleanup();
    win.emit('scroll');

    expect(win.cancelAnimationFrame).toHaveBeenCalledOnce();
    expect(win.requestAnimationFrame).toHaveBeenCalledOnce();
    expect(win.removeEventListener).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(win.removeEventListener).toHaveBeenCalledWith('resize', expect.any(Function));
  });
});
