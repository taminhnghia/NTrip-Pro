import { getCategoryMediaUrl, mapProductTypeToMediaCategory, mapUnitTypeToMediaCategory, type MediaCategory } from '../../config/mediaRegistry';
import { slugifyItem } from '../../services/marketplaceRouteService';
import type { DemoDatabase, LocalizedText } from '../../types/domain';
import type { MarketplaceDatabase, MarketplacePartner } from '../../types/marketplace';
import type {
  MarketplaceV13Database,
  ProductMaster,
  ServiceUnit,
  ServiceUnitType,
  SharedResource,
  StorefrontThemeId,
  Venue,
  WorkshopSessionRecord,
} from '../../types/v13';
import { addDaysIso, todayIso } from '../../utils/date';
import { applyV131Migration } from './v131Seed';
import { createDefaultStorefrontBlocks } from './v13Seed';

export const V132_MIGRATION_VERSION = 132;

const loc = (vi: string, en: string, zh?: string, ja?: string): LocalizedText => ({
  vi,
  en,
  zh: zh ?? en,
  ja: ja ?? en,
});

const sched = (openTime = '07:00', closeTime = '22:00') => ({
  openTime,
  closeTime,
  daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
});

const EXTRA_COFFEE_BANK: [string, string, number, string][] = [
  ['Cold Brew Mật Ong Rừng', 'Cold Brew', 62000, 'Ủ lạnh 18 giờ kết hợp mật ong rừng Tây Nguyên.'],
  ['Espresso Tonic Chanh Vàng', 'Cold Brew', 58000, 'Vị tươi mát giữa tonic ga nhẹ và espresso rang vừa.'],
  ['Cà phê Kem Muối Biển', 'Signature Drinks', 52000, 'Lớp kem mặn béo mịn cân bằng vị phin đậm đà.'],
  ['Cà phê Cốt Dừa Bến Tre', 'Signature Drinks', 59000, 'Cốt dừa béo thơm xay lạnh cùng shot cà phê phin.'],
  ['Flat White Sữa Yến Mạch', 'Milk Coffee', 68000, 'Nhẹ bụng, hậu ngọt dịu từ sữa thực vật hữu cơ.'],
  ['Latte Hạnh Nhân Rang', 'Milk Coffee', 65000, 'Hương hạnh nhân rang ấm áp hòa quyện espresso.'],
  ['Matcha Latte Uji Đá', 'Tea', 69000, 'Bột trà xanh Nhật Bản đánh mịn chuẩn vị.'],
  ['Trà Đào Cam Sả', 'Tea', 48000, 'Đào giòn, cam tươi và sả thơm dịu nhẹ.'],
  ['Trà Ô Long Nhài Kem Sữa', 'Tea', 55000, 'Hương hoa nhài thanh mát phủ lớp milk foam.'],
  ['Cacao Nóng Quế Hồi', 'Signature Drinks', 56000, 'Cacao nguyên chất Đắk Lắk rang thủ công.'],
  ['Sinh Tố Xoài Sữa Chua', 'Smoothies', 58000, 'Xoài cát chín mọng xay mịn ít đường.'],
  ['Nước Ép Cam Cà Rốt', 'Juice', 45000, 'Ép lạnh 100% nguyên chất mỗi sáng.'],
  ['Croissant Bơ Pháp', 'Bakery', 46000, 'Nướng mới mỗi giờ, lớp vỏ ngàn lớp giòn rụm.'],
  ['Bánh Tiramisu Espresso', 'Desserts', 58000, 'Kem mascarpone mềm mịn thấm đẫm cà phê rang.'],
  ['Bánh Basque Burnt Cheesecake', 'Desserts', 69000, 'Bề mặt xém thơm, lõi béo nhẹ tan trong miệng.'],
  ['Set Sáng Cà Phê + Bánh Mì', 'Combos', 89000, 'Combo tiết kiệm gồm 1 ly cà phê và 1 bánh nóng.'],
  ['Túi Hạt Robusta Honey 250g', 'Packaged Coffee', 165000, 'Rang mộc chuẩn pha phin hoặc espresso tại nhà.'],
  ['Túi Lọc Drip Bag (10 gói)', 'Packaged Coffee', 175000, 'Tiện lợi mang đi du lịch và cắm trại.'],
  ['Arabica Cầu Đất Washed 250g', 'Packaged Coffee', 235000, 'Hương hoa cam, táo xanh và hậu vị ngọt sạch.'],
  ['Cà phê Phin Đen Đá', 'Vietnamese Coffee', 32000, 'Đậm vị truyền thống Việt Nam.'],
  ['Cà phê Sữa Đá Phin', 'Vietnamese Coffee', 38000, 'Hòa quyện sữa đặc béo ngọt cân bằng.'],
  ['Bạc Xỉu 3 Tầng', 'Milk Coffee', 42000, 'Sữa tươi nhiều lớp thơm nhẹ vị cà phê.'],
];

const EXTRA_RESTAURANT_BANK: [string, string, number, string][] = [
  ['Gỏi Cuốn Tôm Thịt', 'Khai vị', 85000, 'Cuốn tay tươi với tôm sú, rau thơm và nước chấm đậu phộng.'],
  ['Chả Giò Hải Sản Giòn', 'Khai vị', 105000, 'Vỏ bánh rế giòn rụm nhân tôm mực băm.'],
  ['Salad Bưởi Năm Roi & Tôm', 'Salad', 135000, 'Thanh mát sốt chanh dây mật ong.'],
  ['Súp Bí Đỏ Kem Tươi', 'Súp', 79000, 'Bí đỏ Đà Lạt nấu mềm kèm bánh mì bơ tỏi.'],
  ['Sò Điệp Áp Chảo Bơ Tỏi', 'Hải sản', 245000, 'Sò điệp tươi ngọt thịt ăn kèm sốt chanh bơ.'],
  ['Tôm Sú Nướng Muối Ớt', 'Hải sản', 295000, 'Tôm sú size lớn nướng than hồng thơm lừng.'],
  ['Mực Lá Hấp Hành Gừng', 'Hải sản', 265000, 'Giữ nguyên độ giòn ngọt tự nhiên của mực tươi.'],
  ['Cá Chẽm Sốt Chanh Dây', 'Món chính', 285000, 'Phi lê cá chẽm áp chảo da giòn sốt chua nhẹ.'],
  ['Bò Lúc Lắc Khoai Tây', 'Món chính', 225000, 'Thăn bò Úc mềm mọng xào lửa lớn.'],
  ['Gà Ta Nướng Mắc Khén', 'Nướng BBQ', 260000, 'Gà thả vườn ướp gia vị Tây Bắc nướng than.'],
  ['Sườn Non Nướng BBQ Mật Ong', 'Nướng BBQ', 290000, 'Sườn nướng chậm 3 giờ mềm rục thơm khói.'],
  ['Ba Chỉ Heo Nướng Giòn Bì', 'Nướng BBQ', 195000, 'Ăn kèm dưa cải chua và nước chấm đặc biệt.'],
  ['Lẩu Nấm Thiên Nhiên (2–3 người)', 'Lẩu', 320000, 'Nước dùng rau củ ngọt thanh cùng 6 loại nấm tươi.'],
  ['Lẩu Hải Sản Chua Cay (3–4 người)', 'Lẩu', 460000, 'Tôm, mực, ngao, cá bớp và bún tươi ăn kèm.'],
  ['Cơm Chiên Hải Sản Trái Thơm', 'Cơm & Mì', 155000, 'Trình bày đẹp mắt, hạt cơm tơi vàng.'],
  ['Mì Xào Bò Rau Cải', 'Cơm & Mì', 135000, 'Mì trứng dai xào nhanh lửa lớn.'],
  ['Phở Bò Tái Lăn', 'Món Việt', 95000, 'Nước dùng ninh xương 12 giờ thơm quế hồi.'],
  ['Bún Chả Hà Nội', 'Món Việt', 99000, 'Thịt nướng than hoa kèm nước mắm pha chuẩn vị.'],
  ['Rau Muống Xào Tỏi', 'Món rau', 65000, 'Xanh giòn giữ trọn vị ngọt tự nhiên.'],
  ['Nấm Đùi Gà Kho Tộ', 'Món chay', 95000, 'Đậm đà đưa cơm, phù hợp thực khách ăn chay.'],
  ['Đậu Hũ Non Sốt Nấm Đông Cô', 'Món chay', 89000, 'Mềm mịn thanh đạm, ít dầu mỡ.'],
  ['Chè Hạt Sen Long Nhãn', 'Tráng miệng', 55000, 'Thanh mát nhẹ nhàng kết thúc bữa ăn.'],
  ['Trái Cây Nhiệt Đới Theo Mùa', 'Tráng miệng', 95000, 'Đĩa trái cây tươi cho bàn 2–4 khách.'],
  ['Panna Cotta Chanh Dây', 'Tráng miệng', 62000, 'Mịn béo, chua dịu dễ ăn.'],
  ['Nước Ép Dưa Hấu Tươi', 'Đồ uống', 49000, 'Giải nhiệt không thêm đường tinh luyện.'],
  ['Trà Đá Chanh Tươi', 'Đồ uống', 35000, 'Sảng khoái dùng kèm món nướng.'],
  ['Mocktail Nhiệt Đới', 'Đồ uống', 79000, 'Pha chế từ xoài, cam vàng và bạc hà.'],
  ['Set Menu Gia Đình 4 Người', 'Set Menu', 890000, 'Bao gồm 5 món chính, 1 lẩu, 4 đồ uống và tráng miệng.'],
  ['Set Menu Cặp Đôi Lãng Mạn', 'Set Menu', 690000, 'Khai vị, 2 món chính, súp, tráng miệng và nước uống.'],
  ['Gói Trang Trí Sinh Nhật Bàn Riêng', 'Set Menu', 350000, 'Nến, hoa tươi nhỏ và bảng chúc mừng cá nhân hóa.'],
  ['Bánh Mì Bơ Tỏi Nóng', 'Khai vị', 55000, 'Nướng giòn thơm mùi bơ và lá parsley.'],
  ['Nem Lụi Nướng Sả', 'Món Việt', 115000, 'Kèm bánh tráng, rau sống và nước lèo đậm đà.'],
];

