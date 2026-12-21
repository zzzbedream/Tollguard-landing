import {
  INQUIRY_MESSAGES,
  WEB3FORMS_ENDPOINT,
  isAllowedEndpoint,
  isValidAccessKey,
  submitInquiry,
} from '../../src/lib/contact/submit-inquiry';
import type { InquiryInput } from '../../src/lib/contact/validation';

const ACCESS_KEY = '00000000-0000-4000-8000-000000000000';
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
  it.each([WEB3FORMS_ENDPOINT, 'https://api.web3forms.com/submit/'])('allows %s', (url) => {
    expect(isAllowedEndpoint(url)).toBe(true);
  });

  it.each([
    undefined,
    '',
    'not a url',
    'http://api.web3forms.com/submit',
    'https://evil.example/submit',
    'https://api.web3forms.com.evil.example/submit',
    'https://api.web3forms.com:8443/submit',
    'https://api.web3forms.com/other',
    'javascript:alert(1)',
  ])('rejects %j', (url) => {
    expect(isAllowedEndpoint(url)).toBe(false);
  });
});

describe('isValidAccessKey', () => {
  it.each([ACCESS_KEY, '123e4567-e89b-12d3-a456-426614174000', `  ${ACCESS_KEY}  `])(
    'accepts %j',
    (key) => {
      expect(isValidAccessKey(key)).toBe(true);
    },
  );

  it.each([undefined, '', '   ', 'not-a-uuid', '12345', `${ACCESS_KEY}-extra`])(
    'rejects %j',
    (key) => {
      expect(isValidAccessKey(key)).toBe(false);
    },
  );
});

describe('submitInquiry', () => {
  it('posts JSON to Web3Forms and resolves ok on 2xx success', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, message: 'Email sent successfully!' }));

    const result = await submitInquiry(WEB3FORMS_ENDPOINT, INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
    });

    expect(result).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(WEB3FORMS_ENDPOINT);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      Accept: 'application/json',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init.body))).toEqual({
      access_key: ACCESS_KEY,
      subject: 'Tollguard inquiry',
      from_name: 'Tollguard',
      name: INPUT.name,
      email: INPUT.email,
      project: INPUT.project,
      message: INPUT.question,
      botcheck: '',
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('refuses to send when the endpoint is not an allowed Web3Forms URL', async () => {
    const fetchImpl = vi.fn();

    const result = await submitInquiry('https://evil.example/submit', INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
    });

    expect(result).toEqual({ ok: false, kind: 'config', message: INQUIRY_MESSAGES.config });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refuses to send when the access key is missing or invalid', async () => {
    const fetchImpl = vi.fn();

    expect(await submitInquiry(WEB3FORMS_ENDPOINT, INPUT, { fetchImpl })).toEqual({
      ok: false,
      kind: 'config',
      message: INQUIRY_MESSAGES.config,
    });
    expect(
      await submitInquiry(WEB3FORMS_ENDPOINT, INPUT, { accessKey: 'bad-key', fetchImpl }),
    ).toEqual({
      ok: false,
      kind: 'config',
      message: INQUIRY_MESSAGES.config,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('treats an HTTP 200 payload with success: false as rejected', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: false, message: 'Invalid Access Key' }));

    const result = await submitInquiry(WEB3FORMS_ENDPOINT, INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
    });

    expect(result).toEqual({ ok: false, kind: 'rejected', message: INQUIRY_MESSAGES.rejected });
  });

  it('maps remote field errors back to form fields', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(422, {
        errors: [
          { field: 'email', code: 'TYPE_EMAIL', message: 'should be an email' },
          { field: 'message', code: 'REQUIRED_FIELD_MISSING', message: 'is required' },
          { code: 'FORM_DISABLED', message: 'form is disabled' },
        ],
      }),
    );

    const result = await submitInquiry(WEB3FORMS_ENDPOINT, INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
    });

    expect(result).toEqual({
      ok: false,
      kind: 'rejected',
      message: INQUIRY_MESSAGES.rejected,
      fieldErrors: { email: 'Should be an email.', question: 'Is required.' },
    });
  });

  it('reports a rejected submission without field errors', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse(403, { success: false, message: 'Forbidden' }));

    const result = await submitInquiry(WEB3FORMS_ENDPOINT, INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
    });

    expect(result).toEqual({ ok: false, kind: 'rejected', message: INQUIRY_MESSAGES.rejected });
  });

  it('reports a server error for 5xx responses', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('<html>oops</html>', { status: 502 }));

    const result = await submitInquiry(WEB3FORMS_ENDPOINT, INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
    });

    expect(result).toEqual({ ok: false, kind: 'server', message: INQUIRY_MESSAGES.server });
  });

  it('reports a 4xx with an unreadable body as rejected, without field errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('not json', { status: 400 }));

    const result = await submitInquiry(WEB3FORMS_ENDPOINT, INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
    });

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

    const result = await submitInquiry(WEB3FORMS_ENDPOINT, INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
    });

    expect(result).toEqual({ ok: false, kind: 'rejected', message: INQUIRY_MESSAGES.rejected });
  });

  it('reports a network failure when fetch rejects', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    const result = await submitInquiry(WEB3FORMS_ENDPOINT, INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
    });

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

    const pending = submitInquiry(WEB3FORMS_ENDPOINT, INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
      timeoutMs: 10_000,
    });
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

    const pending = submitInquiry(WEB3FORMS_ENDPOINT, INPUT, {
      accessKey: ACCESS_KEY,
      fetchImpl,
      timeoutMs: 10_000,
    });
    await vi.advanceTimersByTimeAsync(10_000);

    await expect(pending).resolves.toEqual({
      ok: false,
      kind: 'timeout',
      message: INQUIRY_MESSAGES.timeout,
    });
  });
});
