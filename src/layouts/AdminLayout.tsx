import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  GitBranch,
  LayoutDashboard,
  Percent,
  Settings,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { useI18n } from '../hooks/useI18n';

export function AdminLayout({ children }: { children: ReactNode }) {
  const { locale } = useI18n();
  const location = useLocation();

  const links = [
    { to: `/${locale}/admin`, label: 'Tổng quan & Phê duyệt', icon: LayoutDashboard, exact: true },
    { to: `/${locale}/admin/distribution`, label: 'Điều phối & Matching', icon: GitBranch },
    { to: `/${locale}/admin?tab=partners`, label: 'Đối tác', icon: Store },
    { to: `/${locale}/admin?tab=commissions`, label: 'Hoa hồng & Đối soát', icon: Percent },
    { to: `/${locale}/admin?tab=settings`, label: 'Cấu hình & CMS', icon: Settings },
  ];

  return (
    <div className="min-h-screen flex bg-[#F6F8FC] dark:bg-slate-950 text-[#172B4D] dark:text-slate-100">
      <aside className="hidden md:flex w-64 flex-col bg-[#10233F] text-slate-300 border-r border-slate-800 shrink-0">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <BrandLogo variant="sidebar" theme="dark" />
          <ShieldCheck className="w-4 h-4 text-[#00B8A9]" />
        </div>
        <div className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Quản trị nền tảng (BE02)
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {links.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? location.pathname === item.to && !location.search
              : location.pathname + location.search === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active ? 'bg-[#0066FF] text-white' : 'hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-800 space-y-2 text-xs">
          <Link to={`/${locale}/app/dashboard`} className="flex items-center gap-2 hover:text-white">
            → Cổng đối tác (BE01)
          </Link>
          <Link to={`/${locale}`} className="flex items-center gap-2 hover:text-white">
            <ArrowLeft className="w-3.5 h-3.5" /> Về Marketplace (FE01)
          </Link>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 flex items-center justify-between gap-4">
          <div className="font-semibold text-sm">NTrip Pro Platform Administration · Chế độ Dùng thử</div>
          <div className="flex items-center gap-3 text-xs">
            <Link to={`/${locale}/admin/distribution`} className="md:hidden font-semibold text-[#0066FF]">Điều phối</Link>
            <Link to={`/${locale}`} className="text-slate-500 hover:text-[#0066FF]">Xem Marketplace</Link>
          </div>
        </header>
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
