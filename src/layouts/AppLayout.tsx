import React, { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BedDouble,
  Bell,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CreditCard,
  DollarSign,
  FileText,
  Globe,
  Handshake,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Tag,
  UserCircle,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { APP_CONFIG, CURRENCY_CONFIG, SUPPORTED_LOCALES, type SupportedCurrency, type SupportedLocale } from '../config/app';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import type { TranslationKey } from '../locales';
import { ROLES, hasPermission, type PermissionAction } from '../permissions/rbac';
import { canSeeModuleForCategories } from '../services/authorizationService';
import { useAppStore } from '../stores/useAppStore';
import { useMarketplaceStore } from '../stores/useMarketplaceStore';
import { BrandLogo } from '../components/common/BrandLogo';
import { CommandPalette } from '../components/common/CommandPalette';
import { NaviProFloating } from '../components/ai/NaviProFloating';
import { ToastContainer } from '../components/common/ToastContainer';

interface NavItem {
  key: TranslationKey;
  path: string;
  icon: React.ReactNode;
  permission?: PermissionAction;
}

interface NavGroup {
  id: string;
  labelKey: TranslationKey;
  requiresModule?: 'PMS' | 'HOUSEKEEPING';
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    labelKey: 'nav_group_overview',
    items: [
      { key: 'nav_dashboard', path: 'dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
      { key: 'nav_inbox', path: 'inbox', icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'nav_fleet', path: 'fleet', icon: <Package className="w-4 h-4" /> },
      { key: 'nav_network', path: 'network', icon: <Handshake className="w-4 h-4" /> },
      { key: 'nav_revenue_opportunities', path: 'revenue-opportunities', icon: <Sparkles className="w-4 h-4" /> },
      { key: 'nav_website', path: 'website', icon: <Globe className="w-4 h-4" /> },
      { key: 'nav_commissions', path: 'commissions', icon: <DollarSign className="w-4 h-4" /> },
      { key: 'nav_operations', path: 'operations', icon: <Activity className="w-4 h-4" /> },
      { key: 'nav_notifications', path: 'notifications', icon: <Bell className="w-4 h-4" /> },
    ],
  },
  {
    id: 'multiservice',
    labelKey: 'nav_group_multiservice',
    items: [
      { key: 'nav_venues', path: 'venues', icon: <Building2 className="w-4 h-4" /> },
      { key: 'nav_catalog', path: 'catalog', icon: <Package className="w-4 h-4" /> },
      { key: 'nav_kitchen', path: 'kitchen', icon: <ListChecks className="w-4 h-4" /> },
      { key: 'nav_resources', path: 'resources', icon: <CalendarDays className="w-4 h-4" /> },
      { key: 'nav_tables', path: 'tables', icon: <LayoutGrid className="w-4 h-4" /> },
      { key: 'nav_workshops', path: 'workshops', icon: <Sparkles className="w-4 h-4" /> },
      { key: 'nav_staff_schedule', path: 'staff-schedule', icon: <Users className="w-4 h-4" /> },
      { key: 'nav_qr_menus', path: 'qr-menus', icon: <Globe className="w-4 h-4" /> },
      { key: 'nav_loyalty', path: 'loyalty', icon: <Wallet className="w-4 h-4" /> },
      { key: 'nav_dept_revenue', path: 'department-revenue', icon: <BarChart3 className="w-4 h-4" /> },
    ],
  },
  {
    id: 'mobility_v14',
    labelKey: 'nav_group_mobility',
    items: [
      { key: 'nav_service_revenue', path: 'service-revenue', icon: <BarChart3 className="w-4 h-4" /> },
      { key: 'nav_vehicle_rentals', path: 'vehicle-rentals', icon: <Activity className="w-4 h-4" /> },
      { key: 'nav_vehicle_handover', path: 'vehicle-handover', icon: <ListChecks className="w-4 h-4" /> },
      { key: 'nav_vehicle_returns', path: 'vehicle-returns', icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'nav_fleet_calendar', path: 'fleet-calendar', icon: <CalendarDays className="w-4 h-4" /> },
      { key: 'nav_vehicle_owners', path: 'vehicle-owners', icon: <Users className="w-4 h-4" /> },
      { key: 'nav_vehicle_maintenance', path: 'vehicle-maintenance', icon: <Wrench className="w-4 h-4" /> },
      { key: 'nav_vehicle_expenses', path: 'vehicle-expenses', icon: <DollarSign className="w-4 h-4" /> },
      { key: 'nav_guest_folios', path: 'guest-folios', icon: <FileText className="w-4 h-4" /> },
      { key: 'nav_rental_deposits', path: 'rental-deposits', icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'nav_partner_settlements', path: 'partner-settlements', icon: <Wallet className="w-4 h-4" /> },
      { key: 'nav_owner_settlements', path: 'owner-settlements', icon: <CreditCard className="w-4 h-4" /> },
      { key: 'nav_guest_services', path: 'guest-services', icon: <Sparkles className="w-4 h-4" /> },
    ],
  },
  {
    id: 'mega_v180',
    labelKey: 'nav_group_mega',
    items: [
      { key: 'nav_mega_operations', path: 'mega/operations', icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'nav_mega_equipment_tours', path: 'mega/equipment-tours', icon: <Package className="w-4 h-4" /> },
      { key: 'nav_mega_pos_inventory', path: 'mega/pos-inventory', icon: <ListChecks className="w-4 h-4" /> },
      { key: 'nav_mega_group_crm', path: 'mega/group-crm', icon: <Building2 className="w-4 h-4" /> },
      { key: 'nav_mega_scenarios', path: 'mega/scenarios', icon: <Sparkles className="w-4 h-4" /> },
      { key: 'nav_ms_builder', path: 'multi-service/builder', icon: <CalendarDays className="w-4 h-4" /> },
      { key: 'nav_ms_ops', path: 'multi-service/ops', icon: <Activity className="w-4 h-4" /> },
    ],
  },
  {
    id: 'reservations',
    labelKey: 'nav_group_reservations',
    requiresModule: 'PMS',
    items: [
      { key: 'nav_calendar', path: 'calendar', icon: <CalendarDays className="w-4 h-4" />, permission: 'view_calendar' },
      { key: 'nav_reservations', path: 'reservations', icon: <ClipboardList className="w-4 h-4" />, permission: 'view_reservations' },
      { key: 'nav_new_reservation', path: 'reservations/new', icon: <Plus className="w-4 h-4" />, permission: 'create_reservation' },
    ],
  },
  {
    id: 'front_desk',
    labelKey: 'nav_group_front_desk',
    requiresModule: 'PMS',
    items: [
      { key: 'nav_front_desk', path: 'front-desk', icon: <KeyRound className="w-4 h-4" />, permission: 'view_front_desk' },
      { key: 'nav_room_board', path: 'room-board', icon: <LayoutGrid className="w-4 h-4" />, permission: 'view_front_desk' },
    ],
  },
  {
    id: 'property',
    labelKey: 'nav_group_property',
    requiresModule: 'PMS',
    items: [
      { key: 'nav_properties', path: 'properties', icon: <Building2 className="w-4 h-4" />, permission: 'view_properties' },
      { key: 'nav_room_types', path: 'room-types', icon: <BedDouble className="w-4 h-4" />, permission: 'view_properties' },
      { key: 'nav_rooms', path: 'rooms', icon: <LayoutGrid className="w-4 h-4" />, permission: 'view_properties' },
      { key: 'nav_beds', path: 'beds', icon: <BedDouble className="w-4 h-4" />, permission: 'view_properties' },
    ],
  },
  {
    id: 'operations',
    labelKey: 'nav_group_operations',
    requiresModule: 'HOUSEKEEPING',
    items: [
      { key: 'nav_housekeeping', path: 'housekeeping', icon: <ListChecks className="w-4 h-4" />, permission: 'view_housekeeping' },
      { key: 'nav_maintenance', path: 'maintenance', icon: <Wrench className="w-4 h-4" />, permission: 'view_maintenance' },
    ],
  },
  {
    id: 'revenue',
    labelKey: 'nav_group_revenue',
    items: [
      { key: 'nav_pricing', path: 'pricing', icon: <Tag className="w-4 h-4" />, permission: 'view_pricing' },
      { key: 'nav_channels', path: 'channels', icon: <Globe className="w-4 h-4" />, permission: 'view_channels' },
      { key: 'nav_ntrip', path: 'channels/ntrip', icon: <Plug className="w-4 h-4" />, permission: 'view_channels' },
    ],
  },
  {
    id: 'guests_services',
    labelKey: 'nav_group_customers',
    items: [
      { key: 'nav_guests', path: 'guests', icon: <Users className="w-4 h-4" />, permission: 'view_guests' },
      { key: 'nav_services', path: 'services', icon: <Package className="w-4 h-4" />, permission: 'view_services' },
    ],
  },
  {
    id: 'finance_owners',
    labelKey: 'nav_group_finance',
    items: [
      { key: 'nav_finance', path: 'finance', icon: <Wallet className="w-4 h-4" />, permission: 'view_finance' },
      { key: 'nav_expenses', path: 'expenses', icon: <DollarSign className="w-4 h-4" />, permission: 'view_finance' },
      { key: 'nav_owners', path: 'owners', icon: <UserCircle className="w-4 h-4" />, permission: 'view_owners' },
      { key: 'nav_contracts', path: 'contracts', icon: <FileText className="w-4 h-4" />, permission: 'view_owners' },
      { key: 'nav_settlements', path: 'settlements', icon: <CreditCard className="w-4 h-4" />, permission: 'view_owners' },
    ],
  },
  {
    id: 'staff_reports',
    labelKey: 'nav_group_reports',
    items: [
      { key: 'nav_staff', path: 'staff', icon: <ShieldCheck className="w-4 h-4" />, permission: 'view_staff' },
      { key: 'nav_reports', path: 'reports', icon: <BarChart3 className="w-4 h-4" />, permission: 'view_reports' },
      { key: 'nav_navi_pro', path: 'navi-pro', icon: <Sparkles className="w-4 h-4" />, permission: 'use_navi_pro' },
      { key: 'nav_activity', path: 'activity', icon: <Activity className="w-4 h-4" />, permission: 'view_audit_logs' },
    ],
  },
  {
    id: 'settings',
    labelKey: 'nav_group_settings',
    items: [
      { key: 'nav_subscription', path: 'subscription', icon: <CreditCard className="w-4 h-4" /> },
      { key: 'nav_integrations', path: 'integrations', icon: <Plug className="w-4 h-4" /> },
      { key: 'nav_settings', path: 'settings', icon: <Settings className="w-4 h-4" /> },
      { key: 'nav_help', path: 'help', icon: <HelpCircle className="w-4 h-4" /> },
    ],
  },
];

export const AppLayout: React.FC = () => {
  const { t, locale, currency } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, companies, permittedProperties, notifications } = useScopedData();

  const db = useAppStore((s) => s.db);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const selectedCompanyId = useAppStore((s) => s.selectedCompanyId);
  const setSelectedCompanyId = useAppStore((s) => s.setSelectedCompanyId);
  const selectedPropertyId = useAppStore((s) => s.selectedPropertyId);
  const setSelectedPropertyId = useAppStore((s) => s.setSelectedPropertyId);
  const setLocale = useAppStore((s) => s.setLocale);
  const setCurrency = useAppStore((s) => s.setCurrency);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const businessDate = useAppStore((s) => s.businessDate);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const naviWidgetOpen = useAppStore((s) => s.naviWidgetOpen);
  const setNaviWidgetOpen = useAppStore((s) => s.setNaviWidgetOpen);
  const loginAsEmployee = useAppStore((s) => s.loginAsEmployee);
  const logout = useAppStore((s) => s.logout);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const unreadCount = notifications.filter((n) => !n.read).length;
  const demoAccounts = db?.employees.filter((e) => e.isDemoAccount) ?? [];

  const handleLanguageChange = (nextLocale: SupportedLocale) => {
    const rest = location.pathname.replace(/^\/(vi|en|zh|ja)/, '') || '/dashboard';
    setLocale(nextLocale);
    navigate(`/${nextLocale}${rest}${location.search}`, { replace: true });
  };

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isRouteActive = (itemPath: string) => {
    const full = `/${locale}/app/${itemPath}`;
    return location.pathname === full || (itemPath !== 'dashboard' && location.pathname.startsWith(full + '/'));
  };

  const activePartnerId = useMarketplaceStore((s) => s.activePartnerId);
  const getActorContext = useMarketplaceStore((s) => s.getActorContext);
  const actor = getActorContext();
  const activePartner = db?.marketplace?.partners.find((p) => p.id === activePartnerId);
  const partnerCategories = activePartner?.categories ?? ['STAY'];

  const renderNavContent = (compact: boolean) => (
    <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-3">
      {NAV_GROUPS.map((group) => {
        if (group.requiresModule && !canSeeModuleForCategories(actor.accountType, partnerCategories, group.requiresModule)) {
          return null;
        }
        const visibleItems = group.items.filter(
          (item) => !item.permission || !user || hasPermission(user.roleCode, item.permission)
        );
        if (visibleItems.length === 0) return null;
        const isCollapsed = collapsedGroups[group.id] && !compact;

        return (
          <div key={group.id}>
            {!compact && (
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="w-full flex items-center justify-between px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:text-slate-200 transition-colors"
              >
                <span className="truncate">{t(group.labelKey)}</span>
                {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            )}
            {!isCollapsed && (
              <div className="mt-0.5 space-y-0.5">
                {visibleItems.map((item) => {
                  const active = isRouteActive(item.path);
                  return (
                    <Link
                      key={item.path}
                      to={`/${locale}/app/${item.path}`}
                      onClick={() => setMobileMenuOpen(false)}
                      title={compact ? t(item.key) : undefined}
                      className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#0066FF] text-white'
                          : 'text-slate-300 hover:bg-white/8 hover:text-white'
                      } ${compact ? 'justify-center px-2' : ''}`}
                    >
                      <span className="shrink-0">{item.icon}</span>
                      {!compact && <span className="truncate">{t(item.key)}</span>}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8FC] dark:bg-[#0B1220] text-[#172B4D] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#10233F] text-white border-r border-slate-800 sticky top-0 h-screen transition-[width] duration-200 no-print ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[250px]'
        }`}
      >
        <div className="h-14 flex items-center justify-between px-3.5 border-b border-white/10 shrink-0">
          <Link to={`/${locale}/app/dashboard`} className="min-w-0">
            <BrandLogo variant={sidebarCollapsed ? 'compact' : 'sidebar'} theme="dark" />
          </Link>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              className="p-1.5 text-slate-400 hover:text-white rounded-md"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>
        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            className="mx-auto mt-2 p-1.5 text-slate-400 hover:text-white rounded-md"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}
        {renderNavContent(sidebarCollapsed)}
        {!sidebarCollapsed && user && (
          <div className="p-3 border-t border-white/10 text-xs shrink-0">
            <div className="font-medium text-white truncate">{user.fullName}</div>
            <div className="text-slate-400 truncate">{ROLES[user.roleCode]?.name[locale]}</div>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-[264px] max-w-[85vw] bg-[#10233F] text-white flex flex-col h-full">
            <div className="h-14 flex items-center justify-between px-4 border-b border-white/10">
              <BrandLogo variant="sidebar" theme="dark" />
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Subtle Demo Banner */}
        {APP_CONFIG.mode === 'DEMO' && (
          <div className="bg-[#EBF2FF] dark:bg-blue-950/50 border-b border-blue-200/70 dark:border-blue-900/50 px-4 py-1 text-[11px] font-medium text-[#10233F] dark:text-blue-200 flex items-center justify-between gap-2 no-print">
            <span className="truncate">{t('demo_banner')}</span>
            <span className="hidden sm:inline text-slate-600 dark:text-blue-300 whitespace-nowrap tabular-nums">
              {businessDate} · {APP_CONFIG.version}
            </span>
          </div>
        )}

        {/* Top Header */}
        <header className="sticky top-0 z-30 h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 lg:px-5 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <select
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              aria-label={t('company')}
              className="hidden md:block max-w-[180px] truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[#0066FF]"
            >
              <option value="ALL">{t('all_companies')}</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            <select
              value={selectedPropertyId}
              onChange={(e) => setSelectedPropertyId(e.target.value)}
              aria-label={t('property')}
              className="max-w-[180px] sm:max-w-[220px] truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[#0066FF]"
            >
              <option value="ALL">{t('all_properties')} ({permittedProperties.length})</option>
              {permittedProperties.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden xl:flex items-center gap-2 ml-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-500 dark:text-slate-400 hover:border-[#0066FF] transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Ctrl+K</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <select
              value={locale}
              onChange={(e) => handleLanguageChange(e.target.value as SupportedLocale)}
              aria-label="Language"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs font-medium focus:outline-none"
            >
              {SUPPORTED_LOCALES.map((l) => (
                <option key={l.code} value={l.code} className="dark:bg-slate-900">{l.label}</option>
              ))}
            </select>

            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
              aria-label="Currency"
              className="hidden sm:block rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1.5 text-xs font-medium font-mono-num focus:outline-none"
            >
              {Object.keys(CURRENCY_CONFIG).map((c) => (
                <option key={c} value={c} className="dark:bg-slate-900">{c}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label={theme === 'dark' ? t('light_mode') : t('dark_mode')}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setNaviWidgetOpen(!naviWidgetOpen)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#00B8A9]/12 text-[#00857A] dark:text-[#2DD4BF] text-xs font-semibold hover:bg-[#00B8A9]/20 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Navi Pro</span>
            </button>

            <Link
              to={`/${locale}/notifications`}
              className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label={t('nav_notifications')}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded bg-[#FF681F] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            {/* User & Demo Role Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setRoleMenuOpen(!roleMenuOpen)}
                className="flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <span className="w-7 h-7 rounded-lg bg-[#10233F] dark:bg-[#0066FF] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {user?.avatarInitials ?? 'NP'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 hidden sm:block" />
              </button>

              {roleMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setRoleMenuOpen(false)} />
                  <div className="absolute right-0 mt-1.5 w-72 z-50 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-2">
                    <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800">
                      <div className="text-sm font-semibold truncate">{user?.fullName}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {user ? ROLES[user.roleCode]?.name[locale] : ''} · {user?.email}
                      </div>
                    </div>
                    {APP_CONFIG.mode === 'DEMO' && (
                      <div className="py-1.5 border-b border-slate-100 dark:border-slate-800">
                        <div className="px-3.5 py-1 text-[11px] font-semibold text-slate-400">
                          {t('switch_role')}
                        </div>
                        {demoAccounts.map((acc) => (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => {
                              loginAsEmployee(acc.id);
                              setRoleMenuOpen(false);
                              navigate(`/${locale}/dashboard`);
                            }}
                            className={`w-full text-left px-3.5 py-1.5 text-xs flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800 ${
                              acc.id === user?.id ? 'text-[#0066FF] font-semibold' : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className="truncate">{acc.fullName}</span>
                            <span className="text-[11px] text-slate-400 shrink-0 ml-2">
                              {ROLES[acc.roleCode]?.name[locale]}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRoleMenuOpen(false);
                        logout();
                        navigate(`/${locale}/login`);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      {t('logout')}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 lg:p-6 pb-20 lg:pb-8 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 no-print">
        {[
          { to: `/${locale}/dashboard`, icon: <LayoutDashboard className="w-4 h-4" />, label: t('mobile_overview') },
          { to: `/${locale}/calendar`, icon: <CalendarDays className="w-4 h-4" />, label: t('mobile_calendar') },
          { to: `/${locale}/reservations/new`, icon: <Plus className="w-5 h-5" />, label: t('mobile_create'), primary: true },
          { to: `/${locale}/housekeeping`, icon: <ListChecks className="w-4 h-4" />, label: t('mobile_tasks') },
          { to: `/${locale}/settings`, icon: <UserCircle className="w-4 h-4" />, label: t('mobile_account') },
        ].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              item.primary ? 'text-[#0066FF]' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.icon}
            <span className="truncate max-w-[64px]">{item.label}</span>
          </Link>
        ))}
      </nav>

      <CommandPalette />
      <NaviProFloating />
      <ToastContainer />
    </div>
  );
};
