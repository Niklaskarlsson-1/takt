import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { logIn, waitForLive } from './helpers';

async function expectNoA11yViolations(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test('startsida, flöde och inloggning har inga tillgänglighetsfel', async ({ page }) => {
  for (const path of ['/', '/utforska', '/logga-in', '/skapa-konto']) {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    await expectNoA11yViolations(page);
  }
});

test('studion har inga tillgänglighetsfel', async ({ page }) => {
  await logIn(page, 'demo');
  await page.getByRole('button', { name: 'Ny låt med exempel' }).click();
  await waitForLive(page);
  await expectNoA11yViolations(page);
  await page.getByRole('tab', { name: 'Bas' }).click();
  await expectNoA11yViolations(page);
});

test('publicerad låt går att öppna och remixa', async ({ page }) => {
  await page.goto('/utforska');
  await page.getByRole('link', { name: 'Morgonloop', exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Morgonloop' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Remixträd' })).toBeVisible();
  await expectNoA11yViolations(page);

  await logIn(page, 'alex', new URL(page.url()).pathname);
  await page.getByRole('button', { name: 'Gör en egen remix' }).click();
  await page.waitForURL(/\/studio\//);
  await waitForLive(page);
  await expect(page.getByLabel('Låtens namn')).toHaveValue(/Morgonloop.*\(remix\)/);
});

test('okänd profil och låt visar 404-sidan och indexeras inte', async ({ page }) => {
  // Med Cache Components har sidans skal redan skickats med status 200 när
  // databasfrågan visar att sidan inte finns, så Next lägger till noindex i stället.
  for (const path of ['/@finnsinte', '/lat/finnsinte']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Här finns ingenting' })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  }
});
