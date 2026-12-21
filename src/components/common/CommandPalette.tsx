import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, CalendarDays, Plus, Search, UserCheck, Wrench, X } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { useScopedData } from '../../hooks/useScopedData';
import { useAppStore } from '../../stores/useAppStore';
import { matchesSearch } from '../../utils/search';

export const CommandPalette: React.FC = () => {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const locale = useAppStore((s) => s.locale);
  const { t } = useI18n();
  const navigate = useNavigate();
  const { permittedProperties, reservations, rooms } = useScopedData();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      }
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const results = useMemo(() => {
    const q = query.trim();
    const pages = [
      { label: t('nav_dashboard'), path: `/${locale}/dashboard` },
      { label: t('nav_calendar'), path: `/${locale}/calendar` },
      { label: t('nav_front_desk'), path: `/${locale}/front-desk` },
      { label: t('nav_room_board'), path: `/${locale}/room-board` },
      { label: t('nav_housekeeping'), path: `/${locale}/housekeeping` },
      { label: t('nav_maintenance'), path: `/${locale}/maintenance` },
      { label: t('nav_finance'), path: `/${locale}/finance` },
      { label: t('nav_reports'), path: `/${locale}/reports` },
      { label: t('nav_ntrip'), path: `/${locale}/channels/ntrip` },
      { label: t('nav_navi_pro'), path: `/${locale}/navi-pro` },
    ].filter((p) => matchesSearch(p.label, q));

    const props = permittedProperties
      .filter((p) => matchesSearch(p.name, q) || matchesSearch(p.city, q) || matchesSearch(p.code, q))
      .slice(0, 5);

    const res = q
      ? reservations
          .filter((r) => matchesSearch(r.reservationNumber, q) || matchesSearch(r.guestName, q))
          .slice(0, 6)
      : reservations.slice(0, 4);

    const rms = q
      ? rooms.filter((rm) => matchesSearch(rm.roomNumber, q)).slice(0, 5)
      : [];

    return { pages, props, res, rms };
  }, [query, locale, permittedProperties, reservations, rooms, t]);

  if (!open) return null;

  const go = (path: string) => {
    navigate(path);
    setOpen(false);
    setQuery('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 pt-20 px-4 no-print"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('search_placeholder')}
            className="flex-1 bg-transparent text-sm text-[#172B4D] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2 space-y-3">
          <div>
            <div className="px-2 py-1 text-[11px] font-semibold text-slate-400">{t('quick_actions')}</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 px-1">
              <button type="button" onClick={() => go(`/${locale}/reservations/new`)} className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800 hover:bg-[#0066FF]/10 hover:text-[#0066FF] transition-colors">
                <Plus className="w-3.5 h-3.5" /> {t('nav_new_reservation')}
              </button>
              <button type="button" onClick={() => go(`/${locale}/front-desk`)} className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800 hover:bg-[#0066FF]/10 hover:text-[#0066FF] transition-colors">
                <UserCheck className="w-3.5 h-3.5" /> Check-in
              </button>
              <button type="button" onClick={() => go(`/${locale}/calendar`)} className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800 hover:bg-[#0066FF]/10 hover:text-[#0066FF] transition-colors">
                <CalendarDays className="w-3.5 h-3.5" /> {t('nav_calendar')}
              </button>
              <button type="button" onClick={() => go(`/${locale}/maintenance`)} className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800 hover:bg-[#0066FF]/10 hover:text-[#0066FF] transition-colors">
                <Wrench className="w-3.5 h-3.5" /> {t('nav_maintenance')}
              </button>
            </div>
          </div>

          {results.props.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[11px] font-semibold text-slate-400">{t('nav_properties')}</div>
              {results.props.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => go(`/${locale}/properties/${p.id}`)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="text-xs text-slate-500 shrink-0 ml-2">{p.city} · {p.code}</span>
                </button>
              ))}
            </div>
          )}

          {results.res.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[11px] font-semibold text-slate-400">{t('nav_reservations')}</div>
              {results.res.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => go(`/${locale}/reservations/${r.id}`)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                >
                  <span className="truncate">
                    <span className="font-mono-num text-xs text-[#0066FF] mr-2">{r.reservationNumber}</span>
                    {r.guestName}
                  </span>
                  <span className="text-xs text-slate-500 shrink-0 ml-2 tabular-nums">{r.arrivalDate}</span>
                </button>
              ))}
            </div>
          )}

          {results.rms.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[11px] font-semibold text-slate-400">{t('nav_rooms')}</div>
              <div className="flex flex-wrap gap-1.5 px-2">
                {results.rms.map((rm) => (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => go(`/${locale}/room-board`)}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-mono-num hover:border-[#0066FF]"
                  >
                    Room {rm.roomNumber}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="px-2 py-1 text-[11px] font-semibold text-slate-400">Pages</div>
            <div className="grid grid-cols-2 gap-1 px-1">
              {results.pages.slice(0, 6).map((p) => (
                <button
                  key={p.path}
                  type="button"
                  onClick={() => go(p.path)}
                  className="px-2.5 py-1.5 rounded-lg text-xs text-left text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
