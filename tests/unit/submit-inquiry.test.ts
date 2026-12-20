import {
  INQUIRY_MESSAGES,
  isAllowedEndpoint,
  submitInquiry,
} from '../../src/lib/contact/submit-inquiry';
import type { InquiryInput } from '../../src/lib/contact/validation';

const ENDPOINT = 'https://formspree.io/f/abc123';
const INPUT: InquiryInput = {
  name: 'Ada Lovelace',
  email: 'ada@company.com',
  project: '',
  question: 'How do I gate one endpoint with x402?',
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('isAllowedEndpoint', () => {
  it.each([ENDPOINT, 'https://formspree.io/f/xyz'])('allows %s', (url) => {
    expect(isAllowedEndpoint(url)).toBe(true);
  });

  it.each([
    undefined,
    '',
    'not a url',
    'http://formspree.io/f/abc',
    'https://evil.example/f/abc',
    'https://formspree.io.evil.example/f/abc',
    'https://formspree.io/forms/abc',
    'javascript:alert(1)',
  ])('rejects %j', (url) => {
    expect(isAllowedEndpoint(url)).toBe(false);
  });
});

describe('submitInquiry', () => {
  it('posts JSON to the endpoint and resolves ok on 2xx', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { ok: true }));

    const result = await submitInquiry(ENDPOINT, INPUT, { fetchImpl });

    expect(result).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(ENDPOINT);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      Accept: 'application/json',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init.body))).toEqual({
      name: INPUT.name,
      email: INPUT.email,
      project: INPUT.project,
      message: INPUT.question,
      _subject: 'Tollguard inquiry',
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('refuses to send when the endpoint is not an allowed Formspree URL', async () => {
    const fetchImpl = vi.fn();

    const result = await submitInquiry('https://evil.example/f/x', INPUT, { fetchImpl });

    expect(result).toEqual({ ok: false, kind: 'config', message: INQUIRY_MESSAGES.config });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('maps Formspree field errors back to form fields', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(422, {
        errors: [
          { field: 'email', code: 'TYPE_EMAIL', message: 'should be an email' },
          { field: 'message', code: 'REQUIRED_FIELD_MISSING', message: 'is required' },
          { code: 'FORM_DISABLED', message: 'form is disabled' },
        ],
      }),
    );

    const result = await submitInquiry(ENDPOINT, INPUT, { fetchImpl });

    expect(result).toEqual({
      ok: false,
      kind: 'rejected',
      message: INQUIRY_MESSAGES.rejected,
      fieldErrors: { email: 'Should be an email.', question: 'Is required.' },
    });
  });

  it('reports a rejected submission without field errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(403, { error: 'Form not found' }));

    const result = await submitInquiry(ENDPOINT, INPUT, { fetchImpl });

    expect(result).toEqual({ ok: false, kind: 'rejected', message: INQUIRY_MESSAGES.rejected });
  });

  it('reports a server error for 5xx responses', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('<html>oops</html>', { status: 502 }));

    const result = await submitInquiry(ENDPOINT, INPUT, { fetchImpl });

    expect(result).toEqual({ ok: false, kind: 'server', message: INQUIRY_MESSAGES.server });
  });

  it('reports a 4xx with an unreadable body as rejected, without field errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('not json', { status: 400 }));

    const result = await submitInquiry(ENDPOINT, INPUT, { fetchImpl });

    expect(result).toEqual({ ok: false, kind: 'rejected', message: INQUIRY_MESSAGES.rejected });
  });

  it('ignores error entries for anything but a form field, inherited object keys included', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(422, {
        errors: [
          { field: 'toString', message: 'is odd' },
          { field: 'constructor', message: 'is odd' },
          { field: '__proto__', message: 'is odd' },
          { field: 'phone', message: 'is odd' },
        ],
      }),
    );

    const result = await submitInquiry(ENDPOINT, INPUT, { fetchImpl });

    expect(result).toEqual({ ok: false, kind: 'rejected', message: INQUIRY_MESSAGES.rejected });
  });

  it('reports a network failure when fetch rejects', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    const result = await submitInquiry(ENDPOINT, INPUT, { fetchImpl });

    expect(result).toEqual({ ok: false, kind: 'network', message: INQUIRY_MESSAGES.network });
  });

  it('aborts and reports a timeout when the service does not answer in time', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('The operation was aborted.', 'AbortError')),
          );
        }),
    );

    const pending = submitInquiry(ENDPOINT, INPUT, { fetchImpl, timeoutMs: 10_000 });
    await vi.advanceTimersByTimeAsync(10_000);

    await expect(pending).resolves.toEqual({
      ok: false,
      kind: 'timeout',
      message: INQUIRY_MESSAGES.timeout,
    });
  });

  it('reports a timeout when the deadline passes while a rejection body is still arriving', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn((_url: string, init: RequestInit) =>
      Promise.resolve({
        ok: false,
        status: 422,
        json: () =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('The operation was aborted.', 'AbortError')),
            );
          }),
      } as unknown as Response),
    );

    const pending = submitInquiry(ENDPOINT, INPUT, { fetchImpl, timeoutMs: 10_000 });
    await vi.advanceTimersByTimeAsync(10_000);

    await expect(pending).resolves.toEqual({
      ok: false,
      kind: 'timeout',
      message: INQUIRY_MESSAGES.timeout,
    });
  });
});
