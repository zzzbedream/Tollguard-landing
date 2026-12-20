import { galleryDistance, initGallery, type GalleryDeps } from '../../src/lib/motion/gallery';

interface TweenVars {
  x: () => number;
  ease: string;
  scrollTrigger: {
    trigger: Element;
    start: string;
    end: () => string;
    scrub: boolean;
    invalidateOnRefresh: boolean;
  };
}

function fakeDeps() {
  const tween = { kill: vi.fn() };
  const listeners = new Set<() => void>();
  const gsap = { to: vi.fn((_target: Element, _vars: TweenVars) => tween) };
  const ScrollTrigger = {
    addEventListener: vi.fn((_type: string, callback: () => void) => listeners.add(callback)),
    removeEventListener: vi.fn((_type: string, callback: () => void) => listeners.delete(callback)),
    refresh: vi.fn(() => listeners.forEach((callback) => callback())),
  };
  return {
    gsap,
    ScrollTrigger,
    tween,
    listeners,
    deps: { gsap, ScrollTrigger } as unknown as GalleryDeps,
  };
}

function render(trackWidth: number, viewportWidth: number): HTMLElement {
  document.body.innerHTML = `
    <div id="gallery" data-gallery>
      <div id="viewport" data-gallery-viewport><ol id="track" data-gallery-track></ol></div>
    </div>`;
  Object.defineProperty(document.getElementById('track'), 'scrollWidth', {
    configurable: true,
    get: () => trackWidth,
  });
  Object.defineProperty(document.getElementById('viewport'), 'clientWidth', {
    configurable: true,
    get: () => viewportWidth,
  });
  return document.getElementById('gallery')!;
}

const tweenVars = (fake: ReturnType<typeof fakeDeps>): TweenVars =>
  fake.gsap.to.mock.calls[0]![1] as TweenVars;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('galleryDistance', () => {
  it('is how far the track overflows its viewport, never negative', () => {
    expect(galleryDistance(3000, 1200)).toBe(1800);
    expect(galleryDistance(900, 1200)).toBe(0);
  });
});

describe('initGallery', () => {
  it('switches to the pinned layout and scrubs the track sideways over its overflow', () => {
    const gallery = render(3000, 1200);
    const fake = fakeDeps();

    initGallery(gallery, fake.deps);
    const vars = tweenVars(fake);

    expect(gallery.dataset.galleryMode).toBe('pinned');
    expect(gallery.style.getPropertyValue('--gallery-distance')).toBe('1800px');
    expect(fake.gsap.to.mock.calls[0]![0]).toBe(document.getElementById('track'));
    expect(vars.x()).toBe(-1800);
    expect(vars.ease).toBe('none');
    expect(vars.scrollTrigger).toMatchObject({
      trigger: gallery,
      start: 'top top',
      scrub: true,
      invalidateOnRefresh: true,
    });
    expect(vars.scrollTrigger.end()).toBe('+=1800');
  });

  it('measures again whenever ScrollTrigger refreshes, e.g. after a resize', () => {
    const gallery = render(3000, 1200);
    const fake = fakeDeps();
    initGallery(gallery, fake.deps);

    Object.defineProperty(document.getElementById('viewport'), 'clientWidth', {
      configurable: true,
      get: () => 1000,
    });
    fake.ScrollTrigger.refresh();

    expect(gallery.style.getPropertyValue('--gallery-distance')).toBe('2000px');
    expect(tweenVars(fake).x()).toBe(-2000);
  });

  it('undoes the layout, the tween and the listener on cleanup', () => {
    const gallery = render(3000, 1200);
    const fake = fakeDeps();

    const cleanup = initGallery(gallery, fake.deps);
    cleanup();

    expect(fake.tween.kill).toHaveBeenCalledOnce();
    expect(fake.listeners.size).toBe(0);
    expect(gallery.dataset.galleryMode).toBeUndefined();
    expect(gallery.hasAttribute('data-gallery')).toBe(true);
    expect(gallery.style.getPropertyValue('--gallery-distance')).toBe('');
  });

  it('does nothing when the track or its viewport is missing', () => {
    document.body.innerHTML = '<div id="gallery" data-gallery></div>';
    const gallery = document.getElementById('gallery')!;
    const fake = fakeDeps();

    initGallery(gallery, fake.deps)();

    expect(fake.gsap.to).not.toHaveBeenCalled();
    expect(gallery.dataset.galleryMode).toBeUndefined();
  });
});
