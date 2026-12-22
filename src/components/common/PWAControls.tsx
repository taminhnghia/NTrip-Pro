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

export const PWAUpdateBanner: React.FC = () => {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [swWarning, setSwWarning] = useState<string | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'SW_INSTALL_WARNING' && Array.isArray(event.data.failed)) {
        setSwWarning(`Offline shell partially cached (${event.data.failed.length} asset warning).`);
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);

    let mounted = true;
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (!mounted || !reg) return;
      if (reg.waiting) setWaitingWorker(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller) {
            setWaitingWorker(next);
          }
        });
      });
    }).catch(() => undefined);

    return () => {
      mounted = false;
      navigator.serviceWorker.removeEventListener('message', onMessage);
    };
  }, []);

  if (!waitingWorker && !swWarning) return null;

  const isCheckoutActive =
    typeof window !== 'undefined' &&
    (window.location.pathname.includes('/cart') || window.location.pathname.includes('/checkout'));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 right-4 z-50 max-w-sm rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 shadow-xl p-3.5 text-xs space-y-2"
    >
      {waitingWorker ? (
        <>
          <div className="font-bold text-[#10233F] dark:text-white">New App Version Ready</div>
          <p className="text-slate-600 dark:text-slate-300">
            {isCheckoutActive
              ? 'You appear to be in checkout. Finish your order first, then update to avoid interrupting unsaved work.'
              : 'A newer version of NTrip Pro is ready. Reload when convenient.'}
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setWaitingWorker(null)}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-semibold"
            >
              Later
            </button>
            <button
              type="button"
              onClick={() => {
                waitingWorker.postMessage({ type: 'SKIP_WAITING' });
                navigator.serviceWorker.addEventListener(
                  'controllerchange',
                  () => window.location.reload(),
                  { once: true }
                );
              }}
              className="px-2.5 py-1 rounded bg-[#0066FF] hover:bg-[#0052CC] text-white font-semibold"
            >
              {isCheckoutActive ? 'Update Anyway' : 'Reload Now'}
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-start justify-between gap-2 text-amber-800 dark:text-amber-200">
          <span>{swWarning}</span>
          <button type="button" onClick={() => setSwWarning(null)} aria-label="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