const EXTRA_SPA_BANK: [string, string, number, number][] = [
  ['Massage Cổ Vai Gáy Thảo Dược', 'Massage trị liệu', 390000, 60],
  ['Massage Đá Nóng Himalaya', 'Massage trị liệu', 620000, 90],
  ['Trị Liệu Body Thụy Điển', 'Body Care', 550000, 75],
  ['Gội Đầu Dưỡng Sinh 12 Bước', 'Head Spa', 320000, 60],
  ['Chăm Sóc Da Mặt Cấp Ẩm Chuyên Sâu', 'Facial', 490000, 60],
  ['Tẩy Tế Bào Chết Cà Phê Organic', 'Body Scrub', 350000, 45],
  ['Ngâm Chân Thảo Dược & Bấm Huyệt', 'Foot Care', 280000, 45],
  ['Xông Hơi Thảo Mộc & Đắp Mặt Nạ', 'Detox', 290000, 45],
  ['Liệu Trình Couple Thư Giãn 90 Phút', 'Gói Cặp Đôi', 1290000, 90],
  ['Gói 5 Buổi Massage Cổ Vai Gáy', 'Gói Liệu Trình', 1750000, 60],
  ['Gói 10 Buổi Dưỡng Sinh Toàn Thân', 'Gói Liệu Trình', 4200000, 75],
  ['Gói 20 Buổi Chăm Sóc VIP', 'Gói Liệu Trình', 7900000, 90],
  ['Massage Tinh Dầu Sả Chanh', 'Aromatherapy', 480000, 60],
  ['Trị Liệu Lưng Chuyên Sâu', 'Massage trị liệu', 420000, 60],
];

const EXTRA_SALON_HAIR_BANK: [string, number, number][] = [
  ['Cắt & Tạo Kiểu Nữ Chuẩn Salon', 290000, 60],
  ['Cắt Tóc Nam Fade & Gội Sấy', 160000, 40],
  ['Nhuộm Balayage / Ombre Cao Cấp', 1850000, 180],
  ['Nhuộm Phủ Bạc Thảo Dược', 790000, 90],
  ['Uốn Sóng Lơi Hàn Quốc', 1250000, 150],
  ['Duỗi Hơi Nước Phục Hồi', 1100000, 150],
  ['Phục Hồi Tóc Keratin Chuyên Sâu', 690000, 90],
  ['Gội Sấy Tạo Kiểu Dự Tiệc', 220000, 45],
  ['Tẩy Tóc & Nhuộm Thời Trang', 1950000, 210],
  ['Combo Cắt + Hấp Dầu Colagen', 490000, 75],
];

const EXTRA_NAIL_DESIGN_BANK: [string, number, number][] = [
  ['Sơn Gel Màu Pastel Minimal', 180000, 45],
  ['Nail Art Hoa Cúc Nhỏ (10 ngón)', 290000, 75],
  ['French Tip Đầu Trắng Thanh Lịch', 220000, 55],
  ['Nail Mắt Mèo Ánh Kim', 320000, 70],
  ['Đắp Gel Form Ngắn Almond', 420000, 90],
  ['Đắp Gel Form Dài Coffin', 490000, 105],
  ['Ombre Hồng Sữa Hàn Quốc', 270000, 60],
  ['Đính Đá & Charm Cao Cấp (2 ngón)', 350000, 80],
  ['Vẽ Họa Tiết Trái Cây Mùa Hè', 310000, 75],
  ['Sơn Gel Nhám Matte Đen/Nude', 210000, 50],
  ['Chăm Sóc Da Tay & Dưỡng Móng', 150000, 40],
  ['Ngâm Chân & Sơn Gel Chân', 260000, 60],
  ['Tháo Gel Cũ & Dưỡng Kerasin', 110000, 30],
  ['Nail Cưới Ngọc Trai Thủ Công', 540000, 110],
  ['Nail Chrome Gương Bạc', 330000, 65],
];

const EXTRA_RETAIL_BANK: [string, number][] = [
  ['Khăn Lụa Tơ Tằm Thủ Công', 360000],
  ['Hộp Trà Ô Long Cầu Đất 150g', 280000],
  ['Cốc Gốm Men Tro Vẽ Tay', 195000],
  ['Set Quà Đặc Sản Việt Nam', 490000],
  ['Túi Vải Canvas Thêu Tay', 145000],
  ['Tinh Dầu Sả Chanh Nguyên Chất 30ml', 165000],
  ['Nến Thơm Sáp Đậu Nành Gỗ Thông', 240000],
  ['Cà Phê Arabica Rang Mộc 250g', 220000],
  ['Xà Phòng Thảo Mộc Thiên Nhiên', 95000],
  ['Mật Ong Hoa Rừng Tây Nguyên 500ml', 275000],
  ['Hạt Mắc Ca Sấy Nứt Vỏ 500g', 215000],
  ['Bình Trà Gốm Bát Tràng Mini', 380000],
  ['Sổ Tay Giấy Dó Truyền Thống', 120000],
  ['Lược Gỗ Đàn Hương Chống Tĩnh Điện', 135000],
  ['Túi Đựng Laptop Vải Dệt Thổ Cẩm', 420000],
  ['Hộp Mứt Dâu Tây Đà Lạt', 130000],
  ['Phin Pha Cà Phê Nhôm Khắc Laser', 115000],
  ['Khay Tre Đan Thủ Công', 175000],
  ['Áo Linen Cổ Tàu Dệt Địa Phương', 650000],
  ['Thẻ Quà Tặng Đặc Sản 500.000₫', 500000],
];

const EXTRA_WORKSHOP_BANK: [string, number, string][] = [
  ['Workshop Pha Chế Pour-Over V60', 380000, 'Hạt specialty, phễu V60, cân & ấm cổ ngỗng'],
  ['Trải Nghiệm Nặn Gốm Bàn Xoay', 450000, 'Đất sét nung, men màu & công nung lò'],
  ['Làm Lồng Đèn Lụa Hội An', 320000, 'Khung tre, vải lụa, hồ dán & dây treo'],
  ['Nấu Ăn Món Việt 3 Món Truyền Thống', 590000, 'Nguyên liệu tươi, tạp dề & công thức mang về'],
  ['Pha Chế Nến Thơm & Tinh Dầu', 360000, 'Sáp đậu nành, hũ thủy tinh & tinh dầu'],
  ['Vẽ Màu Nước Phong Cảnh Cao Nguyên', 340000, 'Giấy cotton, bộ màu nước & cọ vẽ'],
];

function enrichProductMetadata(p: ProductMaster, unitType: ServiceUnitType): ProductMaster {
  const next: ProductMaster = { ...p };
  if (!next.shortSummary) {
    next.shortSummary = p.description.slice(0, 120);
  }
  if (!next.cancellationPolicy) {
    next.cancellationPolicy =
      unitType === 'SPA' || unitType === 'SALON'
        ? 'Miễn phí đổi/hủy trước giờ hẹn 2 tiếng.'
        : unitType === 'WORKSHOP'
          ? 'Hoàn 100% hoặc đổi buổi khác khi báo trước 24 giờ.'
          : 'Hỗ trợ đổi trả/hủy trước khi bộ phận bắt đầu chế biến.';
  }
  if (!next.gallery || next.gallery.length === 0) {
    const cat = mapProductTypeToMediaCategory(p.productType, p.name);
    next.gallery = [
      p.imageUrl || getCategoryMediaUrl(cat, p.id, p.name),
      getCategoryMediaUrl(cat, `${p.id}-alt1`, p.name),
      getCategoryMediaUrl(cat, `${p.id}-alt2`, p.name),
    ];
  }
  if (!next.reviews || next.reviews.length === 0) {
    next.reviews = [
      {
        id: `rev-${p.id}-1`,
        authorName: 'Khách hàng mẫu A',
        rating: 5,
        comment: 'Trải nghiệm demo rõ ràng, lựa chọn nhanh và thông tin minh bạch.',
        createdAt: todayIso(),
        isDemoSample: true,
      },
      {
        id: `rev-${p.id}-2`,
        authorName: 'Khách hàng mẫu B',
        rating: 4,
        comment: 'Giá hiển thị đúng theo tùy chọn, rất dễ đặt trực tiếp trên điện thoại.',
        createdAt: addDaysIso(todayIso(), -3),
        isDemoSample: true,
      },
    ];
  }
  if (unitType === 'COFFEE' && !next.coffeeProfile) {
    next.coffeeProfile = {
      beanType: p.name.toLowerCase().includes('v60') || p.name.toLowerCase().includes('arabica')
        ? '100% Arabica'
        : 'Blend Robusta & Arabica',
      origin: p.name.toLowerCase().includes('cầu đất') || p.name.toLowerCase().includes('đà lạt')
        ? 'Cầu Đất, Lâm Đồng'
        : p.name.toLowerCase().includes('ethiopia')
          ? 'Yirgacheffe, Ethiopia'
          : 'Buôn Ma Thuột, Đắk Lắk',
      roastProfile: p.name.toLowerCase().includes('v60') ? 'Light–Medium' : 'Medium–Dark',
      processMethod: p.name.toLowerCase().includes('washed') ? 'Washed' : 'Honey Process',
      brewMethod: p.name.toLowerCase().includes('phin')
        ? 'Phin nhôm truyền thống'
        : p.name.toLowerCase().includes('cold brew')
          ? 'Ủ lạnh 18 giờ'
          : 'Espresso / Pour-over',
      flavorNotes: ['Chocolate đen', 'Caramel', 'Hạt rang', 'Hậu ngọt'],
    };
  }
  if (unitType === 'RESTAURANT' && (!next.dietaryTags || next.dietaryTags.length === 0)) {
    const nm = p.name.toLowerCase();
    next.dietaryTags = nm.includes('chay') || nm.includes('nấm') || nm.includes('đậu hũ')
      ? ['Vegetarian']
      : nm.includes('hải sản') || nm.includes('tôm') || nm.includes('mực') || nm.includes('cá')
        ? ['Seafood']
        : nm.includes('cay')
          ? ['Spicy']
          : ['Standard'];
  }
  if (unitType === 'SPA' && (!next.serviceSteps || next.serviceSteps.length === 0)) {
    next.serviceSteps = [
      'Thăm khám nhanh tình trạng & tư vấn tinh dầu phù hợp',
      'Ngâm chân thảo dược ấm 5–10 phút',
      'Thực hiện liệu trình chuyên sâu đúng thời lượng',
      'Thưởng thức trà thảo mộc & hướng dẫn chăm sóc sau buổi trị liệu',
    ];
    next.prepInstructions = 'Đến trước giờ hẹn 10 phút. Thông báo nếu có tiền sử dị ứng tinh dầu hoặc đang mang thai.';
  }
  return next;
}

