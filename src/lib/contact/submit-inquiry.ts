import type { FieldErrors, FieldName, InquiryInput } from './validation';

/** Sends an inquiry to the Formspree JSON endpoint and classifies every outcome. */

export type SubmitFailureKind = 'config' | 'rejected' | 'server' | 'network' | 'timeout';

export type SubmitResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly kind: SubmitFailureKind;
      readonly message: string;
      readonly fieldErrors?: FieldErrors;
    };

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface SubmitOptions {
  readonly fetchImpl?: FetchLike;
  readonly timeoutMs?: number;
}

export const INQUIRY_MESSAGES: Readonly<Record<SubmitFailureKind, string>> = {
  config: 'Inquiries aren’t open yet. Please try again later.',
  rejected: 'The inquiry service couldn’t accept this message. Please review it and try again.',
  server: 'The inquiry service is having trouble right now. Please try again in a few minutes.',
  network: 'We couldn’t reach the inquiry service. Check your connection and try again.',
  timeout: 'The inquiry service took too long to answer. Please try again.',
};

export const SUBMIT_TIMEOUT_MS = 10_000;

const ALLOWED_HOST = 'formspree.io';
const FORM_PATH = /^\/f\/[A-Za-z0-9_-]+\/?$/;

/** Formspree field names → form fields. The question is sent as `message`. */
const REMOTE_FIELDS: Readonly<Record<string, FieldName>> = {
  name: 'name',
  email: 'email',
  project: 'project',
  message: 'question',
};

/** Only https://formspree.io/f/<form-id> is accepted (the CSP allows nothing else). */
export function isAllowedEndpoint(endpoint: string | undefined): boolean {
  if (!endpoint) return false;
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === 'https:' &&
      url.hostname === ALLOWED_HOST &&
      url.port === '' &&
      url.username === '' &&
      FORM_PATH.test(url.pathname)
    );
  } catch {
    return false;
  }
}

function failure(kind: SubmitFailureKind, fieldErrors?: FieldErrors): SubmitResult {
  const base = { ok: false as const, kind, message: INQUIRY_MESSAGES[kind] };
  return fieldErrors && Object.keys(fieldErrors).length > 0 ? { ...base, fieldErrors } : base;
}

function toSentence(text: string): string {
  const trimmed = text.trim();
  const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Reads Formspree's `{ errors: [{ field, message }] }` body; unknown shapes yield {}. */
async function readFieldErrors(response: Response): Promise<FieldErrors> {
  try {
    const body: unknown = await response.json();
    if (!isRecord(body) || !Array.isArray(body.errors)) return {};
    return body.errors.reduce<FieldErrors>((found, entry: unknown) => {
      if (!isRecord(entry) || typeof entry.field !== 'string') return found;
      // Own keys only: "toString" or "constructor" must not reach the inherited object members.
      const field = Object.hasOwn(REMOTE_FIELDS, entry.field) ? REMOTE_FIELDS[entry.field] : null;
      const message = typeof entry.message === 'string' ? entry.message : '';
      return field && message ? { ...found, [field]: toSentence(message) } : found;
    }, {});
  } catch {
    return {};
  }
}

const defaultFetch: FetchLike = (url, init) => fetch(url, init);

export async function submitInquiry(
  endpoint: string | undefined,
  input: InquiryInput,
  { fetchImpl = defaultFetch, timeoutMs = SUBMIT_TIMEOUT_MS }: SubmitOptions = {},
): Promise<SubmitResult> {
  if (!isAllowedEndpoint(endpoint)) return failure('config');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(String(endpoint), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: input.name,
        email: input.email,
        project: input.project,
        message: input.question,
        _subject: 'Tollguard inquiry',
      }),
      signal: controller.signal,
    });
    if (response.ok) return { ok: true };
    if (response.status >= 400 && response.status < 500) {
      const fieldErrors = await readFieldErrors(response);
      // The deadline can pass while the body is still arriving: that is a timeout, not a refusal.
      return controller.signal.aborted ? failure('timeout') : failure('rejected', fieldErrors);
    }
    return failure('server');
  } catch {
    return failure(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
}
