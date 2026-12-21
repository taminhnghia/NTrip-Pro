import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string;
  subtext?: string;
  trend?: number; // percentage e.g. +12.4 or -3.1
  onClick?: () => void;
  highlight?: boolean;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subtext,
  trend,
  onClick,
  highlight = false,
}) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left rounded-lg border px-4 py-3.5 transition-colors ${
        highlight
          ? 'bg-[#10233F] border-[#10233F] text-white dark:bg-[#0F2744] dark:border-[#1E3A5F]'
          : 'bg-white border-slate-200 text-[#172B4D] dark:bg-slate-900 dark:border-slate-800 dark:text-slate-100'
      } ${onClick ? 'hover:border-[#0066FF] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]' : ''}`}
    >
      <div className={`text-xs font-medium truncate ${highlight ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
        {label}
      </div>
      <div className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums leading-tight truncate">
        {value}
      </div>
      {(subtext || trend !== undefined) && (
        <div className="mt-1.5 flex items-center gap-2 text-xs">
          {trend !== undefined && (
            <span
              className={`inline-flex items-center gap-0.5 font-medium tabular-nums ${
                trend >= 0
                  ? highlight ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-400'
                  : highlight ? 'text-rose-300' : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {trend >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
              {trend >= 0 ? '+' : ''}
              {trend.toFixed(1)}%
            </span>
          )}
          {subtext && (
            <span className={`truncate ${highlight ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
              {subtext}
            </span>
          )}
        </div>
      )}
    </Tag>
  );
};
