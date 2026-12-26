import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import type { SupportedLocale } from './config/app';
import { ACTIVE_RUNTIME_CONFIG } from './config/runtimeMode';
import { AppLayout } from './layouts/AppLayout';
import { ToastContainer } from './components/common/ToastContainer';
import { OfflineIndicator, PWAUpdateBanner } from './components/common/PWAControls';

// v1.0.0 PMS Pages (Preserved)
import { CalendarPage } from './pages/CalendarPage';
import { ChannelsPage } from './pages/ChannelsPage';
import { DashboardPage } from './pages/DashboardPage';
import { FinancePage } from './pages/FinancePage';
import { FrontDeskPage } from './pages/FrontDeskPage';
import { GuestsPage } from './pages/GuestsPage';
import { HelpPage } from './pages/HelpPage';
import { HousekeepingPage } from './pages/HousekeepingPage';
import { LoginPage } from './pages/LoginPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { NaviProPage } from './pages/NaviProPage';
import { NewReservationPage } from './pages/NewReservationPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { OperationsPage } from './pages/OperationsPage';
import { OwnersPage } from './pages/OwnersPage';
import { PricingPage } from './pages/PricingPage';
import { PropertiesPage } from './pages/PropertiesPage';
import { ReportsPage } from './pages/ReportsPage';
import { ReservationDetailPage } from './pages/ReservationDetailPage';
import { ReservationsPage } from './pages/ReservationsPage';
import { RoomBoardPage } from './pages/RoomBoardPage';
import { RoomManagementPage } from './pages/RoomManagementPage';
import { ServicesPage } from './pages/ServicesPage';
import { SettingsPage } from './pages/SettingsPage';
import { StaffPage } from './pages/StaffPage';
import { SubscriptionPage } from './pages/SubscriptionPage';

// v1.1.0 FE01 Public Travel Marketplace
import { MarketplaceHomePage } from './pages/marketplace/MarketplaceHomePage';
import { SearchCatalogPage } from './pages/marketplace/SearchCatalogPage';
import { ListingDetailPage } from './pages/marketplace/ListingDetailPage';
import { RequestQuotePage } from './pages/marketplace/RequestQuotePage';
import { CartCheckoutPage } from './pages/marketplace/CartCheckoutPage';
import { CustomerAccountPage } from './pages/marketplace/CustomerAccountPage';

// v1.1.0 FE02 SaaS Marketing, Partner Register, FE03 Partner Website, FE04 Guest Portal
import { BusinessMarketingPage } from './pages/business/BusinessMarketingPage';
import { PartnerRegisterPage } from './pages/partner-auth/PartnerRegisterPage';
import { PartnerWebsitePage } from './pages/partner-site/PartnerWebsitePage';
import { DynamicStorefrontPage } from './pages/partner-site/DynamicStorefrontPage';
import { ProductDetailPage } from './pages/partner-site/ProductDetailPage';
import { GuestPortalPage } from './pages/guest/GuestPortalPage';
import { BuildYourTripPage } from './pages/marketplace/BuildYourTripPage';
import { IndustryDiscoveryPage } from './pages/marketplace/IndustryDiscoveryPage';
import { ShowcaseCenterPage } from './pages/marketplace/ShowcaseCenterPage';

// v1.1.0–v1.3.0 BE01 Partner Upgrades & BE02 Platform Admin
import { PartnerInboxPage } from './pages/partner/PartnerInboxPage';
import { PartnerFleetPage } from './pages/partner/PartnerFleetPage';
import { PartnerNetworkPage } from './pages/partner/PartnerNetworkPage';
import { RevenueOpportunitiesPage } from './pages/partner/RevenueOpportunitiesPage';
import { WebsiteBuilderPage } from './pages/partner/WebsiteBuilderPage';
import { PartnerCommissionsPage } from './pages/partner/PartnerCommissionsPage';
import { KitchenDisplayPage } from './pages/partner/KitchenDisplayPage';
import { ServiceCatalogPage } from './pages/partner/ServiceCatalogPage';
import { MultiServiceOpsPage } from './pages/partner/MultiServiceOpsPage';
import { VehicleRentalsPage } from './pages/mobility/VehicleRentalsPage';
import { FleetOperationsPage } from './pages/mobility/FleetOperationsPage';
import { HospitalityFinancePage } from './pages/mobility/HospitalityFinancePage';
import { AdminPortalPage } from './pages/admin/AdminPortalPage';
import { DistributionCenterPage } from './pages/admin/DistributionCenterPage';
import { AdminConfigCenterPage } from './pages/admin/AdminConfigCenterPage';
import { AccessDeniedCard } from './components/common/AccessDeniedCard';
import { isPartnerPortalActor, isPlatformAdminActor } from './services/authorizationService';

