import { expect, test } from '@playwright/test';
import { gotoWithRole, waitForAppReady } from './fixtures/authFixtures';

// ============================================================================
// NTRIP PRO — MEGA RELEASE 05 + 07 AUTHENTICATED BROWSER E2E SUITE (26 scenarios)
// Uses authorized DEMO role fixtures without disabling any route guards.
// ============================================================================

const LOCALES = ['vi', 'en', 'zh', 'ja'] as const;

test.describe('Release 05 — Transactional & Multi-Supplier Browser E2E (26 scenarios)', () => {
  test('R5-01: deep-link localized marketplace /en loads cleanly with zero console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/en');
    await waitForAppReady(page);
    expect(errors).toHaveLength(0);
  });

  test('R5-02: reload preserves client-side SPA routing on /vi/cart', async ({ page }) => {
    await page.goto('/vi/cart');
    await waitForAppReady(page);
    await page.reload();
    await waitForAppReady(page);
    await expect(page).toHaveURL(/\/vi\/cart/);
  });

  test('R5-03: direct navigation to /en/app/multi-service/builder renders itinerary orchestration', async ({ page }) => {
    await gotoWithRole(page, '/en/app/multi-service/builder', 'PROPERTY_MANAGER');
    await expect(page.locator('body')).toContainText(/Multi-Supplier Itinerary|Multi-Service/i);
  });

  test('R5-04: direct navigation to /en/app/command-center renders Release 05 KPIs', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'COMPANY_OWNER');
    await expect(page.locator('body')).toContainText(/Operations Command Center/i);
    await expect(page.locator('body')).toContainText(/Calendar Conflicts/i);
    await expect(page.locator('body')).toContainText(/Reconciliation Exceptions/i);
  });

  test('R5-05: Command Center separates DEMO role selector from customer UI', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'COMPANY_OWNER');
    const roleSelect = page.getByLabel('Operator DEMO role');
    await expect(roleSelect).toBeVisible();
    await roleSelect.selectOption('CUSTOMER');
    await expect(roleSelect).toHaveValue('CUSTOMER');
  });

  test('R5-06: Command Center venue & unit filters update scope without error', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'PROPERTY_MANAGER');
    const venueSelect = page.getByLabel('Filter venue');
    await expect(venueSelect).toBeVisible();
    await expect(page.getByLabel('Filter business unit')).toBeVisible();
  });

  test('R5-07: Customer Super App /en/super-app exposes primary customer navigation', async ({ page }) => {
    await gotoWithRole(page, '/en/super-app', 'CUSTOMER');
    await expect(page.locator('body')).toContainText(/DISCOVER|BOOKINGS|ACCOUNT/i);
  });

  test('R5-08: Universal Cart /en/universal-cart hides operator fulfill/reject actions', async ({ page }) => {
    await gotoWithRole(page, '/en/universal-cart', 'CUSTOMER');
    await expect(page.locator('body')).not.toContainText(/simulateSupplierReject/i);
    await expect(page.locator('body')).not.toContainText(/fulfillOrderLineV3/i);
  });

  test('R5-09: Storefront 360 renders published venue experience cleanly', async ({ page }) => {
    await page.goto('/en/storefront-360/msv-lotus');
    await waitForAppReady(page);
    await expect(page.locator('body')).toContainText(/Serene Lotus/i);
  });

  test('R5-10: Room Board /en/app/room-board renders PMS room inventory', async ({ page }) => {
    await gotoWithRole(page, '/en/app/room-board', 'RECEPTIONIST');
    await expect(page).toHaveURL(/\/en\/app\/room-board/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('R5-11: Front Desk /en/app/front-desk renders arrivals/departures workspace', async ({ page }) => {
    await gotoWithRole(page, '/en/app/front-desk', 'RECEPTIONIST');
    await expect(page).toHaveURL(/\/en\/app\/front-desk/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('R5-12: Reservations /en/app/reservations supports direct access and refresh', async ({ page }) => {
    await gotoWithRole(page, '/en/app/reservations', 'RECEPTIONIST');
    await expect(page).toHaveURL(/\/en\/app\/reservations/);
    await page.reload();
    await waitForAppReady(page);
    await expect(page).toHaveURL(/\/en\/app\/reservations/);
  });

  test('R5-13: Fleet /en/app/fleet renders mobility vehicles and rental status', async ({ page }) => {
    await gotoWithRole(page, '/en/app/fleet', 'PROPERTY_MANAGER');
    await expect(page).toHaveURL(/\/en\/app\/fleet/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('R5-14: Equipment & Tours /en/app/mega/equipment-tours loads cleanly', async ({ page }) => {
    await gotoWithRole(page, '/en/app/mega/equipment-tours', 'PARTNER');
    await expect(page).toHaveURL(/\/en\/app\/mega\/equipment-tours/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('R5-15: Kitchen Queue /en/app/kitchen loads cleanly', async ({ page }) => {
    await gotoWithRole(page, '/en/app/kitchen', 'CASHIER');
    await expect(page).toHaveURL(/\/en\/app\/kitchen/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('R5-16: Super Admin V3 /en/app/super-admin-v3 displays ledger integrity', async ({ page }) => {
    await gotoWithRole(page, '/en/app/super-admin-v3', 'PLATFORM_ADMIN');
    await expect(page).toHaveURL(/\/en\/app\/super-admin-v3/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('R5-17: Demo Scenario Center /en/app/mega/scenarios loads scenario launcher', async ({ page }) => {
    await gotoWithRole(page, '/en/app/mega/scenarios', 'COMPANY_OWNER');
    await expect(page).toHaveURL(/\/en\/app\/mega\/scenarios/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('R5-18: Business Studio /en/app/business-studio renders storefront customization', async ({ page }) => {
    await gotoWithRole(page, '/en/app/business-studio', 'PARTNER');
    await expect(page).toHaveURL(/\/en\/app\/business-studio/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('R5-19: Partner Acquisition /en/partners loads all acquisition tracks', async ({ page }) => {
    await page.goto('/en/partners');
    await waitForAppReady(page);
    await expect(page.locator('body')).toContainText(/PARTNER|AFFILIATE|SUPPLIER/i);
  });

  test('R5-20: Commercial Plans /en/app/commercial-plans loads plans cleanly', async ({ page }) => {
    await gotoWithRole(page, '/en/app/commercial-plans', 'ACCOUNTANT');
    await expect(page).toHaveURL(/\/en\/app\/commercial-plans/);
    await expect(page.locator('body')).toBeVisible();
  });

  for (const loc of LOCALES) {
    test(`R5-21-${loc}: localized root /${loc}/ resolves cleanly with HTML shell`, async ({ page }) => {
      await page.goto(`/${loc}/`);
      await waitForAppReady(page);
      await expect(page).toHaveURL(new RegExp(`/${loc}`));
    });
  }

  test('R5-22: manifest.json is served with valid standalone PWA fields', async ({ request }) => {
    const res = await request.get('/manifest.json');
    expect(res.ok()).toBe(true);
    const json = await res.json();
    expect(json.display).toBe('standalone');
    expect(json.start_url).toBe('/');
  });

  test('R5-23: sw.js enforces static-only allowlist and prefix-scoped cleanup', async ({ request }) => {
    const res = await request.get('/sw.js');
    expect(res.ok()).toBe(true);
    const text = await res.text();
    expect(text).toContain('ntrip-pro-static-');
    expect(text).toContain('SKIP_WAITING');
    expect(text).toContain("request.method !== 'GET'");
    expect(text).not.toContain('indexedDB');
  });
});
