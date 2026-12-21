import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Save } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { useI18n } from '../hooks/useI18n';
import { clearOnboardingDraft, loadOnboardingDraft, saveOnboardingDraft } from '../repositories/demoDb';
import { useAppStore } from '../stores/useAppStore';
import type { OnboardingDraft, OperatingMode, PropertyTypeCode } from '../types/domain';

const STEPS = [
  'Company Info',
  'Business Type',
  'Property Info',
  'Room Types',
  'Physical Rooms',
  'Default Pricing',
  'Policies',
  'Staff & Roles',
  'Review',
  'Launch',
];

const DEFAULT_DRAFT: OnboardingDraft = {
  currentStep: 1,
  companyName: 'Saigon Boutique Hospitality Demo',
  taxCode: '0319999888',
  operatingMode: 'INDIVIDUAL',
  propertyType: 'PT04',
  propertyName: 'NTrip Demo Heritage Villa',
  city: 'Đà Lạt',
  address: '25 Quang Trung, Phường 9',
  roomTypeName: 'Deluxe Garden Suite',
  roomTypeBasePrice: 1400000,
  roomPrefix: '1',
  roomCount: 5,
  checkInTime: '14:00',
  checkOutTime: '12:00',
  cancellationPolicy: 'Miễn phí hủy trước 48 giờ.',
  managerName: 'Nguyễn Minh Quân',
  managerEmail: 'manager@heritage-demo.vn',
  updatedAt: new Date().toISOString(),
};

