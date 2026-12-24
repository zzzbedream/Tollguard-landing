import { ALLOWED_FONT_SIZES, PALETTE } from './support/constants';
import { expect, test } from './support/fixtures';
import { gotoHome } from './support/helpers';

/** Obsidian & Signal brand guardrails, checked against what the browser actually renders. */
test.describe('brand guardrails', () => {
  test.beforeEach(async ({ page }) => {
    await gotoHome(page);
  });

  test('only in-page links, and no repository links, clone commands or URLs in the text', async ({
    page,
  }) => {
    const hrefs = await page
      .locator('a[href]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs.filter((href) => !href.startsWith('#'))).toEqual([]);

    const text = (await page.locator('body').textContent()) ?? '';
    expect(text).not.toMatch(/github/i);
    expect(text).not.toMatch(/git clone/i);
    expect(text).not.toMatch(/https?:\/\//i);
    expect(text).not.toMatch(/www\./i);
  });

  test('text on signal orange is always dark ink', async ({ page }) => {
    const report = await page.evaluate(
      ({ signal, ink }) => {
        const offenders: string[] = [];
        let checked = 0;
        document.querySelectorAll<HTMLElement>('body *').forEach((element) => {
          if (getComputedStyle(element).backgroundColor !== signal) return;
          if (!element.textContent?.trim()) return;
          checked += 1;
          [element, ...element.querySelectorAll<HTMLElement>('*')].forEach((node) => {
            const color = getComputedStyle(node).color;
            if (color !== ink)
              offenders.push(`${node.tagName.toLowerCase()}.${node.className}: ${color}`);
          });
        });
        return { checked, offenders };
      },
      { signal: PALETTE.signal, ink: PALETTE.ink },
    );
    // Skip link, header CTA, SELLER GATE badge and the submit button.
    expect(report.checked).toBeGreaterThanOrEqual(4);
    expect(report.offenders).toEqual([]);
  });

  test('the light section never uses the dark-mode orange for text', async ({ page }) => {
    const offenders = await page.locator('[data-theme="light"]').evaluateAll(
      (sections, signal) =>
        sections.flatMap((section) =>
          Array.from(section.querySelectorAll<HTMLElement>('*'))
            .filter((element) => element.textContent?.trim())
            .filter((element) => getComputedStyle(element).color === signal)
            .map((element) => `${element.tagName.toLowerCase()}.${element.className}`),
        ),
      PALETTE.signal,
    );
    expect(offenders).toEqual([]);
  });

  test('every text uses the 12 / 14 / 16 / 24 / 40 px scale', async ({ page }) => {
    const sizes = await page.evaluate(() => {
      const hasOwnText = (element: Element): boolean =>
        Array.from(element.childNodes).some(
          (node) => node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim()),
        );
      const entryControls = 'input:not([type="hidden"]), textarea, select';
      return Array.from(document.querySelectorAll('body *'))
        .filter((element) => hasOwnText(element) || element.matches(entryControls))
        .map((element) => ({
          element: `${element.tagName.toLowerCase()}.${element.className}`,
          size: Number.parseFloat(getComputedStyle(element).fontSize),
        }));
    });
    expect(sizes.length).toBeGreaterThan(30);
    expect(sizes.filter(({ size }) => !ALLOWED_FONT_SIZES.includes(size))).toEqual([]);
  });

  test('x402, sBTC and USDCx keep their exact casing', async ({ page }) => {
    const transforms = await page.evaluate(() =>
      Array.from(document.querySelectorAll('body *'))
        .filter((element) =>
          Array.from(element.childNodes).some(
            (node) =>
              node.nodeType === Node.TEXT_NODE && /x402|sBTC|USDCx/.test(node.textContent ?? ''),
          ),
        )
        .map((element) => ({
          text: element.textContent?.trim().slice(0, 40),
          transform: getComputedStyle(element).textTransform,
        })),
    );
    expect(transforms.length).toBeGreaterThanOrEqual(5);
    expect(transforms.filter(({ transform }) => transform !== 'none')).toEqual([]);

    const rendered = await page.locator('body').innerText();
    for (const token of ['x402', 'sBTC', 'USDCx']) expect(rendered).toContain(token);
    expect(rendered).not.toMatch(/X402|SBTC|USDCX/);
  });

  test('the footer is plain text, with no logo beside the attribution', async ({ page }) => {
    const footer = page.locator('footer');
    await expect(footer).toHaveText('Built on Stacks · Settled in sBTC');
    await expect(footer.locator('img, svg, picture, canvas, video, object')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(/endowment/i);
  });

  test('the only image on the page is the Tollguard logo', async ({ page }) => {
    const images = page.locator('img');
    await expect(images).toHaveCount(1);
    await expect(images.first()).toHaveAttribute('alt', 'Tollguard');
  });
});
