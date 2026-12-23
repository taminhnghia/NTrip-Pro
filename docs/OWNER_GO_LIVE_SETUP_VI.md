# Hướng Dẫn Cấu Hình & Go-Live Dành Cho Chủ Sở Hữu (Release 13)

> **Trạng thái phiên bản:** Đang **HOLD ở `1.8.0`**. Chỉ nâng lên `2.0.0 Commercial Ready` sau khi toàn bộ các bước kiểm thử thực tế dưới đây đạt **PASS** và có phê duyệt rõ ràng từ chủ sở hữu.
>
> **Nguyên tắc bảo mật tuyệt đối:** Không bao giờ dán khóa bí mật (`sb_secret_*`, `PAYOS_*`, `RESEND_API_KEY`, `CRON_SECRET`, `SUPABASE_DB_URL`) vào trình duyệt, GitHub, hoặc biến bắt đầu bằng `VITE_`.

## 1. Liên kết trang quản trị chính thức

- **Supabase API Keys:** https://supabase.com/dashboard/project/_/settings/api-keys
- **Supabase SQL Editor:** https://supabase.com/dashboard/project/_/sql/new
- **Supabase Auth URL Config:** https://supabase.com/dashboard/project/_/auth/url-configuration
- **Supabase Storage Buckets:** https://supabase.com/dashboard/project/_/storage/buckets
- **payOS Merchant Portal:** https://my.payos.vn/
- **Resend Domains (Email):** https://resend.com/domains
- **Vercel Dashboard:** https://vercel.com/dashboard
- **Sentry Console (Monitoring):** https://sentry.io/

## 2. Biến môi trường trên Vercel (Hỗ trợ khóa Supabase mới)

Hệ thống **ưu tiên bộ khóa mới của Supabase** (`sb_publishable_*` và `sb_secret_*`) và vẫn giữ tương thích dự phòng với khóa legacy JWT (`anon` / `service_role`):

### Biến Public (có tiền tố `VITE_`, an toàn cho trình duyệt)
```env
VITE_OPERATING_MODE=CONNECTED_PILOT   # hoặc PRODUCTION sau khi nghiệm thu
VITE_PUBLIC_APP_URL=https://ntrip-pro.vercel.app
VITE_API_BASE_URL=https://ntrip-pro.vercel.app
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
# Dự phòng legacy (chỉ điền nếu chưa chuyển sang Publishable Key):
# VITE_SUPABASE_ANON_KEY=
VITE_NTRIP_API_BASE_URL=
VITE_SENTRY_DSN=
```

### Biến Server-Only (TUYỆT ĐỐI KHÔNG có tiền tố `VITE_`)
```env
APP_URL=https://ntrip-pro.vercel.app
SUPABASE_SECRET_KEY=sb_secret_...
# Dự phòng legacy (chỉ điền nếu chưa chuyển sang Secret Key):
# SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_URL=postgresql://...

PAYOS_CLIENT_ID=
PAYOS_API_KEY=
PAYOS_CHECKSUM_KEY=

RESEND_API_KEY=
EMAIL_FROM=no-reply@<domain-da-xac-minh>

CRON_SECRET=<chuoi-ngau-nhien-dai-toi-thieu-32-ky-tu>
NTRIP_WEBHOOK_URL=
NTRIP_API_SIGNING_SECRET=
SENTRY_DSN=
```

## 3. Chạy Database Migrations (0001–0008)

Vào **Supabase SQL Editor** và chạy lần lượt **8 file** theo đúng thứ tự (không xóa dữ liệu):
1. `supabase/migrations/202612230001_ntrip_pro_foundation.sql`
2. `supabase/migrations/202612230002_rls_and_security.sql`
3. `supabase/migrations/202612230003_pilot_constraints_and_triggers.sql`
4. `supabase/migrations/202612230004_security_hardening_and_tracking.sql`
5. `supabase/migrations/202612230005_atomic_booking_v2_and_finance.sql`
6. `supabase/migrations/202612230006_storage_notifications_and_payos.sql`
7. `supabase/migrations/202612230007_release12_security_and_workers.sql`
8. `supabase/migrations/202612230008_release13_supabase_keys_and_go_live.sql`

