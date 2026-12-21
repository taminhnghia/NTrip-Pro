import React from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/common/PageHeader';
import { APP_CONFIG } from '../config/app';
import { useI18n } from '../hooks/useI18n';

export const HelpPage: React.FC = () => {
  const { t, locale } = useI18n();
  const navigate = useNavigate();

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader title={t('nav_help')} subtitle={`Hướng dẫn sử dụng NTrip Pro v${APP_CONFIG.version} & Công thức tính KPI`} />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-sm">
        <h2 className="font-semibold">Quy trình demo chuẩn end-to-end</h2>
        <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <li>Đăng nhập bằng tài khoản <strong>Chủ doanh nghiệp</strong> (hoặc chuyển vai trò ở góc phải trên).</li>
          <li>Chọn Công ty / Cơ sở ở thanh điều hướng trên cùng, xem công suất & doanh thu trên Tổng quan.</li>
          <li>Mở <strong>Lịch phòng</strong>, bấm vào ô ngày trống để tạo đặt phòng mới (hệ thống tự chặn trùng lịch).</li>
          <li>Ghi nhận đặt cọc, mở <strong>Lễ tân</strong> thực hiện Check-in (chỉ cho phép khi phòng sạch).</li>
          <li>Thêm dịch vụ minibar hoặc <strong>ROAR Coffee</strong> vào Guest Folio, thanh toán phần còn lại.</li>
          <li>Thực hiện <strong>Check-out</strong>: phòng tự động chuyển sang Bẩn và sinh đúng 1 việc buồng phòng.</li>
          <li>Chuyển sang vai trò <strong>Buồng phòng</strong> để dọn, sau đó chuyển về Quản lý để duyệt sạch.</li>
          <li>Mở <strong>NTrip Marketplace</strong> và bấm <em>Nhận booking thử nghiệm từ NTrip</em>.</li>
        </ol>
        <div className="pt-2">
          <button type="button" onClick={() => navigate(`/${locale}/onboarding`)} className="text-xs font-semibold text-[#0066FF] hover:underline">
            Mở trình thiết lập nhanh 10 bước (Onboarding Wizard) →
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2 text-xs">
        <h2 className="text-sm font-semibold">Định nghĩa KPI quản trị khách sạn</h2>
        <div className="grid sm:grid-cols-2 gap-3 text-slate-600 dark:text-slate-300 pt-1">
          <div><strong>Occupancy Rate:</strong> Số đêm phòng đã bán ÷ Số đêm phòng khả dụng × 100</div>
          <div><strong>ADR:</strong> Doanh thu phòng ghi nhận ÷ Số đêm phòng đã bán</div>
          <div><strong>RevPAR:</strong> Doanh thu phòng ghi nhận ÷ Số đêm phòng khả dụng</div>
          <div><strong>Tiền cọc đảm bảo hoàn lại:</strong> Tách riêng, không cộng vào doanh thu</div>
        </div>
      </div>
    </div>
  );
};
