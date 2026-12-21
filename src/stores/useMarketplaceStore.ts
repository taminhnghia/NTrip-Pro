import { create } from 'zustand';
import { APP_CONFIG } from '../config/app';
import { saveDemoDatabase } from '../repositories/demoDb';
import {
  buildCommissionEntry,
  createSettlementBatch,
  reverseCommissionForSubOrder,
} from '../services/commissionService';
import {
  acceptDistributionRequest,
  createDistributionRequest,
  expireOverdueDistributions,
  rejectAndRetryDistribution,
} from '../services/distributionService';
import { checkTourSeatAvailability } from '../services/marketplaceInventoryService';
import { checkPhysicalRoomAvailability } from '../services/inventoryService';
import { calculateReservationTotals } from '../services/pricingService';
import type { DemoDatabase, Reservation, ReservationServiceLine } from '../types/domain';
import type {
  CartItem,
  CustomerOrder,
  DemoPersonaRole,
  GuestServiceRequest,
  MarketplaceCategory,
  MarketplaceDatabase,
  MarketplacePartner,
  PartnerQuotation,
  PartnerSubOrder,
  PartnerWebsite,
  RfqRequest,
} from '../types/marketplace';
import { daysBetween, todayIso } from '../utils/date';
import { useAppStore } from './useAppStore';

export interface MarketplaceActionResult {
  ok: boolean;
  message: string;
  id?: string;
}

const PERSONA_KEY = APP_CONFIG.storagePrefix + 'persona';
const GUEST_SESSION_KEY = APP_CONFIG.storagePrefix + 'guest_session';

function readStoredPersona(): DemoPersonaRole {
  try {
    const val = localStorage.getItem(PERSONA_KEY) as DemoPersonaRole | null;
    return val || 'TRAVELLER';
  } catch {
    return 'TRAVELLER';
  }
}

export const DEMO_PERSONAS: { role: DemoPersonaRole; label: string; desc: string; defaultRoute: string; employeeId?: string; partnerId?: string }[] = [
  { role: 'TRAVELLER', label: 'Du khách (Traveller)', desc: 'Tìm kiếm, đặt dịch vụ, quản lý đơn hàng & RFQ', defaultRoute: '/vi' },
  { role: 'HOTEL_OWNER', label: 'Chủ khách sạn', desc: 'Quản lý toàn bộ PMS, website đối tác & hộp thư đơn', defaultRoute: '/vi/app/dashboard', employeeId: 'emp-demo-owner', partnerId: 'ptr-pms-1' },
  { role: 'HOTEL_RECEPTIONIST', label: 'Lễ tân khách sạn', desc: 'Check-in/out, sơ đồ phòng, xử lý yêu cầu khách', defaultRoute: '/vi/app/front-desk', employeeId: 'emp-demo-rec', partnerId: 'ptr-pms-1' },
  { role: 'TOUR_OPERATOR', label: 'Đơn vị lữ hành / Tour', desc: 'Nhận đơn tour, lịch khởi hành & báo giá đoàn', defaultRoute: '/vi/app/inbox', employeeId: 'emp-demo-mgr', partnerId: 'ptr-tour-1' },
  { role: 'MOTORBIKE_SUPPLIER', label: 'Đối tác cho thuê xe máy', desc: 'Hộp thư nhận xe, đội xe & đối soát cọc', defaultRoute: '/vi/app/inbox', employeeId: 'emp-demo-mgr', partnerId: 'ptr-moto-1' },
  { role: 'CAR_SUPPLIER', label: 'Đối tác cho thuê ô tô', desc: 'Đội xe ô tô, đơn tự lái/có tài xế', defaultRoute: '/vi/app/fleet', employeeId: 'emp-demo-mgr', partnerId: 'ptr-car-1' },
  { role: 'DRIVER', label: 'Tài xế đưa đón', desc: 'Nhận cuốc sân bay & phản hồi nhanh trong 5 phút', defaultRoute: '/vi/app/inbox', employeeId: 'emp-demo-hk', partnerId: 'ptr-trans-1' },
  { role: 'LOCAL_SERVICE_PARTNER', label: 'Đối tác dịch vụ địa phương', desc: 'Nhà hàng, ROAR Coffee, Spa & vé tham quan', defaultRoute: '/vi/app/inbox', employeeId: 'emp-demo-acc', partnerId: 'ptr-food-1' },
  { role: 'PLATFORM_OPERATOR', label: 'Điều phối viên nền tảng', desc: 'Distribution Center, duyệt listing & hỗ trợ tranh chấp', defaultRoute: '/vi/admin/distribution', employeeId: 'emp-demo-owner' },
  { role: 'PLATFORM_ADMIN', label: 'Quản trị viên nền tảng', desc: 'Toàn quyền quản trị Marketplace, hoa hồng & đối soát', defaultRoute: '/vi/admin', employeeId: 'emp-demo-owner' },
];

function mutateDb(updater: (db: DemoDatabase, mkt: MarketplaceDatabase) => DemoDatabase): MarketplaceDatabase | null {
  const appState = useAppStore.getState();
  if (!appState.db || !appState.db.marketplace) return null;
  const nextDb = updater(appState.db, appState.db.marketplace);
  useAppStore.setState({ db: nextDb });
  void saveDemoDatabase(nextDb);
  return nextDb.marketplace ?? null;
}

interface MarketplaceUiState {
  activePersona: DemoPersonaRole;
  activeCustomerId: string;
  activePartnerId: string;
  activeGuestSessionId: string | null;

  switchPersona: (role: DemoPersonaRole) => void;
  setActivePartnerId: (partnerId: string) => void;
  toggleWishlist: (listingId: string) => void;

  // Cart
  addToCart: (item: Omit<CartItem, 'id'>) => MarketplaceActionResult;
  removeFromCart: (itemId: string) => void;
  applyVoucher: (code: string) => MarketplaceActionResult;
  clearCart: () => void;

  // Checkout & Orders
  checkoutCart: (customer: {
    name: string;
    email: string;
    phone: string;
    specialRequests?: string;
    bookingSource?: 'NTRIP_PRO_MARKETPLACE' | 'PARTNER_DIRECT_WEBSITE' | 'GUEST_PORTAL';
    idempotencyKey?: string;
  }) => MarketplaceActionResult;

  // Direct Partner Website quick booking (0% default commission)
  placeDirectPartnerBooking: (input: {
    listingId: string;
    startDate: string;
    endDate: string;
    quantity: number;
    adults: number;
    children: number;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    specialRequests?: string;
    roomTypeId?: string;
    bookingSource?: 'PARTNER_DIRECT_WEBSITE' | 'NTRIP_PRO_MARKETPLACE';
  }) => MarketplaceActionResult;

