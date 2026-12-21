import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Calendar, CheckCircle2, Plus, Route, ShoppingBag, Trash2 } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { detectScheduleConflicts } from '../../services/scheduleConflictService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { TripItineraryItem } from '../../types/v13';
import { formatCurrency } from '../../utils/currency';

export function BuildYourTripPage() {
  const { locale } = useI18n();
  const navigate = useNavigate();
  const { db, currency, pushToast } = useAppStore();
  const { saveTripItinerary, addProductToCart } = useMarketplaceStore();
  const v13 = db?.marketplace?.v13;

  const baseItinerary = v13?.itineraries[0];
  const [items, setItems] = useState<TripItineraryItem[]>(baseItinerary?.items ?? []);
  const [budgetVnd, setBudgetVnd] = useState<number>(baseItinerary?.budgetVnd ?? 6500000);
  const [travelBufferMin, setTravelBufferMin] = useState(30);
  const [newDay, setNewDay] = useState(2);
  const [newStart, setNewStart] = useState('16:00');
  const [newEnd, setNewEnd] = useState('17:30');
  const [newTitle, setNewTitle] = useState('Trà chiều ngắm hoàng hôn');
  const [newArea, setNewArea] = useState('Trung tâm');
  const [newCost, setNewCost] = useState(220000);

  const conflicts = useMemo(
    () => detectScheduleConflicts(items, travelBufferMin),
    [items, travelBufferMin],
  );

  if (!v13 || !baseItinerary) return null;

  const totalEstimated = items.reduce((s, i) => s + i.estimatedCostVnd, 0);
  const days = [1, 2, 3];
  const overBudget = totalEstimated > budgetVnd;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setItems((prev) => [
      ...prev,
      {
        id: `it-custom-${Date.now()}`,
        day: newDay,
        startTime: newStart,
        endTime: newEnd,
        title: newTitle.trim(),
        category: 'EXPERIENCE',
        isPassive: false,
        participants: baseItinerary.participants,
        estimatedCostVnd: newCost,
        locationArea: newArea,
      },
    ]);
    pushToast('info', `Đã thêm "${newTitle}" vào Ngày ${newDay}.`);
  };

  const handleSave = () => {
    const res = saveTripItinerary({
      ...baseItinerary,
      budgetVnd,
      items,
      updatedAt: new Date().toISOString(),
    });
    pushToast('success', res.message);
  };

  const handlePushToCart = () => {
    let added = 0;
    items.forEach((it) => {
      if (it.productId) {
        const res = addProductToCart({
          productId: it.productId,
          quantity: 1,
          selectedValueIdsByGroup: {},
          startDate: baseItinerary.startDate,
          endDate: baseItinerary.startDate,
        });
        if (res.ok) added += 1;
      }
    });
    if (added > 0) {
      pushToast('success', `Đã thêm ${added} dịch vụ trong hành trình vào giỏ hàng.`);
      navigate(`/${locale}/cart`);
    } else {
      pushToast('info', 'Chưa có mục nào liên kết sản phẩm trực tiếp trong giỏ hàng.');
    }
  };

  return (
    <MarketplaceLayout>
      <div className="max-w-7xl mx-auto px-4 py-10 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0066FF] inline-flex items-center gap-1.5">
              <Route className="w-4 h-4" /> Build Your Trip · Trình lập hành trình thông minh
            </div>
            <h1 className="text-3xl font-bold tracking-tight mt-1">{baseItinerary.title}</h1>
            <p className="text-sm text-slate-500 mt-1">
              Tách biệt dịch vụ lưu trú/thuê xe xuyên đêm (passive) với lịch hẹn cố định (active) — không bao giờ báo trùng sai.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={handleSave} className="h-10 px-4 rounded-lg border border-slate-200 bg-white dark:bg-slate-900 text-xs font-semibold">
              Lưu hành trình
            </button>
            <button type="button" onClick={handlePushToCart} className="h-10 px-5 rounded-lg bg-[#FF681F] text-white text-xs font-semibold inline-flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4" /> Đẩy vào giỏ hàng
            </button>
          </div>
        </div>

        {/* Budget & Buffer Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Tổng dự kiến</div>
            <div className={`text-2xl font-bold tabular-nums mt-1 ${overBudget ? 'text-rose-600' : 'text-slate-900 dark:text-white'}`}>
              {formatCurrency(totalEstimated, currency)}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <label className="text-xs text-slate-500 block">Ngân sách mục tiêu (VND)</label>
            <input
              type="number"
              step={100000}
              value={budgetVnd}
              onChange={(e) => setBudgetVnd(Number(e.target.value))}
              className="mt-1 w-full text-lg font-bold tabular-nums bg-transparent outline-none"
            />
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <label className="text-xs text-slate-500 block">Đệm di chuyển (phút)</label>
            <input
              type="number"
              min={0}
              max={120}
              value={travelBufferMin}
              onChange={(e) => setTravelBufferMin(Number(e.target.value))}
              className="mt-1 w-full text-lg font-bold tabular-nums bg-transparent outline-none"
            />
          </div>
          <div className={`p-4 rounded-xl border ${conflicts.length === 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
            <div className="text-xs font-semibold">Kiểm tra xung đột lịch</div>
            <div className="text-lg font-bold mt-1 inline-flex items-center gap-1.5">
              {conflicts.length === 0 ? (
                <><CheckCircle2 className="w-5 h-5" /> Hợp lệ (0 xung đột)</>
              ) : (
                <><AlertTriangle className="w-5 h-5" /> {conflicts.length} cảnh báo</>
              )}
            </div>
          </div>
        </div>

        {/* Conflicts Notice */}
        {conflicts.length > 0 && (
          <div className="space-y-2">
            {conflicts.map((c, i) => (
              <div key={i} className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${c.severity === 'CONFLICT' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">{c.message}</div>
                  <div className="mt-0.5 opacity-80">Gợi ý dời giờ bắt đầu sang: {c.suggestedStartTime}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Timeline */}
          <div className="lg:col-span-8 space-y-6">
            {days.map((day) => {
              const dayItems = items.filter((it) => it.day === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
              return (
                <section key={day} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                  <h2 className="font-bold text-base inline-flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#0066FF]" /> Ngày {day} ({dayItems.length} hoạt động)
                  </h2>
                  {dayItems.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4">Chưa có lịch trình cho ngày này.</div>
                  ) : (
                    <div className="space-y-2.5">
                      {dayItems.map((it) => (
                        <div key={it.id} className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-bold text-[#0066FF]">{it.startTime}–{it.endTime}</span>
                              <span className="text-slate-500">{it.category}</span>
                              <span className="text-slate-400">· {it.locationArea}</span>
                              {it.isPassive && <span className="text-[10px] font-semibold text-emerald-700">(Nền / Passive)</span>}
                            </div>
                            <div className="font-semibold text-sm mt-0.5">{it.title}</div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-bold text-sm tabular-nums">{formatCurrency(it.estimatedCostVnd, currency)}</span>
                            <button
                              type="button"
                              onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                              className="p-1.5 text-slate-400 hover:text-rose-600"
                              aria-label="Xóa hoạt động"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {/* Add Activity Form */}
          <aside className="lg:col-span-4 space-y-4">
            <form onSubmit={handleAdd} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-bold text-sm inline-flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#0066FF]" /> Thêm hoạt động kiểm thử lịch
              </h3>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Tên hoạt động</label>
                <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Ngày</label>
                  <select value={newDay} onChange={(e) => setNewDay(Number(e.target.value))} className="w-full h-9 px-2 rounded-lg border border-slate-200 text-xs">
                    {days.map((d) => <option key={d} value={d}>Ngày {d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Bắt đầu</label>
                  <input type="time" value={newStart} onChange={(e) => setNewStart(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-slate-200 text-xs" />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Kết thúc</label>
                  <input type="time" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-slate-200 text-xs" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Khu vực</label>
                  <input value={newArea} onChange={(e) => setNewArea(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-slate-200 text-xs" />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Chi phí (VND)</label>
                  <input type="number" step={10000} value={newCost} onChange={(e) => setNewCost(Number(e.target.value))} className="w-full h-9 px-2 rounded-lg border border-slate-200 text-xs tabular-nums" />
                </div>
              </div>
              <button type="submit" className="w-full h-10 rounded-lg bg-[#0066FF] text-white text-xs font-semibold">
                Thêm vào lịch trình
              </button>
            </form>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
              Muốn đặt trực tiếp tại tổ hợp?{' '}
              <Link to={`/${locale}/p/roar-farm`} className="font-semibold text-[#0066FF] hover:underline">
                Mở ROAR Farm Đà Lạt →
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </MarketplaceLayout>
  );
}
