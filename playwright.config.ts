import { defineConfig } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Any headless Chromium already downloaded will do; otherwise Playwright's own.
const dir = join(process.env.LOCALAPPDATA || '', 'ms-playwright');
const shell = existsSync(dir)
  ? readdirSync(dir)
      .filter((d) => d.startsWith('chromium_headless_shell'))
      .map((d) => join(dir, d, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'))
      .find((f) => existsSync(f))
  : undefined;

const FIXTURES = 'http://localhost:3241';

export default defineConfig({
  testDir: 'e2e',
  // Not *.spec.ts or *.test.ts: `npm test` (vitest) would pick those up.
  testMatch: '*.e2e.ts',
  outputDir: 'node_modules/.cache/playwright',
  workers: 3,
  fullyParallel: true,
  timeout: 15_000,
  expect: { timeout: 5_000 },
  reporter: 'list',
  use: {
    browserName: 'chromium',
    viewport: { width: 1200, height: 800 },
    launchOptions: shell ? { executablePath: shell } : {},
  },
  projects: [
    { name: 'library', testMatch: ['library.e2e.ts', 'react.e2e.ts', 'pens.e2e.ts'], use: { baseURL: FIXTURES } },
    { name: 'red-pen', testMatch: 'red-pen.e2e.ts', timeout: 60_000 },
    // SITE_URL=https://human-ink-ui.vercel.app npx playwright test --project=site
    { name: 'site', testMatch: 'site.e2e.ts', use: { baseURL: process.env.SITE_URL || 'http://localhost:3240' } },
  ],
  webServer: {
    command: 'npx vite --config e2e/vite.config.ts',
    url: `${FIXTURES}/marks.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
