import { useState } from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';

export function DistributionCenterPage() {
  const { db, pushToast } = useAppStore();
  const { adminReassignDistribution, processExpiredRequests } = useMarketplaceStore();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState<string>('');
  const [targetPartnerId, setTargetPartnerId] = useState<string>('');

  const mkt = db?.marketplace;
  if (!mkt) return null;

  const filtered = mkt.distributionRequests.filter((r) => statusFilter === 'ALL' || r.status === statusFilter).slice(0, 40);
  const selected = filtered.find((r) => r.id === selectedId) ?? filtered[0];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Trung tâm điều phối & Smart Matching</h1>
            <p className="text-sm text-slate-500 mt-1">
              Trọng số chấm điểm xác định (100%): Phù hợp 25% · Giá 20% · Chất lượng 15% · Khoảng cách 10% · Phản hồi 10% · Hoàn thành 10% · Hủy 5% · Công bằng 5%.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const expired = processExpiredRequests();
              pushToast('info', `Đã quét quá hạn SLA: ${expired} yêu cầu chuyển sang EXPIRED.`);
            }}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-slate-300 bg-white dark:bg-slate-900 text-xs font-semibold shrink-0"
          >
            <Clock className="w-4 h-4" /> Quét quá hạn phản hồi
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {['ALL', 'WAITING_PARTNER', 'REASSIGNED', 'REJECTED', 'EXPIRED', 'ACCEPTED', 'CONFIRMED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${statusFilter === st ? 'bg-[#0066FF] text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-2 max-h-[650px] overflow-y-auto pr-1">
            {filtered.map((req) => (
              <button
                key={req.id}
                type="button"
                onClick={() => setSelectedId(req.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors bg-white dark:bg-slate-900 ${selected?.id === req.id ? 'border-[#0066FF] ring-1 ring-[#0066FF]/30' : 'border-slate-200 dark:border-slate-800'}`}
              >
                <div className="flex justify-between items-center text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{req.requestNumber}</span>
                  <span className="font-semibold text-[#0066FF]">{req.status}</span>
                </div>
                <div className="font-semibold text-sm mt-1">{req.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {req.distributionMode} · {req.assignedPartnerName ?? 'Chưa gán'}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {selected && (
              <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
                <div className="flex flex-wrap justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="font-mono text-xs text-slate-500">{selected.requestNumber} · SLA {selected.responseDeadlineMinutes} phút</div>
                    <h2 className="text-lg font-bold mt-0.5">{selected.title}</h2>
                    <div className="text-xs text-slate-500 mt-0.5">Khách: {selected.customerName} · Đồng ý tự động gán: {selected.autoAssignConsent ? 'Có' : 'Không'}</div>
                  </div>
                  <div className="text-sm font-bold text-[#0066FF]">{selected.status}</div>
                </div>

                {/* Matching Candidates Breakdown */}
                <div>
                  <h3 className="font-bold text-sm mb-3">Bảng xếp hạng ứng viên phù hợp</h3>
                  <div className="space-y-2.5">
                    {selected.candidates.slice(0, 5).map((cand) => (
                      <div key={cand.partnerId} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-sm">{cand.partnerName}</span>
                          <span className="font-bold text-base tabular-nums text-[#0066FF]">{cand.totalScore} / 100</span>
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1 text-[10px] text-slate-500 tabular-nums">
                          <span>Match {cand.breakdown.matchScore}</span>
                          <span>Price {cand.breakdown.priceScore}</span>
                          <span>Qual {cand.breakdown.qualityScore}</span>
                          <span>Dist {cand.breakdown.distanceScore}</span>
                          <span>Resp {cand.breakdown.responseScore}</span>
                          <span>Full {cand.breakdown.fulfillmentScore}</span>
                          <span>Canc {cand.breakdown.cancellationScore}</span>
                          <span>Fair {cand.breakdown.fairnessScore}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Manual Reassignment */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                  <select
                    value={targetPartnerId}
                    onChange={(e) => setTargetPartnerId(e.target.value)}
                    className="flex-1 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="">Chọn đối tác để điều phối thủ công...</option>
                    {mkt.partners.filter((p) => p.approvalStatus === 'APPROVED' && p.categories.includes(selected.category)).map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.city})</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!targetPartnerId}
                    onClick={() => {
                      const res = adminReassignDistribution(selected.id, targetPartnerId);
                      pushToast(res.ok ? 'success' : 'error', res.message);
                    }}
                    className="h-10 px-4 rounded-lg bg-[#10233F] disabled:bg-slate-300 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Điều phối lại
                  </button>
                </div>

                {/* Audit Trail */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <h3 className="font-bold text-sm">Lịch sử kiểm toán điều phối</h3>
                  {selected.auditTrail.map((a) => (
                    <div key={a.id} className="text-xs text-slate-600 dark:text-slate-300 flex gap-2">
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">{a.timestamp.slice(11, 16)}</span>
                      <span><strong>{a.actor}:</strong> {a.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
