import type {
  Customer360Profile,
  LoyaltyLedgerEntry,
  LoyaltyTier,
  MarketingCampaign,
  MegaReleaseDatabase,
  OutboxMessage,
  PromotionRule,
  SalesOpportunity,
  SalesStage,
} from '../types/mega';

// ==================================================
// CUSTOMER 360 DUPLICATE DETECTION & MERGE
// ==================================================

export function detectDuplicateCustomers(customers: Customer360Profile[]): Array<{ pair: [string, string]; reason: string }> {
  const duplicates: Array<{ pair: [string, string]; reason: string }> = [];
  for (let i = 0; i < customers.length; i++) {
    for (let j = i + 1; j < customers.length; j++) {
      const a = customers[i];
      const b = customers[j];
      const sameEmail = a.email && b.email && a.email.trim().toLowerCase() === b.email.trim().toLowerCase();
      const samePhone = a.phone && b.phone && a.phone.replace(/\D/g, '') === b.phone.replace(/\D/g, '');
      if (sameEmail) duplicates.push({ pair: [a.id, b.id], reason: 'MATCHING_EMAIL' });
      else if (samePhone && a.phone.replace(/\D/g, '').length >= 8) duplicates.push({ pair: [a.id, b.id], reason: 'MATCHING_PHONE' });
    }
  }
  return duplicates;
}

export function mergeCustomerProfiles(
  primary: Customer360Profile,
  duplicate: Customer360Profile
): Customer360Profile {
  const mergedSpend = Math.round(primary.totalEligibleSpendVnd) + Math.round(duplicate.totalEligibleSpendVnd);
  const mergedPoints = Math.round(primary.pointsBalance) + Math.round(duplicate.pointsBalance);
  const mergedVisits = primary.visitCount + duplicate.visitCount;
  return {
    ...primary,
    totalEligibleSpendVnd: mergedSpend,
    pointsBalance: mergedPoints,
    visitCount: mergedVisits,
    preferredServices: Array.from(new Set([...primary.preferredServices, ...duplicate.preferredServices])),
    segments: Array.from(new Set([...primary.segments, ...duplicate.segments])),
    loyaltyTier: resolveLoyaltyTier(mergedSpend),
    mergedFromIds: Array.from(new Set([...(primary.mergedFromIds ?? []), duplicate.id])),
  };
}

// ==================================================
// RFM SEGMENTATION
// ==================================================

export function computeRfmScore(daysSinceLastVisit: number, visitCount: number, totalSpendVnd: number): {
  r: number;
  f: number;
  m: number;
  total: number;
  segment: string;
} {
  const r = daysSinceLastVisit <= 14 ? 5 : daysSinceLastVisit <= 45 ? 4 : daysSinceLastVisit <= 90 ? 3 : daysSinceLastVisit <= 180 ? 2 : 1;
  const f = visitCount >= 10 ? 5 : visitCount >= 6 ? 4 : visitCount >= 3 ? 3 : visitCount >= 2 ? 2 : 1;
  const m = totalSpendVnd >= 25_000_000 ? 5 : totalSpendVnd >= 10_000_000 ? 4 : totalSpendVnd >= 5_000_000 ? 3 : totalSpendVnd >= 1_500_000 ? 2 : 1;
  const total = r + f + m;
  const segment =
    total >= 13 ? 'VIP_CHAMPION' : r >= 4 && f >= 3 ? 'LOYAL_GUEST' : r <= 2 && f >= 3 ? 'AT_RISK' : total <= 6 ? 'HIBERNATING' : 'REPEAT_GUEST';
  return { r, f, m, total, segment };
}

// ==================================================
// LOYALTY LEDGER (NO POINTS ON DEPOSITS, REFUND REVERSAL)
// ==================================================

export function resolveLoyaltyTier(eligibleSpendVnd: number): LoyaltyTier {
  if (eligibleSpendVnd >= 50_000_000) return 'DIAMOND';
  if (eligibleSpendVnd >= 25_000_000) return 'PLATINUM';
  if (eligibleSpendVnd >= 10_000_000) return 'GOLD';
  if (eligibleSpendVnd >= 3_000_000) return 'SILVER';
  return 'MEMBER';
}

