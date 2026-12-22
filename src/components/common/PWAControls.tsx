import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const { isOnline } = usePWAInstall();
  const { t } = useI18n();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-md z-50 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/90 dark:border-amber-700 text-amber-900 dark:text-amber-100 shadow-lg px-4 py-3 flex items-start gap-2.5 text-xs"
    >
      <WifiOff className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="space-y-0.5">
        <div className="font-bold">Offline — Read-Only Shell</div>
        <div>
          {t('r4_offline_banner') ||
            'You are offline. Transactions are NOT queued silently while offline; reconnect before confirming bookings or payments.'}
        </div>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { canPromptInstall, isInstalled, isIos, promptInstall } = usePWAInstall();
  const [showIosTip, setShowIosTip] = useState(false);

  if (isInstalled) return null;
  if (!canPromptInstall && !isIos) return null;

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => {
          if (canPromptInstall) {
            void promptInstall();
          } else {
            setShowIosTip((prev) => !prev);
          }
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10233F] text-white text-xs font-semibold hover:bg-[#1a345a]"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
      {showIosTip && isIos && (
        <div className="absolute right-0 bottom-full mb-2 w-60 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-lg text-[11px] text-slate-600 dark:text-slate-300 z-50">
          <div className="flex justify-between items-center font-bold text-[#10233F] dark:text-white mb-1">
            <span>Install on iOS</span>
            <button type="button" onClick={() => setShowIosTip(false)} aria-label="Close">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          Tap Share in Safari, then choose &ldquo;Add to Home Screen&rdquo;.
        </div>
      )}
    </div>
  );
};
