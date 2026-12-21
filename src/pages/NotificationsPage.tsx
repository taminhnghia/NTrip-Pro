import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCheck } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { useAppStore } from '../stores/useAppStore';

export const NotificationsPage: React.FC<{ showAudit?: boolean }> = ({ showAudit = false }) => {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const { notifications, auditLogs } = useScopedData();
  const markRead = useAppStore((s) => s.markNotificationRead);
  const markAllRead = useAppStore((s) => s.markAllNotificationsRead);

  return (
    <div className="space-y-5">
      <PageHeader
        title={showAudit ? t('nav_activity') : t('nav_notifications')}
        subtitle={showAudit ? `${auditLogs.length} bản ghi nhật ký thao tác` : `${notifications.filter((n) => !n.read).length} thông báo chưa đọc`}
        actions={
          !showAudit && (
            <button type="button" onClick={markAllRead} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-[#0066FF]">
              <CheckCheck className="w-3.5 h-3.5" /> Đánh dấu tất cả đã đọc
            </button>
          )
        }
      />

      {!showAudit ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                markRead(n.id);
                if (n.link) navigate(`/${locale}${n.link}`);
              }}
              className={`p-4 flex items-start justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${!n.read ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}
            >
              <div>
                <div className="text-sm font-medium">{n.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{n.message}</div>
                <div className="text-[11px] text-slate-400 mt-1 tabular-nums">{n.createdAt.slice(0, 16).replace('T', ' ')}</div>
              </div>
              <StatusBadge status={n.priority} compact />
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 text-left">Thời gian</th>
                  <th className="py-2.5 px-3 text-left">Người thực hiện</th>
                  <th className="py-2.5 px-3 text-left">Vai trò</th>
                  <th className="py-2.5 px-3 text-left">Thao tác</th>
                  <th className="py-2.5 px-3 text-left">Nội dung</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 px-3 tabular-nums text-slate-500 whitespace-nowrap">{a.timestamp.slice(0, 16).replace('T', ' ')}</td>
                    <td className="py-2 px-3 font-medium">{a.userName}</td>
                    <td className="py-2 px-3 font-mono-num text-slate-500">{a.userRole}</td>
                    <td className="py-2 px-3 font-medium text-[#0066FF]">{a.action}</td>
                    <td className="py-2 px-3">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
