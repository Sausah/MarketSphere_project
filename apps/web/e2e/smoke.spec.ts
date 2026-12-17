import { expect, test } from '@playwright/test';

test('storefront home, catalog, login, and AI assistant pages render', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'MarketSphere' })).toBeVisible();

  await page.getByRole('link', { name: 'Catalog' }).click();
  await expect(page.getByRole('heading', { name: 'Marketplace Catalog' })).toBeVisible();

  await page.getByRole('link', { name: 'AI Assistant' }).click();
  await expect(page.getByRole('heading', { name: 'MarketSphere AI Assistant' })).toBeVisible();

  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to MarketSphere' })).toBeVisible();
});
