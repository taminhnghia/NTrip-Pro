import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n';
import { MarketplaceLayout } from '../../layouts/MarketplaceLayout';
import { useAppStore } from '../../stores/useAppStore';
import { useMarketplaceStore } from '../../stores/useMarketplaceStore';
import type { MarketplaceCategory, PartnerBusinessType } from '../../types/marketplace';

export function PartnerRegisterPage() {
  const { locale } = useI18n();
  const { db, pushToast } = useAppStore();
  const { registerPartner } = useMarketplaceStore();
  const mkt = db?.marketplace;

  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState<PartnerBusinessType>('P01_HOTEL');
  const [categories, setCategories] = useState<MarketplaceCategory[]>(['STAY']);
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [destinationId, setDestinationId] = useState('dest-1');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [doneId, setDoneId] = useState<string | null>(null);

  if (!mkt) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = registerPartner({
      name,
      businessType,
      categories,
      ownerName,
      email,
      phone,
      destinationId,
      address,
      description,
    });
    if (res.ok) {
      setDoneId(res.id ?? 'ok');
      pushToast('success', res.message);
    } else {
      pushToast('error', res.message);
    }
  };

  return (
    <MarketplaceLayout>
      <div className="max-w-3xl mx-auto px-4 py-12">
        <h1 className="text-3xl font-bold tracking-tight">Đăng ký trở thành đối tác NTrip Pro</h1>
        <p className="mt-2 text-sm text-slate-500">
          Mở bán phòng, tour, thuê xe, đưa đón hoặc dịch vụ ẩm thực/spa trên Marketplace và nhận website đặt trực tiếp 0% hoa hồng sàn. Hồ sơ mới có trạng thái <strong>Chờ duyệt</strong> và không tự tạo đánh giá giả.
        </p>

        {doneId ? (
          <div className="mt-8 p-8 rounded-2xl border border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-4">
            <CheckCircle2 className="w-10 h-10 text-emerald-600" />
            <h2 className="text-xl font-bold">Đã tiếp nhận hồ sơ đối tác!</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Mã hồ sơ: <span className="font-mono font-semibold">{doneId}</span> · Trạng thái hiện tại: <strong>PENDING_REVIEW</strong>. Bạn có thể chuyển sang vai trò Platform Admin để phê duyệt ngay trong bản Demo.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to={`/${locale}/admin`} className="px-4 py-2 rounded-lg bg-[#0066FF] text-white text-sm font-semibold">
                Mở trang duyệt đối tác (Admin)
              </Link>
              <Link to={`/${locale}`} className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium">
                Về Marketplace
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tên cơ sở / Thương hiệu</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="vd: An Nhiên Boutique Hotel" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Loại hình kinh doanh</label>
                <select
                  value={businessType}
                  onChange={(e) => {
                    const bt = e.target.value as PartnerBusinessType;
                    setBusinessType(bt);
                    if (bt.startsWith('P07')) setCategories(['TOUR']);
                    else if (bt.startsWith('P08')) setCategories(['MOTORBIKE']);
                    else if (bt.startsWith('P09')) setCategories(['CAR']);
                    else if (bt.startsWith('P10')) setCategories(['TRANSFER']);
                    else if (bt.startsWith('P12')) setCategories(['RESTAURANT']);
                    else if (bt.startsWith('P13')) setCategories(['COFFEE']);
                    else if (bt.startsWith('P15')) setCategories(['SPA']);
                    else setCategories(['STAY']);
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  <option value="P01_HOTEL">Khách sạn</option>
                  <option value="P02_RESORT">Resort</option>
                  <option value="P03_VILLA">Villa</option>
                  <option value="P04_HOMESTAY">Homestay</option>
                  <option value="P07_TOUR_OPERATOR">Công ty lữ hành / Tour</option>
                  <option value="P08_MOTORBIKE_RENTAL">Cho thuê xe máy</option>
                  <option value="P09_CAR_RENTAL">Cho thuê ô tô</option>
                  <option value="P10_TRANSPORT_DRIVER">Đưa đón sân bay / Tài xế</option>
                  <option value="P12_RESTAURANT">Nhà hàng</option>
                  <option value="P13_COFFEE">Quán cà phê</option>
                  <option value="P15_SPA_WELLNESS">Spa & Wellness</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Người đại diện</label>
                <input required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Khu vực điểm đến</label>
                <select value={destinationId} onChange={(e) => setDestinationId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                  {mkt.destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
                <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Số điện thoại</label>
                <input required value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Địa chỉ kinh doanh</label>
              <input required value={address} onChange={(e) => setAddress(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Giới thiệu ngắn</label>
              <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            </div>
            <button type="submit" className="h-11 px-6 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-sm font-semibold">
              Nộp hồ sơ đăng ký (Chờ Admin duyệt)
            </button>
          </form>
        )}
      </div>
    </MarketplaceLayout>
  );
}
