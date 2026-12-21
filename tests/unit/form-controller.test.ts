import { initContactForm } from '../../src/lib/contact/form-controller';
import { INQUIRY_MESSAGES, type SubmitResult } from '../../src/lib/contact/submit-inquiry';

const ENDPOINT = 'https://api.web3forms.com/submit';
const ACCESS_KEY = '00000000-0000-4000-8000-000000000000';

function field(name: string, dataField: string, tag: 'input' | 'textarea' = 'input'): string {
  const control =
    tag === 'textarea'
      ? `<textarea id="c-${dataField}" name="${name}" data-field="${dataField}"></textarea>`
      : `<input id="c-${dataField}" name="${name}" data-field="${dataField}" />`;
  return `
    <div>
      <label for="c-${dataField}">${dataField}</label>
      ${control}
      <p id="c-${dataField}-error" data-error-for="${dataField}" hidden>
        <span aria-hidden="true">✕</span> <span data-error-text></span>
      </p>
    </div>`;
}

function renderForm(action: string | null = ENDPOINT): HTMLFormElement {
  document.body.innerHTML = `
    <div>
      <form data-contact-form ${action ? `action="${action}"` : ''} method="POST">
        ${action ? `<input type="hidden" name="access_key" value="${ACCESS_KEY}" />` : ''}
        ${field('name', 'name')}
        ${field('email', 'email')}
        ${field('project', 'project')}
        ${field('message', 'question', 'textarea')}
        <input name="botcheck" data-honeypot />
        <p data-form-alert role="alert"></p>
        <button type="submit" data-submit><span data-submit-label>SEND INQUIRY</span></button>
      </form>
      <p data-form-status role="status"></p>
      <div data-contact-success tabindex="-1" hidden>
        <p>200 · INQUIRY RECEIVED</p>
        <p data-success-detail></p>
      </div>
    </div>`;
  return document.querySelector<HTMLFormElement>('[data-contact-form]')!;
}

function control(name: string): HTMLInputElement | HTMLTextAreaElement {
  return document.querySelector(`[data-field="${name}"]`)!;
}

function errorOf(name: string): HTMLElement {
  return document.querySelector(`[data-error-for="${name}"]`)!;
}

