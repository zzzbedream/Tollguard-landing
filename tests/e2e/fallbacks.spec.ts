import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import {
  expectAllRevealed,
  gotoHome,
  scrollPast,
  scrollThroughPage,
  settleScroll,
  visibleFigureValues,
} from './support/helpers';

const NAV_LINKS = ['PROTOCOL', 'ECOSYSTEM', 'ABOUT US'] as const;
const FIGURE_VALUES = ['402', '1:1', '0', '2'];
const FAQ_IDS = ['x402', 'assets', 'integration', 'replay', 'caching', 'open-source'] as const;
/** The lazy chunks, by the file names the build gives them (each test also checks they do load). */
const MOTION_CHUNK = /\/_astro\/motion\.[^/]*\.js$/;
const SCENE_CHUNK = /\/_astro\/hero-scene\.[^/]*\.js$/;

/** The root's computed scroll-behavior two frames from now, after any pending style write. */
function rootScrollBehavior(page: Page): Promise<string> {
  return page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return getComputedStyle(document.documentElement).scrollBehavior;
  });
}

/** Records the URLs of requested script chunks whose file name matches `pattern`. */
function trackChunks(page: Page, pattern: RegExp): readonly string[] {
  const urls: string[] = [];
  page.on('request', (request) => {
    if (pattern.test(new URL(request.url()).pathname)) urls.push(request.url());
  });
  return urls;
}

/** Whether this browser build can create a WebGL2 context (the scenes need it). */
function hasWebGL2(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
  });
}

/**
 * Skips a scene test where this browser build has no WebGL2, except on CI's Chromium: it runs
 * with SwiftShader (playwright.config.ts) and must render the scenes, so a skip there would
 * hide a broken scene.
 */
async function requireWebGL2(page: Page, browserName: string): Promise<void> {
  const available = await hasWebGL2(page);
  if (process.env.CI && browserName === 'chromium') {
    expect(available, 'CI Chromium must provide WebGL2 for the scene tests').toBe(true);
  }
  test.skip(!available, `WebGL2 is not available in this ${browserName} build`);
}

test.describe('with motion allowed', () => {
  test('smooth scrolling runs and every reveal completes', async ({ page }) => {
    // Positive control for the reduced-motion test: the chunk name it watches for is real.
    const motionChunks = trackChunks(page, MOTION_CHUNK);
    await gotoHome(page);
    await expect(page.locator('html')).toHaveClass(/\blenis\b/);
    expect(motionChunks).toHaveLength(1);
    await scrollThroughPage(page);
    await expectAllRevealed(page);
    // Lenis alone smooths: native jumps (keyboard focus, find-in-page) stay instant, so WebKit
    // never drops one that lands mid-scroll. Read once while idle: every ScrollTrigger refresh
    // writes an inline `auto` for a frame, which a retrying assertion would catch.
    await settleScroll(page);
    await expect(page.locator('html')).toHaveClass('lenis');
    expect(await rootScrollBehavior(page)).toBe('auto');
  });

  test('the figures roll to their values and every step is reached', async ({ page }) => {
    await gotoHome(page);
    await expect(page.locator('#how-it-works')).toHaveAttribute('data-steps', 'enhanced');
    await scrollThroughPage(page);
    await expect.poll(() => visibleFigureValues(page), { timeout: 10_000 }).toEqual(FIGURE_VALUES);
    for (const step of await page.locator('[data-step]').all()) {
      await expect(step).toHaveAttribute('data-seen', 'true');
    }
  });

  test('the step counter and the active step follow the scroll', async ({ page }) => {
    await gotoHome(page);
    const steps = page.locator('[data-step]');
    const counter = page.locator('[data-step-counter]');
    await expect(counter).toHaveText('01 / 04');

    await scrollPast(page, '[data-step]:nth-child(3)', -200);
    await expect(counter).toHaveText('03 / 04');
    await expect(steps.nth(2)).toHaveAttribute('data-active', 'true');
    await expect(page.locator('[data-step][data-active="true"]')).toHaveCount(1);
  });
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('no motion code loads and all content is visible', async ({ page }) => {
    const motionChunks = trackChunks(page, MOTION_CHUNK);
    await gotoHome(page);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).not.toHaveClass(/\blenis\b/);
    await scrollThroughPage(page);
    await expectAllRevealed(page);
    expect(await visibleFigureValues(page)).toEqual(FIGURE_VALUES);
    await expect(page.locator('#how-it-works')).not.toHaveAttribute('data-steps');
    await expect(page.locator('[data-gallery]')).not.toHaveAttribute('data-gallery-mode');
    expect(motionChunks).toEqual([]);
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('all content is visible and every guarantee detail is shown', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const row of ['01', '02', '03']) {
      await expect(page.locator(`#guarantee-${row}-panel .g-row__detail`)).toBeVisible();
    }
    await expect(page.locator('.strip')).toHaveCount(3);
    for (const strip of await page.locator('.strip').all()) await expect(strip).toBeVisible();
    await expect(page.locator('form[data-contact-form]')).toBeVisible();
  });

  test('the new sections show everything: figures, transcripts, use cases, answers', async ({
    page,
  }) => {
    await page.goto('/');
    expect(await visibleFigureValues(page)).toEqual(FIGURE_VALUES);
    await expect(page.locator('.step__line')).toHaveCount(10);
    for (const line of await page.locator('.step__line').all()) await expect(line).toBeVisible();
    await expect(page.locator('.case')).toHaveCount(5);
    for (const useCase of await page.locator('.case').all()) await expect(useCase).toBeVisible();
    for (const id of FAQ_IDS) {
      await expect(page.locator(`#faq-${id}-panel .faq-item__answer`)).toBeVisible();
    }
  });

  test('on small screens the nav sits inline instead of behind the menu button', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/');
    await expect(page.locator('[data-menu-toggle]')).toBeHidden();
    for (const name of NAV_LINKS) {
      await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
    }
  });
});

