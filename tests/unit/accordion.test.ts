import { initAccordion } from '../../src/components/guarantees/accordion';

function row(id: string, open: boolean): string {
  return `
    <div data-accordion-item>
      <h3>
        <button id="${id}-trigger" type="button" aria-expanded="${open}"
          aria-controls="${id}-panel" data-accordion-trigger>${id}</button>
      </h3>
      <div id="${id}-panel" role="region" aria-labelledby="${id}-trigger"
        data-accordion-panel ${open ? '' : 'hidden="until-found"'}>detail ${id}</div>
    </div>`;
}

function render(openStates: readonly boolean[] = [true, false, false]): HTMLElement {
  document.body.innerHTML = `<div data-accordion>${openStates
    .map((open, index) => row(`r${index + 1}`, open))
    .join('')}</div>`;
  return document.querySelector<HTMLElement>('[data-accordion]')!;
}

const trigger = (n: number): HTMLButtonElement => document.querySelector(`#r${n}-trigger`)!;
const panel = (n: number): HTMLElement => document.querySelector(`#r${n}-panel`)!;
const item = (n: number): HTMLElement => trigger(n).closest('[data-accordion-item]')!;

function isOpen(n: number): boolean {
  return (
    trigger(n).getAttribute('aria-expanded') === 'true' &&
    !panel(n).hasAttribute('hidden') &&
    item(n).dataset.state === 'open'
  );
}

function isClosed(n: number): boolean {
  return (
    trigger(n).getAttribute('aria-expanded') === 'false' &&
    panel(n).getAttribute('hidden') === 'until-found' &&
    item(n).dataset.state === 'closed'
  );
}

function press(n: number, key: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  trigger(n).dispatchEvent(event);
  return event;
}

let cleanup: (() => void) | undefined;

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  document.body.innerHTML = '';
});

describe('initAccordion', () => {
  it('syncs panel visibility and item state with the rendered aria-expanded values', () => {
    cleanup = initAccordion(render());
    expect(isOpen(1)).toBe(true);
    expect(isClosed(2)).toBe(true);
    expect(isClosed(3)).toBe(true);
  });

  it('opens a closed row and closes the others', () => {
    cleanup = initAccordion(render());

    trigger(2).click();

    expect(isClosed(1)).toBe(true);
    expect(isOpen(2)).toBe(true);
    expect(isClosed(3)).toBe(true);
  });

  it('closes an open row when its trigger is activated again', () => {
    cleanup = initAccordion(render());

    trigger(1).click();

    expect(isClosed(1)).toBe(true);
    expect(isClosed(2)).toBe(true);
  });

  it('keeps at most one row open when the markup starts with several open', () => {
    cleanup = initAccordion(render([true, true, false]));
    expect(isOpen(1)).toBe(true);
    expect(isClosed(2)).toBe(true);
  });

  it('moves focus between triggers with the arrow, Home and End keys', () => {
    cleanup = initAccordion(render());
    trigger(1).focus();

    expect(press(1, 'ArrowDown').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(trigger(2));
    press(2, 'ArrowDown');
    press(3, 'ArrowDown');
    expect(document.activeElement).toBe(trigger(1));
    press(1, 'ArrowUp');
    expect(document.activeElement).toBe(trigger(3));
    press(3, 'Home');
    expect(document.activeElement).toBe(trigger(1));
    press(1, 'End');
    expect(document.activeElement).toBe(trigger(3));
  });

  it('ignores unrelated keys', () => {
    cleanup = initAccordion(render());
    trigger(1).focus();

    expect(press(1, 'a').defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(trigger(1));
  });

  it('opens the row whose hidden panel matches find-in-page', () => {
    cleanup = initAccordion(render());

    panel(3).dispatchEvent(new Event('beforematch'));

    expect(isOpen(3)).toBe(true);
    expect(isClosed(1)).toBe(true);
  });

  it('stops responding after cleanup', () => {
    initAccordion(render())();

    trigger(2).click();

    expect(trigger(2).getAttribute('aria-expanded')).toBe('false');
  });
});
