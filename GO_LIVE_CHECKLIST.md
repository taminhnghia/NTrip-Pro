# NTrip Pro — GO-LIVE CHECKLIST (V1.9.2 RC)

**Quyết định hiện tại:** **GO** cho staging / thiết lập ban đầu (`V1.9.2 RC`) · **HOLD** trước khi kích hoạt thương mại (`V2.0.0`, thanh toán thật & email khách hàng thật).

---

## Báo cáo PASS / FAIL / PENDING / BLOCKED thực tế

| Hạng mục | Trạng thái | Bằng chứng thực tế |
| --- | --- | --- |
| **1. Full System Audit & Build** | **PASS** | `tsc --noEmit` PASS, `vite build` PASS, `bun audit` 0 lỗ hổng (323 packages), `bun run check:i18n` 358 keys (`vi, en, zh, ja`), `bun run check:config` PASS. |
| **2. Automated Tests (Unit & Integration)** | **PASS** | Đã bổ sung kiểm thử cô lập DEMO/PROD (`src/tests/final-prod.test.ts`); xem số lượng chính xác tại `TEST_REPORT.md`. |
| **3. UI/UX, Responsive & Accessibility** | **PASS (Code)** | Layout gọn, dark/light, mobile-first, escaping đầy đủ trên marker bản đồ OSM. Kiểm thử trình duyệt thực tế phụ thuộc Playwright CI. |
| **4. Business Operations 360** | **PASS (Code/Unit)** | Đầy đủ các phân hệ Partner, Property, Tour, Booking, Restaurant, Transport, Spa, Customer, Finance, Marketing/Acquisition, Workforce, và BI/Navi Pro (`RULE_BASED_LOCAL`). |
| **5. NTrip Connect (API v1.2)** | **PENDING (Live)** | Hợp đồng API v1.2, ký HMAC-SHA256, chặn host nội bộ, outbox retry đã sẵn sàng (`NTRIP_INTEGRATION_CONTRACT.md`). Chờ kết nối thực tế với repo NTrip riêng. |
| **6. Geo & Map (Free OSM)** | **PASS (Code)** | Dùng Leaflet + OpenStreetMap miễn phí (không Google Maps API trả phí), click marker mở chi tiết, lọc/tìm kiếm theo khu vực & loại dịch vụ. |
| **7. Supabase Auth, Multi-Tenant & Migrations** | **BLOCKED (Live)** | 9 migrations forward-only (`202612230001`–`202612230009`), RLS, đăng nhập/đăng ký/quên mật khẩu Supabase thật trên `LoginPage.tsx` (tắt hẳn tài khoản demo ngoài `DEMO`). Chờ project Supabase thật. |
| **8. Payment & Finance (payOS v2)** | **BLOCKED (Live)** | Chống đặt/thanh toán trùng, fail-closed `502 DB_ERROR`, xác thực chữ ký HMAC-SHA256, audit `INVALID_AMOUNT`, hoàn tiền thủ công 2 bước. Chờ keys payOS & bài test VND 10.000 thật. |
| **9. DEMO & PRODUCTION Isolation** | **PASS** | `LoginPage.tsx` & `AccessDeniedCard.tsx` ẩn hoàn toàn tài khoản demo và nút chuyển vai trò ngoài `DEMO`. `resetDemoData()` bị chặn ngoài `DEMO`. Token auth giữ trong RAM (không ghi vào `localStorage`). |
| **10. Free Services First (AI)** | **PASS** | Navi Pro chạy `RULE_BASED_LOCAL` miễn phí khi chưa cấu hình `VITE_GEMINI_PROXY_URL`. Bản đồ dùng OSM miễn phí. Email mô phỏng an toàn trong `DEMO`. |
| **11. One-Time Setup Pack** | **PASS** | Đã có `.env.example`, `.env.vercel.template`, `ENVIRONMENT_VARIABLES.md`, `PRODUCTION_SETUP.md`, `scripts/check-config.ts` (`bun run check:config`), và trang `/admin/setup`. |
| **12. Playwright E2E (86 scenarios)** | **BLOCKED (Sandbox)** | 86 kịch bản trên đĩa (`0` skipped). Chưa chạy được trong sandbox vì thiếu Chromium cache — chạy trên GitHub Actions CI. |

---

## Duy nhất những cấu hình còn thiếu (cần TIM thiết lập 1 lần)

1. **Git Push & CI:** Push code lên GitHub và xác nhận workflow `NTrip Pro CI` pass đủ `86` kịch bản Playwright Chromium.
2. **Supabase Project (tách riêng khỏi NTrip Consumer):** Điền `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_DB_URL`; chạy 9 migrations `0001`–`0009`; bật xác thực email + Redirect URLs `/vi,/en,/zh,/ja`; test cách ly 2 tenant; diễn tập restore backup.
3. **Vercel Environment Variables:** Import `.env.vercel.template`, giữ `OPERATING_MODE=CONNECTED_PILOT` cho preview trước, xác nhận domain HTTPS + HSTS + `/admin/setup`.
4. **payOS Merchant (Sandbox → Live):** Điền `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`; đăng ký webhook `https://<domain>/api/payments/payos/webhook`; test 1 đơn VND 10.000 + hoàn tiền thủ công 2 bước khi được phê duyệt.
5. **Resend Email:** Xác minh DNS domain (SPF/DKIM/DMARC), điền `RESEND_API_KEY` + `EMAIL_FROM`, gửi thử 4 ngôn ngữ.
6. **Cron & Monitoring (tùy chọn):** Đặt `CRON_SECRET` (và `supabase/cron/expire_holds_pg_cron.sql` nếu cần giữ chỗ 1 phút); `VITE_SENTRY_DSN` nếu cần cảnh báo lỗi từ xa.
7. **NTrip Consumer Sync (giai đoạn nối app):** Đồng bộ `VITE_NTRIP_API_BASE_URL`, `NTRIP_WEBHOOK_URL`, `NTRIP_API_SIGNING_SECRET` giữa hai repo độc lập.
