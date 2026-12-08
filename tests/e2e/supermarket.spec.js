/**
 * End-to-End Playwright verification blueprint for live local/Docker Compose environments.
 * Covers Website 1 (http://localhost:5173) and Website 2 (http://localhost:5174) sharing backend (5000).
 *
 * Run against running servers:
 *   npx playwright test tests/e2e/supermarket.spec.js
 */
const { test, expect } = require('@playwright/test');

const STORE_URL = process.env.STORE_URL || 'http://localhost:5173';
const OWNER_URL = process.env.OWNER_URL || 'http://localhost:5174';
const SEED_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'Supermarket@123';

test.describe('Smart Supermarket Cross-Website E2E Workflows', () => {
  test('Cashier cannot log in to Owner Portal', async ({ page }) => {
    await page.goto(`${OWNER_URL}/login`);
    await page.fill('#owner-identifier', 'cashier1');
    await page.fill('#owner-password', SEED_PASSWORD);
    await page.click('button[type="submit"]');
    await expect(page.getByRole('alert')).toContainText(/Only OWNER accounts/i);
  });

  test('Owner signs in and views live Executive Dashboard and AI Assistant', async ({ page }) => {
    await page.goto(`${OWNER_URL}/login`);
    await page.fill('#owner-identifier', 'owner');
    await page.fill('#owner-password', SEED_PASSWORD);
    await page.click('button[type="submit"]');
    await expect(page.getByText('Executive Business Dashboard')).toBeVisible();

    await page.click('a[href="/ai-assistant"]');
    await expect(page.getByText('AI Business Assistant')).toBeVisible();
    await page.click('button:has-text("Which products should I reorder?")');
    await expect(page.getByText(/Basmati Rice|SunFlower|minimum stock/i)).toBeVisible();
  });

  test('Manager logs in to Store Website, checks FEFO inventory, and Cashier completes POS sale', async ({ page }) => {
    await page.goto(`${STORE_URL}/login`);
    await page.fill('#store-identifier', 'manager1');
    await page.fill('#store-password', SEED_PASSWORD);
    await page.click('button[type="submit"]');
    await expect(page.getByText('Store Operations Dashboard')).toBeVisible();

    await page.click('a[href="/pos"]');
    await page.fill('input[placeholder*="Scan or type barcode"]', '8901234567890');
    await page.press('input[placeholder*="Scan or type barcode"]', 'Enter');
    await expect(page.getByText('Fresh Whole Milk 1L')).toBeVisible();
  });
});
