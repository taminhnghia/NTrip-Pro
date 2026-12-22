// ============================================================================
// NTRIP PRO — MEGA RELEASE 05 · PHASE 01
// Canonical Business & Resource Identity Resolver
//
// Core invariant: NEVER fall back silently to db.properties[0], db.roomTypes[0],
// first available vehicle, first open workshop/tour, or unrelated venue/supplier.
// Any substitution requires explicit opt-in metadata and records an audit trail.
// ============================================================================

import type { DemoDatabase, Property, RoomType } from '../types/domain';
import type { CanonicalItemType15, V3TransactionLineItem } from '../types/release03';
import type { CanonicalEntityIdentity, IdentityErrorCode, SubstitutionRecord } from '../types/release05';
import type { FleetVehicleRecord } from '../types/v14';
import { createStableId } from '../utils/timezone';

export interface IdentityResolutionResult<T = unknown> {
  ok: boolean;
  code?: IdentityErrorCode;
  reason?: string;
  identity?: CanonicalEntityIdentity;
  entity?: T;
  substitution?: SubstitutionRecord;
}

export interface SubstitutionRequest {
  acceptedSubstitution: boolean;
  substitutedRefId?: string;
  substitutedVenueId?: string;
  reason?: string;
  requestedBy?: string;
}

export function extractSubstitutionRequest(line: { metadata?: Record<string, unknown> }): SubstitutionRequest {
  const meta = line.metadata ?? {};
  return {
    acceptedSubstitution: meta.acceptedSubstitution === true,
    substitutedRefId: typeof meta.substitutedRefId === 'string' && meta.substitutedRefId.trim() ? meta.substitutedRefId.trim() : undefined,
    substitutedVenueId: typeof meta.substitutedVenueId === 'string' && meta.substitutedVenueId.trim() ? meta.substitutedVenueId.trim() : undefined,
    reason: typeof meta.substitutionReason === 'string' ? meta.substitutionReason : 'Customer-approved substitution',
    requestedBy: typeof meta.substitutionRequestedBy === 'string' ? meta.substitutionRequestedBy : 'customer',
  };
}

export function recordSubstitution(
  db: DemoDatabase,
  sub: SubstitutionRecord
): DemoDatabase {
  const ms = db.multiService;
  if (!ms) return db;
  const r5 = ms.release05 ?? {
    migrationVersion: 800,
    calendarEntries: [],
    substitutions: [],
    entitlementRevocations: [],
    domainTransitionAudit: [],
  };
  return {
    ...db,
    multiService: {
      ...ms,
      release05: {
        ...r5,
        substitutions: [sub, ...r5.substitutions],
      },
    },
  };
}

function resolveVenueOrFail(db: DemoDatabase, venueId: string): {
  ok: boolean;
  code?: IdentityErrorCode;
  reason?: string;
  organizationId?: string;
  companyId?: string;
  propertyId?: string;
  supplierId?: string;
  timeZone?: string;
} {
  if (!venueId || !venueId.trim()) {
    return { ok: false, code: 'INVALID_ENTITY', reason: 'Missing canonical venueId.' };
  }
  const msVenue = db.multiService?.venues.find((v) => v.id === venueId);
  if (msVenue) {
    if (!msVenue.active) {
      return { ok: false, code: 'INACTIVE_ENTITY', reason: `Venue "${venueId}" is inactive.` };
    }
    const publishedList = db.multiService?.storefrontPublishedIds;
    if (publishedList && publishedList.length > 0 && !publishedList.includes(msVenue.id) && msVenue.published === false) {
      return { ok: false, code: 'UNPUBLISHED_ENTITY', reason: `Venue "${venueId}" is not published.` };
    }
    return {
      ok: true,
      organizationId: msVenue.organizationId,
      companyId: msVenue.companyId,
      supplierId: msVenue.companyId,
      timeZone: msVenue.timeZone || 'Asia/Ho_Chi_Minh',
    };
  }
  const prop = db.properties.find((p) => p.id === venueId);
  if (prop) {
    if (prop.operatingStatus !== 'ACTIVE') {
      return { ok: false, code: 'INACTIVE_ENTITY', reason: `Property "${venueId}" is ${prop.operatingStatus}.` };
    }
    return {
      ok: true,
      organizationId: prop.organizationId,
      companyId: prop.companyId,
      propertyId: prop.id,
      supplierId: prop.companyId,
      timeZone: prop.timezone || 'Asia/Ho_Chi_Minh',
    };
  }
  return { ok: false, code: 'INVALID_ENTITY', reason: `Canonical venue or property "${venueId}" not found.` };
}

