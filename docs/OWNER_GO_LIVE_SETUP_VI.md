# Hướng Dẫn Cấu Hình & Go-Live Dành Cho Chủ Sở Hữu (Ultra Engineering Prompt 01)

> **Trạng thái phiên bản:** Đang **HOLD ở `1.8.0`**. Chỉ nâng lên `2.0.0 Commercial Ready` sau khi toàn bộ các bước kiểm thử thực tế dưới đây đạt **PASS** và có phê duyệt rõ ràng từ chủ sở hữu.
>
> **Nguyên tắc bảo mật tuyệt đối:** Không bao giờ dán khóa bí mật (`sb_secret_*`, `PAYOS_*`, `RESEND_API_KEY`, `CRON_SECRET`, `SUPABASE_DB_URL`) vào trình duyệt, GitHub, hoặc biến bắt đầu bằng `VITE_`.

## 1. Liên kết trang quản trị chính thức

- **Supabase API Keys:** https://supabase.com/dashboard/project/_/settings/api-keys
- **Supabase SQL Editor:** https://supabase.com/dashboard/project/_/sql/new
- **Supabase Auth URL Config:** https://supabase.com/dashboard/project/_/auth/url-configuration
- **Supabase Storage Buckets:** https://supabase.com/dashboard/project/_/storage/buckets
- **Supabase Backups:** https://supabase.com/dashboard/project/_/database/backups/scheduled
- **payOS Merchant Portal:** https://my.payos.vn/
- **Resend Domains (Email):** https://resend.com/domains
- **Vercel Dashboard:** https://vercel.com/dashboard
- **Sentry Console (Monitoring):** https://sentry.io/

## 2. Biến môi trường trên Vercel (Hỗ trợ khóa Supabase mới)

Hệ thống **ưu tiên bộ khóa mới của Supabase** (`sb_publishable_*` và `sb_secret_*`) và giữ tương thích dự phòng với khóa legacy JWT (`anon` / `service_role`). Xem bảng đầy đủ tại `docs/SERVICE_CONFIGURATION_MATRIX.md`.

### Biến Public (tiền tố `VITE_`, an toàn cho trình duyệt)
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

### Biến Server-Only (TUYỆT ĐỐI KHÔNG dùng tiền tố `VITE_`)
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

## 3. Chạy Database Migrations (0001–0009)

Vào **Supabase SQL Editor** và chạy lần lượt **9 file** theo đúng thứ tự (forward-only, không xóa dữ liệu):
1. `supabase/migrations/202612230001_ntrip_pro_foundation.sql`
2. `supabase/migrations/202612230002_rls_and_security.sql`
3. `supabase/migrations/202612230003_pilot_constraints_and_triggers.sql`
4. `supabase/migrations/202612230004_security_hardening_and_tracking.sql`
5. `supabase/migrations/202612230005_atomic_booking_v2_and_finance.sql`
6. `supabase/migrations/202612230006_storage_notifications_and_payos.sql`
7. `supabase/migrations/202612230007_release12_security_and_workers.sql`
8. `supabase/migrations/202612230008_release13_supabase_keys_and_go_live.sql`
9. `supabase/migrations/202612230009_ultra01_unified_ops_and_diagnostics.sql`

Kiểm tra đủ cả 9 phiên bản sau khi chạy:
```sql
SELECT version, name FROM public.schema_migrations ORDER BY version;
SELECT public.allocate_payos_order_code();
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = false;
```
- Bảng thứ 3 **phải trả về 0 dòng** (tất cả bảng đều bật RLS). Xem chi tiết checksum & sao lưu trong `docs/DATABASE_MIGRATION_GUIDE.md`.

## 4. Cron hết hạn giữ chỗ (`pg_cron`)

Vercel Hobby chỉ gọi `/api/cron/operations` 1 lần/ngày. Để tự động nhả giữ chỗ **mỗi phút**:
1. Bật extension **`pg_cron`** trong Supabase Dashboard → Database → Extensions.
2. Chạy `supabase/cron/expire_holds_pg_cron.sql` trong SQL Editor.
3. Kiểm tra bằng `SELECT jobname, schedule, active FROM cron.job;`.

## 5. Thanh toán payOS, Webhook & Hoàn tiền có đối soát

1. Đăng ký webhook tại https://my.payos.vn/ trỏ về:
   `https://<domain-cua-ban>/api/payments/payos/webhook`
2. Xác minh probe từ payOS trả HTTP `200` (`probe: true`, không tạo đơn giả).
3. Test **1 giao dịch thật VND 10.000** trên tài khoản staging/live được phép:
   - Tạo link qua `POST /api/payments/payos/create` (không gửi `amount` từ client).
   - Quét QR → webhook cập nhật `payment_intents = PAID`, `booking_groups = CONFIRMED`, `orders = CONFIRMED`, cấp `booking_vouchers`, ghi `financial_ledger_entries`.
   - Gửi lại webhook trùng → trả `duplicate: true` và **không** ghi sổ kép.
4. **Quy trình hoàn tiền thủ công 2 bước (payOS v2 không có hoàn tiền tự động):**
   - Bước 1: `POST /api/payments/payos/refund` ghi nhận `MANUAL_PENDING_BANK` (có kiểm tra vai trò và trần số tiền).
   - Bước 2: Sau khi kế toán chuyển khoản ngân hàng hoàn tiền thành công, gọi `PATCH /api/payments/payos/refund` kèm **`refundReference` (>= 4 ký tự)** để chạy RPC `complete_manual_refund_tx` (ghi sổ cái debit, audit event, thông báo khách và chuyển sang `MANUAL_REFUNDED`). Ràng buộc DB chặn tuyệt đối đánh dấu hoàn tiền nếu thiếu mã tham chiếu.

## 6. Kiểm tra bằng Trình cấu hình hệ thống V4 (17 bước bảo mật)

Endpoint công khai `/api/health` đã được thu gọn (không lộ `missingEnvVars` hay `keySources`, từ chối `?probe=1` với HTTP `401`). Sau khi deploy Vercel:
1. Đăng nhập tài khoản `PLATFORM_ADMIN`.
2. Mở `/vi/admin/setup-wizard`.
3. Dán Supabase user access token JWT tạm thời vào ô kiểm tra (chỉ giữ trên RAM, không lưu vào trình duyệt).
4. Nhấn **Chạy chẩn đoán bảo mật** (gọi `GET /api/admin/setup-diagnostics`).
5. Xử lý mọi mục `NOT_CONFIGURED`, `ERROR`, hoặc `BLOCKED` cho tới khi các cổng hạ tầng đạt `VERIFIED` và hoàn tất nghiệm thu thực tế (`docs/COMMERCIAL_ACCEPTANCE_CHECKLIST.md`).

## 7. Sao lưu & Diễn tập khôi phục

Thực hiện theo `docs/DATABASE_MIGRATION_GUIDE.md`: bật auto backup trên Supabase, chạy `pg_dump` trước mỗi lần migrate production, và diễn tập `pg_restore` vào DB thử nghiệm tách biệt.
