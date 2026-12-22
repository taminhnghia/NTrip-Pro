import type { MultiServiceVenue } from '../types/multiService';
import type { IndustryTemplateCode32 } from '../types/release02';

export interface IndustryLayoutProfile16 {
  key: string;
  labelVi: string;
  labelEn: string;
  accentClass: string;
  primaryCtaVi: string;
  primaryCtaEn: string;
  templateCodes: IndustryTemplateCode32[];
  highlights: string[];
}

export const INDUSTRY_LAYOUT_PROFILES_16: IndustryLayoutProfile16[] = [
  { key: 'COFFEE_BAKERY', labelVi: 'Cà phê & Bánh', labelEn: 'Coffee & Bakery', accentClass: 'bg-amber-700', primaryCtaVi: 'Đặt đồ uống / Giữ bàn', primaryCtaEn: 'Order Drink / Table', templateCodes: ['COFFEE_SHOPS', 'BAKERIES'], highlights: ['Dine-in or takeaway', 'Size / ice / sweetness / toppings', 'Scheduled pickup'] },
  { key: 'RESTAURANT', labelVi: 'Nhà hàng & Ẩm thực', labelEn: 'Restaurants & Bars', accentClass: 'bg-rose-800', primaryCtaVi: 'Đặt bàn & Thực đơn', primaryCtaEn: 'Reserve Table & Menu', templateCodes: ['RESTAURANTS', 'BARS_LOUNGES'], highlights: ['Indoor / outdoor / VIP zones', 'Table-only or preorder-only', 'Split bills & KDS link'] },
  { key: 'SPA_WELLNESS', labelVi: 'Spa & Trị liệu', labelEn: 'Spa & Wellness', accentClass: 'bg-teal-700', primaryCtaVi: 'Đặt liệu trình', primaryCtaEn: 'Book Treatment', templateCodes: ['SPA_WELLNESS', 'BEAUTY_CENTERS'], highlights: ['Sequential or parallel scheduling', 'Preferred specialist & room', 'Shortest vs lowest price'] },
  { key: 'HAIR_NAIL', labelVi: 'Tóc & Nail', labelEn: 'Hair & Nail', accentClass: 'bg-pink-700', primaryCtaVi: 'Chọn thợ & Đặt lịch', primaryCtaEn: 'Pick Stylist & Book', templateCodes: ['HAIR_SALONS', 'NAIL_SALONS'], highlights: ['Stylist preference', 'Add-on care packages', 'Combo nail + hair wash'] },
  { key: 'HOTEL_RESORT', labelVi: 'Khách sạn & Resort', labelEn: 'Hotels & Resorts', accentClass: 'bg-[#10233F]', primaryCtaVi: 'Đặt phòng & Dịch vụ', primaryCtaEn: 'Book Room & Services', templateCodes: ['HOTELS', 'RESORTS', 'SERVICED_ACCOMMODATION'], highlights: ['Rooms + spa + dining + transfer', 'Early check-in / late check-out', 'PII-safe room QR boundary'] },
  { key: 'HOMESTAY', labelVi: 'Homestay & Villa', labelEn: 'Homestays & Villas', accentClass: 'bg-emerald-700', primaryCtaVi: 'Đặt lưu trú', primaryCtaEn: 'Book Stay', templateCodes: ['HOMESTAYS'], highlights: ['Stay + local kitchen + motorbike', 'Group booking support', 'Flexible house rules'] },
  { key: 'VEHICLE_RENTAL', labelVi: 'Thuê xe', labelEn: 'Vehicle Rental', accentClass: 'bg-blue-700', primaryCtaVi: 'Thuê xe & Cọc hoàn lại', primaryCtaEn: 'Rent Vehicle', templateCodes: ['VEHICLE_RENTAL'], highlights: ['Hourly / calendar-day / 24h / multi-day', 'Refundable security deposit', 'Handover inspection'] },
  { key: 'EQUIPMENT_RENTAL', labelVi: 'Thuê thiết bị', labelEn: 'Equipment Rental', accentClass: 'bg-slate-700', primaryCtaVi: 'Thuê bộ thiết bị', primaryCtaEn: 'Rent Gear Kit', templateCodes: ['EQUIPMENT_RENTAL'], highlights: ['Accessories bundle', 'Damage settlement', 'Turnaround buffer'] },
  { key: 'CAMPING_GLAMPING', labelVi: 'Cắm trại & Glamping', labelEn: 'Camping & Glamping', accentClass: 'bg-lime-800', primaryCtaVi: 'Đặt lều & Gear', primaryCtaEn: 'Book Tent & Gear', templateCodes: ['CAMPING_GLAMPING'], highlights: ['Tent + BBQ + gear kits', 'Group campfire add-ons', 'Weather advisory notes'] },
  { key: 'TOURS_TRAVEL', labelVi: 'Tour & Vé tham quan', labelEn: 'Tours & Ticketing', accentClass: 'bg-sky-700', primaryCtaVi: 'Giữ chỗ khởi hành', primaryCtaEn: 'Reserve Departure', templateCodes: ['TOUR_OPERATORS', 'TRAVEL_AGENCIES', 'ATTRACTION_TICKETING'], highlights: ['Departure seat guards', 'Single-use DEMO QR ticket', 'Multi-venue itinerary'] },
  { key: 'WORKSHOPS', labelVi: 'Workshop & Học tập', labelEn: 'Workshops', accentClass: 'bg-orange-700', primaryCtaVi: 'Đăng ký buổi học', primaryCtaEn: 'Join Workshop', templateCodes: ['WORKSHOPS', 'AGRICULTURAL_EXPERIENCES'], highlights: ['Session seats & materials', 'Group bookings', 'Refund cutoff rules'] },
  { key: 'SPORTS', labelVi: 'Thể thao & Fitness', labelEn: 'Sports & Fitness', accentClass: 'bg-indigo-700', primaryCtaVi: 'Đặt sân / Lớp', primaryCtaEn: 'Book Court / Class', templateCodes: ['SPORTS_CENTERS', 'FITNESS_YOGA'], highlights: ['Peak/off-peak slot pricing', 'Gear rental add-on', 'Recovery sauna link'] },
  { key: 'PHOTOGRAPHY', labelVi: 'Studio chụp ảnh', labelEn: 'Photography Studios', accentClass: 'bg-zinc-800', primaryCtaVi: 'Đặt set & Makeup', primaryCtaEn: 'Book Studio Set', templateCodes: ['PHOTOGRAPHY_STUDIOS', 'COWORKING', 'MEETING_ROOMS'], highlights: ['Room + lighting + makeup', 'Overtime hourly rates', 'Wardrobe add-ons'] },
  { key: 'ENTERTAINMENT', labelVi: 'Giải trí & Karaoke', labelEn: 'Entertainment & Karaoke', accentClass: 'bg-purple-700', primaryCtaVi: 'Đặt phòng VIP', primaryCtaEn: 'Reserve VIP Room', templateCodes: ['ENTERTAINMENT_CENTERS', 'KARAOKE'], highlights: ['Hourly room blocks', 'Drink tower combos', 'Night hours support'] },
  { key: 'EVENTS', labelVi: 'Sự kiện & Hội nghị', labelEn: 'Event Venues', accentClass: 'bg-red-800', primaryCtaVi: 'Yêu cầu tổ chức', primaryCtaEn: 'Plan Event', templateCodes: ['EVENT_VENUES'], highlights: ['Banquet + decor + catering', 'High deposit + collateral', 'Multi-day setup'] },
  { key: 'LOCAL_RETAIL', labelVi: 'Bán lẻ địa phương', labelEn: 'Local Retail', accentClass: 'bg-cyan-800', primaryCtaVi: 'Mua sản phẩm', primaryCtaEn: 'Shop Products', templateCodes: ['LOCAL_RETAIL', 'LOCAL_PERSONAL_SERVICES', 'PET_CARE', 'MULTI_SERVICE_LIFESTYLE'], highlights: ['Direct pickup or delivery', 'Gift vouchers', 'Cross-sell add-ons'] },
];

