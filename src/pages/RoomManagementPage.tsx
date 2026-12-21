import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { useAppStore } from '../stores/useAppStore';

interface RoomManagementPageProps {
  mode: 'ROOM_TYPES' | 'ROOMS' | 'BEDS';
}

export const RoomManagementPage: React.FC<RoomManagementPageProps> = ({ mode }) => {
  const { t, money } = useI18n();
  const { activeProperties, roomTypes, rooms, beds } = useScopedData();
  const bulkCreateRooms = useAppStore((s) => s.bulkCreateRooms);
  const pushToast = useAppStore((s) => s.pushToast);

  const [bulkPropId, setBulkPropId] = useState(activeProperties[0]?.id ?? '');
  const [bulkRtId, setBulkRtId] = useState(roomTypes[0]?.id ?? '');
  const [floor, setFloor] = useState(5);
  const [startNum, setStartNum] = useState(501);
  const [endNum, setEndNum] = useState(505);

  const handleBulk = (e: React.FormEvent) => {
    e.preventDefault();
    const targetProp = bulkPropId || activeProperties[0]?.id;
    const targetRt = roomTypes.find((rt) => rt.propertyId === targetProp)?.id || bulkRtId;
    if (!targetProp || !targetRt) return;
    const out = bulkCreateRooms({ propertyId: targetProp, roomTypeId: targetRt, floor, startNumber: startNum, endNumber: endNum });
    pushToast(out.ok ? 'success' : 'error', out.message);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={mode === 'ROOM_TYPES' ? t('nav_room_types') : mode === 'BEDS' ? t('nav_beds') : t('nav_rooms')}
        subtitle={
          mode === 'ROOM_TYPES'
            ? `${roomTypes.length} hạng phòng`
            : mode === 'BEDS'
              ? `${beds.length} giường dorm đặt lẻ (City Hostel Hà Nội)`
              : `${rooms.length} phòng vật lý`
        }
      />

      {mode === 'ROOMS' && (
        <form onSubmit={handleBulk} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Cơ sở</label>
            <select value={bulkPropId} onChange={(e) => setBulkPropId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5">
              {activeProperties.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Tầng</label>
            <input type="number" value={floor} onChange={(e) => setFloor(Number(e.target.value))} className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 tabular-nums" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Từ số</label>
            <input type="number" value={startNum} onChange={(e) => setStartNum(Number(e.target.value))} className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 font-mono-num" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Đến số</label>
            <input type="number" value={endNum} onChange={(e) => setEndNum(Number(e.target.value))} className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 font-mono-num" />
          </div>
          <button type="submit" className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#0066FF] text-white font-semibold hover:bg-blue-700">
            <Plus className="w-3.5 h-3.5" /> Tạo phòng hàng loạt
          </button>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          {mode === 'ROOM_TYPES' && (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-left">Mã</th>
                  <th className="py-2.5 px-3 text-left">Tên hạng phòng</th>
                  <th className="py-2.5 px-3 text-left">Diện tích / Giường</th>
                  <th className="py-2.5 px-3 text-right">Khách tối đa</th>
                  <th className="py-2.5 px-3 text-right">Giá chuẩn</th>
                  <th className="py-2.5 px-3 text-right">Cuối tuần</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {roomTypes.map((rt) => (
                  <tr key={rt.id}>
                    <td className="py-2.5 px-3 font-mono-num text-[#0066FF]">{rt.code}</td>
                    <td className="py-2.5 px-3 font-medium">{rt.name}</td>
                    <td className="py-2.5 px-3 text-slate-500">{rt.areaSqm}m² · {rt.bedConfig}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{rt.maxTotalGuests}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium">{money(rt.basePriceVnd)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{money(rt.weekendPriceVnd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {mode === 'ROOMS' && (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-left">Số phòng</th>
                  <th className="py-2.5 px-3 text-left">Tầng</th>
                  <th className="py-2.5 px-3 text-left">Lưu trú</th>
                  <th className="py-2.5 px-3 text-left">Buồng phòng</th>
                  <th className="py-2.5 px-3 text-left">Vận hành</th>
                  <th className="py-2.5 px-3 text-left">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rooms.slice(0, 100).map((rm) => (
                  <tr key={rm.id}>
                    <td className="py-2 px-3 font-mono-num font-semibold">{rm.roomNumber}</td>
                    <td className="py-2 px-3 tabular-nums">T{rm.floor}</td>
                    <td className="py-2 px-3"><StatusBadge status={rm.occupancyStatus} compact /></td>
                    <td className="py-2 px-3"><StatusBadge status={rm.housekeepingStatus} compact /></td>
                    <td className="py-2 px-3"><StatusBadge status={rm.operationalStatus} compact /></td>
                    <td className="py-2 px-3 text-slate-500">{rm.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {mode === 'BEDS' && (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-left">Mã giường</th>
                  <th className="py-2.5 px-3 text-left">Mô tả</th>
                  <th className="py-2.5 px-3 text-left">Vị trí</th>
                  <th className="py-2.5 px-3 text-right">Giá / đêm</th>
                  <th className="py-2.5 px-3 text-left">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {beds.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 px-3 font-mono-num font-semibold text-[#0066FF]">{b.bedCode}</td>
                    <td className="py-2 px-3">{b.label}</td>
                    <td className="py-2 px-3">{b.position}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{money(b.priceVnd)}</td>
                    <td className="py-2 px-3"><StatusBadge status={b.occupancyStatus} compact /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