function makePartner(
  id: string,
  slug: string,
  name: string,
  city: string,
  address: string,
  category: MarketplacePartner['categories'][0],
  businessType: MarketplacePartner['businessType'],
  coverImage: string,
  nowIso: string,
): MarketplacePartner {
  return {
    id,
    slug,
    name,
    businessType,
    categories: [category],
    ownerName: `Quản lý ${name}`,
    email: `demo-${slug}@ntrip-pro.local`,
    phone: '0900 000 000',
    destinationId: cityToDest(city),
    city,
    address,
    latitude: 11.9404,
    longitude: 108.4583,
    approvalStatus: 'APPROVED',
    active: true,
    verified: true,
    acceptsMarketplaceOrders: true,
    autoConfirmEligible: true,
    rating: 4.7,
    reviewCount: 0,
    responseTimeMinutes: 10,
    fulfillmentRate: 0.96,
    cancellationRate: 0.02,
    recentAssignmentsCount: 0,
    maxConcurrentCapacity: 20,
    activeAssignmentsCount: 0,
    description: `${name} — mô hình trình diễn đa ngành trên NTrip Pro.`,
    coverImage,
    createdAt: nowIso,
  };
}

function cityToDest(city: string): string {
  if (city.includes('Đà Lạt')) return 'dest-2';
  if (city.includes('Nha Trang')) return 'dest-5';
  if (city.includes('Hội An')) return 'dest-4';
  if (city.includes('Phú Quốc')) return 'dest-1';
  return 'dest-3';
}

