import {
  REVEAL_VARIANTS,
  initHeroExit,
  initReveals,
  isBelowFold,
  variantOf,
  type HeroExitDeps,
  type RevealDeps,
} from '../../src/lib/motion/reveals';

interface FakeSplit {
  lines: Element[];
  revert: ReturnType<typeof vi.fn>;
}

function fakeDeps(viewportHeight = 800) {
  const splits: FakeSplit[] = [];
  const gsap = { set: vi.fn(), to: vi.fn(), from: vi.fn() };
  const ScrollTrigger = {
    batch: vi.fn((targets: Element[], _vars: unknown) => targets.map(() => ({ kill: vi.fn() }))),
    create: vi.fn((_vars: unknown) => ({ kill: vi.fn() })),
  };
  const SplitText = {
    create: vi.fn((target: Element, vars: { onSplit: (split: FakeSplit) => unknown }) => {
      const split: FakeSplit = { lines: [target.cloneNode(true) as Element], revert: vi.fn() };
      splits.push(split);
      vars.onSplit(split);
      return split;
    }),
  };
  const deps = { gsap, ScrollTrigger, SplitText, viewportHeight };
  return { ...deps, splits, deps: deps as unknown as RevealDeps & HeroExitDeps };
}

/** Elements report their top edge from data-top, standing in for real layout. */
function stubLayout(): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return { top: Number(this.dataset.top ?? 0) } as DOMRect;
  });
}

const byId = (id: string): HTMLElement => document.getElementById(id)!;

function batchVars(fake: ReturnType<typeof fakeDeps>, call = 0) {
  return fake.ScrollTrigger.batch.mock.calls[call]?.[1] as {
    start: string;
    once: boolean;
    onEnter: (batch: Element[]) => void;
  };
}

beforeEach(stubLayout);

afterEach(() => {
  document.body.innerHTML = '';
});

describe('isBelowFold / variantOf', () => {
  it('treats an element starting at or below the viewport bottom as below the fold', () => {
    document.body.innerHTML = '<p id="edge" data-top="800"></p><p id="inside" data-top="799"></p>';
    expect(isBelowFold(byId('edge'), 800)).toBe(true);
    expect(isBelowFold(byId('inside'), 800)).toBe(false);
  });

  it('reads the variant from data-reveal, defaulting to rise', () => {
    document.body.innerHTML =
      '<p id="a" data-reveal></p><p id="b" data-reveal="wipe"></p><p id="c" data-reveal="nope"></p>';
    expect([variantOf(byId('a')), variantOf(byId('b')), variantOf(byId('c'))]).toEqual([
      'rise',
      'wipe',
      'rise',
    ]);
  });
});

describe('initReveals', () => {
  function render(): void {
    document.body.innerHTML = `
      <p id="visible" data-reveal data-top="100"></p>
      <p id="below" data-reveal data-top="900"></p>
      <li id="strip" data-reveal="wipe" data-top="1200"></li>
      <span id="rule" data-reveal="rule" data-top="1250"></span>
      <p id="unknown" data-reveal="bogus" data-top="1300"></p>
      <h2 id="h-visible" data-split data-top="200">Visible heading</h2>
      <h2 id="h-below" data-split data-top="1500">Heading below</h2>`;
  }

  it('hides only blocks that start below the fold, grouped by variant', () => {
    render();
    const fake = fakeDeps();

    initReveals(document, fake.deps);

    expect(fake.gsap.set).toHaveBeenCalledTimes(3);
    expect(fake.gsap.set).toHaveBeenCalledWith(
      [byId('below'), byId('unknown')],
      REVEAL_VARIANTS.rise.from,
    );
    expect(fake.gsap.set).toHaveBeenCalledWith([byId('strip')], REVEAL_VARIANTS.wipe.from);
    expect(fake.gsap.set).toHaveBeenCalledWith([byId('rule')], REVEAL_VARIANTS.rule.from);
  });

  it('reveals each batch once it scrolls into view, then clears the inline styles', () => {
    render();
    const fake = fakeDeps();
    initReveals(document, fake.deps);

    const vars = batchVars(fake);
    vars.onEnter([byId('below')]);

    expect(vars).toMatchObject({ start: 'top 88%', once: true });
    expect(fake.gsap.to).toHaveBeenCalledWith(
      [byId('below')],
      expect.objectContaining({ opacity: 1, y: 0, clearProps: 'opacity,transform' }),
    );
  });

  it('splits headings below the fold into masked lines that rise into view', () => {
    render();
    const fake = fakeDeps();

    initReveals(document, fake.deps);

    expect(fake.SplitText.create).toHaveBeenCalledOnce();
    expect(fake.SplitText.create).toHaveBeenCalledWith(
      byId('h-below'),
      expect.objectContaining({ type: 'lines', mask: 'lines', autoSplit: true }),
    );
    expect(fake.gsap.from).toHaveBeenCalledWith(
      fake.splits[0]?.lines,
      expect.objectContaining({
        yPercent: 110,
        scrollTrigger: expect.objectContaining({ trigger: byId('h-below'), once: true }),
      }),
    );
  });

  it('leaves the page alone when everything is already in view', () => {
    document.body.innerHTML =
      '<p data-reveal data-top="10"></p><h2 data-split data-top="20">A</h2>';
    const fake = fakeDeps();

    initReveals(document, fake.deps);

    expect(fake.gsap.set).not.toHaveBeenCalled();
    expect(fake.ScrollTrigger.batch).not.toHaveBeenCalled();
    expect(fake.SplitText.create).not.toHaveBeenCalled();
  });

  it('kills its triggers and reverts its splits on cleanup', () => {
    render();
    const fake = fakeDeps();
    const cleanup = initReveals(document, fake.deps);

    cleanup();

    const triggers = fake.ScrollTrigger.batch.mock.results.flatMap(
      (result) => result.value as { kill: ReturnType<typeof vi.fn> }[],
    );
    expect(triggers).toHaveLength(4);
    triggers.forEach((trigger) => expect(trigger.kill).toHaveBeenCalledOnce());
    expect(fake.splits[0]?.revert).toHaveBeenCalledOnce();
  });
});

