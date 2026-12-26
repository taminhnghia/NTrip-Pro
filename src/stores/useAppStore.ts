import { create } from 'zustand';
import { APP_CONFIG, type SupportedCurrency, type SupportedLocale } from '../config/app';
import { ACTIVE_RUNTIME_CONFIG } from '../config/runtimeMode';
import { canAccessProperty, hasPermission } from '../permissions/rbac';
import { loadDemoDatabase, resetDemoDatabase, saveDemoDatabase } from '../repositories/demoDb';
import {
  canCheckInRoom,
  checkPhysicalRoomAvailability,
  validateDateRange,
  validateGuestCapacity,
} from '../services/inventoryService';
import { simulateInboundNTripBooking } from '../services/ntripAdapter';
import { calculatePriceQuote, calculateReservationTotals } from '../services/pricingService';
import type {
  AuditLog,
  BookingSource,
  DemoDatabase,
  Employee,
  ExpenseCategory,
  FinancialTransaction,
  HousekeepingTask,
  HousekeepingTaskStatus,
  MaintenanceCategory,
  MaintenanceTicket,
  ManagementAgreement,
  PhysicalRoom,
  PriorityLevel,
  Property,
  Reservation,
  ReservationServiceLine,
  RoomType,
} from '../types/domain';
import { todayIso } from '../utils/date';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  text: string;
}

interface ActionResult {
  ok: boolean;
  message: string;
  id?: string;
}

function readPref<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(APP_CONFIG.storagePrefix + key) as T) || fallback;
  } catch {
    return fallback;
  }
}

function writePref(key: string, value: string): void {
  try {
    localStorage.setItem(APP_CONFIG.storagePrefix + key, value);
  } catch {
    // ignore
  }
}

