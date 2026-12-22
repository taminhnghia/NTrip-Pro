import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Globe2,
  Handshake,
  Layers,
  Percent,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { useMultiServiceStore } from '../../stores/useMultiServiceStore';
import type { PartnerLeadV4 } from '../../types/release04';

const TRACKS: Array<{
  id: PartnerLeadV4['track'];
  label: string;
  headline: string;
  summary: string;
  icon: React.FC<{ className?: string }>;
  benefits: string[];
}> = [
  {
    id: 'PARTNER',
    label: 'Become a Partner',
    headline: 'Grow direct bookings with NTrip Pro',
    summary: 'Join hotels, resorts, spas, restaurants, tour operators, and mobility fleets on one unified platform.',
    icon: Handshake,
    benefits: ['Multi-service storefront in minutes', 'Unified calendar & resource orchestration', 'Zero upfront fees in DEMO sandbox'],
  },
  {
    id: 'LIST_BUSINESS',
    label: 'List Your Business',
    headline: 'Publish your venue on the marketplace',
    summary: 'Showcase rooms, tables, treatments, classes, courts, rentals, and retail packages with rich detail pages.',
    icon: Store,
    benefits: ['Custom branded slug & QR code', 'No-code Studio layout editor', 'CSV / JSON catalog import with rollback'],
  },
  {
    id: 'AFFILIATE',
    label: 'Affiliate Program',
    headline: 'Earn simulated commissions on referrals',
    summary: 'Creators, travel bloggers, concierges, and communities track conversions using unique referral codes.',
    icon: Percent,
    benefits: ['Transparent attribution ledger', 'Demo referral codes like DALATVIP', 'No real payouts activated in DEMO'],
  },
  {
    id: 'SUPPLIER',
    label: 'Supplier Network',
    headline: 'Supply vehicles, tours, and experiences',
    summary: 'Connect fleet inventory, guided departures, and local services to hotels and resellers via B2B agreements.',
    icon: Layers,
    benefits: ['Counteroffer & acceptance inbox', 'Clear net rate & deposit tracking', 'Independent post-checkout fulfillment'],
  },
  {
    id: 'RESELLER',
    label: 'Reseller Channel',
    headline: 'Bundle local services for your guests',
    summary: 'Agencies, concierges, and boutique stays cross-sell verified experiences without owning inventory.',
    icon: Globe2,
    benefits: ['Universal multi-venue cart', 'Automated commission allocation', 'Localized in VI, EN, ZH, JA'],
  },
  {
    id: 'ENTERPRISE',
    label: 'Enterprise',
    headline: 'Multi-company hospitality governance',
    summary: 'Centralized reporting, intercompany elimination, weighted occupancy KPIs, and custom commercial terms.',
    icon: Building2,
    benefits: ['Organization → Branch → Unit hierarchy', '15-bucket financial reconciliation', 'Dedicated rollout consultation'],
  },
  {
    id: 'DEMO_REQUEST',
    label: 'Request a Demo',
    headline: 'Book a guided walkthrough',
    summary: 'Submit your contact details to save a local demonstration inquiry and explore our 30 connected scenarios.',
    icon: Sparkles,
    benefits: ['Instant local lead confirmation', 'Full offline-safe demo workspace', 'No payment card required'],
  },
];

