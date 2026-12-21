import type { Page } from '@playwright/test';
import { E2E_WEB3FORMS_ACCESS_KEY } from './support/constants';
import { expect, test } from './support/fixtures';
import { gotoHome, mockWeb3Forms } from './support/helpers';

const VALID = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  project: 'Analytical Engine API',
  question: 'How do I gate one endpoint with x402 and settle in sBTC?',
} as const;

async function fillForm(page: Page, values: typeof VALID = VALID): Promise<void> {
  await page.locator('#contact-name').fill(values.name);
  await page.locator('#contact-email').fill(values.email);
  await page.locator('#contact-project').fill(values.project);
  await page.locator('#contact-question').fill(values.question);
}

const submit = (page: Page) => page.locator('[data-submit]');

test.describe('contact form', () => {
  test.beforeEach(async ({ page }) => {
    await gotoHome(page);
  });

  test('an empty submit shows inline errors and focuses the first invalid field', async ({
    page,
  }) => {
    await submit(page).click();

    const expected = [
      ['name', 'Enter your name.'],
      ['email', 'Enter your email address.'],
      ['question', 'Write your question.'],
    ] as const;
    for (const [field, message] of expected) {
      const control = page.locator(`#contact-${field}`);
      const error = page.locator(`#contact-${field}-error`);
      await expect(error).toBeVisible();
      await expect(error.locator('[data-error-text]')).toHaveText(message);
      await expect(control).toHaveAttribute('aria-invalid', 'true');
      await expect(control).toHaveAttribute('aria-describedby', `contact-${field}-error`);
    }
    await expect(page.locator('#contact-project-error')).toBeHidden();
    await expect(page.locator('#contact-name')).toBeFocused();

    await page.locator('#contact-name').fill(VALID.name);
    await expect(page.locator('#contact-name-error')).toBeHidden();
    await expect(page.locator('#contact-name')).not.toHaveAttribute('aria-invalid');
  });

  test('a successful inquiry shows the pending state, then the confirmation', async ({ page }) => {
    const web3forms = await mockWeb3Forms(page, { status: 200 }, { hold: true });
    await fillForm(page);
    await submit(page).click();

    await expect(page.locator('[data-submit-label]')).toHaveText('SENDING…');
    await expect(page.locator('form[data-contact-form]')).toHaveAttribute('aria-busy', 'true');
    await expect(submit(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('[data-form-status]')).toHaveText('Sending your inquiry…');

    web3forms.release();

    const success = page.locator('[data-contact-success]');
    await expect(success).toBeVisible();
    await expect(success).toBeFocused();
    await expect(page.getByRole('group', { name: '200 · INQUIRY RECEIVED' })).toBeFocused();
    await expect(success).toContainText('200 · INQUIRY RECEIVED');
    await expect(page.locator('[data-success-detail]')).toHaveText(
      'Thanks, Ada Lovelace. We’ll reply to ada@example.com.',
    );
    await expect(page.locator('form[data-contact-form]')).toBeHidden();
    expect(web3forms.posts).toEqual([
      {
        access_key: E2E_WEB3FORMS_ACCESS_KEY,
        subject: 'Tollguard inquiry',
        from_name: 'Tollguard',
        name: VALID.name,
        email: VALID.email,
        project: VALID.project,
        message: VALID.question,
        botcheck: '',
      },
    ]);
  });

  test('a rejected inquiry explains why and keeps every value', async ({ page }) => {
    await mockWeb3Forms(page, {
      status: 422,
      body: { errors: [{ field: 'email', code: 'TYPE_EMAIL', message: 'should be an email' }] },
    });
    await fillForm(page);
    await submit(page).click();

    await expect(page.locator('[data-form-alert]')).toHaveText(
      'The inquiry service couldn’t accept this message. Please review it and try again.',
    );
    await expect(page.locator('#contact-email-error [data-error-text]')).toHaveText(
      'Should be an email.',
    );
    await expect(page.locator('#contact-email')).toBeFocused();
    await expect(page.locator('#contact-name')).toHaveValue(VALID.name);
    await expect(page.locator('#contact-email')).toHaveValue(VALID.email);
    await expect(page.locator('#contact-project')).toHaveValue(VALID.project);
    await expect(page.locator('#contact-question')).toHaveValue(VALID.question);
    await expect(page.locator('[data-contact-success]')).toBeHidden();
    await expect(page.locator('[data-submit-label]')).toHaveText('SEND INQUIRY');
  });

  test('a network failure says so and keeps the form', async ({ page }) => {
    await mockWeb3Forms(page, { abort: true });
    await fillForm(page);
    await submit(page).click();

    await expect(page.locator('[data-form-alert]')).toHaveText(
      'We couldn’t reach the inquiry service. Check your connection and try again.',
    );
    await expect(page.locator('form[data-contact-form]')).toBeVisible();
    await expect(page.locator('form[data-contact-form]')).not.toHaveAttribute('aria-busy');
    await expect(page.locator('#contact-question')).toHaveValue(VALID.question);
  });

  test('the spam trap is out of the tab order', async ({ page }) => {
    await page.locator('#contact-question').focus();
    await page.keyboard.press('Tab');
    await expect(submit(page)).toBeFocused();
    await expect(page.locator('#contact-gotcha')).toBeHidden();
  });
});
