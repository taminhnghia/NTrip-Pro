import type { MarketplaceListing } from '../types/marketplace';
import type { MarketplaceV13Database, ServiceUnit, ServiceUnitType } from '../types/v13';
import { getEligibleStaffForServiceUnit } from './sharedResourceService';

export const MINIMUM_CATALOG_TARGETS: Partial<Record<ServiceUnitType, number>> = {
  COFFEE: 20,
  RESTAURANT: 30,
  SPA: 12,
  WORKSHOP: 6,
  SPORTS: 3, // courts/resources + equipment
  SALON: 10,
  RETAIL: 20,
};

export interface UnitQualityIssue {
  unitId: string;
  venueId: string;
  venueName: string;
  unitName: string;
  unitType: ServiceUnitType;
  code:
    | 'EMPTY_CATALOG'
    | 'BELOW_TARGET_CATALOG'
    | 'MISSING_PHOTO'
    | 'MISSING_PRICE'
    | 'UNASSIGNED_STAFF'
    | 'NO_UPCOMING_WORKSHOP'
    | 'INCOMPLETE_TRANSLATION';
  severity: 'ERROR' | 'WARN';
  message: string;
}

export interface DemoDataQualityReport {
  venueCount: number;
  publishedVenueCount: number;
  activeServiceUnitCount: number;
  activeProductCount: number;
  emptyCatalogCount: number;
  belowTargetUnitCount: number;
  missingPhotoCount: number;
  missingPriceCount: number;
  unassignedStaffUnitCount: number;
  missingWorkshopAvailabilityCount: number;
  brokenListingRefCount: number;
  incompleteTranslationCount: number;
  issues: UnitQualityIssue[];
  operationalUnitTypes: ServiceUnitType[];
  fallbackUnitTypes: ServiceUnitType[];
}

export const OPERATIONAL_TEMPLATE_UNIT_TYPES: ServiceUnitType[] = [
  'COFFEE',
  'RESTAURANT',
  'SPA',
  'YOGA',
  'WORKSHOP',
  'SPORTS',
  'SALON',
  'FARM',
  'RETAIL',
  'ENTERTAINMENT',
  'PHOTOGRAPHY',
  'EVENT_SPACE',
];

export function getUnitReadinessIssues(
  unit: ServiceUnit,
  venueName: string,
  v13: MarketplaceV13Database,
): UnitQualityIssue[] {
  const issues: UnitQualityIssue[] = [];
  const activeProds = v13.products.filter((p) => p.serviceUnitId === unit.id && p.active);

  if (unit.unitType === 'SPORTS') {
    const courts = v13.sharedResources.filter(
      (r) =>
        r.venueId === unit.venueId &&
        r.active &&
        (r.type === 'COURT' || r.type === 'EQUIPMENT' || r.type === 'OUTDOOR_AREA') &&
        (r.serviceUnitIds.length === 0 || r.serviceUnitIds.includes(unit.id)),
    );
    if (courts.length === 0) {
      issues.push({
        unitId: unit.id, venueId: unit.venueId, venueName, unitName: unit.name, unitType: unit.unitType,
        code: 'EMPTY_CATALOG', severity: 'ERROR', message: 'Chưa có sân/tài nguyên đặt theo giờ đang hoạt động.',
      });
    } else if (courts.length < 3) {
      issues.push({
        unitId: unit.id, venueId: unit.venueId, venueName, unitName: unit.name, unitType: unit.unitType,
        code: 'BELOW_TARGET_CATALOG', severity: 'WARN', message: `Chỉ có ${courts.length}/3 sân tiêu chuẩn.`,
      });
    }
  } else {
    if (activeProds.length === 0) {
      issues.push({
        unitId: unit.id, venueId: unit.venueId, venueName, unitName: unit.name, unitType: unit.unitType,
        code: 'EMPTY_CATALOG', severity: 'ERROR', message: 'Bộ phận đang mở nhưng chưa có sản phẩm/dịch vụ hoạt động.',
      });
    } else {
      const target = MINIMUM_CATALOG_TARGETS[unit.unitType];
      if (target && activeProds.length < target) {
        issues.push({
          unitId: unit.id, venueId: unit.venueId, venueName, unitName: unit.name, unitType: unit.unitType,
          code: 'BELOW_TARGET_CATALOG', severity: 'WARN', message: `Hiện có ${activeProds.length}/${target} mục tiêu khuyến nghị.`,
        });
      }
    }
  }

  for (const p of activeProds) {
    if (!p.imageUrl || p.imageUrl.trim() === '') {
      issues.push({
        unitId: unit.id, venueId: unit.venueId, venueName, unitName: unit.name, unitType: unit.unitType,
        code: 'MISSING_PHOTO', severity: 'WARN', message: `Sản phẩm "${p.name}" thiếu ảnh đại diện.`,
      });
    }
    if (!p.retailPriceVnd || p.retailPriceVnd <= 0) {
      issues.push({
        unitId: unit.id, venueId: unit.venueId, venueName, unitName: unit.name, unitType: unit.unitType,
        code: 'MISSING_PRICE', severity: 'ERROR', message: `Sản phẩm "${p.name}" chưa có giá hợp lệ.`,
      });
    }
    if (!p.localizedName?.en || !p.localizedName?.zh || !p.localizedName?.ja) {
      issues.push({
        unitId: unit.id, venueId: unit.venueId, venueName, unitName: unit.name, unitType: unit.unitType,
        code: 'INCOMPLETE_TRANSLATION', severity: 'WARN', message: `Sản phẩm "${p.name}" thiếu bản dịch EN/ZH/JA.`,
      });
    }
  }

  if (unit.unitType === 'SPA' || unit.unitType === 'SALON') {
    const staff = getEligibleStaffForServiceUnit(v13.sharedResources, unit.venueId, unit.id);
    if (staff.length === 0) {
      issues.push({
        unitId: unit.id, venueId: unit.venueId, venueName, unitName: unit.name, unitType: unit.unitType,
        code: 'UNASSIGNED_STAFF', severity: 'WARN', message: 'Chưa phân công chuyên viên/stylist cho cơ sở này.',
      });
    }
  }

  if (unit.unitType === 'WORKSHOP') {
    const sessions = v13.workshopSessions.filter(
      (s) => s.venueId === unit.venueId && (s.serviceUnitId === unit.id || !s.serviceUnitId) && s.status === 'OPEN',
    );
    if (sessions.length === 0) {
      issues.push({
        unitId: unit.id, venueId: unit.venueId, venueName, unitName: unit.name, unitType: unit.unitType,
        code: 'NO_UPCOMING_WORKSHOP', severity: 'WARN', message: 'Chưa có lịch buổi học mở đăng ký.',
      });
    }
  }

  return issues;
}

