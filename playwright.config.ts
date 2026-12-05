import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

/**
 * 本机 Playwright 浏览器缓存里可能只有旧版构建，
 * 找不到与当前 @playwright/test 匹配的版本时退回缓存里的 Chromium。
 */
const CACHED_CHROMIUM = `${process.env.HOME}/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome`;
const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_PATH ??
  (existsSync(CACHED_CHROMIUM) ? CACHED_CHROMIUM : undefined);

const PORT = Number(process.env.GAMENOTE_E2E_PORT || 5199);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    viewport: { width: 1600, height: 1000 },
    launchOptions: {
      executablePath,
      args: ['--no-sandbox'],
    },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 90_000,
  },
  projects: [{ name: 'chromium' }],
});
