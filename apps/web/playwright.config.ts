import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end-tester. Kräver att Docker-tjänsterna kör och att databasen är
 * migrerad och seedad (`npm run setup` i roten). Playwright startar själv
 * webbappen och realtidsservern om de inte redan kör.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  // En nystartad dev-server kompilerar varje sida första gången den besöks.
  expect: { timeout: 15_000 },
  timeout: 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'sv-SE',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    {
      command: process.env.CI ? 'npm run start' : 'npm run dev',
      url: 'http://localhost:3000',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: 'npm run dev -w @takt/realtime',
      cwd: '../..',
      url: 'http://localhost:1234',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