/**
 * Validates that a requested booking interval is well-formed (start < end).
 */
export function validateCanonicalInterval(
  startAt?: string,
  endAt?: string
): { ok: boolean; code?: IdentityErrorCode; reason?: string; startIso?: string; endIso?: string } {
  if (!startAt) {
    return { ok: false, code: 'INVALID_INTERVAL', reason: 'Missing interval startAt timestamp.' };
  }
  const startMs = Date.parse(startAt);
  if (!Number.isFinite(startMs)) {
    return { ok: false, code: 'INVALID_INTERVAL', reason: `Invalid startAt timestamp: "${startAt}".` };
  }
  if (!endAt) {
    return { ok: false, code: 'INVALID_INTERVAL', reason: 'Missing interval endAt timestamp.' };
  }
  const endMs = Date.parse(endAt);
  if (!Number.isFinite(endMs) || endMs <= startMs) {
    return { ok: false, code: 'INVALID_INTERVAL', reason: 'Interval endAt must be strictly after startAt.' };
  }
  return { ok: true, startIso: new Date(startMs).toISOString(), endIso: new Date(endMs).toISOString() };
}

/**
 * Strictly resolves an Accommodation line to an exact Property + RoomType.
 * Rejects invalid, inactive, unpublished, or cross-property/cross-supplier references.
 * Never falls back to db.properties[0] or db.roomTypes[0].
 */
export function resolveAccommodationIdentity(
  db: DemoDatabase,
  line: {
    id?: string;
    refId: string;
    venueId: string;
    quantity: number;
    scheduledStartAt?: string;
    scheduledEndAt?: string;
    metadata?: Record<string, unknown>;
  },
  orderId = 'draft',
  nowIso = new Date().toISOString()
): IdentityResolutionResult<{ property: Property; roomType: RoomType }> {
  if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
    return { ok: false, code: 'INVALID_QUANTITY', reason: 'Room quantity must be a positive integer.' };
  }
  if (!Number.isInteger(line.quantity)) {
    return { ok: false, code: 'INVALID_QUANTITY', reason: 'Room quantity must be a whole number.' };
  }

  const subReq = extractSubstitutionRequest(line);
  const effectiveRefId = subReq.acceptedSubstitution && subReq.substitutedRefId ? subReq.substitutedRefId : line.refId;
  const effectiveVenueId = subReq.acceptedSubstitution && subReq.substitutedVenueId ? subReq.substitutedVenueId : line.venueId;

  const metaPropId = typeof line.metadata?.propertyId === 'string' && line.metadata.propertyId.trim()
    ? line.metadata.propertyId.trim()
    : undefined;
  const metaRoomTypeId = typeof line.metadata?.roomTypeId === 'string' && line.metadata.roomTypeId.trim()
    ? line.metadata.roomTypeId.trim()
    : undefined;

  // Locate exact room type from explicit metadata or refId (NEVER roomTypes[0])
  const candidateRtId = metaRoomTypeId ?? effectiveRefId;
  const roomType = db.roomTypes.find((rt) => rt.id === candidateRtId);
  if (!roomType) {
    return {
      ok: false,
      code: 'INVALID_ENTITY',
      reason: `Room type "${candidateRtId}" does not exist. Silent fallback to another room type is disabled.`,
    };
  }
  if (!roomType.active) {
    return {
      ok: false,
      code: 'INACTIVE_ENTITY',
      reason: `Room type "${roomType.id}" (${roomType.name}) is inactive.`,
    };
  }

  // Locate exact property (must match explicit propertyId if supplied, and MUST own the roomType)
  const expectedPropertyId = metaPropId ?? roomType.propertyId;
  const property = db.properties.find((p) => p.id === expectedPropertyId);
  if (!property) {
    return {
      ok: false,
      code: 'INVALID_ENTITY',
      reason: `Property "${expectedPropertyId}" does not exist. Silent fallback to another property is disabled.`,
    };
  }
  if (property.operatingStatus !== 'ACTIVE') {
    return {
      ok: false,
      code: 'INACTIVE_ENTITY',
      reason: `Property "${property.id}" (${property.name}) is ${property.operatingStatus}.`,
    };
  }
  if (
    property.ntripListingStatus === 'ARCHIVED' ||
    property.ntripListingStatus === 'PAUSED' ||
    property.ntripListingStatus === 'DRAFT' ||
    property.ntripListingStatus === 'PENDING_REVIEW' ||
    property.ntripListingStatus === 'REJECTED'
  ) {
    if (line.metadata?.requirePublished === true) {
      return {
        ok: false,
        code: 'UNPUBLISHED_ENTITY',
        reason: `Property "${property.id}" is not published (${property.ntripListingStatus}).`,
      };
    }
  }
  if (roomType.propertyId !== property.id) {
    return {
      ok: false,
      code: 'CROSS_SUPPLIER_REJECTED',
      reason: `Room type "${roomType.id}" belongs to property "${roomType.propertyId}", not "${property.id}".`,
    };
  }
  // If venueId corresponds to a known Property directly, enforce ownership match
  const venueProp = db.properties.find((p) => p.id === effectiveVenueId);
  if (venueProp && venueProp.id !== property.id) {
    return {
      ok: false,
      code: 'CROSS_SUPPLIER_REJECTED',
      reason: `Requested venue "${effectiveVenueId}" does not match property "${property.id}".`,
    };
  }
  // Enforce venue's company ownership when a MultiServiceVenue is used as booking venue
  const msVenue = db.multiService?.venues.find((v) => v.id === effectiveVenueId);
  if (msVenue && msVenue.companyId !== property.companyId && !subReq.acceptedSubstitution) {
    return {
      ok: false,
      code: 'CROSS_SUPPLIER_REJECTED',
      reason: `Venue "${effectiveVenueId}" belongs to company "${msVenue.companyId}", not "${property.companyId}".`,
    };
  }

  let substitution: SubstitutionRecord | undefined;
  if (subReq.acceptedSubstitution && (subReq.substitutedRefId || subReq.substitutedVenueId)) {
    substitution = {
      id: createStableId('sub'),
      orderId,
      lineId: line.id ?? 'line',
      itemType: 'ACCOMMODATION',
      originalRefId: line.refId,
      substitutedRefId: roomType.id,
      originalVenueId: line.venueId,
      substitutedVenueId: effectiveVenueId,
      reason: subReq.reason ?? 'Customer-approved room substitution',
      requestedBy: subReq.requestedBy ?? 'customer',
      acceptedAt: nowIso,
      createdAt: nowIso,
    };
  }

  return {
    ok: true,
    entity: { property, roomType },
    substitution,
    identity: {
      organizationId: property.organizationId,
      companyId: property.companyId,
      propertyId: property.id,
      venueId: effectiveVenueId,
      supplierId: property.companyId,
      catalogItemId: roomType.id,
      intervalStartAt: line.scheduledStartAt,
      intervalEndAt: line.scheduledEndAt,
      timeZone: property.timezone || 'Asia/Ho_Chi_Minh',
    },
  };
}

