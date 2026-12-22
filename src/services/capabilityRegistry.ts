import type { CapabilityRegistryEntry, CapabilityStatus } from '../types/mega';
import type { HospitalityServiceCode, ServiceOwnershipModel } from '../types/v14';

export interface BusinessTemplateSpec {
  id: string;
  code: string;
  nameVi: string;
  nameEn: string;
  capabilities: HospitalityServiceCode[];
  navGroups: string[];
}

export const ONBOARDING_BUSINESS_TEMPLATES: BusinessTemplateSpec[] = [
  { id: 'bt-01', code: 'HOTEL', nameVi: 'Khách sạn', nameEn: 'Hotel', capabilities: ['ACCOMMODATION', 'RESTAURANT', 'LAUNDRY', 'AIRPORT_TRANSFER'], navGroups: ['overview', 'accommodation', 'guest_services', 'finance'] },
  { id: 'bt-02', code: 'BOUTIQUE_HOTEL', nameVi: 'Khách sạn boutique', nameEn: 'Boutique Hotel', capabilities: ['ACCOMMODATION', 'COFFEE_SHOP', 'SPA_WELLNESS', 'LOCAL_TOUR'], navGroups: ['overview', 'accommodation', 'guest_services', 'fnb'] },
  { id: 'bt-03', code: 'RESORT', nameVi: 'Resort nghỉ dưỡng', nameEn: 'Resort', capabilities: ['ACCOMMODATION', 'RESTAURANT', 'SPA_WELLNESS', 'SPORTS', 'AIRPORT_TRANSFER', 'LOCAL_TOUR'], navGroups: ['overview', 'accommodation', 'guest_services', 'fnb', 'tours', 'finance'] },
  { id: 'bt-04', code: 'HOMESTAY', nameVi: 'Homestay', nameEn: 'Homestay', capabilities: ['ACCOMMODATION', 'MOTORBIKE_RENTAL', 'BICYCLE_RENTAL', 'LOCAL_TOUR'], navGroups: ['overview', 'accommodation', 'guest_services', 'mobility'] },
  { id: 'bt-05', code: 'VILLA', nameVi: 'Villa', nameEn: 'Villa', capabilities: ['ACCOMMODATION', 'TRAVEL_EQUIPMENT', 'SELF_DRIVE_CAR', 'RESTAURANT'], navGroups: ['overview', 'accommodation', 'equipment', 'mobility'] },
  { id: 'bt-06', code: 'HOSTEL', nameVi: 'Hostel', nameEn: 'Hostel', capabilities: ['ACCOMMODATION', 'MOTORBIKE_RENTAL', 'LOCAL_TOUR', 'COFFEE_SHOP'], navGroups: ['overview', 'accommodation', 'mobility', 'tours'] },
  { id: 'bt-07', code: 'SERVICED_APT', nameVi: 'Căn hộ dịch vụ', nameEn: 'Serviced Apartment', capabilities: ['ACCOMMODATION', 'LAUNDRY', 'AIRPORT_TRANSFER', 'MOTORBIKE_RENTAL'], navGroups: ['overview', 'accommodation', 'guest_services', 'finance'] },
  { id: 'bt-08', code: 'MOTORBIKE_RENTAL', nameVi: 'Cho thuê xe máy', nameEn: 'Motorcycle Rental', capabilities: ['MOTORBIKE_RENTAL', 'ELECTRIC_VEHICLE_RENTAL'], navGroups: ['overview', 'mobility', 'partners', 'finance'] },
  { id: 'bt-09', code: 'CAR_RENTAL', nameVi: 'Cho thuê ô tô', nameEn: 'Car Rental', capabilities: ['SELF_DRIVE_CAR', 'CHAUFFEUR_CAR'], navGroups: ['overview', 'mobility', 'partners', 'finance'] },
  { id: 'bt-10', code: 'TRANSPORT_CO', nameVi: 'Vận tải du lịch', nameEn: 'Transport Company', capabilities: ['AIRPORT_TRANSFER', 'LOCAL_TRANSPORT', 'CHAUFFEUR_CAR'], navGroups: ['overview', 'mobility', 'tours', 'finance'] },
  { id: 'bt-11', code: 'TOUR_OPERATOR', nameVi: 'Điều hành tour', nameEn: 'Tour Operator', capabilities: ['LOCAL_TOUR', 'ATTRACTION_TICKET', 'LOCAL_TRANSPORT'], navGroups: ['overview', 'tours', 'partners', 'finance'] },
  { id: 'bt-12', code: 'TRAVEL_AGENCY', nameVi: 'Đại lý du lịch', nameEn: 'Travel Agency', capabilities: ['LOCAL_TOUR', 'ATTRACTION_TICKET', 'ACCOMMODATION', 'AIRPORT_TRANSFER'], navGroups: ['overview', 'tours', 'partners', 'crm', 'finance'] },
  { id: 'bt-13', code: 'RESTAURANT', nameVi: 'Nhà hàng', nameEn: 'Restaurant', capabilities: ['RESTAURANT'], navGroups: ['overview', 'fnb', 'inventory', 'finance'] },
  { id: 'bt-14', code: 'COFFEE_SHOP', nameVi: 'Quán cà phê', nameEn: 'Coffee Shop', capabilities: ['COFFEE_SHOP'], navGroups: ['overview', 'fnb', 'inventory', 'finance'] },
  { id: 'bt-15', code: 'SPA_WELLNESS', nameVi: 'Spa & Chăm sóc', nameEn: 'Spa & Wellness', capabilities: ['SPA_WELLNESS'], navGroups: ['overview', 'guest_services', 'crm', 'finance'] },
  { id: 'bt-16', code: 'SPORTS_CENTER', nameVi: 'Trung tâm thể thao', nameEn: 'Sports Center', capabilities: ['SPORTS', 'TRAVEL_EQUIPMENT'], navGroups: ['overview', 'tours', 'equipment', 'finance'] },
  { id: 'bt-17', code: 'WORKSHOP_PROVIDER', nameVi: 'Đơn vị Workshop', nameEn: 'Workshop Provider', capabilities: ['WORKSHOP'], navGroups: ['overview', 'tours', 'crm', 'finance'] },
  { id: 'bt-18', code: 'LOCAL_ATTRACTION', nameVi: 'Điểm tham quan', nameEn: 'Local Attraction', capabilities: ['ATTRACTION_TICKET'], navGroups: ['overview', 'tours', 'partners', 'finance'] },
  { id: 'bt-19', code: 'EQUIPMENT_RENTAL', nameVi: 'Cho thuê thiết bị', nameEn: 'Equipment Rental', capabilities: ['TRAVEL_EQUIPMENT'], navGroups: ['overview', 'equipment', 'finance'] },
  { id: 'bt-20', code: 'HOSPITALITY_GROUP', nameVi: 'Tập đoàn đa dịch vụ', nameEn: 'Multi-business Hospitality Group', capabilities: ['ACCOMMODATION', 'MOTORBIKE_RENTAL', 'BICYCLE_RENTAL', 'ELECTRIC_VEHICLE_RENTAL', 'SELF_DRIVE_CAR', 'CHAUFFEUR_CAR', 'AIRPORT_TRANSFER', 'LOCAL_TRANSPORT', 'LOCAL_TOUR', 'RESTAURANT', 'COFFEE_SHOP', 'MINIBAR', 'LAUNDRY', 'SPA_WELLNESS', 'ATTRACTION_TICKET', 'WORKSHOP', 'SPORTS', 'TRAVEL_EQUIPMENT'], navGroups: ['overview', 'accommodation', 'guest_services', 'mobility', 'equipment', 'tours', 'fnb', 'inventory', 'partners', 'crm', 'finance', 'organization', 'channels', 'system'] },
];

