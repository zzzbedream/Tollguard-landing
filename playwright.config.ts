import { defineConfig, devices } from '@playwright/test';
import { E2E_PORT, E2E_WEB3FORMS_ACCESS_KEY } from './tests/e2e/support/constants';

const isCI = Boolean(process.env.CI);
/** Opt-in for fast local iteration: reuse a preview that is already running on E2E_PORT. */
const reuseServer = process.env.PW_REUSE_SERVER === '1';
/**
 * Playwright's default (half the CPU cores) starts more browsers than a 16 GB laptop holds once
 * three engines run; `--workers=N` overrides it. CI runners keep the default.
 */
const LOCAL_WORKERS = 2;
const workers = isCI ? undefined : LOCAL_WORKERS;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    // Recording every test's trace (screencast included) exhausts WebKit's memory on Windows
    // once the suite runs ~60 pages per engine; traces come from retries (CI) or `--trace on`.
    trace: 'on-first-retry',
  },
  projects: [
    // channel 'chromium': the full Chromium build in the new headless mode (no headless shell).
    // Since Chromium 139 WebGL no longer falls back to SwiftShader by itself: GPU-less CI runners
    // need this switch for the scene specs to render. A real GPU is still used where present.
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chromium',
        launchOptions: { args: ['--enable-unsafe-swiftshader'] },
      },
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${E2E_PORT}`,
    url: `http://localhost:${E2E_PORT}`,
    reuseExistingServer: reuseServer,
    timeout: 180_000,
    env: { PUBLIC_WEB3FORMS_ACCESS_KEY: E2E_WEB3FORMS_ACCESS_KEY },
  },
});
