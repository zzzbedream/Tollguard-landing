/** Shared by playwright.config.ts and the specs. */

/**
 * E2E port. Not 4321: that is `astro dev`'s default, and an open dev server there would be
 * reused and tested instead of the production build.
 */
export const E2E_PORT = 4329;

/** Web3Forms endpoint and dummy UUID baked into the E2E build; intercepted with page.route. */
export const E2E_WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
export const E2E_WEB3FORMS_ACCESS_KEY = '00000000-0000-4000-8000-000000000000';

/** Computed colors, as getComputedStyle reports them. */
export const PALETTE = {
  signal: 'rgb(252, 100, 50)',
  ink: 'rgb(19, 20, 22)',
  offWhite: 'rgb(244, 243, 240)',
  signalOnLight: 'rgb(184, 56, 14)',
} as const;

/** The brand type scale: no other computed font size may appear on the page. */
export const ALLOWED_FONT_SIZES: readonly number[] = [12, 14, 16, 24, 40];

/** Compact header height: in-page navigation stops a section's top edge this far down. */
export const HEADER_COMPACT_PX = 56;
