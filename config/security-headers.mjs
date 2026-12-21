// @ts-check
/**
 * Single source of truth for the site's HTTP security headers.
 *
 * - `astro preview` sends them (astro.config.mjs), so E2E runs under the real CSP.
 * - vercel.json mirrors them for production; tests/unit/security-headers.test.ts
 *   fails if the two drift apart.
 *
 * Every script is an external same-origin file (no inline scripts), so
 * `script-src 'self'` holds. Styles keep 'unsafe-inline' for Astro's inlined
 * font-face rules and runtime CSSOM writes by GSAP / Three.js.
 */

/** @type {Readonly<Record<string, string>>} */
export const CSP_DIRECTIVES = Object.freeze({
  'default-src': "'self'",
  'script-src': "'self'",
  'style-src': "'self' 'unsafe-inline'",
  'img-src': "'self' data: blob:",
  'font-src': "'self'",
  'connect-src': "'self' https://api.web3forms.com",
  'form-action': 'https://api.web3forms.com',
  'frame-ancestors': "'none'",
  'base-uri': "'self'",
  'object-src': "'none'",
});

export const CONTENT_SECURITY_POLICY = Object.entries(CSP_DIRECTIVES)
  .map(([directive, value]) => `${directive} ${value}`)
  .join('; ');

/** @type {Readonly<Record<string, string>>} */
export const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
});

/** Long-lived caching for content-hashed build assets. */
export const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