export function applyV132Migration(
  db: DemoDatabase,
  requestedMode?: 'LIGHT' | 'STANDARD' | 'FULL',
): DemoDatabase {
  // Always ensure v1.3.1 baseline exists first (non-destructive)
  const afterV131 = applyV131Migration(db, requestedMode === 'FULL' ? 'STANDARD' : requestedMode);
  const mkt = afterV131.marketplace;
  if (!mkt || !mkt.v13) return afterV131;

  const v13 = mkt.v13;
  const targetMode: 'LIGHT' | 'STANDARD' | 'FULL' = requestedMode ?? v13.datasetMode ?? 'STANDARD';

  if (v13.migrationVersion === V132_MIGRATION_VERSION && (!requestedMode || requestedMode === v13.datasetMode)) {
    return afterV131;
  }

  const nowIso = new Date().toISOString();
  const today = todayIso();
  const orgId = afterV131.organizations[0]?.id ?? 'org-1';
  const companyId = afterV131.companies[0]?.id ?? 'comp-1';
  const branchId = afterV131.properties[0]?.id ?? 'prop-1';

  const newPartners: MarketplacePartner[] = [];
  const newVenues: Venue[] = [];
  const newUnits: ServiceUnit[] = [];
  const newProducts: ProductMaster[] = [];
  const newResources: SharedResource[] = [];
  const newSessions: WorkshopSessionRecord[] = [];

  const existingVenueIds = new Set(v13.venues.map((v) => v.id));
  const existingUnitIds = new Set(v13.serviceUnits.map((u) => u.id));
  const existingProductIds = new Set(v13.products.map((p) => p.id));
  const existingPartnerIds = new Set(mkt.partners.map((p) => p.id));
  const existingResourceIds = new Set(v13.sharedResources.map((r) => r.id));

  // 1) Add 4 extra specialized industry showcase venues (Bakery, Photography, Fitness, Event Space)
  const EXTRA_SPECIALIZED: {
    id: string; slug: string; name: string; city: string; groupId: string; subtype: string;
    theme: StorefrontThemeId; unitType: ServiceUnitType; cat: MarketplacePartner['categories'][0];
    media: MediaCategory; items: [string, number, string][];
  }[] = [
    {
      id: 'venue-bakery-levain', slug: 'levain-artisan-bakery', name: 'Levain Artisan Bakery', city: 'TP.HCM',
      groupId: 'IG04_BAKERY', subtype: 'BAK_02', theme: 'T06_KOREAN_PASTEL', unitType: 'COFFEE', cat: 'COFFEE', media: 'BAKERY',
      items: [
        ['Bánh Kem Sinh Nhật Dâu Tươi (16cm)', 420000, 'Cốt chiffon mềm, kem tươi ít ngọt, dâu Đà Lạt.'],
        ['Bánh Entremet Sô Cô La Đen (18cm)', 580000, 'Lớp mousse 70% cacao Bỉ & nhân hạt phỉ giòn.'],
        ['Bánh Sourdough Nguyên Cám', 85000, 'Ủ men tự nhiên 24 giờ, vỏ giòn ruột dai.'],
        ['Hộp 6 Croissant Bơ Pháp', 250000, 'Nướng mới mỗi sáng phục vụ mang đi & giao tận nơi.'],
      ],
    },
    {
      id: 'venue-photo-lumiere', slug: 'lumiere-photo-studio', name: 'Lumière Concept & Photo Studio', city: 'Đà Lạt',
      groupId: 'IG14_EVENTS', subtype: 'EVT_01', theme: 'T03_MINIMAL_WHITE', unitType: 'PHOTOGRAPHY', cat: 'EXPERIENCE', media: 'WORKSHOP',
      items: [
        ['Gói Chụp Concept Rừng Thông (2 giờ)', 1450000, 'Gồm 20 ảnh chỉnh sửa màu film + file gốc.'],
        ['Gói Couple Ngoại Cảnh Hoàng Hôn', 2200000, 'Kèm stylist tư vấn & 35 ảnh retouch.'],
        ['Gói Makeup & Làm Tóc Studio', 550000, 'Phong cách tự nhiên trong veo.'],
        ['Thuê Trang Phục Linen & Vintage (1 bộ)', 280000, 'Nhiều size S–XL đã giặt hấp.'],
      ],
    },
    {
      id: 'venue-fitness-vital', slug: 'vital-yoga-pilates-hub', name: 'Vital Yoga, Pilates & Gym', city: 'Đà Nẵng',
      groupId: 'IG07_SPORTS', subtype: 'SPT_06', theme: 'T05_JAPANESE_ZEN', unitType: 'YOGA', cat: 'SPA', media: 'YOGA',
      items: [
        ['Lớp Yoga Bình Minh (60 phút)', 160000, 'Kèm thảm tập và trà thảo mộc sau giờ tập.'],
        ['Lớp Reformer Pilates Nhóm Nhỏ', 390000, 'Tối đa 6 học viên với HLV chứng chỉ quốc tế.'],
        ['Vé Tập Gym Theo Ngày (Day Pass)', 150000, 'Sử dụng full máy tập, phòng xông & tủ đồ.'],
        ['Thẻ Thành Viên Pilates 10 Buổi', 3400000, 'Hạn sử dụng 90 ngày, đặt lịch linh hoạt.'],
      ],
    },
    {
      id: 'venue-event-aurora', slug: 'aurora-event-garden', name: 'Aurora Event & Wedding Garden', city: 'Nha Trang',
      groupId: 'IG14_EVENTS', subtype: 'EVT_03', theme: 'T01_LUXURY_GOLD', unitType: 'EVENT_SPACE', cat: 'EXPERIENCE', media: 'RESTAURANT',
      items: [
        ['Thuê Sảnh Tiệc Vườn Biển (Nửa ngày)', 12000000, 'Sức chứa 120 khách, bao gồm bàn ghế & âm thanh cơ bản.'],
        ['Gói Hội Nghị Doanh Nghiệp (50 khách)', 9500000, 'Máy chiếu 4K, micro không dây & 2 tiệc tea-break.'],
        ['Gói Trang Trí Hoa Tươi Tiệc Cưới', 18000000, 'Thiết kế backdrop, bàn gallery & lối đi.'],
        ['Gói Catering Teabreak Cao Cấp', 180000, 'Bánh mặn/ngọt, trái cây tươi & cà phê pha máy / khách.'],
      ],
    },
  ];

  for (const ex of EXTRA_SPECIALIZED) {
    if (existingVenueIds.has(ex.id)) continue;
    const partnerId = `pt-${ex.id}`;
    const cover = getCategoryMediaUrl(ex.media, ex.id, ex.name);
    if (!existingPartnerIds.has(partnerId)) {
      newPartners.push(makePartner(partnerId, ex.slug, ex.name, ex.city, `Trung tâm ${ex.city}`, ex.cat, 'P14_EXPERIENCE', cover, nowIso));
      existingPartnerIds.add(partnerId);
    }
    const unitId = `su-${ex.id}-main`;
    newVenues.push({
      id: ex.id, organizationId: orgId, companyId, brandId: `brand-${ex.slug}`, branchId, partnerId,
      slug: ex.slug, name: ex.name, localizedName: loc(ex.name, ex.name),
      description: `${ex.name} tại ${ex.city} — mô hình trải nghiệm chuyên biệt.`,
      localizedDescription: loc(`${ex.name} tại ${ex.city}`, `${ex.name} in ${ex.city}`),
      destinationId: cityToDest(ex.city), city: ex.city, address: `Trung tâm ${ex.city}`,
      latitude: ex.city === 'Đà Lạt' ? 11.945 : ex.city === 'Nha Trang' ? 12.24 : ex.city === 'TP.HCM' ? 10.77 : 16.06,
      longitude: ex.city === 'Đà Lạt' ? 108.44 : ex.city === 'Nha Trang' ? 109.19 : ex.city === 'TP.HCM' ? 106.70 : 108.22,
      phone: '0900 132 000', email: `hello@${ex.slug}.demo`,
      coverImage: cover, gallery: [cover], themeId: ex.theme, primaryColor: '#18181B', accentColor: '#B45309',
      operatingSchedule: sched('07:30', '22:00'), isDemoConcept: true, published: true,
      rating: null, reviewCount: 0, tags: [ex.subtype, ex.city, ex.unitType],
      industryGroupId: ex.groupId, subtypeCode: ex.subtype, isMultiService: false,
      amenities: ['Đặt lịch trực tuyến', 'Bãi giữ xe', 'Tư vấn riêng'],
      blocks: createDefaultStorefrontBlocks(), version: 1, updatedAt: nowIso,
    });
    existingVenueIds.add(ex.id);
    newUnits.push({
      id: unitId, venueId: ex.id, partnerId, code: 'UNIT01', slug: ex.unitType.toLowerCase().replace('_', '-'),
      unitType: ex.unitType, category: ex.cat, name: ex.name, localizedName: loc(ex.name, ex.name),
      description: ex.name, imageUrl: cover, operatorType: 'VENUE_OWNER',
      bookingMethods: ex.unitType === 'EVENT_SPACE' ? ['BM12_REQUEST_QUOTE'] : ['BM09_APPOINTMENT_BASED'],
      operatingSchedule: sched('07:30', '22:00'), revenueCenterId: `rc-${ex.id}`, costCenterId: `cc-${ex.id}`,
      qrCodeToken: `QR-${ex.slug.toUpperCase()}`, active: true, acceptingBookings: true,
      cancellationPolicy: 'Miễn phí hủy trước 24 giờ.', staffIds: [], sharedResourceIds: [],
      targetMonthlyRevenueVnd: 150000000, allocatedExpenseBudgetVnd: 70000000,
    });
    existingUnitIds.add(unitId);
    ex.items.forEach(([nm, pr, desc], idx) => {
      const pId = `prod-${ex.id}-${idx + 1}`;
      if (existingProductIds.has(pId)) return;
      newProducts.push({
        id: pId, sku: `${ex.subtype}-${idx + 1}`, slug: slugifyItem(nm),
        venueId: ex.id, serviceUnitId: unitId, menuSection: 'Nổi bật', category: ex.cat,
        name: nm, localizedName: loc(nm, nm), description: desc,
        productType: ex.unitType === 'COFFEE' ? 'FOOD' : 'TICKET',
        unit: ex.unitType === 'EVENT_SPACE' ? 'gói' : 'suất',
        imageUrl: getCategoryMediaUrl(ex.media, pId, nm),
        costPriceVnd: Math.round(pr * 0.4), retailPriceVnd: pr, taxPercent: 8,
        trackInventory: false, prepMinutes: 15, minOrder: 1, maxOrder: 10,
        bookingMethods: ['BM07_QUANTITY_BASED'], optionGroupIds: [],
        availableChannels: ['STOREFRONT', 'MARKETPLACE'], isFeatured: idx === 0, soldOut: false, active: true, savedFavoriteCount: 0,
      });
      existingProductIds.add(pId);
    });
  }

  // 2) Demonstrate multiple coffee service units inside ONE resort venue (azure-bay-retreat)
  const azureVenue = v13.venues.find((v) => v.id === 'venue-azure-nha-trang');
  if (azureVenue) {
    const multiCoffeeUnits: [string, string, string][] = [
      ['su-az-coffee-lobby', 'lobby-coffee', 'Azure Lobby Coffee Lounge'],
      ['su-az-coffee-rooftop', 'rooftop-coffee', 'Azure Rooftop Sunset Coffee'],
      ['su-az-coffee-garden', 'garden-coffee', 'Azure Garden Terrace Coffee'],
      ['su-az-coffee-beach', 'beach-coffee', 'Azure Beachfront Coffee Bar'],
    ];
    for (let i = 0; i < multiCoffeeUnits.length; i++) {
      const [uId, slug, name] = multiCoffeeUnits[i];
      if (!existingUnitIds.has(uId)) {
        newUnits.push({
          id: uId, venueId: azureVenue.id, partnerId: azureVenue.partnerId,
          code: `COF0${i + 1}`, slug, unitType: 'COFFEE', category: 'COFFEE',
          name, localizedName: loc(name, name),
          description: `${name} — phục vụ đồ uống đặc trưng ngay trong khuôn viên ${azureVenue.name}.`,
          imageUrl: getCategoryMediaUrl('COFFEE', uId, name),
          operatorType: 'VENUE_OWNER', bookingMethods: ['BM07_QUANTITY_BASED'],
          operatingSchedule: sched(i === 1 ? '15:00' : '06:30', i === 1 ? '23:30' : '21:30'),
          revenueCenterId: `rc-${uId}`, costCenterId: `cc-${uId}`,
          qrCodeToken: `QR-${slug.toUpperCase()}`, active: true, acceptingBookings: true,
          cancellationPolicy: 'Miễn phí hủy trước khi pha chế.', staffIds: [], sharedResourceIds: [],
          targetMonthlyRevenueVnd: 95000000, allocatedExpenseBudgetVnd: 45000000,
        });
        existingUnitIds.add(uId);
      }
    }
  }

  // Combine current + newly added before running empty/low catalog repair
  const allVenues = [...v13.venues, ...newVenues];
  const allUnits = [...v13.serviceUnits, ...newUnits];
  const allResources = [...v13.sharedResources, ...newResources];
  const allSessions = [...v13.workshopSessions, ...newSessions];
  const patchedProducts: ProductMaster[] = v13.products.map((p) => {
    const unit = allUnits.find((u) => u.id === p.serviceUnitId);
    return unit ? enrichProductMetadata(p, unit.unitType) : p;
  });

  // 3) Repair ALL empty / below-target active demo service units
  const productCountByUnit = new Map<string, number>();
  const bumpCount = (unitId: string) => productCountByUnit.set(unitId, (productCountByUnit.get(unitId) ?? 0) + 1);
  [...patchedProducts, ...newProducts].filter((p) => p.active).forEach((p) => bumpCount(p.serviceUnitId));

  const venueById = new Map(allVenues.map((v) => [v.id, v]));

  for (const unit of allUnits.filter((u) => u.active)) {
    const venue = venueById.get(unit.venueId);
    if (!venue) continue;
    let count = productCountByUnit.get(unit.id) ?? 0;

    if (unit.unitType === 'COFFEE' && count < 20) {
      let bankIdx = 0;
      while (count < 20) {
        const [nm, sec, pr, desc] = EXTRA_COFFEE_BANK[bankIdx % EXTRA_COFFEE_BANK.length];
        const pId = `prod-v132-${unit.id}-cof-${bankIdx + 1}`;
        bankIdx++;
        if (existingProductIds.has(pId)) continue;
        newProducts.push(
          enrichProductMetadata({
            id: pId, sku: `CF2-${unit.code}-${bankIdx}`, slug: slugifyItem(`${nm}-${bankIdx}`),
            venueId: unit.venueId, serviceUnitId: unit.id, menuSection: sec, category: 'COFFEE',
            name: nm, localizedName: loc(nm, nm), description: desc,
            productType: sec === 'Bakery' || sec === 'Desserts' ? 'FOOD' : sec === 'Packaged Coffee' ? 'RETAIL' : 'DRINK',
            unit: sec === 'Packaged Coffee' ? 'gói' : 'ly',
            imageUrl: getCategoryMediaUrl(sec === 'Packaged Coffee' ? 'COFFEE_ROAST' : 'COFFEE_DRINK', pId, nm),
            costPriceVnd: Math.round(pr * 0.36), retailPriceVnd: pr, taxPercent: 8,
            trackInventory: sec === 'Packaged Coffee', stockQty: sec === 'Packaged Coffee' ? 30 : undefined,
            prepMinutes: 6, minOrder: 1, maxOrder: 20, kitchenStation: 'COFFEE_BAR',
            bookingMethods: ['BM07_QUANTITY_BASED'],
            optionGroupIds: sec === 'Packaged Coffee' ? [] : ['og-coffee-temp', 'og-coffee-sweet', 'og-coffee-size'],
            availableChannels: ['STOREFRONT', 'MARKETPLACE', 'TABLE_QR'],
            isFeatured: count === 0, soldOut: false, active: true, savedFavoriteCount: 0,
          }, 'COFFEE'),
        );
        existingProductIds.add(pId);
        count++;
        bumpCount(unit.id);
      }
    }

    if (unit.unitType === 'RESTAURANT' && count < 30) {
      let bankIdx = 0;
      while (count < 30) {
        const [nm, sec, pr, desc] = EXTRA_RESTAURANT_BANK[bankIdx % EXTRA_RESTAURANT_BANK.length];
        const pId = `prod-v132-${unit.id}-res-${bankIdx + 1}`;
        bankIdx++;
        if (existingProductIds.has(pId)) continue;
        newProducts.push(
          enrichProductMetadata({
            id: pId, sku: `RS2-${unit.code}-${bankIdx}`, slug: slugifyItem(`${nm}-${bankIdx}`),
            venueId: unit.venueId, serviceUnitId: unit.id, menuSection: sec, category: 'RESTAURANT',
            name: nm, localizedName: loc(nm, nm), description: desc,
            productType: 'FOOD', unit: 'phần',
            imageUrl: getCategoryMediaUrl('FOOD_DISH', pId, nm),
            costPriceVnd: Math.round(pr * 0.4), retailPriceVnd: pr, taxPercent: 8,
            trackInventory: false, prepMinutes: 18, minOrder: 1, maxOrder: 15, kitchenStation: 'HOT_KITCHEN',
            bookingMethods: ['BM05_TABLE_BASED', 'BM07_QUANTITY_BASED'],
            optionGroupIds: [], availableChannels: ['STOREFRONT', 'MARKETPLACE', 'TABLE_QR'],
            isFeatured: count === 0, soldOut: false, active: true, savedFavoriteCount: 0,
          }, 'RESTAURANT'),
        );
        existingProductIds.add(pId);
        count++;
        bumpCount(unit.id);
      }
    }

    if (unit.unitType === 'SPA' && count < 12) {
      let bankIdx = 0;
      while (count < 12) {
        const [nm, sec, pr, dur] = EXTRA_SPA_BANK[bankIdx % EXTRA_SPA_BANK.length];
        const pId = `prod-v132-${unit.id}-spa-${bankIdx + 1}`;
        bankIdx++;
        if (existingProductIds.has(pId)) continue;
        newProducts.push(
          enrichProductMetadata({
            id: pId, sku: `SP2-${unit.code}-${bankIdx}`, slug: slugifyItem(`${nm}-${bankIdx}`),
            venueId: unit.venueId, serviceUnitId: unit.id, menuSection: sec, category: 'SPA',
            name: nm, localizedName: loc(nm, nm), description: `${nm} (${dur} phút) tại ${venue.name}.`,
            productType: 'SPA_SERVICE', unit: 'buổi',
            imageUrl: getCategoryMediaUrl('SPA', pId, nm),
            costPriceVnd: Math.round(pr * 0.35), retailPriceVnd: pr, taxPercent: 8,
            trackInventory: false, prepMinutes: 10, durationMinutes: dur, cleanupMinutes: 15,
            minOrder: 1, maxOrder: 4, bookingMethods: ['BM09_APPOINTMENT_BASED'], optionGroupIds: [],
            availableChannels: ['STOREFRONT', 'MARKETPLACE'], isFeatured: count === 0, soldOut: false, active: true, savedFavoriteCount: 0,
          }, 'SPA'),
        );
        existingProductIds.add(pId);
        count++;
        bumpCount(unit.id);
      }
      // Guarantee at least 2 venue-scoped therapists for every SPA unit
      const existingStaff = allResources.filter(
        (r) => r.venueId === unit.venueId && r.type === 'STAFF' && (r.serviceUnitIds.length === 0 || r.serviceUnitIds.includes(unit.id)),
      );
      if (existingStaff.length < 2) {
        for (let k = existingStaff.length; k < 2; k++) {
          const rId = `res-v132-staff-${unit.id}-${k + 1}`;
          if (!existingResourceIds.has(rId)) {
            allResources.push({
              id: rId, venueId: unit.venueId, name: `Chuyên viên ${k + 1} (${venue.name.split(' ')[0]})`,
              type: 'STAFF', exclusive: true, capacity: 1, serviceUnitIds: [unit.id],
              skills: ['SPA', 'THERAPY'], cleanupMinutes: 15, prepMinutes: 5, status: 'AVAILABLE',
              operatingSchedule: sched('09:00', '21:00'), active: true,
            });
            existingResourceIds.add(rId);
          }
        }
      }
    }

    if (unit.unitType === 'SALON') {
      const isNail = venue.subtypeCode === 'BEA_03' || venue.name.toLowerCase().includes('nail');
      const bank = isNail ? EXTRA_NAIL_DESIGN_BANK : EXTRA_SALON_HAIR_BANK;
      const target = isNail ? 15 : 10;
      let bankIdx = 0;
      while (count < target) {
        const [nm, pr, dur] = bank[bankIdx % bank.length];
        const pId = `prod-v132-${unit.id}-sal-${bankIdx + 1}`;
        bankIdx++;
        if (existingProductIds.has(pId)) continue;
        newProducts.push(
          enrichProductMetadata({
            id: pId, sku: `SL2-${bankIdx}`, slug: slugifyItem(`${nm}-${bankIdx}`),
            venueId: unit.venueId, serviceUnitId: unit.id, menuSection: isNail ? 'Mẫu Nail Design' : 'Dịch vụ Tóc',
            category: 'SPA', name: nm, localizedName: loc(nm, nm), description: `${nm} (${dur} phút).`,
            productType: 'SPA_SERVICE', unit: 'suất',
            imageUrl: getCategoryMediaUrl(isNail ? 'NAIL' : 'SALON', pId, nm),
            costPriceVnd: Math.round(pr * 0.35), retailPriceVnd: pr, taxPercent: 8,
            trackInventory: false, prepMinutes: 10, durationMinutes: dur, cleanupMinutes: 10,
            minOrder: 1, maxOrder: 2, bookingMethods: ['BM09_APPOINTMENT_BASED'], optionGroupIds: [],
            availableChannels: ['STOREFRONT', 'MARKETPLACE'], isFeatured: count === 0, soldOut: false, active: true, savedFavoriteCount: 0,
          }, 'SALON'),
        );
        existingProductIds.add(pId);
        count++;
        bumpCount(unit.id);
      }
      const existingStylists = allResources.filter((r) => r.venueId === unit.venueId && r.type === 'STAFF');
      if (existingStylists.length === 0) {
        ['Stylist Minh Anh', 'Stylist Bảo Trâm'].forEach((sName, idx) => {
          const rId = `res-v132-stylist-${unit.id}-${idx + 1}`;
          if (!existingResourceIds.has(rId)) {
            allResources.push({
              id: rId, venueId: unit.venueId, name: sName, type: 'STAFF', exclusive: true, capacity: 1,
              serviceUnitIds: [unit.id], skills: [isNail ? 'NAIL' : 'HAIR'], cleanupMinutes: 10, prepMinutes: 5,
              status: 'AVAILABLE', operatingSchedule: sched('09:00', '21:00'), active: true,
            });
            existingResourceIds.add(rId);
          }
        });
      }
    }

    if (unit.unitType === 'WORKSHOP' && count < 6) {
      let bankIdx = 0;
      while (count < 6) {
        const [nm, pr, materials] = EXTRA_WORKSHOP_BANK[bankIdx % EXTRA_WORKSHOP_BANK.length];
        const pId = `prod-v132-${unit.id}-ws-${bankIdx + 1}`;
        bankIdx++;
        if (existingProductIds.has(pId)) continue;
        newProducts.push(
          enrichProductMetadata({
            id: pId, sku: `WS2-${bankIdx}`, slug: slugifyItem(`${nm}-${bankIdx}`),
            venueId: unit.venueId, serviceUnitId: unit.id, menuSection: 'Lớp trải nghiệm', category: 'EXPERIENCE',
            name: nm, localizedName: loc(nm, nm), description: `Bao gồm: ${materials}.`,
            productType: 'WORKSHOP', unit: 'chỗ', imageUrl: getCategoryMediaUrl('WORKSHOP', pId, nm),
            costPriceVnd: Math.round(pr * 0.4), retailPriceVnd: pr, taxPercent: 8,
            trackInventory: false, prepMinutes: 15, durationMinutes: 120, minOrder: 1, maxOrder: 12,
            bookingMethods: ['BM04_SEAT_BASED'], optionGroupIds: [], availableChannels: ['STOREFRONT', 'MARKETPLACE'],
            isFeatured: count === 0, soldOut: false, active: true, savedFavoriteCount: 0,
          }, 'WORKSHOP'),
        );
        existingProductIds.add(pId);
        // Also ensure an open session exists for the workshop
        allSessions.push({
          id: `ws-v132-${unit.id}-${bankIdx}`, venueId: unit.venueId, serviceUnitId: unit.id, productId: pId,
          title: nm, artisanName: 'Nghệ nhân hướng dẫn', instructorResourceId: 'res-cls-auto',
          classroomResourceId: 'res-cls-auto', date: addDaysIso(today, (bankIdx % 5) + 1),
          startTime: bankIdx % 2 === 0 ? '09:00' : '14:30', endTime: bankIdx % 2 === 0 ? '11:00' : '16:30',
          capacity: 12, bookedCount: 1, priceVnd: pr, sessionsCount: 1, languages: ['VI', 'EN'],
          materialsIncluded: materials.split(',').map((s) => s.trim()), skillLevel: 'BEGINNER', status: 'OPEN',
        });
        count++;
        bumpCount(unit.id);
      }
    }

    if (unit.unitType === 'RETAIL' && count < 20) {
      let bankIdx = 0;
      while (count < 20) {
        const [nm, pr] = EXTRA_RETAIL_BANK[bankIdx % EXTRA_RETAIL_BANK.length];
        const pId = `prod-v132-${unit.id}-ret-${bankIdx + 1}`;
        bankIdx++;
        if (existingProductIds.has(pId)) continue;
        newProducts.push(
          enrichProductMetadata({
            id: pId, sku: `RT2-${bankIdx}`, slug: slugifyItem(`${nm}-${bankIdx}`),
            venueId: unit.venueId, serviceUnitId: unit.id, menuSection: 'Sản phẩm địa phương', category: 'SHOPPING',
            name: nm, localizedName: loc(nm, nm), description: `${nm} chất lượng chọn lọc tại ${venue.name}.`,
            productType: 'RETAIL', unit: 'món', imageUrl: getCategoryMediaUrl('RETAIL', pId, nm),
            costPriceVnd: Math.round(pr * 0.45), retailPriceVnd: pr, taxPercent: 8,
            trackInventory: true, stockQty: 25, prepMinutes: 5, minOrder: 1, maxOrder: 10,
            bookingMethods: ['BM07_QUANTITY_BASED'], optionGroupIds: [],
            availableChannels: ['STOREFRONT', 'MARKETPLACE'], isFeatured: count === 0, soldOut: false, active: true, savedFavoriteCount: 0,
          }, 'RETAIL'),
        );
        existingProductIds.add(pId);
        count++;
        bumpCount(unit.id);
      }
    }

    if (unit.unitType === 'SPORTS') {
      const existingCourts = allResources.filter(
        (r) => r.venueId === unit.venueId && r.type === 'COURT' && (r.serviceUnitIds.length === 0 || r.serviceUnitIds.includes(unit.id)),
      );
      if (existingCourts.length < 3) {
        for (let k = existingCourts.length; k < 3; k++) {
          const rId = `res-v132-court-${unit.id}-${k + 1}`;
          if (!existingResourceIds.has(rId)) {
            allResources.push({
              id: rId, venueId: unit.venueId, name: `Sân tiêu chuẩn #${k + 1}`, type: 'COURT',
              exclusive: true, capacity: 4, serviceUnitIds: [unit.id], cleanupMinutes: 0, prepMinutes: 0,
              hourlyRateVnd: 160000, peakHourlyRateVnd: 240000, status: 'AVAILABLE',
              operatingSchedule: sched('06:00', '22:00'), active: true,
            });
            existingResourceIds.add(rId);
          }
        }
      }
      // Guarantee coach & equipment product exist
      const hasCoach = allResources.some((r) => r.venueId === unit.venueId && r.type === 'INSTRUCTOR');
      if (!hasCoach) {
        const cId = `res-v132-coach-${unit.id}`;
        if (!existingResourceIds.has(cId)) {
          allResources.push({
            id: cId, venueId: unit.venueId, name: `HLV ${venue.name.split(' ')[0]}`,
            type: 'INSTRUCTOR', exclusive: true, capacity: 4, serviceUnitIds: [unit.id],
            cleanupMinutes: 0, prepMinutes: 0, hourlyRateVnd: 300000, status: 'AVAILABLE',
            operatingSchedule: sched('06:00', '21:00'), active: true,
          });
          existingResourceIds.add(cId);
        }
      }
      if (count < 2) {
        const eqItems: [string, number, ProductMaster['productType']][] = [
          ['Thuê Vợt Thi Đấu Cao Cấp', 50000, 'SPORTS_PASS'],
          ['Combo Nước Điện Giải & Khăn Lạnh', 35000, 'DRINK'],
        ];
        eqItems.forEach(([nm, pr, pType], idx) => {
          const pId = `prod-v132-${unit.id}-eq-${idx + 1}`;
          if (!existingProductIds.has(pId)) {
            newProducts.push({
              id: pId, sku: `EQ2-${idx + 1}`, slug: slugifyItem(nm),
              venueId: unit.venueId, serviceUnitId: unit.id, menuSection: pType === 'DRINK' ? 'Đồ uống' : 'Thuê dụng cụ',
              category: 'TICKET', name: nm, localizedName: loc(nm, nm), description: nm,
              productType: pType, unit: pType === 'DRINK' ? 'phần' : 'cái',
              imageUrl: getCategoryMediaUrl('SPORTS', pId, nm), costPriceVnd: Math.round(pr * 0.4),
              retailPriceVnd: pr, taxPercent: 8, trackInventory: pType !== 'DRINK', stockQty: pType !== 'DRINK' ? 20 : undefined,
              prepMinutes: 2, minOrder: 1, maxOrder: 10, bookingMethods: ['BM07_QUANTITY_BASED'], optionGroupIds: [],
              availableChannels: ['STOREFRONT', 'MARKETPLACE'], soldOut: false, active: true, savedFavoriteCount: 0,
            });
            existingProductIds.add(pId);
          }
        });
      }
    }

    // Guarantee NO active service unit is left with an empty catalog (FARM, STAY, CAMPING, EVENT_SPACE, PHOTOGRAPHY, MOTORBIKE, etc.)
    if (unit.unitType !== 'SPORTS' && count === 0) {
      const STARTERS: Partial<Record<ServiceUnitType, [string, number, string, ProductMaster['productType'], string][]>> = {
        FARM: [
          ['Vé tham quan Nông trại & Vườn hữu cơ', 120000, 'Tham quan tự do, chụp ảnh & thưởng thức trà thảo mộc.', 'TICKET', 'vé'],
          ['Trải nghiệm hái dâu / thu hoạch rau sạch', 195000, 'Mang về 500g nông sản tươi tự tay thu hoạch.', 'WORKSHOP', 'suất'],
          ['Set ăn trưa Farm-to-Table', 240000, 'Món ăn chế biến từ rau củ hữu cơ tại vườn.', 'FOOD', 'phần'],
        ],
        STAY: [
          ['Phòng Deluxe Hướng Vườn / Biển (1 Đêm)', 1250000, 'Bao gồm bữa sáng cho 2 khách, check-in 14:00.', 'PACKAGE', 'đêm'],
          ['Suite Gia Đình Ban Công Rộng (1 Đêm)', 2150000, 'Tối đa 4 khách, miễn phí sử dụng hồ bơi & sân vườn.', 'PACKAGE', 'đêm'],
          ['Gói Nghỉ Dưỡng Cuối Tuần + Bữa Sáng', 1680000, 'Bao gồm nhận phòng sớm khi có phòng trống.', 'PACKAGE', 'đêm'],
        ],
        CAMPING: [
          ['Lều Glamping Đồi Thông (2 Khách)', 890000, 'Đầy đủ nệm ấm, đèn dây, bữa sáng & lửa trại chung.', 'PACKAGE', 'đêm'],
          ['Set BBQ Tối Ngoài Trời Cho 2 Người', 490000, 'Bếp nướng than hoa, thịt ướp & rau củ Đà Lạt.', 'FOOD', 'set'],
          ['Thuê Bãi Cắm Trại Qua Đêm (Tự mang lều)', 250000, 'Bao gồm khu vệ sinh nước nóng & bãi đỗ xe.', 'TICKET', 'lượt'],
        ],
        EVENT_SPACE: [
          ['Gói Hội Thảo Nửa Ngày (Tối đa 50 khách)', 6500000, 'Bao gồm máy chiếu, âm thanh, micro & teabreak cơ bản.', 'PACKAGE', 'buổi'],
          ['Thuê Không Gian Tiệc Riêng Sân Vườn (Cả ngày)', 14500000, 'Phù hợp tiệc cưới nhỏ, sinh nhật & ra mắt sản phẩm.', 'PACKAGE', 'ngày'],
        ],
        PHOTOGRAPHY: [
          ['Gói Chụp Chân Dung / Lookbook (90 phút)', 1200000, 'Bàn giao 20 ảnh chỉnh màu chuyên nghiệp.', 'PACKAGE', 'gói'],
          ['Gói Chụp Ngoại Cảnh Cặp Đôi / Du Lịch', 2400000, 'Bao gồm ekip 1 nhiếp ảnh & hỗ trợ chọn bối cảnh.', 'PACKAGE', 'gói'],
        ],
        MOTORBIKE: [
          ['Thuê Xe Tay Ga 125cc (Theo ngày)', 150000, 'Kèm 2 mũ bảo hiểm chuẩn & áo mưa.', 'TICKET', 'ngày'],
          ['Thuê Xe Tay Ga Cao Cấp 150cc (Theo ngày)', 220000, 'Bảo dưỡng định kỳ, giao xe tận nơi theo yêu cầu.', 'TICKET', 'ngày'],
          ['Thuê Xe Máy Điện Đô Thị (Theo ngày)', 180000, 'Pin đầy, êm ái, phù hợp di chuyển trung tâm.', 'TICKET', 'ngày'],
        ],
      };
      const items = STARTERS[unit.unitType] ?? [
        [`Gói trải nghiệm tiêu chuẩn — ${unit.name}`, 250000, `Dịch vụ chính tại ${venue.name}.`, 'PACKAGE', 'suất'],
        [`Gói nâng cao — ${unit.name}`, 450000, `Phiên bản đầy đủ tại ${venue.name}.`, 'PACKAGE', 'suất'],
      ];
      items.forEach(([nm, pr, desc, pType, uLabel], idx) => {
        const pId = `prod-v132-${unit.id}-std-${idx + 1}`;
        if (!existingProductIds.has(pId)) {
          newProducts.push(
            enrichProductMetadata(
              {
                id: pId,
                sku: `ST2-${unit.code}-${idx + 1}`,
                slug: slugifyItem(`${nm}-${idx + 1}`),
                venueId: unit.venueId,
                serviceUnitId: unit.id,
                menuSection: 'Dịch vụ chính',
                category: unit.category,
                name: nm,
                localizedName: loc(nm, nm),
                description: desc,
                productType: pType,
                unit: uLabel,
                imageUrl: getCategoryMediaUrl(mapUnitTypeToMediaCategory(unit.unitType), pId, nm),
                costPriceVnd: Math.round(pr * 0.45),
                retailPriceVnd: pr,
                taxPercent: 8,
                trackInventory: false,
                prepMinutes: 15,
                minOrder: 1,
                maxOrder: 10,
                bookingMethods: ['BM07_QUANTITY_BASED'],
                optionGroupIds: [],
                availableChannels: ['STOREFRONT', 'MARKETPLACE'],
                isFeatured: idx === 0,
                soldOut: false,
                active: true,
                savedFavoriteCount: 0,
              },
              unit.unitType,
            ),
          );
          existingProductIds.add(pId);
          count++;
          bumpCount(unit.id);
        }
      });
    }
  }

  // 4) FULL dataset mode — deterministic large-scale multi-industry dataset:
  // Target: 500 venues, 1,000 service units, 5,000 products across ALL diverse industries!
  if (targetMode === 'FULL') {
    const TARGET_VENUES = 500;
    const TARGET_UNITS = 1000;
    const TARGET_PRODUCTS = 5000;
    const cities = ['Đà Lạt', 'Đà Nẵng', 'Hà Nội', 'TP.HCM', 'Hội An', 'Nha Trang', 'Phú Quốc', 'Huế'];
    const poolTypes: {
      unitType: ServiceUnitType; groupId: string; subtype: string; cat: MarketplacePartner['categories'][0];
      theme: StorefrontThemeId; media: MediaCategory; label: string; basePrice: number;
    }[] = [
      { unitType: 'STAY', groupId: 'IG01_STAYS', subtype: 'STY_01', cat: 'STAY', theme: 'T01_LUXURY_GOLD', media: 'STAY', label: 'Boutique Stay', basePrice: 850000 },
      { unitType: 'COFFEE', groupId: 'IG02_COFFEE', subtype: 'COF_02', cat: 'COFFEE', theme: 'T10_VINTAGE_COFFEE', media: 'COFFEE', label: 'Craft Coffee', basePrice: 45000 },
      { unitType: 'RESTAURANT', groupId: 'IG03_RESTAURANT', subtype: 'RES_01', cat: 'RESTAURANT', theme: 'T21_FINE_DINING', media: 'RESTAURANT', label: 'Local Bistro', basePrice: 145000 },
      { unitType: 'SPA', groupId: 'IG05_SPA', subtype: 'SPA_01', cat: 'SPA', theme: 'T16_WELLNESS_BEIGE', media: 'SPA', label: 'Wellness Spa', basePrice: 390000 },
      { unitType: 'SALON', groupId: 'IG06_BEAUTY', subtype: 'BEA_01', cat: 'SPA', theme: 'T06_KOREAN_PASTEL', media: 'SALON', label: 'Beauty Studio', basePrice: 250000 },
      { unitType: 'WORKSHOP', groupId: 'IG12_WORKSHOPS', subtype: 'WKS_01', cat: 'EXPERIENCE', theme: 'T23_ARTISAN_CRAFT', media: 'WORKSHOP', label: 'Craft Workshop', basePrice: 360000 },
      { unitType: 'SPORTS', groupId: 'IG07_SPORTS', subtype: 'SPT_01', cat: 'TICKET', theme: 'T17_SPORT_DYNAMIC', media: 'SPORTS', label: 'Sports Club', basePrice: 180000 },
      { unitType: 'ENTERTAINMENT', groupId: 'IG08_ENTERTAINMENT', subtype: 'ENT_03', cat: 'TICKET', theme: 'T02_PREMIUM_BLACK', media: 'KARAOKE', label: 'Entertainment Hub', basePrice: 320000 },
      { unitType: 'FARM', groupId: 'IG13_FARM', subtype: 'FRM_04', cat: 'EXPERIENCE', theme: 'T15_ORGANIC_FARM', media: 'FARM', label: 'Eco Farm', basePrice: 120000 },
      { unitType: 'RETAIL', groupId: 'IG15_RETAIL', subtype: 'RET_04', cat: 'SHOPPING', theme: 'T04_SCANDINAVIAN', media: 'RETAIL', label: 'Local Shop', basePrice: 195000 },
      { unitType: 'TOUR', groupId: 'IG10_TOURS', subtype: 'TOU_01', cat: 'TOUR', theme: 'T08_OCEAN_BLUE', media: 'TOUR', label: 'Local Tours', basePrice: 650000 },
      { unitType: 'MOTORBIKE', groupId: 'IG09_VEHICLES', subtype: 'VEH_01', cat: 'MOTORBIKE', theme: 'T12_MODERN_URBAN', media: 'VEHICLE', label: 'Mobility Rental', basePrice: 150000 },
      { unitType: 'EVENT_SPACE', groupId: 'IG14_EVENTS', subtype: 'EVT_03', cat: 'EXPERIENCE', theme: 'T01_LUXURY_GOLD', media: 'RESTAURANT', label: 'Event Venue', basePrice: 5500000 },
    ];

    const ensureFullUnitResources = (venueId: string, uId: string, unitType: ServiceUnitType, label: string, seqKey: string) => {
      if (unitType === 'SPORTS') {
        for (let k = 1; k <= 3; k++) {
          const rId = `res-full-court-${seqKey}-${k}`;
          if (!existingResourceIds.has(rId)) {
            allResources.push({
              id: rId, venueId, name: `Sân #${k} — ${label}`, type: 'COURT',
              exclusive: true, capacity: 4, serviceUnitIds: [uId], cleanupMinutes: 10, prepMinutes: 5,
              hourlyRateVnd: 180000, peakHourlyRateVnd: 240000, status: 'AVAILABLE', operatingSchedule: sched('06:00', '22:00'), active: true,
            });
            existingResourceIds.add(rId);
          }
        }
      } else if (unitType === 'SPA' || unitType === 'SALON') {
        const sId = `res-full-staff-${seqKey}`;
        if (!existingResourceIds.has(sId)) {
          allResources.push({
            id: sId, venueId, name: `Chuyên viên ${label}`, type: 'STAFF',
            exclusive: true, capacity: 1, serviceUnitIds: [uId], skills: [unitType], cleanupMinutes: 10, prepMinutes: 5,
            status: 'AVAILABLE', operatingSchedule: sched('09:00', '21:00'), active: true,
          });
          existingResourceIds.add(sId);
        }
      } else if (unitType === 'WORKSHOP') {
        const wsId = `ws-full-${seqKey}`;
        if (!allSessions.some((s) => s.id === wsId)) {
          allSessions.push({
            id: wsId, venueId, serviceUnitId: uId, productId: `prod-ws-full-${seqKey}`, title: `Buổi trải nghiệm — ${label}`,
            artisanName: 'Nghệ nhân hướng dẫn', instructorResourceId: 'res-cls-auto', classroomResourceId: 'res-cls-auto',
            date: addDaysIso(today, 2), startTime: '09:30', endTime: '11:30',
            capacity: 12, bookedCount: 0, priceVnd: 350000, sessionsCount: 1, languages: ['VI', 'EN'],
            materialsIncluded: ['Nguyên liệu thực hành'], skillLevel: 'BEGINNER', status: 'OPEN',
          });
        }
      }
    };

    let vSeq = 1;
    while (v13.venues.length + newVenues.length < TARGET_VENUES) {
      const idx = vSeq++;
      const spec = poolTypes[idx % poolTypes.length];
      const vId = `venue-full-scale-${idx}`;
      if (existingVenueIds.has(vId)) continue;
      const city = cities[idx % cities.length];
      const name = `${spec.label} #${idx} (${city})`;
      const slug = `demo-${spec.unitType.toLowerCase()}-${idx}`;
      const cover = getCategoryMediaUrl(spec.media, vId, name);
      const partnerId = `pt-full-${idx}`;
      newVenues.push({
        id: vId, organizationId: orgId, companyId, brandId: `brand-full-${idx}`, branchId, partnerId,
        slug, name, localizedName: loc(name, name),
        description: `${name} — dữ liệu hiệu năng FULL mode.`,
        localizedDescription: loc(`${name} — dữ liệu FULL mode.`, `${name} — FULL scale dataset.`),
        destinationId: cityToDest(city), city, address: `${10 + (idx % 190)} Đường Trung Tâm`,
        latitude: 10.7 + ((idx * 37) % 100) / 15, longitude: 106.5 + ((idx * 29) % 100) / 30,
        phone: '0900 500 000', email: `demo${idx}@ntrippro.local`,
        coverImage: cover, gallery: [cover], themeId: spec.theme, primaryColor: '#1E293B', accentColor: '#0066FF',
        operatingSchedule: sched('07:00', '22:00'), isDemoConcept: true, published: true,
        rating: null, reviewCount: 0, tags: [spec.unitType, city, 'FULL'],
        industryGroupId: spec.groupId, subtypeCode: spec.subtype, isMultiService: idx % 5 === 0,
        blocks: [], version: 1, updatedAt: nowIso,
      });
      existingVenueIds.add(vId);

      // Attach primary unit immediately so every generated venue is valid
      const uId = `su-full-${idx}-1`;
      if (!existingUnitIds.has(uId)) {
        newUnits.push({
          id: uId, venueId: vId, partnerId, code: 'UNIT01', slug: spec.unitType.toLowerCase().replace('_', '-'),
          unitType: spec.unitType, category: spec.cat, name, localizedName: loc(name, name), description: name,
          imageUrl: cover, operatorType: 'VENUE_OWNER', bookingMethods: ['BM07_QUANTITY_BASED'],
          operatingSchedule: sched('07:00', '22:00'), revenueCenterId: `rc-${uId}`, costCenterId: `cc-${uId}`,
          qrCodeToken: `QR-F-${idx}`, active: true, acceptingBookings: true, cancellationPolicy: 'Theo chính sách cơ sở.',
          staffIds: [], sharedResourceIds: [], targetMonthlyRevenueVnd: 100000000, allocatedExpenseBudgetVnd: 50000000,
        });
        existingUnitIds.add(uId);
        ensureFullUnitResources(vId, uId, spec.unitType, name, `v-${idx}`);
      }
    }

    // Top up service units cleanly to TARGET_UNITS (1,000) across existing FULL venues
    const totalUnitsNow = () => v13.serviceUnits.length + newUnits.length;
    const scaleVenues = [...newVenues, ...v13.venues];
    let uSeq = 1;
    while (totalUnitsNow() < TARGET_UNITS && scaleVenues.length > 0) {
      const host = scaleVenues[uSeq % scaleVenues.length];
      const spec = poolTypes[uSeq % poolTypes.length];
      const seqNum = uSeq++;
      const uId = `su-full-extra-${seqNum}`;
      if (existingUnitIds.has(uId)) continue;
      const unitLabel = `${spec.label} @ ${host.name.split('#')[0].trim()}`;
      newUnits.push({
        id: uId, venueId: host.id, partnerId: host.partnerId, code: `U${String(seqNum).slice(-3)}`,
        slug: `${spec.unitType.toLowerCase()}-${seqNum}`, unitType: spec.unitType, category: spec.cat,
        name: unitLabel,
        localizedName: loc(`${spec.label} #${seqNum}`, `${spec.label} #${seqNum}`),
        description: `Bộ phận mở rộng FULL mode #${seqNum}.`,
        imageUrl: getCategoryMediaUrl(spec.media, uId, spec.label),
        operatorType: 'VENUE_OWNER', bookingMethods: ['BM07_QUANTITY_BASED'],
        operatingSchedule: sched('07:00', '22:00'), revenueCenterId: `rc-${uId}`, costCenterId: `cc-${uId}`,
        qrCodeToken: `QR-FE-${seqNum}`, active: true, acceptingBookings: true, cancellationPolicy: 'Theo chính sách cơ sở.',
        staffIds: [], sharedResourceIds: [], targetMonthlyRevenueVnd: 80000000, allocatedExpenseBudgetVnd: 40000000,
      });
      existingUnitIds.add(uId);
      ensureFullUnitResources(host.id, uId, spec.unitType, unitLabel, `ex-${seqNum}`);
    }

    // Top up products cleanly to TARGET_PRODUCTS (5,000), prioritizing empty active units first (no duplicates)
    const combinedUnits = [...v13.serviceUnits, ...newUnits];
    const hasProdSet = new Set([...patchedProducts, ...newProducts].filter((p) => p.active).map((p) => p.serviceUnitId));
    const orderedUnits = [
      ...combinedUnits.filter((u) => u.active && !hasProdSet.has(u.id)),
      ...combinedUnits.filter((u) => u.active && hasProdSet.has(u.id)),
    ];
    const totalProdsNow = () => patchedProducts.length + newProducts.length;
    let pSeq = 1;
    while (totalProdsNow() < TARGET_PRODUCTS && orderedUnits.length > 0) {
      const unit = orderedUnits[(pSeq - 1) % orderedUnits.length];
      const pId = `prod-full-scale-${pSeq++}`;
      if (existingProductIds.has(pId)) continue;
      const spec = poolTypes.find((t) => t.unitType === unit.unitType) ?? poolTypes[1];
      const price = spec.basePrice + ((pSeq % 7) * 15000);
      newProducts.push({
        id: pId, sku: `FS-${pSeq}`, slug: `item-${pSeq}`,
        venueId: unit.venueId, serviceUnitId: unit.id, menuSection: 'Danh mục FULL',
        category: unit.category, name: `${spec.label} Item #${pSeq}`,
        localizedName: loc(`${spec.label} Item #${pSeq}`, `${spec.label} Item #${pSeq}`),
        description: 'Mục dữ liệu hiệu năng FULL mode.',
        productType: unit.unitType === 'COFFEE' ? 'DRINK' : unit.unitType === 'RESTAURANT' ? 'FOOD' : unit.unitType === 'SPA' || unit.unitType === 'SALON' ? 'SPA_SERVICE' : 'RETAIL',
        unit: 'suất', imageUrl: getCategoryMediaUrl(mapUnitTypeToMediaCategory(unit.unitType), pId, spec.label),
        costPriceVnd: Math.round(price * 0.4), retailPriceVnd: price, taxPercent: 8,
        trackInventory: false, prepMinutes: 10, minOrder: 1, maxOrder: 10,
        bookingMethods: ['BM07_QUANTITY_BASED'], optionGroupIds: [],
        availableChannels: ['STOREFRONT', 'MARKETPLACE'], soldOut: false, active: true, savedFavoriteCount: 0,
      });
      existingProductIds.add(pId);
    }

    // Bind generated FULL workshop sessions to real product IDs in the same service unit
    const firstProdByUnit = new Map<string, string>();
    [...patchedProducts, ...newProducts].forEach((p) => {
      if (p.active && !firstProdByUnit.has(p.serviceUnitId)) {
        firstProdByUnit.set(p.serviceUnitId, p.id);
      }
    });
    for (let i = 0; i < allSessions.length; i++) {
      const ses = allSessions[i];
      if (ses.id.startsWith('ws-full-') && ses.serviceUnitId) {
        const matchedProdId = firstProdByUnit.get(ses.serviceUnitId);
        if (matchedProdId) allSessions[i] = { ...ses, productId: matchedProdId };
      }
    }
  }

  let finalVenues = [...v13.venues, ...newVenues];
  let finalUnits = [...v13.serviceUnits, ...newUnits];
  let finalProducts = [...patchedProducts, ...newProducts];
  let finalResources = allResources;
  let finalSessions = allSessions;

  // LIGHT mode: compact complete demo subset (strictly smaller than STANDARD, zero empty catalogs)
  if (targetMode === 'LIGHT') {
    const mustKeepVenueIds = new Set([
      'venue-roar-farm',
      'venue-azure-nha-trang',
      'venue-metro-danang',
      'venue-bakery-levain',
      'venue-photo-lumiere',
      'venue-fitness-vital',
      'venue-event-aurora',
    ]);
    // Also retain any venue referenced by active marketplace listings to keep zero broken refs
    mkt.listings.forEach((l) => {
      if (l.venueId) mustKeepVenueIds.add(l.venueId);
    });
    const coveredUnitTypes = new Set<ServiceUnitType>();
    finalUnits.forEach((u) => {
      if (mustKeepVenueIds.has(u.venueId)) coveredUnitTypes.add(u.unitType);
    });
    const keptVenueIds = new Set<string>();
    for (const v of finalVenues) {
      if (!v.isDemoConcept || mustKeepVenueIds.has(v.id)) {
        keptVenueIds.add(v.id);
        continue;
      }
      const vUnits = finalUnits.filter((u) => u.venueId === v.id && u.active);
      if (vUnits.some((u) => !coveredUnitTypes.has(u.unitType))) {
        keptVenueIds.add(v.id);
        vUnits.forEach((u) => coveredUnitTypes.add(u.unitType));
      }
    }
    finalVenues = finalVenues.filter((v) => keptVenueIds.has(v.id));
    finalUnits = finalUnits.filter((u) => keptVenueIds.has(u.venueId));
    const keptUnitIds = new Set(finalUnits.map((u) => u.id));
    finalProducts = finalProducts.filter((p) => keptVenueIds.has(p.venueId) && keptUnitIds.has(p.serviceUnitId));
    finalResources = finalResources.filter((r) => keptVenueIds.has(r.venueId));
    finalSessions = finalSessions.filter((s) => keptVenueIds.has(s.venueId));
  }

  const nextV13: MarketplaceV13Database = {
    ...v13,
    venues: finalVenues,
    serviceUnits: finalUnits,
    products: finalProducts,
    sharedResources: finalResources,
    workshopSessions: finalSessions,
    workshopHolds: v13.workshopHolds ?? [],
    workshopEnrollments: v13.workshopEnrollments ?? [],
    tableReservations: v13.tableReservations ?? [],
    sportsReservations: v13.sportsReservations ?? [],
    savedLocations: v13.savedLocations ?? [
      { id: 'loc-dalat', label: 'Trung tâm Đà Lạt (Demo)', city: 'Đà Lạt', lat: 11.9404, lng: 108.4583 },
      { id: 'loc-danang', label: 'Cầu Rồng Đà Nẵng (Demo)', city: 'Đà Nẵng', lat: 16.0611, lng: 108.2275 },
      { id: 'loc-hcm', label: 'Quận 1 TP.HCM (Demo)', city: 'TP.HCM', lat: 10.7769, lng: 106.7009 },
      { id: 'loc-hanoi', label: 'Hoàn Kiếm Hà Nội (Demo)', city: 'Hà Nội', lat: 21.0285, lng: 105.8542 },
      { id: 'loc-hoian', label: 'Phố cổ Hội An (Demo)', city: 'Hội An', lat: 15.8801, lng: 108.3380 },
      { id: 'loc-nhatrang', label: 'Biển Trần Phú Nha Trang (Demo)', city: 'Nha Trang', lat: 12.2388, lng: 109.1967 },
    ],
    recentlyVisitedVenueIds: v13.recentlyVisitedVenueIds ?? [],
    datasetMode: targetMode,
    migrationVersion: V132_MIGRATION_VERSION,
  };

  return {
    ...afterV131,
    marketplace: {
      ...mkt,
      partners: [...mkt.partners, ...newPartners],
      v13: nextV13,
    } as MarketplaceDatabase,
  };
}
