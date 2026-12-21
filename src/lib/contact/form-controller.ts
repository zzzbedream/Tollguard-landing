import { INQUIRY_MESSAGES, submitInquiry, type SubmitResult } from './submit-inquiry';
import {
  FIELD_ORDER,
  normalizeInquiry,
  validateField,
  validateInquiry,
  type FieldErrors,
  type FieldName,
  type InquiryInput,
} from './validation';

/**
 * Progressive enhancement for the contact form: inline validation on blur and submit,
 * a pending state, and success / failure feedback. Without JS the form still posts
 * natively to the same endpoint. User input is only ever rendered with textContent.
 * An error found on blur is also spoken through the polite status region, because focus has
 * already moved on to the next field.
 */

type FieldControl = HTMLInputElement | HTMLTextAreaElement;

export interface ContactFormDeps {
  readonly submit: (
    endpoint: string | undefined,
    input: InquiryInput,
    accessKey?: string,
  ) => Promise<SubmitResult>;
}

interface FormParts {
  readonly form: HTMLFormElement;
  readonly controls: ReadonlyMap<FieldName, FieldControl>;
  readonly accessKey: HTMLInputElement | null;
  readonly alert: HTMLElement | null;
  readonly status: HTMLElement | null;
  readonly submitButton: HTMLElement | null;
  readonly submitLabel: HTMLElement | null;
  readonly idleLabel: string;
  readonly honeypot: HTMLInputElement | null;
  readonly success: HTMLElement | null;
  readonly successDetail: HTMLElement | null;
}

const SENDING_LABEL = 'SENDING…';
const SENDING_STATUS = 'Sending your inquiry…';

function isFieldName(value: string | undefined): value is FieldName {
  return FIELD_ORDER.includes(value as FieldName);
}

function collectParts(form: HTMLFormElement): FormParts {
  const scope: ParentNode = form.closest('[data-contact]') ?? form.parentElement ?? form;
  const controls = new Map<FieldName, FieldControl>();
  form.querySelectorAll<FieldControl>('[data-field]').forEach((control) => {
    const name = control.dataset.field;
    if (isFieldName(name)) controls.set(name, control);
  });
  const submitLabel = form.querySelector<HTMLElement>('[data-submit-label]');
  return {
    form,
    controls,
    accessKey: form.querySelector<HTMLInputElement>('input[name="access_key"]'),
    alert: form.querySelector('[data-form-alert]'),
    status: scope.querySelector('[data-form-status]'),
    submitButton: form.querySelector('[data-submit]'),
    submitLabel,
    idleLabel: submitLabel?.textContent ?? '',
    honeypot: form.querySelector('[data-honeypot]'),
    success: scope.querySelector('[data-contact-success]'),
    successDetail: scope.querySelector('[data-success-detail]'),
  };
}

function renderFieldError(parts: FormParts, field: FieldName, message: string | null): void {
  const control = parts.controls.get(field);
  const error = parts.form.querySelector<HTMLElement>(`[data-error-for="${field}"]`);
  if (!control || !error) return;
  const text = error.querySelector('[data-error-text]') ?? error;
  text.textContent = message ?? '';
  error.hidden = message === null;
  if (message === null) {
    control.removeAttribute('aria-invalid');
    control.removeAttribute('aria-describedby');
    return;
  }
  control.setAttribute('aria-invalid', 'true');
  if (error.id) control.setAttribute('aria-describedby', error.id);
}

/** Renders the given errors (clearing every other field) and focuses the first invalid one. */
function renderErrors(parts: FormParts, errors: FieldErrors): void {
  FIELD_ORDER.forEach((field) => renderFieldError(parts, field, errors[field] ?? null));
  const first = FIELD_ORDER.find((field) => errors[field] !== undefined);
  if (first) parts.controls.get(first)?.focus();
}

function readInput(parts: FormParts): InquiryInput {
  const raw = Object.fromEntries(
    FIELD_ORDER.map((field) => [field, parts.controls.get(field)?.value ?? '']),
  );
  return normalizeInquiry(raw);
}