function applyThemeClass(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

interface AppState {
  db: DemoDatabase | null;
  hydrated: boolean;
  isAuthenticated: boolean;
  activeUserId: string;
  /** Ephemeral Supabase access token held strictly in memory (never written to web storage). */
  sessionAccessToken: string | null;
  sessionEmail: string | null;
  locale: SupportedLocale;
  currency: SupportedCurrency;
  theme: 'light' | 'dark';
  density: 'comfortable' | 'compact';
  sidebarCollapsed: boolean;
  selectedCompanyId: string; // 'ALL' or companyId
  selectedPropertyId: string; // 'ALL' or propertyId
  businessDate: string;
  toasts: ToastMessage[];
  commandPaletteOpen: boolean;
  naviWidgetOpen: boolean;

  hydrate: () => Promise<void>;
  setLocale: (locale: SupportedLocale) => void;
  setCurrency: (currency: SupportedCurrency) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setDensity: (density: 'comfortable' | 'compact') => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setSelectedCompanyId: (id: string) => void;
  setSelectedPropertyId: (id: string) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setNaviWidgetOpen: (open: boolean) => void;
  pushToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;

  loginAsEmployee: (employeeId: string) => void;
  setAuthSession: (token: string | null, email: string | null, userId?: string) => void;
  logout: () => void;
  resetDemoData: () => Promise<void>;

  // Core PMS Actions
  createReservation: (input: {
    propertyId: string;
    roomTypeId: string;
    physicalRoomId?: string;
    arrivalDate: string;
    departureDate: string;
    adults: number;
    children: number;
    source: BookingSource;
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    guestNationality?: string;
    depositAmountVnd?: number;
    refundableSecurityDepositVnd?: number;
    discountPercent?: number;
    guestRequests?: string;
    status?: 'CONFIRMED' | 'PENDING' | 'HELD' | 'DRAFT';
  }) => ActionResult;
  updateReservationDatesOrRoom: (resId: string, patch: { physicalRoomId?: string; arrivalDate?: string; departureDate?: string; internalNotes?: string }) => ActionResult;
  cancelReservation: (resId: string, reason?: string) => ActionResult;
  recordPayment: (resId: string, input: { amountVnd: number; method: 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD' | 'EWALLET' | 'OTA_COLLECT'; type: 'PAYMENT' | 'DEPOSIT' | 'REFUND'; isRefundableSecurityDeposit?: boolean; note?: string }) => ActionResult;
  addServiceCharge: (resId: string, serviceId: string, quantity: number, note?: string) => ActionResult;
  performCheckIn: (resId: string, physicalRoomId?: string) => ActionResult;
  performCheckOut: (resId: string) => ActionResult;

  // Housekeeping & Maintenance
  updateHousekeepingTask: (taskId: string, status: HousekeepingTaskStatus, note?: string) => ActionResult;
  createHousekeepingTask: (input: { propertyId: string; roomId: string; taskType: HousekeepingTask['taskType']; priority: PriorityLevel; assignedToId?: string; notes?: string }) => ActionResult;
  createMaintenanceTicket: (input: { propertyId: string; roomId?: string; areaName: string; category: MaintenanceCategory; priority: PriorityLevel; description: string; estimatedCostVnd: number; blockRoom?: boolean; blockStartDate?: string; blockEndDate?: string }) => ActionResult;
  closeMaintenanceTicket: (ticketId: string, actualCostVnd?: number) => ActionResult;

  // Properties & Rooms
  createProperty: (input: Partial<Property> & { name: string; city: string; propertyType: Property['propertyType']; companyId: string }) => ActionResult;
  toggleNTripPublish: (propertyId: string) => ActionResult;
  createRoomType: (input: Omit<RoomType, 'id' | 'localizedName' | 'amenities' | 'active'>) => ActionResult;
  bulkCreateRooms: (input: { propertyId: string; roomTypeId: string; floor: number; startNumber: number; endNumber: number }) => ActionResult;

  // Finance & Contracts
  addExpense: (input: { propertyId: string; category: ExpenseCategory; amountVnd: number; transactionDate: string; status: 'PAID' | 'PENDING'; notes: string }) => ActionResult;
  generateDueRecurringExpenses: () => ActionResult;
  createAgreement: (input: Omit<ManagementAgreement, 'id' | 'attachmentsCount'>) => ActionResult;

  // Integrations & Misc
  triggerSimulatedNTripBooking: (propertyId: string) => ActionResult;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  upgradeSaasPlan: (planCode: DemoDatabase['currentPlanCode']) => void;
}

function getActiveUser(db: DemoDatabase | null, activeUserId: string): Employee | undefined {
  if (!db) return undefined;
  return db.employees.find((e) => e.id === activeUserId) ?? db.employees[0];
}

function appendAudit(db: DemoDatabase, user: Employee | undefined, entry: Omit<AuditLog, 'id' | 'timestamp' | 'userId' | 'userName' | 'userRole'>): AuditLog[] {
  const newLog: AuditLog = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    userId: user?.id ?? 'system',
    userName: user?.fullName ?? 'System Demo',
    userRole: user?.roleCode ?? 'R02',
    ...entry,
  };
  return [newLog, ...db.auditLogs].slice(0, 200);
}

const initialTheme = readPref<'light' | 'dark'>('theme', 'light');
applyThemeClass(initialTheme);

export const useAppStore = create<AppState>((set, get) => ({
  db: null,
  hydrated: false,
  isAuthenticated: readPref<string>('auth', '0') === '1',
  activeUserId: readPref('activeUserId', 'emp-demo-owner'),
  sessionAccessToken: null,
  sessionEmail: null,
  locale: readPref<SupportedLocale>('locale', APP_CONFIG.defaultLocale),
  currency: readPref<SupportedCurrency>('currency', APP_CONFIG.defaultCurrency),
  theme: initialTheme,
  density: readPref<'comfortable' | 'compact'>('density', 'comfortable'),
  sidebarCollapsed: readPref<string>('sidebar', '0') === '1',
  selectedCompanyId: readPref('companyId', 'ALL'),
  selectedPropertyId: readPref('propertyId', 'ALL'),
  businessDate: todayIso(),
  toasts: [],
  commandPaletteOpen: false,
  naviWidgetOpen: false,

  hydrate: async () => {
    const db = await loadDemoDatabase();
    set({ db, hydrated: true });
  },

  setLocale: (locale) => {
    writePref('locale', locale);
    set({ locale });
  },

  setCurrency: (currency) => {
    writePref('currency', currency);
    set({ currency });
  },

  setTheme: (theme) => {
    writePref('theme', theme);
    applyThemeClass(theme);
    set({ theme });
  },

  setDensity: (density) => {
    writePref('density', density);
    set({ density });
  },

  setSidebarCollapsed: (collapsed) => {
    writePref('sidebar', collapsed ? '1' : '0');
    set({ sidebarCollapsed: collapsed });
  },

  setSelectedCompanyId: (id) => {
    writePref('companyId', id);
    writePref('propertyId', 'ALL');
    set({ selectedCompanyId: id, selectedPropertyId: 'ALL' });
  },

  setSelectedPropertyId: (id) => {
    writePref('propertyId', id);
    set({ selectedPropertyId: id });
  },

  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setNaviWidgetOpen: (open) => set({ naviWidgetOpen: open }),

  pushToast: (type, text) => {
    const id = `tst-${Date.now()}-${Math.random()}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, type, text }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  loginAsEmployee: (employeeId) => {
    writePref('auth', '1');
    writePref('activeUserId', employeeId);
    writePref('companyId', 'ALL');
    writePref('propertyId', 'ALL');
    set({
      isAuthenticated: true,
      activeUserId: employeeId,
      selectedCompanyId: 'ALL',
      selectedPropertyId: 'ALL',
    });
  },

  setAuthSession: (token, email, userId) => {
    set({
      isAuthenticated: Boolean(token),
      sessionAccessToken: token,
      sessionEmail: email,
      activeUserId: userId ?? get().activeUserId,
    });
  },

  logout: () => {
    writePref('auth', '0');
    set({ isAuthenticated: false, sessionAccessToken: null, sessionEmail: null });
  },

  resetDemoData: async () => {
    if (ACTIVE_RUNTIME_CONFIG.mode !== 'DEMO' || APP_CONFIG.mode !== 'DEMO') {
      get().pushToast('error', 'Không được phép reset dữ liệu ngoài chế độ DEMO.');
      return;
    }
    const fresh = await resetDemoDatabase();
    set({ db: fresh, selectedCompanyId: 'ALL', selectedPropertyId: 'ALL' });
    get().pushToast('info', 'Đã khôi phục toàn bộ dữ liệu dùng thử mặc định.');
  },

  createReservation: (input) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    if (user && !hasPermission(user.roleCode, 'create_reservation')) {
      return { ok: false, message: 'Vai trò hiện tại không có quyền tạo đặt phòng.' };
    }

    const property = db.properties.find((p) => p.id === input.propertyId);
    const roomType = db.roomTypes.find((rt) => rt.id === input.roomTypeId);
    if (!property || !roomType) return { ok: false, message: 'Không tìm thấy cơ sở hoặc hạng phòng.' };

    const dateCheck = validateDateRange(input.arrivalDate, input.departureDate);
    if (!dateCheck.valid) return { ok: false, message: 'Ngày trả phòng phải sau ngày nhận phòng.' };

    const capCheck = validateGuestCapacity(roomType, input.adults, input.children);
    if (!capCheck.valid) return { ok: false, message: 'Số lượng khách vượt quá sức chứa hạng phòng.' };

    let chosenRoom: PhysicalRoom | undefined;
    if (input.physicalRoomId) {
      chosenRoom = db.physicalRooms.find((r) => r.id === input.physicalRoomId);
      if (!chosenRoom) return { ok: false, message: 'Không tìm thấy phòng vật lý.' };
      const avail = checkPhysicalRoomAvailability({
        room: chosenRoom,
        arrivalDate: input.arrivalDate,
        departureDate: input.departureDate,
        reservations: db.reservations,
        blocks: db.inventoryBlocks,
        holds: db.holds,
      });
      if (!avail.available) {
        return {
          ok: false,
          message:
            avail.reason === 'ROOM_BLOCKED_MAINTENANCE'
              ? 'Phòng đang bị khóa bảo trì trong khoảng ngày này.'
              : 'Phòng đã có đặt phòng trùng lịch trong khoảng ngày này.',
        };
      }
    }

    const quote = calculatePriceQuote({
      roomType,
      arrivalDate: input.arrivalDate,
      departureDate: input.departureDate,
      adults: input.adults,
      children: input.children,
      discountPercent: input.discountPercent ?? 0,
    });

    const deposit = Math.max(0, input.depositAmountVnd ?? 0);
    const secDeposit = Math.max(0, input.refundableSecurityDepositVnd ?? 0);
    const nowIso = new Date().toISOString();
    const resId = `res-${Date.now()}`;
    const resNo = `NTP-26-${String(db.reservations.length + 1).padStart(4, '0')}`;

    const paymentStatus: Reservation['paymentStatus'] =
      deposit >= quote.totalAmountVnd ? 'PAID' : deposit > 0 ? 'PARTIALLY_PAID' : 'UNPAID';

    const newRes: Reservation = {
      id: resId,
      reservationNumber: resNo,
      organizationId: property.organizationId,
      companyId: property.companyId,
      propertyId: property.id,
      roomTypeId: roomType.id,
      physicalRoomId: chosenRoom?.id,
      source: input.source,
      guestId: `gst-new-${Date.now()}`,
      guestName: input.guestName,
      guestEmail: input.guestEmail,
      guestPhone: input.guestPhone,
      guestNationality: input.guestNationality ?? 'VN',
      arrivalDate: input.arrivalDate,
      departureDate: input.departureDate,
      expectedArrivalTime: '14:00',
      adults: input.adults,
      children: input.children,
      nights: quote.nights,
      nightlyRateVnd: quote.averageNightlyRateVnd,
      roomSubtotalVnd: quote.roomSubtotalVnd,
      extraGuestFeeVnd: quote.extraGuestFeeVnd,
      discountVnd: quote.discountVnd,
      taxVnd: quote.taxVnd,
      serviceFeeVnd: quote.serviceFeeVnd,
      servicesTotalVnd: 0,
      totalAmountVnd: quote.totalAmountVnd,
      requiredDepositVnd: quote.requiredDepositVnd,
      receivedAmountVnd: deposit,
      refundableSecurityDepositVnd: secDeposit,
      outstandingBalanceVnd: Math.max(0, quote.totalAmountVnd - deposit),
      paymentStatus,
      status: input.status ?? 'CONFIRMED',
      guestRequests: input.guestRequests ?? '',
      internalNotes: '',
      serviceLines: [],
      payments: deposit > 0 ? [
        {
          id: `pay-${Date.now()}`,
          amountVnd: deposit,
          originalAmount: deposit,
          originalCurrency: 'VND',
          exchangeRate: 1,
          method: 'BANK_TRANSFER',
          type: 'DEPOSIT',
          recordedAt: nowIso,
          recordedBy: user?.fullName ?? 'Staff',
          note: 'Đặt cọc khi tạo booking (Demo)',
        },
      ] : [],
      timeline: [
        {
          id: `evt-${Date.now()}`,
          timestamp: nowIso,
          actorName: user?.fullName ?? 'Staff',
          type: 'CREATED',
          description: `Tạo đặt phòng ${resNo}${chosenRoom ? ` – phòng ${chosenRoom.roomNumber}` : ''}`,
        },
      ],
      createdBy: user?.fullName ?? 'Staff',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextTx = [...db.transactions];
    if (deposit > 0) {
      nextTx.unshift({
        id: `tx-${Date.now()}`,
        organizationId: property.organizationId,
        companyId: property.companyId,
        propertyId: property.id,
        department: 'Front Desk',
        type: 'DEPOSIT',
        category: 'ROOM_REVENUE',
        reference: resNo,
        reservationId: resId,
        amountVnd: deposit,
        originalAmount: deposit,
        originalCurrency: 'VND',
        exchangeRate: 1,
        paymentMethod: 'BANK_TRANSFER',
        transactionDate: todayIso(),
        status: 'PAID',
        approvalState: 'APPROVED',
        notes: `Tiền cọc đặt phòng ${resNo}`,
        createdBy: user?.fullName ?? 'Staff',
        createdAt: nowIso,
      });
    }

    const updated: DemoDatabase = {
      ...db,
      reservations: [newRes, ...db.reservations],
      transactions: nextTx,
      notifications: [
        {
          id: `ntf-${Date.now()}`,
          organizationId: property.organizationId,
          companyId: property.companyId,
          propertyId: property.id,
          type: 'NEW_RESERVATION',
          title: `Đặt phòng mới: ${resNo}`,
          message: `${input.guestName} · ${input.arrivalDate} → ${input.departureDate}`,
          link: `/reservations/${resId}`,
          read: false,
          priority: 'NORMAL',
          createdAt: nowIso,
        },
        ...db.notifications,
      ],
      auditLogs: appendAudit(db, user, {
        companyId: property.companyId,
        propertyId: property.id,
        entityType: 'RESERVATION',
        entityId: resId,
        action: 'CREATE',
        summary: `Tạo đặt phòng ${resNo} cho ${input.guestName}`,
      }),
    };

    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, id: resId, message: `Đã tạo đặt phòng ${resNo} thành công.` };
  },

  updateReservationDatesOrRoom: (resId, patch) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const res = db.reservations.find((r) => r.id === resId);
    if (!res) return { ok: false, message: 'Không tìm thấy đặt phòng.' };

    const nextArr = patch.arrivalDate ?? res.arrivalDate;
    const nextDep = patch.departureDate ?? res.departureDate;
    const nextRoomId = patch.physicalRoomId ?? res.physicalRoomId;

    const dateCheck = validateDateRange(nextArr, nextDep);
    if (!dateCheck.valid) return { ok: false, message: 'Khoảng ngày không hợp lệ.' };

    if (nextRoomId) {
      const room = db.physicalRooms.find((r) => r.id === nextRoomId);
      if (room) {
        const avail = checkPhysicalRoomAvailability({
          room,
          arrivalDate: nextArr,
          departureDate: nextDep,
          reservations: db.reservations,
          blocks: db.inventoryBlocks,
          holds: db.holds,
          excludeReservationId: resId,
        });
        if (!avail.available) {
          return { ok: false, message: 'Không thể cập nhật: Trùng lịch phòng hoặc đang bị khóa bảo trì.' };
        }
      }
    }

    const rt = db.roomTypes.find((t) => t.id === res.roomTypeId);
    const quote = rt
      ? calculatePriceQuote({ roomType: rt, arrivalDate: nextArr, departureDate: nextDep, adults: res.adults, children: res.children, servicesTotalVnd: res.servicesTotalVnd })
      : null;

    const nowIso = new Date().toISOString();
    const updatedRes: Reservation = {
      ...res,
      physicalRoomId: nextRoomId,
      arrivalDate: nextArr,
      departureDate: nextDep,
      nights: quote?.nights ?? res.nights,
      roomSubtotalVnd: quote?.roomSubtotalVnd ?? res.roomSubtotalVnd,
      taxVnd: quote?.taxVnd ?? res.taxVnd,
      serviceFeeVnd: quote?.serviceFeeVnd ?? res.serviceFeeVnd,
      totalAmountVnd: quote?.totalAmountVnd ?? res.totalAmountVnd,
      outstandingBalanceVnd: Math.max(0, (quote?.totalAmountVnd ?? res.totalAmountVnd) - res.receivedAmountVnd),
      internalNotes: patch.internalNotes ?? res.internalNotes,
      updatedAt: nowIso,
      timeline: [
        { id: `evt-${Date.now()}`, timestamp: nowIso, actorName: user?.fullName ?? 'Staff', type: 'MODIFIED', description: `Cập nhật lịch lưu trú (${nextArr} → ${nextDep})` },
        ...res.timeline,
      ],
    };

    const updated: DemoDatabase = {
      ...db,
      reservations: db.reservations.map((r) => (r.id === resId ? updatedRes : r)),
      auditLogs: appendAudit(db, user, {
        companyId: res.companyId,
        propertyId: res.propertyId,
        entityType: 'RESERVATION',
        entityId: resId,
        action: 'UPDATE',
        summary: `Cập nhật đặt phòng ${res.reservationNumber}`,
      }),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: 'Đã cập nhật đặt phòng.' };
  },

  cancelReservation: (resId, reason) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const res = db.reservations.find((r) => r.id === resId);
    if (!res) return { ok: false, message: 'Không tìm thấy đặt phòng.' };
    if (res.status === 'CANCELLED') {
      return { ok: false, message: 'Đặt phòng này đã được hủy trước đó.' };
    }
    if (res.status === 'CHECKED_OUT' || res.status === 'COMPLETED') {
      return { ok: false, message: 'Không thể hủy đặt phòng đã hoàn tất trả phòng.' };
    }

    const nowIso = new Date().toISOString();
    const updatedRes: Reservation = {
      ...res,
      status: 'CANCELLED',
      outstandingBalanceVnd: 0,
      updatedAt: nowIso,
      timeline: [
        { id: `evt-${Date.now()}`, timestamp: nowIso, actorName: user?.fullName ?? 'Staff', type: 'CANCELLED', description: `Đã hủy đặt phòng. ${reason ?? ''}` },
        ...res.timeline,
      ],
    };

    const updated: DemoDatabase = {
      ...db,
      reservations: db.reservations.map((r) => (r.id === resId ? updatedRes : r)),
      physicalRooms: db.physicalRooms.map((rm) =>
        rm.id === res.physicalRoomId && res.status === 'CHECKED_IN'
          ? { ...rm, occupancyStatus: 'VACANT' }
          : rm
      ),
      auditLogs: appendAudit(db, user, {
        companyId: res.companyId,
        propertyId: res.propertyId,
        entityType: 'RESERVATION',
        entityId: resId,
        action: 'CANCEL',
        summary: `Hủy đặt phòng ${res.reservationNumber} và khôi phục tồn kho`,
      }),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã hủy ${res.reservationNumber} và hoàn lại tồn kho phòng.` };
  },

  recordPayment: (resId, input) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const res = db.reservations.find((r) => r.id === resId);
    if (!res) return { ok: false, message: 'Không tìm thấy đặt phòng.' };
    if (input.amountVnd <= 0) return { ok: false, message: 'Số tiền phải lớn hơn 0.' };

    const nowIso = new Date().toISOString();
    const signed = input.type === 'REFUND' ? -input.amountVnd : input.amountVnd;
    const isSecDep = Boolean(input.isRefundableSecurityDeposit);

    const newPayment = {
      id: `pay-${Date.now()}`,
      amountVnd: input.amountVnd,
      originalAmount: input.amountVnd,
      originalCurrency: 'VND' as const,
      exchangeRate: 1,
      method: input.method,
      type: input.type,
      isRefundableSecurityDeposit: isSecDep,
      recordedAt: nowIso,
      recordedBy: user?.fullName ?? 'Staff',
      note: input.note,
    };

    const nextReceived = isSecDep ? res.receivedAmountVnd : Math.max(0, res.receivedAmountVnd + signed);
    const nextSecDep = isSecDep ? Math.max(0, res.refundableSecurityDepositVnd + signed) : res.refundableSecurityDepositVnd;
    const { outstandingBalanceVnd } = calculateReservationTotals({
      roomSubtotalVnd: res.roomSubtotalVnd,
      extraGuestFeeVnd: res.extraGuestFeeVnd,
      discountVnd: res.discountVnd,
      taxVnd: res.taxVnd,
      serviceFeeVnd: res.serviceFeeVnd,
      servicesTotalVnd: res.servicesTotalVnd,
      receivedAmountVnd: nextReceived,
    });

    const paymentStatus: Reservation['paymentStatus'] =
      input.type === 'REFUND'
        ? nextReceived === 0 ? 'REFUNDED' : 'PARTIALLY_REFUNDED'
        : nextReceived >= res.totalAmountVnd ? 'PAID' : nextReceived > 0 ? 'PARTIALLY_PAID' : 'UNPAID';

    const updatedRes: Reservation = {
      ...res,
      receivedAmountVnd: nextReceived,
      refundableSecurityDepositVnd: nextSecDep,
      outstandingBalanceVnd,
      paymentStatus,
      payments: [newPayment, ...res.payments],
      timeline: [
        {
          id: `evt-${Date.now()}`,
          timestamp: nowIso,
          actorName: user?.fullName ?? 'Staff',
          type: 'PAYMENT',
          description: `${input.type === 'REFUND' ? 'Hoàn tiền' : isSecDep ? 'Thu cọc đảm bảo hoàn lại' : 'Ghi nhận thanh toán'}: ${input.amountVnd.toLocaleString('vi-VN')} ₫`,
        },
        ...res.timeline,
      ],
      updatedAt: nowIso,
    };

    const tx: FinancialTransaction = {
      id: `tx-${Date.now()}`,
      organizationId: res.organizationId,
      companyId: res.companyId,
      propertyId: res.propertyId,
      department: 'Front Desk',
      type: input.type === 'REFUND' ? 'REFUND' : isSecDep ? 'DEPOSIT' : 'RECEIPT',
      category: isSecDep ? 'DEPOSIT_HELD' : 'ROOM_REVENUE',
      reference: res.reservationNumber,
      reservationId: res.id,
      amountVnd: input.amountVnd,
      originalAmount: input.amountVnd,
      originalCurrency: 'VND',
      exchangeRate: 1,
      paymentMethod: input.method === 'OTA_COLLECT' ? 'OTA_SETTLEMENT' : input.method,
      transactionDate: todayIso(),
      status: 'PAID',
      approvalState: 'APPROVED',
      notes: input.note ?? `${input.type} ${res.reservationNumber}`,
      createdBy: user?.fullName ?? 'Staff',
      createdAt: nowIso,
    };

    const updated: DemoDatabase = {
      ...db,
      reservations: db.reservations.map((r) => (r.id === resId ? updatedRes : r)),
      transactions: [tx, ...db.transactions],
      auditLogs: appendAudit(db, user, {
        companyId: res.companyId,
        propertyId: res.propertyId,
        entityType: 'RESERVATION',
        entityId: resId,
        action: input.type === 'REFUND' ? 'REFUND' : 'PAYMENT',
        summary: `Ghi nhận ${input.type} ${input.amountVnd.toLocaleString('vi-VN')} ₫ cho ${res.reservationNumber}`,
      }),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: 'Đã ghi nhận giao dịch thanh toán (mô phỏng).' };
  },

  addServiceCharge: (resId, serviceId, quantity, note) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const res = db.reservations.find((r) => r.id === resId);
    const svc = db.services.find((s) => s.id === serviceId);
    if (!res || !svc) return { ok: false, message: 'Không tìm thấy đặt phòng hoặc dịch vụ.' };
    if (quantity <= 0) return { ok: false, message: 'Số lượng phải lớn hơn 0.' };

    const nowIso = new Date().toISOString();
    const lineTotal = svc.sellingPriceVnd * quantity;
    const newLine: ReservationServiceLine = {
      id: `sl-${Date.now()}`,
      serviceId: svc.id,
      name: svc.name,
      category: svc.category,
      quantity,
      unitPriceVnd: svc.sellingPriceVnd,
      totalVnd: lineTotal,
      recordedAt: nowIso,
      note,
    };

    const nextLines = [...res.serviceLines, newLine];
    const nextServicesTotal = nextLines.filter((l) => !l.cancelled).reduce((s, l) => s + l.totalVnd, 0);
    const { totalAmountVnd, outstandingBalanceVnd } = calculateReservationTotals({
      roomSubtotalVnd: res.roomSubtotalVnd,
      extraGuestFeeVnd: res.extraGuestFeeVnd,
      discountVnd: res.discountVnd,
      taxVnd: res.taxVnd,
      serviceFeeVnd: res.serviceFeeVnd,
      servicesTotalVnd: nextServicesTotal,
      receivedAmountVnd: res.receivedAmountVnd,
    });

    const updatedRes: Reservation = {
      ...res,
      serviceLines: nextLines,
      servicesTotalVnd: nextServicesTotal,
      totalAmountVnd,
      outstandingBalanceVnd,
      paymentStatus: res.receivedAmountVnd >= totalAmountVnd ? 'PAID' : res.receivedAmountVnd > 0 ? 'PARTIALLY_PAID' : 'UNPAID',
      updatedAt: nowIso,
      timeline: [
        { id: `evt-${Date.now()}`, timestamp: nowIso, actorName: user?.fullName ?? 'Staff', type: 'SERVICE', description: `Thêm dịch vụ: ${svc.name} x${quantity}` },
        ...res.timeline,
      ],
    };

    const updated: DemoDatabase = {
      ...db,
      reservations: db.reservations.map((r) => (r.id === resId ? updatedRes : r)),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã thêm ${svc.name} x${quantity} vào folio.` };
  },

  performCheckIn: (resId, physicalRoomId) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const res = db.reservations.find((r) => r.id === resId);
    if (!res) return { ok: false, message: 'Không tìm thấy đặt phòng.' };

    const targetRoomId = physicalRoomId ?? res.physicalRoomId;
    if (!targetRoomId) return { ok: false, message: 'Vui lòng gán phòng vật lý trước khi nhận phòng.' };
    const room = db.physicalRooms.find((r) => r.id === targetRoomId);
    if (!room) return { ok: false, message: 'Không tìm thấy phòng vật lý.' };

    const readyCheck = canCheckInRoom(room);
    if (!readyCheck.allowed) {
      return {
        ok: false,
        message:
          readyCheck.reason === 'ROOM_NOT_CLEAN'
            ? `Phòng ${room.roomNumber} chưa sạch (${room.housekeepingStatus}). Vui lòng hoàn tất buồng phòng trước khi nhận phòng.`
            : readyCheck.reason === 'ROOM_OUT_OF_ORDER'
              ? `Phòng ${room.roomNumber} đang tạm khóa bảo trì.`
              : `Phòng ${room.roomNumber} đang có khách ở.`,
      };
    }

    const nowIso = new Date().toISOString();
    const updatedRes: Reservation = {
      ...res,
      physicalRoomId: room.id,
      status: 'CHECKED_IN',
      updatedAt: nowIso,
      timeline: [
        { id: `evt-${Date.now()}`, timestamp: nowIso, actorName: user?.fullName ?? 'Staff', type: 'CHECK_IN', description: `Nhận phòng ${room.roomNumber}` },
        ...res.timeline,
      ],
    };

    const updated: DemoDatabase = {
      ...db,
      reservations: db.reservations.map((r) => (r.id === resId ? updatedRes : r)),
      physicalRooms: db.physicalRooms.map((r) => (r.id === room.id ? { ...r, occupancyStatus: 'OCCUPIED' } : r)),
      auditLogs: appendAudit(db, user, {
        companyId: res.companyId,
        propertyId: res.propertyId,
        entityType: 'RESERVATION',
        entityId: resId,
        action: 'STATUS_CHANGE',
        summary: `Check-in ${res.reservationNumber} vào phòng ${room.roomNumber}`,
      }),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã nhận phòng ${room.roomNumber} thành công.` };
  },

  performCheckOut: (resId) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const res = db.reservations.find((r) => r.id === resId);
    if (!res) return { ok: false, message: 'Không tìm thấy đặt phòng.' };
    if (res.status !== 'CHECKED_IN') return { ok: false, message: 'Chỉ có thể trả phòng cho khách đang lưu trú.' };

    const nowIso = new Date().toISOString();
    const room = db.physicalRooms.find((r) => r.id === res.physicalRoomId);
    const updatedRes: Reservation = {
      ...res,
      status: 'CHECKED_OUT',
      updatedAt: nowIso,
      timeline: [
        { id: `evt-${Date.now()}`, timestamp: nowIso, actorName: user?.fullName ?? 'Staff', type: 'CHECK_OUT', description: `Trả phòng ${room?.roomNumber ?? ''}` },
        ...res.timeline,
      ],
    };

    // Auto-create ONE cleaning task, preventing duplicates for same checkout!
    let nextTasks = db.housekeepingTasks;
    if (room && !db.housekeepingTasks.some((t) => t.reservationId === resId && t.taskType === 'DEPARTURE_CLEANING')) {
      const hkStaff = db.employees.find((e) => e.roleCode === 'R11');
      nextTasks = [
        {
          id: `hk-co-${Date.now()}`,
          companyId: room.companyId,
          propertyId: room.propertyId,
          roomId: room.id,
          roomNumber: room.roomNumber,
          reservationId: resId,
          taskType: 'DEPARTURE_CLEANING',
          priority: 'HIGH',
          assignedToId: hkStaff?.id,
          assignedToName: hkStaff?.fullName ?? 'Bộ phận buồng phòng',
          status: 'PENDING',
          dueDate: todayIso(),
          checklist: [
            { id: 'c1', label: 'Thay ga giường & vỏ gối', done: false },
            { id: 'c2', label: 'Vệ sinh phòng tắm & bổ sung amenities', done: false },
            { id: 'c3', label: 'Kiểm tra minibar & cà phê ROAR', done: false },
            { id: 'c4', label: 'Hút bụi sàn & lau kính', done: false },
          ],
          notes: `Tự động tạo từ trả phòng ${res.reservationNumber}`,
        },
        ...db.housekeepingTasks,
      ];
    }

    const updated: DemoDatabase = {
      ...db,
      reservations: db.reservations.map((r) => (r.id === resId ? updatedRes : r)),
      physicalRooms: db.physicalRooms.map((r) =>
        r.id === room?.id ? { ...r, occupancyStatus: 'VACANT', housekeepingStatus: 'DIRTY' } : r
      ),
      housekeepingTasks: nextTasks,
      auditLogs: appendAudit(db, user, {
        companyId: res.companyId,
        propertyId: res.propertyId,
        entityType: 'RESERVATION',
        entityId: resId,
        action: 'STATUS_CHANGE',
        summary: `Check-out ${res.reservationNumber}, phòng ${room?.roomNumber ?? ''} chuyển sang Bẩn & tạo việc dọn phòng`,
      }),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã trả phòng ${room?.roomNumber ?? ''}. Phòng chuyển sang Bẩn và đã tạo công việc buồng phòng.` };
  },

  updateHousekeepingTask: (taskId, status, note) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const task = db.housekeepingTasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, message: 'Không tìm thấy công việc.' };

    if (status === 'APPROVED' && user && !hasPermission(user.roleCode, 'approve_inspection')) {
      return { ok: false, message: 'Chỉ Trưởng buồng phòng hoặc Quản lý mới được duyệt kiểm tra.' };
    }

    const nowIso = new Date().toISOString();
    const updatedTasks = db.housekeepingTasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            status,
            startedAt: status === 'IN_PROGRESS' ? t.startedAt ?? nowIso : t.startedAt,
            completedAt: status === 'COMPLETED' || status === 'INSPECTION' || status === 'APPROVED' ? nowIso : t.completedAt,
            inspectedBy: status === 'APPROVED' ? user?.fullName : t.inspectedBy,
            inspectionResult: status === 'APPROVED' ? ('PASSED' as const) : t.inspectionResult,
            notes: note ?? t.notes,
            checklist:
              status === 'APPROVED' || status === 'COMPLETED' || status === 'INSPECTION'
                ? t.checklist.map((c) => ({ ...c, done: true }))
                : t.checklist,
          }
        : t
    );

    const nextHkStatus =
      status === 'IN_PROGRESS' ? 'CLEANING' :
      status === 'COMPLETED' || status === 'INSPECTION' ? 'INSPECTION' :
      status === 'APPROVED' ? 'INSPECTED' :
      status === 'REOPENED' ? 'DIRTY' : undefined;

    const updated: DemoDatabase = {
      ...db,
      housekeepingTasks: updatedTasks,
      physicalRooms: nextHkStatus
        ? db.physicalRooms.map((r) => (r.id === task.roomId ? { ...r, housekeepingStatus: nextHkStatus } : r))
        : db.physicalRooms,
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã cập nhật trạng thái công việc phòng ${task.roomNumber}: ${status}` };
  },

  createHousekeepingTask: (input) => {
    const { db } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const room = db.physicalRooms.find((r) => r.id === input.roomId);
    if (!room) return { ok: false, message: 'Không tìm thấy phòng.' };
    const emp = db.employees.find((e) => e.id === input.assignedToId);
    const task: HousekeepingTask = {
      id: `hk-${Date.now()}`,
      companyId: room.companyId,
      propertyId: room.propertyId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      taskType: input.taskType,
      priority: input.priority,
      assignedToId: emp?.id,
      assignedToName: emp?.fullName ?? 'Chưa gán',
      status: emp ? 'ASSIGNED' : 'PENDING',
      dueDate: todayIso(),
      checklist: [
        { id: 'c1', label: 'Vệ sinh phòng & thay đồ vải', done: false },
        { id: 'c2', label: 'Kiểm tra thiết bị & minibar', done: false },
      ],
      notes: input.notes ?? '',
    };
    const updated: DemoDatabase = { ...db, housekeepingTasks: [task, ...db.housekeepingTasks] };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã tạo công việc buồng phòng cho phòng ${room.roomNumber}.` };
  },

  createMaintenanceTicket: (input) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const prop = db.properties.find((p) => p.id === input.propertyId);
    if (!prop) return { ok: false, message: 'Không tìm thấy cơ sở.' };

    const ticketId = `mt-${Date.now()}`;
    const ticketNumber = `MNT-${String(db.maintenanceTickets.length + 1).padStart(4, '0')}`;
    let blockId: string | undefined;
    const nextBlocks = [...db.inventoryBlocks];
    let nextRooms = db.physicalRooms;

    if (input.blockRoom && input.roomId && input.blockStartDate && input.blockEndDate) {
      const room = db.physicalRooms.find((r) => r.id === input.roomId);
      if (room) {
        const conflict = checkPhysicalRoomAvailability({
          room,
          arrivalDate: input.blockStartDate,
          departureDate: input.blockEndDate,
          reservations: db.reservations,
          blocks: db.inventoryBlocks,
          holds: db.holds,
        });
        if (!conflict.available) {
          return { ok: false, message: 'Cảnh báo xung đột: Phòng đã có đặt phòng trong thời gian muốn khóa bảo trì.' };
        }
        blockId = `blk-${Date.now()}`;
        nextBlocks.push({
          id: blockId,
          companyId: prop.companyId,
          propertyId: prop.id,
          roomId: room.id,
          startDate: input.blockStartDate,
          endDate: input.blockEndDate,
          reason: 'MAINTENANCE',
          maintenanceTicketId: ticketId,
          note: `Khóa bởi ${ticketNumber}`,
          active: true,
          createdAt: new Date().toISOString(),
        });
        nextRooms = db.physicalRooms.map((r) =>
          r.id === room.id ? { ...r, operationalStatus: 'OUT_OF_ORDER', activeMaintenanceTicketId: ticketId } : r
        );
      }
    }

    const ticket: MaintenanceTicket = {
      id: ticketId,
      ticketNumber,
      companyId: prop.companyId,
      propertyId: prop.id,
      roomId: input.roomId,
      areaName: input.areaName,
      category: input.category,
      priority: input.priority,
      description: input.description,
      assignedToName: 'Kỹ thuật viên (Demo)',
      estimatedCostVnd: input.estimatedCostVnd,
      actualCostVnd: 0,
      reportedAt: new Date().toISOString(),
      dueDate: input.blockEndDate ?? todayIso(),
      status: 'OPEN',
      inventoryBlockId: blockId,
      blockStartDate: input.blockStartDate,
      blockEndDate: input.blockEndDate,
    };

    const updated: DemoDatabase = {
      ...db,
      maintenanceTickets: [ticket, ...db.maintenanceTickets],
      inventoryBlocks: nextBlocks,
      physicalRooms: nextRooms,
      auditLogs: appendAudit(db, user, {
        companyId: prop.companyId,
        propertyId: prop.id,
        entityType: 'MAINTENANCE',
        entityId: ticketId,
        action: 'CREATE',
        summary: `Tạo phiếu bảo trì ${ticketNumber}`,
      }),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã tạo phiếu bảo trì ${ticketNumber}.` };
  },

  closeMaintenanceTicket: (ticketId, actualCostVnd) => {
    const { db } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const ticket = db.maintenanceTickets.find((t) => t.id === ticketId);
    if (!ticket) return { ok: false, message: 'Không tìm thấy phiếu bảo trì.' };

    const nextBlocks = db.inventoryBlocks.map((b) =>
      b.maintenanceTicketId === ticketId ? { ...b, active: false } : b
    );
    const stillBlocked = (roomId: string) => nextBlocks.some((b) => b.active && b.roomId === roomId);

    const updated: DemoDatabase = {
      ...db,
      maintenanceTickets: db.maintenanceTickets.map((t) =>
        t.id === ticketId ? { ...t, status: 'CLOSED', actualCostVnd: actualCostVnd ?? t.estimatedCostVnd, completedAt: new Date().toISOString() } : t
      ),
      inventoryBlocks: nextBlocks,
      physicalRooms: db.physicalRooms.map((r) =>
        r.id === ticket.roomId && !stillBlocked(r.id) ? { ...r, operationalStatus: 'ACTIVE', activeMaintenanceTicketId: undefined } : r
      ),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã đóng phiếu ${ticket.ticketNumber} và mở khóa phòng (nếu có).` };
  },

  createProperty: (input) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const id = `prop-${Date.now()}`;
    const code = `NTP-${String(db.properties.length + 1).padStart(2, '0')}`;
    const prop: Property = {
      id,
      organizationId: db.organizations[0].id,
      companyId: input.companyId,
      brandId: db.brands[0].id,
      code,
      name: input.name,
      localizedName: { vi: input.name, en: input.name, zh: input.name, ja: input.name },
      propertyType: input.propertyType,
      managementModel: input.managementModel ?? 'OWNER_OPERATED',
      ownerIds: input.ownerIds ?? [db.owners[0].id],
      address: input.address ?? input.city,
      city: input.city,
      district: input.district ?? 'Trung tâm',
      destination: input.city,
      country: 'VN',
      timezone: 'Asia/Ho_Chi_Minh',
      defaultCurrency: 'VND',
      phone: input.phone ?? '028 0000 0000',
      email: input.email ?? `${code.toLowerCase()}@ntrip-demo.vn`,
      contactPerson: input.contactPerson ?? (user?.fullName ?? 'Quản lý'),
      checkInTime: input.checkInTime ?? '14:00',
      checkOutTime: input.checkOutTime ?? '12:00',
      cancellationPolicy: input.cancellationPolicy ?? 'Miễn phí hủy trước 48h.',
      childPolicy: 'Miễn phí trẻ em dưới 6 tuổi.',
      petPolicy: 'Không hỗ trợ thú cưng.',
      paymentPolicy: 'Cọc 30%.',
      amenities: input.amenities ?? ['Wi-Fi', 'Air Conditioning'],
      description: input.description ?? '',
      operatingStatus: 'ACTIVE',
      ntripListingStatus: 'DRAFT',
      rating: 4.7,
    };
    const updated: DemoDatabase = {
      ...db,
      properties: [...db.properties, prop],
      auditLogs: appendAudit(db, user, {
        companyId: prop.companyId,
        propertyId: prop.id,
        entityType: 'PROPERTY',
        entityId: prop.id,
        action: 'CREATE',
        summary: `Tạo cơ sở mới ${prop.name}`,
      }),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, id, message: `Đã thêm cơ sở ${prop.name}.` };
  },

  toggleNTripPublish: (propertyId) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const prop = db.properties.find((p) => p.id === propertyId);
    if (!prop) return { ok: false, message: 'Không tìm thấy cơ sở.' };
    const nextStatus = prop.ntripListingStatus === 'PUBLISHED' ? 'PAUSED' : 'PUBLISHED';
    const updated: DemoDatabase = {
      ...db,
      properties: db.properties.map((p) => (p.id === propertyId ? { ...p, ntripListingStatus: nextStatus } : p)),
      auditLogs: appendAudit(db, user, {
        companyId: prop.companyId,
        propertyId: prop.id,
        entityType: 'PROPERTY',
        entityId: propertyId,
        action: 'PUBLISH',
        summary: `Cập nhật trạng thái NTrip Marketplace: ${nextStatus}`,
      }),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: nextStatus === 'PUBLISHED' ? 'Đã đăng lên NTrip Marketplace (Demo).' : 'Đã tạm dừng hiển thị trên NTrip.' };
  },

  createRoomType: (input) => {
    const { db } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const rt: RoomType = {
      ...input,
      id: `rt-${Date.now()}`,
      localizedName: { vi: input.name, en: input.name, zh: input.name, ja: input.name },
      amenities: ['Wi-Fi', 'Air Conditioning'],
      active: true,
    };
    const updated: DemoDatabase = { ...db, roomTypes: [...db.roomTypes, rt] };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, id: rt.id, message: `Đã tạo hạng phòng ${rt.name}.` };
  },

  bulkCreateRooms: ({ propertyId, roomTypeId, floor, startNumber, endNumber }) => {
    const { db } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const prop = db.properties.find((p) => p.id === propertyId);
    if (!prop) return { ok: false, message: 'Không tìm thấy cơ sở.' };
    const bldId = db.buildings.find((b) => b.propertyId === propertyId)?.id ?? `bld-${propertyId}`;
    const newRooms: PhysicalRoom[] = [];
    for (let n = startNumber; n <= endNumber; n++) {
      const roomNumber = String(n);
      if (db.physicalRooms.some((r) => r.propertyId === propertyId && r.roomNumber === roomNumber)) continue;
      newRooms.push({
        id: `rm-${propertyId}-${roomNumber}-${Date.now()}`,
        companyId: prop.companyId,
        propertyId,
        buildingId: bldId,
        buildingName: 'Khu chính (Main)',
        floor,
        roomTypeId,
        roomNumber,
        occupancyStatus: 'VACANT',
        housekeepingStatus: 'CLEAN',
        operationalStatus: 'ACTIVE',
        condition: 'EXCELLENT',
        notes: 'Tạo hàng loạt',
        active: true,
      });
    }
    const updated: DemoDatabase = { ...db, physicalRooms: [...db.physicalRooms, ...newRooms] };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã tạo ${newRooms.length} phòng vật lý mới.` };
  },

  addExpense: (input) => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const prop = db.properties.find((p) => p.id === input.propertyId);
    if (!prop) return { ok: false, message: 'Không tìm thấy cơ sở.' };

    const tx: FinancialTransaction = {
      id: `tx-exp-${Date.now()}`,
      organizationId: prop.organizationId,
      companyId: prop.companyId,
      propertyId: prop.id,
      department: 'Operations',
      type: 'EXPENSE',
      category: input.category,
      reference: `CHI-${String(db.transactions.length + 1).padStart(4, '0')}`,
      amountVnd: input.amountVnd,
      originalAmount: input.amountVnd,
      originalCurrency: 'VND',
      exchangeRate: 1,
      paymentMethod: 'BANK_TRANSFER',
      transactionDate: input.transactionDate,
      dueDate: input.status === 'PENDING' ? input.transactionDate : undefined,
      status: input.status,
      approvalState: input.status === 'PAID' ? 'APPROVED' : 'PENDING',
      notes: input.notes,
      createdBy: user?.fullName ?? 'Staff',
      createdAt: new Date().toISOString(),
    };
    const updated: DemoDatabase = { ...db, transactions: [tx, ...db.transactions] };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã tạo phiếu chi ${tx.reference}.` };
  },

  generateDueRecurringExpenses: () => {
    const { db, activeUserId } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const user = getActiveUser(db, activeUserId);
    const today = todayIso();
    const existingKeys = new Set(db.transactions.map((t) => t.occurrenceKey).filter(Boolean));
    const created: FinancialTransaction[] = [];

    for (const rec of db.recurringExpenses) {
      if (!rec.active) continue;
      const key = `${rec.id}:${rec.nextDueDate}`;
      if (existingKeys.has(key)) continue;
      const prop = db.properties.find((p) => p.id === rec.propertyId);
      if (!prop) continue;
      created.push({
        id: `tx-rec-${rec.id}-${Date.now()}-${created.length}`,
        organizationId: prop.organizationId,
        companyId: rec.companyId,
        propertyId: rec.propertyId,
        department: 'Finance',
        type: 'EXPENSE',
        category: rec.category,
        reference: `REC-${rec.id.toUpperCase()}-${rec.nextDueDate.slice(5, 7)}`,
        recurringScheduleId: rec.id,
        occurrenceKey: key,
        amountVnd: rec.amountVnd,
        originalAmount: rec.amountVnd,
        originalCurrency: 'VND',
        exchangeRate: 1,
        paymentMethod: 'BANK_TRANSFER',
        transactionDate: today,
        dueDate: rec.nextDueDate,
        status: 'PENDING',
        approvalState: 'PENDING',
        notes: `Chi phí định kỳ: ${rec.name}`,
        createdBy: user?.fullName ?? 'System',
        createdAt: new Date().toISOString(),
      });
    }

    const updated: DemoDatabase = { ...db, transactions: [...created, ...db.transactions] };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã sinh ${created.length} khoản chi định kỳ mới (bỏ qua khoản đã tạo).` };
  },

  createAgreement: (input) => {
    const { db } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const agr: ManagementAgreement = { ...input, id: `agr-${Date.now()}`, attachmentsCount: 0 };
    const updated: DemoDatabase = { ...db, managementAgreements: [agr, ...db.managementAgreements] };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: true, message: `Đã tạo hợp đồng ${agr.contractNumber}.` };
  },

  triggerSimulatedNTripBooking: (propertyId) => {
    const { db } = get();
    if (!db) return { ok: false, message: 'DB chưa sẵn sàng.' };
    const res = simulateInboundNTripBooking({ db, propertyId });
    const nowIso = new Date().toISOString();
    const syncLog = {
      id: `syn-${Date.now()}`,
      timestamp: nowIso,
      channel: 'NTRIP' as const,
      propertyId,
      externalRef: res.externalRef,
      operation: 'createReservation',
      requestId: `REQ-${Date.now().toString().slice(-5)}`,
      result: res.status,
      message: res.message,
      retryCount: 0,
    };

    const updated: DemoDatabase = {
      ...db,
      reservations: res.reservation ? [res.reservation, ...db.reservations] : db.reservations,
      syncLogs: [syncLog, ...db.syncLogs],
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
    return { ok: res.status === 'SUCCESS', message: res.message, id: res.reservation?.id };
  },

  markNotificationRead: (id) => {
    const { db } = get();
    if (!db) return;
    const updated: DemoDatabase = {
      ...db,
      notifications: db.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
  },

  markAllNotificationsRead: () => {
    const { db } = get();
    if (!db) return;
    const updated: DemoDatabase = {
      ...db,
      notifications: db.notifications.map((n) => ({ ...n, read: true })),
    };
    set({ db: updated });
    void saveDemoDatabase(updated);
  },

  upgradeSaasPlan: (planCode) => {
    const { db } = get();
    if (!db) return;
    const updated: DemoDatabase = { ...db, currentPlanCode: planCode };
    set({ db: updated });
    void saveDemoDatabase(updated);
    get().pushToast('success', `Đã chuyển đổi gói dịch vụ sang ${planCode} (mô phỏng).`);
  },
}));

export function getPermittedProperties(state: Pick<AppState, 'db' | 'activeUserId' | 'selectedCompanyId'>): Property[] {
  const { db, activeUserId, selectedCompanyId } = state;
  if (!db) return [];
  const user = getActiveUser(db, activeUserId);
  if (!user) return [];
  return db.properties.filter(
    (p) =>
      canAccessProperty(user, p) &&
      (selectedCompanyId === 'ALL' || p.companyId === selectedCompanyId)
  );
}
