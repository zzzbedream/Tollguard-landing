// @ts-check
/**
 * Resolves Astro's `site` (the origin used for the canonical link and the Open Graph URLs).
 *
 * Order: PUBLIC_SITE_URL → Vercel's production domain (VERCEL_PROJECT_PRODUCTION_URL, set on
 * every Vercel build) → DEFAULT_SITE_URL. The Vercel fallback keeps the canonical URL on a domain
 * the project actually serves if PUBLIC_SITE_URL was never configured.
 */

/** Default production origin when no explicit site URL is configured. */
export const DEFAULT_SITE_URL = 'https://tollguard.dev';

/**
 * @param {string} value
 * @param {string} name environment variable the value came from, for the error message
 * @returns {string} the URL's origin
 */
function toOrigin(value, name) {
  /** @type {URL} */
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be an absolute http(s) URL; got "${value}".`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`${name} must use http or https; got "${value}".`);
  }
  return url.origin;
}

/**
 * @param {Readonly<{ PUBLIC_SITE_URL?: string, VERCEL_PROJECT_PRODUCTION_URL?: string }>} env
 * @returns {string} the site origin, without a trailing slash
 */
export function resolveSiteUrl(env) {
  const explicit = env.PUBLIC_SITE_URL?.trim();
  if (explicit) return toOrigin(explicit, 'PUBLIC_SITE_URL');

  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) {
    const withProtocol = /^https?:\/\//i.test(vercel) ? vercel : `https://${vercel}`;
    return toOrigin(withProtocol, 'VERCEL_PROJECT_PRODUCTION_URL');
  }

  return DEFAULT_SITE_URL;
}