test.describe('WebGL scenes without WebGL', () => {
  test.use({ webgl: false });

  test('the static posters stay and the scene code never loads', async ({ page }) => {
    const sceneChunks = trackChunks(page, SCENE_CHUNK);
    await gotoHome(page);
    await page.waitForLoadState('networkidle');
    await scrollPast(page, '#how-it-works');

    await expect(page.locator('[data-hero-art] .poster')).toBeVisible();
    await expect(page.locator('[data-steps-art] .poster')).toBeVisible();
    await expect(page.locator('.hero__canvas, .steps__canvas')).toHaveCount(0);
    await expect(page.locator('[data-scene-ready]')).toHaveCount(0);
    expect(sceneChunks).toEqual([]);
  });
});

test.describe('WebGL scenes with WebGL', () => {
  test.use({ webgl: true });

  test('the hero scene renders and fades in over its poster', async ({ page, browserName }) => {
    // Positive control for the no-WebGL test: the chunk name it watches for is real.
    const sceneChunks = trackChunks(page, SCENE_CHUNK);
    await gotoHome(page);
    await requireWebGL2(page, browserName);

    const art = page.locator('[data-hero-art]');
    await expect(art).toHaveAttribute('data-scene-ready', 'true', { timeout: 30_000 });
    expect(sceneChunks).toHaveLength(1);
    await expect(art.locator('.hero__canvas')).toHaveCount(1);
    await expect
      .poll(() => art.locator('.hero__canvas').evaluate((el) => getComputedStyle(el).opacity))
      .toBe('1');
    await expect(art).toHaveAttribute('aria-hidden', 'true');
  });

  test('turning on reduced motion mid-visit brings the poster back', async ({
    page,
    browserName,
  }) => {
    await gotoHome(page);
    await requireWebGL2(page, browserName);
    const art = page.locator('[data-hero-art]');
    await expect(art).toHaveAttribute('data-scene-ready', 'true', { timeout: 30_000 });

    await page.emulateMedia({ reducedMotion: 'reduce' });

    await expect(art.locator('.hero__canvas')).toHaveCount(0);
    await expect(art).not.toHaveAttribute('data-scene-ready');
    await expect(art.locator('.poster')).toBeVisible();
    await expect(page.locator('html')).not.toHaveClass(/\blenis\b/);
  });

  test('the gate scene joins the steps stage on wide screens', async ({ page, browserName }) => {
    await gotoHome(page);
    await requireWebGL2(page, browserName);

    const stage = page.locator('[data-steps-art]');
    await scrollPast(page, '#how-it-works');
    await expect(stage).toHaveAttribute('data-scene-ready', 'true', { timeout: 30_000 });
    await expect(stage.locator('.steps__canvas')).toHaveCount(1);
    await expect(page.locator('.how__stage')).toHaveAttribute('aria-hidden', 'true');
  });

  test('small screens keep the steps poster', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoHome(page);
    await requireWebGL2(page, browserName);

    await scrollPast(page, '#how-it-works');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-steps-art] .poster')).toBeVisible();
    await expect(page.locator('.steps__canvas')).toHaveCount(0);
  });
});