import { useAppStore } from './stores/useAppStore';
import { useMarketplaceStore } from './stores/useMarketplaceStore';

// v1.8.0 Mega Release 01 Hubs (Lazy-loaded)
const OperationsHubPage = React.lazy(() => import('./pages/mega/OperationsHubPage'));
const EquipmentToursPage = React.lazy(() => import('./pages/mega/EquipmentToursPage'));
const PosInventoryPage = React.lazy(() => import('./pages/mega/PosInventoryPage'));
const GroupCrmPage = React.lazy(() => import('./pages/mega/GroupCrmPage'));
const DemoScenarioCenterPage = React.lazy(() => import('./pages/mega/DemoScenarioCenterPage'));
// Mega Upgrade 04: Multi-Service Booking 360 (Lazy-loaded)
const MultiServiceBuilderPage = React.lazy(() => import('./pages/mega/MultiServiceBuilderPage'));
const MultiService360OpsPage = React.lazy(() => import('./pages/mega/MultiServiceOpsPage'));
// Mega Release 02: Public Storefront 360 & Universal Cart (Lazy-loaded)
const Storefront360Page = React.lazy(() => import('./pages/marketplace/Storefront360Page'));
const UniversalCartPage = React.lazy(() => import('./pages/marketplace/UniversalCartPage'));
// Mega Release 03: Super App, Business Studio, Commercial Plans & Super Admin V3 (Lazy-loaded)
const CustomerSuperAppPage = React.lazy(() => import('./pages/marketplace/CustomerSuperAppPage'));
const BusinessStudioPage = React.lazy(() => import('./pages/mega/BusinessStudioPage'));
const CommercialAndAdminV3Page = React.lazy(() => import('./pages/mega/CommercialAndAdminV3Page'));
// Mega Release 04: Operations Command Center & Partner Acquisition (Lazy-loaded)
const OperationsCommandCenterPage = React.lazy(() => import('./pages/mega/OperationsCommandCenterPage'));
const PartnerAcquisitionPage = React.lazy(() => import('./pages/business/PartnerAcquisitionPage'));
// Mega Release 09: Platform Admin System Health Center (Lazy-loaded)
const SystemHealthCenterPage = React.lazy(() => import('./pages/admin/SystemHealthCenterPage'));
// Mega Release 10: Financial Operations Center (Lazy-loaded)
const FinancialOperationsCenterPage = React.lazy(() => import('./pages/mega/FinancialOperationsCenterPage'));
// Mega Release 11: Payment Admin Center & 10-Step Setup Wizard (Lazy-loaded)
const PaymentAdminCenterPage = React.lazy(() => import('./pages/admin/PaymentAdminCenterPage'));
const SystemSetupWizardPage = React.lazy(() => import('./pages/admin/SystemSetupWizardPage'));

const VALID_LOCALES = new Set<SupportedLocale>(['vi', 'en', 'zh', 'ja']);

const LocaleSync: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { locale: paramLocale } = useParams<{ locale: string }>();
  const currentLocale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);

  useEffect(() => {
    if (paramLocale && VALID_LOCALES.has(paramLocale as SupportedLocale) && paramLocale !== currentLocale) {
      setLocale(paramLocale as SupportedLocale);
    }
  }, [paramLocale, currentLocale, setLocale]);

  if (paramLocale && !VALID_LOCALES.has(paramLocale as SupportedLocale)) {
    return <Navigate to={`/${currentLocale}`} replace />;
  }

  return <>{children}</>;
};

const AuthGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const locale = useAppStore((s) => s.locale);
  if (!isAuthenticated) {
    return <Navigate to={`/${locale}/login`} replace />;
  }
  return <>{children}</>;
};

const PartnerGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const locale = useAppStore((s) => s.locale);
  const getActorContext = useMarketplaceStore((s) => s.getActorContext);
  if (!isAuthenticated) {
    return <Navigate to={`/${locale}/login`} replace />;
  }
  const actor = getActorContext();
  if (!isPartnerPortalActor(actor)) {
    return (
      <AccessDeniedCard
        title="Yêu cầu quyền đối tác"
        description="Khu vực này dành cho đối tác lưu trú, nhà cung cấp hoặc nhân viên được cấp quyền."
        suggestedRole="HOTEL_OWNER"
        suggestedRoleLabel="Chủ khách sạn"
      />
    );
  }
  return <>{children}</>;
};

const PlatformAdminGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const getActorContext = useMarketplaceStore((s) => s.getActorContext);
  const actor = getActorContext();
  if (!isPlatformAdminActor(actor)) {
    return (
      <AccessDeniedCard
        title="Chỉ dành cho Quản trị viên nền tảng"
        description="Tài khoản hiện tại không có quyền truy cập trang Quản trị Marketplace hoặc Trung tâm Điều phối."
        suggestedRole="PLATFORM_ADMIN"
        suggestedRoleLabel="Quản trị viên nền tảng"
      />
    );
  }
  return <>{children}</>;
};


const SetupPlatformAdminGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const token = useAppStore((s) => s.sessionAccessToken);
  const locale = useAppStore((s) => s.locale);
  const [verifiedToken, setVerifiedToken] = React.useState<string | null>(null);
  const [failure, setFailure] = React.useState<{token: string; status: number} | null>(null);
  const demo = ACTIVE_RUNTIME_CONFIG.mode === 'DEMO';
  useEffect(() => {
    if (demo || !token) return;
    const controller = new AbortController();
    setVerifiedToken(null);
    setFailure(null);
    void fetch('/api/admin/setup-diagnostics', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    }).then(async (response) => {
      if (controller.signal.aborted) return;
      if (!response.ok) { setFailure({token, status: response.status}); return; }
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (result.ok === true && Array.isArray(result.checks)) setVerifiedToken(token);
      else setFailure({token, status: 502});
    }).catch(() => {
      if (!controller.signal.aborted) setFailure({token, status: 503});
    });
    return () => controller.abort();
  }, [demo, token]);
  if (demo) return <PlatformAdminGuard>{children}</PlatformAdminGuard>;
  if (!token || (failure?.token === token && failure.status === 401)) {
    return <Navigate to={`/${locale}/login?next=setup`} replace />;
  }
  if (failure?.token === token) {
    return <AccessDeniedCard title="Không thể xác minh quyền quản trị" description={`Máy chủ trả về HTTP ${failure.status}. Kiểm tra quyền PLATFORM_ADMIN hoặc thử lại sau.`} />;
  }
  if (verifiedToken !== token) return <div className="p-8 text-sm">Đang xác minh quyền quản trị...</div>;
  return <>{children}</>;
};

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-[#F6F8FC] text-[#172B4D]">
          <h1 className="text-xl font-bold">NTrip Pro gặp sự cố hiển thị</h1>
          <p className="mt-2 text-sm text-slate-600 max-w-md">{this.state.message}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#0066FF] text-white text-sm font-semibold"
            >
              Tải lại ứng dụng
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.assign('/');
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold"
            >
              Về trang chủ (Giữ nguyên dữ liệu)
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const hydrated = useAppStore((s) => s.hydrated);
  const hydrate = useAppStore((s) => s.hydrate);
  const locale = useAppStore((s) => s.locale);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FC] dark:bg-[#0B1220] text-[#10233F] dark:text-slate-100">
        <div className="text-center space-y-2">
          <div className="text-lg font-bold tracking-tight">NTrip Pro</div>
          <div className="text-xs text-slate-500">Đang khởi tạo dữ liệu dùng thử...</div>
        </div>
      </div>
    );
  }

  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <Routes>
          {/* v1.1.0 Root defaults to public Customer Travel Marketplace (FE01) */}
          <Route path="/" element={<Navigate to={`/${locale}`} replace />} />

          {/* FE01: Public Customer Travel Marketplace */}
          <Route path="/:locale" element={<LocaleSync><MarketplaceHomePage /></LocaleSync>} />
          <Route path="/:locale/stays" element={<LocaleSync><SearchCatalogPage mode="STAYS" /></LocaleSync>} />
          <Route path="/:locale/destinations" element={<LocaleSync><SearchCatalogPage mode="DESTINATIONS" /></LocaleSync>} />
          <Route path="/:locale/tours" element={<LocaleSync><SearchCatalogPage mode="TOURS" /></LocaleSync>} />
          <Route path="/:locale/vehicles" element={<LocaleSync><SearchCatalogPage mode="VEHICLES" /></LocaleSync>} />
          <Route path="/:locale/transfers" element={<LocaleSync><SearchCatalogPage mode="TRANSFERS" /></LocaleSync>} />
          <Route path="/:locale/tickets" element={<LocaleSync><SearchCatalogPage mode="TICKETS" /></LocaleSync>} />
          <Route path="/:locale/experiences" element={<LocaleSync><SearchCatalogPage mode="EXPERIENCES" /></LocaleSync>} />
          <Route path="/:locale/restaurants" element={<LocaleSync><IndustryDiscoveryPage industry="restaurants" /></LocaleSync>} />
          <Route path="/:locale/restaurants/:venueSlug" element={<LocaleSync><DynamicStorefrontPage forcedIndustry="RESTAURANT" /></LocaleSync>} />
          <Route path="/:locale/coffee" element={<LocaleSync><IndustryDiscoveryPage industry="coffee" /></LocaleSync>} />
          <Route path="/:locale/coffee/:venueSlug" element={<LocaleSync><DynamicStorefrontPage forcedIndustry="COFFEE" /></LocaleSync>} />
          <Route path="/:locale/spa" element={<LocaleSync><IndustryDiscoveryPage industry="spa" /></LocaleSync>} />
          <Route path="/:locale/spa/:venueSlug" element={<LocaleSync><DynamicStorefrontPage forcedIndustry="SPA" /></LocaleSync>} />
          <Route path="/:locale/salons" element={<LocaleSync><IndustryDiscoveryPage industry="salons" /></LocaleSync>} />
          <Route path="/:locale/nail" element={<LocaleSync><IndustryDiscoveryPage industry="nail" /></LocaleSync>} />
          <Route path="/:locale/workshops" element={<LocaleSync><IndustryDiscoveryPage industry="workshops" /></LocaleSync>} />
          <Route path="/:locale/workshops/:venueSlug" element={<LocaleSync><DynamicStorefrontPage forcedIndustry="WORKSHOP" /></LocaleSync>} />
          <Route path="/:locale/craft-villages" element={<LocaleSync><IndustryDiscoveryPage industry="craft-villages" /></LocaleSync>} />
          <Route path="/:locale/farms" element={<LocaleSync><IndustryDiscoveryPage industry="farms" /></LocaleSync>} />
          <Route path="/:locale/sports" element={<LocaleSync><IndustryDiscoveryPage industry="sports" /></LocaleSync>} />
          <Route path="/:locale/sports/:venueSlug" element={<LocaleSync><DynamicStorefrontPage forcedIndustry="SPORTS" /></LocaleSync>} />
          <Route path="/:locale/karaoke" element={<LocaleSync><IndustryDiscoveryPage industry="karaoke" /></LocaleSync>} />
          <Route path="/:locale/entertainment" element={<LocaleSync><IndustryDiscoveryPage industry="entertainment" /></LocaleSync>} />
          <Route path="/:locale/shops" element={<LocaleSync><IndustryDiscoveryPage industry="shops" /></LocaleSync>} />
          <Route path="/:locale/showcase" element={<LocaleSync><ShowcaseCenterPage /></LocaleSync>} />
          <Route path="/:locale/packages" element={<LocaleSync><SearchCatalogPage mode="PACKAGES" /></LocaleSync>} />
          <Route path="/:locale/deals" element={<LocaleSync><SearchCatalogPage mode="DEALS" /></LocaleSync>} />
          <Route path="/:locale/guides" element={<LocaleSync><SearchCatalogPage mode="GUIDES" /></LocaleSync>} />
          <Route path="/:locale/videos" element={<LocaleSync><SearchCatalogPage mode="VIDEOS" /></LocaleSync>} />
          <Route path="/:locale/map" element={<LocaleSync><SearchCatalogPage mode="MAP" /></LocaleSync>} />
          <Route path="/:locale/listing/:id" element={<LocaleSync><ListingDetailPage /></LocaleSync>} />
          <Route path="/:locale/request-quote" element={<LocaleSync><RequestQuotePage /></LocaleSync>} />
          <Route path="/:locale/build-your-trip" element={<LocaleSync><BuildYourTripPage /></LocaleSync>} />
          <Route path="/:locale/cart" element={<LocaleSync><CartCheckoutPage /></LocaleSync>} />
          <Route path="/:locale/storefront-360" element={<LocaleSync><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><Storefront360Page /></React.Suspense></LocaleSync>} />
          <Route path="/:locale/storefront-360/:venueId" element={<LocaleSync><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><Storefront360Page /></React.Suspense></LocaleSync>} />
          <Route path="/:locale/experience-planner" element={<LocaleSync><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0B1220] p-4 sm:p-6 max-w-7xl mx-auto"><MultiServiceBuilderPage /></div></React.Suspense></LocaleSync>} />
          <Route path="/:locale/universal-cart" element={<LocaleSync><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><UniversalCartPage /></React.Suspense></LocaleSync>} />
          <Route path="/:locale/super-app" element={<LocaleSync><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><CustomerSuperAppPage /></React.Suspense></LocaleSync>} />
          <Route path="/:locale/account" element={<LocaleSync><CustomerAccountPage /></LocaleSync>} />

          {/* FE02: Independent SaaS Marketing Site, Partner Acquisition & Registration */}
          <Route path="/:locale/business" element={<LocaleSync><BusinessMarketingPage /></LocaleSync>} />
          <Route path="/:locale/business/*" element={<LocaleSync><BusinessMarketingPage /></LocaleSync>} />
          <Route path="/:locale/partners" element={<LocaleSync><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><PartnerAcquisitionPage defaultTrack="PARTNER" /></React.Suspense></LocaleSync>} />
          <Route path="/:locale/become-partner" element={<LocaleSync><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><PartnerAcquisitionPage defaultTrack="LIST_BUSINESS" /></React.Suspense></LocaleSync>} />
          <Route path="/:locale/affiliates" element={<LocaleSync><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><PartnerAcquisitionPage defaultTrack="AFFILIATE" /></React.Suspense></LocaleSync>} />
          <Route path="/:locale/partner/register" element={<LocaleSync><PartnerRegisterPage /></LocaleSync>} />
          <Route path="/:locale/login" element={<LocaleSync><LoginPage /></LocaleSync>} />

          {/* FE03: Dynamic Multi-Service Storefront (falls back to legacy PartnerWebsitePage) */}
          <Route path="/:locale/p/:partnerSlug" element={<LocaleSync><DynamicStorefrontPage /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/coffee" element={<LocaleSync><DynamicStorefrontPage defaultUnitSlug="coffee" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/restaurant" element={<LocaleSync><DynamicStorefrontPage defaultUnitSlug="restaurant" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/spa" element={<LocaleSync><DynamicStorefrontPage defaultUnitSlug="spa" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/workshop" element={<LocaleSync><DynamicStorefrontPage defaultUnitSlug="workshop" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/stay" element={<LocaleSync><DynamicStorefrontPage defaultUnitSlug="stay" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/shop" element={<LocaleSync><DynamicStorefrontPage defaultUnitSlug="shop" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/sports" element={<LocaleSync><DynamicStorefrontPage defaultUnitSlug="sports" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/coffee/:productSlug" element={<LocaleSync><ProductDetailPage forcedUnitType="COFFEE" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/restaurant/:productSlug" element={<LocaleSync><ProductDetailPage forcedUnitType="RESTAURANT" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/spa/:serviceSlug" element={<LocaleSync><ProductDetailPage forcedUnitType="SPA" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/workshop/:productSlug" element={<LocaleSync><ProductDetailPage forcedUnitType="WORKSHOP" /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/s/:serviceUnitSlug/products/:productSlug" element={<LocaleSync><ProductDetailPage /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/s/:serviceUnitSlug/services/:serviceSlug" element={<LocaleSync><ProductDetailPage /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/s/:serviceUnitSlug/menu" element={<LocaleSync><DynamicStorefrontPage /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/s/:serviceUnitSlug/book" element={<LocaleSync><DynamicStorefrontPage /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/s/:serviceUnitSlug" element={<LocaleSync><DynamicStorefrontPage /></LocaleSync>} />
          <Route path="/:locale/p/:partnerSlug/*" element={<LocaleSync><DynamicStorefrontPage /></LocaleSync>} />
          <Route path="/:locale/legacy-site/:partnerSlug" element={<LocaleSync><PartnerWebsitePage /></LocaleSync>} />

          {/* FE04: Guest Portal QR */}
          <Route path="/:locale/guest/:propertySlug" element={<LocaleSync><GuestPortalPage /></LocaleSync>} />
          <Route path="/:locale/guest/:propertySlug/*" element={<LocaleSync><GuestPortalPage /></LocaleSync>} />

          {/* BE02: Platform Administration (Protected by PlatformAdminGuard) */}
          <Route
            path="/:locale/admin"
            element={
              <LocaleSync>
                <PlatformAdminGuard>
                  <AdminPortalPage />
                </PlatformAdminGuard>
              </LocaleSync>
            }
          />
          <Route
            path="/:locale/admin/distribution"
            element={
              <LocaleSync>
                <PlatformAdminGuard>
                  <DistributionCenterPage />
                </PlatformAdminGuard>
              </LocaleSync>
            }
          />
          <Route path="/:locale/admin/industries" element={<LocaleSync><PlatformAdminGuard><AdminConfigCenterPage section="INDUSTRIES" /></PlatformAdminGuard></LocaleSync>} />
          <Route path="/:locale/admin/service-categories" element={<LocaleSync><PlatformAdminGuard><AdminConfigCenterPage section="INDUSTRIES" /></PlatformAdminGuard></LocaleSync>} />
          <Route path="/:locale/admin/booking-methods" element={<LocaleSync><PlatformAdminGuard><AdminConfigCenterPage section="BOOKING_METHODS" /></PlatformAdminGuard></LocaleSync>} />
          <Route path="/:locale/admin/storefront-templates" element={<LocaleSync><PlatformAdminGuard><AdminConfigCenterPage section="TEMPLATES" /></PlatformAdminGuard></LocaleSync>} />
          <Route path="/:locale/admin/product-fields" element={<LocaleSync><PlatformAdminGuard><AdminConfigCenterPage section="INDUSTRIES" /></PlatformAdminGuard></LocaleSync>} />
          <Route path="/:locale/admin/resource-types" element={<LocaleSync><PlatformAdminGuard><AdminConfigCenterPage section="RESOURCES" /></PlatformAdminGuard></LocaleSync>} />
          <Route path="/:locale/admin/service-rules" element={<LocaleSync><PlatformAdminGuard><AdminConfigCenterPage section="RULES" /></PlatformAdminGuard></LocaleSync>} />
          <Route path="/:locale/admin/system-health" element={<LocaleSync><PlatformAdminGuard><SystemHealthCenterPage /></PlatformAdminGuard></LocaleSync>} />
          <Route path="/:locale/admin/payments" element={<LocaleSync><PlatformAdminGuard><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><PaymentAdminCenterPage /></React.Suspense></PlatformAdminGuard></LocaleSync>} />
          <Route path="/admin/setup" element={<Navigate to={`/${locale}/admin/setup`} replace />} />
          <Route path="/:locale/admin/setup" element={<LocaleSync><SetupPlatformAdminGuard><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><SystemSetupWizardPage /></React.Suspense></SetupPlatformAdminGuard></LocaleSync>} />
          <Route path="/:locale/admin/setup-wizard" element={<LocaleSync><SetupPlatformAdminGuard><React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}><SystemSetupWizardPage /></React.Suspense></SetupPlatformAdminGuard></LocaleSync>} />

          {/* BE01: Partner Management Platform (Protected by PartnerGuard) */}
          <Route
            path="/:locale/app"
            element={
              <LocaleSync>
                <AuthGuard>
                  <PartnerGuard>
                    <AppLayout />
                  </PartnerGuard>
                </AuthGuard>
              </LocaleSync>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="inbox" element={<PartnerInboxPage />} />
            <Route path="fleet" element={<PartnerFleetPage />} />
            <Route path="vehicle-rentals" element={<VehicleRentalsPage mode="RENTALS" />} />
            <Route path="vehicle-handover" element={<VehicleRentalsPage mode="HANDOVER" />} />
            <Route path="vehicle-returns" element={<VehicleRentalsPage mode="RETURNS" />} />
            <Route path="fleet-calendar" element={<FleetOperationsPage mode="CALENDAR" />} />
            <Route path="vehicle-owners" element={<FleetOperationsPage mode="OWNERS" />} />
            <Route path="vehicle-maintenance" element={<FleetOperationsPage mode="MAINTENANCE" />} />
            <Route path="vehicle-expenses" element={<FleetOperationsPage mode="EXPENSES" />} />
            <Route path="guest-folios" element={<HospitalityFinancePage mode="FOLIOS" />} />
            <Route path="rental-deposits" element={<HospitalityFinancePage mode="DEPOSITS" />} />
            <Route path="partner-settlements" element={<HospitalityFinancePage mode="PARTNER_SETTLEMENTS" />} />
            <Route path="owner-settlements" element={<HospitalityFinancePage mode="OWNER_SETTLEMENTS" />} />
            <Route path="guest-services" element={<HospitalityFinancePage mode="GUEST_SERVICES" />} />
            <Route path="service-revenue" element={<HospitalityFinancePage mode="DASHBOARD" />} />
            <Route path="network" element={<PartnerNetworkPage initialTab="DISCOVER" />} />
            <Route path="network/discover" element={<PartnerNetworkPage initialTab="DISCOVER" />} />
            <Route path="network/suppliers" element={<PartnerNetworkPage initialTab="SUPPLIERS" />} />
            <Route path="network/agreements" element={<PartnerNetworkPage initialTab="AGREEMENTS" />} />
            <Route path="network/catalog" element={<PartnerNetworkPage initialTab="CATALOG" />} />
            <Route path="network/reseller-products" element={<PartnerNetworkPage initialTab="RESELLER" />} />
            <Route path="network/performance" element={<PartnerNetworkPage initialTab="PERFORMANCE" />} />
            <Route path="revenue-opportunities" element={<RevenueOpportunitiesPage />} />
            <Route path="website" element={<WebsiteBuilderPage />} />
            <Route path="kitchen" element={<KitchenDisplayPage />} />
            <Route path="catalog" element={<ServiceCatalogPage />} />
            <Route path="menus" element={<ServiceCatalogPage />} />
            <Route path="products" element={<ServiceCatalogPage />} />
            <Route path="service-offerings" element={<ServiceCatalogPage />} />
            <Route path="product-options" element={<ServiceCatalogPage defaultSection="OPTIONS" />} />
            <Route path="venues" element={<MultiServiceOpsPage section="VENUES" />} />
            <Route path="resources" element={<MultiServiceOpsPage section="RESOURCES" />} />
            <Route path="tables" element={<MultiServiceOpsPage section="TABLES" />} />
            <Route path="workshops" element={<MultiServiceOpsPage section="WORKSHOPS" />} />
            <Route path="staff-schedule" element={<MultiServiceOpsPage section="STAFF" />} />
            <Route path="qr-menus" element={<MultiServiceOpsPage section="QR" />} />
            <Route path="loyalty" element={<MultiServiceOpsPage section="LOYALTY" />} />
            <Route path="department-revenue" element={<MultiServiceOpsPage section="FINANCE" />} />
            <Route path="service-wizard" element={<MultiServiceOpsPage section="WIZARD" />} />
            <Route path="commissions" element={<PartnerCommissionsPage />} />
            <Route path="operations" element={<OperationsPage />} />
            <Route path="onboarding" element={<OnboardingPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="reservations" element={<ReservationsPage />} />
            <Route path="reservations/new" element={<NewReservationPage />} />
            <Route path="reservations/:id" element={<ReservationDetailPage />} />
            <Route path="front-desk" element={<FrontDeskPage />} />
            <Route path="arrivals" element={<FrontDeskPage />} />
            <Route path="departures" element={<FrontDeskPage />} />
            <Route path="in-house" element={<FrontDeskPage />} />
            <Route path="room-board" element={<RoomBoardPage />} />
            <Route path="properties" element={<PropertiesPage />} />
            <Route path="properties/:id" element={<PropertiesPage />} />
            <Route path="room-types" element={<RoomManagementPage mode="ROOM_TYPES" />} />
            <Route path="rooms" element={<RoomManagementPage mode="ROOMS" />} />
            <Route path="beds" element={<RoomManagementPage mode="BEDS" />} />
            <Route path="inventory" element={<PricingPage />} />
            <Route path="housekeeping" element={<HousekeepingPage />} />
            <Route path="maintenance" element={<MaintenancePage />} />
            <Route path="assets" element={<MaintenancePage />} />
            <Route path="pricing" element={<PricingPage />} />
            <Route path="rate-plans" element={<PricingPage />} />
            <Route path="channels" element={<ChannelsPage />} />
            <Route path="channels/ntrip" element={<ChannelsPage focusNTrip />} />
            <Route path="guests" element={<GuestsPage />} />
            <Route path="guests/:id" element={<GuestsPage />} />
            <Route path="services" element={<ServicesPage />} />
            <Route path="pos" element={<ServicesPage />} />
            <Route path="finance" element={<FinancePage tabMode="OVERVIEW" />} />
            <Route path="expenses" element={<FinancePage tabMode="EXPENSES" />} />
            <Route path="receivables" element={<FinancePage tabMode="OVERVIEW" />} />
            <Route path="payables" element={<FinancePage tabMode="EXPENSES" />} />
            <Route path="owners" element={<OwnersPage section="OWNERS" />} />
            <Route path="contracts" element={<OwnersPage section="CONTRACTS" />} />
            <Route path="settlements" element={<OwnersPage section="SETTLEMENTS" />} />
            <Route path="staff" element={<StaffPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="navi-pro" element={<NaviProPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="activity" element={<NotificationsPage showAudit />} />
            <Route path="integrations" element={<ChannelsPage focusNTrip />} />
            <Route path="subscription" element={<SubscriptionPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="help" element={<HelpPage />} />
            {/* v1.8.0 Mega Release 01 Hubs */}
            <Route path="mega/operations" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><OperationsHubPage /></React.Suspense>} />
            <Route path="mega/equipment-tours" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><EquipmentToursPage /></React.Suspense>} />
            <Route path="mega/pos-inventory" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><PosInventoryPage /></React.Suspense>} />
            <Route path="mega/group-crm" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><GroupCrmPage /></React.Suspense>} />
            <Route path="mega/scenarios" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><DemoScenarioCenterPage /></React.Suspense>} />
            {/* Mega Upgrade 04: Multi-Service Booking 360 */}
            <Route path="multi-service/builder" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><MultiServiceBuilderPage /></React.Suspense>} />
            <Route path="multi-service/ops" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><MultiService360OpsPage /></React.Suspense>} />
            {/* Mega Release 03: Business Studio, Commercial Plans & Super Admin V3 */}
            <Route path="business-studio" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><BusinessStudioPage /></React.Suspense>} />
            <Route path="commercial-plans" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><CommercialAndAdminV3Page defaultTab="PLANS" /></React.Suspense>} />
            <Route path="super-admin-v3" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><CommercialAndAdminV3Page defaultTab="ADMIN" /></React.Suspense>} />
            {/* Mega Release 04: Operations Command Center */}
            <Route path="command-center" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><OperationsCommandCenterPage /></React.Suspense>} />
            {/* Mega Release 10: Financial Operations Center */}
            <Route path="financial-ops" element={<React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}><FinancialOperationsCenterPage /></React.Suspense>} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          {/* Backward-compatible redirects from v1.0.0 routes */}
          <Route path="/:locale/dashboard" element={<Navigate to={`/${locale}/app/dashboard`} replace />} />
          <Route path="/:locale/calendar" element={<Navigate to={`/${locale}/app/calendar`} replace />} />
          <Route path="/:locale/reservations" element={<Navigate to={`/${locale}/app/reservations`} replace />} />
          <Route path="/:locale/front-desk" element={<Navigate to={`/${locale}/app/front-desk`} replace />} />
          <Route path="/:locale/housekeeping" element={<Navigate to={`/${locale}/app/housekeeping`} replace />} />
          <Route path="/:locale/finance" element={<Navigate to={`/${locale}/app/finance`} replace />} />
          <Route path="/:locale/reports" element={<Navigate to={`/${locale}/app/reports`} replace />} />

          <Route path="*" element={<Navigate to={`/${locale}`} replace />} />
        </Routes>
        <ToastContainer />
        <OfflineIndicator />
        <PWAUpdateBanner />
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
