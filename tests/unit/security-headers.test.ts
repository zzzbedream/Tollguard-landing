// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CONTENT_SECURITY_POLICY,
  CSP_DIRECTIVES,
  IMMUTABLE_CACHE_CONTROL,
  SECURITY_HEADERS,
} from '../../config/security-headers.mjs';

interface HeaderRule {
  readonly source: string;
  readonly headers: readonly { readonly key: string; readonly value: string }[];
}

const vercel = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../vercel.json', import.meta.url)), 'utf8'),
) as { readonly headers: readonly HeaderRule[] };

function headersFor(source: string): Record<string, string> {
  const rule = vercel.headers.find((candidate) => candidate.source === source);
  return Object.fromEntries((rule?.headers ?? []).map(({ key, value }) => [key, value]));
}

describe('vercel.json', () => {
  it('sends exactly the shared security headers on every route', () => {
    expect(headersFor('/(.*)')).toEqual(SECURITY_HEADERS);
  });

  it('caches hashed build assets immutably', () => {
    expect(headersFor('/_astro/(.*)')).toEqual({ 'Cache-Control': IMMUTABLE_CACHE_CONTROL });
  });
});

describe('content security policy', () => {
  it('only runs same-origin script files', () => {
    expect(CSP_DIRECTIVES['script-src']).toBe("'self'");
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/unsafe-eval|'unsafe-inline'[^;]*;?\s*$/);
    expect(CONTENT_SECURITY_POLICY).toContain("script-src 'self';");
  });

  it('lets the form reach Web3Forms and nothing else off-site', () => {
    expect(CSP_DIRECTIVES['connect-src']).toBe("'self' https://api.web3forms.com");
    expect(CSP_DIRECTIVES['form-action']).toBe('https://api.web3forms.com');
  });

  it('blocks framing, plugins and base-tag hijacking', () => {
    expect(CSP_DIRECTIVES['frame-ancestors']).toBe("'none'");
    expect(CSP_DIRECTIVES['object-src']).toBe("'none'");
    expect(CSP_DIRECTIVES['base-uri']).toBe("'self'");
  });

  it('pins HTTPS for at least a year', () => {
    const maxAge = Number(
      /max-age=(\d+)/.exec(SECURITY_HEADERS['Strict-Transport-Security']!)?.[1],
    );
    expect(maxAge).toBeGreaterThanOrEqual(31_536_000);
  });
});