export function earnLoyaltyPointsIdempotent(params: {
  ledger: LoyaltyLedgerEntry[];
  customer: Customer360Profile;
  eligibleAmountVnd: number;
  depositExcludedVnd?: number;
  sourceRef: string;
  idempotencyKey: string;
}): { ok: boolean; entry?: LoyaltyLedgerEntry; customer?: Customer360Profile; error?: string } {
  if (params.ledger.some((e) => e.idempotencyKey === params.idempotencyKey)) {
    return { ok: false, error: `Duplicate loyalty earn blocked (key: ${params.idempotencyKey}).` };
  }
  const netEligible = Math.max(0, Math.round(params.eligibleAmountVnd) - Math.round(params.depositExcludedVnd ?? 0));
  const points = Math.floor(netEligible / 10_000); // 1 point per 10,000 VND net eligible spend
  if (points <= 0) {
    return { ok: false, error: 'Eligible non-deposit spend must be >= 10,000 VND to earn points.' };
  }
  const entry: LoyaltyLedgerEntry = {
    id: `loy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    idempotencyKey: params.idempotencyKey,
    customerId: params.customer.id,
    kind: 'EARN',
    pointsDelta: points,
    sourceRef: params.sourceRef,
    isDepositExcluded: (params.depositExcludedVnd ?? 0) > 0,
    note: `Earned ${points} pts on ${netEligible.toLocaleString('en-US')} VND eligible spend`,
    createdAt: new Date().toISOString(),
  };
  const nextSpend = params.customer.totalEligibleSpendVnd + netEligible;
  return {
    ok: true,
    entry,
    customer: {
      ...params.customer,
      pointsBalance: params.customer.pointsBalance + points,
      totalEligibleSpendVnd: nextSpend,
      loyaltyTier: resolveLoyaltyTier(nextSpend),
    },
  };
}

export function reverseLoyaltyPointsForRefund(params: {
  ledger: LoyaltyLedgerEntry[];
  customer: Customer360Profile;
  pointsToReverse: number;
  sourceRef: string;
  idempotencyKey: string;
}): { ok: boolean; entry?: LoyaltyLedgerEntry; customer?: Customer360Profile; error?: string } {
  if (params.ledger.some((e) => e.idempotencyKey === params.idempotencyKey)) {
    return { ok: false, error: 'Duplicate loyalty reversal blocked.' };
  }
  const pts = Math.max(0, Math.round(params.pointsToReverse));
  const entry: LoyaltyLedgerEntry = {
    id: `loy_rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    idempotencyKey: params.idempotencyKey,
    customerId: params.customer.id,
    kind: 'REVERSE',
    pointsDelta: -pts,
    sourceRef: params.sourceRef,
    isDepositExcluded: true,
    note: `Reversed ${pts} pts due to refund (${params.sourceRef})`,
    createdAt: new Date().toISOString(),
  };
  return {
    ok: true,
    entry,
    customer: {
      ...params.customer,
      pointsBalance: Math.max(0, params.customer.pointsBalance - pts),
    },
  };
}

// ==================================================
// SHARED PROMOTION / VOUCHER EVALUATOR
// ==================================================

export function evaluatePromotion(params: {
  promo: PromotionRule;
  orderSubtotalVnd: number;
  propertyId: string;
  isMember: boolean;
  nowIso?: string;
}): { eligible: boolean; discountVnd: number; reason?: string } {
  const { promo } = params;
  if (!promo.active) return { eligible: false, discountVnd: 0, reason: 'Promotion is inactive.' };
  const now = new Date(params.nowIso ?? new Date().toISOString()).getTime();
  if (now < new Date(promo.validFrom).getTime() || now > new Date(promo.validUntil).getTime()) {
    return { eligible: false, discountVnd: 0, reason: 'Promotion is outside valid date range.' };
  }
  if (promo.usedCount >= promo.usageLimit) {
    return { eligible: false, discountVnd: 0, reason: 'Promotion usage limit reached.' };
  }
  if (promo.memberOnly && !params.isMember) {
    return { eligible: false, discountVnd: 0, reason: 'Promotion is for loyalty members only.' };
  }
  if (promo.eligiblePropertyIds.length > 0 && !promo.eligiblePropertyIds.includes(params.propertyId)) {
    return { eligible: false, discountVnd: 0, reason: 'Promotion not eligible for this property.' };
  }
  if (params.orderSubtotalVnd < promo.minSpendVnd) {
    return { eligible: false, discountVnd: 0, reason: `Minimum spend ${promo.minSpendVnd} VND not met.` };
  }
  let discount = promo.promoType === 'PERCENT'
    ? Math.round((params.orderSubtotalVnd * promo.value) / 100)
    : Math.round(promo.value);
  if (promo.maxDiscountVnd && discount > promo.maxDiscountVnd) {
    discount = Math.round(promo.maxDiscountVnd);
  }
  return { eligible: true, discountVnd: Math.min(discount, Math.round(params.orderSubtotalVnd)) };
}

// ==================================================
// MARKETING AUTOMATION OUTBOX (CONSENT, QUIET HOURS, CAP)
// ==================================================

