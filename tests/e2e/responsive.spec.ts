import { expect, test } from './support/fixtures';
import { distanceFromHeader, gotoHome, scrollPast, scrollThroughPage } from './support/helpers';

const OVERFLOW_WIDTHS = [320, 375, 768, 1024, 1440, 1920];
const SNAPSHOT_WIDTHS = [320, 768, 1024, 1440];

test.describe('responsive layout', () => {
  for (const width of OVERFLOW_WIDTHS) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHome(page);
      await scrollThroughPage(page);
      const overflowing = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth;
        return {
          scrollWidth: document.documentElement.scrollWidth,
          limit,
          elements: Array.from(document.querySelectorAll<HTMLElement>('body *'))
            .filter((element) => element.getBoundingClientRect().right > limit + 1)
            // The gallery track overflows its own viewport by design (swipe row, pinned slide).
            .filter(
              (element) =>
                element.closest('.hero, .sr-only, .skip-link, .gallery__viewport') === null,
            )
            .map((element) => `${element.tagName.toLowerCase()}.${element.className}`),
        };
      });
      expect(overflowing.elements).toEqual([]);
      expect(overflowing.scrollWidth).toBeLessThanOrEqual(overflowing.limit);
    });
  }
});

test.describe('use-case gallery', () => {
  test('small screens get a focusable swipe row that scrolls with the keyboard', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await gotoHome(page);
    const viewport = page.getByRole('region', { name: 'Use cases' });
    await expect(viewport).toHaveAttribute('tabindex', '0');
    const sizes = await viewport.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(sizes.scrollWidth).toBeGreaterThan(sizes.clientWidth);

    await viewport.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => viewport.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  });

  test('wide screens pin the gallery and slide the cards in as the page scrolls', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoHome(page);
    const gallery = page.locator('[data-gallery]');
    await expect(gallery).toHaveAttribute('data-gallery-mode', 'pinned');
    // The pinned viewport never scrolls itself, so it is no tab stop here.
    await expect(page.getByRole('region', { name: 'Use cases' })).not.toHaveAttribute('tabindex');
    const distance = await gallery.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).getPropertyValue('--gallery-distance')),
    );
    expect(distance).toBeGreaterThan(0);

    const lastCardRight = () =>
      page
        .locator('.case')
        .last()
        .evaluate((element) => element.getBoundingClientRect().right);
    await scrollPast(page, '[data-gallery]', 0);
    expect(await lastCardRight()).toBeGreaterThan(1440);
    await scrollPast(page, '[data-gallery]', distance);
    await expect.poll(lastCardRight).toBeLessThanOrEqual(1440);
  });

  // The pinned frame is one screen tall and clips what does not fit: short windows keep the grid.
  test('short wide windows keep the grid and pin once the window is tall enough', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 600 });
    await gotoHome(page);
    await expect(page.locator('html')).toHaveClass(/\blenis\b/);
    const gallery = page.locator('[data-gallery]');
    await expect(gallery).not.toHaveAttribute('data-gallery-mode');
    for (const useCase of await page.locator('.case').all()) await expect(useCase).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(gallery).toHaveAttribute('data-gallery-mode', 'pinned');
  });
});

test.describe('mobile menu', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test('opens, closes with Escape and gives focus back to the button', async ({ page }) => {
    await gotoHome(page);
    const toggle = page.getByRole('button', { name: 'MENU' });
    const protocolLink = page.getByRole('link', { name: 'PROTOCOL', exact: true });

    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(protocolLink).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(protocolLink).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
    await expect(protocolLink).toBeHidden();
  });

  test('choosing a link closes the menu and lands the section under the header', async ({
    page,
  }) => {
    await gotoHome(page);
    const toggle = page.getByRole('button', { name: 'MENU' });
    await toggle.click();
    await page.getByRole('link', { name: 'ECOSYSTEM', exact: true }).click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect
      .poll(() => distanceFromHeader(page, '#ecosystem'), { timeout: 10_000 })
      .toBeLessThanOrEqual(2);
  });

  test('from 768px the nav is inline and the menu button is gone', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await gotoHome(page);
    await expect(page.getByRole('button', { name: 'MENU' })).toBeHidden();
    await expect(page.getByRole('link', { name: 'PROTOCOL', exact: true })).toBeVisible();
  });
});

test.describe('full-page snapshots for visual review', () => {
  test.use({ reducedMotion: 'reduce' });

  for (const width of SNAPSHOT_WIDTHS) {
    test(`at ${width}px`, async ({ page, browserName }, testInfo) => {
      test.skip(browserName !== 'chromium', 'reviewed once, in Chromium');
      await page.setViewportSize({ width, height: 900 });
      await gotoHome(page);
      await page.screenshot({
        path: testInfo.outputPath(`landing-${width}.png`),
        fullPage: true,
        animations: 'disabled',
        mask: [page.locator('.hero__canvas, .steps__canvas')],
      });
    });
  }
});
