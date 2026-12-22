import type { MultiServiceDatabase } from '../../types/multiService';
import type { Release05DatabaseSlice } from '../../types/release05';

export const RELEASE_05_MIGRATION_VERSION = 800;

export function buildDefaultRelease05Slice(): Release05DatabaseSlice {
  return {
    migrationVersion: RELEASE_05_MIGRATION_VERSION,
    calendarEntries: [],
    substitutions: [],
    entitlementRevocations: [],
    domainTransitionAudit: [],
  };
}

/**
 * Non-destructive Release 05 migration.
 * Preserves multiService.migrationVersion = 500, release03 = 600, release04 = 700.
 * Never resets or deletes existing user-created data.
 */
export function applyRelease05Migration(ms: MultiServiceDatabase): MultiServiceDatabase {
  const existing = ms.release05;
  if (existing && existing.migrationVersion === RELEASE_05_MIGRATION_VERSION) {
    return ms;
  }
  const defaults = buildDefaultRelease05Slice();
  if (!existing) {
    return {
      ...ms,
      release05: defaults,
    };
  }
  return {
    ...ms,
    release05: {
      ...defaults,
      ...existing,
      calendarEntries: Array.isArray(existing.calendarEntries) ? existing.calendarEntries : [],
      substitutions: Array.isArray(existing.substitutions) ? existing.substitutions : [],
      entitlementRevocations: Array.isArray(existing.entitlementRevocations) ? existing.entitlementRevocations : [],
      domainTransitionAudit: Array.isArray(existing.domainTransitionAudit) ? existing.domainTransitionAudit : [],
      migrationVersion: RELEASE_05_MIGRATION_VERSION,
    },
  };
}
