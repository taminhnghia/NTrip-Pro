import { DEFAULT_JOURNEY_RULES } from '../../services/guestJourneyService';
import type { DemoDatabase } from '../../types/domain';
import type { MarketplaceDatabase } from '../../types/marketplace';
import type {
  B2BNetworkDatabase,
  PartnerRelationship,
  ResellerProduct,
  SupplierAgreement,
} from '../../types/v12';
import { addDaysIso, todayIso } from '../../utils/date';

/**
 * Generates deterministic B2B Local Partner Network seed centered on Da Lat & PMS hotels,
 * reusing authoritative supplier listings without duplicating operational inventory.
 */
export function generateB2BSeed(pmsDb: DemoDatabase, mkt: MarketplaceDatabase): B2BNetworkDatabase {
  const today = todayIso();
  const hotel = mkt.partners.find((p) => p.propertyId && p.categories.includes('STAY')) ?? mkt.partners[0];
  const suppliers = [
    mkt.partners.find((p) => p.categories.includes('MOTORBIKE') && p.approvalStatus === 'APPROVED'),
    mkt.partners.find((p) => p.categories.includes('CAR') && p.approvalStatus === 'APPROVED'),
    mkt.partners.find((p) => p.categories.includes('TOUR') && p.approvalStatus === 'APPROVED'),
    mkt.partners.find((p) => p.categories.includes('TRANSFER') && p.approvalStatus === 'APPROVED'),
    mkt.partners.find((p) => p.categories.includes('COFFEE') && p.approvalStatus === 'APPROVED'),
    mkt.partners.find((p) => p.categories.includes('SPA') && p.approvalStatus === 'APPROVED'),
  ].filter(Boolean) as typeof mkt.partners;

  const relationships: PartnerRelationship[] = suppliers.map((sup, idx) => ({
    id: `rel-dl-${idx + 1}`,
    hotelPartnerId: hotel.id,
    hotelPartnerName: hotel.name,
    supplierPartnerId: sup.id,
    supplierPartnerName: sup.name,
    destinationId: sup.destinationId,
    categories: sup.categories,
    status: idx === 5 ? 'PENDING_APPROVAL' : 'ACTIVE',
    requestedBy: idx % 2 === 0 ? 'HOTEL' : 'SUPPLIER',
    note: `Liên kết hợp tác dịch vụ địa phương giữa ${hotel.name} và ${sup.name}.`,
    createdAt: addDaysIso(today, -30 + idx * 3),
    updatedAt: today,
  }));

  const agreements: SupplierAgreement[] = relationships.map((rel, idx) => ({
    id: `agr-dl-${idx + 1}`,
    relationshipId: rel.id,
    hotelPartnerId: rel.hotelPartnerId,
    supplierPartnerId: rel.supplierPartnerId,
    commissionModel: 'PERCENTAGE',
    hotelCommissionPercent: 10,
    platformCommissionPercent: 5,
    staffCommissionPercent: 3,
    creatorCommissionPercent: 2,
    settlementSchedule: idx % 2 === 0 ? 'WEEKLY' : 'MONTHLY',
    allowWebsiteResale: rel.status === 'ACTIVE',
    allowGuestPortalResale: rel.status === 'ACTIVE',
    validFrom: addDaysIso(today, -30),
    validTo: addDaysIso(today, 335),
    active: rel.status === 'ACTIVE',
  }));

  const resellerProducts: ResellerProduct[] = [];
  relationships.forEach((rel, idx) => {
    if (rel.status !== 'ACTIVE') return;
    const agr = agreements[idx];
    const sourceListing = mkt.listings.find((l) => l.partnerId === rel.supplierPartnerId && l.status === 'PUBLISHED');
    if (!sourceListing) return;
    resellerProducts.push({
      id: `rs-dl-${idx + 1}`,
      relationshipId: rel.id,
      agreementId: agr.id,
      hotelPartnerId: rel.hotelPartnerId,
      supplierPartnerId: rel.supplierPartnerId,
      sourceListingId: sourceListing.id, // References authoritative inventory!
      category: sourceListing.category,
      title: sourceListing.title,
      supplierBasePriceVnd: sourceListing.priceVnd,
      resellerPriceVnd: sourceListing.priceVnd,
      publishToWebsite: true,
      publishToGuestPortal: true,
      enabled: true,
      updatedAt: today,
    });
  });

  const marketingConsents = pmsDb.guests.slice(0, 80).map((g, idx) => ({
    customerId: g.id,
    emailOptIn: idx % 5 !== 0, // Keep realistic opt-outs for consent enforcement tests!
    inAppOptIn: true,
    smsOptIn: idx % 2 === 0,
    updatedAt: today,
  }));

  return {
    relationships,
    agreements,
    resellerProducts,
    journeyRules: DEFAULT_JOURNEY_RULES,
    recommendations: [],
    marketingConsents,
  };
}
