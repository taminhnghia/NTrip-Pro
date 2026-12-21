import React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import type { TranslationKey } from '../../locales';

interface StatusBadgeProps {
  status: string;
  compact?: boolean;
}

const STYLE_MAP: Record<string, { color: string; bg: string; icon?: React.ReactNode }> = {
  AVAILABLE: { color: 'text-[#15803D] dark:text-emerald-400', bg: 'bg-emerald-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  VACANT: { color: 'text-[#15803D] dark:text-emerald-400', bg: 'bg-emerald-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  CLEAN: { color: 'text-[#15803D] dark:text-emerald-400', bg: 'bg-emerald-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  INSPECTED: { color: 'text-[#15803D] dark:text-emerald-400', bg: 'bg-emerald-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  APPROVED: { color: 'text-[#15803D] dark:text-emerald-400', bg: 'bg-emerald-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  ACTIVE: { color: 'text-[#15803D] dark:text-emerald-400', bg: 'bg-emerald-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  PUBLISHED: { color: 'text-[#15803D] dark:text-emerald-400', bg: 'bg-emerald-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  PAID: { color: 'text-[#15803D] dark:text-emerald-400', bg: 'bg-emerald-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  SUCCESS: { color: 'text-[#15803D] dark:text-emerald-400', bg: 'bg-emerald-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  CLOSED: { color: 'text-slate-600 dark:text-slate-400', bg: 'bg-slate-500/10' },

  CONFIRMED: { color: 'text-[#1D4ED8] dark:text-blue-400', bg: 'bg-blue-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  CONNECTED: { color: 'text-[#1D4ED8] dark:text-blue-400', bg: 'bg-blue-500/10' },
  DEMO_CONNECTED: { color: 'text-[#0066FF] dark:text-blue-400', bg: 'bg-blue-500/10' },

  CHECKED_IN: { color: 'text-[#0F766E] dark:text-teal-400', bg: 'bg-teal-500/10', icon: <KeyRound className="w-3 h-3" /> },
  OCCUPIED: { color: 'text-[#0F766E] dark:text-teal-400', bg: 'bg-teal-500/10', icon: <KeyRound className="w-3 h-3" /> },

  PENDING: { color: 'text-[#B45309] dark:text-amber-400', bg: 'bg-amber-500/10', icon: <Clock className="w-3 h-3" /> },
  PENDING_REVIEW: { color: 'text-[#B45309] dark:text-amber-400', bg: 'bg-amber-500/10', icon: <Clock className="w-3 h-3" /> },
  HELD: { color: 'text-[#B45309] dark:text-amber-400', bg: 'bg-amber-500/10', icon: <Clock className="w-3 h-3" /> },
  PARTIALLY_PAID: { color: 'text-[#B45309] dark:text-amber-400', bg: 'bg-amber-500/10', icon: <Clock className="w-3 h-3" /> },
  EXPIRING_SOON: { color: 'text-[#B45309] dark:text-amber-400', bg: 'bg-amber-500/10', icon: <AlertTriangle className="w-3 h-3" /> },
  DUPLICATE: { color: 'text-[#B45309] dark:text-amber-400', bg: 'bg-amber-500/10', icon: <AlertTriangle className="w-3 h-3" /> },

  CLEANING: { color: 'text-[#7E22CE] dark:text-purple-400', bg: 'bg-purple-500/10', icon: <Sparkles className="w-3 h-3" /> },
  INSPECTION: { color: 'text-[#7E22CE] dark:text-purple-400', bg: 'bg-purple-500/10', icon: <Sparkles className="w-3 h-3" /> },
  IN_PROGRESS: { color: 'text-[#7E22CE] dark:text-purple-400', bg: 'bg-purple-500/10' },

  DIRTY: { color: 'text-[#C2410C] dark:text-orange-400', bg: 'bg-orange-500/10', icon: <AlertTriangle className="w-3 h-3" /> },
  OUT_OF_ORDER: { color: 'text-[#C2410C] dark:text-orange-400', bg: 'bg-orange-500/10', icon: <Wrench className="w-3 h-3" /> },
  OUT_OF_SERVICE: { color: 'text-[#475569] dark:text-slate-400', bg: 'bg-slate-500/10', icon: <Ban className="w-3 h-3" /> },
  URGENT: { color: 'text-[#B91C1C] dark:text-red-400', bg: 'bg-red-500/10', icon: <AlertTriangle className="w-3 h-3" /> },
  HIGH: { color: 'text-[#C2410C] dark:text-orange-400', bg: 'bg-orange-500/10' },

  CANCELLED: { color: 'text-[#B91C1C] dark:text-red-400', bg: 'bg-red-500/10', icon: <XCircle className="w-3 h-3" /> },
  NO_SHOW: { color: 'text-[#B91C1C] dark:text-red-400', bg: 'bg-red-500/10', icon: <XCircle className="w-3 h-3" /> },
  OVERDUE: { color: 'text-[#B91C1C] dark:text-red-400', bg: 'bg-red-500/10', icon: <AlertTriangle className="w-3 h-3" /> },
  UNPAID: { color: 'text-[#B91C1C] dark:text-red-400', bg: 'bg-red-500/10' },
  ERROR: { color: 'text-[#B91C1C] dark:text-red-400', bg: 'bg-red-500/10', icon: <XCircle className="w-3 h-3" /> },
  REJECTED: { color: 'text-[#B91C1C] dark:text-red-400', bg: 'bg-red-500/10', icon: <XCircle className="w-3 h-3" /> },
  FAILED: { color: 'text-[#B91C1C] dark:text-red-400', bg: 'bg-red-500/10', icon: <XCircle className="w-3 h-3" /> },

  CHECKED_OUT: { color: 'text-slate-600 dark:text-slate-400', bg: 'bg-slate-500/10', icon: <LogOut className="w-3 h-3" /> },
  COMPLETED: { color: 'text-slate-600 dark:text-slate-400', bg: 'bg-slate-500/10', icon: <CheckCircle2 className="w-3 h-3" /> },
  DRAFT: { color: 'text-slate-600 dark:text-slate-400', bg: 'bg-slate-500/10' },
  PAUSED: { color: 'text-slate-600 dark:text-slate-400', bg: 'bg-slate-500/10' },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, compact = false }) => {
  const { t } = useI18n();
  const key = `status_${status}` as TranslationKey;
  const translated = t(key);
  const label = translated === key ? status.replace(/_/g, ' ') : translated;
  const style = STYLE_MAP[status] ?? { color: 'text-slate-600 dark:text-slate-400', bg: 'bg-slate-500/10' };

  return (
    <span
      className={`inline-flex items-center gap-1 font-medium whitespace-nowrap rounded ${style.bg} ${style.color} ${
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'
      }`}
    >
      {style.icon}
      <span>{label}</span>
    </span>
  );
};
