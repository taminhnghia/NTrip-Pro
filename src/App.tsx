import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import type { SupportedLocale } from './config/app';
import { AppLayout } from './layouts/AppLayout';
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
import { useAppStore } from './stores/useAppStore';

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
    return <Navigate to={`/${currentLocale}/dashboard`} replace />;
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
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 rounded-lg bg-[#0066FF] text-white text-sm font-semibold"
          >
            Tải lại ứng dụng
          </button>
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
          <Route path="/" element={<Navigate to={`/${locale}/login`} replace />} />

          <Route
            path="/:locale/login"
            element={
              <LocaleSync>
                <LoginPage />
              </LocaleSync>
            }
          />

          <Route
            path="/:locale"
            element={
              <LocaleSync>
                <AuthGuard>
                  <AppLayout />
                </AuthGuard>
              </LocaleSync>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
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
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          <Route path="*" element={<Navigate to={`/${locale}/login`} replace />} />
        </Routes>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
