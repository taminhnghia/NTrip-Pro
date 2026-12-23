import { expect, type Page } from '@playwright/test';

// ============================================================================
// NTRIP PRO — MEGA RELEASE 07 · PHASE 01
// Reusable Playwright Authentication & DB-Readiness Fixtures (All 9 Roles)
//
// Keeps ALL AuthGuard / PartnerGuard / PlatformAdminGuard protections active.
// Uses exact localStorage preference keys from APP_CONFIG.storagePrefix.
// ============================================================================

export type DemoFixtureRole =
  | 'CUSTOMER'
  | 'COMPANY_OWNER'
  | 'PROPERTY_MANAGER'
  | 'RECEPTIONIST'
  | 'CASHIER'
  | 'ACCOUNTANT'
  | 'SERVICE_EMPLOYEE'
  | 'PARTNER'
  | 'PLATFORM_ADMIN';

interface RoleSeedConfig {
  authenticated: boolean;
  employeeId?: string;
  personaRole: string;
  partnerId?: string;
}

export const DEMO_FIXTURE_ROLES: Record<DemoFixtureRole, RoleSeedConfig> = {
  CUSTOMER: {
    authenticated: false,
    personaRole: 'TRAVELLER',
  },
  COMPANY_OWNER: {
    authenticated: true,
    employeeId: 'emp-demo-owner',
    personaRole: 'HOTEL_OWNER',
    partnerId: 'ptr-pms-1',
  },
  PROPERTY_MANAGER: {
    authenticated: true,
    employeeId: 'emp-demo-mgr',
    personaRole: 'HOTEL_OWNER',
    partnerId: 'ptr-pms-1',
  },
  RECEPTIONIST: {
    authenticated: true,
    employeeId: 'emp-demo-rec',
    personaRole: 'HOTEL_RECEPTIONIST',
    partnerId: 'ptr-pms-1',
  },
  CASHIER: {
    authenticated: true,
    employeeId: 'emp-demo-rec',
    personaRole: 'LOCAL_SERVICE_PARTNER',
    partnerId: 'ptr-food-1',
  },
  ACCOUNTANT: {
    authenticated: true,
    employeeId: 'emp-demo-acc',
    personaRole: 'LOCAL_SERVICE_PARTNER',
    partnerId: 'ptr-food-1',
  },
  SERVICE_EMPLOYEE: {
    authenticated: true,
    employeeId: 'emp-demo-hk',
    personaRole: 'DRIVER',
    partnerId: 'ptr-trans-1',
  },
  PARTNER: {
    authenticated: true,
    employeeId: 'emp-demo-mgr',
    personaRole: 'TOUR_OPERATOR',
    partnerId: 'ptr-tour-1',
  },
  PLATFORM_ADMIN: {
    authenticated: true,
    employeeId: 'emp-demo-owner',
    personaRole: 'PLATFORM_ADMIN',
  },
};

const STORAGE_PREFIX = 'ntrip_pro_pref_';

/**
 * Seeds demo session state in localStorage before page scripts run.
 * Does NOT bypass route guards — unauthorized roles remain denied.
 */
export async function applyDemoRoleSession(page: Page, role: DemoFixtureRole): Promise<void> {
  const cfg = DEMO_FIXTURE_ROLES[role];
  await page.addInitScript(
    ({ prefix, config }) => {
      try {
        window.localStorage.setItem(`${prefix}auth`, config.authenticated ? '1' : '0');
        if (config.employeeId) {
          window.localStorage.setItem(`${prefix}activeUserId`, config.employeeId);
        } else {
          window.localStorage.removeItem(`${prefix}activeUserId`);
        }
        window.localStorage.setItem(`${prefix}persona`, config.personaRole);
        window.localStorage.setItem(`${prefix}companyId`, 'ALL');
        window.localStorage.setItem(`${prefix}propertyId`, 'ALL');
      } catch {
        // ignore storage errors in restricted contexts
      }
    },
    { prefix: STORAGE_PREFIX, config: cfg }
  );
}

/**
 * Waits for IndexedDB hydration splash screen to disappear and body to be ready.
 */
export async function waitForAppReady(page: Page): Promise<void> {
  await expect(page.locator('body')).toBeVisible();
  await expect(page.locator('text=Đang khởi tạo dữ liệu dùng thử...')).toHaveCount(0, {
    timeout: 15_000,
  });
}

/**
 * Navigates to a route with an authorized demo role fixture and waits for hydration.
 */
export async function gotoWithRole(page: Page, path: string, role: DemoFixtureRole): Promise<void> {
  await applyDemoRoleSession(page, role);
  await page.goto(path);
  await waitForAppReady(page);
}
