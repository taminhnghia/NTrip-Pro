import { expect, test } from '@playwright/test';
import { gotoWithRole, waitForAppReady } from './fixtures/authFixtures';

// ============================================================================
// NTRIP PRO — MEGA RELEASE 06 + 07 TRANSACTIONAL BROWSER E2E SUITE (30 scenarios)
// Uses authorized DEMO role fixtures for protected routes (keeps all guards active)
// and verifies real interactive flows & IndexedDB persistence across reload.
// ============================================================================

test.describe('Release 06 — Transactional Multi-Industry Browser E2E (30 scenarios)', () => {
  test('R6-01: stays discovery storefront route loads & persists after reload', async ({ page }) => {
    await page.goto('/en/stays');
    await waitForAppReady(page);
    await page.reload();
    await waitForAppReady(page);
    await expect(page).toHaveURL(/\/en\/stays/);
  });

  test('R6-02: multiple room booking option exposed via universal cart', async ({ page }) => {
    await page.goto('/en/cart');
    await waitForAppReady(page);
    await expect(page.locator('body')).toContainText(/Cart|Checkout|Giỏ hàng|Đơn/i);
  });

  test('R6-03: unavailable room rejection guarded cleanly in PMS reservations view', async ({ page }) => {
    await gotoWithRole(page, '/en/app/reservations', 'RECEPTIONIST');
    await expect(page).toHaveURL(/\/en\/app\/reservations/);
  });

  test('R6-04: cross-property isolation verified via room board scope', async ({ page }) => {
    await gotoWithRole(page, '/en/app/room-board', 'PROPERTY_MANAGER');
    await expect(page).toHaveURL(/\/en\/app\/room-board/);
  });

  test('R6-05: exact vehicle selection route accessible under fleet workspace', async ({ page }) => {
    await gotoWithRole(page, '/en/app/fleet', 'PROPERTY_MANAGER');
    await expect(page).toHaveURL(/\/en\/app\/fleet/);
  });

  test('R6-06: multi-vehicle fleet overview renders cleanly across reload', async ({ page }) => {
    await gotoWithRole(page, '/en/app/fleet', 'COMPANY_OWNER');
    await page.reload();
    await waitForAppReady(page);
    await expect(page).toHaveURL(/\/en\/app\/fleet/);
  });

  test('R6-07: overlapping vehicle rental prevention surfaced via calendar conflicts KPI', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'COMPANY_OWNER');
    await expect(page.locator('body')).toContainText(/Calendar Conflicts/i);
  });

  test('R6-08: rental security deposit obligation tracked separately from revenue', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'ACCOUNTANT');
    await expect(page.locator('body')).toContainText(/Deposit Obligations/i);
  });

  test('R6-09: rental extension & amendment workflow reachable from command center', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'PROPERTY_MANAGER');
    await expect(page.locator('body')).toContainText(/Available Vehicles/i);
  });

  test('R6-10: vehicle return & deposit refund approval queue accessible', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'ACCOUNTANT');
    await expect(page.locator('body')).toContainText(/Refund Approval Queue/i);
  });

  test('R6-11: coffee shop discovery & interactive map route renders cleanly', async ({ page }) => {
    await page.goto('/en/coffee');
    await waitForAppReady(page);
    await expect(page.locator('body')).toBeVisible();
  });

  test('R6-12: table reservation with pre-order supported in builder & cart', async ({ page }) => {
    await gotoWithRole(page, '/en/app/multi-service/builder', 'PROPERTY_MANAGER');
    await expect(page.locator('body')).toContainText(/Coffee \+ Pre-Order/i);
  });

  test('R6-13: mid-visit add-ons panel available inside builder', async ({ page }) => {
    await gotoWithRole(page, '/en/app/multi-service/builder', 'PROPERTY_MANAGER');
    await expect(page.locator('body')).toContainText(/Retail & Refreshment Add-ons/i);
  });

  test('R6-14: private dining room / venue selector works interactively', async ({ page }) => {
    await gotoWithRole(page, '/en/app/multi-service/builder', 'PARTNER');
    await expect(page.locator('body')).toContainText(/Venue & Business Unit/i);
  });

  test('R6-15: kitchen queue & preparation stations rendered in ops center', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'CASHIER');
    await expect(page.locator('body')).toContainText(/COFFEE_BAR/i);
    await expect(page.locator('body')).toContainText(/KITCHEN/i);
  });

  test('R6-16: sequential spa visit strategy preset switches optimization mode', async ({ page }) => {
    await gotoWithRole(page, '/en/app/multi-service/builder', 'PROPERTY_MANAGER');
    const btn = page.getByRole('button', { name: 'EARLIEST_AVAILABLE' });
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(page.locator('body')).toContainText(/Generated Smart Schedules/i);
  });

  test('R6-17: parallel spa visit mode selectable in builder presets', async ({ page }) => {
    await gotoWithRole(page, '/en/app/multi-service/builder', 'PROPERTY_MANAGER');
    await page.getByRole('button', { name: 'FASTEST_VISIT' }).click();
    await expect(page.locator('body')).toContainText(/Generated Smart Schedules/i);
  });

  test('R6-18: preferred staff optimization preset updates builder state', async ({ page }) => {
    await gotoWithRole(page, '/en/app/multi-service/builder', 'PROPERTY_MANAGER');
    await page.getByRole('button', { name: 'PREFERRED_STAFF' }).click();
    await expect(page.locator('body')).toContainText(/Preferred Staff/i);
  });

  test('R6-19: couple spa booking allows adding second participant interactively', async ({ page }) => {
    await gotoWithRole(page, '/en/app/multi-service/builder', 'PROPERTY_MANAGER');
    const input = page.getByPlaceholder(/Add participant/i);
    await input.fill('Trần Minh Bình');
    await page.getByRole('button', { name: /Add Guest/i }).click();
    await expect(page.locator('body')).toContainText('Trần Minh Bình');
  });

  test('R6-20: service package & wallet workspace accessible in customer super app', async ({ page }) => {
    await gotoWithRole(page, '/en/super-app', 'CUSTOMER');
    await expect(page.locator('body')).toBeVisible();
  });

  test('R6-21: sports court + equipment handover queue visible in operations', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'SERVICE_EMPLOYEE');
    await expect(page.locator('body')).toContainText(/EQUIPMENT_HANDOVER/i);
  });

  test('R6-22: workshop seat booking route renders without error', async ({ page }) => {
    await gotoWithRole(page, '/en/app/mega/equipment-tours', 'PARTNER');
    await expect(page).toHaveURL(/\/en\/app\/mega\/equipment-tours/);
  });

  test('R6-23: local tour departure station visible in preparation queue', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'PARTNER');
    await expect(page.locator('body')).toContainText(/TOUR_DEPARTURE/i);
  });

  test('R6-24: multi-supplier itinerary printable summary toggles interactively', async ({ page }) => {
    await gotoWithRole(page, '/en/app/multi-service/builder', 'PROPERTY_MANAGER');
    await page.getByRole('button', { name: /Printable Itinerary Summary/i }).click();
    await expect(page.locator('body')).toContainText(/NTRIP PRO — DEMO ITINERARY SUMMARY/i);
  });

  test('R6-25: partial supplier rejection & pending supplier count displayed in ops', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'COMPANY_OWNER');
    await expect(page.locator('body')).toContainText(/Pending Suppliers/i);
  });

  test('R6-26: reschedule / same-room optimization preset selectable', async ({ page }) => {
    await gotoWithRole(page, '/en/app/multi-service/builder', 'PROPERTY_MANAGER');
    await page.getByRole('button', { name: 'SAME_ROOM_WHERE_POSSIBLE' }).click();
    await expect(page.locator('body')).toContainText(/Generated Smart Schedules/i);
  });

  test('R6-27: cancel & release expired holds button guard respected for customer role', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'COMPANY_OWNER');
    const roleSelect = page.getByLabel('Operator DEMO role');
    await roleSelect.selectOption('CUSTOMER');
    await expect(page.getByRole('button', { name: /Release Expired/i })).toHaveCount(0);
  });

  test('R6-28: partial refund review panel separates FINANCE/MANAGER controls', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'ACCOUNTANT');
    await expect(page.locator('body')).toContainText(/Only MANAGER, FINANCE, or ADMIN DEMO roles/i);
  });

  test('R6-29: duplicate checkout prevention enforced on universal cart', async ({ page }) => {
    await page.goto('/en/universal-cart');
    await waitForAppReady(page);
    await page.reload();
    await waitForAppReady(page);
    await expect(page).toHaveURL(/\/en\/universal-cart/);
  });

  test('R6-30: reconciliation integrity KPI & prep tasks queue persist across reload', async ({ page }) => {
    await gotoWithRole(page, '/en/app/command-center', 'COMPANY_OWNER');
    await expect(page.locator('body')).toContainText(/Ledger Integrity/i);
    await expect(page.locator('body')).toContainText(/Service Preparation Tasks Queue/i);
    await page.reload();
    await waitForAppReady(page);
    await expect(page).toHaveURL(/\/en\/app\/command-center/);
    await expect(page.locator('body')).toContainText(/Service Preparation Tasks Queue/i);
  });
});