function type(name: string, value: string): void {
  const el = control(name);
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function blur(name: string): void {
  control(name).dispatchEvent(new FocusEvent('blur'));
  control(name).dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
}

function fillValid(): void {
  type('name', 'Ada Lovelace');
  type('email', 'ada@company.com');
  type('project', 'Weather API');
  type('question', 'How do I gate one endpoint with x402?');
}

function submit(form: HTMLFormElement): void {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

let cleanup: (() => void) | undefined;

beforeEach(() => {
  cleanup = undefined;
});

afterEach(() => {
  cleanup?.();
  document.body.innerHTML = '';
});

describe('initContactForm', () => {
  it('takes over validation from the browser', () => {
    const form = renderForm();
    cleanup = initContactForm(form, { submit: vi.fn() });
    expect(form.noValidate).toBe(true);
  });

  it('shows an inline error when an invalid field loses focus', () => {
    const form = renderForm();
    cleanup = initContactForm(form, { submit: vi.fn() });

    type('email', 'ada@');
    blur('email');

    const input = control('email');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('c-email-error');
    expect(errorOf('email').hidden).toBe(false);
    expect(errorOf('email').textContent).toContain('Enter an email address like you@company.com.');
  });

  // Leaving a field moves focus on, so the error next to it would go unheard without this.
  it('announces a field error through the status region when the field loses focus', () => {
    const form = renderForm();
    cleanup = initContactForm(form, { submit: vi.fn() });

    type('email', 'ada@');
    blur('email');

    expect(document.querySelector('[data-form-status]')!.textContent).toBe(
      'Enter an email address like you@company.com.',
    );
  });

  it('clears that announcement once the field is valid when it loses focus again', () => {
    const form = renderForm();
    cleanup = initContactForm(form, { submit: vi.fn() });
    type('email', 'ada@');
    blur('email');

    type('email', 'ada@company.com');
    blur('email');

    expect(document.querySelector('[data-form-status]')!.textContent).toBe('');
  });

  it('clears that announcement as soon as typing fixes the field', () => {
    const form = renderForm();
    cleanup = initContactForm(form, { submit: vi.fn() });
    type('email', 'ada@');
    blur('email');

    type('email', 'ada@company.com');

    expect(document.querySelector('[data-form-status]')!.textContent).toBe('');
  });

  it('does not flag an empty optional field on blur', () => {
    const form = renderForm();
    cleanup = initContactForm(form, { submit: vi.fn() });

    blur('project');

    expect(control('project').hasAttribute('aria-invalid')).toBe(false);
    expect(errorOf('project').hidden).toBe(true);
  });

  it('does not show errors while typing in a field that has none yet', () => {
    const form = renderForm();
    cleanup = initContactForm(form, { submit: vi.fn() });

    type('name', 'A');

    expect(errorOf('name').hidden).toBe(true);
  });

  it('clears an error as soon as the value becomes valid', () => {
    const form = renderForm();
    cleanup = initContactForm(form, { submit: vi.fn() });
    type('name', 'A');
    blur('name');
    expect(errorOf('name').hidden).toBe(false);

    type('name', 'Ada');

    expect(errorOf('name').hidden).toBe(true);
    expect(control('name').hasAttribute('aria-invalid')).toBe(false);
    expect(control('name').hasAttribute('aria-describedby')).toBe(false);
  });

  it('blocks an invalid submit, shows every error and focuses the first invalid field', () => {
    const form = renderForm();
    const submitFn = vi.fn();
    cleanup = initContactForm(form, { submit: submitFn });
    type('email', 'ada@company.com');

    submit(form);

    expect(submitFn).not.toHaveBeenCalled();
    expect(errorOf('name').hidden).toBe(false);
    expect(errorOf('email').hidden).toBe(true);
    expect(errorOf('question').hidden).toBe(false);
    expect(document.activeElement).toBe(control('name'));
  });

  it('sends the trimmed inquiry to the form endpoint and shows a pending state', async () => {
    const form = renderForm();
    let resolveSubmit: (result: SubmitResult) => void = () => undefined;
    const submitFn = vi.fn(
      () =>
        new Promise<SubmitResult>((resolve) => {
          resolveSubmit = resolve;
        }),
    );
    cleanup = initContactForm(form, { submit: submitFn });
    fillValid();
    type('name', '  Ada Lovelace  ');

    submit(form);

    expect(submitFn).toHaveBeenCalledWith(
      ENDPOINT,
      {
        name: 'Ada Lovelace',
        email: 'ada@company.com',
        project: 'Weather API',
        question: 'How do I gate one endpoint with x402?',
      },
      ACCESS_KEY,
    );
    const button = document.querySelector('[data-submit]')!;
    expect(form.getAttribute('aria-busy')).toBe('true');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.querySelector('[data-submit-label]')!.textContent).toBe('SENDING…');
    expect(document.querySelector('[data-form-status]')!.textContent).toBe('Sending your inquiry…');

    submit(form);
    expect(submitFn).toHaveBeenCalledTimes(1);

    resolveSubmit({ ok: true });
    await flush();
  });

  it('replaces the form with a focused confirmation on success, rendering input as text', async () => {
    const form = renderForm();
    cleanup = initContactForm(form, { submit: vi.fn().mockResolvedValue({ ok: true }) });
    fillValid();
    type('name', '<b>Ada</b>');

    submit(form);
    await flush();

    const success = document.querySelector<HTMLElement>('[data-contact-success]')!;
    const detail = document.querySelector('[data-success-detail]')!;
    expect(form.hidden).toBe(true);
    expect(success.hidden).toBe(false);
    expect(document.activeElement).toBe(success);
    expect(detail.textContent).toBe('Thanks, <b>Ada</b>. We’ll reply to ada@company.com.');
    expect(detail.querySelector('b')).toBeNull();
  });

  it('keeps the values, restores the button and announces the failure', async () => {
    const form = renderForm();
    cleanup = initContactForm(form, {
      submit: vi.fn().mockResolvedValue({
        ok: false,
        kind: 'network',
        message: 'We couldn’t reach the inquiry service.',
      }),
    });
    fillValid();

    submit(form);
    await flush();

    expect(document.querySelector('[data-form-alert]')!.textContent).toBe(
      'We couldn’t reach the inquiry service.',
    );
    expect(control('email').value).toBe('ada@company.com');
    expect(form.hidden).toBe(false);
    expect(form.hasAttribute('aria-busy')).toBe(false);
    expect(document.querySelector('[data-submit]')!.hasAttribute('aria-disabled')).toBe(false);
    expect(document.querySelector('[data-submit-label]')!.textContent).toBe('SEND INQUIRY');
    expect(document.querySelector('[data-form-status]')!.textContent).toBe('');
  });

  it('reports a network failure and frees the form when the submitter itself throws', async () => {
    const form = renderForm();
    const report = vi.spyOn(console, 'error').mockImplementation(() => {});
    const submitFn = vi
      .fn<() => Promise<SubmitResult>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ ok: true });
    cleanup = initContactForm(form, { submit: submitFn });
    fillValid();

    submit(form);
    await flush();

    expect(document.querySelector('[data-form-alert]')!.textContent).toBe(INQUIRY_MESSAGES.network);
    expect(form.hasAttribute('aria-busy')).toBe(false);
    expect(document.querySelector('[data-submit-label]')!.textContent).toBe('SEND INQUIRY');
    expect(report).toHaveBeenCalledOnce();

    submit(form);
    await flush();

    expect(submitFn).toHaveBeenCalledTimes(2);
    expect(document.querySelector<HTMLElement>('[data-contact-success]')!.hidden).toBe(false);
  });

  it('maps server field errors onto the fields and focuses the first one', async () => {
    const form = renderForm();
    cleanup = initContactForm(form, {
      submit: vi.fn().mockResolvedValue({
        ok: false,
        kind: 'rejected',
        message: 'Please review it and try again.',
        fieldErrors: { email: 'Should be an email.' },
      }),
    });
    fillValid();

    submit(form);
    await flush();

    expect(errorOf('email').hidden).toBe(false);
    expect(errorOf('email').textContent).toContain('Should be an email.');
    expect(document.activeElement).toBe(control('email'));
  });

  it('clears a previous failure message when the next attempt starts', async () => {
    const form = renderForm();
    const submitFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, kind: 'server', message: 'Trouble.' })
      .mockResolvedValueOnce({ ok: true });
    cleanup = initContactForm(form, { submit: submitFn });
    fillValid();
    submit(form);
    await flush();

    submit(form);

    expect(document.querySelector('[data-form-alert]')!.textContent).toBe('');
    await flush();
  });

  it('silently accepts submissions that fill the honeypot without sending them', async () => {
    const form = renderForm();
    const submitFn = vi.fn();
    cleanup = initContactForm(form, { submit: submitFn });
    fillValid();
    document.querySelector<HTMLInputElement>('[data-honeypot]')!.value = 'bot';

    submit(form);
    await flush();

    expect(submitFn).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLElement>('[data-contact-success]')!.hidden).toBe(false);
  });

  it('passes a missing endpoint through so the submitter can report it', () => {
    const form = renderForm(null);
    const submitFn = vi.fn().mockResolvedValue({ ok: true });
    cleanup = initContactForm(form, { submit: submitFn });
    fillValid();

    submit(form);

    expect(submitFn).toHaveBeenCalledWith(undefined, expect.any(Object), undefined);
  });

  it('stops listening after cleanup', () => {
    const form = renderForm();
    const submitFn = vi.fn();
    initContactForm(form, { submit: submitFn })();
    fillValid();

    submit(form);

    expect(submitFn).not.toHaveBeenCalled();
  });
});
