import type { SupportedCurrency, SupportedLocale } from '../config/app';
import { hasPermission } from '../permissions/rbac';
import type { DemoDatabase, RoleCode } from '../types/domain';
import { formatMoney } from '../utils/currency';
import { addDaysIso, todayIso } from '../utils/date';
import { normalizeSearchText } from '../utils/search';
import { buildChannelPerformance, computeKpis } from './analyticsService';

export interface NaviProResponse {
  answer: string;
  kpis?: Array<{ label: string; value: string }>;
  table?: { headers: string[]; rows: string[][] };
  links?: Array<{ label: string; path: string }>;
  isDemoNotice: true;
}

export function getSuggestedQuestions(locale: SupportedLocale): string[] {
  if (locale === 'en') {
    return [
      'How many rooms are available today?',
      'What is this month revenue?',
      'Which property has the highest occupancy?',
      'How many arrivals tomorrow?',
      'Which rooms need cleaning?',
      'Which sales channel generates the most revenue?',
      'Which expenses are due soon?',
      'Which owner contracts are expiring soon?',
    ];
  }
  if (locale === 'zh') {
    return [
      '今天还有多少可用空房？',
      '本月总营收是多少？',
      '哪个物业入住率最高？',
      '明天有多少位客人入住？',
      '哪些房间需要打扫？',
      '哪个渠道营收最高？',
      '哪些费用即将到期？',
    ];
  }
  if (locale === 'ja') {
    return [
      '今日の空室数はいくつですか？',
      '今月の売上はいくらですか？',
      '稼働率が最も高い施設は？',
      '明日のチェックイン予定数は？',
      '清掃が必要な客室は？',
      '最も売上の高い販売チャネルは？',
      '支払期限が近い経費は？',
    ];
  }
  return [
    'Hôm nay còn bao nhiêu phòng trống?',
    'Doanh thu tháng này là bao nhiêu?',
    'Khách sạn nào có công suất cao nhất?',
    'Ngày mai có bao nhiêu khách nhận phòng?',
    'Phòng nào đang cần vệ sinh?',
    'Kênh bán nào mang lại doanh thu cao nhất?',
    'Chi phí nào sắp đến hạn thanh toán?',
    'Hợp đồng chủ sở hữu nào sắp hết hạn?',
  ];
}

