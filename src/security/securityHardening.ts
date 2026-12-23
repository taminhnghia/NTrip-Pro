// ============================================================================
// NTRIP PRO — MEGA RELEASE 09 · SECTION 13
// Security Hardening Utilities: Log Redaction, Rate Limiting, Safe Errors,
// Role-to-Permission Mapping & Security Header Policy.
// Zero secrets or credentials are stored in this module.
// ============================================================================

export const SENSITIVE_KEY_PATTERN =
  /(password|passphrase|secret|token|authorization|apikey|api_key|checksum|client_id|resend|cron_secret|service_role|cookie|set-cookie|private_key|signing_secret|card_number|cvv|pin|ssn|email|phone)/i;

const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_PATTERN = /\+?\d[\d\s\-()]{7,}\d/g;

function redactString(input: string): string {
  return input
    .replace(BEARER_PATTERN, 'Bearer [REDACTED]')
    .replace(JWT_PATTERN, '[REDACTED_JWT]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(PHONE_PATTERN, '[REDACTED_PHONE]');
}

/**
 * Recursively strips tokens, credentials, and personal contact data before
 * writing diagnostic logs or displaying support telemetry.
 */
export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map((item) => redactSensitiveData(item, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return out;
  }
  return '[UNSERIALIZABLE]';
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export interface SlidingWindowRateLimiter {
  check(key: string, nowMs?: number): RateLimitResult;
  reset(key?: string): void;
}

/**
 * In-memory sliding-window rate limiter suitable for client request throttling
 * and edge/API handler verification.
 */
export function createRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
}): SlidingWindowRateLimiter {
  const maxRequests = Math.max(1, options.maxRequests);
  const windowMs = Math.max(100, options.windowMs);
  const buckets = new Map<string, number[]>();

  return {
    check(key: string, nowMs: number = Date.now()): RateLimitResult {
      const normalizedKey = key.trim() || 'anonymous';
      const cutoff = nowMs - windowMs;
      const history = (buckets.get(normalizedKey) ?? []).filter((ts) => ts > cutoff);

      if (history.length >= maxRequests) {
        const oldest = history[0] ?? nowMs;
        buckets.set(normalizedKey, history);
        return {
          allowed: false,
          remaining: 0,
          resetAtMs: oldest + windowMs,
        };
      }

      history.push(nowMs);
      buckets.set(normalizedKey, history);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - history.length),
        resetAtMs: (history[0] ?? nowMs) + windowMs,
      };
    },
    reset(key?: string): void {
      if (key) buckets.delete(key.trim() || 'anonymous');
      else buckets.clear();
    },
  };
}

export interface SafeErrorPayload {
  code: string;
  message: string;
  requestId: string;
  retryable: boolean;
}

/**
 * Converts arbitrary internal or transport errors into a safe, user-facing
 * payload with no stack traces, SQL fragments, or credential leaks.
 */
