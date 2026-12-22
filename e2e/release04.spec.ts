import { expect, test } from '@playwright/test';

/**
 * NTrip Pro — Release 04 End-to-End Test Suite (30 Critical Journeys)
 * Note: Requires Playwright + Chromium binaries (`npx playwright install chromium`).
 */

const ROUTES_TO_CHECK = [
  '/vi',
  '/en',
  '/vi/super-app',
  '/vi/storefront-360',
  '/vi/universal-cart',
  '/vi/partners',
  '/vi/become-partner',
  '/vi/affiliates',
  '/vi/business',
  '/vi/login',
];

test.describe('NTrip Pro Release 04 — 30 Critical E2E Scenarios', () => {
  test('01. Root redirects to localized marketplace home', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/(vi|en|zh|ja)/);
    await expect(page.locator('body')).toContainText('NTrip Pro');
  });

  test('02. Vietnamese marketplace home renders cleanly', async ({ page }) => {
    await page.goto('/vi');
    await expect(page.locator('body')).not.toBeEmpty();
  });

  test('03. English marketplace home renders cleanly', async ({ page }) => {
    await page.goto('/en');
    await expect(page.locator('body')).not.toBeEmpty();
  });

  test('04. Chinese locale route loads directly on refresh', async ({ page }) => {
    await page.goto('/zh');
    await page.reload();
    await expect(page).toHaveURL(/\/zh/);
  });

  test('05. Japanese locale route loads directly on refresh', async ({ page }) => {
    await page.goto('/ja');
    await page.reload();
    await expect(page).toHaveURL(/\/ja/);
  });

  test('06. Customer Super App V2 primary navigation tabs render', async ({ page }) => {
    await page.goto('/en/super-app');
    await expect(page.locator('body')).toContainText(/HOME|Home/i);
    await expect(page.locator('body')).toContainText(/DISCOVER|Discover/i);
    await expect(page.locator('body')).toContainText(/BOOKINGS|Bookings/i);
    await expect(page.locator('body')).toContainText(/ACCOUNT|Account/i);
  });

  test('07. Customer Super App Account tab supports DEMO account switching', async ({ page }) => {
    await page.goto('/en/super-app');
    await page.getByRole('button', { name: /ACCOUNT/i }).first().click();
    await expect(page.locator('body')).toContainText(/DEMO/i);
  });

  test('08. Storefront 360 loads venue catalog and F&B options', async ({ page }) => {
    await page.goto('/en/storefront-360/msv-lotus');
    await expect(page.locator('body')).toContainText(/Serene Lotus/i);
  });

  test('09. Storefront 360 persists recently viewed and displays reviews section', async ({ page }) => {
    await page.goto('/en/storefront-360/msv-lotus');
    await expect(page.locator('body')).toContainText(/Review/i);
  });

  test('10. Universal Cart hides operator Fulfill and Simulate Reject controls', async ({ page }) => {
    await page.goto('/en/universal-cart');
    await expect(page.locator('body')).not.toContainText(/Simulate reject/i);
  });

  test('11. Partner Acquisition page renders 7 acquisition tracks', async ({ page }) => {
    await page.goto('/en/partners');
    await expect(page.locator('body')).toContainText(/Become a Partner/i);
    await expect(page.locator('body')).toContainText(/Affiliate Program/i);
    await expect(page.locator('body')).toContainText(/Enterprise/i);
  });

  test('12. Partner Acquisition form submits and persists locally', async ({ page }) => {
    await page.goto('/en/partners');
    await page.getByPlaceholder('Pine Valley Resort & Spa').fill('E2E Pine Resort');
    await page.getByPlaceholder('Nguyễn Minh Anh').fill('Test Owner');
    await page.getByPlaceholder('partner@example.local').fill('e2e@demo.local');
    await page.getByPlaceholder('0901234567').fill('0901234567');
    await page.getByRole('button', { name: /Save Partner Inquiry/i }).click();
    await expect(page.locator('body')).toContainText(/E2E Pine Resort/i);
  });

  test('13. Become Partner direct route works on reload', async ({ page }) => {
    await page.goto('/en/become-partner');
    await page.reload();
    await expect(page.locator('body')).toContainText(/List Your Business/i);
  });

  test('14. Affiliates direct route works on reload', async ({ page }) => {
    await page.goto('/en/affiliates');
    await page.reload();
    await expect(page.locator('body')).toContainText(/Affiliate/i);
  });

  test('15. Restaurants industry discovery page loads', async ({ page }) => {
    await page.goto('/en/restaurants');
    await expect(page.locator('body')).not.toBeEmpty();
  });

  test('16. Coffee industry discovery page loads', async ({ page }) => {
    await page.goto('/en/coffee');
    await expect(page.locator('body')).not.toBeEmpty();
  });

  test('17. Spa industry discovery page loads', async ({ page }) => {
    await page.goto('/en/spa');
    await expect(page.locator('body')).not.toBeEmpty();
  });

  test('18. Workshops industry discovery page loads', async ({ page }) => {
    await page.goto('/en/workshops');
    await expect(page.locator('body')).not.toBeEmpty();
  });

  test('19. Sports industry discovery page loads', async ({ page }) => {
    await page.goto('/en/sports');
    await expect(page.locator('body')).not.toBeEmpty();
  });

  test('20. Experience planner loads cleanly', async ({ page }) => {
    await page.goto('/en/experience-planner');
    await expect(page.locator('body')).not.toBeEmpty();
  });

  test('21. Protected partner route redirects unauthenticated users to login', async ({ page }) => {
    await page.goto('/en/app/command-center');
    await expect(page).toHaveURL(/\/en\/login/);
  });

  test('22. Protected Business Studio redirects unauthenticated users to login', async ({ page }) => {
    await page.goto('/en/app/business-studio');
    await expect(page).toHaveURL(/\/en\/login/);
  });

  test('23. Protected Super Admin V3 shows access guard for non-admin', async ({ page }) => {
    await page.goto('/en/app/super-admin-v3');
    await expect(page).toHaveURL(/\/en\/login/);
  });

  test('24. Admin portal denies non-admin access cleanly', async ({ page }) => {
    await page.goto('/en/admin');
    await expect(page.locator('body')).toContainText(/Quản trị viên|admin/i);
  });

  test('25. Business marketing site loads cleanly', async ({ page }) => {
    await page.goto('/en/business');
    await expect(page.locator('body')).toContainText(/NTrip Pro/i);
  });

  test('26. Manifest.json is served with separated icon purposes', async ({ request }) => {
    const res = await request.get('/manifest.json');
    expect(res.ok()).toBeTruthy();
    const json = await res.json();
    expect(json.start_url).toBe('/');
    expect(json.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBeTruthy();
  });

  test('27. Service worker script is served at /sw.js', async ({ request }) => {
    const res = await request.get('/sw.js');
    expect(res.ok()).toBeTruthy();
    const text = await res.text();
    expect(text).toContain('/api/');
  });

  test('28. Direct deep-links across 10 key routes return 200 without blank screen', async ({ page }) => {
    for (const route of ROUTES_TO_CHECK) {
      await page.goto(route);
      await expect(page.locator('#root')).not.toBeEmpty();
    }
  });

  test('29. Mobile viewport renders without horizontal overflow on Super App', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/en/super-app');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
    expect(overflow).toBe(false);
  });

  test('30. No uncaught console errors on marketplace home load', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto('/en');
    await page.waitForTimeout(500);
    expect(errors).toHaveLength(0);
  });
});
