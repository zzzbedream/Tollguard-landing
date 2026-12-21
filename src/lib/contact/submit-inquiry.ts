import type { FieldErrors, FieldName, InquiryInput } from './validation';

/** Sends an inquiry to the Web3Forms JSON endpoint and classifies every outcome. */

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
  readonly accessKey?: string;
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
export const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';

const ALLOWED_HOST = 'api.web3forms.com';
const FORM_PATH = /^\/submit\/?$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Remote field names → form fields. The question is sent as `message`. */
const REMOTE_FIELDS: Readonly<Record<string, FieldName>> = {
  name: 'name',
  email: 'email',
  project: 'project',
  message: 'question',
};

/** Only https://api.web3forms.com/submit is accepted (the CSP allows nothing else). */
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

/** Web3Forms access keys are UUIDs. */
export function isValidAccessKey(accessKey: string | undefined): boolean {
  return Boolean(accessKey && UUID_PATTERN.test(accessKey.trim()));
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

/** Reads `{ errors: [{ field, message }] }` from a parsed JSON body; unknown shapes yield {}. */
function extractFieldErrors(body: unknown): FieldErrors {
  if (!isRecord(body) || !Array.isArray(body.errors)) return {};
  return body.errors.reduce<FieldErrors>((found, entry: unknown) => {
    if (!isRecord(entry) || typeof entry.field !== 'string') return found;
    // Own keys only: "toString" or "constructor" must not reach the inherited object members.
    const field = Object.hasOwn(REMOTE_FIELDS, entry.field) ? REMOTE_FIELDS[entry.field] : null;
    const message = typeof entry.message === 'string' ? entry.message : '';
    return field && message ? { ...found, [field]: toSentence(message) } : found;
  }, {});
}

async function readJsonBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

const defaultFetch: FetchLike = (url, init) => fetch(url, init);

export async function submitInquiry(
  endpoint: string | undefined,
  input: InquiryInput,
  { accessKey, fetchImpl = defaultFetch, timeoutMs = SUBMIT_TIMEOUT_MS }: SubmitOptions = {},
): Promise<SubmitResult> {
  const trimmedKey = accessKey?.trim();
  if (!isAllowedEndpoint(endpoint) || !isValidAccessKey(trimmedKey)) return failure('config');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(String(endpoint), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_key: trimmedKey,
        subject: 'Tollguard inquiry',
        from_name: 'Tollguard',
        name: input.name,
        email: input.email,
        project: input.project,
        message: input.question,
        botcheck: '',
      }),
      signal: controller.signal,
    });
    if (response.ok) {
      const body = await readJsonBody(response);
      if (controller.signal.aborted) return failure('timeout');
      if (isRecord(body) && body.success === false) {
        return failure('rejected', extractFieldErrors(body));
      }
      return { ok: true };
    }
    if (response.status >= 400 && response.status < 500) {
      const body = await readJsonBody(response);
      const fieldErrors = extractFieldErrors(body);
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
