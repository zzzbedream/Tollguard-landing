import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { HEADER_COMPACT_PX, PALETTE } from './support/constants';
import { expect, test } from './support/fixtures';
import { gotoHome, mockWeb3Forms, tabTo } from './support/helpers';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** WCAG 2.2 A / AA violations of any impact, reduced to what a failure message needs. */
async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }));
}

test.describe('accessibility (axe, WCAG 2.2 A/AA)', () => {
  // Static rendering: no reveal is mid-animation while axe measures contrast.
  test.use({ reducedMotion: 'reduce' });

  test.beforeEach(async ({ page }) => {
    await gotoHome(page);
  });

  test('on first load', async ({ page }) => {
    expect(await axeViolations(page)).toEqual([]);
  });

  test('with each guarantee row open', async ({ page }) => {
    for (const row of ['02', '03']) {
      await page.locator(`#guarantee-${row}-trigger`).click();
      expect(await axeViolations(page)).toEqual([]);
    }
  });

  test('with the first and the last question open', async ({ page }) => {
    for (const id of ['x402', 'open-source']) {
      await page.locator(`#faq-${id}-trigger`).click();
      await expect(page.locator(`#faq-${id}-trigger`)).toHaveAttribute('aria-expanded', 'true');
      expect(await axeViolations(page)).toEqual([]);
    }
  });

  test('on a small screen, with the use cases as a swipe row', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    // The wide layout drops the row's tab stop; the media query's change event, which can land after
    // the resize, brings it back.
    await expect(page.getByRole('region', { name: 'Use cases' })).toHaveAttribute('tabindex', '0');
    expect(await axeViolations(page)).toEqual([]);
  });

  test('with form errors shown', async ({ page }) => {
    await page.locator('[data-submit]').click();
    await expect(page.locator('#contact-name-error')).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test('with the confirmation shown', async ({ page }) => {
    await mockWeb3Forms(page, { status: 200 });
    await page.locator('#contact-name').fill('Ada Lovelace');
    await page.locator('#contact-email').fill('ada@example.com');
    await page.locator('#contact-question').fill('How does settlement work in USDCx?');
    await page.locator('[data-submit]').click();
    await expect(page.locator('[data-contact-success]')).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test('with the mobile menu open', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.getByRole('button', { name: 'MENU' }).click();
    await expect(page.getByRole('link', { name: 'PROTOCOL', exact: true })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });
});

test.describe('accessibility with motion allowed (axe, WCAG 2.2 A/AA)', () => {
  test('before the manifesto statement lights up', async ({ page }) => {
    await gotoHome(page);
    await expect(page.locator('html')).toHaveClass(/\blenis\b/);
    // The word scrub has split the statement and dimmed the words the reader has not reached.
    const firstWord = page.locator('[data-scrub-words] > *').first();
    await expect
      .poll(() => firstWord.evaluate((word) => Number(getComputedStyle(word).opacity)))
      .toBeLessThan(1);
    expect(await axeViolations(page)).toEqual([]);
  });
});

test.describe('keyboard focus', () => {
  test.beforeEach(async ({ page }) => {
    await gotoHome(page);
  });

  test('shows the 2px ring in each theme', async ({ page }) => {
    const ringOf = (selector: string) =>
      page.locator(selector).evaluate((element) => {
        const style = getComputedStyle(element);
        return { style: style.outlineStyle, width: style.outlineWidth, color: style.outlineColor };
      });

    await tabTo(page, page.locator('#guarantee-01-trigger'));
    expect(await ringOf('#guarantee-01-trigger')).toEqual({
      style: 'solid',
      width: '2px',
      color: PALETTE.signalOnLight,
    });

    await tabTo(page, page.locator('#contact-name'));
    expect(await ringOf('#contact-name')).toEqual({
      style: 'solid',
      width: '2px',
      color: PALETTE.signal,
    });
  });

  test('is never hidden under the fixed header, moving down or up', async ({ page }) => {
    const topOf = (selector: string) =>
      page.locator(selector).evaluate((element) => element.getBoundingClientRect().top);

    await tabTo(page, page.locator('#guarantee-01-trigger'));
    expect(await topOf('#guarantee-01-trigger')).toBeGreaterThanOrEqual(HEADER_COMPACT_PX - 1);

    await page.locator('[data-submit]').focus();
    await tabTo(page, page.locator('#guarantee-03-trigger'), { backwards: true });
    expect(await topOf('#guarantee-03-trigger')).toBeGreaterThanOrEqual(HEADER_COMPACT_PX - 1);
  });
});
