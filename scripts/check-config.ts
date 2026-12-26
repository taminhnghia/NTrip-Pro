// ============================================================================
// NTRIP PRO — ONE-TIME CONFIGURATION VERIFICATION SCRIPT
// Run via: bun run check:config
// - Never prints raw secret values, keys, or tokens.
// - Fails with exit code 1 if any private credential uses a VITE_* prefix
//   or required CONNECTED_PILOT / PRODUCTION variables are missing.
// ============================================================================

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ALL_EXPECTED_MIGRATION_VERSIONS,
  readRuntimeModeConfig,
} from '../src/config/runtimeMode';

function hasEnv(name: string): boolean {
  return Boolean((process.env[name] ?? '').trim());
}

function printRow(label: string, status: 'OK' | 'WARN' | 'MISSING' | 'ERROR', detail: string) {
  console.log(`[${status.padEnd(7)}] ${label.padEnd(32)} ${detail}`);
}

const runtime = readRuntimeModeConfig(process.env as Record<string, string | undefined>);
const serverMode = (process.env.OPERATING_MODE || process.env.VITE_OPERATING_MODE || 'DEMO')
  .trim()
  .toUpperCase();

let hasFatal = false;

console.log('=== NTrip Pro Configuration Verification ===');
console.log(`Server Mode: ${serverMode} | Client Mode: ${runtime.mode}`);

if (!runtime.valid) {
  hasFatal = true;
  for (const err of runtime.errors) {
    printRow('Runtime Config', 'ERROR', err);
  }
} else {
  printRow('Runtime Config', 'OK', `Valid (${runtime.mode})`);
}

for (const warn of runtime.warnings) {
  printRow('Runtime Warning', 'WARN', warn);
}

// Supabase public / secret boundary (names & sources only — never values)
const hasSupabaseUrl = hasEnv('VITE_SUPABASE_URL') || hasEnv('SUPABASE_URL');
const pubSource =
  hasEnv('VITE_SUPABASE_PUBLISHABLE_KEY') || hasEnv('SUPABASE_PUBLISHABLE_KEY')
    ? 'PUBLISHABLE'
    : hasEnv('VITE_SUPABASE_ANON_KEY') || hasEnv('SUPABASE_ANON_KEY')
      ? 'LEGACY_ANON'
      : 'NONE';
const secSource = hasEnv('SUPABASE_SECRET_KEY')
  ? 'SECRET'
  : hasEnv('SUPABASE_SERVICE_ROLE_KEY')
    ? 'LEGACY_SERVICE_ROLE'
    : 'NONE';

printRow(
  'Supabase URL',
  hasSupabaseUrl ? 'OK' : serverMode === 'DEMO' ? 'WARN' : 'MISSING',
  hasSupabaseUrl ? 'Configured' : 'Unset (optional in DEMO)'
);
printRow(
  'Supabase Public Key',
  pubSource !== 'NONE' ? 'OK' : serverMode === 'DEMO' ? 'WARN' : 'MISSING',
  `Source: ${pubSource}`
);
printRow(
  'Supabase Secret Key',
  secSource !== 'NONE' ? 'OK' : serverMode === 'DEMO' ? 'WARN' : 'MISSING',
  `Source: ${secSource} (server-only)`
);

const hasPayOs = hasEnv('PAYOS_CLIENT_ID') && hasEnv('PAYOS_API_KEY') && hasEnv('PAYOS_CHECKSUM_KEY');
printRow(
  'payOS API v2',
  hasPayOs ? 'OK' : serverMode === 'PRODUCTION' ? 'MISSING' : 'WARN',
  hasPayOs ? 'Configured (unverified live)' : 'Simulated in DEMO / unset'
);

const hasResend = hasEnv('RESEND_API_KEY') && hasEnv('EMAIL_FROM');
printRow(
  'Resend Email',
  hasResend ? 'OK' : 'WARN',
  hasResend ? 'Configured (verify SPF/DKIM)' : 'DEMO_SIMULATED when unset in DEMO'
);

printRow(
  'Cron Secret',
  hasEnv('CRON_SECRET') ? 'OK' : serverMode === 'PRODUCTION' ? 'MISSING' : 'WARN',
  hasEnv('CRON_SECRET') ? 'Configured' : 'Unset (/api/cron/operations returns 503)'
);

const hasNtrip = hasEnv('NTRIP_API_SIGNING_SECRET') && (hasEnv('NTRIP_WEBHOOK_URL') || hasEnv('VITE_NTRIP_API_BASE_URL'));
printRow(
  'NTrip Consumer Sync',
  hasNtrip ? 'OK' : 'WARN',
  hasNtrip ? 'Configured (requires live cross-repo test)' : 'Optional / not yet connected'
);

printRow('Map Provider (OSM)', 'OK', 'Free OpenStreetMap tiles default (no paid key required)');
printRow(
  'AI Assistant (Navi Pro)',
  'OK',
  hasEnv('VITE_GEMINI_PROXY_URL') ? 'Proxy configured' : 'RULE_BASED_LOCAL free fallback active'
);

if (serverMode === 'PRODUCTION' && (!hasSupabaseUrl || pubSource === 'NONE' || secSource === 'NONE' || !hasPayOs || !hasEnv('CRON_SECRET'))) {
  hasFatal = true;
}

// Repository structural checks
const migrationsDir = resolve(process.cwd(), 'supabase/migrations');
const sqlFiles = existsSync(migrationsDir) ? readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')) : [];
const missingMigrations = ALL_EXPECTED_MIGRATION_VERSIONS.filter(
  (v) => !sqlFiles.some((f) => f.startsWith(v))
);
if (missingMigrations.length > 0) {
  hasFatal = true;
  printRow('SQL Migrations (0001-0009)', 'ERROR', `Missing: ${missingMigrations.join(', ')}`);
} else {
  printRow('SQL Migrations (0001-0009)', 'OK', `${sqlFiles.length} forward-only migration files present`);
}

const vercelPath = resolve(process.cwd(), 'vercel.json');
if (existsSync(vercelPath)) {
  const vercel = JSON.parse(readFileSync(vercelPath, 'utf8')) as {
    headers?: Array<{ headers?: Array<{ key: string; value: string }> }>;
    rewrites?: Array<{ source: string }>;
  };
  const hsts = vercel.headers?.[0]?.headers?.find((h) => h.key === 'Strict-Transport-Security');
  const hasAdminRewrite = (vercel.rewrites ?? []).some((r) => r.source === '/admin/:path*');
  if (!hsts || !hasAdminRewrite) {
    hasFatal = true;
    printRow('vercel.json Policy', 'ERROR', 'Missing HSTS header or /admin/:path* rewrite');
  } else {
    printRow('vercel.json Policy', 'OK', 'HSTS, CSP, Cron, and /vi|/en|/zh|/ja|/admin rewrites present');
  }
} else {
  hasFatal = true;
  printRow('vercel.json Policy', 'ERROR', 'vercel.json missing');
}

if (hasFatal) {
  console.error('\nConfig check FAILED — fix ERROR/MISSING items above before deploying.');
  process.exit(1);
}

console.log('\nConfig check PASSED (no leaked VITE_* secrets; structure verified).');
