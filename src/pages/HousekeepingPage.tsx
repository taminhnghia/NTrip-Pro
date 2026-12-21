import React, { useMemo, useState } from 'react';
import { Check, Play } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { hasPermission } from '../permissions/rbac';
import { useAppStore } from '../stores/useAppStore';

export const HousekeepingPage: React.FC = () => {
  const { t } = useI18n();
  const { user, housekeepingTasks } = useScopedData();
  const updateTask = useAppStore((s) => s.updateHousekeepingTask);
  const pushToast = useAppStore((s) => s.pushToast);

  const [statusFilter, setStatusFilter] = useState('OPEN');
  const canApprove = !user || hasPermission(user.roleCode, 'approve_inspection');

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return housekeepingTasks;
    if (statusFilter === 'OPEN') return housekeepingTasks.filter((h) => h.status !== 'APPROVED');
    return housekeepingTasks.filter((h) => h.status === statusFilter);
  }, [housekeepingTasks, statusFilter]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav_housekeeping')}
        subtitle={`Hiển thị ${filtered.length}/${housekeepingTasks.length} công việc · Tự động tạo việc khi khách check-out`}
      />

      <div className="flex flex-wrap gap-1.5">
        {([
          ['OPEN', 'Chưa hoàn tất'],
          ['PENDING', 'Chờ xử lý'],
          ['IN_PROGRESS', 'Đang dọn'],
          ['INSPECTION', 'Chờ duyệt kiểm tra'],
          ['APPROVED', 'Đã duyệt sạch'],
          ['ALL', 'Tất cả'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusFilter(key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              statusFilter === key
                ? 'bg-[#10233F] border-[#10233F] text-white dark:bg-[#0066FF] dark:border-[#0066FF]'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.slice(0, 48).map((task) => (
          <div key={task.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-bold font-mono-num">Phòng {task.roomNumber}</div>
                <div className="text-xs text-slate-500">{task.taskType.replace(/_/g, ' ')}</div>
              </div>
              <StatusBadge status={task.status} compact />
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-400">
              Phụ trách: <span className="font-medium text-[#172B4D] dark:text-slate-200">{task.assignedToName}</span>
            </div>

            <div className="space-y-1">
              {task.checklist.map((c) => (
                <div key={c.id} className="text-[11px] flex items-center gap-1.5 text-slate-500">
                  <Check className={`w-3 h-3 ${c.done ? 'text-emerald-600' : 'text-slate-300'}`} />
                  <span className={c.done ? 'line-through' : ''}>{c.label}</span>
                </div>
              ))}
            </div>

            <div className="flex gap-2 mt-auto pt-2 border-t border-slate-100 dark:border-slate-800">
              {(task.status === 'PENDING' || task.status === 'ASSIGNED' || task.status === 'REOPENED') && (
                <button
                  type="button"
                  onClick={() => {
                    const out = updateTask(task.id, 'IN_PROGRESS');
                    pushToast(out.ok ? 'success' : 'error', out.message);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold hover:opacity-90"
                >
                  <Play className="w-3 h-3" /> Bắt đầu dọn
                </button>
              )}
              {task.status === 'IN_PROGRESS' && (
                <button
                  type="button"
                  onClick={() => {
                    const out = updateTask(task.id, 'INSPECTION');
                    pushToast(out.ok ? 'success' : 'error', out.message);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700"
                >
                  <Check className="w-3 h-3" /> Hoàn tất dọn
                </button>
              )}
              {(task.status === 'INSPECTION' || task.status === 'COMPLETED') && (
                <button
                  type="button"
                  disabled={!canApprove}
                  onClick={() => {
                    const out = updateTask(task.id, 'APPROVED');
                    pushToast(out.ok ? 'success' : 'error', out.message);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold disabled:opacity-40"
                  title={!canApprove ? 'Cần quyền Quản lý hoặc Trưởng buồng phòng để duyệt' : ''}
                >
                  <Check className="w-3 h-3" /> Duyệt phòng sạch
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
