import type { SupportedLocale } from '../config/app';
import type { BookingMethodCode, SharedResourceType } from '../types/v13';

export interface BookingMethodStrategy {
  code: BookingMethodCode;
  label: Record<SupportedLocale, string>;
  actionLabel: Record<SupportedLocale, string>;
  requiredInputs: string[];
  requiresDuration: boolean;
  requiresTimeSlot: boolean;
  requiresSeatCount: boolean;
  requiresTable: boolean;
  requiresStaffOrResource: boolean;
  defaultResourceTypes: SharedResourceType[];
  defaultConfirmation: 'INSTANT' | 'SUPPLIER_ACCEPT' | 'MANUAL';
  cancellationSummary: string;
  validate: (input: {
    startDate?: string;
    endDate?: string;
    startTime?: string;
    durationMinutes?: number;
    quantity?: number;
    participants?: number;
    tableId?: string;
    resourceId?: string;
    staffId?: string;
  }) => { valid: boolean; error?: string };
  calculateSubtotal: (unitPriceVnd: number, quantity: number, multiplier?: number) => number;
}

export const BOOKING_METHOD_REGISTRY: Record<BookingMethodCode, BookingMethodStrategy> = {
  BM01_NIGHT_BASED: {
    code: 'BM01_NIGHT_BASED',
    label: { vi: 'Theo đêm', en: 'Night-based', zh: '按晚预订', ja: '宿泊（泊数）' },
    actionLabel: { vi: 'Đặt phòng', en: 'Book room', zh: '预订房间', ja: '部屋を予約' },
    requiredInputs: ['startDate', 'endDate', 'participants'],
    requiresDuration: false,
    requiresTimeSlot: false,
    requiresSeatCount: false,
    requiresTable: false,
    requiresStaffOrResource: true,
    defaultResourceTypes: ['ROOM'],
    defaultConfirmation: 'INSTANT',
    cancellationSummary: 'Miễn phí hủy trước 48 giờ nhận phòng.',
    validate: (i) =>
      i.startDate && i.endDate && i.endDate > i.startDate
        ? { valid: true }
        : { valid: false, error: 'Ngày trả phòng phải sau ngày nhận phòng.' },
    calculateSubtotal: (price, qty, nights = 1) => Math.round(price * Math.max(1, qty) * Math.max(1, nights)),
  },
  BM02_DURATION_BASED: {
    code: 'BM02_DURATION_BASED',
    label: { vi: 'Theo thời lượng', en: 'Duration-based', zh: '按时长预订', ja: '時間制' },
    actionLabel: { vi: 'Đặt theo giờ', en: 'Book duration', zh: '按时预订', ja: '時間予約' },
    requiredInputs: ['startDate', 'startTime', 'durationMinutes'],
    requiresDuration: true,
    requiresTimeSlot: true,
    requiresSeatCount: false,
    requiresTable: false,
    requiresStaffOrResource: true,
    defaultResourceTypes: ['VEHICLE', 'EQUIPMENT', 'ROOM'],
    defaultConfirmation: 'SUPPLIER_ACCEPT',
    cancellationSummary: 'Miễn phí hủy trước 24 giờ bắt đầu.',
    validate: (i) =>
      i.startDate && (i.durationMinutes ?? 0) > 0
        ? { valid: true }
        : { valid: false, error: 'Vui lòng chọn thời lượng sử dụng hợp lệ.' },
    calculateSubtotal: (price, qty, hours = 1) => Math.round(price * Math.max(1, qty) * Math.max(1, hours)),
  },
  BM03_TIME_SLOT: {
    code: 'BM03_TIME_SLOT',
    label: { vi: 'Theo khung giờ', en: 'Time slot', zh: '按时段', ja: '時間枠予約' },
    actionLabel: { vi: 'Chọn khung giờ', en: 'Select slot', zh: '选择时段', ja: '時間を選択' },
    requiredInputs: ['startDate', 'startTime'],
    requiresDuration: true,
    requiresTimeSlot: true,
    requiresSeatCount: false,
    requiresTable: false,
    requiresStaffOrResource: true,
    defaultResourceTypes: ['TREATMENT_ROOM', 'SPA_BED'],
    defaultConfirmation: 'SUPPLIER_ACCEPT',
    cancellationSummary: 'Đổi hoặc hủy miễn phí trước 12 giờ.',
    validate: (i) =>
      i.startDate && i.startTime
        ? { valid: true }
        : { valid: false, error: 'Vui lòng chọn ngày và khung giờ.' },
    calculateSubtotal: (price, qty) => Math.round(price * Math.max(1, qty)),
  },
  BM04_SEAT_BASED: {
    code: 'BM04_SEAT_BASED',
    label: { vi: 'Theo chỗ ngồi / suất', en: 'Seat-based', zh: '按名额', ja: '定員・座席制' },
    actionLabel: { vi: 'Đăng ký lớp / tour', en: 'Reserve seats', zh: '报名参加', ja: '参加を申し込む' },
    requiredInputs: ['startDate', 'participants'],
    requiresDuration: false,
    requiresTimeSlot: true,
    requiresSeatCount: true,
    requiresTable: false,
    requiresStaffOrResource: true,
    defaultResourceTypes: ['CLASSROOM', 'INSTRUCTOR'],
    defaultConfirmation: 'SUPPLIER_ACCEPT',
    cancellationSummary: 'Hoàn tiền theo chính sách trước 24 giờ.',
    validate: (i) =>
      (i.participants ?? 0) >= 1
        ? { valid: true }
        : { valid: false, error: 'Số lượng người tham gia phải lớn hơn 0.' },
    calculateSubtotal: (price, _qty, participants = 1) => Math.round(price * Math.max(1, participants)),
  },
  BM05_TABLE_BASED: {
    code: 'BM05_TABLE_BASED',
    label: { vi: 'Theo bàn', en: 'Table reservation', zh: '预订餐桌', ja: '席予約' },
    actionLabel: { vi: 'Đặt bàn', en: 'Reserve table', zh: '预订座位', ja: '席を予約' },
    requiredInputs: ['startDate', 'startTime', 'participants'],
    requiresDuration: false,
    requiresTimeSlot: true,
    requiresSeatCount: true,
    requiresTable: true,
    requiresStaffOrResource: false,
    defaultResourceTypes: ['TABLE'],
    defaultConfirmation: 'INSTANT',
    cancellationSummary: 'Giữ bàn tối đa 15 phút sau giờ hẹn.',
    validate: (i) =>
      i.startDate && i.startTime && (i.participants ?? 0) >= 1
        ? { valid: true }
        : { valid: false, error: 'Vui lòng chọn ngày, giờ và số khách.' },
    calculateSubtotal: (price, qty) => Math.round(price * Math.max(0, qty)),
  },
  BM06_TICKET_BASED: {
    code: 'BM06_TICKET_BASED',
    label: { vi: 'Theo vé', en: 'Ticket-based', zh: '按门票', ja: 'チケット制' },
    actionLabel: { vi: 'Mua vé', en: 'Buy ticket', zh: '购票', ja: 'チケット購入' },
    requiredInputs: ['startDate', 'quantity'],
    requiresDuration: false,
    requiresTimeSlot: false,
    requiresSeatCount: true,
    requiresTable: false,
    requiresStaffOrResource: false,
    defaultResourceTypes: [],
    defaultConfirmation: 'INSTANT',
    cancellationSummary: 'Vé QR demo chỉ dùng một lần theo ngày hiệu lực.',
    validate: (i) =>
      (i.quantity ?? 0) >= 1
        ? { valid: true }
        : { valid: false, error: 'Số lượng vé phải ít nhất là 1.' },
    calculateSubtotal: (price, qty) => Math.round(price * Math.max(1, qty)),
  },
  BM07_QUANTITY_BASED: {
    code: 'BM07_QUANTITY_BASED',
    label: { vi: 'Theo số lượng sản phẩm', en: 'Quantity-based', zh: '按数量选购', ja: '数量指定購入' },
    actionLabel: { vi: 'Chọn món / Mua ngay', en: 'Add item', zh: '加入购买', ja: '注文に追加' },
    requiredInputs: ['quantity'],
    requiresDuration: false,
    requiresTimeSlot: false,
    requiresSeatCount: false,
    requiresTable: false,
    requiresStaffOrResource: false,
    defaultResourceTypes: [],
    defaultConfirmation: 'INSTANT',
    cancellationSummary: 'Không hoàn hủy sau khi quầy đã bắt đầu chuẩn bị.',
    validate: (i) =>
      (i.quantity ?? 0) >= 1
        ? { valid: true }
        : { valid: false, error: 'Số lượng đặt phải từ 1 trở lên.' },
    calculateSubtotal: (price, qty) => Math.round(price * Math.max(1, qty)),
  },
  BM08_RESOURCE_BASED: {
    code: 'BM08_RESOURCE_BASED',
    label: { vi: 'Theo tài nguyên / sân', en: 'Resource-based', zh: '按场地资源', ja: '施設・コート予約' },
    actionLabel: { vi: 'Đặt sân / tài nguyên', en: 'Book resource', zh: '预订场地', ja: 'コートを予約' },
    requiredInputs: ['startDate', 'startTime', 'durationMinutes', 'resourceId'],
    requiresDuration: true,
    requiresTimeSlot: true,
    requiresSeatCount: false,
    requiresTable: false,
    requiresStaffOrResource: true,
    defaultResourceTypes: ['COURT', 'EQUIPMENT', 'EVENT_SPACE'],
    defaultConfirmation: 'INSTANT',
    cancellationSummary: 'Hủy miễn phí trước 6 giờ.',
    validate: (i) =>
      i.startDate && i.startTime && i.resourceId
        ? { valid: true }
        : { valid: false, error: 'Vui lòng chọn sân / tài nguyên và khung giờ.' },
    calculateSubtotal: (price, qty, slots = 1) => Math.round(price * Math.max(1, qty) * Math.max(1, slots)),
  },
  BM09_APPOINTMENT_BASED: {
    code: 'BM09_APPOINTMENT_BASED',
    label: { vi: 'Theo lịch hẹn chuyên viên', en: 'Appointment-based', zh: '预约专员', ja: '指名・予約制' },
    actionLabel: { vi: 'Đặt lịch chuyên viên', en: 'Book appointment', zh: '预约服务', ja: '予約する' },
    requiredInputs: ['startDate', 'startTime'],
    requiresDuration: true,
    requiresTimeSlot: true,
    requiresSeatCount: false,
    requiresTable: false,
    requiresStaffOrResource: true,
    defaultResourceTypes: ['STAFF', 'TREATMENT_ROOM'],
    defaultConfirmation: 'SUPPLIER_ACCEPT',
    cancellationSummary: 'Đổi lịch miễn phí trước 4 giờ.',
    validate: (i) =>
      i.startDate && i.startTime
        ? { valid: true }
        : { valid: false, error: 'Vui lòng chọn ngày và giờ hẹn.' },
    calculateSubtotal: (price, qty) => Math.round(price * Math.max(1, qty)),
  },
  BM10_MULTI_SESSION: {
    code: 'BM10_MULTI_SESSION',
    label: { vi: 'Gói nhiều buổi', en: 'Multi-session pack', zh: '多次套餐', ja: '回数券・コース' },
    actionLabel: { vi: 'Mua gói nhiều buổi', en: 'Buy package', zh: '购买套餐', ja: 'コースを購入' },
    requiredInputs: ['quantity'],
    requiresDuration: false,
    requiresTimeSlot: false,
    requiresSeatCount: false,
    requiresTable: false,
    requiresStaffOrResource: false,
    defaultResourceTypes: ['CLASSROOM', 'INSTRUCTOR', 'SPA_BED'],
    defaultConfirmation: 'INSTANT',
    cancellationSummary: 'Số buổi còn lại bảo lưu theo hạn sử dụng của gói.',
    validate: (i) =>
      (i.quantity ?? 0) >= 1
        ? { valid: true }
        : { valid: false, error: 'Vui lòng chọn ít nhất 1 gói.' },
    calculateSubtotal: (price, qty) => Math.round(price * Math.max(1, qty)),
  },
  BM11_PACKAGE_BASED: {
    code: 'BM11_PACKAGE_BASED',
    label: { vi: 'Gói combo dịch vụ', en: 'Combo package', zh: '组合套餐', ja: 'パッケージ' },
    actionLabel: { vi: 'Thêm vào chuyến đi', en: 'Book combo', zh: '预订组合', ja: 'セットで予約' },
    requiredInputs: ['startDate', 'participants'],
    requiresDuration: false,
    requiresTimeSlot: false,
    requiresSeatCount: true,
    requiresTable: false,
    requiresStaffOrResource: false,
    defaultResourceTypes: ['ROOM', 'TABLE', 'CLASSROOM'],
    defaultConfirmation: 'SUPPLIER_ACCEPT',
    cancellationSummary: 'Áp dụng điều khoản hủy riêng theo từng hạng mục.',
    validate: (i) =>
      i.startDate && (i.participants ?? 0) >= 1
        ? { valid: true }
        : { valid: false, error: 'Vui lòng chọn ngày bắt đầu và số khách.' },
    calculateSubtotal: (price, _qty, participants = 1) => Math.round(price * Math.max(1, participants)),
  },
  BM12_REQUEST_QUOTE: {
    code: 'BM12_REQUEST_QUOTE',
    label: { vi: 'Yêu cầu báo giá', en: 'Request quote', zh: '询价定制', ja: '見積依頼' },
    actionLabel: { vi: 'Nhận báo giá', en: 'Request quote', zh: '获取报价', ja: '見積を依頼' },
    requiredInputs: ['startDate', 'participants'],
    requiresDuration: false,
    requiresTimeSlot: false,
    requiresSeatCount: true,
    requiresTable: false,
    requiresStaffOrResource: false,
    defaultResourceTypes: ['EVENT_SPACE'],
    defaultConfirmation: 'MANUAL',
    cancellationSummary: 'Theo thỏa thuận hợp đồng / báo giá đã phê duyệt.',
    validate: (i) =>
      (i.participants ?? 0) >= 1
        ? { valid: true }
        : { valid: false, error: 'Vui lòng nhập số lượng khách dự kiến.' },
    calculateSubtotal: (price, qty) => Math.round(price * Math.max(1, qty)),
  },
};

export function getBookingMethodStrategy(code: BookingMethodCode): BookingMethodStrategy {
  return BOOKING_METHOD_REGISTRY[code];
}
