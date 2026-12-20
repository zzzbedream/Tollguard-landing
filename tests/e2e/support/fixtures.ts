import { test as base, expect, type ConsoleMessage } from '@playwright/test';
import { E2E_FORMSPREE_ENDPOINT } from './constants';

/**
 * Every spec imports `test` from here. It fails a test on any console error, uncaught exception
 * or Content-Security-Policy violation. The one expected console error is the browser's own
 * "Failed to load resource" line when a spec makes the mocked Formspree endpoint fail.
 *
 * WebGL is off unless a spec opts in with `test.use({ webgl: true })`: the page then shows its
 * static poster, exactly as for visitors without WebGL. Dozens of parallel pages each starting
 * the Three.js scene exhaust the GPU process and fail unrelated tests, so only the spec that
 * checks the scene pays for it.
 */

function isMockedFormspreeFailure(message: ConsoleMessage): boolean {
  return (
    message.location().url.startsWith(E2E_FORMSPREE_ENDPOINT) ||
    message.text().includes(E2E_FORMSPREE_ENDPOINT)
  );
}

interface Fixtures {
  /** Option: let the page create WebGL contexts. Off by default. */
  readonly webgl: boolean;
  readonly withoutWebGL: void;
  readonly pageProblems: readonly string[];
}

export const test = base.extend<Fixtures>({
  webgl: [false, { option: true }],
  withoutWebGL: [
    async ({ page, webgl }, use) => {
      if (!webgl) {
        await page.addInitScript(() => {
          const getContext = HTMLCanvasElement.prototype.getContext;
          Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
            configurable: true,
            value(
              this: HTMLCanvasElement,
              type: string,
              options?: CanvasRenderingContext2DSettings,
            ) {
              if (type.includes('webgl')) return null;
              return getContext.call(this, type as '2d', options);
            },
          });
        });
      }
      await use();
    },
    { auto: true },
  ],
  pageProblems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' && !isMockedFormspreeFailure(message)) {
          problems.push(`console error: ${message.text()}`);
        }
      });
      page.on('pageerror', (error) => problems.push(`uncaught exception: ${error.message}`));
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) => {
          console.error(
            `CSP violation: ${event.violatedDirective} blocked ${event.blockedURI || 'inline code'}`,
          );
        });
      });
      await use(problems);
      expect(problems, 'console errors, uncaught exceptions or CSP violations').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