export const OnboardingPage: React.FC = () => {
  const { t, locale, money } = useI18n();
  const navigate = useNavigate();
  const db = useAppStore((s) => s.db);
  const createProperty = useAppStore((s) => s.createProperty);
  const createRoomType = useAppStore((s) => s.createRoomType);
  const bulkCreateRooms = useAppStore((s) => s.bulkCreateRooms);
  const pushToast = useAppStore((s) => s.pushToast);

  const [draft, setDraft] = useState<OnboardingDraft>(() => loadOnboardingDraft() ?? DEFAULT_DRAFT);

  const update = (patch: Partial<OnboardingDraft>) => {
    const next = { ...draft, ...patch, updatedAt: new Date().toISOString() };
    setDraft(next);
    saveOnboardingDraft(next);
  };

  const handleComplete = () => {
    const companyId = db?.companies[0]?.id ?? 'comp-horizon';
    const propRes = createProperty({
      name: draft.propertyName,
      city: draft.city,
      address: draft.address,
      propertyType: draft.propertyType,
      companyId,
      checkInTime: draft.checkInTime,
      checkOutTime: draft.checkOutTime,
      cancellationPolicy: draft.cancellationPolicy,
    });
    if (propRes.ok && propRes.id) {
      const rtRes = createRoomType({
        companyId,
        propertyId: propRes.id,
        code: 'DLX',
        name: draft.roomTypeName,
        description: draft.roomTypeName,
        maxAdults: 2,
        maxChildren: 1,
        maxTotalGuests: 3,
        includedGuests: 2,
        bedConfig: '1 King',
        extraBedAllowed: true,
        extraBedPriceVnd: 300000,
        areaSqm: 32,
        bathrooms: 1,
        bedrooms: 1,
        viewType: 'Garden View',
        basePriceVnd: draft.roomTypeBasePrice,
        weekendPriceVnd: Math.round(draft.roomTypeBasePrice * 1.2),
        minStay: 1,
        maxStay: 30,
        cancellationPolicy: draft.cancellationPolicy,
      });
      if (rtRes.ok && rtRes.id) {
        const start = Number(draft.roomPrefix) * 100 + 1;
        bulkCreateRooms({
          propertyId: propRes.id,
          roomTypeId: rtRes.id,
          floor: Number(draft.roomPrefix) || 1,
          startNumber: start,
          endNumber: start + Math.max(1, draft.roomCount) - 1,
        });
      }
      clearOnboardingDraft();
      pushToast('success', `Đã thiết lập cơ sở ${draft.propertyName} thành công.`);
      navigate(`/${locale}/properties/${propRes.id}`);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageHeader
        title={t('nav_onboarding')}
        subtitle="Quy trình 10 bước khởi tạo cơ sở lưu trú mới (tự động lưu nháp)."
        actions={
          <button
            type="button"
            onClick={() => {
              saveOnboardingDraft(draft);
              pushToast('info', 'Đã lưu bản nháp thiết lập.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-[#0066FF]"
          >
            <Save className="w-3.5 h-3.5" /> Lưu nháp
          </button>
        }
      />

      {/* Step Indicator */}
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
        {STEPS.map((label, idx) => {
          const stepNum = idx + 1;
          const active = draft.currentStep === stepNum;
          const done = draft.currentStep > stepNum;
          return (
            <button
              key={label}
              type="button"
              onClick={() => update({ currentStep: stepNum })}
              className={`px-2 py-2 rounded-lg text-[10px] font-medium border text-center transition-colors ${
                active
                  ? 'bg-[#0066FF] border-[#0066FF] text-white'
                  : done
                    ? 'bg-emerald-500/10 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500'
              }`}
            >
              <div className="tabular-nums font-bold flex items-center justify-center gap-0.5">
                {done ? <Check className="w-3 h-3" /> : stepNum}
              </div>
              <div className="hidden sm:block truncate mt-0.5">{label}</div>
            </button>
          );
        })}
      </div>

      {/* Form Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="text-base font-semibold">
          Bước {draft.currentStep}/10: {STEPS[draft.currentStep - 1]}
        </h2>

        {draft.currentStep === 1 && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Tên công ty</label>
              <input value={draft.companyName} onChange={(e) => update({ companyName: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Mã số thuế (Demo)</label>
              <input value={draft.taxCode} onChange={(e) => update({ taxCode: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
          </div>
        )}

        {draft.currentStep === 2 && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Mô hình vận hành</label>
              <select value={draft.operatingMode} onChange={(e) => update({ operatingMode: e.target.value as OperatingMode })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                <option value="INDIVIDUAL">Cơ sở đơn lẻ</option>
                <option value="MULTI_PROPERTY">Đa cơ sở</option>
                <option value="HOTEL_CHAIN">Chuỗi khách sạn</option>
                <option value="MULTI_OWNER_MANAGEMENT">Quản lý nhiều chủ sở hữu</option>
                <option value="MASTER_LEASE">Thuê khoán đầu vào</option>
                <option value="REVENUE_SHARE">Chia sẻ doanh thu</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Loại hình lưu trú</label>
              <select value={draft.propertyType} onChange={(e) => update({ propertyType: e.target.value as PropertyTypeCode })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                <option value="PT01">PT01 - Homestay</option>
                <option value="PT02">PT02 - Villa</option>
                <option value="PT03">PT03 - Hotel</option>
                <option value="PT04">PT04 - Boutique Hotel</option>
                <option value="PT05">PT05 - Resort</option>
                <option value="PT09">PT09 - Hostel</option>
                <option value="PT12">PT12 - Bungalow</option>
                <option value="PT13">PT13 - Farmstay</option>
              </select>
            </div>
          </div>
        )}

        {draft.currentStep === 3 && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Tên cơ sở lưu trú</label>
              <input value={draft.propertyName} onChange={(e) => update({ propertyName: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Thành phố / Điểm đến</label>
              <input value={draft.city} onChange={(e) => update({ city: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Địa chỉ</label>
              <input value={draft.address} onChange={(e) => update({ address: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
          </div>
        )}

        {draft.currentStep === 4 && (
          <div>
            <label className="block text-xs font-medium mb-1">Tên hạng phòng đầu tiên</label>
            <input value={draft.roomTypeName} onChange={(e) => update({ roomTypeName: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
          </div>
        )}

        {draft.currentStep === 5 && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Tầng</label>
              <input type="number" min={1} max={20} value={draft.roomPrefix} onChange={(e) => update({ roomPrefix: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Số lượng phòng cần tạo</label>
              <input type="number" min={1} max={50} value={draft.roomCount} onChange={(e) => update({ roomCount: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
          </div>
        )}

        {draft.currentStep === 6 && (
          <div>
            <label className="block text-xs font-medium mb-1">Giá cơ bản mỗi đêm (VND)</label>
            <input type="number" step={50000} value={draft.roomTypeBasePrice} onChange={(e) => update({ roomTypeBasePrice: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono-num" />
            <p className="text-xs text-slate-500 mt-1">Hiển thị: {money(draft.roomTypeBasePrice)}</p>
          </div>
        )}

        {draft.currentStep === 7 && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Giờ nhận phòng</label>
              <input value={draft.checkInTime} onChange={(e) => update({ checkInTime: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Giờ trả phòng</label>
              <input value={draft.checkOutTime} onChange={(e) => update({ checkOutTime: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Chính sách hủy</label>
              <input value={draft.cancellationPolicy} onChange={(e) => update({ cancellationPolicy: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
          </div>
        )}

        {draft.currentStep === 8 && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Người quản lý cơ sở</label>
              <input value={draft.managerName} onChange={(e) => update({ managerName: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input type="email" value={draft.managerEmail} onChange={(e) => update({ managerEmail: e.target.value })} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            </div>
          </div>
        )}

        {draft.currentStep >= 9 && (
          <div className="space-y-2 text-sm">
            <div className="grid sm:grid-cols-2 gap-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60">
              <div><span className="text-slate-500">Cơ sở:</span> <strong>{draft.propertyName}</strong></div>
              <div><span className="text-slate-500">Thành phố:</span> <strong>{draft.city}</strong></div>
              <div><span className="text-slate-500">Loại hình:</span> <strong>{draft.propertyType}</strong></div>
              <div><span className="text-slate-500">Hạng phòng:</span> <strong>{draft.roomTypeName}</strong></div>
              <div><span className="text-slate-500">Số phòng tạo:</span> <strong className="tabular-nums">{draft.roomCount}</strong></div>
              <div><span className="text-slate-500">Giá mặc định:</span> <strong className="tabular-nums">{money(draft.roomTypeBasePrice)}</strong></div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            disabled={draft.currentStep === 1}
            onClick={() => update({ currentStep: Math.max(1, draft.currentStep - 1) })}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> {t('previous')}
          </button>

          {draft.currentStep < 10 ? (
            <div className="flex items-center gap-2">
              {draft.currentStep === 8 && (
                <button
                  type="button"
                  onClick={() => update({ currentStep: 9 })}
                  className="px-3 py-2 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  {t('skip')}
                </button>
              )}
              <button
                type="button"
                onClick={() => update({ currentStep: Math.min(10, draft.currentStep + 1) })}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700"
              >
                {t('next')} <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleComplete}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700"
            >
              <Check className="w-3.5 h-3.5" /> Hoàn tất & Tạo cơ sở
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
