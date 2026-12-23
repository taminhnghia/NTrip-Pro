import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, Sparkles } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { useI18n } from '../hooks/useI18n';
import { useScopedData } from '../hooks/useScopedData';
import { askNaviPro, getSuggestedQuestions, type NaviProResponse } from '../services/naviProService';
import { generateNaviProInsightsV43 } from '../services/naviProV4Service';
import { useAppStore } from '../stores/useAppStore';

export const NaviProPage: React.FC = () => {
  const { t, locale, currency } = useI18n();
  const navigate = useNavigate();
  const db = useAppStore((s) => s.db);
  const { user, propertyIds } = useScopedData();
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<Array<{ question: string; response: NaviProResponse }>>([]);

  const v4Report = db?.multiService
    ? generateNaviProInsightsV43(db.multiService, {
        tenantScope: propertyIds.length > 0 ? `PROPERTIES:${propertyIds.length}` : 'ALL_DEMO_TENANTS',
      })
    : null;

  const handleAsk = (q: string) => {
    const text = q.trim();
    if (!text || !db || !user) return;
    const response = askNaviPro({
      question: text,
      db,
      roleCode: user.roleCode,
      locale,
      currency,
      permittedPropertyIds: propertyIds,
    });
    setHistory((prev) => [{ question: text, response }, ...prev]);
    setInput('');
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title={t('nav_navi_pro')}
        subtitle="Navi Pro Intelligence V4.3 — RULE_BASED_LOCAL grounded in persisted records (External AI disabled unless configured server-side)."
      />

      {v4Report && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[#0066FF] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Live Local Insights V{v4Report.engineVersion} ({v4Report.engine})
            </div>
            <span className="text-[11px] text-slate-500">
              {v4Report.periodLabel} · {v4Report.tenantScope} · {v4Report.commissionDiscrepanciesCount} comm. flag(s) · {v4Report.pendingSettlementsCount} settlement review(s)
            </span>
          </div>
          <p className="text-[11px] text-slate-500">{v4Report.externalAiNotice}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {v4Report.insights.map((ins) => (
              <div
                key={ins.id}
                className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">{ins.title}</span>
                  <span className="font-mono-num text-[11px] font-bold text-[#0066FF] shrink-0">{ins.metricLabel}</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{ins.explanation}</p>
                <div className="text-[10px] text-slate-500">
                  <strong>Action:</strong> {ins.recommendedAction}
                </div>
                <div className="text-[10px] text-slate-400">
                  Source: {ins.groundedSource} · Basis: {ins.calculationBasis}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk(input);
        }}
        className="flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Đặt câu hỏi về phòng trống, doanh thu, công suất, buồng phòng, bảo trì, hợp đồng..."
          className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
        />
        <button type="submit" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0066FF] text-white text-sm font-semibold hover:bg-blue-700">
          <Send className="w-4 h-4" /> Gửi
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {getSuggestedQuestions(locale).map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => handleAsk(q)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs hover:border-[#0066FF] hover:text-[#0066FF] transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {history.map((item, idx) => (
          <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="text-xs font-semibold text-[#0066FF] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> {item.question}
            </div>
            <p className="text-sm leading-relaxed">{item.response.answer}</p>

            {item.response.kpis && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {item.response.kpis.map((k) => (
                  <div key={k.label} className="rounded-lg bg-slate-50 dark:bg-slate-800 px-3 py-2">
                    <div className="text-[11px] text-slate-500">{k.label}</div>
                    <div className="text-sm font-bold tabular-nums">{k.value}</div>
                  </div>
                ))}
              </div>
            )}

            {item.response.table && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-t border-slate-100 dark:border-slate-800">
                  <thead>
                    <tr className="text-slate-500">
                      {item.response.table.headers.map((h) => (
                        <th key={h} className="py-2 pr-3 text-left font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {item.response.table.rows.map((r, ri) => (
                      <tr key={ri}>
                        {r.map((c, ci) => (
                          <td key={ci} className="py-2 pr-3 tabular-nums">{c}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {item.response.links && (
              <div className="flex flex-wrap gap-3 pt-1">
                {item.response.links.map((l) => (
                  <button key={l.path} type="button" onClick={() => navigate(l.path)} className="text-xs font-semibold text-[#0066FF] hover:underline">
                    {l.label} →
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
