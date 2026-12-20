import { expect, test } from './support/fixtures';
import { distanceFromHeader, gotoHome, scrollPast, tabReachesLinks } from './support/helpers';

/** Each in-page link, the element it must bring under the header, and the nav item it marks. */
const NAV_TARGETS = [
  { link: 'PROTOCOL', target: 'protocol', current: 'PROTOCOL' },
  { link: 'ECOSYSTEM', target: 'ecosystem', current: 'ECOSYSTEM' },
  { link: 'ABOUT US', target: 'about', current: 'ABOUT US' },
  { link: 'CONTACT US', target: 'contact', current: 'ABOUT US' },
] as const;

test.describe('page structure', () => {
  test.beforeEach(async ({ page }) => {
    await gotoHome(page);
  });

  test('renders the hero copy from the brief', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'THE PAYMENT GATE FOR AI AGENTS.',
    );
    await expect(page.locator('.hero__cue')).toHaveText('SCROLL // x402 PROTOCOL');
    await expect(page.locator('.hero__descriptor')).toHaveText(
      'Open-source x402 middleware on Stacks. Turn agent traffic into real sBTC & USDCx utility.',
    );
  });

  test('renders the copy of every section', async ({ page }) => {
    const protocol = page.locator('#protocol');
    await expect(protocol.locator('.guarantees__label')).toHaveText('[01] PRODUCTION GUARANTEES');
    await expect(protocol.getByRole('heading', { level: 2 })).toHaveText(
      'Built for independent APIs.',
    );
    await expect(protocol.locator('.g-row__title')).toHaveText([
      '1:1 Response Lock',
      'Zero Cache Leakage',
      'Clear Settlement',
    ]);
    await expect(protocol.locator('.g-row__summary')).toHaveText([
      'Each payment unlocks exactly one response',
      'Paid content isn’t leaked through caches',
      'Settlement status is always clear in sBTC & USDCx',
    ]);

    const ecosystem = page.locator('#ecosystem');
    await expect(ecosystem.getByRole('heading', { level: 2 })).toHaveText(
      'Closing the seller-side gap on Stacks.',
    );
    await expect(ecosystem.locator('.ecosystem__tag')).toHaveText(
      'Stacks-Native Data Providers → LATAM API Businesses',
    );
    await expect(ecosystem.locator('.strip__label')).toHaveText([
      '01 · BUYER SPENDING —',
      '02 · SELLER MIDDLEWARE —',
      '03 · AGENT-TO-AGENT ESCROW',
    ]);
    await expect(ecosystem.locator('.strip__name')).toHaveText(['AgentPay', 'TOLLGUARD']);
    await expect(ecosystem.locator('.strip--highlight .strip__badge')).toHaveText('SELLER GATE');

    const about = page.locator('#about');
    await expect(about.locator('.about__label')).toHaveText('[02] ABOUT US');
    await expect(about.locator('#about-heading')).toHaveText(
      'Open infrastructure for the agent economy.',
    );
    await expect(about.locator('.about__body')).toHaveText(
      'We build open-source middleware on Stacks so independent data providers and LATAM API businesses can monetize AI agent traffic in sBTC and USDCx safely in production.',
    );
    await expect(page.locator('#contact-heading')).toHaveText('CONTACT US // ASK YOUR QUESTIONS');
    await expect(page.locator('footer')).toHaveText(
      'Built on Stacks · Settled in sBTC · Supported by the Stacks Endowment',
    );
  });

  test('renders the manifesto, the steps, the use cases and the questions', async ({ page }) => {
    const manifesto = page.locator('#manifesto');
    await expect(manifesto.locator('.manifesto__label')).toHaveText('WHY NOW // AGENT TRAFFIC');
    await expect(manifesto.getByRole('heading', { level: 2 })).toHaveText(
      'AI agents don’t sign contracts or wait for invoices. They pay for each request, the moment they make it.',
    );
    await expect(manifesto.getByRole('list', { name: 'Tollguard in four numbers' })).toBeVisible();
    await expect(manifesto.locator('.figure__value .sr-only')).toHaveText(['402', '1:1', '0', '2']);
    await expect(manifesto.locator('.figure__label')).toHaveText([
      'PAYMENT REQUIRED',
      'PAYMENT TO RESPONSE',
      'PAID RESPONSES CACHED',
      'FRAMEWORK ADAPTERS',
    ]);

    const how = page.locator('#how-it-works');
    await expect(how.locator('.how__label')).toHaveText('HOW IT WORKS // x402');
    await expect(how.getByRole('heading', { level: 2 })).toHaveText(
      'One request. One price. One response.',
    );
    await expect(how.getByRole('list', { name: 'The x402 exchange, step by step' })).toBeVisible();
    await expect(how.locator('.step__title')).toHaveText(['Request', 'Price', 'Pay', 'Release']);
    await expect(how.locator('.step__line').first()).toHaveText('→ GET /v1/quotes HTTP/1.1');
    await expect(how.locator('.step__line--response')).toHaveText([
      '← 402 Payment Required',
      '← 200 OK',
    ]);
    // The x402 v2 headers, as the app sends them.
    for (const header of ['PAYMENT-REQUIRED:', 'PAYMENT-SIGNATURE:', 'PAYMENT-RESPONSE:']) {
      await expect(how.locator('.step__line', { hasText: header })).toHaveCount(1);
    }
    await expect(how.locator('.step__line', { hasText: 'X-PAYMENT' })).toHaveCount(0);

    const useCases = page.locator('#use-cases');
    await expect(useCases.locator('.use-cases__label')).toHaveText('WHO IT’S FOR // SELLERS');
    await expect(useCases.getByRole('heading', { level: 2 })).toHaveText(
      'Any API an agent would pay to call.',
    );
    await expect(useCases.getByRole('region', { name: 'Use cases' })).toBeVisible();
    await expect(useCases.locator('.case__title')).toHaveText([
      'Market data APIs',
      'LATAM fintech APIs',
      'AI inference endpoints',
      'Research datasets',
      'Stacks-native data providers',
    ]);

    const faq = page.locator('#faq');
    await expect(faq.locator('.faq__label')).toHaveText('QUESTIONS // x402, sBTC & USDCx');
    await expect(faq.getByRole('heading', { level: 2 })).toHaveText(
      'Before you put a price on your API.',
    );
    await expect(faq.locator('.faq-item__question')).toHaveText([
      'What is x402?',
      'Which assets can agents pay with?',
      'Do I have to change my API?',
      'What stops a payment from being used twice?',
      'Can paid responses leak through a CDN?',
      'Is Tollguard open source?',
    ]);
  });

  test('the sections follow the dark, light, dark rhythm in page order', async ({ page }) => {
    const order = await page
      .locator('main > section')
      .evaluateAll((sections) =>
        sections.map((section) => `${section.id}:${section.getAttribute('data-theme')}`),
      );
    expect(order).toEqual([
      'top:dark',
      'manifesto:dark',
      'how-it-works:dark',
      'protocol:light',
      'ecosystem:dark',
      'use-cases:light',
      'faq:dark',
      'about:dark',
    ]);
  });

  test('renders the contact form fields from the brief', async ({ page }) => {
    const fields = [
      { id: 'contact-name', label: 'Name (required)', placeholder: 'Your name' },
      { id: 'contact-email', label: 'Email (required)', placeholder: 'you@company.com' },
      { id: 'contact-project', label: 'API or project (optional)', placeholder: 'Project name' },
      {
        id: 'contact-question',
        label: 'Questions about x402, sBTC, or USDCx integration (required)',
        placeholder: 'Write your question here...',
      },
    ];
    for (const field of fields) {
      await expect(page.locator(`label[for="${field.id}"]`)).toHaveText(field.label);
      await expect(page.locator(`#${field.id}`)).toHaveAttribute('placeholder', field.placeholder);
    }
    await expect(page.locator('#contact-name')).toHaveAttribute('required', '');
    await expect(page.locator('#contact-email')).toHaveAttribute('required', '');
    await expect(page.locator('#contact-project')).not.toHaveAttribute('required');
    await expect(page.locator('#contact-question')).toHaveAttribute('required', '');
    await expect(page.locator('[data-submit]')).toHaveText('SEND INQUIRY');
  });

  test('in-page links land each section under the header and move focus there', async ({
    page,
  }) => {
    for (const item of NAV_TARGETS) {
      await page.getByRole('link', { name: item.link, exact: true }).click();
      await expect
        .poll(() => distanceFromHeader(page, `#${item.target}`), {
          timeout: 10_000,
          message: `#${item.target} should stop right under the header`,
        })
        .toBeLessThanOrEqual(2);
      await expect(page.locator(`#${item.target}`)).toBeFocused();
      await expect(page).toHaveURL(new RegExp(`#${item.target}$`));
      await expect(page.getByRole('link', { name: item.current, exact: true })).toHaveAttribute(
        'aria-current',
        'true',
      );
    }
  });

  test('the header reflects the section beneath it and compacts on scroll', async ({ page }) => {
    const header = page.locator('[data-site-header]');
    await expect(header).toHaveAttribute('data-section-theme', 'dark');
    await expect(header).toHaveAttribute('data-compact', 'false');

    await scrollPast(page, '#protocol');
    await expect(header).toHaveAttribute('data-section-theme', 'light');
    await expect(header).toHaveAttribute('data-compact', 'true');

    await scrollPast(page, '#ecosystem');
    await expect(header).toHaveAttribute('data-section-theme', 'dark');

    await scrollPast(page, '#use-cases');
    await expect(header).toHaveAttribute('data-section-theme', 'light');

    await scrollPast(page, '#faq');
    await expect(header).toHaveAttribute('data-section-theme', 'dark');
  });

  test('the skip link is the first tab stop and moves focus to the main content', async ({
    page,
  }) => {
    const skipLink = page.getByRole('link', { name: 'Skip to content' });
    if (await tabReachesLinks(page)) {
      await page.keyboard.press('Tab');
    } else {
      test.info().annotations.push({
        type: 'note',
        description: 'Tab never reaches links in this browser; the skip link was focused directly.',
      });
      await skipLink.focus();
    }
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
  });
});
