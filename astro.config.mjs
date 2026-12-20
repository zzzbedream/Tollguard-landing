// @ts-check
import { defineConfig, envField, fontProviders } from 'astro/config';
import { loadEnv } from 'vite';
import { SECURITY_HEADERS } from './config/security-headers.mjs';
import { resolveSiteUrl } from './config/site-url.mjs';

const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');

/** Fonts resolve from the installed @fontsource packages only: offline, reproducible builds. */
const installedFonts = fontProviders.npm({ remote: false });

// https://astro.build/config
export default defineConfig({
  // PUBLIC_SITE_URL → Vercel's production domain → https://tollguard.dev (config/site-url.mjs).
  site: resolveSiteUrl(env),
  output: 'static',
  // Production security headers apply to `astro preview` only (HMR needs inline scripts in dev).
  server: ({ command }) => (command === 'preview' ? { headers: { ...SECURITY_HEADERS } } : {}),
  env: {
    schema: {
      PUBLIC_FORMSPREE_ENDPOINT: envField.string({
        context: 'client',
        access: 'public',
        url: true,
        optional: true,
      }),
      PUBLIC_SITE_URL: envField.string({
        context: 'server',
        access: 'public',
        url: true,
        optional: true,
      }),
    },
  },
  fonts: [
    {
      provider: installedFonts,
      name: 'IBM Plex Sans',
      cssVariable: '--font-sans',
      weights: [400, 600],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['sans-serif'],
      options: { package: '@fontsource/ibm-plex-sans' },
    },
    {
      provider: installedFonts,
      name: 'IBM Plex Mono',
      cssVariable: '--font-mono',
      weights: [500],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['monospace'],
      options: { package: '@fontsource/ibm-plex-mono' },
    },
  ],
  vite: {
    build: {
      // Never inline JS chunks into HTML: the CSP allows same-origin script files only.
      assetsInlineLimit: (filePath) => (filePath.endsWith('.js') ? false : undefined),
    },
  },
});
