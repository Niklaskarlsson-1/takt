import { expect, test } from '@playwright/test';
import { logIn, waitForLive } from './helpers';

/**
 * Huvudflödet: Demo skapar en låt och bjuder in Alex. Båda har studion
 * öppen i var sin webbläsare, och det ena ser direkt vad den andra gör.
 */
test('två personer redigerar samma låt i realtid', async ({ browser }) => {
  const demoCtx = await browser.newContext();
  const alexCtx = await browser.newContext();
  const demo = await demoCtx.newPage();
  const alex = await alexCtx.newPage();

  // Demo skapar en tom låt.
  await logIn(demo, 'demo');
  await demo.getByRole('button', { name: 'Tom låt' }).click();
  await demo.waitForURL(/\/studio\//);
  await waitForLive(demo);

  // ...och skapar en inbjudningslänk för redaktörer.
  await demo.getByRole('button', { name: 'Dela' }).click();
  await demo.getByRole('button', { name: 'Skapa och kopiera länk' }).click();
  const link = await demo.locator('dialog code').first().textContent();
  expect(link).toMatch(/\/inbjudan\//);
  await demo.keyboard.press('Escape');

  // Alex öppnar länken, loggar in och hamnar i samma studio.
  await logIn(alex, 'alex', new URL(link!).pathname);
  await alex.waitForURL(/\/studio\//);
  await waitForLive(alex);
  expect(new URL(alex.url()).pathname).toBe(new URL(demo.url()).pathname);

  // Båda syns i rummet.
  await expect(demo.getByRole('list', { name: 'I rummet' }).getByRole('listitem')).toHaveCount(2);

  // Demo sätter ett slag; Alex ser det.
  const demoKick = demo.getByRole('button', { name: 'Bastrumma, steg 1', exact: true });
  await demoKick.click();
  await expect(demoKick).toHaveAttribute('aria-pressed', 'true');
  await expect(alex.getByRole('button', { name: 'Bastrumma, steg 1', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Alex sätter ett annat slag samtidigt; båda behålls.
  await alex.getByRole('button', { name: 'Virvel, steg 5', exact: true }).click();
  await expect(demo.getByRole('button', { name: 'Virvel, steg 5', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(demoKick).toHaveAttribute('aria-pressed', 'true');

  // Ångra hos Demo tar bara bort Demos eget slag.
  await demo.getByRole('button', { name: 'Ångra' }).click();
  await expect(alex.getByRole('button', { name: 'Bastrumma, steg 1', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(alex.getByRole('button', { name: 'Virvel, steg 5', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Chatten når fram.
  await alex.getByLabel('Meddelande').fill('Snyggt beat!');
  await alex.getByRole('button', { name: 'Skicka' }).click();
  await expect(demo.getByRole('region', { name: 'Chatt' })).toContainText('Snyggt beat!');

  // Ändringen sparas: en omladdning hos Demo visar Alex slag.
  await demo.waitForTimeout(3000);
  await demo.reload();
  await waitForLive(demo);
  await expect(demo.getByRole('button', { name: 'Virvel, steg 5', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await demoCtx.close();
  await alexCtx.close();
});

test('en lyssnare kan inte ändra låten', async ({ browser }) => {
  const ownerCtx = await browser.newContext();
  const viewerCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  const viewer = await viewerCtx.newPage();

  await logIn(owner, 'demo');
  await owner.getByRole('button', { name: 'Tom låt' }).click();
  await owner.waitForURL(/\/studio\//);
  await owner.getByRole('button', { name: 'Dela' }).click();
  await owner.getByLabel('Behörighet', { exact: true }).selectOption('VIEWER');
  await owner.getByRole('button', { name: 'Skapa och kopiera länk' }).click();
  const link = await owner.locator('dialog code').first().textContent();

  await logIn(viewer, 'alex', new URL(link!).pathname);
  await waitForLive(viewer);
  await expect(viewer.getByText('Endast lyssna')).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Bastrumma, steg 1', exact: true })).toBeDisabled();
  await expect(viewer.getByLabel('Tempo')).toBeDisabled();

  await ownerCtx.close();
  await viewerCtx.close();
});
