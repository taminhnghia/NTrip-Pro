import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Globe, Plus } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { useAppStore } from '../stores/useAppStore';
import type { Property, PropertyTypeCode } from '../types/domain';

function computeCompletionScore(p: Property): number {
  const checks = [
    Boolean(p.name),
    Boolean(p.address),
    Boolean(p.phone),
    Boolean(p.email),
    Boolean(p.checkInTime),
    Boolean(p.checkOutTime),
    Boolean(p.cancellationPolicy),
    p.amenities.length > 0,
    Boolean(p.description),
    Boolean(p.ownerIds.length > 0),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

export const PropertiesPage: React.FC = () => {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const { permittedProperties, companies } = useScopedData();
  const db = useAppStore((s) => s.db);
  const createProperty = useAppStore((s) => s.createProperty);
  const toggleNTripPublish = useAppStore((s) => s.toggleNTripPublish);
  const pushToast = useAppStore((s) => s.pushToast);

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState('Đà Nẵng');
  const [type, setType] = useState<PropertyTypeCode>('PT03');
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? 'comp-horizon');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const out = createProperty({ name: name.trim(), city, propertyType: type, companyId });
    pushToast(out.ok ? 'success' : 'error', out.message);
    if (out.ok) {
      setName('');
      setShowAdd(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav_properties')}
        subtitle={`${permittedProperties.length} cơ sở trong phạm vi truy cập`}
        actions={
          <button type="button" onClick={() => setShowAdd(!showAdd)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700">
            <Plus className="w-3.5 h-3.5" /> Thêm cơ sở
          </button>
        }
      />

      {showAdd && (
        <form onSubmit={handleCreate} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid sm:grid-cols-4 gap-3">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên cơ sở lưu trú mới" className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs" />
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Thành phố" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs" />
          <select value={type} onChange={(e) => setType(e.target.value as PropertyTypeCode)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
            <option value="PT01">PT01 - Homestay</option>
            <option value="PT02">PT02 - Villa</option>
            <option value="PT03">PT03 - Hotel</option>
            <option value="PT04">PT04 - Boutique Hotel</option>
            <option value="PT05">PT05 - Resort</option>
            <option value="PT09">PT09 - Hostel</option>
          </select>
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg">{t('cancel')}</button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0066FF] text-white rounded-lg">{t('save')}</button>
          </div>
        </form>
      )}

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {permittedProperties.map((p) => {
          const roomCount = db?.physicalRooms.filter((r) => r.propertyId === p.id).length ?? 0;
          const score = computeCompletionScore(p);
          return (
            <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
              {p.imageUrl ? (
                <img src={p.imageUrl} alt={p.name} referrerPolicy="no-referrer" className="h-36 w-full object-cover" />
              ) : (
                <div className="h-24 bg-[#10233F] text-white/80 flex items-center justify-center">
                  <Building2 className="w-7 h-7" />
                </div>
              )}
              <div className="p-4 flex-1 flex flex-col gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono-num text-slate-500">{p.code} · {p.propertyType}</span>
                    <StatusBadge status={p.ntripListingStatus} compact />
                  </div>
                  <h3 className="text-sm font-semibold mt-1">{p.name}</h3>
                  <p className="text-xs text-slate-500">{p.city} · {p.managementModel.replace('_', ' ')}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div><div className="text-slate-400 text-[10px]">Phòng</div><div className="font-semibold tabular-nums">{roomCount}</div></div>
                  <div><div className="text-slate-400 text-[10px]">Đánh giá</div><div className="font-semibold tabular-nums">{p.rating} / 5</div></div>
                  <div><div className="text-slate-400 text-[10px]">Hồ sơ</div><div className="font-semibold tabular-nums">{score}%</div></div>
                </div>

                <div className="flex items-center gap-2 mt-auto pt-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/${locale}/room-board`)}
                    className="flex-1 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-[#0066FF]"
                  >
                    Sơ đồ phòng
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const out = toggleNTripPublish(p.id);
                      pushToast(out.ok ? 'success' : 'error', out.message);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0066FF]/10 text-[#0066FF] text-xs font-semibold hover:bg-[#0066FF]/20"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    {p.ntripListingStatus === 'PUBLISHED' ? 'Tạm dừng' : 'Đăng NTrip'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