  // Partner Inbox / Distribution
  partnerAcceptSubOrder: (subOrderId: string, partnerId?: string) => MarketplaceActionResult;
  partnerRejectSubOrder: (subOrderId: string, reason: string, allowAutoRetry?: boolean) => MarketplaceActionResult;
  partnerCompleteSubOrder: (subOrderId: string) => MarketplaceActionResult;
  cancelSubOrder: (subOrderId: string, reason: string) => MarketplaceActionResult;
  adminReassignDistribution: (requestId: string, newPartnerId: string) => MarketplaceActionResult;
  processExpiredRequests: () => number;

  // RFQ & Quotations
  submitRfq: (input: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    destinationId: string;
    title: string;
    groupSize: number;
    startDate: string;
    endDate: string;
    budgetVnd: number;
    requestedCategories: MarketplaceCategory[];
    requirements: string;
  }) => MarketplaceActionResult;
  submitPartnerQuotation: (input: {
    rfqId: string;
    partnerId: string;
    subtotalVnd: number;
    depositRequiredVnd: number;
    notes: string;
    cancellationPolicy: string;
  }) => MarketplaceActionResult;
  acceptQuotationAndConvert: (quoteId: string) => MarketplaceActionResult;

  // Partner Website Builder
  savePartnerWebsite: (website: PartnerWebsite) => MarketplaceActionResult;

  // Guest Portal (FE04)
  authenticateGuestSession: (token: string) => MarketplaceActionResult;
  logoutGuestSession: () => void;
  submitGuestServiceRequest: (input: {
    sessionId: string;
    category: GuestServiceRequest['category'];
    title: string;
    quantity: number;
    amountVnd: number;
    chargeToRoom: boolean;
    notes?: string;
    folioChargeKey?: string;
  }) => MarketplaceActionResult;

  // Messaging
  sendMessage: (conversationId: string, senderRole: 'CUSTOMER' | 'PARTNER' | 'ADMIN', senderName: string, body: string) => MarketplaceActionResult;

  // Admin
  approvePartner: (partnerId: string, status: MarketplacePartner['approvalStatus']) => MarketplaceActionResult;
  toggleListingStatus: (listingId: string, status: 'PUBLISHED' | 'PAUSED' | 'REJECTED') => MarketplaceActionResult;
  updateCommissionRule: (ruleId: string, ratePercent: number) => MarketplaceActionResult;
  generateSettlementForPartner: (partnerId: string) => MarketplaceActionResult;
  markSettlementPaid: (batchId: string) => MarketplaceActionResult;
  resolveDispute: (disputeId: string, decision: 'RESOLVED_REFUND' | 'RESOLVED_REJECTED', note: string) => MarketplaceActionResult;
  toggleHomepageSection: (sectionId: string, enabled: boolean) => void;
  toggleNtripExternal: (enabled: boolean) => void;
  registerPartner: (input: {
    name: string;
    businessType: MarketplacePartner['businessType'];
    categories: MarketplaceCategory[];
    ownerName: string;
    email: string;
    phone: string;
    destinationId: string;
    address: string;
    description: string;
  }) => MarketplaceActionResult;
}

