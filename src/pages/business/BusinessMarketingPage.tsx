import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Calendar,
  Check,
  Globe,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from '../../components/common/BrandLogo';
import { SAAS_PLANS } from '../../config/app';
import { HERO_ASSETS } from '../../config/brand';
import { useI18n } from '../../hooks/useI18n';
import { useAppStore } from '../../stores/useAppStore';
import { formatCurrency } from '../../utils/currency';

const FEATURES = [
  { icon: Calendar, title: 'Lịch phòng & Tồn kho thời gian thực', desc: 'Chống double-booking theo logic checkout-exclusive, kéo-thả nhanh và đồng bộ trực tiếp lên Marketplace.' },
  { icon: Building2, title: 'Đa cơ sở & Đa chủ sở hữu', desc: 'Quản lý khách sạn, resort, villa, homestay và báo cáo chia sẻ lợi nhuận theo từng hợp đồng.' },
  { icon: Layers, title: 'Vận hành & Buồng phòng', desc: 'Bảng sơ đồ phòng, task dọn phòng tự động sau trả phòng và phiếu bảo trì khóa phòng tức thì.' },
  { icon: Globe, title: 'Website đặt phòng trực tiếp (0% phí)', desc: 'Mỗi đối tác sở hữu website riêng theo thương hiệu với 3 bộ giao diện và hoa hồng sàn mặc định 0%.' },
  { icon: BarChart3, title: '20 Báo cáo quản trị & Tài chính', desc: 'Theo dõi công suất, ADR, RevPAR, chi phí định kỳ và đối soát hoa hồng minh bạch.' },
  { icon: Sparkles, title: 'Trợ lý nội bộ Navi Pro', desc: 'Phân tích số liệu vận hành thực tế theo đúng quyền hạn tài khoản, không bịa đặt số liệu.' },
];

const FAQS = [
  { q: 'Phí thuê bao phần mềm SaaS và hoa hồng Marketplace có giống nhau không?', a: 'Hoàn toàn tách biệt. Gói SaaS tính theo số lượng phòng/tháng cho phần mềm vận hành. Đơn đặt từ website riêng của đối tác mặc định 0% hoa hồng sàn. Hoa hồng chỉ áp dụng cho đơn phát sinh từ NTrip Pro Marketplace.' },
  { q: 'Tôi có cần tích hợp với nền tảng NTrip bên ngoài không?', a: 'Không. NTrip Pro v1.1.0 là sản phẩm độc lập hoàn chỉnh với khách hàng, đơn đặt, kho phòng và quản trị riêng. Adapter NTrip bên ngoài chỉ là tùy chọn tắt mặc định.' },
  { q: 'Bản dùng thử có cần thẻ tín dụng hoặc mật khẩu thật không?', a: 'Không. Toàn bộ dữ liệu chạy cục bộ trên trình duyệt qua IndexedDB để bạn trải nghiệm đầy đủ các quy trình.' },
];

