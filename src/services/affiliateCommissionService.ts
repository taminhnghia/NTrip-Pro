// ============================================================================
// NTRIP PRO — MEGA RELEASE 10 · SECTION 08
// Partner & Affiliate Commission Engine
// Prevents duplicate commissions, enforces attribution windows, and requires
// authorized finance/admin roles before approving payouts.
// ============================================================================

export interface CommissionRuleV2 {
  ruleId: string;
  tenantId: string;
  partnerId?: string;
  rateBps: number; // 0..10000
  attributionWindowDays: number;
  active: boolean;
}

export interface AffiliateCommissionRecord {
  commissionId: string;
  tenantId: string;
  orderId: string;
  affiliatePartnerId: string;
  referralCode: string;
  grossOrderMinor: number;
  rateBps: number;
  commissionMinor: number;
  currency: 'VND' | 'USD' | 'CNY' | 'JPY';
  status: 'PENDING' | 'APPROVED' | 'REVERSED' | 'SETTLED_DEMO';
  realMoneyMoved: false;
  createdAt: string;
}

const PAYOUT_APPROVER_ROLES = new Set(['PLATFORM_ADMIN', 'COMPANY_OWNER', 'ACCOUNTANT']);

export function createAffiliateAttributionStore() {
  const records = new Map<string, AffiliateCommissionRecord>();
  const dedupeKeys = new Set<string>();

  return {
    list(): AffiliateCommissionRecord[] {
      return Array.from(records.values());
    },

    attributeOrder(params: {
      tenantId: string;
      orderId: string;
      affiliatePartnerId: string;
      referralCode: string;
      grossOrderMinor: number;
      rule: CommissionRuleV2;
      referralClickedAtIso: string;
      orderCreatedAtIso: string;
      currency?: 'VND' | 'USD' | 'CNY' | 'JPY';
    }): { ok: true; record: AffiliateCommissionRecord } | { ok: false; code: string; message: string } {
      if (!params.rule.active || params.rule.tenantId !== params.tenantId) {
        return { ok: false, code: 'RULE_INVALID', message: 'Commission rule is inactive or outside tenant scope.' };
      }
      const dedupeKey = `${params.tenantId}:${params.orderId}:${params.affiliatePartnerId}`;
      if (dedupeKeys.has(dedupeKey)) {
        return { ok: false, code: 'DUPLICATE_COMMISSION', message: 'Commission already attributed for this order and affiliate.' };
      }
      const elapsedMs = Date.parse(params.orderCreatedAtIso) - Date.parse(params.referralClickedAtIso);
      const windowMs = params.rule.attributionWindowDays * 86_400_000;
      if (elapsedMs < 0 || elapsedMs > windowMs) {
        return { ok: false, code: 'ATTRIBUTION_EXPIRED', message: 'Order fell outside the affiliate attribution window.' };
      }
      const gross = Math.max(0, Math.floor(params.grossOrderMinor));
      const rateBps = Math.max(0, Math.min(params.rule.rateBps, 10_000));
      const commissionMinor = Math.floor((gross * rateBps) / 10_000);
      const record: AffiliateCommissionRecord = {
        commissionId: `aff-${params.orderId}-${params.affiliatePartnerId}`,
        tenantId: params.tenantId,
        orderId: params.orderId,
        affiliatePartnerId: params.affiliatePartnerId,
        referralCode: params.referralCode,
        grossOrderMinor: gross,
        rateBps,
        commissionMinor,
        currency: params.currency ?? 'VND',
        status: 'PENDING',
        realMoneyMoved: false,
        createdAt: params.orderCreatedAtIso,
      };
      dedupeKeys.add(dedupeKey);
      records.set(record.commissionId, record);
      return { ok: true, record };
    },

    approveCommission(params: {
      tenantId: string;
      commissionId: string;
      actorRole: string;
    }): { ok: true; record: AffiliateCommissionRecord } | { ok: false; code: string; message: string } {
      if (!PAYOUT_APPROVER_ROLES.has(params.actorRole)) {
        return {
          ok: false,
          code: 'UNAUTHORIZED_PAYOUT',
          message: `Role "${params.actorRole}" cannot approve affiliate commissions.`,
        };
      }
      const rec = records.get(params.commissionId);
      if (!rec || rec.tenantId !== params.tenantId) {
        return { ok: false, code: 'NOT_FOUND', message: 'Commission record not found in tenant scope.' };
      }
      if (rec.status !== 'PENDING') {
        return { ok: false, code: 'INVALID_STATE', message: `Cannot approve commission in status ${rec.status}.` };
      }
      rec.status = 'APPROVED';
      return { ok: true, record: { ...rec } };
    },
  };
}
