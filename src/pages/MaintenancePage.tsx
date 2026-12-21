import React, { useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { useAppStore } from '../stores/useAppStore';
import type { MaintenanceCategory, PriorityLevel } from '../types/domain';
import { addDaysIso, todayIso } from '../utils/date';

export const MaintenancePage: React.FC = () => {
  const { t, money } = useI18n();
  const { maintenanceTickets, activeProperties, rooms } = useScopedData();
  const createTicket = useAppStore((s) => s.createMaintenanceTicket);
  const closeTicket = useAppStore((s) => s.closeMaintenanceTicket);
  const pushToast = useAppStore((s) => s.pushToast);

  const [showAdd, setShowAdd] = useState(false);
  const [propertyId, setPropertyId] = useState(activeProperties[0]?.id ?? '');
  const [roomId, setRoomId] = useState('');
  const [category, setCategory] = useState<MaintenanceCategory>('AIR_CONDITIONING');
  const [priority, setPriority] = useState<PriorityLevel>('HIGH');
  const [description, setDescription] = useState('');
  const [estimatedCost, setEstimatedCost] = useState(500000);
  const [blockRoom, setBlockRoom] = useState(false);

  const propRooms = rooms.filter((r) => r.propertyId === (propertyId || activeProperties[0]?.id));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetProp = propertyId || activeProperties[0]?.id;
    const room = propRooms.find((r) => r.id === roomId);
    const out = createTicket({
      propertyId: targetProp,
      roomId: roomId || undefined,
      areaName: room ? `Phòng ${room.roomNumber}` : 'Khu vực chung',
      category,
      priority,
      description: description || 'Kiểm tra thiết bị định kỳ',
      estimatedCostVnd: estimatedCost,
      blockRoom,
      blockStartDate: todayIso(),
      blockEndDate: addDaysIso(todayIso(), 2),
    });
    pushToast(out.ok ? 'success' : 'error', out.message);
    if (out.ok) {
      setShowAdd(false);
      setDescription('');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav_maintenance')}
        subtitle={`${maintenanceTickets.length} phiếu bảo trì · Tự động khóa/mở tồn kho phòng khi đóng phiếu`}
        actions={
          <button type="button" onClick={() => setShowAdd(!showAdd)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700">
            <Plus className="w-3.5 h-3.5" /> Tạo phiếu bảo trì
          </button>
        }
      />

      {showAdd && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid sm:grid-cols-3 gap-3 text-xs">
          <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
            {activeProperties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
            <option value="">Khu vực chung (không khóa phòng)</option>
            {propRooms.map((r) => <option key={r.id} value={r.id}>Phòng {r.roomNumber}</option>)}
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value as MaintenanceCategory)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
            {['AIR_CONDITIONING', 'ELECTRICAL', 'WATER', 'PLUMBING', 'SMART_LOCK', 'INTERNET', 'FURNITURE'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Mô tả sự cố..." className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2" />
          <input type="number" step={50000} value={estimatedCost} onChange={(e) => setEstimatedCost(Number(e.target.value))} placeholder="Chi phí dự kiến" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 font-mono-num" />
          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={blockRoom} onChange={(e) => setBlockRoom(e.target.checked)} className="rounded" />
              <span>Khóa bán phòng 2 ngày (kiểm tra xung đột booking)</span>
            </label>
            <div className="flex items-center gap-2">
              <select value={priority} onChange={(e) => setPriority(e.target.value as PriorityLevel)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5">
                <option value="NORMAL">NORMAL</option>
                <option value="HIGH">HIGH</option>
                <option value="URGENT">URGENT</option>
              </select>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#0066FF] text-white font-semibold">Lưu phiếu</button>
            </div>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3 text-left">Mã</th>
                <th className="py-2.5 px-3 text-left">Khu vực</th>
                <th className="py-2.5 px-3 text-left">Hạng mục / Mô tả</th>
                <th className="py-2.5 px-3 text-left">Ưu tiên</th>
                <th className="py-2.5 px-3 text-right">Dự kiến</th>
                <th className="py-2.5 px-3 text-left">{t('status')}</th>
                <th className="py-2.5 px-3 text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {maintenanceTickets.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 px-3 font-mono-num text-[#0066FF]">{m.ticketNumber}</td>
                  <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                    {m.areaName}
                    {m.inventoryBlockId && m.status !== 'CLOSED' && <span className="ml-1.5 text-[10px] text-orange-600">(Khóa phòng)</span>}
                  </td>
                  <td className="py-2.5 px-3 max-w-[320px] truncate">{m.description}</td>
                  <td className="py-2.5 px-3"><StatusBadge status={m.priority} compact /></td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{money(m.estimatedCostVnd)}</td>
                  <td className="py-2.5 px-3"><StatusBadge status={m.status} compact /></td>
                  <td className="py-2.5 px-3 text-right">
                    {m.status !== 'CLOSED' && (
                      <button
                        type="button"
                        onClick={() => {
                          const out = closeTicket(m.id);
                          pushToast(out.ok ? 'success' : 'error', out.message);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold hover:opacity-90"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Đóng phiếu
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
