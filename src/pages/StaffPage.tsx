import React from 'react';
import { PageHeader } from '../components/common/PageHeader';
import { useI18n } from '../hooks/useI18n';
import { ROLES } from '../permissions/rbac';
import { useAppStore } from '../stores/useAppStore';

export const StaffPage: React.FC = () => {
  const { t, locale } = useI18n();
  const db = useAppStore((s) => s.db);
  const employees = db?.employees ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t('nav_staff')} subtitle={`${employees.length} nhân sự · Hệ thống 20 vai trò phân quyền (RBAC)`} />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
              <tr>
                <th className="py-2.5 px-3 text-left">Nhân viên</th>
                <th className="py-2.5 px-3 text-left">Vai trò</th>
                <th className="py-2.5 px-3 text-left">Bộ phận</th>
                <th className="py-2.5 px-3 text-left">Ca trực</th>
                <th className="py-2.5 px-3 text-left">Email</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {employees.map((e) => (
                <tr key={e.id}>
                  <td className="py-2 px-3 font-medium">
                    {e.fullName} {e.isDemoAccount && <span className="ml-1 text-[10px] text-[#0066FF]">(Demo)</span>}
                  </td>
                  <td className="py-2 px-3">{e.roleCode} · {ROLES[e.roleCode]?.name[locale]}</td>
                  <td className="py-2 px-3 text-slate-500">{e.department}</td>
                  <td className="py-2 px-3 text-slate-500">{e.shift}</td>
                  <td className="py-2 px-3 text-slate-500">{e.email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <h2 className="text-sm font-semibold mb-3">Danh mục 20 vai trò cấu hình sẵn</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
          {Object.values(ROLES).map((r) => (
            <div key={r.code} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
              <div className="font-mono-num text-[11px] text-[#0066FF] font-semibold">{r.code} · {r.scope}</div>
              <div className="font-medium mt-0.5">{r.name[locale]}</div>
              <div className="text-[11px] text-slate-400 tabular-nums">{r.permissions.length} quyền</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