function buildPmsReservationForListing(
  db: DemoDatabase,
  listingId: string,
  roomTypeId: string | undefined,
  startDate: string,
  endDate: string,
  adults: number,
  children: number,
  customerName: string,
  customerEmail: string,
  customerPhone: string,
  source: Reservation['source'],
  note: string,
): { reservation: Reservation | null; error?: string } {
  const listing = db.marketplace?.listings.find((l) => l.id === listingId);
  if (!listing?.propertyId) return { reservation: null };
  const prop = db.properties.find((p) => p.id === listing.propertyId);
  if (!prop) return { reservation: null };

  const candidateRoomTypes = db.roomTypes.filter((rt) => rt.propertyId === prop.id);
  const rt = candidateRoomTypes.find((r) => r.id === roomTypeId) ?? candidateRoomTypes[0];
  if (!rt) return { reservation: null };

  const nights = Math.max(1, daysBetween(startDate, endDate));
  const roomsOfType = db.physicalRooms.filter((rm) => rm.propertyId === prop.id && rm.roomTypeId === rt.id && rm.active);
  const freeRoom = roomsOfType.find(
    (rm) =>
      checkPhysicalRoomAvailability({
        room: rm,
        arrivalDate: startDate,
        departureDate: endDate,
        reservations: db.reservations,
        blocks: db.inventoryBlocks,
        holds: db.holds,
      }).available,
  );
  if (!freeRoom) {
    return { reservation: null, error: 'Hết phòng trống trong giai đoạn đã chọn.' };
  }

  const roomSubtotalVnd = rt.basePriceVnd * nights;
  const totals = calculateReservationTotals({
    roomSubtotalVnd,
    extraGuestFeeVnd: 0,
    discountVnd: 0,
    taxVnd: 0,
    serviceFeeVnd: 0,
    servicesTotalVnd: 0,
    receivedAmountVnd: roomSubtotalVnd,
  });

  const nowIso = new Date().toISOString();
  const resId = `res-mkt-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const reservation: Reservation = {
    id: resId,
    reservationNumber: `BK-${String(Date.now()).slice(-6)}`,
    organizationId: prop.organizationId,
    companyId: prop.companyId,
    propertyId: prop.id,
    roomTypeId: rt.id,
    physicalRoomId: freeRoom.id,
    source,
    guestId: `guest-mkt-${Date.now()}`,
    guestName: customerName,
    guestEmail: customerEmail,
    guestPhone: customerPhone,
    guestNationality: 'Vietnam',
    arrivalDate: startDate,
    departureDate: endDate,
    adults,
    children,
    nights,
    nightlyRateVnd: rt.basePriceVnd,
    roomSubtotalVnd,
    extraGuestFeeVnd: 0,
    discountVnd: 0,
    taxVnd: 0,
    serviceFeeVnd: 0,
    servicesTotalVnd: 0,
    totalAmountVnd: totals.totalAmountVnd,
    requiredDepositVnd: 0,
    receivedAmountVnd: totals.totalAmountVnd,
    refundableSecurityDepositVnd: 0,
    outstandingBalanceVnd: 0,
    paymentStatus: 'PAID',
    status: 'CONFIRMED',
    guestRequests: note,
    internalNotes: `Tạo tự động từ ${source}`,
    serviceLines: [],
    payments: [
      {
        id: `pay-${resId}`,
        amountVnd: totals.totalAmountVnd,
        originalAmount: totals.totalAmountVnd,
        originalCurrency: 'VND',
        exchangeRate: 1,
        method: 'EWALLET',
        type: 'PAYMENT',
        recordedAt: nowIso,
        recordedBy: source,
        note: 'Thanh toán demo trực tuyến',
      },
    ],
    timeline: [
      { id: `ev-${resId}`, timestamp: nowIso, actorName: source, type: 'CREATED', description: `Đặt phòng thành công từ ${source}` },
    ],
    createdBy: source,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { reservation };
}

export const useMarketplaceStore = create<MarketplaceUiState>((set, get) => ({
  activePersona: readStoredPersona(),
  activeCustomerId: 'cust-1',
  activePartnerId: 'ptr-pms-1',
  activeGuestSessionId: (() => {
    try {
      return localStorage.getItem(GUEST_SESSION_KEY);
    } catch {
      return null;
    }
  })(),

  switchPersona: (role) => {
    const preset = DEMO_PERSONAS.find((p) => p.role === role);
    try {
      localStorage.setItem(PERSONA_KEY, role);
    } catch {
      // ignore
    }
    if (preset?.employeeId) {
      useAppStore.getState().loginAsEmployee(preset.employeeId);
    }
    set({
      activePersona: role,
      activePartnerId: preset?.partnerId ?? get().activePartnerId,
    });
    useAppStore.getState().pushToast('info', `Đã chuyển sang vai trò: ${preset?.label ?? role}`);
  },

  setActivePartnerId: (partnerId) => set({ activePartnerId: partnerId }),

  toggleWishlist: (listingId) => {
    const custId = get().activeCustomerId;
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        customers: mkt.customers.map((c) => {
          if (c.id !== custId) return c;
          const exists = c.wishlistIds.includes(listingId);
          return {
            ...c,
            wishlistIds: exists ? c.wishlistIds.filter((id) => id !== listingId) : [...c.wishlistIds, listingId],
          };
        }),
      },
    }));
  },

  addToCart: (item) => {
    const db = useAppStore.getState().db;
    const mkt = db?.marketplace;
    if (!db || !mkt) return { ok: false, message: 'Dữ liệu chưa sẵn sàng.' };

    const listing = mkt.listings.find((l) => l.id === item.listingId);
    if (!listing || listing.status !== 'PUBLISHED') {
      return { ok: false, message: 'Dịch vụ này chưa được xuất bản trên Marketplace.' };
    }

    if (item.category === 'TOUR' && item.departureId) {
      const tour = mkt.tours.find((t) => t.id === listing.tourId);
      const dep = tour?.departures.find((d) => d.id === item.departureId);
      if (dep) {
        const cap = checkTourSeatAvailability(dep, item.adults + item.children);
        if (!cap.available) {
          return { ok: false, message: `Chuyến khởi hành chỉ còn ${cap.remainingSeats} chỗ trống.` };
        }
      }
    }

    const newItem: CartItem = {
      ...item,
      id: `ci-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
    mutateDb((curr, currMkt) => ({
      ...curr,
      marketplace: {
        ...currMkt,
        cart: {
          ...currMkt.cart,
          items: [...currMkt.cart.items, newItem],
          updatedAt: new Date().toISOString(),
        },
      },
    }));
    return { ok: true, message: 'Đã thêm vào giỏ hàng.', id: newItem.id };
  },

  removeFromCart: (itemId) => {
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        cart: {
          ...mkt.cart,
          items: mkt.cart.items.filter((i) => i.id !== itemId),
          updatedAt: new Date().toISOString(),
        },
      },
    }));
  },

  applyVoucher: (code) => {
    const mkt = useAppStore.getState().db?.marketplace;
    if (!mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    const clean = code.trim().toUpperCase();
    const rule = mkt.vouchers.find((v) => v.active && v.code.toUpperCase() === clean);
    if (!rule) return { ok: false, message: 'Mã ưu đãi không tồn tại hoặc đã hết hạn.' };
    const cartSum = mkt.cart.items.reduce((s, i) => s + i.subtotalVnd, 0);
    if (cartSum < rule.minSpendVnd) {
      return { ok: false, message: `Đơn tối thiểu ${rule.minSpendVnd.toLocaleString('vi-VN')}₫ để dùng mã ${rule.code}.` };
    }
    mutateDb((db, currMkt) => ({
      ...db,
      marketplace: {
        ...currMkt,
        cart: { ...currMkt.cart, voucherCode: rule.code, updatedAt: new Date().toISOString() },
      },
    }));
    return { ok: true, message: `Đã áp dụng mã ${rule.code}.` };
  },

  clearCart: () => {
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        cart: { ...mkt.cart, items: [], voucherCode: undefined, updatedAt: new Date().toISOString() },
      },
    }));
  },

  checkoutCart: (customer) => {
    const state = useAppStore.getState();
    const db = state.db;
    const mkt = db?.marketplace;
    if (!db || !mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    if (mkt.cart.items.length === 0) return { ok: false, message: 'Giỏ hàng đang trống.' };

    // Duplicate order prevention
    if (customer.idempotencyKey && mkt.orders.some((o) => o.idempotencyKey === customer.idempotencyKey)) {
      return { ok: false, message: 'Đơn hàng này đã được xử lý trước đó.' };
    }

    const nowIso = new Date().toISOString();
    const orderId = `ord-${Date.now()}`;
    const orderNumber = `NP-${String(Date.now()).slice(-7)}`;
    const bookingSource = customer.bookingSource ?? 'NTRIP_PRO_MARKETPLACE';

    const voucher = mkt.cart.voucherCode ? mkt.vouchers.find((v) => v.code === mkt.cart.voucherCode && v.active) : undefined;
    const cartSubtotal = mkt.cart.items.reduce((s, i) => s + i.subtotalVnd, 0);
    const totalVoucherDiscount = voucher
      ? voucher.discountType === 'PERCENT'
        ? Math.min(voucher.maxDiscountVnd ?? Infinity, Math.round((cartSubtotal * voucher.value) / 100))
        : Math.min(cartSubtotal, voucher.value)
      : 0;

    // Group items by partnerId
    const byPartner = new Map<string, CartItem[]>();
    mkt.cart.items.forEach((ci) => {
      const list = byPartner.get(ci.partnerId) ?? [];
      list.push(ci);
      byPartner.set(ci.partnerId, list);
    });

    const newSubOrders: PartnerSubOrder[] = [];
    const newCommissions = [...mkt.commissions];
    const newDistributions = [...mkt.distributionRequests];
    const newReservations = [...db.reservations];
    const newTours = [...mkt.tours];

    let idx = 0;
    for (const [partnerId, items] of byPartner.entries()) {
      idx += 1;
      const partner = mkt.partners.find((p) => p.id === partnerId);
      const subId = `sub-${orderId}-${idx}`;
      const primaryItem = items[0];
      const subSubtotal = items.reduce((s, i) => s + i.subtotalVnd, 0);
      const subDelivery = items.reduce((s, i) => s + i.deliveryFeeVnd, 0);
      const subDeposit = items.reduce((s, i) => s + i.depositVnd, 0);
      const subDiscount = cartSubtotal > 0 ? Math.round((totalVoucherDiscount * subSubtotal) / cartSubtotal) : 0;

      let linkedReservationId: string | undefined;
      for (const item of items) {
        if (item.category === 'STAY') {
          const built = buildPmsReservationForListing(
            { ...db, reservations: newReservations },
            item.listingId,
            item.roomTypeId,
            item.startDate.slice(0, 10),
            item.endDate.slice(0, 10),
            item.adults,
            item.children,
            customer.name,
            customer.email,
            customer.phone,
            bookingSource,
            customer.specialRequests ?? '',
          );
          if (built.error) {
            return { ok: false, message: built.error };
          }
          if (built.reservation) {
            newReservations.unshift(built.reservation);
            linkedReservationId = built.reservation.id;
          }
        }
        if (item.category === 'TOUR' && item.departureId) {
          const tIdx = newTours.findIndex((t) => t.departures.some((d) => d.id === item.departureId));
          if (tIdx >= 0) {
            const tour = newTours[tIdx];
            const seats = item.adults + item.children;
            newTours[tIdx] = {
              ...tour,
              departures: tour.departures.map((d) =>
                d.id === item.departureId ? { ...d, bookedSeats: Math.min(d.capacity, d.bookedSeats + seats) } : d,
              ),
            };
          }
        }
      }

      const distReq = createDistributionRequest({
        id: `dist-${subId}`,
        requestNumber: `DR-${String(Date.now()).slice(-5)}${idx}`,
        orderId,
        subOrderId: subId,
        customerId: get().activeCustomerId,
        customerName: customer.name,
        category: primaryItem.category,
        destinationId: partner?.destinationId ?? mkt.destinations[0].id,
        title: primaryItem.title,
        startDate: primaryItem.startDate.slice(0, 10),
        endDate: primaryItem.endDate.slice(0, 10),
        quantity: primaryItem.quantity,
        budgetVnd: subSubtotal,
        requestedMode: primaryItem.distributionMode,
        preferredPartnerId: partnerId,
        autoAssignConsent: Boolean(primaryItem.autoAssignConsent),
        partners: mkt.partners,
        nowIso,
      });
      newDistributions.unshift(distReq);

      const subOrder: PartnerSubOrder = {
        id: subId,
        subOrderNumber: `SUB-${String(Date.now()).slice(-5)}-${idx}`,
        orderId,
        partnerId,
        partnerName: partner?.name ?? 'Đối tác NTrip Pro',
        category: primaryItem.category,
        items: items.map((ci, k) => ({
          id: `oi-${subId}-${k + 1}`,
          listingId: ci.listingId,
          category: ci.category,
          title: ci.title,
          startDate: ci.startDate,
          endDate: ci.endDate,
          quantity: ci.quantity,
          adults: ci.adults,
          children: ci.children,
          unitPriceVnd: ci.unitPriceVnd,
          subtotalVnd: ci.subtotalVnd,
          depositVnd: ci.depositVnd,
          deliveryFeeVnd: ci.deliveryFeeVnd,
          roomTypeId: ci.roomTypeId,
          departureId: ci.departureId,
          vehicleId: ci.vehicleId,
          reservationId: linkedReservationId,
          ticketCodeDemo: ci.category === 'TICKET' ? `DEMO-QR-${String(Date.now()).slice(-6)}` : undefined,
        })),
        subtotalVnd: subSubtotal,
        discountVnd: subDiscount,
        depositVnd: subDeposit,
        totalVnd: subSubtotal - subDiscount + subDelivery + subDeposit,
        commissionRatePercent: 0,
        commissionAmountVnd: 0,
        netPartnerPayoutVnd: subSubtotal - subDiscount,
        fulfillmentStatus: linkedReservationId ? 'CONFIRMED' : 'WAITING_PARTNER',
        distributionRequestId: distReq.id,
        linkedReservationId,
        responseDeadlineAt: distReq.currentDeadlineAt,
        bookingSource,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const commEntry = buildCommissionEntry(subOrder, mkt.commissionRules, newCommissions, partner?.commissionOverridePercent);
      if (commEntry) {
        subOrder.commissionRatePercent = commEntry.ratePercent;
        subOrder.commissionAmountVnd = commEntry.commissionAmountVnd;
        subOrder.netPartnerPayoutVnd = commEntry.partnerNetVnd;
        newCommissions.unshift(commEntry);
      }

      newSubOrders.push(subOrder);
    }

    const totalDelivery = mkt.cart.items.reduce((s, i) => s + i.deliveryFeeVnd, 0);
    const totalDeposit = mkt.cart.items.reduce((s, i) => s + i.depositVnd, 0);
    const order: CustomerOrder = {
      id: orderId,
      orderNumber,
      customerId: get().activeCustomerId,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      bookingSource,
      status: newSubOrders.every((s) => s.fulfillmentStatus === 'CONFIRMED') ? 'CONFIRMED' : 'PENDING',
      paymentStatus: 'PAID_DEMO',
      currency: state.currency,
      subtotalVnd: cartSubtotal,
      discountVnd: totalVoucherDiscount,
      deliveryFeeVnd: totalDelivery,
      depositVnd: totalDeposit,
      totalVnd: cartSubtotal - totalVoucherDiscount + totalDelivery + totalDeposit,
      voucherCode: mkt.cart.voucherCode,
      specialRequests: customer.specialRequests,
      subOrders: newSubOrders,
      idempotencyKey: customer.idempotencyKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    mutateDb((curr, currMkt) => ({
      ...curr,
      reservations: newReservations,
      notifications: [
        {
          id: `ntf-${Date.now()}`,
          organizationId: curr.organizations[0]?.id ?? 'org-1',
          type: 'NEW_RESERVATION',
          title: `Đơn đặt mới ${orderNumber}`,
          message: `${customer.name} vừa đặt ${newSubOrders.length} dịch vụ từ ${bookingSource}.`,
          link: '/vi/app/inbox',
          read: false,
          priority: 'HIGH',
          createdAt: nowIso,
        },
        ...curr.notifications,
      ],
      marketplace: {
        ...currMkt,
        tours: newTours,
        orders: [order, ...currMkt.orders],
        commissions: newCommissions,
        distributionRequests: newDistributions,
        cart: { ...currMkt.cart, items: [], voucherCode: undefined, updatedAt: nowIso },
      },
    }));

    return { ok: true, message: `Đặt thành công mã đơn ${orderNumber} (thanh toán demo).`, id: orderId };
  },

  placeDirectPartnerBooking: (input) => {
    const db = useAppStore.getState().db;
    const mkt = db?.marketplace;
    if (!db || !mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    const listing = mkt.listings.find((l) => l.id === input.listingId);
    if (!listing) return { ok: false, message: 'Không tìm thấy dịch vụ.' };
    const partner = mkt.partners.find((p) => p.id === listing.partnerId);
    const nights = listing.category === 'STAY' ? Math.max(1, daysBetween(input.startDate, input.endDate)) : Math.max(1, input.quantity);
    const subtotal = listing.priceVnd * nights;
    const bookingSource = input.bookingSource ?? 'PARTNER_DIRECT_WEBSITE';

    const orderId = `ord-dir-${Date.now()}`;
    const subId = `sub-dir-${Date.now()}`;
    const nowIso = new Date().toISOString();

    let linkedReservationId: string | undefined;
    const newReservations = [...db.reservations];
    if (listing.category === 'STAY' && listing.propertyId) {
      const built = buildPmsReservationForListing(
        db,
        listing.id,
        input.roomTypeId,
        input.startDate,
        input.endDate,
        input.adults,
        input.children,
        input.customerName,
        input.customerEmail,
        input.customerPhone,
        bookingSource,
        input.specialRequests ?? '',
      );
      if (built.error) return { ok: false, message: built.error };
      if (built.reservation) {
        newReservations.unshift(built.reservation);
        linkedReservationId = built.reservation.id;
      }
    }

    const subOrder: PartnerSubOrder = {
      id: subId,
      subOrderNumber: `DIR-${String(Date.now()).slice(-6)}`,
      orderId,
      partnerId: listing.partnerId,
      partnerName: partner?.name ?? 'Đối tác',
      category: listing.category,
      items: [
        {
          id: `oi-${subId}`,
          listingId: listing.id,
          category: listing.category,
          title: listing.title,
          startDate: input.startDate,
          endDate: input.endDate,
          quantity: nights,
          adults: input.adults,
          children: input.children,
          unitPriceVnd: listing.priceVnd,
          subtotalVnd: subtotal,
          depositVnd: 0,
          deliveryFeeVnd: 0,
          roomTypeId: input.roomTypeId,
          reservationId: linkedReservationId,
        },
      ],
      subtotalVnd: subtotal,
      discountVnd: 0,
      depositVnd: 0,
      totalVnd: subtotal,
      commissionRatePercent: 0,
      commissionAmountVnd: 0,
      netPartnerPayoutVnd: subtotal,
      fulfillmentStatus: 'CONFIRMED',
      linkedReservationId,
      bookingSource,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const comm = buildCommissionEntry(subOrder, mkt.commissionRules, mkt.commissions, partner?.commissionOverridePercent);
    if (comm) {
      subOrder.commissionRatePercent = comm.ratePercent;
      subOrder.commissionAmountVnd = comm.commissionAmountVnd;
      subOrder.netPartnerPayoutVnd = comm.partnerNetVnd;
    }

    const order: CustomerOrder = {
      id: orderId,
      orderNumber: `DW-${String(Date.now()).slice(-7)}`,
      customerId: get().activeCustomerId,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      bookingSource,
      status: 'CONFIRMED',
      paymentStatus: 'PAID_DEMO',
      currency: useAppStore.getState().currency,
      subtotalVnd: subtotal,
      discountVnd: 0,
      deliveryFeeVnd: 0,
      depositVnd: 0,
      totalVnd: subtotal,
      specialRequests: input.specialRequests,
      subOrders: [subOrder],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    mutateDb((curr, currMkt) => ({
      ...curr,
      reservations: newReservations,
      marketplace: {
        ...currMkt,
        orders: [order, ...currMkt.orders],
        commissions: comm ? [comm, ...currMkt.commissions] : currMkt.commissions,
      },
    }));

    return { ok: true, message: `Đặt trực tiếp thành công (${order.orderNumber}). Hoa hồng sàn: ${subOrder.commissionRatePercent}%.`, id: orderId };
  },

  partnerAcceptSubOrder: (subOrderId, partnerId) => {
    const mkt = useAppStore.getState().db?.marketplace;
    if (!mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    const nowIso = new Date().toISOString();
    let errorMsg: string | undefined;

    mutateDb((db, currMkt) => {
      const updatedOrders = currMkt.orders.map((ord) => {
        if (!ord.subOrders.some((s) => s.id === subOrderId)) return ord;
        const subOrders = ord.subOrders.map((s) =>
          s.id === subOrderId ? { ...s, fulfillmentStatus: 'CONFIRMED' as const, updatedAt: nowIso } : s,
        );
        return {
          ...ord,
          status: subOrders.every((s) => s.fulfillmentStatus === 'CONFIRMED' || s.fulfillmentStatus === 'COMPLETED')
            ? ('CONFIRMED' as const)
            : ('PARTIALLY_CONFIRMED' as const),
          subOrders,
          updatedAt: nowIso,
        };
      });

      const updatedDists = currMkt.distributionRequests.map((req) => {
        if (req.subOrderId !== subOrderId) return req;
        const pid = partnerId ?? req.assignedPartnerId ?? '';
        const pName = currMkt.partners.find((p) => p.id === pid)?.name ?? 'Đối tác';
        const res = acceptDistributionRequest(req, pid, pName, nowIso);
        if (!res.ok) errorMsg = res.error;
        return res.updated;
      });

      return {
        ...db,
        marketplace: { ...currMkt, orders: updatedOrders, distributionRequests: updatedDists },
      };
    });

    if (errorMsg) return { ok: false, message: errorMsg };
    return { ok: true, message: 'Đối tác đã xác nhận nhận đơn.' };
  },

  partnerRejectSubOrder: (subOrderId, reason, allowAutoRetry = true) => {
    const nowIso = new Date().toISOString();
    let outcomeStatus = 'REJECTED';
    mutateDb((db, mkt) => {
      let nextAssignedName: string | undefined;
      let nextAssignedId: string | undefined;
      const updatedDists = mkt.distributionRequests.map((req) => {
        if (req.subOrderId !== subOrderId) return req;
        const nextReq = rejectAndRetryDistribution(req, reason, req.assignedPartnerName ?? 'PARTNER', allowAutoRetry, nowIso);
        outcomeStatus = nextReq.status;
        nextAssignedId = nextReq.assignedPartnerId;
        nextAssignedName = nextReq.assignedPartnerName;
        return nextReq;
      });

      const updatedOrders = mkt.orders.map((ord) => {
        if (!ord.subOrders.some((s) => s.id === subOrderId)) return ord;
        return {
          ...ord,
          subOrders: ord.subOrders.map((s) =>
            s.id === subOrderId
              ? {
                  ...s,
                  fulfillmentStatus: outcomeStatus === 'REASSIGNED' ? ('WAITING_PARTNER' as const) : ('REJECTED' as const),
                  rejectionReason: reason,
                  partnerId: nextAssignedId ?? s.partnerId,
                  partnerName: nextAssignedName ?? s.partnerName,
                  updatedAt: nowIso,
                }
              : s,
          ),
          updatedAt: nowIso,
        };
      });

      return {
        ...db,
        marketplace: { ...mkt, distributionRequests: updatedDists, orders: updatedOrders },
      };
    });

    return {
      ok: true,
      message: outcomeStatus === 'REASSIGNED' ? 'Đã từ chối và tự động chuyển cho đối tác phù hợp kế tiếp.' : 'Đã từ chối đơn hàng.',
    };
  },

  partnerCompleteSubOrder: (subOrderId) => {
    const nowIso = new Date().toISOString();
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        orders: mkt.orders.map((ord) => {
          if (!ord.subOrders.some((s) => s.id === subOrderId)) return ord;
          const subOrders = ord.subOrders.map((s) =>
            s.id === subOrderId ? { ...s, fulfillmentStatus: 'COMPLETED' as const, updatedAt: nowIso } : s,
          );
          return {
            ...ord,
            status: subOrders.every((s) => s.fulfillmentStatus === 'COMPLETED') ? ('COMPLETED' as const) : ord.status,
            subOrders,
            updatedAt: nowIso,
          };
        }),
        commissions: mkt.commissions.map((c) => (c.subOrderId === subOrderId && c.status === 'PENDING' ? { ...c, status: 'CONFIRMED' } : c)),
      },
    }));
    return { ok: true, message: 'Đã hoàn tất dịch vụ và xác nhận hoa hồng.' };
  },

  cancelSubOrder: (subOrderId, reason) => {
    const nowIso = new Date().toISOString();
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        orders: mkt.orders.map((ord) => {
          if (!ord.subOrders.some((s) => s.id === subOrderId)) return ord;
          const subOrders = ord.subOrders.map((s) =>
            s.id === subOrderId
              ? { ...s, fulfillmentStatus: 'CANCELLED' as const, rejectionReason: reason, commissionAmountVnd: 0, updatedAt: nowIso }
              : s,
          );
          return { ...ord, status: 'CANCELLED' as const, paymentStatus: 'REFUNDED' as const, subOrders, updatedAt: nowIso };
        }),
        commissions: reverseCommissionForSubOrder(mkt.commissions, subOrderId, nowIso),
      },
    }));
    return { ok: true, message: 'Đã hủy đơn và đảo ngược khoản hoa hồng.' };
  },

  adminReassignDistribution: (requestId, newPartnerId) => {
    const nowIso = new Date().toISOString();
    mutateDb((db, mkt) => {
      const partner = mkt.partners.find((p) => p.id === newPartnerId);
      if (!partner) return db;
      return {
        ...db,
        marketplace: {
          ...mkt,
          distributionRequests: mkt.distributionRequests.map((req) => {
            if (req.id !== requestId) return req;
            const deadlineAt = new Date(Date.now() + req.responseDeadlineMinutes * 60000).toISOString();
            return {
              ...req,
              originalPartnerId: req.originalPartnerId ?? req.assignedPartnerId,
              assignedPartnerId: partner.id,
              assignedPartnerName: partner.name,
              status: 'REASSIGNED',
              currentDeadlineAt: deadlineAt,
              attempts: [
                ...req.attempts,
                {
                  id: `att-${Date.now()}`,
                  attemptNumber: req.attempts.length + 1,
                  partnerId: partner.id,
                  partnerName: partner.name,
                  mode: 'MANUAL_ASSIGNMENT',
                  sentAt: nowIso,
                  deadlineAt,
                  status: 'WAITING_PARTNER',
                  actor: 'PLATFORM_ADMIN',
                },
              ],
              auditTrail: [
                ...req.auditTrail,
                { id: `au-${Date.now()}`, timestamp: nowIso, actor: 'PLATFORM_ADMIN', message: `Điều phối thủ công sang đối tác ${partner.name}.` },
              ],
              updatedAt: nowIso,
            };
          }),
        },
      };
    });
    return { ok: true, message: 'Đã điều phối lại cho đối tác mới.' };
  },

  processExpiredRequests: () => {
    let count = 0;
    mutateDb((db, mkt) => {
      const res = expireOverdueDistributions(mkt.distributionRequests);
      count = res.expiredCount;
      return { ...db, marketplace: { ...mkt, distributionRequests: res.updated } };
    });
    return count;
  },

  submitRfq: (input) => {
    const mkt = useAppStore.getState().db?.marketplace;
    if (!mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    const id = `rfq-${Date.now()}`;
    const invited = mkt.partners
      .filter((p) => p.approvalStatus === 'APPROVED' && p.categories.some((c) => input.requestedCategories.includes(c)))
      .slice(0, 5)
      .map((p) => p.id);
    const rfq: RfqRequest = {
      id,
      rfqNumber: `RFQ-${new Date().getFullYear()}-${String(mkt.rfqs.length + 1).padStart(3, '0')}`,
      customerId: get().activeCustomerId,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      destinationId: input.destinationId,
      title: input.title,
      groupSize: input.groupSize,
      startDate: input.startDate,
      endDate: input.endDate,
      budgetVnd: input.budgetVnd,
      requestedCategories: input.requestedCategories,
      requirements: input.requirements,
      status: 'OPEN',
      invitedPartnerIds: invited,
      createdAt: new Date().toISOString(),
    };
    mutateDb((db, currMkt) => ({
      ...db,
      marketplace: { ...currMkt, rfqs: [rfq, ...currMkt.rfqs] },
    }));
    return { ok: true, message: `Đã gửi yêu cầu báo giá ${rfq.rfqNumber} tới ${invited.length} đối tác phù hợp.`, id };
  },

  submitPartnerQuotation: (input) => {
    const mkt = useAppStore.getState().db?.marketplace;
    if (!mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    const partner = mkt.partners.find((p) => p.id === input.partnerId);
    const quote: PartnerQuotation = {
      id: `qt-${Date.now()}`,
      quoteNumber: `QT-${String(Date.now()).slice(-5)}`,
      rfqId: input.rfqId,
      partnerId: input.partnerId,
      partnerName: partner?.name ?? 'Đối tác',
      partnerRating: partner?.rating ?? null,
      lines: [
        { id: `ql-${Date.now()}`, description: 'Báo giá trọn gói theo yêu cầu đoàn', category: 'PACKAGE', quantity: 1, unitPriceVnd: input.subtotalVnd, totalVnd: input.subtotalVnd },
      ],
      subtotalVnd: input.subtotalVnd,
      depositRequiredVnd: input.depositRequiredVnd,
      validUntil: todayIso().slice(0, 10).replace(/\d{2}$/, '28'),
      cancellationPolicy: input.cancellationPolicy,
      notes: input.notes,
      status: 'SENT',
      createdAt: new Date().toISOString(),
    };
    mutateDb((db, currMkt) => ({
      ...db,
      marketplace: {
        ...currMkt,
        quotations: [quote, ...currMkt.quotations],
        rfqs: currMkt.rfqs.map((r) => (r.id === input.rfqId ? { ...r, status: 'QUOTING' } : r)),
      },
    }));
    return { ok: true, message: `Đã gửi báo giá ${quote.quoteNumber}.`, id: quote.id };
  },

  acceptQuotationAndConvert: (quoteId) => {
    const mkt = useAppStore.getState().db?.marketplace;
    if (!mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    const quote = mkt.quotations.find((q) => q.id === quoteId);
    if (!quote) return { ok: false, message: 'Không tìm thấy báo giá.' };
    if (quote.status === 'EXPIRED' || quote.validUntil < todayIso()) {
      return { ok: false, message: 'Báo giá này đã hết hạn hiệu lực và không thể chuyển thành đơn.' };
    }
    const rfq = mkt.rfqs.find((r) => r.id === quote.rfqId);
    if (!rfq) return { ok: false, message: 'Không tìm thấy yêu cầu báo giá.' };
    const nowIso = new Date().toISOString();
    const orderId = `ord-rfq-${Date.now()}`;
    const subId = `sub-rfq-${Date.now()}`;
    const subOrder: PartnerSubOrder = {
      id: subId,
      subOrderNumber: `RFQSUB-${String(Date.now()).slice(-5)}`,
      orderId,
      partnerId: quote.partnerId,
      partnerName: quote.partnerName,
      category: 'PACKAGE',
      items: [
        {
          id: `oi-${subId}`,
          listingId: 'custom-rfq',
          category: 'PACKAGE',
          title: rfq.title,
          startDate: rfq.startDate,
          endDate: rfq.endDate,
          quantity: rfq.groupSize,
          adults: rfq.groupSize,
          children: 0,
          unitPriceVnd: Math.round(quote.subtotalVnd / Math.max(1, rfq.groupSize)),
          subtotalVnd: quote.subtotalVnd,
          depositVnd: quote.depositRequiredVnd,
          deliveryFeeVnd: 0,
        },
      ],
      subtotalVnd: quote.subtotalVnd,
      discountVnd: 0,
      depositVnd: quote.depositRequiredVnd,
      totalVnd: quote.subtotalVnd,
      commissionRatePercent: 0,
      commissionAmountVnd: 0,
      netPartnerPayoutVnd: quote.subtotalVnd,
      fulfillmentStatus: 'CONFIRMED',
      bookingSource: 'NTRIP_PRO_MARKETPLACE',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const comm = buildCommissionEntry(subOrder, mkt.commissionRules, mkt.commissions);
    if (comm) {
      subOrder.commissionRatePercent = comm.ratePercent;
      subOrder.commissionAmountVnd = comm.commissionAmountVnd;
      subOrder.netPartnerPayoutVnd = comm.partnerNetVnd;
    }
    const order: CustomerOrder = {
      id: orderId,
      orderNumber: `GRP-${String(Date.now()).slice(-7)}`,
      customerId: rfq.customerId,
      customerName: rfq.customerName,
      customerEmail: rfq.customerEmail,
      customerPhone: rfq.customerPhone,
      bookingSource: 'NTRIP_PRO_MARKETPLACE',
      status: 'CONFIRMED',
      paymentStatus: 'PAID_DEMO',
      currency: 'VND',
      subtotalVnd: quote.subtotalVnd,
      discountVnd: 0,
      deliveryFeeVnd: 0,
      depositVnd: quote.depositRequiredVnd,
      totalVnd: quote.subtotalVnd,
      subOrders: [subOrder],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    mutateDb((db, currMkt) => ({
      ...db,
      marketplace: {
        ...currMkt,
        orders: [order, ...currMkt.orders],
        commissions: comm ? [comm, ...currMkt.commissions] : currMkt.commissions,
        quotations: currMkt.quotations.map((q) =>
          q.rfqId === rfq.id ? { ...q, status: q.id === quoteId ? 'ACCEPTED' : 'REJECTED' } : q,
        ),
        rfqs: currMkt.rfqs.map((r) => (r.id === rfq.id ? { ...r, status: 'AWARDED', acceptedQuoteId: quoteId, convertedOrderId: orderId } : r)),
      },
    }));
    return { ok: true, message: `Đã chấp nhận báo giá ${quote.quoteNumber} và tạo đơn ${order.orderNumber}.`, id: orderId };
  },

  savePartnerWebsite: (website) => {
    mutateDb((db, mkt) => {
      const exists = mkt.partnerWebsites.some((w) => w.id === website.id || w.partnerId === website.partnerId);
      const next = exists
        ? mkt.partnerWebsites.map((w) => (w.id === website.id || w.partnerId === website.partnerId ? { ...website, updatedAt: new Date().toISOString() } : w))
        : [{ ...website, updatedAt: new Date().toISOString() }, ...mkt.partnerWebsites];
      return { ...db, marketplace: { ...mkt, partnerWebsites: next } };
    });
    return { ok: true, message: website.published ? 'Đã xuất bản website đối tác (Demo).' : 'Đã lưu bản nháp website.' };
  },

  authenticateGuestSession: (token) => {
    const mkt = useAppStore.getState().db?.marketplace;
    if (!mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    const clean = token.trim().toUpperCase();
    const session = mkt.guestSessions.find((s) => s.active && s.token.toUpperCase() === clean);
    if (!session) return { ok: false, message: 'Mã lưu trú demo không hợp lệ (thử DEMO-1000).' };
    try {
      localStorage.setItem(GUEST_SESSION_KEY, session.id);
    } catch {
      // ignore
    }
    set({ activeGuestSessionId: session.id });
    return { ok: true, message: `Xin chào ${session.guestName} (Phòng ${session.roomNumber}).`, id: session.id };
  },

  logoutGuestSession: () => {
    try {
      localStorage.removeItem(GUEST_SESSION_KEY);
    } catch {
      // ignore
    }
    set({ activeGuestSessionId: null });
  },

  submitGuestServiceRequest: (input) => {
    const db = useAppStore.getState().db;
    const mkt = db?.marketplace;
    if (!db || !mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    const session = mkt.guestSessions.find((s) => s.id === input.sessionId && s.active);
    if (!session) return { ok: false, message: 'Phiên lưu trú chưa được xác thực.' };

    const chargeKey = input.folioChargeKey ?? `folio-${session.id}-${input.category}-${input.title}-${input.quantity}`;
    if (input.chargeToRoom && mkt.guestRequests.some((r) => r.folioChargeKey === chargeKey)) {
      return { ok: false, message: 'Khoản dịch vụ này đã được ghi vào folio trước đó (chống tính trùng).' };
    }

    const nowIso = new Date().toISOString();
    const req: GuestServiceRequest = {
      id: `greq-${Date.now()}`,
      sessionId: session.id,
      propertyId: session.propertyId,
      reservationId: session.reservationId,
      roomNumber: session.roomNumber,
      category: input.category,
      title: input.title,
      quantity: input.quantity,
      amountVnd: input.amountVnd,
      chargeToRoom: input.chargeToRoom,
      folioChargeKey: input.chargeToRoom ? chargeKey : undefined,
      status: 'PENDING',
      notes: input.notes,
      createdAt: nowIso,
    };

    mutateDb((curr, currMkt) => {
      let updatedReservations = curr.reservations;
      if (input.chargeToRoom && input.amountVnd > 0) {
        updatedReservations = curr.reservations.map((res) => {
          if (res.id !== session.reservationId) return res;
          const newLine: ReservationServiceLine = {
            id: `sl-${req.id}`,
            serviceId: `guest-${input.category.toLowerCase()}`,
            name: `[Guest Portal] ${input.title}`,
            category: input.category === 'COFFEE' ? 'COFFEE' : input.category === 'RESTAURANT' ? 'RESTAURANT' : input.category === 'SPA' ? 'SPA' : 'OTHER',
            quantity: input.quantity,
            unitPriceVnd: Math.round(input.amountVnd / Math.max(1, input.quantity)),
            totalVnd: input.amountVnd,
            recordedAt: nowIso,
            note: `Phòng ${session.roomNumber} yêu cầu qua QR`,
          };
          const serviceLines = [...res.serviceLines, newLine];
          const servicesTotalVnd = serviceLines.filter((l) => !l.cancelled).reduce((s, l) => s + l.totalVnd, 0);
          return {
            ...res,
            serviceLines,
            servicesTotalVnd,
            totalAmountVnd: res.totalAmountVnd + input.amountVnd,
            outstandingBalanceVnd: res.outstandingBalanceVnd + input.amountVnd,
            updatedAt: nowIso,
          };
        });
      }
      return {
        ...curr,
        reservations: updatedReservations,
        marketplace: {
          ...currMkt,
          guestRequests: [req, ...currMkt.guestRequests],
        },
      };
    });

    return { ok: true, message: input.chargeToRoom ? 'Đã gửi yêu cầu và ghi vào folio phòng (chống trùng).' : 'Đã gửi yêu cầu đến bộ phận phụ trách.', id: req.id };
  },

  sendMessage: (conversationId, senderRole, senderName, body) => {
    const trimmed = body.trim();
    if (!trimmed) return { ok: false, message: 'Vui lòng nhập nội dung tin nhắn.' };
    const nowIso = new Date().toISOString();
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        conversations: mkt.conversations.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  { id: `msg-${Date.now()}`, conversationId, senderRole, senderName, body: trimmed, createdAt: nowIso },
                ],
                unreadPartner: senderRole === 'CUSTOMER' ? c.unreadPartner + 1 : 0,
                unreadCustomer: senderRole !== 'CUSTOMER' ? c.unreadCustomer + 1 : 0,
                updatedAt: nowIso,
              }
            : c,
        ),
      },
    }));
    return { ok: true, message: 'Đã gửi tin nhắn.' };
  },

  approvePartner: (partnerId, status) => {
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        partners: mkt.partners.map((p) =>
          p.id === partnerId
            ? { ...p, approvalStatus: status, verified: status === 'APPROVED', acceptsMarketplaceOrders: status === 'APPROVED' }
            : p,
        ),
      },
    }));
    return { ok: true, message: `Đã cập nhật trạng thái đối tác: ${status}.` };
  },

  toggleListingStatus: (listingId, status) => {
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        listings: mkt.listings.map((l) => (l.id === listingId ? { ...l, status } : l)),
      },
    }));
    return { ok: true, message: `Đã cập nhật hiển thị dịch vụ: ${status}.` };
  },

  updateCommissionRule: (ruleId, ratePercent) => {
    const clamped = Math.max(0, Math.min(50, ratePercent));
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        commissionRules: mkt.commissionRules.map((r) => (r.id === ruleId ? { ...r, ratePercent: clamped } : r)),
      },
    }));
    return { ok: true, message: `Đã cập nhật mức hoa hồng ${clamped}%.` };
  },

  generateSettlementForPartner: (partnerId) => {
    const mkt = useAppStore.getState().db?.marketplace;
    if (!mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    const partner = mkt.partners.find((p) => p.id === partnerId);
    const { batch, error } = createSettlementBatch(
      partnerId,
      partner?.name ?? 'Đối tác',
      todayIso().slice(0, 7) + '-01',
      todayIso(),
      mkt.commissions,
      mkt.settlements,
    );
    if (!batch) return { ok: false, message: error ?? 'Không thể tạo kỳ đối soát.' };
    mutateDb((db, currMkt) => ({
      ...db,
      marketplace: {
        ...currMkt,
        settlements: [batch, ...currMkt.settlements],
        commissions: currMkt.commissions.map((c) =>
          batch.commissionEntryIds.includes(c.id) ? { ...c, settlementBatchId: batch.id, status: 'SETTLED' } : c,
        ),
      },
    }));
    return { ok: true, message: `Đã tạo kỳ đối soát ${batch.batchNumber}.`, id: batch.id };
  },

  markSettlementPaid: (batchId) => {
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        settlements: mkt.settlements.map((s) =>
          s.id === batchId ? { ...s, status: 'PAID_DEMO', paidAt: new Date().toISOString() } : s,
        ),
      },
    }));
    return { ok: true, message: 'Đã đánh dấu thanh toán đối soát (Demo).' };
  },

  resolveDispute: (disputeId, decision, note) => {
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        disputes: mkt.disputes.map((d) =>
          d.id === disputeId ? { ...d, status: decision, resolutionNote: note, updatedAt: new Date().toISOString() } : d,
        ),
      },
    }));
    return { ok: true, message: 'Đã cập nhật xử lý khiếu nại.' };
  },

  toggleHomepageSection: (sectionId, enabled) => {
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: {
        ...mkt,
        homepageSections: mkt.homepageSections.map((s) => (s.id === sectionId ? { ...s, enabled } : s)),
      },
    }));
  },

  toggleNtripExternal: (enabled) => {
    mutateDb((db, mkt) => ({
      ...db,
      marketplace: { ...mkt, ntripExternalEnabled: enabled },
    }));
  },

  registerPartner: (input) => {
    const mkt = useAppStore.getState().db?.marketplace;
    if (!mkt) return { ok: false, message: 'Chưa tải dữ liệu.' };
    const dest = mkt.destinations.find((d) => d.id === input.destinationId) ?? mkt.destinations[0];
    const id = `ptr-reg-${Date.now()}`;
    const partner: MarketplacePartner = {
      id,
      slug: input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: input.name,
      businessType: input.businessType,
      categories: input.categories,
      ownerName: input.ownerName,
      email: input.email,
      phone: input.phone,
      destinationId: dest.id,
      city: dest.name,
      address: input.address,
      latitude: dest.latitude,
      longitude: dest.longitude,
      approvalStatus: 'PENDING_REVIEW',
      active: true,
      verified: false,
      acceptsMarketplaceOrders: false,
      autoConfirmEligible: false,
      rating: null, // Never fabricate ratings for new partners
      reviewCount: 0,
      responseTimeMinutes: 15,
      fulfillmentRate: 1,
      cancellationRate: 0,
      recentAssignmentsCount: 0,
      maxConcurrentCapacity: 20,
      activeAssignmentsCount: 0,
      description: input.description,
      coverImage: dest.coverImage,
      createdAt: todayIso(),
    };
    mutateDb((db, currMkt) => ({
      ...db,
      marketplace: { ...currMkt, partners: [partner, ...currMkt.partners] },
    }));
    return { ok: true, message: 'Đã nộp hồ sơ đăng ký đối tác (Chờ admin duyệt).', id };
  },
}));
