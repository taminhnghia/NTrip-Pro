import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, Sparkles, X } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { useScopedData } from '../../hooks/useScopedData';
import { askNaviPro, getSuggestedQuestions, type NaviProResponse } from '../../services/naviProService';
import { useAppStore } from '../../stores/useAppStore';

export const NaviProFloating: React.FC = () => {
  const open = useAppStore((s) => s.naviWidgetOpen);
  const setOpen = useAppStore((s) => s.setNaviWidgetOpen);
  const db = useAppStore((s) => s.db);
  const { locale, currency } = useI18n();
  const { user, propertyIds } = useScopedData();
  const navigate = useNavigate();

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text?: string; res?: NaviProResponse }>>([]);

  if (!open || !db || !user) return null;

  const send = (questionText: string) => {
    const q = questionText.trim();
    if (!q) return;
    const res = askNaviPro({
      question: q,
      db,
      roleCode: user.roleCode,
      locale,
      currency,
      permittedPropertyIds: propertyIds,
    });
    setMessages((prev) => [...prev, { role: 'user', text: q }, { role: 'assistant', res }]);
    setInput('');
  };

  return (
    <div className="fixed bottom-16 md:bottom-5 right-4 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg flex flex-col max-h-[520px] no-print">
      <div className="flex items-center justify-between px-4 py-3 bg-[#10233F] text-white rounded-t-xl">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#00B8A9]" />
          <span className="text-sm font-semibold">Navi Pro</span>
          <span className="text-[11px] text-slate-300">Demo</span>
        </div>
        <button type="button" onClick={() => setOpen(false)} className="text-slate-300 hover:text-white" aria-label="Close Navi Pro">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {messages.length === 0 && (
          <div className="space-y-2">
            <p className="text-slate-500 dark:text-slate-400">
              Trợ lý phân tích dữ liệu vận hành cục bộ (Demo). Hãy chọn câu hỏi:
            </p>
            <div className="flex flex-col gap-1.5">
              {getSuggestedQuestions(locale).slice(0, 4).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#0066FF] hover:text-[#0066FF] transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, idx) => (
          <div key={idx} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            {m.role === 'user' ? (
              <div className="bg-[#0066FF] text-white px-3 py-2 rounded-lg max-w-[85%]">{m.text}</div>
            ) : (
              <div className="bg-slate-100 dark:bg-slate-800 text-[#172B4D] dark:text-slate-100 px-3 py-2.5 rounded-lg w-full space-y-2">
                <p className="leading-relaxed">{m.res?.answer}</p>
                {m.res?.kpis && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {m.res.kpis.map((k) => (
                      <div key={k.label} className="bg-white dark:bg-slate-900 rounded px-2 py-1.5 border border-slate-200 dark:border-slate-700">
                        <div className="text-[10px] text-slate-500">{k.label}</div>
                        <div className="text-xs font-semibold tabular-nums">{k.value}</div>
                      </div>
                    ))}
                  </div>
                )}
                {m.res?.links && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {m.res.links.map((l) => (
                      <button
                        key={l.path}
                        type="button"
                        onClick={() => {
                          navigate(l.path);
                          setOpen(false);
                        }}
                        className="text-[#0066FF] hover:underline font-medium"
                      >
                        {l.label} →
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <form
        className="flex items-center gap-2 p-2.5 border-t border-slate-200 dark:border-slate-800"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Hỏi Navi Pro..."
          className="flex-1 bg-slate-50 dark:bg-slate-800 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#0066FF]"
        />
        <button
          type="submit"
          className="p-2 rounded-lg bg-[#0066FF] text-white hover:bg-blue-700 transition-colors"
          aria-label="Send"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
