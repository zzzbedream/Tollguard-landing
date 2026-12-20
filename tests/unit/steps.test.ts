import { counterText, initSteps, type StepsDeps } from '../../src/lib/motion/steps';

interface TriggerVars {
  trigger: Element;
  start: string;
  end: string;
  onToggle?: (self: { isActive: boolean }) => void;
  onUpdate?: (self: { progress: number }) => void;
}

function fakeDeps() {
  const triggers: { vars: TriggerVars; kill: ReturnType<typeof vi.fn> }[] = [];
  const ScrollTrigger = {
    create: vi.fn((vars: TriggerVars) => {
      const trigger = { vars, kill: vi.fn() };
      triggers.push(trigger);
      return trigger;
    }),
  };
  return { triggers, deps: { ScrollTrigger } as unknown as StepsDeps };
}

function render(): HTMLElement {
  document.body.innerHTML = `
    <section id="root">
      <p data-step-counter>01 / 03</p>
      <ol data-steps-list>
        <li data-step>One</li>
        <li data-step>Two</li>
        <li data-step>Three</li>
      </ol>
    </section>`;
  return document.getElementById('root')!;
}

const steps = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-step]'));
const counter = (): string => document.querySelector('[data-step-counter]')!.textContent ?? '';
const activeFlags = (): (string | undefined)[] => steps().map((step) => step.dataset.active);

afterEach(() => {
  document.body.innerHTML = '';
});

describe('counterText', () => {
  it('formats the active step as two-digit "current / total"', () => {
    expect(counterText(0, 4)).toBe('01 / 04');
    expect(counterText(3, 4)).toBe('04 / 04');
    expect(counterText(9, 12)).toBe('10 / 12');
  });
});

describe('initSteps', () => {
  it('marks the section as enhanced and starts on the first step', () => {
    const root = render();

    initSteps(root, fakeDeps().deps, vi.fn());

    expect(root.dataset.steps).toBe('enhanced');
    expect(activeFlags()).toEqual(['true', 'false', 'false']);
    expect(counter()).toBe('01 / 03');
  });

  it('activates the step that reaches the middle of the viewport and keeps earlier ones seen', () => {
    const root = render();
    const fake = fakeDeps();
    initSteps(root, fake.deps, vi.fn());

    fake.triggers[2]?.vars.onToggle?.({ isActive: true });

    expect(activeFlags()).toEqual(['false', 'false', 'true']);
    expect(steps().map((step) => step.dataset.seen)).toEqual(['true', 'true', 'true']);
    expect(counter()).toBe('03 / 03');
    expect(fake.triggers[2]?.vars.trigger).toBe(steps()[2]);
  });

  it('ignores a step leaving the middle of the viewport', () => {
    const root = render();
    const fake = fakeDeps();
    initSteps(root, fake.deps, vi.fn());

    fake.triggers[1]?.vars.onToggle?.({ isActive: true });
    fake.triggers[1]?.vars.onToggle?.({ isActive: false });

    expect(activeFlags()).toEqual(['false', 'true', 'false']);
  });

  it('reports the scroll progress through the list', () => {
    const root = render();
    const fake = fakeDeps();
    const onProgress = vi.fn();
    initSteps(root, fake.deps, onProgress);

    const progressTrigger = fake.triggers.find((trigger) => trigger.vars.onUpdate);
    progressTrigger?.vars.onUpdate?.({ progress: 0.5 });

    expect(progressTrigger?.vars.trigger).toBe(document.querySelector('[data-steps-list]'));
    expect(onProgress).toHaveBeenCalledWith(0.5);
  });

  it('removes every trigger and state on cleanup', () => {
    const root = render();
    const fake = fakeDeps();
    const cleanup = initSteps(root, fake.deps, vi.fn());
    fake.triggers[1]?.vars.onToggle?.({ isActive: true });

    cleanup();

    expect(fake.triggers.every((trigger) => trigger.kill.mock.calls.length === 1)).toBe(true);
    expect(root.dataset.steps).toBeUndefined();
    expect(activeFlags()).toEqual([undefined, undefined, undefined]);
    expect(counter()).toBe('01 / 03');
  });

  it('does nothing without steps', () => {
    document.body.innerHTML = '<section id="root"></section>';
    const fake = fakeDeps();

    const cleanup = initSteps(document.getElementById('root')!, fake.deps, vi.fn());
    cleanup();

    expect(fake.triggers).toHaveLength(0);
    expect(document.getElementById('root')!.dataset.steps).toBeUndefined();
  });
});
