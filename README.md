# Tollguard landing

The official landing page for Tollguard, open-source x402 seller-side middleware on Stacks.
It is a single static page built with Astro 7 and TypeScript, deployed on Vercel or AWS Amplify,
and its contact form posts to Web3Forms.

## Requirements

- Node.js 24 (any release that satisfies `engines` in `package.json`)
- For end-to-end tests: Playwright browsers, installed with
  `npx playwright install --no-shell chromium firefox webkit`

## Commands

| Command                | What it does                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Development server on port 4321                                                                          |
| `npm run build`        | Production build into `dist/`                                                                            |
| `npm run preview`      | Serves `dist/` with the production security headers                                                      |
| `npm run check`        | Type check (`astro check`)                                                                               |
| `npm run lint`         | ESLint                                                                                                   |
| `npm run format:check` | Prettier, check only (`npm run format` writes)                                                           |
| `npm test`             | Vitest unit tests (`npm run test:coverage` adds coverage, 80 % minimum)                                  |
| `npm run test:e2e`     | Builds, serves the preview on port 4329 and runs Playwright in Chromium, Firefox and WebKit              |
| `npm run verify`       | Every check above, in order. It must pass before any commit or push, and CI runs it on every push and PR |
| `npm run og:render`    | Renders `public/og.png`, the 1200 × 630 social preview                                                   |

Set `PW_REUSE_SERVER=1` to let `test:e2e` reuse a preview that is already running on port 4329.
Astro allows one `astro preview` per project, so stop any other preview (for example a local
demo on port 4321) before running `test:e2e` or `verify`.
Locally Playwright runs two workers so three browser engines fit in memory; pass `--workers=N`
to change that. E2E pages run without WebGL (the static posters) unless a spec opts in with
`test.use({ webgl: true })`, as the WebGL scene specs do. Traces are recorded on retries (CI
retries twice); to keep one for a local failure, run `npx playwright test --trace on`.

## Environment

Both variables are public by design: they are inlined into the static build, so never put
secrets in them. See `.env.example`.

| Variable                      | Purpose                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_WEB3FORMS_ACCESS_KEY` | The Web3Forms access key (UUID from https://docs.web3forms.com/). Without it the form tells visitors that inquiries are not open yet. |
| `PUBLIC_SITE_URL`             | Origin for the canonical link and Open Graph URLs. Falls back to Vercel's production domain, then to `https://tollguard.dev`.         |

## Deploying on Vercel / AWS Amplify

1. Import the repository; the Astro preset (or `amplify.jsonc` on Amplify) needs no changes.
2. Set `PUBLIC_WEB3FORMS_ACCESS_KEY` and `PUBLIC_SITE_URL` for the production environment.
3. In Web3Forms, restrict allowed domains to your production domain.

`vercel.json` sends the security headers (CSP with `script-src 'self'`, HSTS and others) and
caches `/_astro/*` as immutable. The headers are defined once in `config/security-headers.mjs`;
a unit test fails if `vercel.json` drifts from it.

## Code map

```text
config/            security headers and the site-URL resolver (shared by Astro and the tests)
src/config/site.ts all page copy and feature flags (HAS_LIGHT_LOGO, ESCROW_PROTOCOL_NAME)
src/components/    header, hero (CSS poster + lazy WebGL scene), manifesto, how it works, guarantees,
                   ecosystem, use cases, questions (FAQ), contact, footer
src/lib/contact/   form validation, Web3Forms submission and the form controller
src/lib/motion/    smooth scrolling, scroll reveals, word scrub, rolling figures, scrollytelling
                   steps, the pinned gallery and motion / WebGL / Save-Data detection
src/scripts/       page entry: progressive enhancement first, motion and WebGL loaded on demand
src/styles/        design tokens and base styles
tests/unit/        Vitest (happy-dom)
tests/e2e/         Playwright: structure, brand guardrails, accordion, contact form, fallbacks,
                   accessibility (axe), responsive layout and the served HTML
```

The page works without JavaScript. Scripts add the accordions, form validation, the header state
and the mobile menu. Motion (GSAP and Lenis) loads only when the visitor allows motion. The Three.js
scenes load only when WebGL is available and Save-Data is off: the hero's once the page settles,
and the "How it works" gate (from 1024px) as its stage comes near. Otherwise the static CSS
artwork stays.

## Brand guardrails

The page follows the Obsidian & Signal brand system. The unit and E2E suites enforce its core
rules in a real browser: the five-step type scale (`12 / 14 / 16 / 24 / 40 px` in IBM Plex Sans
and IBM Plex Mono), dark ink (`#131416`) on signal orange (`#FC6432`), `#B8380E` accents on light
surfaces, no external or repository links on the page, and literal casing for `x402`, `sBTC` and
`USDCx`. Brand assets live in `src/assets/brand/` and must never be redrawn or recolored.