Kiểm tra nhanh sau khi chạy:
```sql
SELECT version, name FROM public.schema_migrations ORDER BY version;
SELECT public.allocate_payos_order_code();
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = false;
```
- Bảng thứ 3 **phải trả về 0 dòng** (tất cả bảng đều bật RLS).

## 4. Cron hết hạn giữ chỗ (Khắc phục giới hạn Vercel Hobby)

Vercel Hobby chỉ cho phép gọi `/api/cron/operations` 1 lần/ngày. Để tự động nhả giữ chỗ (hold) **mỗi phút**:
1. Bật extension **`pg_cron`** trong Supabase Dashboard → Database → Extensions.
2. Chạy file `supabase/cron/expire_holds_pg_cron.sql` trong SQL Editor.
3. Kiểm tra bằng `SELECT jobname, schedule, active FROM cron.job;`.

## 5. Thanh toán payOS, Webhook & Hoàn tiền thực tế

1. Đăng ký webhook tại https://my.payos.vn/ trỏ về:
   `https://<domain-cua-ban>/api/payments/payos/webhook`
2. Kiểm tra probe xác minh từ payOS trả HTTP `200` (`probe: true`, không tạo đơn giả).
3. Test **1 giao dịch thật VND 10.000** trên tài khoản staging/live được phép:
   - Tạo link qua `POST /api/payments/payos/create` (không gửi `amount` từ client).
   - Quét QR thanh toán → webhook cập nhật `payment_intents = PAID`, `booking_groups = CONFIRMED`, `orders = CONFIRMED`, cấp `booking_vouchers`, ghi `financial_ledger_entries`.
   - Gửi lại webhook trùng → phải trả `duplicate: true` và **không** ghi sổ kép.
4. **Quy trình hoàn tiền:** payOS API v2 **không** hỗ trợ hoàn tiền tự động cho link QR. Khi cần hoàn tiền, gọi `POST /api/payments/payos/refund` để ghi nhận `MANUAL_PENDING_BANK` có kiểm soát vai trò và trần số tiền, sau đó chuyển khoản/hoàn tiền thủ công qua ngân hàng hoặc cổng merchant payOS và lưu mã tham chiếu.

## 6. Kiểm tra bằng Trình cấu hình hệ thống V3 (12 bước)

Sau khi deploy Vercel:
1. Đăng nhập tài khoản `PLATFORM_ADMIN`.
2. Mở `/vi/admin/setup-wizard`.
3. Nhấn **Kiểm tra kết nối thực tế** (gọi `GET /api/health?probe=1`).
4. Đảm bảo tất cả 12 mục chuyển sang **VERIFIED** (không còn `ERROR` hoặc `NOT CONFIGURED`) trước khi bật `VITE_OPERATING_MODE=PRODUCTION`.

## 7. Cổng kiểm tra cuối cùng trước khi nâng lên `2.0.0`

- [ ] Migrations `0001`–`0008` chạy sạch trên Supabase thật và `schema_migrations` đủ 8 dòng
- [ ] Kiểm thử cách ly 2 tenant độc lập (Tenant B không đọc/sửa được Tenant A)
- [ ] Giao dịch payOS thật VND 10.000 + chống trùng webhook + phát hành voucher
- [ ] Gửi email Resend thành công đủ 4 ngôn ngữ VI, EN, ZH, JA
- [ ] Chạy cron `/api/cron/operations` (với `CRON_SECRET`) và `pg_cron` mỗi phút
- [ ] Đồng bộ chéo với kho mã nguồn NTrip qua `/api/ntrip/v1-2`
- [ ] Chạy Playwright E2E Desktop & Mobile trên GitHub Actions xanh
- [ ] Kiểm tra sao lưu & phục hồi (backup/restore drill) trên Supabase thật
- [ ] Xác nhận domain HTTPS và `/vi`, `/en`, `/zh`, `/ja` hard-refresh HTTP 200
- [ ] Phê duyệt chính thức của chủ sở hữu để nâng version `1.8.0` → `2.0.0`