function setPending(parts: FormParts, pending: boolean): void {
  if (pending) {
    parts.form.setAttribute('aria-busy', 'true');
    parts.submitButton?.setAttribute('aria-disabled', 'true');
  } else {
    parts.form.removeAttribute('aria-busy');
    parts.submitButton?.removeAttribute('aria-disabled');
  }
  if (parts.submitLabel) parts.submitLabel.textContent = pending ? SENDING_LABEL : parts.idleLabel;
  if (parts.status) parts.status.textContent = pending ? SENDING_STATUS : '';
}

function showSuccess(parts: FormParts, input: InquiryInput): void {
  if (parts.successDetail) {
    parts.successDetail.textContent = `Thanks, ${input.name}. We’ll reply to ${input.email}.`;
  }
  parts.form.hidden = true;
  if (parts.success) {
    parts.success.hidden = false;
    parts.success.focus();
  }
}

/** The submitter's result. One that throws counts as a network failure, never a stuck form. */
async function send(
  deps: ContactFormDeps,
  endpoint: string | undefined,
  input: InquiryInput,
  accessKey: string | undefined,
): Promise<SubmitResult> {
  try {
    return await deps.submit(endpoint, input, accessKey);
  } catch (error) {
    console.error('[contact] The inquiry could not be sent.', error);
    return { ok: false, kind: 'network', message: INQUIRY_MESSAGES.network };
  }
}

function showFailure(parts: FormParts, result: Exclude<SubmitResult, { ok: true }>): void {
  if (parts.alert) parts.alert.textContent = result.message;
  if (result.fieldErrors) renderErrors(parts, result.fieldErrors);
}

export function initContactForm(
  form: HTMLFormElement,
  deps: ContactFormDeps = {
    submit: (endpoint, input, accessKey) => submitInquiry(endpoint, input, { accessKey }),
  },
): () => void {
  const parts = collectParts(form);
  let pending = false;
  /** Whether the status region holds a field error from a blur (cleared once it is fixed). */
  let announcing = false;
  form.noValidate = true;

  const fieldOf = (target: EventTarget | null): FieldName | null => {
    const name = target instanceof HTMLElement ? target.dataset.field : undefined;
    return isFieldName(name) ? name : null;
  };

  const announce = (message: string | null): void => {
    if (!parts.status || pending || (message === null && !announcing)) return;
    parts.status.textContent = message ?? '';
    announcing = message !== null;
  };

  const onFocusOut = (event: Event): void => {
    const field = fieldOf(event.target);
    const control = field ? parts.controls.get(field) : undefined;
    if (!field || !control) return;
    const message = validateField(field, control.value);
    renderFieldError(parts, field, message);
    announce(message);
  };

  const onInput = (event: Event): void => {
    const field = fieldOf(event.target);
    const control = field ? parts.controls.get(field) : undefined;
    if (!field || !control || control.getAttribute('aria-invalid') !== 'true') return;
    const message = validateField(field, control.value);
    renderFieldError(parts, field, message);
    // Typing never announces a new error, but a field it fixes takes its spoken error along.
    if (message === null) announce(null);
  };

  const onSubmit = async (event: Event): Promise<void> => {
    event.preventDefault();
    if (pending) return;
    if (parts.alert) parts.alert.textContent = '';
    const input = readInput(parts);
    const { valid, errors } = validateInquiry(input);
    if (!valid) {
      renderErrors(parts, errors);
      return;
    }
    if (parts.honeypot?.value) {
      showSuccess(parts, input);
      return;
    }
    pending = true;
    announcing = false;
    setPending(parts, true);
    const result = await send(
      deps,
      form.getAttribute('action') ?? undefined,
      input,
      parts.accessKey?.value.trim() || undefined,
    );
    pending = false;
    setPending(parts, false);
    if (result.ok) showSuccess(parts, input);
    else showFailure(parts, result);
  };

  form.addEventListener('focusout', onFocusOut);
  form.addEventListener('input', onInput);
  form.addEventListener('submit', onSubmit);
  return () => {
    form.removeEventListener('focusout', onFocusOut);
    form.removeEventListener('input', onInput);
    form.removeEventListener('submit', onSubmit);
  };
}