describe('initHeroExit', () => {
  function render(withParts = true): HTMLElement {
    document.body.innerHTML = withParts
      ? `<section id="hero">
           <h1 data-hero-heading>THE PAYMENT GATE FOR AI AGENTS.</h1>
           <p id="cue" data-hero-fade>SCROLL</p><p id="desc" data-hero-fade>Descriptor</p>
         </section>`
      : '<section id="hero"></section>';
    return byId('hero');
  }

  it('scrubs the heading lines and lower anchors away as the hero scrolls out', () => {
    const hero = render();
    const fake = fakeDeps();

    initHeroExit(hero, fake.deps, vi.fn());

    expect(fake.SplitText.create).toHaveBeenCalledWith(
      hero.querySelector('h1'),
      expect.objectContaining({ type: 'lines', autoSplit: true }),
    );
    expect(fake.gsap.to).toHaveBeenCalledWith(
      fake.splits[0]?.lines,
      expect.objectContaining({
        scrollTrigger: expect.objectContaining({ trigger: hero, scrub: true }),
      }),
    );
    expect(fake.gsap.to).toHaveBeenCalledWith(
      [byId('cue'), byId('desc')],
      expect.objectContaining({
        opacity: 0,
        scrollTrigger: expect.objectContaining({ scrub: true }),
      }),
    );
  });

  it('reports scroll progress for the WebGL scene', () => {
    const hero = render();
    const fake = fakeDeps();
    const onProgress = vi.fn();

    initHeroExit(hero, fake.deps, onProgress);
    const vars = fake.ScrollTrigger.create.mock.calls[0]?.[0] as {
      trigger: Element;
      onUpdate: (self: { progress: number }) => void;
    };
    vars.onUpdate({ progress: 0.4 });

    expect(vars.trigger).toBe(hero);
    expect(onProgress).toHaveBeenCalledWith(0.4);
  });

  it('copes with a hero that has no heading or anchors and cleans up', () => {
    const hero = render(false);
    const fake = fakeDeps();

    const cleanup = initHeroExit(hero, fake.deps, vi.fn());
    cleanup();

    expect(fake.SplitText.create).not.toHaveBeenCalled();
    expect(fake.gsap.to).not.toHaveBeenCalled();
    const progressTrigger = fake.ScrollTrigger.create.mock.results[0]?.value as {
      kill: ReturnType<typeof vi.fn>;
    };
    expect(progressTrigger.kill).toHaveBeenCalledOnce();
  });

  it('reverts the heading split on cleanup', () => {
    const hero = render();
    const fake = fakeDeps();

    initHeroExit(hero, fake.deps, vi.fn())();

    expect(fake.splits[0]?.revert).toHaveBeenCalledOnce();
  });
});
