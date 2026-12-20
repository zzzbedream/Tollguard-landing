import { SECURITY_HEADERS } from '../../config/security-headers.mjs';
import { expect, test } from './support/fixtures';

/** The served production build, checked as text: browser-independent, so Chromium only. */
test.describe('served HTML and headers', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'browser-independent checks');

  test('has no inline scripts and no inline event handlers', async ({ request }) => {
    const response = await request.get('/');
    expect(response.ok()).toBe(true);
    const html = await response.text();

    const scripts = html.match(/<script\b[^>]*>/gi) ?? [];
    expect(scripts.length).toBeGreaterThan(0);
    expect(scripts.filter((tag) => !/\ssrc=/i.test(tag))).toEqual([]);

    const tags = html.match(/<[a-z][^>]*>/gi) ?? [];
    expect(tags.filter((tag) => /\son[a-z]+\s*=/i.test(tag))).toEqual([]);
  });

  test('the preview sends the production security headers', async ({ request }) => {
    const response = await request.get('/');
    const headers = response.headers();
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(headers[name.toLowerCase()], name).toBe(value);
    }
  });
});