export default function PartnerAcquisitionPage({
  defaultTrack = 'PARTNER',
}: {
  defaultTrack?: PartnerLeadV4['track'];
}) {
  const { locale } = useI18n();
  const { ms, hydrate, submitPartnerLeadV4 } = useMultiServiceStore();

  const [track, setTrack] = useState<PartnerLeadV4['track']>(defaultTrack);
  const [businessName, setBusinessName] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Đà Lạt');
  const [industry, setIndustry] = useState('Hospitality & Multi-Service');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submittedLead, setSubmittedLead] = useState<PartnerLeadV4 | null>(null);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const activeTrack = TRACKS.find((t) => t.id === track) ?? TRACKS[0];
  const ActiveIcon = activeTrack.icon;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!businessName.trim() || !contactName.trim() || !email.trim() || !phone.trim()) {
      setError('Please complete Business Name, Contact Name, Email, and Phone.');
      return;
    }
    const lead = await submitPartnerLeadV4({
      track,
      businessName: businessName.trim(),
      contactName: contactName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      city: city.trim() || 'Vietnam',
      industry: industry.trim() || 'General',
      notes: notes.trim() || undefined,
    });
    if (!lead) {
      setError('Could not save your inquiry locally. Please retry.');
      return;
    }
    setSubmittedLead(lead);
    setBusinessName('');
    setContactName('');
    setEmail('');
    setPhone('');
    setNotes('');
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0B1220] text-[#172B4D] dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to={`/${locale}`} className="inline-flex items-center gap-2 text-sm font-semibold text-[#10233F] dark:text-white hover:text-[#0066FF]">
            <ArrowLeft className="w-4 h-4" />
            <span>NTrip Pro Marketplace</span>
          </Link>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <Link to={`/${locale}/super-app`} className="text-slate-600 dark:text-slate-300 hover:text-[#0066FF]">
              Customer App
            </Link>
            <Link to={`/${locale}/login`} className="px-3 py-1.5 rounded-lg bg-[#0066FF] text-white hover:bg-[#0052CC]">
              Partner Login
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <section className="space-y-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0066FF] uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            <span>Partner Ecosystem &amp; Acquisition (DEMO Mode)</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#10233F] dark:text-white">
            {activeTrack.headline}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl">
            {activeTrack.summary}
          </p>
          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 inline-block">
            Local DEMO Notice: Submitted partner leads are saved inside your browser IndexedDB only. No external CRM, email, or billing is triggered.
          </p>
        </section>

        {/* Track Selector */}
        <div className="flex flex-wrap gap-2">
          {TRACKS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTrack(t.id);
                setSubmittedLead(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                track === t.id
                  ? 'bg-[#10233F] text-white border-[#10233F]'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-[#0066FF]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Benefits Column */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#0066FF]/10 text-[#0066FF] flex items-center justify-center">
                <ActiveIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-base">{activeTrack.label}</h2>
                <div className="text-xs text-slate-500">Track code: {activeTrack.id}</div>
              </div>
            </div>
            <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              {activeTrack.benefits.map((b) => (
                <li key={b} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00B8A9] mt-0.5 shrink-0" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 space-y-1">
              <div><strong>Local Demo Inquiries Recorded:</strong> {ms?.release04?.partnerLeads.length ?? 0}</div>
              <div>Review leads inside Super Admin V3 after signing in as an administrator.</div>
            </div>
          </div>

          {/* Inquiry Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <h2 className="font-bold text-base">Submit Inquiry — {activeTrack.label}</h2>

            {submittedLead && (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                <span>
                  Inquiry saved locally as <strong>{submittedLead.id}</strong> for{' '}
                  <strong>{submittedLead.businessName}</strong> ({submittedLead.track}). Status: {submittedLead.status}.
                </span>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="font-semibold block">
                Business / Brand Name *
                <input
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Pine Valley Resort & Spa"
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                />
              </label>
              <label className="font-semibold block">
                Contact Person *
                <input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Nguyễn Minh Anh"
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                />
              </label>
              <label className="font-semibold block">
                Email *
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="partner@example.local"
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                />
              </label>
              <label className="font-semibold block">
                Phone *
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0901234567"
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                />
              </label>
              <label className="font-semibold block">
                City
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2"
                />
              </label>
              <label className="font-semibold block">
                Industry
                <select
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  <option>Hospitality &amp; Multi-Service</option>
                  <option>Restaurant &amp; Café</option>
                  <option>Spa &amp; Wellness</option>
                  <option>Vehicle Rental &amp; Fleet</option>
                  <option>Tours &amp; Workshops</option>
                  <option>Sports &amp; Entertainment</option>
                  <option>Creator / Affiliate</option>
                </select>
              </label>
            </div>

            <label className="font-semibold text-xs block">
              Notes / Goals
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tell us which services you would like to launch..."
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
              />
            </label>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold"
            >
              Save Partner Inquiry (DEMO)
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
