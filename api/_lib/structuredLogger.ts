// ============================================================================
// NTRIP PRO — V1.9.0 · PRIVACY-CONSCIOUS STRUCTURED LOGGER
// Automatically redacts secrets, API keys, JWTs, emails, and sensitive fields
// before writing structured operational logs.
// ============================================================================

const SENSITIVE_FIELD_RE = /(secret|token|password|api[-_]?key|checksum|authorization|cookie|credential|private[-_]?key|db[-_]?url|dsn)/i;
const EMAIL_RE = /([a-zA-Z0-9._%+-]{1,2})[a-zA-Z0-9._%+-]*(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
const BEARER_OR_KEY_RE = /\b(sb_secret_[A-Za-z0-9_-]+|sb_publishable_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g;

export type LogLevel = 'info' | 'warn' | 'error';

export function redactLogValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[DEPTH_LIMIT]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(BEARER_OR_KEY_RE, '[REDACTED_KEY]')
      .replace(EMAIL_RE, '$1***$2')
      .slice(0, 400);
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => redactLogValue(item, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_FIELD_RE.test(k) ? '[REDACTED]' : redactLogValue(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

export function buildStructuredLogEntry(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>
): Record<string, unknown> {
  return {
    ts: new Date().toISOString(),
    level,
    service: 'ntrip-pro-api',
    event: event.slice(0, 120),
    ...(meta ? { meta: redactLogValue(meta) } : {}),
  };
}

export function logEvent(level: LogLevel, event: string, meta?: Record<string, unknown>): void {
  const entry = buildStructuredLogEntry(level, event, meta);
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}
