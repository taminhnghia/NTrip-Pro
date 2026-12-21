import type { RoleCode } from '../types/domain';

export type PermissionAction =
  | 'view_dashboard'
  | 'view_operations'
  | 'view_calendar'
  | 'view_reservations'
  | 'create_reservation'
  | 'edit_reservation'
  | 'cancel_reservation'
  | 'check_in_out'
  | 'view_front_desk'
  | 'view_properties'
  | 'manage_properties'
  | 'manage_rooms'
  | 'view_housekeeping'
  | 'manage_housekeeping'
  | 'approve_inspection'
  | 'view_maintenance'
  | 'manage_maintenance'
  | 'view_pricing'
  | 'manage_prices'
  | 'view_channels'
  | 'manage_integrations'
  | 'view_guests'
  | 'view_guest_pii'
  | 'view_services'
  | 'add_service_charge'
  | 'view_finance'
  | 'manage_finance'
  | 'record_payment'
  | 'refund'
  | 'view_owners'
  | 'manage_contracts'
  | 'view_staff'
  | 'manage_employees'
  | 'manage_role_permissions'
  | 'view_reports'
  | 'export_data'
  | 'use_navi_pro'
  | 'view_audit_logs'
  | 'manage_settings';

export interface RoleDefinition {
  code: RoleCode;
  name: Record<'vi' | 'en' | 'zh' | 'ja', string>;
  scope: 'GLOBAL' | 'COMPANY' | 'PROPERTY' | 'OWNER' | 'DEPARTMENT';
  permissions: PermissionAction[];
}

const ALL_PERMISSIONS: PermissionAction[] = [
  'view_dashboard', 'view_operations', 'view_calendar', 'view_reservations',
  'create_reservation', 'edit_reservation', 'cancel_reservation', 'check_in_out',
  'view_front_desk', 'view_properties', 'manage_properties', 'manage_rooms',
  'view_housekeeping', 'manage_housekeeping', 'approve_inspection', 'view_maintenance',
  'manage_maintenance', 'view_pricing', 'manage_prices', 'view_channels',
  'manage_integrations', 'view_guests', 'view_guest_pii', 'view_services',
  'add_service_charge', 'view_finance', 'manage_finance', 'record_payment', 'refund',
  'view_owners', 'manage_contracts', 'view_staff', 'manage_employees',
  'manage_role_permissions', 'view_reports', 'export_data', 'use_navi_pro',
  'view_audit_logs', 'manage_settings',
];

