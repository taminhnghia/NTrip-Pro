# Hướng dẫn Cấu hình & Đưa NTrip Pro lên Vận hành Thật (Go-Live)

> **Lưu ý bảo mật:** Tài liệu này **không** chứa mật khẩu hay khóa bí mật thật. Chỉ nhập các khóa bí mật (`SUPABASE_SERVICE_ROLE_KEY`, `PAYOS_*`, `RESEND_API_KEY`, `CRON_SECRET`) trong **Vercel → Settings → Environment Variables**. **Tuyệt đối không** gắn tiền tố `VITE_` cho khóa bí mật.

Phiên bản mã nguồn hiện tại: **`1.8.0` (Giữ nguyên — chỉ nâng lên `2.0.0` sau khi hoàn thành toàn bộ bước nghiệm thu bên dưới).**

---

## 1. Tạo hoặc kết nối dự án Supabase

1. Đăng nhập: https://supabase.com/dashboard
2. Tạo dự án **riêng biệt** cho NTrip Pro (tách bạch Staging/Pilot và Production; không dùng chung cơ sở dữ liệu với NTrip).
3. Vào **Project Settings → API** và lấy:
   - `VITE_SUPABASE_URL` (HTTPS URL)
   - `VITE_SUPABASE_ANON_KEY` (khóa công khai `anon`)
   - `SUPABASE_SERVICE_ROLE_KEY` (**CHỈ server-side**, tuyệt đối không đặt dưới `VITE_`)
4. Vào **Project Settings → Database** lấy chuỗi kết nối `SUPABASE_DB_URL`.
5. **Kết quả mong đợi:** Dự án hiển thị trạng thái **Active / Healthy**.

---

## 2. Chạy toàn bộ Migration SQL (`0001` – `0007`)

Chạy lần lượt theo đúng thứ tự trong thư mục `supabase/migrations/` qua Supabase CLI (`supabase db push`) hoặc SQL Editor:

1. `202612230001_ntrip_pro_foundation.sql`
2. `202612230002_rls_and_security.sql`
3. `202612230003_pilot_constraints_and_triggers.sql`
4. `202612230004_security_hardening_and_tracking.sql`
5. `202612230005_atomic_booking_v2_and_finance.sql`
6. `202612230006_storage_notifications_and_payos.sql`
7. `202612230007_release12_security_and_workers.sql`

Kiểm tra kết quả bằng SQL:
```sql
SELECT version, name, applied_at FROM public.schema_migrations ORDER BY version;
```
**Kết quả mong đợi:** Có đủ 7 dòng từ `202612230001` đến `202612230007`, không có bảng nào ở schema `public` bị tắt RLS.

---

## 3. Cấu hình biến môi trường trên Vercel

1. Mở: https://vercel.com/dashboard → Chọn project **NTrip Pro** → **Settings → Environment Variables**.
2. **Nhóm công khai (`VITE_*`):**
   - `VITE_OPERATING_MODE` (`CONNECTED_PILOT` trước, sau đó mới chuyển `PRODUCTION`)
   - `VITE_PUBLIC_APP_URL` (`https://<ten-mien-cua-ban>`)
   - `VITE_API_BASE_URL` (`https://<ten-mien-cua-ban>`)
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_SENTRY_DSN` (tùy chọn)
3. **Nhóm bí mật server-side (KHÔNG gắn `VITE_`):**
   - `APP_URL` (`https://<ten-mien-cua-ban>`)
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_DB_URL`
   - `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`
   - `RESEND_API_KEY`, `EMAIL_FROM`
   - `CRON_SECRET` (chuỗi ngẫu nhiên dài ≥ 32 ký tự)
   - `SENTRY_DSN` (tùy chọn)
   - `NTRIP_API_SIGNING_SECRET`, `NTRIP_WEBHOOK_URL` (khi kết nối NTrip)
4. Nhấn **Redeploy** để Vercel áp dụng biến mới.

---

## 4. Cấu hình cổng thanh toán payOS

1. Đăng nhập: https://my.payos.vn/
2. Tạo kênh thanh toán chính thức (hoặc kênh thử nghiệm cho `CONNECTED_PILOT`).
3. Lấy 3 khóa `Client ID`, `API Key`, `Checksum Key` và lưu vào Vercel đúng tên `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`.
4. **Lưu ý:** Server tự động tính toán số tiền thanh toán từ database (`booking_groups` / `orders`) — trình duyệt không thể tự sửa giá tiền.

---

## 5. Đăng ký Webhook URL của payOS

1. Trong payOS Merchant Portal → **Cài đặt Webhook**, dán đường dẫn:
   `https://<ten-mien-cua-ban>/api/payments/payos/webhook`
2. Lưu để payOS gửi yêu cầu kiểm tra (probe).
3. **Kết quả mong đợi:**
   - Gói probe hợp lệ trả về HTTP `200` (`probe: true`), **không** tạo đơn thanh toán giả.
   - Gói giả mạo chữ ký trả về HTTP `401`.
   - Giao dịch thật chỉ được xác nhận khi database ghi bền vững thành công và chạy transaction `reconcile_payos_webhook_tx`.

---