export function auditDemoDataQuality(
  v13: MarketplaceV13Database,
  listings: MarketplaceListing[] = [],
): DemoDataQualityReport {
  const venueById = new Map(v13.venues.map((v) => [v.id, v]));
  const activeUnits = v13.serviceUnits.filter((u) => u.active);
  const activeProducts = v13.products.filter((p) => p.active);

  const issues: UnitQualityIssue[] = [];
  for (const unit of activeUnits) {
    const venue = venueById.get(unit.venueId);
    if (!venue) continue;
    issues.push(...getUnitReadinessIssues(unit, venue.name, v13));
  }

  const brokenListingRefCount = listings.filter((l) => {
    if (l.venueId && !venueById.has(l.venueId)) return true;
    if (l.serviceUnitId && !v13.serviceUnits.some((u) => u.id === l.serviceUnitId)) return true;
    return false;
  }).length;

  const uniqueUnitTypes = Array.from(new Set(activeUnits.map((u) => u.unitType)));
  const opSet = new Set(OPERATIONAL_TEMPLATE_UNIT_TYPES);

  return {
    venueCount: v13.venues.length,
    publishedVenueCount: v13.venues.filter((v) => v.published).length,
    activeServiceUnitCount: activeUnits.length,
    activeProductCount: activeProducts.length,
    emptyCatalogCount: issues.filter((i) => i.code === 'EMPTY_CATALOG').length,
    belowTargetUnitCount: issues.filter((i) => i.code === 'BELOW_TARGET_CATALOG').length,
    missingPhotoCount: issues.filter((i) => i.code === 'MISSING_PHOTO').length,
    missingPriceCount: issues.filter((i) => i.code === 'MISSING_PRICE').length,
    unassignedStaffUnitCount: issues.filter((i) => i.code === 'UNASSIGNED_STAFF').length,
    missingWorkshopAvailabilityCount: issues.filter((i) => i.code === 'NO_UPCOMING_WORKSHOP').length,
    brokenListingRefCount,
    incompleteTranslationCount: issues.filter((i) => i.code === 'INCOMPLETE_TRANSLATION').length,
    issues,
    operationalUnitTypes: uniqueUnitTypes.filter((t) => opSet.has(t)),
    fallbackUnitTypes: uniqueUnitTypes.filter((t) => !opSet.has(t)),
  };
}