export function sanitizeErrorResponse(
  error: unknown,
  requestId: string = `req-${Date.now().toString(36)}`
): SafeErrorPayload {
  const errObj = error && typeof error === 'object' ? (error as Record<string, unknown>) : null;
  const rawCode = typeof errObj?.code === 'string' ? errObj.code : 'INTERNAL_ERROR';
  const status = typeof errObj?.status === 'number' ? errObj.status : undefined;

  if (rawCode === 'CONFIG_INVALID') {
    return {
      code: 'CONFIG_INVALID',
      message: 'Connected pilot configuration is incomplete. Contact a platform administrator.',
      requestId,
      retryable: false,
    };
  }
  if (rawCode === 'AUTH_REQUIRED' || status === 401) {
    return {
      code: 'AUTH_REQUIRED',
      message: 'Please sign in again to continue.',
      requestId,
      retryable: false,
    };
  }
  if (rawCode === 'FORBIDDEN' || status === 403) {
    return {
      code: 'FORBIDDEN',
      message: 'You do not have permission to perform this action.',
      requestId,
      retryable: false,
    };
  }
  if (rawCode === 'CONFLICT' || status === 409) {
    return {
      code: 'CONFLICT',
      message: 'This record was updated by another session. Refresh and try again.',
      requestId,
      retryable: true,
    };
  }
  if (rawCode === 'NOT_FOUND' || status === 404) {
    return {
      code: 'NOT_FOUND',
      message: 'The requested record could not be found.',
      requestId,
      retryable: false,
    };
  }
  if (rawCode === 'RATE_LIMITED' || status === 429) {
    return {
      code: 'RATE_LIMITED',
      message: 'Too many requests in a short window. Please wait a moment and retry.',
      requestId,
      retryable: true,
    };
  }
  if (rawCode === 'NETWORK') {
    return {
      code: 'NETWORK',
      message: 'Network request could not reach the server. Check connectivity and try again.',
      requestId,
      retryable: true,
    };
  }

  return {
    code: 'OPERATION_FAILED',
    message: 'The operation could not be completed safely. Please retry or contact support.',
    requestId,
    retryable: true,
  };
}

export type PlatformRole =
  | 'PLATFORM_ADMIN'
  | 'COMPANY_OWNER'
  | 'PROPERTY_MANAGER'
  | 'RECEPTIONIST'
  | 'CASHIER'
  | 'ACCOUNTANT'
  | 'SERVICE_EMPLOYEE'
  | 'PARTNER'
  | 'CUSTOMER';

export const ROLE_PERMISSION_MAP: Record<PlatformRole, readonly string[]> = {
  PLATFORM_ADMIN: [
    'system:health:read',
    'tenants:read',
    'tenants:manage',
    'partners:approve',
    'ledger:read',
    'audit:read',
    'integrations:manage',
  ],
  COMPANY_OWNER: [
    'org:manage',
    'members:invite',
    'venues:write',
    'services:write',
    'bookings:manage',
    'orders:read',
    'ledger:read',
    'settlements:read',
    'audit:read',
    'ops:manage',
  ],
  PROPERTY_MANAGER: [
    'branch:manage',
    'venues:write',
    'services:write',
    'inventory:write',
    'bookings:manage',
    'orders:read',
    'ops:manage',
  ],
  RECEPTIONIST: ['bookings:read', 'bookings:manage', 'bookings:checkin', 'tasks:write'],
  CASHIER: ['orders:read', 'payments:simulate', 'bookings:read'],
  ACCOUNTANT: ['orders:read', 'ledger:read', 'ledger:append', 'settlements:read', 'audit:read'],
  SERVICE_EMPLOYEE: ['bookings:read', 'tasks:write'],
  PARTNER: ['venues:write', 'services:write', 'inventory:write', 'bookings:manage', 'settlements:read'],
  CUSTOMER: ['catalog:read', 'bookings:own:create', 'bookings:own:read', 'reviews:own:create'],
};

export function hasServerPermission(role: string, permission: string): boolean {
  const perms = ROLE_PERMISSION_MAP[role as PlatformRole];
  if (!perms) return false;
  return perms.includes('*') || perms.includes(permission);
}

export interface SecurityHeaderEntry {
  key: string;
  value: string;
}

/**
 * Baseline HTTP security header policy aligned with vercel.json.
 * Permits OpenStreetMap tiles, Google Fonts, and configured HTTPS API origins
 * without allowing inline script execution or arbitrary third-party frames.
 */
export function buildSecurityHeadersPolicy(): SecurityHeaderEntry[] {
  return [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), payment=(), geolocation=(self)' },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    {
      key: 'Content-Security-Policy',
      value: [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://images.unsplash.com https://picsum.photos",
        "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://nominatim.openstreetmap.org https://*.ingest.sentry.io",
        "frame-ancestors 'self'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; '),
    },
  ];
}
