import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../hooks/useI18n';

export const NotFoundPage: React.FC = () => {
  const { locale } = useI18n();
  const navigate = useNavigate();

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
      <div className="text-5xl font-bold font-mono-num text-[#10233F] dark:text-slate-200">404</div>
      <h1 className="mt-2 text-lg font-semibold">Không tìm thấy trang yêu cầu</h1>
      <p className="mt-1 text-xs text-slate-500 max-w-sm">Đường dẫn bạn truy cập không tồn tại hoặc đã thay đổi.</p>
      <button
        type="button"
        onClick={() => navigate(`/${locale}/dashboard`)}
        className="mt-5 px-5 py-2 rounded-lg bg-[#0066FF] text-white text-xs font-semibold hover:bg-blue-700"
      >
        Quay về Tổng quan
      </button>
    </div>
  );
};
