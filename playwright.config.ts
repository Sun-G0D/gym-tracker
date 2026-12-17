import { defineConfig, devices } from '@playwright/test';

/**
 * WebKit is the engine on the iPhone, so it is the default.
 * E2E_BROWSER=chromium runs the same tests where WebKit cannot be installed.
 */
const chromium = process.env.E2E_BROWSER === 'chromium';
const executablePath = process.env.E2E_CHROME_PATH;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    ...devices['iPhone 15'],
    ...(chromium && { defaultBrowserType: 'chromium' as const, browserName: 'chromium' as const }),
    ...(chromium && executablePath && { launchOptions: { executablePath } }),
    baseURL: 'http://localhost:4173',
    screenshot: 'only-on-failure',
  },
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
});
