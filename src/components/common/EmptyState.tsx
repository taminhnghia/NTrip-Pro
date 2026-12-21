import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center py-12 px-4 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
    <Inbox className="w-8 h-8 text-slate-400 mb-3" />
    <div className="text-sm font-medium text-[#172B4D] dark:text-slate-200">{title}</div>
    {description && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
