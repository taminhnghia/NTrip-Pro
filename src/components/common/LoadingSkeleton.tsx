// Reusable accessible loading skeleton honoring Release 07 design tokens & reduced-motion.

interface LoadingSkeletonProps {
  variant?: 'CARD_GRID' | 'LIST' | 'PANEL';
  count?: number;
  label?: string;
}

export function LoadingSkeleton({
  variant = 'CARD_GRID',
  count = 4,
  label = 'Loading content...',
}: LoadingSkeletonProps) {
  const items = Array.from({ length: count }, (_, idx) => idx);

  if (variant === 'LIST') {
    return (
      <div role="status" aria-busy="true" aria-label={label} className="space-y-3">
        {items.map((idx) => (
          <div
            key={idx}
            className="flex gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse motion-reduce:animate-none"
          >
            <div className="w-20 h-20 rounded-lg bg-slate-200 dark:bg-slate-800 shrink-0" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800/70" />
              <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800 mt-3" />
            </div>
          </div>
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  if (variant === 'PANEL') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={label}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 animate-pulse motion-reduce:animate-none"
      >
        <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-3.5 w-5/6 rounded bg-slate-100 dark:bg-slate-800/70" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          {items.map((idx) => (
            <div key={idx} className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
          ))}
        </div>
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
    >
      {items.map((idx) => (
        <div
          key={idx}
          className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 animate-pulse motion-reduce:animate-none"
        >
          <div className="aspect-[16/10] bg-slate-200 dark:bg-slate-800" />
          <div className="p-4 space-y-2.5">
            <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-4 w-2/5 rounded bg-slate-200 dark:bg-slate-800 pt-2" />
          </div>
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}