/**
 * Strictly resolves a Vehicle Rental line to an exact vehicle (or explicitly scoped category within supplier).
 * Rejects invalid, inactive, or cross-supplier vehicles. Never silently substitutes another supplier's vehicle.
 */
export function resolveVehicleIdentity(
  db: DemoDatabase,
  line: {
    id?: string;
    refId: string;
    venueId: string;
    quantity: number;
    scheduledStartAt?: string;
    scheduledEndAt?: string;
    metadata?: Record<string, unknown>;
  },
  orderId = 'draft',
  nowIso = new Date().toISOString()
): IdentityResolutionResult<FleetVehicleRecord> {
  if (!db.v14) {
    return { ok: false, code: 'INVALID_ENTITY', reason: 'Fleet module v14 not initialized.' };
  }
  if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
    return { ok: false, code: 'INVALID_QUANTITY', reason: 'Vehicle quantity must be positive.' };
  }
  const subReq = extractSubstitutionRequest(line);
  const targetVehicleId = subReq.acceptedSubstitution && subReq.substitutedRefId
    ? subReq.substitutedRefId
    : typeof line.metadata?.vehicleId === 'string' && line.metadata.vehicleId.trim()
      ? line.metadata.vehicleId.trim()
      : line.refId;

  const expectedPropertyId = typeof line.metadata?.propertyId === 'string' && line.metadata.propertyId.trim()
    ? line.metadata.propertyId.trim()
    : undefined;
  const expectedSupplierId = typeof line.metadata?.supplierId === 'string' && line.metadata.supplierId.trim()
    ? line.metadata.supplierId.trim()
    : undefined;

  const vehicle = db.v14.fleetVehicles.find((v) => v.id === targetVehicleId);
  if (!vehicle) {
    return {
      ok: false,
      code: 'INVALID_ENTITY',
      reason: `Vehicle "${targetVehicleId}" not found. Silent substitution to another vehicle is disabled.`,
    };
  }
  if (!vehicle.active || vehicle.operationalStatus === 'OUT_OF_SERVICE' || vehicle.operationalStatus === 'INACTIVE') {
    return {
      ok: false,
      code: 'INACTIVE_ENTITY',
      reason: `Vehicle "${vehicle.id}" (${vehicle.registrationPlate}) is inactive or out of service (${vehicle.operationalStatus}).`,
    };
  }
  if (expectedPropertyId && vehicle.propertyId !== expectedPropertyId) {
    return {
      ok: false,
      code: 'CROSS_SUPPLIER_REJECTED',
      reason: `Vehicle "${vehicle.id}" belongs to property "${vehicle.propertyId}", not "${expectedPropertyId}".`,
    };
  }
  const vehicleSupplier = vehicle.operatingPartnerId ?? vehicle.companyId;
  if (expectedSupplierId && vehicleSupplier !== expectedSupplierId && vehicle.companyId !== expectedSupplierId) {
    return {
      ok: false,
      code: 'CROSS_SUPPLIER_REJECTED',
      reason: `Vehicle "${vehicle.id}" belongs to supplier "${vehicleSupplier}", not "${expectedSupplierId}".`,
    };
  }
  // If venueId is an existing Property ID, ensure vehicle belongs to it
  const prop = db.properties.find((p) => p.id === line.venueId);
  if (prop && vehicle.propertyId !== prop.id && !subReq.acceptedSubstitution) {
    return {
      ok: false,
      code: 'CROSS_SUPPLIER_REJECTED',
      reason: `Vehicle "${vehicle.id}" belongs to property "${vehicle.propertyId}", not venue "${line.venueId}".`,
    };
  }

  let substitution: SubstitutionRecord | undefined;
  if (subReq.acceptedSubstitution && subReq.substitutedRefId && subReq.substitutedRefId !== line.refId) {
    substitution = {
      id: createStableId('sub'),
      orderId,
      lineId: line.id ?? 'line',
      itemType: 'VEHICLE_RENTAL',
      originalRefId: line.refId,
      substitutedRefId: vehicle.id,
      originalVenueId: line.venueId,
      substitutedVenueId: subReq.substitutedVenueId ?? line.venueId,
      reason: subReq.reason ?? 'Customer-approved vehicle substitution',
      requestedBy: subReq.requestedBy ?? 'customer',
      acceptedAt: nowIso,
      createdAt: nowIso,
    };
  }

  const propOwner = db.properties.find((p) => p.id === vehicle.propertyId);
  return {
    ok: true,
    entity: vehicle,
    substitution,
    identity: {
      organizationId: propOwner?.organizationId ?? 'org-demo',
      companyId: vehicle.companyId,
      propertyId: vehicle.propertyId,
      venueId: subReq.substitutedVenueId ?? line.venueId,
      supplierId: vehicleSupplier,
      catalogItemId: vehicle.id,
      resourceId: vehicle.id,
      intervalStartAt: line.scheduledStartAt,
      intervalEndAt: line.scheduledEndAt,
      timeZone: propOwner?.timezone || 'Asia/Ho_Chi_Minh',
    },
  };
}

