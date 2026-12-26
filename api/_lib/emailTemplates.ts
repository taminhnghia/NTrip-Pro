// ============================================================================
// NTRIP PRO — ULTRA 01 · MULTILINGUAL TRANSACTIONAL EMAIL TEMPLATES
// Supported locales: vi (source), en, zh, ja
// Covers all 9 transactional notification categories.
// Pure template builders — zero secrets, safe plain-text bodies (no raw HTML injection).
// ============================================================================

export type EmailLocale = 'vi' | 'en' | 'zh' | 'ja';

export type EmailTemplateCode =
  | 'account_verification'
  | 'welcome'
  | 'password_recovery'
  | 'booking_confirmation'
  | 'payment_confirmation'
  | 'voucher_delivery'
  | 'booking_reminder'
  | 'payment_reminder'
  | 'booking_cancellation'
  | 'refund_confirmation'
  | 'partner_booking_notification'
  | 'settlement_notification'
  | 'operational_alert';

interface TemplateCopy {
  subject: string;
  body: string;
}

const TEMPLATES: Record<EmailTemplateCode, Record<EmailLocale, TemplateCopy>> = {
  account_verification: {
    vi: { subject: 'Xác nhận tài khoản NTrip Pro', body: 'Vui lòng xác nhận địa chỉ email của bạn để hoàn tất kích hoạt tài khoản NTrip Pro.' },
    en: { subject: 'Verify your NTrip Pro account', body: 'Please verify your email address to complete your NTrip Pro account activation.' },
    zh: { subject: '验证您的 NTrip Pro 账户', body: '请验证您的电子邮箱地址以完成 NTrip Pro 账户激活。' },
    ja: { subject: 'NTrip Pro アカウントの確認', body: 'NTrip Pro アカウントを有効化するため、メールアドレスをご確認ください。' },
  },
  welcome: {
    vi: { subject: 'Chào mừng đến với NTrip Pro', body: 'Tài khoản NTrip Pro của bạn đã sẵn sàng sử dụng.' },
    en: { subject: 'Welcome to NTrip Pro', body: 'Your NTrip Pro account is now ready to use.' },
    zh: { subject: '欢迎使用 NTrip Pro', body: '您的 NTrip Pro 账户已准备就绪。' },
    ja: { subject: 'NTrip Pro へようこそ', body: 'NTrip Pro アカウントのご利用準備が整いました。' },
  },
  password_recovery: {
    vi: { subject: 'Đặt lại mật khẩu NTrip Pro', body: 'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Nếu không phải bạn yêu cầu, vui lòng bỏ qua email này.' },
    en: { subject: 'Reset your NTrip Pro password', body: 'We received a password reset request for your account. If you did not request this, please ignore this email.' },
    zh: { subject: '重置您的 NTrip Pro 密码', body: '我们收到了您重置密码的请求。如非本人操作，请忽略此邮件。' },
    ja: { subject: 'NTrip Pro パスワード再設定', body: 'パスワード再設定のリクエストを受け付けました。お心当たりがない場合はこのメールを破棄してください。' },
  },
  booking_confirmation: {
    vi: { subject: 'Xác nhận đặt dịch vụ — {ref}', body: 'Đặt chỗ {ref} của bạn đã được xác nhận. Cảm ơn bạn đã sử dụng NTrip Pro.' },
    en: { subject: 'Booking confirmed — {ref}', body: 'Your booking {ref} has been confirmed. Thank you for choosing NTrip Pro.' },
    zh: { subject: '预订已确认 — {ref}', body: '您的预订 {ref} 已确认。感谢您选择 NTrip Pro。' },
    ja: { subject: 'ご予約確定のお知らせ — {ref}', body: 'ご予約 {ref} が確定しました。NTrip Pro をご利用いただきありがとうございます。' },
  },
  payment_confirmation: {
    vi: { subject: 'Xác nhận thanh toán — {ref}', body: 'Thanh toán cho đơn {ref} đã được hệ thống ghi nhận và đối soát thành công.' },
    en: { subject: 'Payment confirmed — {ref}', body: 'Payment for reference {ref} has been verified and reconciled successfully.' },
    zh: { subject: '支付已确认 — {ref}', body: '订单 {ref} 的付款已验证并对账成功。' },
    ja: { subject: 'お支払い完了のお知らせ — {ref}', body: 'ご注文 {ref} のお支払いが確認されました。' },
  },
  voucher_delivery: {
    vi: { subject: 'Mã voucher đặt chỗ — {ref}', body: 'Voucher của bạn cho đặt chỗ {ref} đã sẵn sàng. Vui lòng xuất trình mã {voucher} khi sử dụng dịch vụ.' },
    en: { subject: 'Your booking voucher — {ref}', body: 'Your voucher for booking {ref} is ready. Please present code {voucher} at check-in.' },
    zh: { subject: '您的电子凭证 — {ref}', body: '预订 {ref} 的凭证已生成，请在核销时出示 {voucher}。' },
    ja: { subject: 'バウチャー発行のお知らせ — {ref}', body: 'ご予約 {ref} のバウチャーが発行されました。ご利用時に {voucher} をご提示ください。' },
  },
  booking_reminder: {
    vi: { subject: 'Nhắc lịch sử dụng dịch vụ — {ref}', body: 'Đặt chỗ {ref} của bạn sắp diễn ra trong vòng 24 giờ tới. Vui lòng kiểm tra thời gian và địa điểm.' },
    en: { subject: 'Upcoming booking reminder — {ref}', body: 'Your booking {ref} is coming up within 24 hours. Please check the time and venue details.' },
    zh: { subject: '行程提醒 — {ref}', body: '您的预订 {ref} 将在 24 小时内开始，请留意时间与地点。' },
    ja: { subject: 'ご予約リマインダー — {ref}', body: 'ご予約 {ref} が24時間以内に迫っています。日時と場所をご確認ください。' },
  },
  payment_reminder: {
    vi: { subject: 'Nhắc thanh toán giữ chỗ — {ref}', body: 'Đơn giữ chỗ {ref} sắp hết hạn. Vui lòng hoàn tất thanh toán để giữ chỗ.' },
    en: { subject: 'Payment reminder — {ref}', body: 'Your held booking {ref} is expiring soon. Please complete payment to secure availability.' },
    zh: { subject: '待付款提醒 — {ref}', body: '您的预留订单 {ref} 即将过期，请尽快完成付款以保留名额。' },
    ja: { subject: 'お支払い期限のお知らせ — {ref}', body: '仮予約 {ref} の有効期限が近づいています。お支払いをお済ませください。' },
  },
  booking_cancellation: {
    vi: { subject: 'Xác nhận hủy đặt chỗ — {ref}', body: 'Đặt chỗ {ref} đã được hủy theo yêu cầu. Mọi khoản hoàn tiền đủ điều kiện sẽ được xử lý và thông báo riêng.' },
    en: { subject: 'Booking cancelled — {ref}', body: 'Booking {ref} has been cancelled. Any eligible refund will be processed and confirmed separately.' },
    zh: { subject: '预订已取消 — {ref}', body: '预订 {ref} 已取消。符合条件的退款将另行处理并通知。' },
    ja: { subject: 'ご予約キャンセル完了 — {ref}', body: 'ご予約 {ref} はキャンセルされました。返金対象の場合は別途ご案内いたします。' },
  },
  refund_confirmation: {
    vi: { subject: 'Cập nhật trạng thái hoàn tiền — {ref}', body: 'Yêu cầu hoàn tiền cho {ref} đã được cập nhật trạng thái: {status}.' },
    en: { subject: 'Refund status update — {ref}', body: 'Your refund request for {ref} has been updated to status: {status}.' },
    zh: { subject: '退款状态更新 — {ref}', body: '订单 {ref} 的退款状态已更新为：{status}。' },
    ja: { subject: '返金状況のお知らせ — {ref}', body: 'ご注文 {ref} の返金ステータスが {status} に更新されました。' },
  },
  partner_booking_notification: {
    vi: { subject: 'Đơn đặt dịch vụ mới — {ref}', body: 'Cơ sở của bạn vừa nhận được đặt chỗ mới {ref}. Vui lòng mở bảng điều hành để chuẩn bị phục vụ.' },
    en: { subject: 'New partner booking — {ref}', body: 'Your business received a new booking {ref}. Please open the operations console to prepare fulfillment.' },
    zh: { subject: '新订单通知 — {ref}', body: '您的门店收到新预订 {ref}，请登录运营后台准备接待。' },
    ja: { subject: '新規予約のお知らせ — {ref}', body: '新しい予約 {ref} が入りました。管理画面からご対応ください。' },
  },
  settlement_notification: {
    vi: { subject: 'Thông báo đối soát hoa hồng & thanh toán — {ref}', body: 'Kỳ đối soát {ref} đã sẵn sàng để rà soát và phê duyệt trong Trung tâm Tài chính.' },
    en: { subject: 'Partner settlement ready — {ref}', body: 'Settlement batch {ref} is ready for review and approval in the Financial Operations Center.' },
    zh: { subject: '结算单提醒 — {ref}', body: '结算批次 {ref} 已生成，请在财务中心审核确认。' },
    ja: { subject: '精算レポートのご案内 — {ref}', body: '精算バッチ {ref} の確認準備が整いました。財務管理画面でご確認ください。' },
  },
  operational_alert: {
    vi: { subject: 'Cảnh báo vận hành NTrip Pro — {ref}', body: 'Hệ thống ghi nhận cảnh báo cần xử lý: {ref}. Vui lòng kiểm tra trang System Health.' },
    en: { subject: 'NTrip Pro operational alert — {ref}', body: 'An operational issue requires attention: {ref}. Please inspect the System Health Center.' },
    zh: { subject: 'NTrip Pro 运维告警 — {ref}', body: '检测到需要处理的运维事件：{ref}，请检查系统健康中心。' },
    ja: { subject: 'NTrip Pro 運用アラート — {ref}', body: '確認が必要な運用イベントが発生しました: {ref}。システムヘルス画面をご確認ください。' },
  },
};

export function renderEmailTemplate(
  code: EmailTemplateCode,
  locale: EmailLocale,
  vars: Record<string, string | number> = {}
): TemplateCopy {
  const entry = TEMPLATES[code]?.[locale] ?? TEMPLATES[code]?.vi ?? {
    subject: 'NTrip Pro Notification',
    body: 'You have a new notification from NTrip Pro.',
  };
  const interpolate = (str: string) =>
    str.replace(/\{(\w+)\}/g, (_match, key) =>
      vars[key] !== undefined ? String(vars[key]) : ''
    );
  return {
    subject: interpolate(entry.subject).slice(0, 160),
    body: interpolate(entry.body).slice(0, 5000),
  };
}

export const ALL_EMAIL_TEMPLATE_CODES = Object.keys(TEMPLATES) as EmailTemplateCode[];
export const ALL_EMAIL_LOCALES: EmailLocale[] = ['vi', 'en', 'zh', 'ja'];
