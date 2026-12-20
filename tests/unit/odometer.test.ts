import {
  STRIP_LENGTH,
  cellOffset,
  initOdometers,
  odometerCells,
  type OdometerDeps,
} from '../../src/lib/motion/odometer';

function fakeDeps(viewportHeight = 800) {
  const gsap = { set: vi.fn(), to: vi.fn() };
  const triggers: { kill: ReturnType<typeof vi.fn> }[] = [];
  const ScrollTrigger = {
    create: vi.fn((_vars: unknown) => {
      const trigger = { kill: vi.fn() };
      triggers.push(trigger);
      return trigger;
    }),
  };
  return {
    gsap,
    ScrollTrigger,
    triggers,
    deps: { gsap, ScrollTrigger, viewportHeight } as unknown as OdometerDeps,
  };
}

/** Elements report their top edge from data-top, standing in for real layout. */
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

describe('odometerCells', () => {
  it('turns every digit into a rolling cell and keeps other characters as glyphs', () => {
    expect(odometerCells('402')).toEqual([
      { kind: 'digit', digit: 4 },
      { kind: 'digit', digit: 0 },
      { kind: 'digit', digit: 2 },
    ]);
    expect(odometerCells('1:1')).toEqual([
      { kind: 'digit', digit: 1 },
      { kind: 'glyph', char: ':' },
      { kind: 'digit', digit: 1 },
    ]);
  });
});

describe('cellOffset', () => {
  it('returns the yPercent that brings a strip cell into view', () => {
    expect(STRIP_LENGTH).toBe(20);
    expect(cellOffset(0)).toBe(-0);
    expect(cellOffset(10)).toBe(-50);
    expect(cellOffset(12)).toBe(-60);
  });
});

describe('initOdometers', () => {
  function render(top: number): void {
    document.body.innerHTML = `
      <p id="figure" data-odometer data-top="${top}">
        <span data-odometer-strip data-digit="4"></span>
        <span data-odometer-strip data-digit="0"></span>
      </p>`;
  }

  const strips = (): Element[] => Array.from(document.querySelectorAll('[data-odometer-strip]'));

  it('parks below-the-fold strips on zero and rolls each a full turn to its digit on enter', () => {
    render(1200);
    const fake = fakeDeps();

    initOdometers(document, fake.deps);
    const vars = fake.ScrollTrigger.create.mock.calls[0]?.[0] as {
      trigger: Element;
      start: string;
      once: boolean;
      onEnter: () => void;
    };
    vars.onEnter();

    // y: 0 too: GSAP reads the CSS parking transform as a pixel offset that yPercent would add to.
    expect(fake.gsap.set).toHaveBeenCalledWith(strips(), { y: 0, yPercent: 0 });
    expect(vars.trigger).toBe(document.getElementById('figure'));
    expect(vars.once).toBe(true);
    expect(fake.gsap.to).toHaveBeenNthCalledWith(
      1,
      strips()[0],
      expect.objectContaining({ yPercent: cellOffset(14), clearProps: 'transform' }),
    );
    expect(fake.gsap.to).toHaveBeenNthCalledWith(
      2,
      strips()[1],
      expect.objectContaining({ yPercent: cellOffset(10), clearProps: 'transform' }),
    );
  });

  it('leaves figures that are already on screen showing their final value', () => {
    render(200);
    const fake = fakeDeps();

    initOdometers(document, fake.deps);

    expect(fake.gsap.set).not.toHaveBeenCalled();
    expect(fake.ScrollTrigger.create).not.toHaveBeenCalled();
  });

  it('kills its triggers and restores the static digits on cleanup', () => {
    render(1200);
    const fake = fakeDeps();

    const cleanup = initOdometers(document, fake.deps);
    cleanup();

    expect(fake.triggers[0]?.kill).toHaveBeenCalledOnce();
    expect(fake.gsap.set).toHaveBeenLastCalledWith(strips(), { clearProps: 'transform' });
  });
});