export function BusinessMarketingPage() {
  const { locale } = useI18n();
  const { currency, pushToast } = useAppStore();
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactScale, setContactScale] = useState('11-30 phòng');
  const [submitted, setSubmitted] = useState(false);

  const handleDemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.includes('@')) {
      pushToast('error', 'Vui lòng nhập họ tên và email công việc hợp lệ.');
      return;
    }
    setSubmitted(true);
    pushToast('success', 'Đã ghi nhận yêu cầu tư vấn (Chế độ Demo).');
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-[#172B4D] dark:text-slate-100">
      {/* Clean White Header */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-full px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to={`/${locale}`}><BrandLogo variant="horizontal" /></Link>
            <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300">
              <a href="#features" className="hover:text-[#0066FF]">Tính năng</a>
              <a href="#pricing" className="hover:text-[#0066FF]">Bảng giá SaaS</a>
              <a href="#faq" className="hover:text-[#0066FF]">Hỏi đáp</a>
              <Link to={`/${locale}`} className="hover:text-[#0066FF]">← Về Marketplace</Link>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <Link to={`/${locale}/partner/register`} className="hidden sm:inline-flex text-xs font-medium px-3 py-2 text-slate-700 dark:text-slate-200 hover:text-[#0066FF]">
              Đăng ký đối tác
            </Link>
            <Link to={`/${locale}/login`} className="inline-flex items-center h-9 px-4 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold">
              Dùng thử PMS
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-7xl mx-auto px-4 pt-16 pb-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0066FF]">
            Nền tảng SaaS cho khách sạn & dịch vụ du lịch
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.12] text-[#10233F] dark:text-white">
            Vận hành tinh gọn. Tăng doanh thu trực tiếp 0% phí sàn.
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            Từ quản lý phòng, lễ tân, buồng phòng, hợp đồng chủ sở hữu đến website thương hiệu riêng và kênh bán NTrip Pro Marketplace trong một hệ thống thống nhất.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to={`/${locale}/app/dashboard`} className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-sm font-semibold">
              Mở bảng điều khiển Demo <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to={`/${locale}/partner/register`} className="inline-flex items-center h-12 px-6 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-900">
              Đăng ký mở gian hàng
            </Link>
          </div>
          <div className="pt-2 flex flex-wrap gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-[#00B8A9]" /> Không cần thẻ tín dụng</span>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-[#00B8A9]" /> Độc lập hoàn toàn</span>
          </div>
        </div>
        <div className="lg:col-span-6">
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl">
            <img src={HERO_ASSETS.loginHero} alt="Không gian vận hành khách sạn chuyên nghiệp" referrerPolicy="no-referrer" className="w-full aspect-[16/10] object-cover" />
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="features" className="bg-slate-50 dark:bg-slate-900/50 py-20 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4">
          <div className="max-w-2xl mb-12">
            <h2 className="text-3xl font-bold tracking-tight">Mọi nghiệp vụ vận hành trong một nền tảng</h2>
            <p className="mt-2 text-sm text-slate-500">Thiết kế riêng cho khách sạn, resort, villa, homestay, đơn vị tour và nhà xe tại Việt Nam.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <Icon className="w-6 h-6 text-[#0066FF] mb-4" />
                  <h3 className="font-bold text-base">{f.title}</h3>
                  <p className="mt-2 text-sm text-slate-500 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing (Clearly separating SaaS vs Commission) */}
      <section id="pricing" className="max-w-7xl mx-auto px-4 py-20">
        <div className="max-w-2xl mb-4">
          <h2 className="text-3xl font-bold tracking-tight">7 gói thuê bao phần mềm minh bạch</h2>
          <p className="mt-2 text-sm text-slate-500">
            Phí thuê bao SaaS hoàn toàn tách biệt với hoa hồng Marketplace. Đơn đặt từ website riêng của bạn mặc định <strong>0% hoa hồng sàn</strong>.
          </p>
        </div>
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {SAAS_PLANS.map((plan) => (
            <div key={plan.id} className={`p-6 rounded-2xl border flex flex-col ${plan.code === 'GROWTH' ? 'border-[#0066FF] bg-blue-50/20 dark:bg-blue-950/20' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
              <div className="font-bold text-lg">{plan.name}</div>
              <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {plan.maxRooms ? `${plan.minRooms}–${plan.maxRooms} phòng` : `Từ ${plan.minRooms}+ phòng`}
              </div>
              <div className="mt-4 text-2xl font-bold tabular-nums">
                {plan.monthlyPriceVnd === null ? 'Liên hệ' : plan.monthlyPriceVnd === 0 ? 'Miễn phí' : formatCurrency(plan.monthlyPriceVnd, currency)}
                {plan.monthlyPriceVnd !== null && plan.monthlyPriceVnd > 0 && <span className="text-xs font-normal text-slate-500"> / tháng</span>}
              </div>
              <ul className="mt-5 space-y-2 text-xs text-slate-600 dark:text-slate-300 flex-1">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#00B8A9] mt-0.5 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <Link to={`/${locale}/partner/register`} className="mt-6 h-10 rounded-lg bg-[#10233F] hover:bg-[#0066FF] text-white text-xs font-semibold flex items-center justify-center transition-colors">
                Bắt đầu với {plan.name}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ + Contact Demo Form */}
      <section id="faq" className="bg-slate-50 dark:bg-slate-900/50 py-20 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-6 space-y-4">
            <h2 className="text-2xl font-bold">Câu hỏi thường gặp</h2>
            {FAQS.map((item) => (
              <div key={item.q} className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-semibold text-sm">{item.q}</div>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
          <div className="lg:col-span-6">
            <form onSubmit={handleDemoSubmit} className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="text-xl font-bold">Đăng ký tư vấn triển khai</h3>
              {submitted ? (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-sm">
                  Cảm ơn bạn! Yêu cầu đã được ghi nhận trong chế độ Demo. Bạn có thể bấm "Dùng thử PMS" để khám phá ngay.
                </div>
              ) : (
                <>
                  <input required value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Họ và tên" className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                  <input required type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="Email công việc" className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                  <select value={contactScale} onChange={(e) => setContactScale(e.target.value)} className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                    <option>1–3 phòng (Homestay cá nhân)</option>
                    <option>4–10 phòng (Villa / Boutique nhỏ)</option>
                    <option>11–30 phòng</option>
                    <option>31–100 phòng</option>
                    <option>Trên 100 phòng / Chuỗi</option>
                  </select>
                  <button type="submit" className="w-full h-11 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-sm font-semibold">
                    Gửi yêu cầu tư vấn
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
