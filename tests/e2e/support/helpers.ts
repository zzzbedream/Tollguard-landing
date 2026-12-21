import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { E2E_WEB3FORMS_ENDPOINT, HEADER_COMPACT_PX } from './constants';

export async function gotoHome(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** Waits two animation frames so scroll listeners (nav theme, ScrollTrigger) have run. */
async function settleFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

/** Scrolls instantly so the element's top edge sits `offset` px above the viewport's top. */
export async function scrollPast(page: Page, selector: string, offset = 100): Promise<void> {
  await page.evaluate(
    ({ target, by }) => {
      const element = document.querySelector(target);
      if (!element) throw new Error(`No element matches ${target}`);
      const top = element.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + by, behavior: 'instant' });
    },
    { target: selector, by: offset },
  );
  await settleFrames(page);
}

/** Steps through the whole page, a frame per step, so every scroll-triggered reveal fires. */
export async function scrollThroughPage(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const frame = (): Promise<void> =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
    const step = Math.max(200, Math.round(window.innerHeight * 0.6));
    const end = document.documentElement.scrollHeight;
    for (let y = 0; y <= end; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await frame();
    }
    window.scrollTo({ top: end, behavior: 'instant' });
    await frame();
  });
}

/** How far (px) the element's top edge is from the bottom of the compact header. */
export async function distanceFromHeader(page: Page, selector: string): Promise<number> {
  const top = await page
    .locator(selector)
    .evaluate((element) => element.getBoundingClientRect().top);
  return Math.round(Math.abs(top - HEADER_COMPACT_PX));
}

/**
 * Whether Tab moves focus to links in this browser. WebKit follows Safari's default and never
 * does: its Tab visits form controls and buttons only. Probed on a scratch page of the same
 * context, so the page under test keeps its focus and history.
 */
export async function tabReachesLinks(page: Page): Promise<boolean> {
  const probe = await page.context().newPage();
  try {
    await probe.setContent('<a href="#probe">probe</a>');
    await probe.keyboard.press('Tab');
    return await probe.evaluate(() => document.activeElement instanceof HTMLAnchorElement);
  } finally {
    await probe.close();
  }
}

/**
 * Waits until the page stops scrolling. Moving focus can start a smooth scroll (WebKit honours
 * scroll-behavior: smooth for it), so positions are only final once scrollY holds still.
 */
export async function settleScroll(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const before = window.scrollY;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return window.scrollY === before;
      }),
    )
    .toBe(true);
}

/**
 * Presses Tab (or Shift+Tab) until `target` has focus, then lets the focus scroll finish.
 * WebKit can start that scroll a few frames after focus moves, when scrollY still holds still,
 * so the target must first be in the viewport before the scroll counts as settled.
 */
export async function tabTo(
  page: Page,
  target: Locator,
  { backwards = false, maxPresses = 40 } = {},
): Promise<void> {
  for (let press = 0; press < maxPresses; press += 1) {
    await page.keyboard.press(backwards ? 'Shift+Tab' : 'Tab');
    if (await target.evaluate((element) => element === document.activeElement)) {
      await expect(target).toBeInViewport();
      await settleScroll(page);
      return;
    }
  }
  throw new Error(`Focus never reached the target after ${maxPresses} presses`);
}

/**
 * Polls until no element is still hidden or displaced by a scroll reveal: reveal blocks, split
 * headings, the manifesto's scrubbed words and the "How it works" transcript lines.
 */
export async function expectAllRevealed(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const isIdentity = (transform: string): boolean =>
            transform === 'none' || transform === 'matrix(1, 0, 0, 1, 0, 0)';
          const isUnclipped = (clipPath: string): boolean =>
            ['none', 'inset(0%)', 'inset(0px)'].includes(clipPath);
          const nodes = document.querySelectorAll<HTMLElement>(
            '[data-reveal], [data-split], [data-split] *, [data-scrub-words] *, .step__line',
          );
          return Array.from(nodes)
            .filter((element) => {
              const style = getComputedStyle(element);
              return (
                style.opacity !== '1' ||
                !isIdentity(style.transform) ||
                !isUnclipped(style.clipPath)
              );
            })
            .map((element) => `${element.tagName.toLowerCase()}.${element.className}`);
        }),
      { timeout: 10_000, message: 'elements still hidden by a scroll reveal' },
    )
    .toEqual([]);
}

/**
 * The value each manifesto figure shows on screen: for every digit window, the strip cell that
 * sits in it (the strips hold 0–9 twice and are moved by CSS or by the roll).
 */
export function visibleFigureValues(page: Page): Promise<string[]> {
  return page.locator('[data-odometer]').evaluateAll((figures) =>
    figures.map((figure) => {
      const parts = Array.from(figure.querySelector('.figure__digits')?.children ?? []);
      return parts
        .map((part) => {
          if (!part.classList.contains('figure__cell')) return part.textContent ?? '';
          const windowTop = part.getBoundingClientRect().top;
          const shown = Array.from(part.querySelectorAll('.figure__digit')).find(
            (digit) => Math.abs(digit.getBoundingClientRect().top - windowTop) < 1,
          );
          return shown?.textContent ?? '?';
        })
        .join('');
    }),
  );
}

export interface Web3FormsReply {
  readonly status?: number;
  readonly body?: unknown;
  /** Make the request fail at the network level instead of answering it. */
  readonly abort?: boolean;
}

export interface Web3FormsMock {
  /** JSON bodies of the POSTs received so far. */
  readonly posts: readonly unknown[];
  /** Lets a held reply go out (see `hold`). */
  readonly release: () => void;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Accept, Content-Type',
};

/**
 * Intercepts the Web3Forms endpoint, CORS preflight included. With `hold`, the reply waits for
 * `release()`, so a spec can assert the pending state without racing a timer.
 */
export async function mockWeb3Forms(
  page: Page,
  reply: Web3FormsReply,
  { hold = false } = {},
): Promise<Web3FormsMock> {
  const posts: unknown[] = [];
  let release: () => void = () => undefined;
  const released = hold
    ? new Promise<void>((resolve) => {
        release = resolve;
      })
    : Promise.resolve();

  await page.route(`${E2E_WEB3FORMS_ENDPOINT}**`, async (route: Route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS_HEADERS });
      return;
    }
    posts.push(request.postDataJSON());
    await released;
    if (reply.abort) {
      await route.abort('failed');
      return;
    }
    const status = reply.status ?? 200;
    await route.fulfill({
      status,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify(
        reply.body ?? {
          success: status < 400,
          message: status < 400 ? 'Email sent successfully!' : 'Rejected',
        },
      ),
    });
  });

  return { posts, release: () => release() };
}
