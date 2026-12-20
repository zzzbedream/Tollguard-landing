import {
  DIM_OPACITY,
  initWordScrub,
  type WordScrubDeps,
  type WordSplit,
} from '../../src/lib/motion/word-scrub';

function fakeDeps(viewportHeight = 800) {
  const splits: { words: Element[]; revert: ReturnType<typeof vi.fn> }[] = [];
  const gsap = { fromTo: vi.fn() };
  const SplitText = {
    create: vi.fn((target: Element, vars: { onSplit: (split: WordSplit) => unknown }) => {
      const split = { words: Array.from(target.querySelectorAll('i')), revert: vi.fn() };
      splits.push(split);
      vars.onSplit(split);
      return split;
    }),
  };
  return {
    gsap,
    SplitText,
    splits,
    deps: { gsap, SplitText, viewportHeight } as unknown as WordScrubDeps,
  };
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return { top: Number(this.dataset.top ?? 0) } as DOMRect;
  });
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('initWordScrub', () => {
  function render(top: number): HTMLElement {
    document.body.innerHTML = `<h2 id="statement" data-scrub-words data-top="${top}"><i>Agents</i> <i>pay.</i></h2>`;
    return document.getElementById('statement')!;
  }

  it('splits a below-the-fold statement into words lit up one by one with the scroll', () => {
    const statement = render(1000);
    const fake = fakeDeps();

    initWordScrub(document, fake.deps);

    expect(fake.SplitText.create).toHaveBeenCalledWith(
      statement,
      expect.objectContaining({ type: 'words', autoSplit: true }),
    );
    const [words, from, to] = fake.gsap.fromTo.mock.calls[0] as [
      Element[],
      Record<string, unknown>,
      { scrollTrigger: Record<string, unknown> } & Record<string, unknown>,
    ];
    expect(words).toHaveLength(2);
    expect(from).toEqual({ opacity: DIM_OPACITY });
    expect(to).toMatchObject({ opacity: 1, ease: 'none' });
    expect(to.scrollTrigger).toMatchObject({ trigger: statement, scrub: true });
  });

  it('never dims a statement that is visible on first paint', () => {
    render(100);
    const fake = fakeDeps();

    initWordScrub(document, fake.deps);

    expect(fake.SplitText.create).not.toHaveBeenCalled();
  });

  it('restores the original markup on cleanup', () => {
    render(1000);
    const fake = fakeDeps();

    const cleanup = initWordScrub(document, fake.deps);
    cleanup();

    expect(fake.splits[0]?.revert).toHaveBeenCalledOnce();
  });
});

type Rgb = readonly [number, number, number];

function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** WCAG 2.x relative luminance of an sRGB colour. */
function luminance(color: Rgb): number {
  const linear = (channel: number): number => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = color;
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

/** What `opacity` paints: the text colour mixed into the background. */
function mix(foreground: Rgb, background: Rgb, opacity: number): Rgb {
  const [fr, fg, fb] = foreground;
  const [br, bg, bb] = background;
  return [br + opacity * (fr - br), bg + opacity * (fg - bg), bb + opacity * (fb - bb)];
}

describe('DIM_OPACITY', () => {
  it('keeps the dimmed words readable: white on the base background stays at 4.5:1 or more', () => {
    const base = hexToRgb('#0e0f11');
    const dimmed = mix(hexToRgb('#ffffff'), base, DIM_OPACITY);

    expect(contrastRatio(dimmed, base)).toBeGreaterThanOrEqual(4.5);
  });
});
