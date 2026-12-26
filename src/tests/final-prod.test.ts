import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

describe('NTrip Pro Ultra Final Production Readiness — Isolation, Config & One-Time Setup', () => {
  it('isolates LoginPage and AccessDeniedCard strictly to DEMO mode and avoids storing tokens in web storage', () => {
    const loginSrc = readFileSync(resolve(process.cwd(), 'src/pages/LoginPage.tsx'), 'utf8');
    expect(loginSrc).toContain("ACTIVE_RUNTIME_CONFIG.mode === 'DEMO' && APP_CONFIG.mode === 'DEMO'");
    expect(loginSrc).toContain('isDemoMode ? (db?.employees.filter');
    expect(loginSrc).toContain('/auth/v1/token?grant_type=password');
    expect(loginSrc).toContain('/auth/v1/signup');
    expect(loginSrc).toContain('/auth/v1/recover');
    expect(loginSrc).not.toContain('localStorage');
    expect(loginSrc).not.toContain('sessionStorage');
    expect(loginSrc).not.toMatch(/Bearer\s+\$\{publicKey\}/);

    const deniedSrc = readFileSync(
      resolve(process.cwd(), 'src/components/common/AccessDeniedCard.tsx'),
      'utf8'
    );
    expect(deniedSrc).toContain("ACTIVE_RUNTIME_CONFIG.mode === 'DEMO' && APP_CONFIG.mode === 'DEMO'");
    expect(deniedSrc).toContain('{isDemoMode && suggestedRole && (');

    const storeSrc = readFileSync(resolve(process.cwd(), 'src/stores/useAppStore.ts'), 'utf8');
    expect(storeSrc).toContain('sessionAccessToken: string | null');
    expect(storeSrc).toContain("if (ACTIVE_RUNTIME_CONFIG.mode !== 'DEMO' || APP_CONFIG.mode !== 'DEMO')");
  });

  it('provides .env.vercel.template and GO_LIVE_CHECKLIST.md with zero embedded real secrets', () => {
    const templatePath = resolve(process.cwd(), '.env.vercel.template');
    const checklistPath = resolve(process.cwd(), 'GO_LIVE_CHECKLIST.md');
    expect(existsSync(templatePath)).toBe(true);
    expect(existsSync(checklistPath)).toBe(true);

    const tpl = readFileSync(templatePath, 'utf8');
    expect(tpl).toContain('OPERATING_MODE=');
    expect(tpl).toContain('VITE_SUPABASE_PUBLISHABLE_KEY=');
    expect(tpl).toContain('SUPABASE_SECRET_KEY=');
    expect(tpl).toContain('PAYOS_CHECKSUM_KEY=');
    expect(tpl).not.toMatch(/sb_secret_[A-Za-z0-9]{10,}/);
    expect(tpl).not.toMatch(/re_[A-Za-z0-9]{10,}/);
    expect(tpl).not.toMatch(/VITE_.*(SECRET_KEY|SERVICE_ROLE|PAYOS_|RESEND_API_KEY|CRON_SECRET)/);

    const checklist = readFileSync(checklistPath, 'utf8');
    expect(checklist).toContain('PASS');
    expect(checklist).toContain('BLOCKED');
    expect(checklist).toContain('HOLD');
  });

  it('runs scripts/check-config.ts cleanly in DEMO mode and fails on leaked VITE_* secret', () => {
    const okRun = spawnSync('bun', ['run', 'check:config'], {
      cwd: process.cwd(),
      env: { ...process.env, OPERATING_MODE: 'DEMO', VITE_OPERATING_MODE: 'DEMO' },
      encoding: 'utf8',
    });
    expect(okRun.status).toBe(0);
    expect(okRun.stdout).toContain('Config check PASSED');

    const badRun = spawnSync('bun', ['run', 'check:config'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        OPERATING_MODE: 'DEMO',
        VITE_OPERATING_MODE: 'DEMO',
        VITE_SUPABASE_SECRET_KEY: 'should-fail-immediately',
      },
      encoding: 'utf8',
    });
    expect(badRun.status).toBe(1);
    expect(badRun.stdout).toContain('ERROR');
  });
});
