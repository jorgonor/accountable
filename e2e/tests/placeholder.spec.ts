import { test, expect } from '@playwright/test';

// Placeholder e2e suite (T1). Launches the app itself via webServer and
// confirms it loads. Real suites arrive in T6.
test('placeholder: the app launches and loads', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Accountable/);
  await expect(page.locator('#root')).toBeAttached();
});
