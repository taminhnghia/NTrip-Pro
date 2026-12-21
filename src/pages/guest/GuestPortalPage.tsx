import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, Bike, Coffee, Compass, KeyRound, LogOut, QrCode, Sparkles, Star, Utensils } from 'lucide-react';
import { APP_CONFIG } from '../../config/app';
import { SafeImage } from '../../components/common/SafeImage';
import { useI18n } from '../../hooks/useI18n';
import { validateGuestSession } from '../../services/guestSessionService';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import { useMobilityStore } from '../../stores/useMobilityStore';
import type { GuestServiceRequest } from '../../types/marketplace';
import { formatCurrency } from '../../utils/currency';

const QUICK_SERVICES: { category: GuestServiceRequest['category']; title: string; amountVnd: number; icon: typeof Coffee }[] = [
  { category: 'COFFEE', title: 'ROAR Cold Brew Lemongrass', amountVnd: 55000, icon: Coffee },
  { category: 'RESTAURANT', title: 'In-room Breakfast Tray', amountVnd: 180000, icon: Utensils },
  { category: 'HOUSEKEEPING', title: 'Housekeeping & Fresh Towels', amountVnd: 0, icon: Sparkles },
  { category: 'MOTORBIKE', title: 'Airport Transfer Sedan', amountVnd: 350000, icon: Compass },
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
  const { v14, hydrate, createRental, requestExtension } = useMobilityStore();
  const [tokenInput, setTokenInput] = useState('DEMO-1000');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [deliveryRequested, setDeliveryRequested] = useState(true);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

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

  const availableVehicles = isSessionValid && session
    ? (v14?.fleetVehicles ?? [])
        .filter((v) => v.active && v.propertyId === session.propertyId && v.operationalStatus === 'AVAILABLE')
        .slice(0, 4)
    : [];
  const myRentals = isSessionValid && session
    ? (v14?.rentals ?? []).filter((r) => r.reservationId === session.reservationId)
    : [];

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
            Marketplace
          </Link>
        </div>

        {/* Auth Gate — Private guest data is NEVER shown without valid stay session matching propertySlug */}
        {!isSessionValid ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <KeyRound className="w-8 h-8 text-[#0066FF]" />
            <div>
              <h1 className="text-xl font-bold">Verify Your Stay</h1>
              <p className="text-xs text-slate-500 mt-1">
                To protect your room info and personal folio at <span className="font-medium">{propertySlug}</span>, enter a valid QR stay token for this property.
              </p>
            </div>

            {session && sessionCheck && !sessionCheck.valid && (
              <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-900 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-semibold">{sessionCheck.errorCode}</div>
                  <div>{sessionCheck.message}</div>
                  <button type="button" onClick={logoutGuestSession} className="mt-1 underline font-medium">
                    Clear session and try another token
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-3">
              <input
                required
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Stay token (e.g., DEMO-1000)"
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono uppercase"
              />
              <button type="submit" className="w-full h-11 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-sm font-semibold">
                Open Guest Services
              </button>
            </form>

            {APP_CONFIG.mode === 'DEMO' && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium">Demo stay tokens:</div>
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
            <div className="p-5 rounded-2xl bg-[#10233F] text-white space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-300">{prop?.name}</div>
                  <div className="text-lg font-bold mt-0.5">Room {session!.roomNumber} · {session!.guestName}</div>
                </div>
                <button type="button" onClick={logoutGuestSession} className="text-slate-300 hover:text-white" title="Sign out">
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
              <div className="text-xs text-slate-300 flex justify-between pt-2 border-t border-slate-700/70">
                <span>Stay: {session!.checkInDate} → {session!.checkOutDate}</span>
                <span className="font-mono">{stage}</span>
              </div>
            </div>

            {isPostCheckout && (
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 space-y-2 text-xs text-amber-800 dark:text-amber-200">
                <div className="font-semibold">Stay Checked Out (POST_CHECKOUT)</div>
                <p>New room service charges are locked. Historical folio viewing remains available for 14 days.</p>
                {!reviewSubmitted ? (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewSubmitted(true);
                      pushToast('success', 'Thank you for rating your stay (Demo).');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
                  >
                    <Star className="w-3.5 h-3.5" /> Submit Review
                  </button>
                ) : (
                  <div className="text-emerald-700 dark:text-emerald-400 font-semibold">Review recorded (Demo).</div>
                )}
              </div>
            )}

            {/* Auth-Gated Vehicle Rental Browsing */}
            {!isPostCheckout && availableVehicles.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                    <Bike className="w-4 h-4 text-[#0066FF]" /> Rent a Vehicle
                  </h2>
                  <label className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <input type="checkbox" checked={deliveryRequested} onChange={(e) => setDeliveryRequested(e.target.checked)} />
                    Deliver to lobby
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  {availableVehicles.map((v) => (
                    <div key={v.id} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
                      <SafeImage src={v.images[0]} alt={`${v.brand} ${v.model}`} category="VEHICLE" seedKey={v.id} className="w-16 h-16 rounded-lg object-cover shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate">{v.brand} {v.model}</div>
                        <div className="text-[11px] text-slate-500">{v.vehicleCategory.replace(/_/g, ' ')} · {v.passengerCapacity} seat</div>
                        <div className="text-xs font-bold tabular-nums text-[#0066FF] mt-0.5">{formatCurrency(v.dailyRateVnd, currency)}/day</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const pickup = new Date(Date.now() + 3600000).toISOString();
                          const ret = new Date(Date.now() + 25 * 3600000).toISOString();
                          const res = await createRental({
                            propertyId: session!.propertyId,
                            companyId: prop?.companyId ?? 'comp-ntrip',
                            vehicleId: v.id,
                            customerType: 'IN_HOUSE_GUEST',
                            guestId: reservation?.guestId,
                            guestName: session!.guestName,
                            guestPhone: '0900000000',
                            reservationId: session!.reservationId,
                            roomNumber: session!.roomNumber,
                            pickupAt: pickup,
                            returnAt: ret,
                            pickupLocation: deliveryRequested ? 'Hotel Lobby' : 'Rental Desk',
                            returnLocation: 'Rental Desk',
                            billingMode: 'PER_24H',
                            paymentOption: 'CHARGE_TO_ROOM',
                            deliveryRequested,
                            separateSettlementConfirmed: true,
                            expectedCheckoutTime: session!.checkOutDate,
                            createdBy: 'Guest Portal QR',
                          });
                          pushToast(res.ok ? 'success' : 'error', res.ok ? `Requested ${v.brand} ${v.model} (${res.rental?.rentalNumber})` : (res.error ?? 'Failed'));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold shrink-0"
                      >
                        Book
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* My Active Rentals */}
            {myRentals.length > 0 && (
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <h2 className="text-sm font-bold">My Vehicle Rentals ({myRentals.length})</h2>
                {myRentals.map((r) => (
                  <div key={r.id} className="text-xs flex items-center justify-between gap-2 py-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="font-semibold font-mono">{r.rentalNumber} · {r.status}</div>
                      <div className="text-slate-500">Return: {r.returnAt.slice(0, 16).replace('T', ' ')}</div>
                    </div>
                    {!isPostCheckout && ['CONFIRMED', 'HANDED_OVER', 'IN_USE'].includes(r.status) && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ext = new Date(new Date(r.returnAt).getTime() + 24 * 3600000).toISOString();
                          const res = await requestExtension(r.id, ext);
                          pushToast(res.ok ? 'success' : 'error', res.ok ? 'Extension (+24h) approved!' : (res.error ?? 'Conflict'));
                        }}
                        className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-semibold hover:bg-blue-50 text-[#0066FF]"
                      >
                        +24h
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200">Quick Room Services</h2>
              <div className="grid grid-cols-1 gap-2.5">
                {QUICK_SERVICES.map((svc) => {
                  const Icon = svc.icon;
                  return (
                    <div key={svc.title} className={`p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 ${isPostCheckout ? 'opacity-60' : ''}`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="w-5 h-5 text-[#0066FF] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{svc.title}</div>
                          <div className="text-xs text-slate-500 tabular-nums">{svc.amountVnd === 0 ? 'Complimentary' : `${formatCurrency(svc.amountVnd, currency)} · Charge to room`}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isPostCheckout}
                        onClick={() => handleOrderService(svc)}
                        className="px-3 py-1.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold shrink-0"
                      >
                        Request
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">{isPostCheckout ? 'Historical Folio' : 'Room Folio Summary'}</h2>
                <span className="text-xs font-semibold text-[#0066FF] tabular-nums">{formatCurrency(reservation?.totalAmountVnd ?? 0, currency)}</span>
              </div>
              <div className="text-xs text-slate-500">
                Outstanding balance: <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{formatCurrency(reservation?.outstandingBalanceVnd ?? 0, currency)}</span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <h2 className="text-sm font-bold">Your Requests ({myRequests.length})</h2>
              {myRequests.length === 0 ? (
                <p className="text-xs text-slate-500">No requests yet.</p>
              ) : (
                myRequests.map((req) => (
                  <div key={req.id} className="flex items-center justify-between text-xs py-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="font-medium">{req.title}</div>
                      <div className="text-slate-400">{req.category} · {req.chargeToRoom ? 'Folio charge' : 'Service'}</div>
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