## 6. Cấu hình email giao dịch (Resend)

1. Đăng nhập: https://resend.com/domains
2. Thêm tên miền gửi email (ví dụ `no-reply@<ten-mien-cua-ban>`).
3. Khai báo đúng các bản ghi DNS **SPF, DKIM, DMARC** mà Resend hiển thị.
4. Khi trạng thái chuyển **Verified**, điền `RESEND_API_KEY` và `EMAIL_FROM` vào Vercel rồi redeploy.
5. Kiểm tra gửi thử email ở cả 4 ngôn ngữ VI / EN / ZH / JA.

---

## 7. Chạy kiểm thử Connected Pilot

1. Vào GitHub Repository → **Settings → Secrets and variables → Actions**.
2. Thêm secret **môi trường thử nghiệm riêng biệt** (tuyệt đối không dùng DB production):
   - `PILOT_SUPABASE_DB_URL`
   - `PILOT_SUPABASE_URL`
   - `PILOT_SUPABASE_ANON_KEY`
3. Chạy thủ công workflow **Connected Pilot Integration Tests** (`connected-pilot-tests.yml`).
4. **Kết quả mong đợi:** Toàn bộ test Release 09/10/11/12 pass, không có bảng `public` nào thiếu RLS, truy cập ẩn danh vào `orders` / `payos_webhook_events` / `financial_ledger_entries` bị từ chối.

---

## 8. Kiểm tra tác vụ chạy nền (Cron Workers)

1. Endpoint: `/api/cron/operations` (cấu hình sẵn trong `vercel.json`).
2. Gọi không có token → phải trả về HTTP `401`.
3. Gọi kèm header `Authorization: Bearer <CRON_SECRET>` → chạy thực sự 7 worker (`expire_holds`, `reconcile_pending_payments`, `retry_failed_webhooks`, `process_outbox`, `send_booking_reminders`, `send_settlement_reminders`, `cleanup_orphaned_files`) và ghi số lượng xử lý thực vào bảng `public.scheduled_job_runs`.
4. **Lưu ý gói Vercel:** Gói Hobby chỉ cho chạy cron mỗi ngày 1 lần (`0 0 * * *`). Khuyến nghị nâng Vercel Pro hoặc dùng Supabase Cron (`pg_cron`) để quét giữ chỗ mỗi 5–15 phút.

---

## 9. Kết nối ứng dụng khách hàng NTrip

1. Endpoint chuẩn chia sẻ dữ liệu duy nhất:
   - `GET /api/ntrip/v1-2?action=catalog`
   - `GET /api/ntrip/v1-2?action=booking-status&bookingId=<UUID>` (yêu cầu Bearer token)
   - `GET /api/ntrip/v1-2?action=payment-status&bookingId=<UUID>` (yêu cầu Bearer token)
2. Xem thêm đặc tả `docs/openapi/ntrip-pro-v1.2.yaml` và `docs/NTRIP_INTEGRATION_GUIDE.md`.
3. Không sửa repository NTrip riêng biệt trước khi hai bên thống nhất khóa ký `NTRIP_API_SIGNING_SECRET`.

---

## 10. Kích hoạt chế độ `PRODUCTION`

Chỉ chuyển `VITE_OPERATING_MODE=PRODUCTION` trên Vercel **sau khi** các bước 1–8 đều hoàn tất trên môi trường staging/pilot:
- Kiểm tra `GET https://<ten-mien-cua-ban>/api/health` trả về HTTP `200` không lộ bí mật.
- Mở `/:locale/admin/system-health` và `/:locale/admin/setup-wizard` để xác nhận trạng thái thực tế.

---

## 11. Kết nối tên miền riêng (Custom Domain)

1. Vào **Vercel → Settings → Domains** → Thêm tên miền chính và `www`.
2. Trỏ DNS đúng bản ghi `A` / `CNAME` Vercel cung cấp.
3. Chờ cấp chứng chỉ SSL/HTTPS tự động.
4. Cập nhật lại `VITE_PUBLIC_APP_URL`, `VITE_API_BASE_URL`, `APP_URL`, URL redirect trong Supabase Auth, và Webhook URL trong payOS sang tên miền chính thức.

---

## 12. Nghiệm thu cuối trước khi nâng lên `2.0.0 Commercial Ready`

- [ ] Toàn bộ test đơn vị, tích hợp, CI Connected Pilot và Playwright Desktop/Mobile đều xanh.
- [ ] Thử nghiệm giao dịch payOS giá trị nhỏ (**10.000 VND**): tạo link → quét QR thanh toán → webhook cập nhật đơn `CONFIRMED` + xuất voucher → đối soát sổ cái → hủy/hoàn thử.
- [ ] Thử nghiệm sao lưu & phục hồi DB trên dự án staging.
- [ ] Kiểm tra 2 tài khoản thuộc 2 tenant khác nhau không thể đọc/hủy thanh toán của nhau.
- [ ] Kiểm tra refresh trực tiếp `/vi`, `/en`, `/zh`, `/ja` đều trả về HTTP `200`.
- [ ] Xác nhận điều khoản dịch vụ, chính sách bảo mật và hoàn tiền bởi chủ doanh nghiệp.