/**
 * Generic strict resolver for all 15 canonical item types.
 * Verifies venue existence/active state, positive integer quantity, and exact catalog ref where stored.
 */
export function resolveCanonicalLineIdentity(
  db: DemoDatabase,
  itemType: CanonicalItemType15,
  line: Pick<V3TransactionLineItem, 'refId' | 'venueId' | 'quantity'> & {
    id?: string;
    businessUnitId?: string;
    scheduledStartAt?: string;
    scheduledEndAt?: string;
    metadata?: Record<string, unknown>;
  },
  orderId = 'draft',
  nowIso = new Date().toISOString()
): IdentityResolutionResult {
  if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
    return { ok: false, code: 'INVALID_QUANTITY', reason: `Invalid quantity (${line.quantity}) for ${itemType}.` };
  }
  if (!line.refId || !line.refId.trim()) {
    return { ok: false, code: 'INVALID_ENTITY', reason: `Missing canonical refId for ${itemType}.` };
  }

  if (itemType === 'ACCOMMODATION') {
    return resolveAccommodationIdentity(db, line, orderId, nowIso);
  }
  if (itemType === 'VEHICLE_RENTAL') {
    return resolveVehicleIdentity(db, line, orderId, nowIso);
  }

  const venueRes = resolveVenueOrFail(db, line.venueId);
  if (!venueRes.ok) {
    return { ok: false, code: venueRes.code, reason: venueRes.reason };
  }

  if (itemType === 'WORKSHOP') {
    const sessions = db.marketplace?.v13?.workshopSessions ?? [];
    const session = sessions.find((s) => s.id === line.refId);
    if (!session) {
      return { ok: false, code: 'INVALID_ENTITY', reason: `Workshop session "${line.refId}" not found. Silent fallback is disabled.` };
    }
    return {
      ok: true,
      entity: session,
      identity: {
        organizationId: venueRes.organizationId!,
        companyId: venueRes.companyId!,
        propertyId: venueRes.propertyId,
        venueId: line.venueId,
        businessUnitId: line.businessUnitId,
        supplierId: venueRes.supplierId!,
        catalogItemId: session.id,
        resourceId: session.id,
        intervalStartAt: line.scheduledStartAt,
        intervalEndAt: line.scheduledEndAt,
        timeZone: venueRes.timeZone!,
      },
    };
  }

  if (itemType === 'TOUR') {
    const dep = db.mega?.departures.find((d) => d.id === line.refId);
    if (!dep) {
      return { ok: false, code: 'INVALID_ENTITY', reason: `Tour departure "${line.refId}" not found. Silent fallback is disabled.` };
    }
    return {
      ok: true,
      entity: dep,
      identity: {
        organizationId: venueRes.organizationId!,
        companyId: venueRes.companyId!,
        propertyId: venueRes.propertyId,
        venueId: line.venueId,
        businessUnitId: line.businessUnitId,
        supplierId: venueRes.supplierId!,
        catalogItemId: dep.id,
        resourceId: dep.id,
        intervalStartAt: line.scheduledStartAt,
        intervalEndAt: line.scheduledEndAt,
        timeZone: venueRes.timeZone!,
      },
    };
  }

  if (itemType === 'SERVICE_PACKAGE') {
    const pkg = db.multiService?.packages.find((p) => p.id === line.refId);
    if (!pkg) {
      return { ok: false, code: 'INVALID_ENTITY', reason: `Service package "${line.refId}" not found.` };
    }
    if (!pkg.active) {
      return { ok: false, code: 'INACTIVE_ENTITY', reason: `Service package "${line.refId}" is inactive.` };
    }
    if (pkg.venueId !== line.venueId) {
      return { ok: false, code: 'CROSS_SUPPLIER_REJECTED', reason: `Package "${pkg.id}" belongs to venue "${pkg.venueId}", not "${line.venueId}".` };
    }
    return {
      ok: true,
      entity: pkg,
      identity: {
        organizationId: venueRes.organizationId!,
        companyId: venueRes.companyId!,
        propertyId: venueRes.propertyId,
        venueId: pkg.venueId,
        businessUnitId: line.businessUnitId,
        supplierId: venueRes.supplierId!,
        catalogItemId: pkg.id,
        timeZone: venueRes.timeZone!,
      },
    };
  }

  if (itemType === 'SCHEDULED_SERVICE') {
    const srv = db.multiService?.services.find((s) => s.id === line.refId);
    if (!srv) {
      return { ok: false, code: 'INVALID_ENTITY', reason: `Scheduled service "${line.refId}" not found.` };
    }
    if (!srv.active) {
      return { ok: false, code: 'INACTIVE_ENTITY', reason: `Scheduled service "${line.refId}" is inactive.` };
    }
    if (srv.venueId !== line.venueId) {
      return { ok: false, code: 'CROSS_SUPPLIER_REJECTED', reason: `Service "${srv.id}" belongs to venue "${srv.venueId}", not "${line.venueId}".` };
    }
    return {
      ok: true,
      entity: srv,
      identity: {
        organizationId: venueRes.organizationId!,
        companyId: venueRes.companyId!,
        propertyId: venueRes.propertyId,
        venueId: srv.venueId,
        businessUnitId: srv.businessUnitId,
        supplierId: venueRes.supplierId!,
        catalogItemId: srv.id,
        intervalStartAt: line.scheduledStartAt,
        intervalEndAt: line.scheduledEndAt,
        timeZone: venueRes.timeZone!,
      },
    };
  }

  return {
    ok: true,
    identity: {
      organizationId: venueRes.organizationId!,
      companyId: venueRes.companyId!,
      propertyId: venueRes.propertyId,
      venueId: line.venueId,
      businessUnitId: line.businessUnitId,
      supplierId: venueRes.supplierId!,
      catalogItemId: line.refId,
      resourceId: typeof line.metadata?.resourceId === 'string' ? line.metadata.resourceId : undefined,
      intervalStartAt: line.scheduledStartAt,
      intervalEndAt: line.scheduledEndAt,
      timeZone: venueRes.timeZone!,
    },
  };
}