export function resolveStorefrontLayoutProfile(venue: MultiServiceVenue): IndustryLayoutProfile16 {
  const firstCode = venue.activeTemplates[0] ?? 'SPA_WELLNESS';
  const normalized = firstCode === 'HOTEL' ? 'HOTELS' : firstCode === 'RESTAURANT' ? 'RESTAURANTS' : firstCode === 'COFFEE_SHOP' ? 'COFFEE_SHOPS' : firstCode;
  return (
    INDUSTRY_LAYOUT_PROFILES_16.find((p) => p.templateCodes.some((tc) => tc.startsWith(normalized.slice(0, 5)))) ??
    INDUSTRY_LAYOUT_PROFILES_16[2]
  );
}

/**
 * Mobility & Equipment rental rate calculator supporting 4 pricing modes.
 */
export function calculateMobilityRentalQuote(params: {
  baseHourlyVnd: number;
  baseDailyVnd: number;
  mode: 'HOURLY' | 'CALENDAR_DAY' | 'TWENTY_FOUR_HOUR' | 'MULTI_DAY';
  startIso: string;
  endIso: string;
  quantity: number;
  accessoriesTotalVnd?: number;
  withDriver?: boolean;
  driverDailyRateVnd?: number;
  unitSecurityDepositVnd: number;
}): { ok: boolean; rentalSubtotalVnd: number; securityDepositVnd: number; billableUnits: number; error?: string } {
  const startMs = Date.parse(params.startIso);
  const endMs = Date.parse(params.endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { ok: false, rentalSubtotalVnd: 0, securityDepositVnd: 0, billableUnits: 0, error: 'Invalid rental window.' };
  }
  if (!Number.isFinite(params.quantity) || params.quantity <= 0) {
    return { ok: false, rentalSubtotalVnd: 0, securityDepositVnd: 0, billableUnits: 0, error: 'Quantity must be positive.' };
  }
  const hours = Math.max(1, Math.ceil((endMs - startMs) / 3600000));
  let billableUnits = 1;
  let unitPrice = 0;

  if (params.mode === 'HOURLY') {
    billableUnits = hours;
    unitPrice = params.baseHourlyVnd * billableUnits;
  } else if (params.mode === 'CALENDAR_DAY') {
    const startDay = Math.floor(startMs / 86400000);
    const endDay = Math.floor(endMs / 86400000);
    billableUnits = Math.max(1, endDay - startDay + 1);
    unitPrice = params.baseDailyVnd * billableUnits;
  } else if (params.mode === 'TWENTY_FOUR_HOUR') {
    billableUnits = Math.max(1, Math.ceil(hours / 24));
    unitPrice = params.baseDailyVnd * billableUnits;
  } else {
    billableUnits = Math.max(1, Math.ceil(hours / 24));
    const discountMult = billableUnits >= 7 ? 0.85 : billableUnits >= 3 ? 0.92 : 1;
    unitPrice = Math.round(params.baseDailyVnd * billableUnits * discountMult);
  }

  const driverFee = params.withDriver ? Math.max(1, Math.ceil(hours / 24)) * (params.driverDailyRateVnd ?? 350000) : 0;
  const rentalSubtotalVnd = Math.round((unitPrice + (params.accessoriesTotalVnd ?? 0) + driverFee) * params.quantity);
  const securityDepositVnd = Math.round(params.unitSecurityDepositVnd * params.quantity);
  return { ok: true, rentalSubtotalVnd, securityDepositVnd, billableUnits };
}

/**
 * Verifies a Room QR path exposes ZERO guest PII (names, phones, emails, folio totals).
 */
export function isRoomQrPathPiiSafe(path: string): boolean {
  const forbidden = ['phone=', 'email=', 'name=', 'guest=', 'folio=', 'passport=', 'cccd=', 'token='];
  const lower = path.toLowerCase();
  return !forbidden.some((f) => lower.includes(f));
}
