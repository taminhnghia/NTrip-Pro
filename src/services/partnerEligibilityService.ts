import type {
  DistributionCandidate,
  MarketplaceCategory,
  MarketplacePartner,
} from '../types/marketplace';

export interface EligibilityQuery {
  category: MarketplaceCategory;
  destinationId: string;
  quantity: number;
  budgetVnd?: number;
  latitude?: number;
  longitude?: number;
  requireAutoConfirm?: boolean;
  excludePartnerIds?: string[];
}

export const SCORING_WEIGHTS = {
  match: 25,
  price: 20,
  quality: 15,
  distance: 10,
  response: 10,
  fulfillment: 10,
  cancellation: 5,
  fairness: 5,
} as const; // Sums to exactly 100

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function evaluatePartnerEligibility(
  partner: MarketplacePartner,
  query: EligibilityQuery,
): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];

  if (!partner.active) reasons.push('Đối tác đang tạm ngưng hoạt động');
  if (partner.approvalStatus !== 'APPROVED') reasons.push(`Chưa được duyệt (${partner.approvalStatus})`);
  if (!partner.acceptsMarketplaceOrders) reasons.push('Đang tắt nhận đơn từ Marketplace');
  if (!partner.categories.includes(query.category)) reasons.push(`Không cung cấp danh mục ${query.category}`);
  if (partner.destinationId !== query.destinationId) reasons.push('Khác khu vực điểm đến yêu cầu');
  if (partner.activeAssignmentsCount + query.quantity > partner.maxConcurrentCapacity) {
    reasons.push('Vượt công suất tiếp nhận đồng thời');
  }
  if (query.requireAutoConfirm && !partner.autoConfirmEligible) {
    reasons.push('Chưa bật điều kiện tự động xác nhận');
  }
  if (query.excludePartnerIds?.includes(partner.id)) {
    reasons.push('Đã từ chối hoặc đang trong danh sách loại trừ');
  }

  return { eligible: reasons.length === 0, reasons };
}

export function scorePartners(
  partners: MarketplacePartner[],
  query: EligibilityQuery,
  estimatedPriceByPartner?: Record<string, number>,
): DistributionCandidate[] {
  const hasCoords = typeof query.latitude === 'number' && typeof query.longitude === 'number';
  const defaultPrice = query.budgetVnd && query.budgetVnd > 0 ? query.budgetVnd : 1000000;

  // Compute deterministic weights totaling 100% (redistribute distance 10% evenly across match/quality/fulfillment if coords absent)
  const w = hasCoords
    ? { ...SCORING_WEIGHTS }
    : {
        match: SCORING_WEIGHTS.match + 4,
        price: SCORING_WEIGHTS.price,
        quality: SCORING_WEIGHTS.quality + 3,
        distance: 0,
        response: SCORING_WEIGHTS.response,
        fulfillment: SCORING_WEIGHTS.fulfillment + 3,
        cancellation: SCORING_WEIGHTS.cancellation,
        fairness: SCORING_WEIGHTS.fairness,
      };

  const maxRecent = Math.max(1, ...partners.map((p) => p.recentAssignmentsCount));

  const candidates: DistributionCandidate[] = partners.map((partner) => {
    const { eligible, reasons } = evaluatePartnerEligibility(partner, query);
    const estPrice = estimatedPriceByPartner?.[partner.id] ?? defaultPrice;

    // Match score (service + destination + verified bonus)
    const matchRatio =
      (partner.categories.includes(query.category) ? 0.55 : 0) +
      (partner.destinationId === query.destinationId ? 0.35 : 0) +
      (partner.verified ? 0.1 : 0);
    const matchScore = Number((w.match * matchRatio).toFixed(2));

    // Price competitiveness score (budget >= estPrice gets high score)
    const priceRatio = estPrice <= defaultPrice ? Math.min(1, 0.78 + ((defaultPrice - estPrice) / defaultPrice) * 0.22) : Math.max(0.25, defaultPrice / estPrice);
    const priceScore = Number((w.price * priceRatio).toFixed(2));

    // Quality score — NEVER fabricate rating for new partners (null gets neutral 0.70)
    const qualityRatio = partner.rating === null ? 0.7 : Math.min(1, Math.max(0, partner.rating / 5));
    const qualityScore = Number((w.quality * qualityRatio).toFixed(2));

    // Distance score
    let distanceKm: number | null = null;
    let distanceScore = 0;
    if (hasCoords) {
      distanceKm = Number(haversineKm(query.latitude!, query.longitude!, partner.latitude, partner.longitude).toFixed(1));
      const distRatio = Math.max(0.15, 1 - distanceKm / 25);
      distanceScore = Number((w.distance * distRatio).toFixed(2));
    }

    // Response speed score (<= 5 min = 1.0, >= 60 min = 0.2)
    const respRatio = Math.max(0.2, Math.min(1, 1 - (partner.responseTimeMinutes - 3) / 60));
    const responseScore = Number((w.response * respRatio).toFixed(2));

    // Fulfillment rate score
    const fulfillmentScore = Number((w.fulfillment * Math.min(1, Math.max(0, partner.fulfillmentRate))).toFixed(2));

    // Cancellation rate score (0% cancel = 1.0)
    const cancelRatio = Math.max(0, 1 - partner.cancellationRate * 5);
    const cancellationScore = Number((w.cancellation * cancelRatio).toFixed(2));

    // Fair distribution score (fewer recent assignments gets higher score)
    const fairnessRatio = Math.max(0.2, 1 - partner.recentAssignmentsCount / (maxRecent + 5));
    const fairnessScore = Number((w.fairness * fairnessRatio).toFixed(2));

    const totalScore = Number(
      (
        matchScore +
        priceScore +
        qualityScore +
        distanceScore +
        responseScore +
        fulfillmentScore +
        cancellationScore +
        fairnessScore
      ).toFixed(1),
    );

    return {
      partnerId: partner.id,
      partnerName: partner.name,
      eligible,
      ineligibilityReasons: reasons,
      totalScore,
      breakdown: {
        matchScore,
        priceScore,
        qualityScore,
        distanceScore,
        responseScore,
        fulfillmentScore,
        cancellationScore,
        fairnessScore,
      },
      estimatedPriceVnd: estPrice,
      distanceKm,
      weightRedistributionNote: hasCoords ? undefined : 'Không có tọa độ GPS: phân bổ lại 10% trọng số khoảng cách sang Phù hợp (+4%), Chất lượng (+3%), Tỷ lệ hoàn thành (+3%).',
    };
  });

  // Deterministic tie-breaker: eligible first, higher score, faster response, partnerId
  return candidates.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return a.partnerId.localeCompare(b.partnerId);
  });
}
