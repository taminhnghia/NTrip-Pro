import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, Coffee, Compass, KeyRound, LogOut, QrCode, Sparkles, Star, Utensils } from 'lucide-react';
import { APP_CONFIG } from '../../config/app';
import { useI18n } from '../../hooks/useI18n';
import { validateGuestSession } from '../../services/guestSessionService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { GuestServiceRequest } from '../../types/marketplace';
import { formatCurrency } from '../../utils/currency';

const QUICK_SERVICES: { category: GuestServiceRequest['category']; title: string; amountVnd: number; icon: typeof Coffee }[] = [
  { category: 'COFFEE', title: 'ROAR Cold Brew Cam Sả', amountVnd: 55000, icon: Coffee },
  { category: 'RESTAURANT', title: 'Bữa sáng phục vụ tại phòng', amountVnd: 180000, icon: Utensils },
  { category: 'HOUSEKEEPING', title: 'Dọn phòng & thay khăn mới', amountVnd: 0, icon: Sparkles },
  { category: 'MOTORBIKE', title: 'Thuê xe máy 1 ngày giao tận nơi', amountVnd: 150000, icon: Compass },
];

export function GuestPortalPage() {
  const { propertySlug } = useParams<{ propertySlug: string }>();
  const { locale } = useI18n();
  const { db, currency, pushToast } = useAppStore();
  const {
    activeGuestSessionId,
    authenticateGuestSession,
    logoutGuestSession,
    submitGuestServiceRequest,
  } = useMarketplaceStore();
  const [tokenInput, setTokenInput] = useState('DEMO-1000');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const mkt = db?.marketplace;
  if (!db || !mkt) return null;

  const session = mkt.guestSessions.find((s) => s.id === activeGuestSessionId);
  const reservation = session ? db.reservations.find((r) => r.id === session.reservationId) : undefined;
  const sessionCheck = session
    ? validateGuestSession({
        session,
        requestedPropertySlug: propertySlug ?? '',
        reservation,
        requireActiveStayForAction: false,
      })
    : null;

  const isSessionValid = Boolean(session && sessionCheck?.valid);
  const stage = sessionCheck?.stage ?? 'ACTIVE_STAY';
  const isPostCheckout = stage === 'POST_CHECKOUT';
  const prop = isSessionValid && session ? db.properties.find((p) => p.id === session.propertyId) : undefined;
  const myRequests = isSessionValid && session ? mkt.guestRequests.filter((r) => r.sessionId === session.id) : [];
  const propertyDemoSessions = mkt.guestSessions.filter((gs) => gs.propertySlug === propertySlug).slice(0, 3);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = authenticateGuestSession(tokenInput, propertySlug);
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  const handleOrderService = (svc: (typeof QUICK_SERVICES)[number]) => {
    if (!session) return;
    const res = submitGuestServiceRequest({
      sessionId: session.id,
      requestedPropertySlug: propertySlug,
      category: svc.category,
      title: svc.title,
      quantity: 1,
      amountVnd: svc.amountVnd,
      chargeToRoom: svc.amountVnd > 0,
    });
    pushToast(res.ok ? 'success' : 'error', res.message);
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-slate-950 py-8 px-4">
      <div className="max-w-md mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-[#10233F] dark:text-white">
            <QrCode className="w-5 h-5 text-[#0066FF]" />
            Guest Portal QR
          </div>
          <Link to={`/${locale}`} className="text-xs font-medium text-slate-500 hover:text-[#0066FF]">
            Về Marketplace
          </Link>
        </div>

        {/* Auth Gate — Private guest data is NEVER shown without valid stay session matching propertySlug */}
        {!isSessionValid ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <KeyRound className="w-8 h-8 text-[#0066FF]" />
            <div>
              <h1 className="text-xl font-bold">Xác thực phiên lưu trú</h1>
              <p className="text-xs text-slate-500 mt-1">
                Để bảo vệ thông tin phòng và folio cá nhân tại <span className="font-medium">{propertySlug}</span>, vui lòng nhập mã QR lưu trú hợp lệ thuộc cơ sở này.
              </p>
            </div>

            {session && sessionCheck && !sessionCheck.valid && (
              <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-900 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-semibold">{sessionCheck.errorCode}</div>
                  <div>{sessionCheck.message}</div>
                  <button type="button" onClick={logoutGuestSession} className="mt-1 underline font-medium">
                    Xóa phiên hiện tại và nhập mã khác
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-3">
              <input
                required
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Nhập mã lưu trú (vd: DEMO-1000)"
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono uppercase"
              />
              <button type="submit" className="w-full h-11 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-sm font-semibold">
                Mở cổng dịch vụ phòng
              </button>
            </form>

            {APP_CONFIG.mode === 'DEMO' && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium">Mã gợi ý chế độ Demo Mode:</div>
                <div className="flex flex-wrap gap-2">
                  {(propertyDemoSessions.length > 0 ? propertyDemoSessions : mkt.guestSessions.slice(0, 3)).map((gs) => (
                    <button
                      key={gs.id}
                      type="button"
                      onClick={() => setTokenInput(gs.token)}
                      className="text-[11px] font-mono px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-blue-50"
                    >
                      {gs.token} (P.{gs.roomNumber})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Authenticated Stay Card */}
            <div className="p-5 rounded-2xl bg-[#10233F] text-white space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-300">{prop?.name}</div>
                  <div className="text-lg font-bold mt-0.5">Phòng {session!.roomNumber} · {session!.guestName}</div>
                </div>
                <button type="button" onClick={logoutGuestSession} className="text-slate-300 hover:text-white" title="Đăng xuất">
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
              <div className="text-xs text-slate-300 flex justify-between pt-2 border-t border-slate-700/70">
                <span>Lưu trú: {session!.checkInDate} → {session!.checkOutDate}</span>
                <span className="font-mono">{stage}</span>
              </div>
            </div>

            {isPostCheckout && (
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 space-y-2 text-xs text-amber-800 dark:text-amber-200">
                <div className="font-semibold">Bạn đã hoàn tất trả phòng (POST_CHECKOUT)</div>
                <p>Các yêu cầu dịch vụ phòng và ghi phí vào folio đã được khóa. Bạn vẫn có thể xem lại hóa đơn lịch sử trong 14 ngày và gửi đánh giá.</p>
                {!reviewSubmitted ? (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewSubmitted(true);
                      pushToast('success', 'Cảm ơn bạn đã gửi đánh giá kỳ nghỉ (Demo).');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
                  >
                    <Star className="w-3.5 h-3.5" /> Gửi đánh giá kỳ nghỉ
                  </button>
                ) : (
                  <div className="text-emerald-700 dark:text-emerald-400 font-semibold">Đã ghi nhận đánh giá (Demo).</div>
                )}
              </div>
            )}

            {/* Quick Service Ordering (blocked post-checkout) */}
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200">Đặt dịch vụ nhanh tại phòng</h2>
              <div className="grid grid-cols-1 gap-2.5">
                {QUICK_SERVICES.map((svc) => {
                  const Icon = svc.icon;
                  return (
                    <div key={svc.title} className={`p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 ${isPostCheckout ? 'opacity-60' : ''}`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="w-5 h-5 text-[#0066FF] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{svc.title}</div>
                          <div className="text-xs text-slate-500 tabular-nums">{svc.amountVnd === 0 ? 'Miễn phí' : `${formatCurrency(svc.amountVnd, currency)} · Ghi vào folio`}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isPostCheckout}
                        onClick={() => handleOrderService(svc)}
                        className="px-3 py-1.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold shrink-0"
                      >
                        Yêu cầu
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active / Historical Folio Summary */}
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">{isPostCheckout ? 'Hóa đơn lịch sử (Folio)' : 'Tóm tắt Folio phòng'}</h2>
                <span className="text-xs font-semibold text-[#0066FF] tabular-nums">{formatCurrency(reservation?.totalAmountVnd ?? 0, currency)}</span>
              </div>
              <div className="text-xs text-slate-500">
                Công nợ còn lại: <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{formatCurrency(reservation?.outstandingBalanceVnd ?? 0, currency)}</span>
              </div>
            </div>

            {/* Requests History */}
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <h2 className="text-sm font-bold">Yêu cầu của bạn ({myRequests.length})</h2>
              {myRequests.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có yêu cầu nào.</p>
              ) : (
                myRequests.map((req) => (
                  <div key={req.id} className="flex items-center justify-between text-xs py-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="font-medium">{req.title}</div>
                      <div className="text-slate-400">{req.category} · {req.chargeToRoom ? 'Ghi folio' : 'Hỗ trợ'}</div>
                    </div>
                    <span className="font-semibold text-[#0066FF]">{req.status}</span>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