export const ROLES: Record<RoleCode, RoleDefinition> = {
  R01: {
    code: 'R01',
    name: { vi: 'Quản trị hệ thống', en: 'Platform Super Admin', zh: '平台超级管理员', ja: 'プラットフォーム管理者' },
    scope: 'GLOBAL',
    permissions: ALL_PERMISSIONS,
  },
  R02: {
    code: 'R02',
    name: { vi: 'Chủ doanh nghiệp', en: 'Company Owner', zh: '企业所有者', ja: '企業オーナー' },
    scope: 'COMPANY',
    permissions: ALL_PERMISSIONS,
  },
  R03: {
    code: 'R03',
    name: { vi: 'Nhà đầu tư', en: 'Investor', zh: '投资者', ja: '投資家' },
    scope: 'OWNER',
    permissions: ['view_dashboard', 'view_properties', 'view_owners', 'view_reports', 'use_navi_pro'],
  },
  R04: {
    code: 'R04',
    name: { vi: 'Chủ sở hữu cơ sở', en: 'Property Owner', zh: '物业业主', ja: '施設オーナー' },
    scope: 'OWNER',
    permissions: ['view_dashboard', 'view_properties', 'view_calendar', 'view_owners', 'view_finance', 'view_reports', 'use_navi_pro'],
  },
  R05: {
    code: 'R05',
    name: { vi: 'Tổng quản lý', en: 'General Manager', zh: '总经理', ja: '総支配人' },
    scope: 'COMPANY',
    permissions: ALL_PERMISSIONS.filter((p) => p !== 'manage_role_permissions'),
  },
  R06: {
    code: 'R06',
    name: { vi: 'Quản lý cơ sở', en: 'Property Manager', zh: '物业经理', ja: '施設マネージャー' },
    scope: 'PROPERTY',
    permissions: [
      'view_dashboard', 'view_operations', 'view_calendar', 'view_reservations',
      'create_reservation', 'edit_reservation', 'cancel_reservation', 'check_in_out',
      'view_front_desk', 'view_properties', 'manage_properties', 'manage_rooms',
      'view_housekeeping', 'manage_housekeeping', 'approve_inspection', 'view_maintenance',
      'manage_maintenance', 'view_pricing', 'manage_prices', 'view_channels',
      'view_guests', 'view_guest_pii', 'view_services', 'add_service_charge',
      'view_finance', 'record_payment', 'view_staff', 'view_reports', 'export_data',
      'use_navi_pro', 'view_audit_logs',
    ],
  },
  R07: {
    code: 'R07',
    name: { vi: 'Quản lý doanh thu', en: 'Revenue Manager', zh: '收益经理', ja: 'レベニューマネージャー' },
    scope: 'COMPANY',
    permissions: ['view_dashboard', 'view_calendar', 'view_reservations', 'view_pricing', 'manage_prices', 'view_channels', 'view_reports', 'export_data', 'use_navi_pro'],
  },
  R08: {
    code: 'R08',
    name: { vi: 'Quản lý đặt phòng', en: 'Reservation Manager', zh: '预订经理', ja: '予約マネージャー' },
    scope: 'PROPERTY',
    permissions: [
      'view_dashboard', 'view_operations', 'view_calendar', 'view_reservations',
      'create_reservation', 'edit_reservation', 'cancel_reservation', 'view_front_desk',
      'view_properties', 'view_pricing', 'view_channels', 'view_guests', 'view_guest_pii',
      'view_services', 'add_service_charge', 'record_payment', 'use_navi_pro',
    ],
  },
  R09: {
    code: 'R09',
    name: { vi: 'Lễ tân', en: 'Receptionist', zh: '前台接待', ja: 'フロントスタッフ' },
    scope: 'PROPERTY',
    permissions: [
      'view_dashboard', 'view_operations', 'view_calendar', 'view_reservations',
      'create_reservation', 'edit_reservation', 'check_in_out', 'view_front_desk',
      'view_properties', 'view_housekeeping', 'view_maintenance', 'view_guests',
      'view_guest_pii', 'view_services', 'add_service_charge', 'record_payment', 'use_navi_pro',
    ],
  },
  R10: {
    code: 'R10',
    name: { vi: 'Trưởng bộ phận buồng phòng', en: 'Housekeeping Manager', zh: '客房部经理', ja: 'ハウスキーピング長' },
    scope: 'PROPERTY',
    permissions: [
      'view_operations', 'view_front_desk', 'view_housekeeping', 'manage_housekeeping',
      'approve_inspection', 'view_maintenance', 'manage_maintenance', 'use_navi_pro',
    ],
  },
  R11: {
    code: 'R11',
    name: { vi: 'Nhân viên buồng phòng', en: 'Housekeeping Staff', zh: '客房服务员', ja: '清掃スタッフ' },
    scope: 'DEPARTMENT',
    permissions: ['view_operations', 'view_housekeeping', 'manage_housekeeping', 'view_maintenance'],
  },
  R12: {
    code: 'R12',
    name: { vi: 'Nhân viên kỹ thuật', en: 'Maintenance Staff', zh: '工程维修员', ja: '設備メンテナンス' },
    scope: 'DEPARTMENT',
    permissions: ['view_operations', 'view_maintenance', 'manage_maintenance'],
  },
  R13: {
    code: 'R13',
    name: { vi: 'Kế toán', en: 'Accountant', zh: '财务会计', ja: '経理担当者' },
    scope: 'COMPANY',
    permissions: [
      'view_dashboard', 'view_reservations', 'view_properties', 'view_services',
      'view_finance', 'manage_finance', 'record_payment', 'refund', 'view_owners',
      'manage_contracts', 'view_reports', 'export_data', 'use_navi_pro', 'view_audit_logs',
    ],
  },
  R14: {
    code: 'R14',
    name: { vi: 'Thu ngân', en: 'Cashier', zh: '收银员', ja: 'キャッシャー' },
    scope: 'PROPERTY',
    permissions: ['view_operations', 'view_reservations', 'view_services', 'add_service_charge', 'record_payment'],
  },
  R15: {
    code: 'R15',
    name: { vi: 'Quản lý kinh doanh', en: 'Sales Manager', zh: '销售经理', ja: '営業マネージャー' },
    scope: 'COMPANY',
    permissions: ['view_dashboard', 'view_calendar', 'view_reservations', 'create_reservation', 'view_channels', 'view_guests', 'view_reports', 'use_navi_pro'],
  },
  R16: {
    code: 'R16',
    name: { vi: 'Quản lý Marketing', en: 'Marketing Manager', zh: '市场经理', ja: 'マーケティング長' },
    scope: 'COMPANY',
    permissions: ['view_dashboard', 'view_channels', 'view_reports', 'use_navi_pro'],
  },
  R17: {
    code: 'R17',
    name: { vi: 'Quản lý kho', en: 'Warehouse Manager', zh: '仓库管理员', ja: '在庫管理者' },
    scope: 'PROPERTY',
    permissions: ['view_services', 'view_maintenance'],
  },
  R18: {
    code: 'R18',
    name: { vi: 'Nhân viên nhà hàng', en: 'Restaurant Staff', zh: '餐饮员工', ja: 'レストランスタッフ' },
    scope: 'DEPARTMENT',
    permissions: ['view_services', 'add_service_charge'],
  },
  R19: {
    code: 'R19',
    name: { vi: 'Đại lý du lịch', en: 'Travel Agent', zh: '旅行社代理', ja: '旅行代理店' },
    scope: 'PROPERTY',
    permissions: ['view_calendar', 'view_reservations', 'create_reservation', 'view_pricing'],
  },
  R20: {
    code: 'R20',
    name: { vi: 'Kiểm toán viên', en: 'Auditor', zh: '审计师', ja: '監査人' },
    scope: 'COMPANY',
    permissions: ['view_dashboard', 'view_reservations', 'view_finance', 'view_owners', 'view_reports', 'export_data', 'view_audit_logs'],
  },
};

export function hasPermission(roleCode: RoleCode, action: PermissionAction): boolean {
  const role = ROLES[roleCode];
  if (!role) return false;
  return role.permissions.includes(action);
}

export function canAccessProperty(
  user: { roleCode: RoleCode; companyId: string; propertyIds: string[]; ownerId?: string },
  property: { id: string; companyId: string; ownerIds: string[] }
): boolean {
  if (user.roleCode === 'R01' || user.roleCode === 'R02' || user.roleCode === 'R05') {
    return true;
  }
  if (user.roleCode === 'R03' || user.roleCode === 'R04') {
    return Boolean(user.ownerId && property.ownerIds.includes(user.ownerId));
  }
  if (user.propertyIds.length > 0) {
    return user.propertyIds.includes(property.id);
  }
  return user.companyId === property.companyId;
}

export function maskEmail(email: string, allowed: boolean): string {
  if (allowed || !email) return email;
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

export function maskPhone(phone: string, allowed: boolean): string {
  if (allowed || !phone) return phone;
  if (phone.length < 6) return '***';
  return `${phone.slice(0, 3)}****${phone.slice(-3)}`;
}
