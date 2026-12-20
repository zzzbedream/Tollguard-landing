// @ts-check
/**
 * Renders public/og.png (1200 × 630), the social preview, from a standalone composition that
 * uses the page's tokens: base background, 16px grid, obsidian planes crossed by two signal rays,
 * the logo symbol (embedded as is, never redrawn or recolored) and the hero copy. No URLs.
 *
 * Run with `npm run og:render` after a brand or copy change, then commit the PNG.
 */
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const WIDTH = 1200;
const HEIGHT = 630;

const root = new URL('../', import.meta.url);
/** @param {string} path */
const fromRoot = (path) => fileURLToPath(new URL(path, root));

/** @param {string} path @param {string} mime */
async function dataUri(path, mime) {
  const bytes = await readFile(fromRoot(path));
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

async function composition() {
  const [sans400, sans600, mono500, symbol] = await Promise.all([
    dataUri(
      'node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2',
      'font/woff2',
    ),
    dataUri(
      'node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2',
      'font/woff2',
    ),
    dataUri(
      'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2',
      'font/woff2',
    ),
    dataUri('src/assets/brand/gate-symbol.png', 'image/png'),
  ]);
  const planes = [0, 1, 2, 3, 4, 5]
    .map((i) => `<span class="plane" style="--i:${i}"></span>`)
    .join('');

  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  @font-face { font-family: 'Plex Sans'; font-weight: 400; src: url(${sans400}) format('woff2'); }
  @font-face { font-family: 'Plex Sans'; font-weight: 600; src: url(${sans600}) format('woff2'); }
  @font-face { font-family: 'Plex Mono'; font-weight: 500; src: url(${mono500}) format('woff2'); }
  * { box-sizing: border-box; margin: 0; }
  body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; background: #0e0f11; }
  .grid { position: absolute; inset: 0; opacity: 0.4;
    background-image: linear-gradient(to right, #27282b 1px, transparent 1px),
      linear-gradient(to bottom, #27282b 1px, transparent 1px);
    background-size: 16px 16px;
    mask-image: radial-gradient(90% 90% at 72% 50%, #000 30%, transparent 85%); }
  .stage { position: absolute; top: 50%; left: 76%; width: 360px; aspect-ratio: 4 / 5;
    transform: translate(-50%, -50%); perspective: 1400px; }
  .plane { position: absolute; top: 0; bottom: 0; left: calc(var(--i) * 13%); width: 24%;
    border: 1px solid #27282b;
    background: linear-gradient(165deg, rgb(34 36 40 / 0.94), rgb(22 23 26 / 0.78) 55%, rgb(14 15 17 / 0.62));
    box-shadow: inset 1px 0 0 rgb(255 255 255 / 0.05);
    transform: rotateY(-26deg) translateZ(calc(var(--i) * -48px)); }
  .ray { position: absolute; top: -18%; bottom: -18%; width: 2px;
    background: linear-gradient(to bottom, transparent, #fc6432 22%, #fc6432 78%, transparent);
    box-shadow: 0 0 12px 1px rgb(252 100 50 / 0.45); }
  .ray--a { left: 33%; } .ray--b { left: 72%; opacity: 0.7; }
  .copy { position: absolute; left: 80px; top: 80px; bottom: 80px; width: 560px;
    display: flex; flex-direction: column; }
  .symbol { height: 72px; width: auto; align-self: flex-start; }
  .rule { width: 48px; height: 2px; margin-top: auto; background: #fc6432; }
  h1 { margin-top: 24px; font: 600 40px/44px 'Plex Sans'; letter-spacing: -0.03em; color: #fff; }
  p { margin-top: 16px; font: 400 24px/32px 'Plex Sans'; letter-spacing: -0.02em; color: #f4f3f0; }
  .label { margin-top: 48px; font: 500 16px/24px 'Plex Mono'; letter-spacing: 0.12em; color: #dedad4; }
</style></head>
<body>
  <div class="grid"></div>
  <div class="stage">${planes}<span class="ray ray--a"></span><span class="ray ray--b"></span></div>
  <div class="copy">
    <img class="symbol" src="${symbol}" alt="">
    <span class="rule"></span>
    <h1>THE PAYMENT GATE FOR AI AGENTS.</h1>
    <p>Open-source x402 middleware on Stacks.</p>
    <span class="label">Built on Stacks · Settled in sBTC</span>
  </div>
</body></html>`;
}

async function render() {
  const browser = await chromium.launch({ channel: 'chromium' });
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
    await page.setContent(await composition(), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const output = fromRoot('public/og.png');
    await page.screenshot({ path: output, type: 'png' });
    process.stdout.write(`Rendered ${output}\n`);
  } finally {
    await browser.close();
  }
}

render().catch((error) => {
  console.error('[og] Rendering failed:', error);
  process.exitCode = 1;
});
