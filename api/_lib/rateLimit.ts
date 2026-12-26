// ============================================================================
// NTRIP PRO — ULTRA 01 · SHARED SERVER-SIDE RATE LIMITER
// Lightweight sliding-window limiter for serverless API endpoints.
// Note: In multi-instance serverless deployments, pair with CDN/WAF edge rules.
// ============================================================================

import { createRateLimiter, type SlidingWindowRateLimiter } from '../../src/security/securityHardening.js';

const limiters = new Map<string, SlidingWindowRateLimiter>();

export function getClientKey(headers?: Record<string, string | string[] | undefined>): string {
  if (!headers) return 'unknown';
  const raw = headers['x-forwarded-for'] ?? headers['X-Forwarded-For'] ?? headers['x-real-ip'];
  const first = (Array.isArray(raw) ? raw[0] : raw ?? '').split(',')[0]?.trim();
  return first || 'unknown';
}

export function checkEndpointRateLimit(
  bucketName: string,
  headers: Record<string, string | string[] | undefined> | undefined,
  options: { maxRequests: number; windowMs: number }
): { allowed: boolean; retryAfterSec: number; remaining: number } {
  let limiter = limiters.get(bucketName);
  if (!limiter) {
    limiter = createRateLimiter(options);
    limiters.set(bucketName, limiter);
  }
  const key = getClientKey(headers);
  const result = limiter.check(key);
  return {
    allowed: result.allowed,
    remaining: result.remaining,
    retryAfterSec: Math.max(1, Math.ceil((result.resetAtMs - Date.now()) / 1000)),
  };
}
