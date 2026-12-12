import { expect, type Page } from '@playwright/test';

/** Testkontona skapas av seed-skriptet (packages/db/src/seed.ts). */
export const USERS = {
  demo: { email: 'demo@takt.test', password: 'takt1234' },
  alex: { email: 'alex@takt.test', password: 'takt1234' },
};

export async function logIn(page: Page, who: keyof typeof USERS, next = '/mina-latar') {
  await page.goto(`/logga-in?till=${encodeURIComponent(next)}`);
  await page.getByLabel('E-post').fill(USERS[who].email);
  await page.getByLabel('Lösenord', { exact: true }).fill(USERS[who].password);
  await page.getByRole('button', { name: 'Logga in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/logga-in'));
}

/** Väntar tills studion har kopplat upp sig mot realtidsservern. */
export async function waitForLive(page: Page) {
  await expect(page.getByRole('status').filter({ hasText: 'Live' })).toBeVisible({ timeout: 30_000 });
}