export function askNaviPro(params: {
  question: string;
  db: DemoDatabase;
  roleCode: RoleCode;
  locale: SupportedLocale;
  currency: SupportedCurrency;
  permittedPropertyIds: string[];
}): NaviProResponse {
  const { question, db, roleCode, locale, currency, permittedPropertyIds } = params;
  const q = normalizeSearchText(question);
  const today = todayIso();
  const tomorrow = addDaysIso(today, 1);
  const monthStart = today.slice(0, 7) + '-01';

  const propSet = new Set(permittedPropertyIds);
  const props = db.properties.filter((p) => propSet.has(p.id));
  const rooms = db.physicalRooms.filter((r) => propSet.has(r.propertyId));
  const reservations = db.reservations.filter((r) => propSet.has(r.propertyId));
  const transactions = db.transactions.filter((t) => propSet.has(t.propertyId));
  const hkTasks = db.housekeepingTasks.filter((t) => propSet.has(t.propertyId));
  const maint = db.maintenanceTickets.filter((m) => propSet.has(m.propertyId));
  const agreements = db.managementAgreements.filter((a) => propSet.has(a.propertyId));

  const canSeeFinance = hasPermission(roleCode, 'view_finance');
  const money = (v: number) => formatMoney(v, currency, locale);

  // 1. Available rooms today
  if (q.includes('phong trong') || q.includes('available') || q.includes('空房') || q.includes('空室')) {
    const vacantClean = rooms.filter((r) => r.active && r.operationalStatus === 'ACTIVE' && r.occupancyStatus === 'VACANT' && (r.housekeepingStatus === 'CLEAN' || r.housekeepingStatus === 'INSPECTED')).length;
    const vacantDirty = rooms.filter((r) => r.active && r.operationalStatus === 'ACTIVE' && r.occupancyStatus === 'VACANT' && r.housekeepingStatus !== 'CLEAN' && r.housekeepingStatus !== 'INSPECTED').length;
    const occupied = rooms.filter((r) => r.active && r.occupancyStatus === 'OCCUPIED').length;
    const ooo = rooms.filter((r) => r.active && r.operationalStatus !== 'ACTIVE').length;
    return {
      answer: `Hiện tại trong phạm vi quyền truy cập có ${vacantClean + vacantDirty} phòng trống (${vacantClean} phòng sạch sẵn sàng đón khách, ${vacantDirty} phòng cần dọn/kiểm tra).`,
      kpis: [
        { label: 'Sẵn sàng đón khách', value: `${vacantClean}` },
        { label: 'Trống nhưng chưa sạch', value: `${vacantDirty}` },
        { label: 'Đang có khách', value: `${occupied}` },
        { label: 'Đang bảo trì', value: `${ooo}` },
      ],
      links: [{ label: 'Mở sơ đồ phòng', path: `/${locale}/room-board` }],
      isDemoNotice: true,
    };
  }

  // 2. Revenue this month
  if (q.includes('doanh thu') || q.includes('revenue') || q.includes('营收') || q.includes('売上')) {
    if (!canSeeFinance) {
      return {
        answer: 'Vai trò hiện tại của bạn không có quyền xem dữ liệu tài chính và doanh thu chi tiết. Vui lòng chuyển sang vai trò Quản lý, Kế toán hoặc Chủ doanh nghiệp.',
        isDemoNotice: true,
      };
    }
    const kpi = computeKpis({ reservations, rooms, transactions, properties: props, startDate: monthStart, endDate: today });

    if (q.includes('kenh') || q.includes('channel') || q.includes('渠道') || q.includes('チャネル')) {
      const ch = buildChannelPerformance({ reservations, channels: db.channels }).slice(0, 6);
      return {
        answer: `Kênh bán có doanh thu cao nhất hiện là ${ch[0]?.name ?? '—'} với doanh thu gộp ${money(ch[0]?.grossRevenueVnd ?? 0)}.`,
        table: {
          headers: ['Kênh bán', 'Booking', 'Doanh thu gộp', 'Hoa hồng', 'Doanh thu thuần'],
          rows: ch.map((c) => [c.name, String(c.bookings), money(c.grossRevenueVnd), `${c.commissionRate}%`, money(c.netRevenueVnd)]),
        },
        links: [{ label: 'Mở Channel Manager', path: `/${locale}/channels` }],
        isDemoNotice: true,
      };
    }

    return {
      answer: `Tổng doanh thu ghi nhận từ ${monthStart} đến ${today} là ${money(kpi.totalRevenueVnd)} (từ ${kpi.soldRoomNights} đêm phòng).`,
      kpis: [
        { label: 'Doanh thu phòng', value: money(kpi.roomRevenueVnd) },
        { label: 'Doanh thu dịch vụ', value: money(kpi.serviceRevenueVnd) },
        { label: 'Chi phí vận hành', value: money(kpi.operatingExpensesVnd) },
        { label: 'Lợi nhuận ước tính', value: money(kpi.estimatedProfitVnd) },
      ],
      links: [{ label: 'Mở báo cáo quản trị', path: `/${locale}/reports` }],
      isDemoNotice: true,
    };
  }

  // 3. Highest occupancy property
  if (q.includes('cong suat') || q.includes('occupancy') || q.includes('入住率') || q.includes('稼働率')) {
    const ranked = props
      .map((p) => {
        const k = computeKpis({
          reservations: reservations.filter((r) => r.propertyId === p.id),
          rooms: rooms.filter((r) => r.propertyId === p.id),
          transactions: transactions.filter((t) => t.propertyId === p.id),
          properties: [p],
          startDate: monthStart,
          endDate: today,
        });
        return { name: p.name, city: p.city, occ: k.occupancyRate, rev: k.totalRevenueVnd };
      })
      .sort((a, b) => b.occ - a.occ);

    return {
      answer: `Cơ sở có công suất cao nhất tháng này là ${ranked[0]?.name ?? '—'} (${ranked[0]?.occ ?? 0}%).`,
      table: {
        headers: ['Cơ sở', 'Thành phố', 'Công suất', 'Doanh thu'],
        rows: ranked.slice(0, 5).map((r) => [r.name, r.city, `${r.occ}%`, canSeeFinance ? money(r.rev) : '—']),
      },
      links: [{ label: 'Xem danh sách cơ sở', path: `/${locale}/properties` }],
      isDemoNotice: true,
    };
  }

  // 4. Tomorrow arrivals
  if (q.includes('ngay mai') || q.includes('tomorrow') || q.includes('nhan phong') || q.includes('明天') || q.includes('明日')) {
    const arrivals = reservations.filter((r) => r.arrivalDate === tomorrow && r.status !== 'CANCELLED');
    return {
      answer: `Ngày mai (${tomorrow}) dự kiến có ${arrivals.length} đặt phòng nhận phòng.`,
      table: {
        headers: ['Mã đặt phòng', 'Khách hàng', 'Nguồn', 'Trạng thái'],
        rows: arrivals.slice(0, 8).map((a) => [a.reservationNumber, a.guestName, a.source, a.status]),
      },
      links: [{ label: 'Mở danh sách đặt phòng', path: `/${locale}/reservations` }],
      isDemoNotice: true,
    };
  }

  // 5. Cleaning / Housekeeping
  if (q.includes('ve sinh') || q.includes('buong') || q.includes('clean') || q.includes('打扫') || q.includes('清掃')) {
    const dirtyRooms = rooms.filter((r) => r.housekeepingStatus === 'DIRTY' || r.housekeepingStatus === 'CLEANING');
    const openTasks = hkTasks.filter((t) => t.status === 'PENDING' || t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS');
    return {
      answer: `Hiện có ${dirtyRooms.length} phòng đang bẩn hoặc đang dọn, cùng ${openTasks.length} công việc buồng phòng chưa hoàn tất.`,
      kpis: [
        { label: 'Phòng bẩn / đang dọn', value: `${dirtyRooms.length}` },
        { label: 'Việc buồng phòng mở', value: `${openTasks.length}` },
      ],
      links: [{ label: 'Mở buồng phòng', path: `/${locale}/housekeeping` }],
      isDemoNotice: true,
    };
  }

  // 6. Maintenance
  if (q.includes('bao tri') || q.includes('maintenance') || q.includes('维修') || q.includes('メンテナンス')) {
    const openMaint = maint.filter((m) => m.status !== 'CLOSED' && m.status !== 'COMPLETED');
    return {
      answer: `Có ${openMaint.length} phiếu bảo trì đang mở cần theo dõi.`,
      table: {
        headers: ['Mã phiếu', 'Khu vực', 'Danh mục', 'Ưu tiên', 'Trạng thái'],
        rows: openMaint.slice(0, 6).map((m) => [m.ticketNumber, m.areaName, m.category, m.priority, m.status]),
      },
      links: [{ label: 'Mở quản lý bảo trì', path: `/${locale}/maintenance` }],
      isDemoNotice: true,
    };
  }

  // 7. Expenses due soon
  if (q.includes('chi phi') || q.includes('den han') || q.includes('expense') || q.includes('费用') || q.includes('経費')) {
    if (!canSeeFinance) {
      return {
        answer: 'Vai trò hiện tại không có quyền xem khoản chi tài chính.',
        isDemoNotice: true,
      };
    }
    const due = transactions.filter((t) => t.type === 'EXPENSE' && (t.status === 'PENDING' || t.status === 'OVERDUE'));
    const totalDue = due.reduce((s, t) => s + t.amountVnd, 0);
    return {
      answer: `Có ${due.length} khoản chi đang chờ thanh toán hoặc quá hạn, tổng giá trị ${money(totalDue)}.`,
      table: {
        headers: ['Mã phiếu', 'Danh mục', 'Ngày đến hạn', 'Số tiền', 'Trạng thái'],
        rows: due.slice(0, 6).map((d) => [d.reference, d.category, d.dueDate ?? d.transactionDate, money(d.amountVnd), d.status]),
      },
      links: [{ label: 'Mở phiếu chi', path: `/${locale}/expenses` }],
      isDemoNotice: true,
    };
  }

  // 8. Owner contracts expiring soon
  if (q.includes('hop dong') || q.includes('chu so huu') || q.includes('contract') || q.includes('owner') || q.includes('合同') || q.includes('契約')) {
    const exp = agreements.filter((a) => a.status === 'EXPIRING_SOON');
    return {
      answer: `Có ${exp.length} hợp đồng quản lý chủ sở hữu sắp hết hạn cần ưu tiên gia hạn.`,
      table: {
        headers: ['Số hợp đồng', 'Mô hình', 'Ngày hết hạn', 'Trạng thái'],
        rows: exp.map((a) => [a.contractNumber, a.model, a.endDate, a.status]),
      },
      links: [{ label: 'Mở quản lý hợp đồng', path: `/${locale}/contracts` }],
      isDemoNotice: true,
    };
  }

  return {
    answer:
      'Tôi là Navi Pro (chế độ phân tích cục bộ Demo). Tôi trả lời trực tiếp dựa trên dữ liệu vận hành thực tế trong IndexedDB — không bịa số liệu. Hãy chọn một câu hỏi gợi ý bên dưới như công suất, doanh thu, phòng trống, lịch nhận phòng, buồng phòng, bảo trì hoặc hợp đồng.',
    links: [
      { label: 'Mở tổng quan', path: `/${locale}/dashboard` },
      { label: 'Mở lịch phòng', path: `/${locale}/calendar` },
    ],
    isDemoNotice: true,
  };
}