export function resolveCombinedTemplateCapabilities(templateCodes: string[]): {
  capabilities: HospitalityServiceCode[];
  navGroups: string[];
} {
  const capSet = new Set<HospitalityServiceCode>();
  const navSet = new Set<string>(['overview', 'system']);
  for (const code of templateCodes) {
    const tpl = ONBOARDING_BUSINESS_TEMPLATES.find((t) => t.code === code);
    if (!tpl) continue;
    tpl.capabilities.forEach((c) => capSet.add(c));
    tpl.navGroups.forEach((g) => navSet.add(g));
  }
  return { capabilities: Array.from(capSet), navGroups: Array.from(navSet) };
}

export function isCapabilityAvailableForBooking(
  entries: CapabilityRegistryEntry[],
  propertyId: string,
  serviceCode: HospitalityServiceCode,
): boolean {
  const entry = entries.find((e) => e.propertyId === propertyId && e.serviceCode === serviceCode);
  if (!entry) return false;
  return entry.status === 'ENABLED' || entry.status === 'TRIAL';
}

export function updateCapabilityStatus(
  entries: CapabilityRegistryEntry[],
  propertyId: string,
  serviceCode: HospitalityServiceCode,
  status: CapabilityStatus,
  ownershipModel?: ServiceOwnershipModel,
): CapabilityRegistryEntry[] {
  const now = new Date().toISOString();
  return entries.map((e) =>
    e.propertyId === propertyId && e.serviceCode === serviceCode
      ? { ...e, status, ownershipModel: ownershipModel ?? e.ownershipModel, updatedAt: now }
      : e,
  );
}
