import type {
  AssignmentAttempt,
  DistributionMode,
  DistributionRequest,
  MarketplaceCategory,
  MarketplacePartner,
} from '../types/marketplace';
import { scorePartners } from './partnerEligibilityService';

export function getResponseDeadlineMinutes(category: MarketplaceCategory, isGroupRfq = false): number {
  if (isGroupRfq) return 1440; // 24 hours
  if (category === 'TRANSFER') return 5;
  if (category === 'MOTORBIKE' || category === 'CAR') return 10;
  if (category === 'TOUR' || category === 'EXPERIENCE') return 30;
  return 60;
}

export interface CreateDistributionInput {
  id: string;
  requestNumber: string;
  orderId?: string;
  subOrderId?: string;
  rfqId?: string;
  customerId: string;
  customerName: string;
  category: MarketplaceCategory;
  destinationId: string;
  title: string;
  startDate: string;
  endDate: string;
  quantity: number;
  budgetVnd?: number;
  requestedMode: DistributionMode;
  preferredPartnerId?: string;
  autoAssignConsent: boolean;
  partners: MarketplacePartner[];
  latitude?: number;
  longitude?: number;
  nowIso?: string;
}

export function createDistributionRequest(input: CreateDistributionInput): DistributionRequest {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const isGroupRfq = input.requestedMode === 'REQUEST_FOR_QUOTATION' || Boolean(input.rfqId);
  const deadlineMinutes = getResponseDeadlineMinutes(input.category, isGroupRfq);
  const deadlineAt = new Date(new Date(nowIso).getTime() + deadlineMinutes * 60000).toISOString();

  // Safety guard: never run AUTO_ASSIGNMENT without explicit customer consent
  const effectiveMode: DistributionMode =
    input.requestedMode === 'AUTO_ASSIGNMENT' && !input.autoAssignConsent
      ? 'SMART_MATCHING'
      : input.requestedMode;

  const candidates = scorePartners(input.partners, {
    category: input.category,
    destinationId: input.destinationId,
    quantity: input.quantity,
    budgetVnd: input.budgetVnd,
    latitude: input.latitude,
    longitude: input.longitude,
    requireAutoConfirm: effectiveMode === 'AUTO_ASSIGNMENT',
  });

  const eligibleCandidates = candidates.filter((c) => c.eligible);
  const exclusiveService = input.category === 'MOTORBIKE' || input.category === 'TRANSFER' || input.category === 'CAR';

  let assignedPartnerId: string | undefined;
  let assignedPartnerName: string | undefined;
  let status: DistributionRequest['status'] = 'NEW';
  const attempts: AssignmentAttempt[] = [];
  const auditTrail = [
    {
      id: `${input.id}-au-1`,
      timestamp: nowIso,
      actor: 'SYSTEM_DISTRIBUTOR',
      message: `Khởi tạo yêu cầu điều phối ở chế độ ${effectiveMode}${input.requestedMode === 'AUTO_ASSIGNMENT' && !input.autoAssignConsent ? ' (hạ xuống SMART_MATCHING vì khách chưa bật đồng ý tự động gán).' : '.'}`,
    },
  ];

  if (effectiveMode === 'DIRECT_BOOKING' && input.preferredPartnerId) {
    const preferred = candidates.find((c) => c.partnerId === input.preferredPartnerId);
    if (preferred && preferred.eligible) {
      assignedPartnerId = preferred.partnerId;
      assignedPartnerName = preferred.partnerName;
      status = 'WAITING_PARTNER';
    }
  } else if (effectiveMode === 'AUTO_ASSIGNMENT' && eligibleCandidates.length > 0) {
    const best = eligibleCandidates[0];
    assignedPartnerId = best.partnerId;
    assignedPartnerName = best.partnerName;
    status = 'WAITING_PARTNER';
  } else if (effectiveMode === 'SMART_MATCHING' && eligibleCandidates.length > 0) {
    const top = eligibleCandidates[0];
    assignedPartnerId = top.partnerId;
    assignedPartnerName = top.partnerName;
    status = 'WAITING_PARTNER';
  }

  if (assignedPartnerId && assignedPartnerName) {
    attempts.push({
      id: `${input.id}-att-1`,
      attemptNumber: 1,
      partnerId: assignedPartnerId,
      partnerName: assignedPartnerName,
      mode: effectiveMode,
      sentAt: nowIso,
      deadlineAt,
      status: 'WAITING_PARTNER',
      actor: 'SYSTEM_DISTRIBUTOR',
    });
    auditTrail.push({
      id: `${input.id}-au-2`,
      timestamp: nowIso,
      actor: 'SYSTEM_DISTRIBUTOR',
      message: `Gửi yêu cầu đến đối tác ${assignedPartnerName} (hạn phản hồi ${deadlineMinutes} phút).`,
    });
  }

  return {
    id: input.id,
    requestNumber: input.requestNumber,
    orderId: input.orderId,
    subOrderId: input.subOrderId,
    rfqId: input.rfqId,
    customerId: input.customerId,
    customerName: input.customerName,
    category: input.category,
    destinationId: input.destinationId,
    title: input.title,
    startDate: input.startDate,
    endDate: input.endDate,
    quantity: input.quantity,
    budgetVnd: input.budgetVnd,
    distributionMode: effectiveMode,
    autoAssignConsent: input.autoAssignConsent,
    exclusiveService,
    status,
    assignedPartnerId,
    assignedPartnerName,
    responseDeadlineMinutes: deadlineMinutes,
    currentDeadlineAt: deadlineAt,
    candidates,
    attempts,
    auditTrail,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/** Reject current partner assignment and optionally retry next eligible candidate (requires consent or admin action). */
export function rejectAndRetryDistribution(
  req: DistributionRequest,
  reason: string,
  actorName: string,
  allowAutoRetry: boolean,
  nowIso = new Date().toISOString(),
): DistributionRequest {
  const rejectedPartnerId = req.assignedPartnerId;
  const rejectedIds = [
    ...req.attempts.filter((a) => a.status === 'REJECTED' || a.status === 'EXPIRED').map((a) => a.partnerId),
    ...(rejectedPartnerId ? [rejectedPartnerId] : []),
  ];

  const updatedAttempts = req.attempts.map((att) =>
    att.partnerId === rejectedPartnerId && att.status === 'WAITING_PARTNER'
      ? { ...att, status: 'REJECTED' as const, reason, respondedAt: nowIso }
      : att,
  );

  const auditTrail = [
    ...req.auditTrail,
    {
      id: `${req.id}-au-${req.auditTrail.length + 1}`,
      timestamp: nowIso,
      actor: actorName,
      message: `Từ chối phân bổ (${req.assignedPartnerName ?? 'N/A'}): ${reason}`,
    },
  ];

  const nextCandidate = allowAutoRetry
    ? req.candidates.find((c) => c.eligible && !rejectedIds.includes(c.partnerId))
    : undefined;

  if (nextCandidate && (req.autoAssignConsent || actorName.includes('ADMIN'))) {
    const deadlineAt = new Date(new Date(nowIso).getTime() + req.responseDeadlineMinutes * 60000).toISOString();
    updatedAttempts.push({
      id: `${req.id}-att-${updatedAttempts.length + 1}`,
      attemptNumber: updatedAttempts.length + 1,
      partnerId: nextCandidate.partnerId,
      partnerName: nextCandidate.partnerName,
      mode: req.distributionMode,
      sentAt: nowIso,
      deadlineAt,
      status: 'WAITING_PARTNER',
      actor: 'SYSTEM_RETRY',
    });
    auditTrail.push({
      id: `${req.id}-au-${auditTrail.length + 1}`,
      timestamp: nowIso,
      actor: 'SYSTEM_RETRY',
      message: `Chuyển tiếp yêu cầu sang đối tác kế tiếp: ${nextCandidate.partnerName} (điểm ${nextCandidate.totalScore}).`,
    });
    return {
      ...req,
      originalPartnerId: req.originalPartnerId ?? rejectedPartnerId,
      assignedPartnerId: nextCandidate.partnerId,
      assignedPartnerName: nextCandidate.partnerName,
      status: 'REASSIGNED',
      currentDeadlineAt: deadlineAt,
      attempts: updatedAttempts,
      auditTrail,
      updatedAt: nowIso,
    };
  }

  return {
    ...req,
    originalPartnerId: req.originalPartnerId ?? rejectedPartnerId,
    assignedPartnerId: undefined,
    assignedPartnerName: undefined,
    status: 'REJECTED',
    attempts: updatedAttempts,
    auditTrail,
    updatedAt: nowIso,
  };
}

/** Prevents double-assignment for exclusive services (transfer, single vehicle, etc.). */
export function acceptDistributionRequest(
  req: DistributionRequest,
  partnerId: string,
  partnerName: string,
  nowIso = new Date().toISOString(),
): { updated: DistributionRequest; ok: boolean; error?: string } {
  if (req.exclusiveService && req.status === 'ACCEPTED' && req.assignedPartnerId && req.assignedPartnerId !== partnerId) {
    return {
      updated: req,
      ok: false,
      error: 'Dịch vụ độc quyền đã được gán cho một đối tác khác.',
    };
  }

  const updatedAttempts = req.attempts.map((a) =>
    a.partnerId === partnerId && a.status === 'WAITING_PARTNER'
      ? { ...a, status: 'ACCEPTED' as const, respondedAt: nowIso }
      : a,
  );

  return {
    ok: true,
    updated: {
      ...req,
      assignedPartnerId: partnerId,
      assignedPartnerName: partnerName,
      status: 'ACCEPTED',
      attempts: updatedAttempts,
      auditTrail: [
        ...req.auditTrail,
        {
          id: `${req.id}-au-${req.auditTrail.length + 1}`,
          timestamp: nowIso,
          actor: partnerName,
          message: `Đối tác ${partnerName} đã xác nhận nhận đơn.`,
        },
      ],
      updatedAt: nowIso,
    },
  };
}

/** Mark overdue WAITING_PARTNER requests as EXPIRED. */
export function expireOverdueDistributions(
  requests: DistributionRequest[],
  nowMs = Date.now(),
): { updated: DistributionRequest[]; expiredCount: number } {
  let expiredCount = 0;
  const nowIso = new Date(nowMs).toISOString();
  const updated = requests.map((req) => {
    if (req.status === 'WAITING_PARTNER' && req.currentDeadlineAt && new Date(req.currentDeadlineAt).getTime() < nowMs) {
      expiredCount += 1;
      return {
        ...req,
        status: 'EXPIRED' as const,
        attempts: req.attempts.map((a) =>
          a.status === 'WAITING_PARTNER' ? { ...a, status: 'EXPIRED' as const, respondedAt: nowIso, reason: 'Quá hạn phản hồi' } : a,
        ),
        auditTrail: [
          ...req.auditTrail,
          {
            id: `${req.id}-au-${req.auditTrail.length + 1}`,
            timestamp: nowIso,
            actor: 'SYSTEM_TIMER',
            message: 'Yêu cầu đã hết hạn phản hồi (deadline exceeded).',
          },
        ],
        updatedAt: nowIso,
      };
    }
    return req;
  });
  return { updated, expiredCount };
}