export function simulateCampaignSend(params: {
  campaign: MarketingCampaign;
  customer: Customer360Profile;
  sendHourLocal: number; // 0-23
  sendsThisWeek: number;
}): OutboxMessage {
  const { campaign, customer } = params;
  const qStart = Number(campaign.quietHoursStart.split(':')[0] ?? 22);
  const qEnd = Number(campaign.quietHoursEnd.split(':')[0] ?? 7);
  const isQuietHour =
    qStart > qEnd
      ? params.sendHourLocal >= qStart || params.sendHourLocal < qEnd
      : params.sendHourLocal >= qStart && params.sendHourLocal < qEnd;

  const channelKey =
    campaign.channel === 'EMAIL'
      ? 'email'
      : campaign.channel === 'SMS'
      ? 'sms'
      : campaign.channel === 'ZALO'
      ? 'zalo'
      : campaign.channel === 'WHATSAPP'
      ? 'whatsapp'
      : 'push';
  const hasConsent = campaign.channel === 'IN_APP' ? true : customer.marketingConsent[channelKey];

  let status: OutboxMessage['status'] = 'SIMULATED_SENT';
  if (customer.unsubscribed) status = 'BLOCKED_UNSUBSCRIBED';
  else if (!hasConsent) status = 'BLOCKED_NO_CONSENT';
  else if (isQuietHour) status = 'BLOCKED_QUIET_HOURS';
  else if (params.sendsThisWeek >= campaign.frequencyCapPerWeek) status = 'BLOCKED_CAP';

  return {
    id: `out_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    campaignId: campaign.id,
    customerId: customer.id,
    customerName: customer.fullName,
    channel: campaign.channel,
    subject: campaign.name,
    body: campaign.messageTemplate.replace('{{name}}', customer.fullName),
    status,
    createdAt: new Date().toISOString(),
  };
}

// ==================================================
// SALES CRM PIPELINE & CONVERSION
// ==================================================

export function advanceSalesOpportunity(
  opp: SalesOpportunity,
  stage: SalesStage
): SalesOpportunity {
  return {
    ...opp,
    stage,
    convertedReservationId:
      stage === 'WON' && !opp.convertedReservationId
        ? `RES-CORP-${opp.id.slice(-5).toUpperCase()}`
        : opp.convertedReservationId,
    updatedAt: new Date().toISOString(),
  };
}

// ==================================================
// NAVI PRO LOCAL DETERMINISTIC AI COPILOT (VI + EN)
// ==================================================

export interface NaviCopilotAnswer {
  query: string;
  engineLabel: 'RULE_BASED_LOCAL';
  summary: string;
  metrics: Array<{ label: string; value: string }>;
  links: Array<{ label: string; path: string }>;
}

export function answerNaviProQuery(query: string, mega: MegaReleaseDatabase): NaviCopilotAnswer {
  const q = query.trim().toLowerCase();

  // Overdue / rentals / xe
  if (q.includes('overdue') || q.includes('quá hạn') || q.includes('xe') || q.includes('rental') || q.includes('deposit') || q.includes('cọc')) {
    const totalCollected = mega.depositLedger.filter((d) => d.kind === 'COLLECTION').reduce((s, d) => s + d.amountVnd, 0);
    const totalRefunded = mega.depositLedger.filter((d) => d.kind === 'REFUND').reduce((s, d) => s + d.amountVnd, 0);
    const totalDeducted = mega.depositLedger.filter((d) => d.kind === 'DEDUCTION').reduce((s, d) => s + d.amountVnd, 0);
    const held = totalCollected - totalRefunded - totalDeducted;
    const openSupplier = mega.supplierRequests.filter((r) => r.status === 'SENT' || r.status === 'COUNTEROFFERED').length;
    return {
      query,
      engineLabel: 'RULE_BASED_LOCAL',
      summary: `Tổng tiền cọc xe đang giữ trên toàn hệ thống là ${held.toLocaleString('en-US')} VND (${mega.depositLedger.length} giao dịch cọc). Hiện có ${openSupplier} yêu cầu đối tác thuê xe đang chờ xử lý.`,
      metrics: [
        { label: 'Held Deposits', value: `${held.toLocaleString('en-US')} VND` },
        { label: 'Open Supplier Requests', value: String(openSupplier) },
        { label: 'Independent Accounts', value: String(mega.independentAccounts.length) },
      ],
      links: [
        { label: 'Operations Hub', path: '/mega/operations' },
        { label: 'Vehicle Rentals', path: '/mobility/rentals' },
      ],
    };
  }

  // Tour / ticket / hướng dẫn viên / lợi nhuận
  if (q.includes('tour') || q.includes('ticket') || q.includes('vé') || q.includes('guide') || q.includes('lợi nhuận') || q.includes('dispatch')) {
    const totalPax = mega.departures.reduce((s, d) => s + d.confirmedParticipants, 0);
    const totalCapacity = mega.departures.reduce((s, d) => s + d.capacity, 0);
    const loadFactor = totalCapacity > 0 ? Math.round((totalPax / totalCapacity) * 100) : 0;
    const pendingDispatch = mega.dispatches.filter((d) => d.status === 'REQUESTED' || d.status === 'ASSIGNED').length;
    return {
      query,
      engineLabel: 'RULE_BASED_LOCAL',
      summary: `Hiện có ${mega.tourProducts.length} tour, ${mega.departures.length} lịch khởi hành (tỷ lệ lấp đầy ${loadFactor}%), ${mega.issuedTickets.length} vé tham quan đã phát hành và ${pendingDispatch} chuyến điều phối xe đang chờ hoàn tất.`,
      metrics: [
        { label: 'Departures Load Factor', value: `${loadFactor}% (${totalPax}/${totalCapacity})` },
        { label: 'Issued Tickets', value: String(mega.issuedTickets.length) },
        { label: 'Pending Dispatches', value: String(pendingDispatch) },
      ],
      links: [{ label: 'Equipment & Tours Hub', path: '/mega/equipment-tours' }],
    };
  }

  // F&B / POS / stock / tồn kho / bán chạy / cà phê
  if (q.includes('pos') || q.includes('f&b') || q.includes('stock') || q.includes('tồn kho') || q.includes('bán chạy') || q.includes('cà phê') || q.includes('coffee') || q.includes('minibar')) {
    const lowStock = mega.inventorySkus.filter((s) => s.quantityOnHand <= s.reorderPoint);
    const posRev = mega.posOrders.filter((o) => o.status !== 'CANCELLED').reduce((s, o) => s + o.totalVnd, 0);
    return {
      query,
      engineLabel: 'RULE_BASED_LOCAL',
      summary: `Doanh thu POS ghi nhận ${posRev.toLocaleString('en-US')} VND qua ${mega.posOrders.length} đơn hàng. Có ${lowStock.length} mã nguyên liệu dưới mức đặt hàng lại cần nhập bổ sung.`,
      metrics: [
        { label: 'POS Revenue', value: `${posRev.toLocaleString('en-US')} VND` },
        { label: 'Low Stock SKUs', value: String(lowStock.length) },
        { label: 'Active Recipes', value: String(mega.recipes.length) },
      ],
      links: [{ label: 'POS & Inventory Hub', path: '/mega/pos-inventory' }],
    };
  }

  // Group / property / company / doanh thu / KPI
  if (q.includes('group') || q.includes('company') || q.includes('tập đoàn') || q.includes('công ty') || q.includes('doanh thu') || q.includes('approval') || q.includes('duyệt')) {
    const pendingApprovals = mega.approvals.filter((a) => a.status === 'PENDING').length;
    const matchedElim = mega.intercompanyTxns
      .filter((t) => t.matchedSeller && t.matchedBuyer)
      .reduce((s, t) => s + t.amountVnd, 0);
    return {
      query,
      engineLabel: 'RULE_BASED_LOCAL',
      summary: `Hệ thống quản lý ${mega.businessGroups.length} tập đoàn, ${mega.legalCompanies.length} pháp nhân. Giao dịch nội bộ đã đối chiếu cần loại trừ: ${matchedElim.toLocaleString('en-US')} VND. Có ${pendingApprovals} yêu cầu phê duyệt đang chờ.`,
      metrics: [
        { label: 'Legal Companies', value: String(mega.legalCompanies.length) },
        { label: 'Matched IC Elimination', value: `${matchedElim.toLocaleString('en-US')} VND` },
        { label: 'Pending Approvals', value: String(pendingApprovals) },
      ],
      links: [{ label: 'Group & CRM Hub', path: '/mega/group-crm' }],
    };
  }

  // Default overview
  const vipCount = mega.customers360.filter((c) => c.loyaltyTier === 'PLATINUM' || c.loyaltyTier === 'DIAMOND').length;
  return {
    query,
    engineLabel: 'RULE_BASED_LOCAL',
    summary: `Báo cáo nhanh từ bộ dữ liệu nội bộ (Rule-based Local): ${mega.customers360.length} hồ sơ khách hàng (${vipCount} Platinum/Diamond), ${mega.serviceRequests.length} yêu cầu dịch vụ, ${mega.luggageRecords.length} hành lý ký gửi, ${mega.equipmentAssets.length} tài sản thiết bị.`,
    metrics: [
      { label: 'Customers 360', value: String(mega.customers360.length) },
      { label: 'VIP Guests', value: String(vipCount) },
      { label: 'Equipment Assets', value: String(mega.equipmentAssets.length) },
      { label: 'Service Requests', value: String(mega.serviceRequests.length) },
    ],
    links: [
      { label: 'Operations Hub', path: '/mega/operations' },
      { label: 'Group & CRM Hub', path: '/mega/group-crm' },
      { label: 'Demo Scenarios (18)', path: '/mega/scenarios' },
    ],
  };
}
