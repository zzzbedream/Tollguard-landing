import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { gotoHome } from './support/helpers';

/** Both accordions on the page share components/guarantees/accordion.ts and its contract. */
interface AccordionCase {
  readonly name: string;
  /** Id prefix: `${prefix}-${row}-trigger` and `${prefix}-${row}-panel`. */
  readonly prefix: string;
  readonly rows: readonly string[];
  readonly initiallyOpen: readonly string[];
  /** Copy inside each panel, used to check what rendering actually shows. */
  readonly content: string;
}

const ACCORDIONS: readonly AccordionCase[] = [
  {
    name: 'production guarantees',
    prefix: 'guarantee',
    rows: ['01', '02', '03'],
    initiallyOpen: ['01'],
    content: '.g-row__detail',
  },
  {
    name: 'questions',
    prefix: 'faq',
    rows: ['x402', 'assets', 'integration', 'replay', 'caching', 'open-source'],
    initiallyOpen: [],
    content: '.faq-item__answer',
  },
];

for (const accordion of ACCORDIONS) {
  const { prefix, rows } = accordion;
  const first = rows[0]!;
  const second = rows[1]!;
  const last = rows.at(-1)!;

  const trigger = (page: Page, row: string) => page.locator(`#${prefix}-${row}-trigger`);

  /** Visibility of a row's copy, as rendering sees it (hidden="until-found" included). */
  const contentIsVisible = (page: Page, row: string): Promise<boolean> =>
    page
      .locator(`#${prefix}-${row}-panel ${accordion.content}`)
      .evaluate((element) => element.checkVisibility());

  async function expectOpenRows(page: Page, open: readonly string[]): Promise<void> {
    for (const row of rows) {
      const isOpen = open.includes(row);
      await expect(trigger(page, row)).toHaveAttribute('aria-expanded', String(isOpen));
      await expect.poll(() => contentIsVisible(page, row)).toBe(isOpen);
    }
  }

  test.describe(`${accordion.name} accordion`, () => {
    test.beforeEach(async ({ page }) => {
      await gotoHome(page);
    });

    test('starts in its initial state and keeps at most one row open', async ({ page }) => {
      await expectOpenRows(page, accordion.initiallyOpen);
      await trigger(page, second).click();
      await expectOpenRows(page, [second]);
      await trigger(page, last).click();
      await expectOpenRows(page, [last]);
      await trigger(page, last).click();
      await expectOpenRows(page, []);
    });

    test('arrow keys, Home and End move between rows; Enter and Space toggle', async ({ page }) => {
      await trigger(page, first).focus();
      const moves: ReadonlyArray<readonly [string, string]> = [
        ['ArrowDown', second],
        ['End', last],
        ['ArrowDown', first],
        ['ArrowUp', last],
        ['Home', first],
        ['End', last],
      ];
      for (const [key, row] of moves) {
        await page.keyboard.press(key);
        await expect(trigger(page, row)).toBeFocused();
      }
      await page.keyboard.press('Enter');
      await expectOpenRows(page, [last]);
      await page.keyboard.press('Space');
      await expectOpenRows(page, []);
    });

    test('each panel is a region named by its trigger', async ({ page }) => {
      for (const row of rows) {
        const panel = page.locator(`#${prefix}-${row}-panel`);
        await expect(panel).toHaveAttribute('role', 'region');
        await expect(panel).toHaveAttribute('aria-labelledby', `${prefix}-${row}-trigger`);
        await expect(trigger(page, row)).toHaveAttribute('aria-controls', `${prefix}-${row}-panel`);
      }
    });
  });
}
