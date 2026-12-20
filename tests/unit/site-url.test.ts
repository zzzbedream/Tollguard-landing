// @vitest-environment node
import { DEFAULT_SITE_URL, resolveSiteUrl } from '../../config/site-url.mjs';

describe('resolveSiteUrl', () => {
  it('uses PUBLIC_SITE_URL when it is set', () => {
    expect(resolveSiteUrl({ PUBLIC_SITE_URL: 'https://example.com' })).toBe('https://example.com');
  });

  it('prefers PUBLIC_SITE_URL over the Vercel production domain', () => {
    const env = {
      PUBLIC_SITE_URL: 'https://example.com',
      VERCEL_PROJECT_PRODUCTION_URL: 'tollguard-landing.vercel.app',
    };
    expect(resolveSiteUrl(env)).toBe('https://example.com');
  });

  it('falls back to the Vercel production domain, adding https', () => {
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'tollguard-landing.vercel.app' })).toBe(
      'https://tollguard-landing.vercel.app',
    );
  });

  it('keeps a protocol the Vercel value already has', () => {
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'https://www.example.org' })).toBe(
      'https://www.example.org',
    );
  });

  it('falls back to the default origin when nothing is set', () => {
    expect(resolveSiteUrl({})).toBe(DEFAULT_SITE_URL);
    expect(DEFAULT_SITE_URL).toBe('https://tollguard.dev');
  });

  it('ignores blank values', () => {
    const env = { PUBLIC_SITE_URL: '   ', VERCEL_PROJECT_PRODUCTION_URL: '' };
    expect(resolveSiteUrl(env)).toBe(DEFAULT_SITE_URL);
  });

  it('trims surrounding whitespace and reduces the value to its origin', () => {
    expect(resolveSiteUrl({ PUBLIC_SITE_URL: '  https://example.com/  ' })).toBe(
      'https://example.com',
    );
    expect(resolveSiteUrl({ PUBLIC_SITE_URL: 'https://example.com/landing?x=1#top' })).toBe(
      'https://example.com',
    );
  });

  it('fails fast with the variable name when a value is not an absolute URL', () => {
    expect(() => resolveSiteUrl({ PUBLIC_SITE_URL: 'example.com' })).toThrow(/PUBLIC_SITE_URL/);
    expect(() => resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'https://' })).toThrow(
      /VERCEL_PROJECT_PRODUCTION_URL/,
    );
  });

  it('rejects protocols other than http and https', () => {
    expect(() => resolveSiteUrl({ PUBLIC_SITE_URL: 'ftp://example.com' })).toThrow(
      /PUBLIC_SITE_URL/,
    );
  });
});
