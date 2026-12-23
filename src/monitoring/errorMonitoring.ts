// ============================================================================
// NTRIP PRO — MEGA RELEASE 11 · SECTION 14
// Sentry-Ready Error Monitoring Wrapper (Zero PII, Zero Hardcoded DSN)
// Operates safely as a local redacted sink when VITE_SENTRY_DSN is unset.
// ============================================================================

import { redactSensitiveData } from '../security/securityHardening';

export type ServiceHealthStatus =
  | 'CONNECTED'
  | 'DEGRADED'
  | 'DISCONNECTED'
  | 'NOT_CONFIGURED'
  | 'BLOCKED'
  | 'NOT_VERIFIED';

export interface MonitoringEvent {
  id: string;
  level: 'info' | 'warning' | 'error';
  message: string;
  context?: Record<string, unknown>;
  correlationId?: string;
  occurredAt: string;
}

export interface MonitoringConfig {
  dsn: string | null;
  environment: string;
  release: string;
  enabled: boolean;
}

export function readMonitoringConfig(
  env?: Record<string, string | undefined>
): MonitoringConfig {
  const source: Record<string, string | undefined> =
    env ?? ((typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string | undefined> }).env) || {});
  const dsn = (source.VITE_SENTRY_DSN ?? '').trim() || null;
  const environment = (source.VITE_OPERATING_MODE ?? 'DEMO').trim().toUpperCase();
  const release = (source.VITE_APP_VERSION ?? '1.8.0').trim();
  const enabled = Boolean(dsn && dsn.startsWith('https://'));
  return { dsn, environment, release, enabled };
}

const recentEvents: MonitoringEvent[] = [];
const MAX_LOCAL_EVENTS = 50;

/**
 * Records a structured, secret-redacted diagnostic event.
 * Never logs raw tokens, passwords, payment secrets, or personal emails/phones.
 */
export function captureRedactedEvent(
  level: MonitoringEvent['level'],
  message: string,
  context?: Record<string, unknown>,
  correlationId?: string
): MonitoringEvent {
  const safeContext = context
    ? (redactSensitiveData(context) as Record<string, unknown>)
    : undefined;
  const safeMessage = String(redactSensitiveData(message));

  const event: MonitoringEvent = {
    id: `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    level,
    message: safeMessage,
    context: safeContext,
    correlationId,
    occurredAt: new Date().toISOString(),
  };

  recentEvents.unshift(event);
  if (recentEvents.length > MAX_LOCAL_EVENTS) {
    recentEvents.length = MAX_LOCAL_EVENTS;
  }

  if (typeof window !== 'undefined') {
    const sink = (window as unknown as { __NTRIP_SENTRY__?: { captureMessage?: (m: string, extra?: unknown) => void } })
      .__NTRIP_SENTRY__;
    if (sink?.captureMessage) {
      sink.captureMessage(safeMessage, { level, extra: safeContext, tags: { correlationId } });
    }
  }

  return event;
}

export function getRecentMonitoringEvents(): readonly MonitoringEvent[] {
  return recentEvents.slice();
}

export function clearRecentMonitoringEvents(): void {
  recentEvents.length = 0;
}

export function buildHealthBadgeClasses(status: ServiceHealthStatus): string {
  switch (status) {
    case 'CONNECTED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
    case 'DEGRADED':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
    case 'DISCONNECTED':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800';
    case 'BLOCKED':
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800';
    case 'NOT_VERIFIED':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800';
    case 'NOT_CONFIGURED':
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}
