/**
 * Scrollytelling for "How it works": the step crossing the middle of the viewport becomes
 * active (data-active), every step up to it is marked seen (data-seen, CSS reveals its
 * transcript), an aria-hidden counter shows "02 / 04", and the scroll progress through the list
 * drives the 3D stage. CSS styles the active step and hides unreached transcripts only once
 * data-steps="enhanced" is set, so without this module every step is shown in full.
 *
 * ScrollTrigger is injected so the wiring can be unit tested.
 */
import type { Killable } from './reveals';

interface ToggleVars {
  readonly trigger: Element;
  readonly start: string;
  readonly end: string;
  readonly onToggle: (self: { readonly isActive: boolean }) => void;
}

interface ProgressVars {
  readonly trigger: Element;
  readonly start: string;
  readonly end: string;
  readonly onUpdate: (self: { readonly progress: number }) => void;
}

export interface StepsDeps {
  readonly ScrollTrigger: { create(vars: ToggleVars | ProgressVars): Killable };
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** "02 / 04" for the second of four steps (index is zero-based). */
export function counterText(index: number, total: number): string {
  return `${pad(index + 1)} / ${pad(total)}`;
}

export function initSteps(
  root: HTMLElement,
  deps: StepsDeps,
  onProgress: (progress: number) => void,
): () => void {
  const steps = Array.from(root.querySelectorAll<HTMLElement>('[data-step]'));
  if (steps.length === 0) return () => {};
  const list = root.querySelector('[data-steps-list]') ?? root;
  const counter = root.querySelector<HTMLElement>('[data-step-counter]');
  const initialCounter = counter?.textContent ?? '';

  const activate = (index: number): void => {
    steps.forEach((step, position) => {
      step.dataset.active = String(position === index);
      if (position <= index) step.dataset.seen = 'true';
    });
    if (counter) counter.textContent = counterText(index, steps.length);
  };

  root.dataset.steps = 'enhanced';
  activate(0);

  const triggers = steps.map((step, index) =>
    deps.ScrollTrigger.create({
      trigger: step,
      start: 'top 55%',
      end: 'bottom 45%',
      onToggle: ({ isActive }) => {
        if (isActive) activate(index);
      },
    }),
  );
  triggers.push(
    deps.ScrollTrigger.create({
      trigger: list,
      start: 'top center',
      end: 'bottom center',
      onUpdate: ({ progress }) => onProgress(progress),
    }),
  );

  return () => {
    triggers.forEach((trigger) => trigger.kill());
    delete root.dataset.steps;
    steps.forEach((step) => {
      delete step.dataset.active;
      delete step.dataset.seen;
    });
    if (counter) counter.textContent = initialCounter;
  };
}
