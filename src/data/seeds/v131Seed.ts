import { getCategoryMediaUrl, mapProductTypeToMediaCategory, mapUnitTypeToMediaCategory, type MediaCategory } from '../../config/mediaRegistry';
import { slugifyItem } from '../../services/marketplaceRouteService';
import type { DemoDatabase, LocalizedText } from '../../types/domain';
import type { MarketplaceDatabase, MarketplacePartner } from '../../types/marketplace';
import type {
  MarketplaceV13Database,
  ProductMaster,
  RestaurantTable,
  ServiceUnit,
  SharedResource,
  StorefrontThemeId,
  Venue,
  WorkshopSessionRecord,
} from '../../types/v13';
import { addDaysIso, todayIso } from '../../utils/date';
import { createDefaultStorefrontBlocks } from './v13Seed';

export const V131_MIGRATION_VERSION = 131;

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

interface CoffeeSeedSpec {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string;
  subtypeCode: string;
  themeId: StorefrontThemeId;
  primaryColor: string;
  accentColor: string;
  priceRange: string;
  descVi: string;
  descEn: string;
  open: string;
  close: string;
  tags: string[];
  menuItems: [string, string, number, string, string?][]; // name, section, price, desc, origin/note
}

const COFFEE_VENUES: CoffeeSeedSpec[] = [
  {
    id: 'venue-coffee-phin-saigon',
    slug: 'phin-saigon-roasters',
    name: 'Phin Sài Gòn Heritage Coffee',
    city: 'TP.HCM',
    address: '42 Nguyễn Huệ, Quận 1',
    subtypeCode: 'COF_01',
    themeId: 'T13_VIETNAMESE_HERITAGE',
    primaryColor: '#6F3B1F',
    accentColor: '#C26D27',
    priceRange: '28.000₫ – 65.000₫',
    descVi: 'Quán cà phê phin truyền thống Việt Nam với hạt Robusta Đắk Lắk rang mộc, sữa đặc béo và không gian gỗ mộc hoài niệm.',
    descEn: 'Traditional Vietnamese phin coffee house featuring dark-roasted Dak Lak Robusta and warm wooden interiors.',
    open: '06:30', close: '22:00',
    tags: ['Vietnamese coffee', 'Takeaway', 'Open now', 'Parking'],
    menuItems: [
      ['Cà phê Phin Đen Đá', 'Vietnamese Coffee', 28000, 'Robusta Đắk Lắk pha phin truyền thống đậm vị', 'Đắk Lắk'],
      ['Cà phê Sữa Đá Phin', 'Vietnamese Coffee', 35000, 'Cà phê phin đậm đà hòa quyện sữa đặc béo ngậy', 'Đắk Lắk'],
      ['Bạc Xỉu 3 Tầng', 'Milk Coffee', 39000, 'Nhiều sữa tươi, sữa đặc thơm và lớp espresso nhẹ', 'Robusta'],
      ['Cà phê Trứng Hà Nội', 'Signature Drinks', 55000, 'Lớp kem trứng đánh bông mịn phủ trên phin nóng', 'Signature'],
      ['Cà phê Muối Huế', 'Signature Drinks', 48000, 'Kem muối biển béo mặn cân bằng vị cà phê đậm', 'Signature'],
      ['Cà phê Cốt Dừa Đá Xay', 'Signature Drinks', 59000, 'Cốt dừa Bến Tre xay mịn cùng shot cà phê phin', 'Bến Tre'],
      ['Cà phê Đen Nóng', 'Vietnamese Coffee', 28000, 'Thơm nồng hương rang đậm giữ ấm buổi sáng', 'Đắk Lắk'],
      ['Cà phê Sữa Nóng', 'Vietnamese Coffee', 35000, 'Phin nhôm truyền thống phục vụ nóng kèm trà đá', 'Đắk Lắk'],
      ['Trà Sen Vàng Hạt Dẻ', 'Tea', 49000, 'Trà ô long thanh mát, hạt sen ninh mềm', 'Tea'],
      ['Trà Đào Cam Sả', 'Tea', 45000, 'Đào giòn, cam vàng tươi và sả thơm dịu', 'Tea'],
      ['Sinh Tố Bơ Sáp', 'Smoothies', 58000, 'Bơ sáp Đắk Lắk xay sánh mịn cùng sữa tươi', 'Đắk Lắk'],
      ['Nước Ép Cam Tươi', 'Juice', 42000, '100% cam vắt không đường hóa học', 'Fresh'],
      ['Bánh Mì Chảo Mini', 'Breakfast', 62000, 'Pate nhà làm, trứng ốp la và bánh mì nóng giòn', 'Breakfast'],
      ['Bánh Flan Cà Phê', 'Desserts', 32000, 'Flan mềm mịn chan nước cốt cà phê phin', 'Dessert'],
      ['Gói Cà Phê Phin Rang Mộc 250g', 'Packaged Coffee', 145000, 'Hạt Robusta honey rang vừa đóng túi van 1 chiều', 'Retail'],
    ],
  },
  {
    id: 'venue-coffee-origin-lab',
    slug: 'origin-lab-specialty',
    name: 'Origin Lab Specialty Coffee',
    city: 'Đà Nẵng',
    address: '18 Bạch Đằng, Hải Châu',
    subtypeCode: 'COF_02',
    themeId: 'T03_MINIMAL_WHITE',
    primaryColor: '#0F172A',
    accentColor: '#334155',
    priceRange: '55.000₫ – 120.000₫',
    descVi: 'Không gian specialty tối giản chuyên pour-over V60, Aeropress và hạt single-origin Cầu Đất, Ethiopia, Colombia.',
    descEn: 'Minimalist specialty coffee lab serving V60 pour-over, Aeropress, and traceable single-origin micro-lots.',
    open: '07:00', close: '21:30',
    tags: ['Specialty coffee', 'Working space', 'Workshop available', 'Open now'],
    menuItems: [
      ['V60 Cầu Đất Washed', 'Specialty Drinks', 75000, 'Hương hoa cam, táo xanh và hậu vị mật ong', 'Cầu Đất · Light'],
      ['V60 Ethiopia Yirgacheffe', 'Specialty Drinks', 110000, 'Hương hoa nhài, chanh vàng và trà đen', 'Ethiopia · Light'],
      ['V60 Colombia Pink Bourbon', 'Specialty Drinks', 120000, 'Vị dâu tây chín, cam đỏ và caramel nhẹ', 'Colombia · Medium-Light'],
      ['Cold Brew Cam Bergamot', 'Cold Brew', 68000, 'Ủ lạnh 18 giờ kết hợp tinh dầu vỏ cam tự nhiên', 'Cold Brew'],
      ['Cold Brew Sơ Ri Đà Nẵng', 'Cold Brew', 72000, 'Vị chua thanh sảng khoái từ sơ ri địa phương', 'Cold Brew'],
      ['Espresso Double Shot', 'Espresso', 55000, 'Chiết xuất chuẩn 1:2 từ blend 70% Arabica', 'Blend'],
      ['Flat White Oat Milk', 'Milk Coffee', 72000, 'Microfoam mịn với sữa yến mạch hữu cơ', 'Oat Milk'],
      ['Cortado Gibraltar', 'Milk Coffee', 65000, 'Tỷ lệ cân bằng 1:1 espresso và sữa nóng', 'Espresso'],
      ['Dirty Latte Lạnh', 'Signature Drinks', 78000, 'Sữa lạnh đặc sánh lớp trên là ristretto nóng', 'Signature'],
      ['Aeropress Experimental Lot', 'Specialty Drinks', 95000, 'Công thức ủ ngược tạo độ ngọt dày và sạch', 'Micro-lot'],
      ['Matcha Latte Uji', 'Tea', 78000, 'Matcha nghiền đá Nhật Bản đánh bằng chasen', 'Uji'],
      ['Croissant Bơ Pháp', 'Desserts', 48000, 'Nướng mới mỗi sáng 27 lớp giòn rụm', 'Bakery'],
      ['Combo Pour-over Flight (3 ly)', 'Combos', 165000, 'So sánh 3 phương pháp sơ chế Washed/Honey/Natural', 'Tasting'],
      ['Hạt Arabica Cầu Đất 250g', 'Packaged Coffee', 240000, 'Sơ chế Honey, rang sáng phù hợp pour-over', 'Beans'],
      ['Phễu Lọc Gốm V60 Size 02', 'Coffee Equipment', 390000, 'Dụng cụ pha thủ công chuẩn barista', 'Equipment'],
    ],
  },
  {
    id: 'venue-coffee-may-dalat',
    slug: 'may-san-cloud-coffee',
    name: 'Mây Săn Cloud Hunting Coffee',
    city: 'Đà Lạt',
    address: 'Đồi chè Cầu Đất, Xuân Trường',
    subtypeCode: 'COF_08',
    themeId: 'T09_MOUNTAIN_PINE',
    primaryColor: '#1F4D36',
    accentColor: '#C26D27',
    priceRange: '45.000₫ – 95.000₫',
    descVi: 'Quán cà phê săn mây trên đồi thông Cầu Đất, mở cửa từ 04:30 sáng với khu lều gỗ, đốt lửa trại và menu đồ uống ấm.',
    descEn: 'Sunrise cloud-hunting coffee deck overlooking Cau Dat tea hills, open at 04:30 with warm drinks and deck seating.',
    open: '04:30', close: '20:00',
    tags: ['Mountain view', 'Garden coffee', 'Breakfast', 'Parking', 'Pet friendly'],
    menuItems: [
      ['Sữa Tươi Cà Phê Săn Mây', 'Best Sellers', 55000, 'Cà phê nóng kết hợp sữa tươi Đà Lạt béo thơm', 'Đà Lạt'],
      ['Cà phê Kem Bơ Đà Lạt', 'Signature Drinks', 65000, 'Lớp kem bơ sáp lạnh phía trên shot cà phê đậm', 'Đà Lạt'],
      ['Chocolate Nóng Marshmallow', 'Signature Drinks', 62000, 'Cacao nguyên chất đun nóng cho sáng sớm lạnh', 'Warm'],
      ['Trà Gừng Mật Ong Rừng', 'Tea', 49000, 'Làm ấm cổ họng tức thì giữa biển mây sớm', 'Warm'],
      ['Trà Atiso Đỏ Hoa Hồng', 'Tea', 52000, 'Đặc sản Đà Lạt thanh nhiệt dịu nhẹ', 'Đà Lạt'],
      ['Cà phê Phin Sữa Đá Núi Cao', 'Vietnamese Coffee', 45000, 'Pha từ hạt Typica chín mọng trồng tại chỗ', 'Typica'],
      ['Latte Quế Hồi Mùa Đông', 'Milk Coffee', 68000, 'Hương quế rừng nhẹ dịu trên nền espresso', 'Seasonal'],
      ['Americano Nóng Đồi Chè', 'Espresso', 49000, 'Vị sạch thanh, hậu ngọt kéo dài', 'Arabica'],
      ['Cold Brew Mơ Rừng', 'Cold Brew', 65000, 'Ủ lạnh kết hợp siro mơ má đào tự nhiên', 'Cold Brew'],
      ['Bánh Mì Xíu Mại Chén', 'Breakfast', 75000, 'Đặc sản sáng Đà Lạt nóng hổi ăn kèm bánh mì', 'Breakfast'],
      ['Set Săn Mây 2 Người', 'Combos', 189000, '2 đồ uống nóng + 2 bánh mì xíu mại + chăn ấm', 'Combo'],
      ['Nước Ép Dâu Tây Đà Lạt', 'Juice', 62000, 'Dâu tây tươi hái vườn sáng sớm', 'Fresh'],
      ['Sinh Tố Hồng Giòn', 'Smoothies', 58000, 'Thức uống theo mùa chỉ có tại cao nguyên', 'Seasonal'],
      ['Tiramisu Cà Phê Arabica', 'Desserts', 59000, 'Bánh lạnh vị mascapone béo và espresso đậm', 'Dessert'],
      ['Túi Lọc Drip Bag Cầu Đất (10 gói)', 'Packaged Coffee', 165000, 'Tiện mang đi cắm trại, du lịch', 'Retail'],
    ],
  },
  {
    id: 'venue-coffee-deck-cowork',
    slug: 'deck-coworking-coffee',
    name: 'Deck Work & Espresso Hub',
    city: 'Hà Nội',
    address: '88 Xuân Thủy, Cầu Giấy',
    subtypeCode: 'COF_11',
    themeId: 'T12_MODERN_URBAN',
    primaryColor: '#0066FF',
    accentColor: '#10233F',
    priceRange: '40.000₫ – 190.000₫',
    descVi: 'Không gian cà phê làm việc chuyên nghiệp với Wi-Fi 500Mbps, ổ cắm mỗi ghế, bàn đặt theo giờ và phòng họp riêng.',
    descEn: 'Modern coworking coffee hub offering high-speed fiber Wi-Fi, hourly desks, quiet focus pods, and meeting rooms.',
    open: '07:00', close: '23:00',
    tags: ['Working space', 'Takeaway', 'Open now', 'Parking'],
    menuItems: [
      ['Gói Ngồi Làm Việc 4 Giờ + 1 Ly', 'Combos', 95000, 'Wi-Fi tốc độ cao, ổ cắm riêng, nước lọc miễn phí', 'Desk Pass'],
      ['Gói Cả Ngày (All-day Focus Pass)', 'Combos', 155000, 'Bao gồm 1 đồ uống signature + 1 bánh ngọt', 'Day Pass'],
      ['Phòng Họp Riêng 6 Người (1 giờ)', 'Combos', 190000, 'Màn hình 55 inch, bảng kính, cách âm tiêu chuẩn', 'Meeting Room'],
      ['Iced Americano Double', 'Espresso', 45000, 'Tỉnh táo bền bỉ cho buổi làm việc dài', 'Espresso'],
      ['Cold Brew Tonic Chanh', 'Cold Brew', 58000, 'Nước tonic ga nhẹ làm mới vị giác', 'Cold Brew'],
      ['Cà phê Sữa Yến Mạch', 'Milk Coffee', 55000, 'Không lactose, nhẹ bụng cho dân văn phòng', 'Oat Milk'],
      ['Matcha Espresso Fusion', 'Signature Drinks', 65000, 'Ba tầng màu ấn tượng và năng lượng cao', 'Signature'],
      ['Espresso Sữa Đá Nhanh', 'Vietnamese Coffee', 40000, 'Pha nhanh 90 giây sẵn sàng mang đi', 'Fast'],
      ['Trà Đen Đào Bạc Hà', 'Tea', 49000, 'Mát lạnh, giảm căng thẳng giờ chiều', 'Tea'],
      ['Cappuccino Nóng', 'Milk Coffee', 52000, 'Bọt sữa mịn kèm latte art', 'Hot'],
      ['Sandwich Gà Nướng Pesto', 'Breakfast', 69000, 'Bữa trưa gọn gàng ngay tại bàn làm việc', 'Food'],
      ['Bagel Phô Mai Kem', 'Breakfast', 49000, 'Nướng ấm giòn viền ngoài', 'Bakery'],
      ['Nước Ép Cần Tây Táo Xanh', 'Juice', 55000, 'Detox nhẹ nhàng mỗi sáng', 'Healthy'],
      ['Muffin Việt Quất', 'Desserts', 42000, 'Ít ngọt, thơm bơ sữa', 'Bakery'],
      ['Bình Giữ Nhiệt Deck 480ml', 'Coffee Equipment', 280000, 'Giữ lạnh 8 tiếng mang theo mỗi ngày', 'Merch'],
    ],
  },
  {
    id: 'venue-coffee-lune-acoustic',
    slug: 'lune-acoustic-rooftop',
    name: 'Lune Acoustic & Rooftop Coffee',
    city: 'Nha Trang',
    address: 'Tầng 12, 56 Trần Phú',
    subtypeCode: 'COF_13',
    themeId: 'T02_PREMIUM_BLACK',
    primaryColor: '#E5A93B',
    accentColor: '#F59E0B',
    priceRange: '65.000₫ – 250.000₫',
    descVi: 'Quán cà phê acoustic sân thượng nhìn thẳng ra vịnh Nha Trang, có lịch biểu diễn tối Thứ 6–CN, đặt bàn và vé đêm nhạc.',
    descEn: 'Rooftop acoustic coffee lounge overlooking Nha Trang Bay with weekend live sessions and reserved music tables.',
    open: '15:00', close: '23:30',
    tags: ['Rooftop', 'Beach view', 'Open now'],
    menuItems: [
      ['Vé Đêm Nhạc Acoustic (Kèm 1 Ly)', 'Combos', 180000, 'Ghế hàng đầu sân khấu biển, khung giờ 19:30–22:00', 'Live Music'],
      ['Combo Bàn View Biển 2 Người', 'Combos', 320000, '2 đồ uống đặc biệt + đĩa trái cây tươi + giữ bàn', 'Table Set'],
      ['Espresso Martini Không Cồn', 'Signature Drinks', 85000, 'Espresso lạnh lắc bọt dày với syrup vani', 'Mocktail'],
      ['Cold Brew Vải Hoa Hồng', 'Cold Brew', 79000, 'Thơm dịu hoa hồng và vị ngọt vải thiều', 'Signature'],
      ['Cà phê Sữa Dừa Biển', 'Milk Coffee', 72000, 'Kem dừa béo lạnh phù hợp gió biển chiều', 'Signature'],
      ['Mojito Chanh Bạc Hà', 'Juice', 68000, 'Không cồn, giải nhiệt hoàng hôn', 'Refresh'],
      ['Trà Nhiệt Đới Chanh Dây', 'Tea', 69000, 'Chanh dây tươi, xoài và cam vàng', 'Tea'],
      ['Affogato Vani Madagascar', 'Desserts', 82000, 'Kem gelato vani ngập shot espresso nóng', 'Dessert'],
      ['Cheese Plate Mini', 'Breakfast', 129000, 'Đĩa phô mai, hạt óc chó và bánh quy giòn', 'Snack'],
      ['Americano Đá Sân Thượng', 'Espresso', 65000, 'Đậm vừa, hậu vị sô cô la đắng', 'Espresso'],
      ['Caramel Macchiato', 'Milk Coffee', 75000, 'Sốt caramel nấu thủ công', 'Sweet'],
      ['Cacao Đá Muối Hồng', 'Signature Drinks', 76000, 'Cacao nguyên chất điểm muối hồng Himalaya', 'Cocoa'],
      ['Sinh Tố Xoài Nha Trang', 'Smoothies', 72000, 'Xoài cát chín mọng vùng Cam Lâm', 'Local'],
      ['Brownie Sô Cô La Đen', 'Desserts', 65000, 'Dùng nóng kèm kem tươi', 'Dessert'],
      ['Cà Phê Rang Mộc Lune 250g', 'Packaged Coffee', 195000, 'Phối trộn Arabica & Robusta hậu ngọt', 'Retail'],
    ],
  },
  {
    id: 'venue-coffee-sucre-bakery',
    slug: 'sucre-coffee-bakery',
    name: 'Sucré Coffee & Artisan Bakery',
    city: 'Hội An',
    address: '29 Phan Bội Châu',
    subtypeCode: 'COF_18',
    themeId: 'T06_KOREAN_PASTEL',
    primaryColor: '#B85D6E',
    accentColor: '#D98B96',
    priceRange: '38.000₫ – 98.000₫',
    descVi: 'Tiệm cà phê và bánh ngọt phong cách pastel nhẹ nhàng, nướng mới mỗi giờ croissant, shio pan và bánh kem ít ngọt.',
    descEn: 'Pastel coffee and artisan pastry cafe baking fresh croissants, shio pan, and delicate chiffon cakes every hour.',
    open: '07:30', close: '21:00',
    tags: ['Breakfast', 'Garden coffee', 'Takeaway', 'Open now'],
    menuItems: [
      ['Shio Pan Bơ Muối', 'Breakfast', 38000, 'Bánh mì muối Nhật vỏ giòn, ruột mềm thơm bơ', 'Baked hourly'],
      ['Croissant Hạnh Nhân', 'Desserts', 58000, 'Nhân kem hạnh nhân rang vàng thơm béo', 'Bakery'],
      ['Pain au Chocolat', 'Desserts', 55000, 'Lõi sô cô la đen Bỉ 55% tan chảy', 'Bakery'],
      ['Cà phê Kem Phô Mai', 'Signature Drinks', 62000, 'Lớp kem mặn nhẹ trên nền cà phê sữa', 'Signature'],
      ['Strawberry Cloud Latte', 'Signature Drinks', 68000, 'Sữa dâu tươi nấu nhà + espresso mịn', 'Seasonal'],
      ['Bạc Xỉu Hạnh Nhân', 'Milk Coffee', 49000, 'Béo thơm sữa hạnh nhân rang', 'Nut Milk'],
      ['Matcha Latte Kem Sữa', 'Tea', 65000, 'Vị trà xanh êm dịu không đắng gắt', 'Matcha'],
      ['Trà Hoa Cúc Mật Ong', 'Tea', 52000, 'Thư giãn nhẹ nhàng buổi chiều', 'Herbal'],
      ['Cà phê Đen Phin Hội An', 'Vietnamese Coffee', 38000, 'Rang vừa giữ hương caramel tự nhiên', 'Local'],
      ['Espresso Tonic Cam Đỏ', 'Cold Brew', 62000, 'Cân bằng chua ngọt sảng khoái', 'Refreshing'],
      ['Bánh Basque Burnt Cheesecake', 'Desserts', 72000, 'Bề mặt xém thơm, lõi béo mềm mịn', 'Dessert'],
      ['Set Trà Chiều 2 Bánh + 2 Nước', 'Combos', 198000, 'Thưởng thức kèm khay gốm thủ công', 'Combo'],
      ['Sinh Tố Việt Quất Sữa Chua', 'Smoothies', 65000, 'Tươi mát ít đường', 'Healthy'],
      ['Nước Ép Dưa Hấu Bạc Hà', 'Juice', 48000, 'Ép lạnh giữ trọn vitamin', 'Fresh'],
      ['Hộp 4 Bánh Croissant Quà Tặng', 'Combos', 185000, 'Đóng hộp giấy nến thanh lịch', 'Gift'],
    ],
  },
  {
    id: 'venue-coffee-breeze-beach',
    slug: 'salt-breeze-beach-cafe',
    name: 'Salt Breeze Beachfront Coffee',
    city: 'Phú Quốc',
    address: 'Bãi Trường, Dương Tơ',
    subtypeCode: 'COF_09',
    themeId: 'T08_OCEAN_BLUE',
    primaryColor: '#0284C7',
    accentColor: '#0D9488',
    priceRange: '48.000₫ – 115.000₫',
    descVi: 'Quán cà phê sát biển đón hoàng hôn đảo ngọc, phục vụ cold brew dừa tươi, smoothie nhiệt đới và ghế lười ngoài trời.',
    descEn: 'Beachfront coffee bar on Phu Quoc sunset strip featuring coconut cold brew, tropical smoothies, and beanbag loungers.',
    open: '07:00', close: '22:30',
    tags: ['Beach view', 'Pet friendly', 'Parking', 'Open now'],
    menuItems: [
      ['Cold Brew Dừa Tươi Phú Quốc', 'Cold Brew', 68000, 'Nước dừa xiêm lạnh hòa quyện cold brew thơm', 'Signature'],
      ['Espresso Cam Sành Đá', 'Espresso', 62000, 'Vị tươi sáng lý tưởng sau khi tắm biển', 'Espresso'],
      ['Cà phê Sữa Đá Đảo Ngọc', 'Vietnamese Coffee', 48000, 'Pha đậm cùng đá viên tinh khiết', 'Local'],
      ['Coconut Coffee Smoothie', 'Signature Drinks', 72000, 'Kem dừa xay đá mịn béo ngậy', 'Best Seller'],
      ['Mango Passion Smoothie', 'Smoothies', 68000, 'Xoài chín và chanh dây đảo', 'Tropical'],
      ['Trà Hibiscus Dứa Nướng', 'Tea', 62000, 'Màu đỏ ruby bắt mắt, chua ngọt dịu', 'Tea'],
      ['Nước Ép Dứa Tắc Mật Ong', 'Juice', 55000, 'Giải nhiệt nhanh dưới nắng biển', 'Fresh'],
      ['Latte Sữa Dừa Lạnh', 'Milk Coffee', 65000, 'Hương dừa tự nhiên không đường tinh luyện', 'Vegan'],
      ['Bạc Xỉu Muối Biển', 'Milk Coffee', 55000, 'Điểm chút muối biển Phú Quốc tinh tế', 'Local'],
      ['Combo Ghế Hoàng Hôn (2 người)', 'Combos', 210000, 'Giữ 2 ghế mặt biển 16:30–19:00 + 2 đồ uống', 'Sunset'],
      ['Acai Berry Bowl', 'Breakfast', 98000, 'Trái cây nhiệt đới, granola và mật ong', 'Healthy'],
      ['Bánh Tart Chanh Dây', 'Desserts', 59000, 'Chua thanh giòn vỏ', 'Dessert'],
      ['Affogato Kem Dừa', 'Desserts', 78000, 'Kem dừa tươi kèm double espresso', 'Dessert'],
      ['Soda Chanh Muối Bạc Hà', 'Juice', 52000, 'Bù khoáng tự nhiên sau vận động biển', 'Refresh'],
      ['Cà phê Phin Hộp Quà Du Lịch', 'Packaged Coffee', 175000, 'Thiết kế gọn nhẹ làm quà mang về', 'Retail'],
    ],
  },
  {
    id: 'venue-coffee-kiln-roastery',
    slug: 'kiln-bar-espresso-roastery',
    name: 'Kiln Espresso Bar & Roastery',
    city: 'Đà Lạt',
    address: '14 Tăng Bạt Hổ, Phường 1',
    subtypeCode: 'COF_17',
    themeId: 'T11_INDUSTRIAL',
    primaryColor: '#18181B',
    accentColor: '#EA580C',
    priceRange: '42.000₫ – 290.000₫',
    descVi: 'Xưởng rang cà phê phong cách industrial ngay trung tâm Đà Lạt, có máy rang mở, quầy espresso bar và lớp cupping cuối tuần.',
    descEn: 'Industrial-style micro-roastery and espresso bar featuring live roasting sessions, tasting flights, and weekend cupping.',
    open: '06:45', close: '21:00',
    tags: ['Specialty coffee', 'Workshop available', 'Takeaway', 'Parking'],
    menuItems: [
      ['Kiln House Espresso', 'Espresso', 42000, 'Hậu vị sô cô la đen, hạt phỉ và cam chín', 'House Blend'],
      ['Double Ristretto Neat', 'Espresso', 49000, 'Đậm đặc, crema vàng dày', 'Single Origin'],
      ['Batch Brew Hôm Nay', 'Specialty Drinks', 55000, 'Thay đổi hạt mới mỗi sáng theo mẻ rang', 'Rotating'],
      ['Flat White Double Shot', 'Milk Coffee', 58000, 'Cân bằng sữa tươi nguyên kem Đà Lạt', 'Classic'],
      ['Cà phê Phin Robusta Natural', 'Vietnamese Coffee', 45000, 'Vị ngọt trái cây chín hiếm có của Robusta', 'Natural'],
      ['Cold Brew Nitro Tap', 'Cold Brew', 68000, 'Rót trực tiếp từ vòi nitro mịn như bia đen', 'Nitro'],
      ['Cà phê Sữa Đặc Rang Đậm', 'Vietnamese Coffee', 42000, 'Phong cách xưởng rang mộc mạnh mẽ', 'Bold'],
      ['Mocha Đen 70% Cacao', 'Signature Drinks', 65000, 'Cacao thủ công Đắk Lắk kết hợp espresso', 'Cocoa'],
      ['Trà Vỏ Cà Phê Cascara', 'Tea', 52000, 'Ủ từ vỏ quả cà phê chín phơi nắng', 'Cascara'],
      ['Chai Cold Brew Đậm Đặc 500ml', 'Cold Brew', 125000, 'Pha được 5–6 ly tại nhà hoặc văn phòng', 'Bottle'],
      ['Tasting Flight: 1 Hạt 2 Kiểu Pha', 'Combos', 95000, 'Espresso & Filter từ cùng lô hạt Arabica', 'Flight'],
      ['Canelé Bơ Nướng Caramel', 'Desserts', 45000, 'Vỏ xém giòn mùi rum vani nhẹ', 'Pastry'],
      ['Hạt House Espresso 250g', 'Packaged Coffee', 185000, 'Rang vừa cho máy pha gia đình', 'Beans'],
      ['Hạt Single Origin Natural 250g', 'Packaged Coffee', 265000, 'Lô nhỏ thu hoạch vụ mới Đà Lạt', 'Beans'],
      ['Cân Điện Tử Pha Cà Phê Timer', 'Coffee Equipment', 290000, 'Độ chính xác 0.1g có bấm giờ', 'Gear'],
    ],
  },
];

interface RestaurantSeedSpec {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string;
  subtypeCode: string;
  themeId: StorefrontThemeId;
  primaryColor: string;
  accentColor: string;
  priceRange: string;
  descVi: string;
  descEn: string;
  cuisine: string;
  dishes: [string, string, number][]; // 20 dishes
}

function buildRestaurantDishes(baseDishes: [string, string, number][], restaurantName: string): [string, string, number][] {
  if (baseDishes.length >= 20) return baseDishes;
  const extras: [string, string, number][] = [
    ['Salad Rau Mầm Đà Lạt', 'Khai vị', 75000],
    ['Súp Bí Đỏ Kem Tươi', 'Khai vị', 68000],
    ['Cơm Chiên Tỏi Trứng Gà', 'Món chính', 85000],
    ['Rau Muống Xào Tỏi', 'Món kèm', 59000],
    ['Khoai Tây Chiên Phô Mai', 'Món kèm', 65000],
    ['Khăn Lạnh & Trà Đá (Suất)', 'Đồ uống', 15000],
    ['Nước Ép Dưa Hấu Tươi', 'Đồ uống', 48000],
    ['Trà Chanh Sả Mật Ong', 'Đồ uống', 45000],
    ['Chè Khúc Bạch Hạnh Nhân', 'Tráng miệng', 55000],
    ['Trái Cây Theo Mùa (Đĩa)', 'Tráng miệng', 89000],
    [`Set Ăn Nhóm ${restaurantName.split(' ')[0]} 4 Người`, 'Set Menu', 690000],
    ['Gỏi Ngó Sen Tôm Thịt', 'Khai vị', 115000],
    ['Mực Hấp Gừng Sả', 'Món chính', 165000],
    ['Đậu Hũ Sốt Nấm Đông Cô', 'Món chay', 89000],
  ];
  const merged = [...baseDishes];
  let idx = 0;
  while (merged.length < 20 && idx < extras.length) {
    merged.push(extras[idx]);
    idx++;
  }
  return merged;
}

const RESTAURANT_SPECS: RestaurantSeedSpec[] = [
  {
    id: 'venue-rest-maritime-seafood', slug: 'maritime-seafood-house', name: 'Biển Đông Seafood House', city: 'Nha Trang',
    address: '102 Phạm Văn Đồng, Vĩnh Hải', subtypeCode: 'RST_04', themeId: 'T08_OCEAN_BLUE', primaryColor: '#0284C7', accentColor: '#0D9488',
    priceRange: '250.000₫ – 650.000₫/khách', cuisine: 'Hải sản tươi sống',
    descVi: 'Nhà hàng hải sản tươi sống chọn tại bể, tính giá theo kg minh bạch, hỗ trợ hấp, nướng mỡ hành, sốt bơ tỏi.',
    descEn: 'Live seafood house with transparent weight-based pricing and custom cooking styles.',
    dishes: [
      ['Tôm Hùm Bông Nướng Phô Mai (500g)', 'Hải sản tươi', 890000],
      ['Cua Thịt Rang Me (1kg)', 'Hải sản tươi', 680000],
      ['Ghẹ Xanh Hấp Bia', 'Hải sản tươi', 420000],
      ['Mực Lá Nướng Muối Ớt', 'Nướng', 245000],
      ['Sò Điệp Nướng Mỡ Hành (6 con)', 'Nướng', 165000],
      ['Hàu Nướng Phô Mai (6 con)', 'Nướng', 135000],
      ['Cá Mú Hấp Xì Dầu Hồng Kông', 'Hấp', 480000],
      ['Lẩu Hải Sản Chua Cay (Nhỏ)', 'Lẩu', 380000],
      ['Gỏi Cá Mai Nha Trang', 'Khai vị', 175000],
      ['Nghêu Hấp Sả Ớt', 'Hấp', 110000],
      ['Cháo Hải Sản Nóng', 'Món chính', 155000],
      ['Bề Bề Rang Muối', 'Hải sản tươi', 295000],
    ],
  },
  {
    id: 'venue-rest-hearth-bbq', slug: 'hearth-smokehouse-bbq', name: 'Lửa Đỏ Smokehouse & BBQ', city: 'Đà Lạt',
    address: '24 Hùng Vương, Phường 10', subtypeCode: 'RST_02', themeId: 'T11_INDUSTRIAL', primaryColor: '#9A3412', accentColor: '#F59E0B',
    priceRange: '220.000₫ – 480.000₫/khách', cuisine: 'BBQ Nướng tại bàn',
    descVi: 'BBQ nướng than hoa kết hợp bàn nướng không khói, combo thịt bò Mỹ/Úc và rau hữu cơ Đà Lạt.',
    descEn: 'Charcoal & smokeless tabletop BBQ grill featuring prime meat combos and organic highland vegetables.',
    dishes: [
      ['Combo Nướng Lửa Đỏ (2 Người)', 'Combo BBQ', 460000],
      ['Combo Gia Đình Đại Tiệc (4 Người)', 'Combo BBQ', 890000],
      ['Ba Chỉ Bò Mỹ Cuộn Nấm', 'Thịt nướng', 165000],
      ['Dẻ Sườn Bò Sốt Galbi', 'Thịt nướng', 245000],
      ['Sườn Heo Nướng BBQ Mật Ong', 'Thịt nướng', 195000],
      ['Bò Wagyu Úc Cắt Dày', 'Thịt cao cấp', 390000],
      ['Gà Nướng Lá É Đà Lạt', 'Đặc sản', 265000],
      ['Bạch Tuộc Nướng Sa Tế', 'Hải sản nướng', 185000],
      ['Kim Chi & Banchan Tổng Hợp', 'Khai vị', 65000],
      ['Đĩa Rau Nướng Hữu Cơ', 'Món kèm', 75000],
      ['Cơm Trộn Thố Đá Bò Bằm', 'Món chính', 115000],
      ['Lẩu Kim Chi Hải Sản', 'Lẩu', 320000],
    ],
  },
  {
    id: 'venue-rest-nocturne-fine', slug: 'nocturne-fine-dining', name: 'Nocturne Tasting Dining', city: 'TP.HCM',
    address: '15 Thảo Điền, Thủ Đức', subtypeCode: 'RST_05', themeId: 'T21_FINE_DINING', primaryColor: '#C8A464', accentColor: '#9F1239',
    priceRange: '950.000₫ – 2.200.000₫/khách', cuisine: 'Fine Dining Á–Âu',
    descVi: 'Nhà hàng Fine Dining với tasting menu 7 món theo mùa, ghép rượu vang tuyển chọn và phòng ăn riêng tư.',
    descEn: 'Contemporary fine dining serving seasonal 7-course tasting menus, curated pairings, and private rooms.',
    dishes: [
      ['Tasting Menu 7 Món (Mùa Đông)', 'Tasting Menu', 1650000],
      ['Tasting Menu Chay 5 Món', 'Tasting Menu', 1150000],
      ['Sò Điệp Hokkaido Áp Chảo', 'Khai vị', 420000],
      ['Gan Ngỗng Áp Chảo Sốt Dâu', 'Khai vị', 560000],
      ['Bò Wagyu MS7 Sốt Tiêu Phú Quốc', 'Món chính', 980000],
      ['Cá Tuyết Nướng Miso Bơ Nâu', 'Món chính', 690000],
      ['Vịt Quay Ướp Quế Hồi', 'Món chính', 540000],
      ['Risotto Nấm Truffle Đen', 'Món chính', 490000],
      ['Súp Tôm Hùm Bisque', 'Khai vị', 320000],
      ['Tarte Tatin Kem Vani', 'Tráng miệng', 240000],
      ['Fondant Sô Cô La Valrhona', 'Tráng miệng', 260000],
      ['Wine Pairing 4 Ly (Không cồn có sẵn)', 'Đồ uống', 790000],
    ],
  },
  {
    id: 'venue-rest-lotus-vegan', slug: 'sen-tinh-vegetarian', name: 'Sen Tịnh Ẩm Thực Chay', city: 'Hội An',
    address: '71 Nguyễn Thái Học', subtypeCode: 'RST_06', themeId: 'T05_JAPANESE_ZEN', primaryColor: '#3E4C3E', accentColor: '#8C6239',
    priceRange: '120.000₫ – 260.000₫/khách', cuisine: 'Ẩm thực Chay hữu cơ',
    descVi: 'Không gian chay thiền tĩnh lặng bên phố cổ, nguyên liệu rau củ sạch địa phương, không bột ngọt.',
    descEn: 'Serene vegetarian kitchen in Hoi An Ancient Town crafted from organic local produce without MSG.',
    dishes: [
      ['Lẩu Nấm Sen Tịnh (2 Người)', 'Lẩu chay', 285000],
      ['Gỏi Bưởi Non Hạt Điều', 'Khai vị', 95000],
      ['Nem Rán Sen Tịnh', 'Khai vị', 89000],
      ['Cơm Hấp Lá Sen', 'Món chính', 115000],
      ['Phở Nấm Hương Thảo Mộc', 'Món nước', 85000],
      ['Đậu Hũ Tươi Hấp Xì Dầu Gừng', 'Món chính', 79000],
      ['Cà Ri Rau Củ Sốt Cốt Dừa', 'Món chính', 110000],
      ['Nấm Đùi Gà Kho Tiêu Xanh', 'Món chính', 98000],
      ['Cao Lầu Chay Hội An', 'Đặc sản', 75000],
      ['Mì Quảng Chay Nghệ Tươi', 'Đặc sản', 75000],
      ['Trà Sen Tươi Ấm', 'Đồ uống', 55000],
      ['Chè Hạt Sen Long Nhãn', 'Tráng miệng', 58000],
    ],
  },
  {
    id: 'venue-rest-suon-hotpot', slug: 'am-cung-hotpot-house', name: 'Ấm Cúng Lẩu Nấm & Thảo Mộc', city: 'Hà Nội',
    address: '66 Trần Duy Hưng, Cầu Giấy', subtypeCode: 'RST_03', themeId: 'T22_STREET_FOOD', primaryColor: '#C2410C', accentColor: '#B91C1C',
    priceRange: '180.000₫ – 360.000₫/khách', cuisine: 'Lẩu 2 ngăn & Topping',
    descVi: 'Chuyên lẩu 2 ngăn: nước dùng thảo mộc hầm 8 giờ, lẩu Tứ Xuyên cay tê và hơn 20 loại topping nhúng tươi.',
    descEn: 'Dual-broth hotpot dining featuring 8-hour herbal stock, spicy Sichuan broth, and fresh daily toppings.',
    dishes: [
      ['Nồi Lẩu 2 Ngăn Thảo Mộc & Cay Tê', 'Nước lẩu', 150000],
      ['Ba Chỉ Bò Mỹ Nhúng Lẩu', 'Topping thịt', 129000],
      ['Gầu Bò Giòn Tươi', 'Topping thịt', 139000],
      ['Tôm Sú Bóc Vỏ', 'Topping hải sản', 145000],
      ['Chả Cá Thác Lác Tự Quết', 'Topping', 95000],
      ['Viên Phô Mai Tan Chảy', 'Topping', 75000],
      ['Đĩa Nấm Rừng 6 Loại', 'Rau & Nấm', 115000],
      ['Đậu Hũ Non Nhật', 'Rau & Nấm', 45000],
      ['Váng Đậu Cuộn Chiên', 'Topping', 55000],
      ['Mì Tươi Thủ Công', 'Món kèm', 35000],
      ['Combo Lẩu 2 Người Trọn Gói', 'Set Menu', 399000],
      ['Combo Lẩu 4 Người', 'Set Menu', 749000],
    ],
  },
  {
    id: 'venue-rest-sora-japanese', slug: 'sora-omakase-izakaya', name: 'Sora Japanese Dining & Izakaya', city: 'Đà Nẵng',
    address: '39 An Thượng 29', subtypeCode: 'RST_08', themeId: 'T05_JAPANESE_ZEN', primaryColor: '#1E293B', accentColor: '#B91C1C',
    priceRange: '280.000₫ – 850.000₫/khách', cuisine: 'Ẩm thực Nhật Bản',
    descVi: 'Sushi bar, sashimi tươi nhập mỗi ngày, xiên nướng yakitori và set omakase 10 miếng chuẩn vị Nhật.',
    descEn: 'Intimate Japanese dining bar with fresh sashimi, charcoal yakitori, and seasonal omakase sets.',
    dishes: [
      ['Set Omakase 10 Miếng', 'Set Menu', 750000],
      ['Sashimi Cá Hồi Na Uy (7 lát)', 'Sashimi', 195000],
      ['Sashimi Tổng Hợp 5 Loại', 'Sashimi', 460000],
      ['Cuộn Rồng Bơ Lươn Nướng', 'Sushi Roll', 215000],
      ['Nigiri Cá Ngừ Vây Xanh (2 miếng)', 'Sushi', 165000],
      ['Set Yakitori 6 Xiên Nướng Than', 'Yakitori', 185000],
      ['Ramen Tonkotsu Trứng Lòng Đào', 'Mì Nhật', 145000],
      ['Udon Xào Hải Sản', 'Mì Nhật', 135000],
      ['Gà Chiên Karaage', 'Khai vị', 105000],
      ['Đậu Nành Nhật Edamame', 'Khai vị', 55000],
      ['Cơm Lươn Nướng Unadon', 'Món chính', 245000],
      ['Kem Mè Đen Nhật Bản', 'Tráng miệng', 68000],
    ],
  },
  {
    id: 'venue-rest-grand-buffet', slug: 'horizon-grand-buffet', name: 'Horizon Grand Buffet', city: 'Phú Quốc',
    address: 'Bãi Dài, Gành Dầu', subtypeCode: 'RST_01', themeId: 'T01_LUXURY_GOLD', primaryColor: '#1C1917', accentColor: '#B45309',
    priceRange: '399.000₫ – 799.000₫/khách', cuisine: 'Buffet Quốc tế & Hải sản',
    descVi: 'Hơn 80 món Âu–Á, quầy hải sản nướng trực tiếp và giá vé phân tách người lớn / trẻ em theo ca trưa & tối.',
    descEn: 'Over 80 international & live seafood grill dishes with transparent lunch/dinner session and age-tier pricing.',
    dishes: [
      ['Vé Buffet Trưa Người Lớn (11:30–14:00)', 'Ca Buffet', 420000],
      ['Vé Buffet Trưa Trẻ Em (1m–1m4)', 'Ca Buffet', 220000],
      ['Vé Buffet Tối Hải Sản Người Lớn', 'Ca Buffet', 749000],
      ['Vé Buffet Tối Hải Sản Trẻ Em', 'Ca Buffet', 399000],
      ['Gói Nâng Cấp Đồ Uống Không Giới Hạn', 'Nâng cấp', 189000],
      ['Quầy Sashimi & Sushi Trực Tiếp', 'Quầy nổi bật', 0],
      ['Quầy Bò Nướng Đá Muối Himalaya', 'Quầy nổi bật', 0],
      ['Quầy Hải Sản Tôm Ghẹ Hấp Sả', 'Quầy nổi bật', 0],
      ['Bàn VIP Sinh Nhật Trang Trí Sẵn', 'Dịch vụ bàn', 350000],
      ['Bánh Kem Sinh Nhật Mini 14cm', 'Tráng miệng', 260000],
      ['Bình Trà Đào Dành Cho Bàn', 'Đồ uống', 145000],
      ['Mocktail Hoàng Hôn Đảo Ngọc', 'Đồ uống', 95000],
    ],
  },
  {
    id: 'venue-rest-bep-que-viet', slug: 'bep-que-vietnamese', name: 'Bếp Quê Ẩm Thực Việt Nam', city: 'Đà Lạt',
    address: '33 Phù Đổng Thiên Vương', subtypeCode: 'RST_07', themeId: 'T13_VIETNAMESE_HERITAGE', primaryColor: '#8C3B2B', accentColor: '#D97706',
    priceRange: '140.000₫ – 290.000₫/khách', cuisine: 'Mâm cơm Việt 3 miền',
    descVi: 'Mâm cơm gia đình truyền thống với cá kho tộ, canh chua, rau luộc kho quẹt và không gian sân vườn ấm cúng.',
    descEn: 'Homestyle Vietnamese family meals served in warm courtyard dining with claypot classics.',
    dishes: [
      ['Mâm Cơm Gia Đình 4 Người', 'Set Menu', 560000],
      ['Cá Bông Lau Kho Tộ', 'Món mặn', 145000],
      ['Thịt Ba Chỉ Kho Trứng Cút', 'Món mặn', 115000],
      ['Canh Chua Cá Lóc Nam Bộ', 'Món canh', 135000],
      ['Rau Củ Luộc Kho Quẹt Tóp Mỡ', 'Món rau', 89000],
      ['Gà Ta Nướng Cơm Lam', 'Đặc sản', 285000],
      ['Bò Xào Thiên Lý Tỏi Non', 'Món xào', 149000],
      ['Trứng Chiên Thịt Bằm Hành Lá', 'Món mặn', 79000],
      ['Bánh Xèo Tôm Thịt Giòn', 'Khai vị', 95000],
      ['Gỏi Cuốn Tôm Thịt Tương Đen', 'Khai vị', 75000],
      ['Cơm Niêu Nóng (Thố)', 'Cơm', 45000],
      ['Lẩu Gà Lá É Bếp Quê', 'Lẩu', 320000],
    ],
  },
];

interface SpaSeedSpec {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string;
  subtypeCode: string;
  themeId: StorefrontThemeId;
  primaryColor: string;
  accentColor: string;
  descVi: string;
  therapists: { name: string; skills: string[] }[];
  services: [string, number, number, string][]; // name, price, durationMin, desc
}

const SPA_SPECS: SpaSeedSpec[] = [
  {
    id: 'venue-spa-an-nhien', slug: 'an-nhien-herbal-spa', name: 'An Nhiên Herbal Spa', city: 'Đà Lạt',
    address: '52 Nguyễn Đình Chiểu', subtypeCode: 'SPA_05', themeId: 'T16_WELLNESS_BEIGE', primaryColor: '#6B5B53', accentColor: '#648E85',
    descVi: 'Spa thảo mộc bản địa dùng tinh dầu sả chanh, gừng ấm và túi chườm thảo dược Đà Lạt.',
    therapists: [{ name: 'Chuyên viên Thảo Vy', skills: ['HERBAL', 'HOT_STONE', 'BODY'] }, { name: 'Chuyên viên Mỹ Linh', skills: ['FACIAL', 'FOOT', 'HERBAL'] }, { name: 'Chuyên viên Bảo Châu', skills: ['COUPLE', 'BODY'] }],
    services: [
      ['Massage Thảo Dược Đà Lạt 60p', 420000, 60, 'Ấn huyệt kết hợp túi chườm thảo mộc nóng'],
      ['Massage Đá Nóng Bazan 90p', 650000, 90, 'Giãn cơ sâu bằng đá núi lửa giữ nhiệt'],
      ['Gội Đầu Dưỡng Sinh 60p', 320000, 60, 'Đả thông kinh lạc vùng đầu, vai, gáy'],
      ['Tẩy Tế Bào Chết Cà Phê Arabica', 380000, 45, 'Hạt cà phê rang mịn cùng dầu dừa nguyên chất'],
      ['Ngâm Chân Thảo Dược & Massage Chân 60p', 290000, 60, 'Ngâm nước gừng muối hồng giảm mỏi chân'],
      ['Chăm Sóc Da Mặt Thảo Mộc 75p', 580000, 75, 'Làm sạch sâu, đắp mặt nạ yến mạch & sen'],
      ['Gói Trị Liệu Vai Gáy Chuyên Sâu 45p', 350000, 45, 'Tập trung giải phóng cơ căng thẳng'],
      ['Liệu Trình Cặp Đôi Rừng Thông 90p', 1290000, 90, 'Phòng đôi riêng, 2 chuyên viên phục vụ đồng thời'],
    ],
  },
  {
    id: 'venue-spa-serene-luxury', slug: 'serene-luxury-sanctuary', name: 'Serene Luxury Sanctuary Spa', city: 'Phú Quốc',
    address: 'Bãi Khem, An Thới', subtypeCode: 'SPA_02', themeId: 'T01_LUXURY_GOLD', primaryColor: '#1C1917', accentColor: '#B45309',
    descVi: 'Khu trị liệu 5 sao hướng biển với phòng xông hơi đá muối, bồn ngâm hoa tươi và tinh dầu cao cấp.',
    therapists: [{ name: 'Chuyên viên Ngọc Hà', skills: ['LUXURY', 'AROMA', 'COUPLE'] }, { name: 'Chuyên viên Minh Thư', skills: ['FACIAL', 'BODY'] }],
    services: [
      ['Royal Aroma Journey 90p', 1150000, 90, 'Tinh dầu hoa cam hữu cơ & massage Thụy Điển'],
      ['Trị Liệu Cặp Đôi Ocean Suite 120p', 2650000, 120, 'Xông hơi, ngâm bồn hoa và massage đôi 90p'],
      ['Tái Tạo Da Mặt Collagen Vàng 75p', 1290000, 75, 'Nâng cơ nhẹ và cấp ẩm tầng sâu'],
      ['Massage Tre Nóng Phục Hồi 90p', 1180000, 90, 'Ống tre ấm lăn dọc cột sống'],
      ['Tắm Thảo Dược & Tẩy Da Muối Biển 60p', 890000, 60, 'Làm sáng mịn da toàn thân'],
      ['Chăm Sóc Mắt & Giảm Quầng Thâm 45p', 620000, 45, 'Đá ngọc bích lạnh massage huyệt mắt'],
      ['Gói Nửa Ngày Wellness Escape 180p', 2950000, 180, 'Toàn thân + da mặt + trà chiều dưỡng nhan'],
      ['Massage Chân Phản Xạ Học 60p', 590000, 60, 'Kỹ thuật bấm huyệt lòng bàn chân'],
    ],
  },
  {
    id: 'venue-spa-koi-headspa', slug: 'koi-headspa-zen', name: 'Koi Head Spa & Scalp Therapy', city: 'Đà Nẵng',
    address: '12 Nguyễn Văn Linh', subtypeCode: 'SPA_06', themeId: 'T05_JAPANESE_ZEN', primaryColor: '#3E4C3E', accentColor: '#8C6239',
    descVi: 'Chuyên gội đầu dưỡng sinh kiểu Nhật, soi da đầu vi điểm và liệu trình thư giãn vai cổ gáy.',
    therapists: [{ name: 'Chuyên viên Quỳnh Anh', skills: ['HEAD_SPA', 'NECK'] }, { name: 'Chuyên viên Thanh Trúc', skills: ['HEAD_SPA', 'FACIAL'] }],
    services: [
      ['Soi Da Đầu & Gội Dưỡng Sinh Zen 60p', 360000, 60, 'Phân tích da đầu, ủ thảo mộc và xông sương'],
      ['Head Spa Hoàng Gia 90p', 560000, 90, 'Kết hợp massage cổ vai gáy & đắp mặt nạ'],
      ['Detox Da Đầu Bạc Hà Tràm Trà 50p', 310000, 50, 'Làm sạch sâu bã nhờn, giảm gàu ngứa'],
      ['Phục Hồi Tóc Hư Tổn Keratin 75p', 490000, 75, 'Hấp nano lạnh phục hồi bóng mượt'],
      ['Massage Tai & Đá Lạnh Thư Giãn 40p', 260000, 40, 'Giảm đau đầu và mất ngủ kéo dài'],
      ['Gói Mẹ & Con Thư Giãn 60p', 680000, 60, '2 giường liền kề không gian yên tĩnh'],
      ['Gội Dưỡng Sinh Nhanh Buổi Trưa 35p', 220000, 35, 'Tiện lợi cho dân văn phòng'],
      ['Combo Head Spa + Chăm Sóc Da Mặt 100p', 690000, 100, 'Thư giãn toàn diện đầu và gương mặt'],
    ],
  },
  {
    id: 'venue-spa-couple-haven', slug: 'twin-lotus-couple-spa', name: 'Twin Lotus Couple Spa', city: 'Nha Trang',
    address: '89 Nguyễn Thị Minh Khai', subtypeCode: 'SPA_03', themeId: 'T14_INDOCHINE', primaryColor: '#1B4332', accentColor: '#B68A4C',
    descVi: 'Thiết kế riêng cho cặp đôi với phòng kín đáo, kiểm tra đồng thời 2 chuyên viên và phòng trị liệu trống.',
    therapists: [{ name: 'Chuyên viên Hồng Nhung', skills: ['COUPLE', 'BODY', 'HOT_STONE'] }, { name: 'Chuyên viên Kim Oanh', skills: ['COUPLE', 'AROMA', 'FOOT'] }],
    services: [
      ['Gói Couple Harmony 90p', 1450000, 90, 'Massage tinh dầu song song cho 2 khách'],
      ['Gói Honeymoon Indulgence 120p', 2100000, 120, 'Xông hơi, tẩy da, bồn hoa và massage'],
      ['Massage Đá Nóng Cặp Đôi 90p', 1590000, 90, 'Giữ nhiệt đều dọc cơ thể'],
      ['Massage Thái Cổ Truyền 60p', 490000, 60, 'Kéo giãn cơ khớp linh hoạt không dùng dầu'],
      ['Chăm Sóc Da Mặt Sáng Mịn 60p', 540000, 60, 'Chiết xuất hoa sen & vitamin C'],
      ['Massage Bàn Chân Cặp Đôi 60p', 620000, 60, 'Ghế ngả đôi thư giãn kèm trà ấm'],
      ['Gói Đắp Bùn Khoáng Ấm 75p', 790000, 75, 'Khoáng chất tự nhiên giúp da mềm mượt'],
      ['Massage Bà Bầu Dịu Nhẹ 60p', 580000, 60, 'Kỹ thuật chuyên biệt an toàn, tinh dầu nhẹ'],
    ],
  },
  {
    id: 'venue-spa-moc-foot', slug: 'moc-foot-reflexology', name: 'Mộc Foot & Body Massage', city: 'Hội An',
    address: '45 Hai Bà Trưng', subtypeCode: 'SPA_04', themeId: 'T13_VIETNAMESE_HERITAGE', primaryColor: '#8C3B2B', accentColor: '#D97706',
    descVi: 'Điểm dừng chân lý tưởng sau khi dạo phố cổ với massage chân bấm huyệt, ngâm thảo mộc và trị liệu lưng cổ.',
    therapists: [{ name: 'Chuyên viên Thu Thủy', skills: ['FOOT', 'BODY'] }, { name: 'Chuyên viên Văn Hùng', skills: ['FOOT', 'DEEP_TISSUE'] }],
    services: [
      ['Massage Chân Bấm Huyệt 45p', 240000, 45, 'Ngâm nước lá sả gừng và bấm huyệt'],
      ['Massage Chân Chuyên Sâu 60p', 320000, 60, 'Bao gồm chườm túi nóng cổ vai'],
      ['Massage Body Tinh Dầu Sả Chanh 60p', 390000, 60, 'Đuổi mệt mỏi sau ngày dài tham quan'],
      ['Massage Mô Sâu (Deep Tissue) 75p', 520000, 75, 'Phù hợp người vận động nhiều hoặc đạp xe'],
      ['Trị Liệu Cổ Vai Gáy 30p', 195000, 30, 'Nhanh gọn, hiệu quả rõ rệt'],
      ['Tẩy Tế Bào Chết Gót Chân 30p', 210000, 30, 'Ủ mềm bằng mật ong và đường nâu'],
      ['Combo Chân 60p + Đầu Vai 30p', 460000, 90, 'Liệu trình được khách phố cổ yêu thích nhất'],
      ['Chườm Thảo Dược Lưng 45p', 295000, 45, 'Giảm đau nhức vùng thắt lưng'],
    ],
  },
];

interface WorkshopSeedSpec {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string;
  subtypeCode: string;
  themeId: StorefrontThemeId;
  primaryColor: string;
  accentColor: string;
  artisan: string;
  descVi: string;
  mediaCat: MediaCategory;
  classes: [string, number, number, string][]; // title, price, capacity, materials
}

const WORKSHOP_SPECS: WorkshopSeedSpec[] = [
  {
    id: 'venue-ws-dat-pottery', slug: 'dat-nung-pottery-studio', name: 'Đất Nung Pottery Studio', city: 'Đà Lạt',
    address: '19 Triệu Việt Vương', subtypeCode: 'CRF_01', themeId: 'T23_ARTISAN_CRAFT', primaryColor: '#7C4A2D', accentColor: '#0F766E',
    artisan: 'Nghệ nhân Lê Quang Dũng', mediaCat: 'POTTERY',
    descVi: 'Lớp nặn gốm bàn xoay & nặn tay trong khu vườn thông yên tĩnh, mang về 1–2 sản phẩm sau khi tráng men nung.',
    classes: [
      ['Nặn Gốm Bàn Xoay Cơ Bản (Cốc & Chén)', 420000, 10, 'Đất sét, men màu, công nung'],
      ['Làm Bình Hoa Thủ Công Dạng Cuộn', 480000, 8, 'Đất nung cao lửa, dụng cụ tạo hình'],
      ['Vẽ Men Màu Lên Phôi Gốm Sẵn', 350000, 12, 'Phôi ly gốm, bộ màu men an toàn'],
      ['Lớp Gốm Gia Đình Cuối Tuần', 790000, 6, 'Nguyên liệu cho 2 người lớn + 1 bé'],
    ],
  },
  {
    id: 'venue-ws-den-long-hoian', slug: 'sac-hoa-lantern-workshop', name: 'Sắc Hoa Lantern Workshop', city: 'Hội An',
    address: '112 Trần Phú', subtypeCode: 'CRF_04', themeId: 'T13_VIETNAMESE_HERITAGE', primaryColor: '#8C3B2B', accentColor: '#D97706',
    artisan: 'Nghệ nhân Nguyễn Thị Hoa', mediaCat: 'LANTERN',
    descVi: 'Tự tay chọn khung tre, bọc vải lụa và hoàn thiện chiếc đèn lồng truyền thống có thể gập gọn mang lên máy bay.',
    classes: [
      ['Làm Đèn Lồng Vải Lụa Cơ Bản (2 giờ)', 290000, 14, 'Khung tre, lụa tơ nhân tạo, tua rua'],
      ['Đèn Lồng Hoa Sen Gấp Gọn', 360000, 10, 'Khung tre uốn sẵn, vải lụa 2 màu'],
      ['Lớp Nhanh Bọc Lụa Cho Trẻ Em (1 giờ)', 220000, 12, 'Khung mini an toàn, keo dán gốc nước'],
      ['Workshop Đèn Lồng Riêng Cho Nhóm 4+', 1100000, 8, 'Trọn bộ nguyên liệu + chụp ảnh kỷ niệm'],
    ],
  },
  {
    id: 'venue-ws-bep-hoian-cooking', slug: 'bep-co-cooking-class', name: 'Bếp Cô Ba Cooking Class', city: 'Hội An',
    address: 'Thôn Thanh Hà, Cẩm Thanh', subtypeCode: 'WSP_04', themeId: 'T15_ORGANIC_FARM', primaryColor: '#3F6212', accentColor: '#B45309',
    artisan: 'Đầu bếp Phan Thị Ba', mediaCat: 'COOKING',
    descVi: 'Đi chợ quê cùng đầu bếp, học nấu 4 món Việt chuẩn vị và thưởng thức bữa ăn do chính tay bạn hoàn thành.',
    classes: [
      ['Đi Chợ Quê & Nấu 4 Món Việt (Buổi Sáng)', 690000, 12, 'Nguyên liệu tươi, sách công thức in'],
      ['Lớp Nấu Ăn Chay Thuần Thực Vật', 590000, 10, 'Rau hữu cơ vườn, gia vị thảo mộc'],
      ['Học Làm Bánh Xèo & Gỏi Cuốn Chuyên Đề', 450000, 12, 'Bột gạo xay tươi, nước chấm bí truyền'],
      ['Lớp Nấu Ăn Riêng Cho Cặp Đôi', 1650000, 4, 'Bếp riêng, menu tự chọn 5 món'],
    ],
  },
  {
    id: 'venue-ws-mui-huong-candle', slug: 'scent-craft-candle-studio', name: 'Scent Craft Candle & Perfume', city: 'TP.HCM',
    address: '27 Xuân Thủy, Thủ Đức', subtypeCode: 'WSP_06', themeId: 'T06_KOREAN_PASTEL', primaryColor: '#B85D6E', accentColor: '#D98B96',
    artisan: 'Chuyên gia mùi hương Khánh An', mediaCat: 'WORKSHOP',
    descVi: 'Khám phá tầng hương đầu–giữa–cuối, tự tay đổ nến sáp đậu nành và pha chai nước hoa 30ml mang dấu ấn riêng.',
    classes: [
      ['Đổ Nến Thơm Sáp Đậu Nành 200g', 390000, 10, 'Sáp thiên nhiên, tinh dầu, cốc gốm'],
      ['Pha Chế Nước Hoa Cá Nhân Hóa 30ml', 680000, 8, '18 nốt hương nền, chai thủy tinh khắc tên'],
      ['Làm Sáp Thơm Treo Tủ & Tinh Dầu', 320000, 12, 'Hoa khô trang trí, sáp ong hữu cơ'],
      ['Buổi Sáng Couple Scent Pairing', 1180000, 6, '2 nến thơm + 2 thẻ hương thiết kế'],
    ],
  },
  {
    id: 'venue-ws-roast-cupping', slug: 'highland-roast-academy', name: 'Highland Roast & Cupping Lab', city: 'Đà Lạt',
    address: '78 Pasteur, Phường 4', subtypeCode: 'WSP_02', themeId: 'T10_VINTAGE_COFFEE', primaryColor: '#6F3B1F', accentColor: '#C26D27',
    artisan: 'Roaster Trần Gia Huy', mediaCat: 'COFFEE_ROAST',
    descVi: 'Lớp thực hành rang cà phê trên máy rang mẫu, cupping nếm thử 6 lô hạt vùng cao và hiểu rõ biểu đồ nhiệt.',
    classes: [
      ['Thực Hành Rang Cà Phê Thủ Công', 550000, 6, '500g nhân xanh mang về sau khi rang'],
      ['Phiên Cupping Thử Nếm 6 Lô Hạt Việt', 290000, 10, 'Phiếu đánh giá hương vị chuẩn SCA'],
      ['Khóa Pha Pour-over & Espresso Cơ Bản', 620000, 6, 'Sử dụng máy pha chuyên nghiệp & hạt'],
      ['Workshop Pha Phin Đậm Vị Cho Quán Nhỏ', 490000, 8, 'Công thức ủ nở và tỷ lệ nước chuẩn'],
    ],
  },
];

interface SportsSeedSpec {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string;
  subtypeCode: string;
  themeId: StorefrontThemeId;
  primaryColor: string;
  accentColor: string;
  mediaCat: MediaCategory;
  descVi: string;
  courts: [string, number, number][]; // name, offPeakRate, peakRate
}

const SPORTS_SPECS: SportsSeedSpec[] = [
  {
    id: 'venue-spt-dalat-pickleball', slug: 'pine-pickleball-club', name: 'Pine Pickleball Club', city: 'Đà Lạt',
    address: '44 Lữ Gia, Phường 9', subtypeCode: 'SPT_01', themeId: 'T17_SPORT_DYNAMIC', primaryColor: '#0284C7', accentColor: '#F97316',
    mediaCat: 'PICKLEBALL', descVi: 'Cụm 4 sân Pickleball có mái che chống nắng mưa, mặt sơn acrylic chuẩn thi đấu, cho thuê vợt & bóng.',
    courts: [['Sân Pickleball A1 (Mái che)', 160000, 220000], ['Sân Pickleball A2 (Mái che)', 160000, 220000], ['Sân Pickleball A3 (Ngoài trời)', 130000, 180000], ['Sân Pickleball A4 (VIP)', 190000, 260000]],
  },
  {
    id: 'venue-spt-danang-tennis', slug: 'river-tennis-arena', name: 'River Tennis Arena', city: 'Đà Nẵng',
    address: '15 Tôn Đức Thắng', subtypeCode: 'SPT_02', themeId: 'T17_SPORT_DYNAMIC', primaryColor: '#15803D', accentColor: '#F97316',
    mediaCat: 'TENNIS', descVi: '3 sân cứng đèn LED chống chói ban đêm, khu gửi đồ có vòi sen nóng lạnh và HLV kèm theo giờ.',
    courts: [['Sân Tennis số 1 (Đèn LED)', 240000, 320000], ['Sân Tennis số 2 (Đèn LED)', 240000, 320000], ['Sân Tennis số 3 (Có khán đài)', 280000, 360000]],
  },
  {
    id: 'venue-spt-hanoi-badminton', slug: 'aero-badminton-hall', name: 'Aero Badminton Hall', city: 'Hà Nội',
    address: '210 Lê Trọng Tấn', subtypeCode: 'SPT_03', themeId: 'T12_MODERN_URBAN', primaryColor: '#1D4ED8', accentColor: '#0F172A',
    mediaCat: 'BADMINTON', descVi: 'Nhà thi đấu cầu lông thảm PVC tiêu chuẩn 4 sân kín gió, trần cao 11m, có dịch vụ căng cước lấy nhanh.',
    courts: [['Thảm Cầu lông B1', 110000, 160000], ['Thảm Cầu lông B2', 110000, 160000], ['Thảm Cầu lông B3', 110000, 160000], ['Thảm Cầu lông B4', 110000, 160000]],
  },
  {
    id: 'venue-spt-pq-golf', slug: 'emerald-golf-range', name: 'Emerald Golf & Driving Range', city: 'Phú Quốc',
    address: 'Cửa Cạn, Phú Quốc', subtypeCode: 'SPT_05', themeId: 'T01_LUXURY_GOLD', primaryColor: '#143D2B', accentColor: '#B45309',
    mediaCat: 'GOLF', descVi: 'Khu tập đánh golf 3 bay có mái che, đặt tee time linh hoạt và cho thuê bộ gậy tiêu chuẩn.',
    courts: [['Bay Tập Golf VIP 1', 250000, 350000], ['Bay Tập Golf VIP 2', 250000, 350000], ['Putting Green Riêng (1 giờ)', 180000, 240000]],
  },
  {
    id: 'venue-spt-sg-football', slug: 'night-kick-arena', name: 'Night Kick Football Pitch', city: 'TP.HCM',
    address: '305 Điện Biên Phủ, Bình Thạnh', subtypeCode: 'SPT_04', themeId: 'T20_ADVENTURE_OUTDOOR', primaryColor: '#365314', accentColor: '#EA580C',
    mediaCat: 'SPORTS', descVi: 'Cụm sân bóng đá cỏ nhân tạo 5 người và 7 người, đèn sáng rõ buổi tối, có đặt nước uống cho đội.',
    courts: [['Sân 5 Người C1', 290000, 420000], ['Sân 5 Người C2', 290000, 420000], ['Sân 7 Người C3', 450000, 680000]],
  },
];

function makePartner(id: string, slug: string, name: string, city: string, address: string, category: MarketplacePartner['categories'][0], businessType: MarketplacePartner['businessType'], coverImage: string, nowIso: string): MarketplacePartner {
  return {
    id, slug, name, businessType, categories: [category],
    ownerName: `Vận hành ${name}`, email: `demo@${slug}.ntrippro.vn`, phone: '0900 131 000',
    destinationId: city.includes('Đà Lạt') ? 'dest-2' : city.includes('Nha Trang') ? 'dest-5' : city.includes('Hội An') ? 'dest-4' : city.includes('Phú Quốc') ? 'dest-1' : 'dest-3',
    city, address, latitude: 11.94 + Math.random() * 0.02, longitude: 108.43 + Math.random() * 0.02,
    approvalStatus: 'APPROVED', active: true, verified: false, acceptsMarketplaceOrders: true,
    autoConfirmEligible: true, rating: null, reviewCount: 0, responseTimeMinutes: 8,
    fulfillmentRate: 0.98, cancellationRate: 0.01, recentAssignmentsCount: 0,
    maxConcurrentCapacity: 40, activeAssignmentsCount: 0,
    description: `${name} — đối tác minh họa trên NTrip Pro v1.3.1.`, coverImage, createdAt: nowIso,
  };
}

export function applyV131Migration(db: DemoDatabase, requestedMode?: 'LIGHT' | 'STANDARD' | 'FULL'): DemoDatabase {
  const mkt = db.marketplace;
  if (!mkt || !mkt.v13) return db;
  const currentV13 = mkt.v13;
  const targetMode = requestedMode ?? currentV13.datasetMode ?? 'STANDARD';

  if (currentV13.migrationVersion === V131_MIGRATION_VERSION && !requestedMode) {
    return db;
  }

  const nowIso = new Date().toISOString();
  const today = todayIso();
  const orgId = db.organizations[0]?.id ?? 'org-1';
  const companyId = db.companies[0]?.id ?? 'co-1';
  const branchId = db.properties[0]?.id ?? 'br-1';

  const existingVenueIds = new Set(currentV13.venues.map((v) => v.id));
  const existingUnitIds = new Set(currentV13.serviceUnits.map((u) => u.id));
  const existingProductIds = new Set(currentV13.products.map((p) => p.id));
  const existingResourceIds = new Set(currentV13.sharedResources.map((r) => r.id));
  const existingTableIds = new Set(currentV13.restaurantTables.map((t) => t.id));
  const existingSessionIds = new Set(currentV13.workshopSessions.map((w) => w.id));
  const existingPartnerIds = new Set(mkt.partners.map((p) => p.id));

  // Upgrade existing v1.3 venues/products with category-specific media + slug + taxonomy metadata (non-destructive)
  const patchedVenues: Venue[] = currentV13.venues.map((v) => {
    const units = currentV13.serviceUnits.filter((u) => u.venueId === v.id && u.active);
    const firstUnit = units[0];
    const mediaCat = firstUnit ? mapUnitTypeToMediaCategory(firstUnit.unitType) : 'COFFEE';
    const isLegacyHotelImg = v.coverImage.includes('ntrip_hotel_central') || v.coverImage.includes('ntrip_resort_ocean');
    return {
      ...v,
      coverImage: v.slug === 'roar-farm' ? getCategoryMediaUrl('COFFEE', v.id, v.name) : isLegacyHotelImg ? v.coverImage : getCategoryMediaUrl(mediaCat, v.id, v.name),
      isMultiService: units.length >= 2,
      industryGroupId: v.industryGroupId ?? (firstUnit?.unitType === 'COFFEE' ? 'IG02_COFFEE' : firstUnit?.unitType === 'RESTAURANT' ? 'IG03_RESTAURANT' : firstUnit?.unitType === 'SPA' ? 'IG05_SPA' : 'IG01_ACCOMMODATION'),
      amenities: v.amenities ?? ['Wi-Fi miễn phí', 'Thanh toán QR', 'Chỗ đậu xe'],
    };
  });

  const patchedUnits: ServiceUnit[] = currentV13.serviceUnits.map((u) => ({
    ...u,
    imageUrl: u.imageUrl.includes('ntrip_') && !['STAY', 'TOUR', 'MOTORBIKE', 'CAR'].includes(u.unitType)
      ? getCategoryMediaUrl(mapUnitTypeToMediaCategory(u.unitType), u.id, u.name)
      : u.imageUrl,
  }));

  const patchedProducts: ProductMaster[] = currentV13.products.map((p) => {
    const mediaCat = mapProductTypeToMediaCategory(p.productType, p.name);
    const needsArt = p.imageUrl.includes('ntrip_hotel_central') || p.imageUrl.includes('ntrip_resort_ocean') || p.imageUrl.includes('ntrip_ride_dalat');
    return {
      ...p,
      slug: p.slug ?? slugifyItem(p.name),
      imageUrl: needsArt ? getCategoryMediaUrl(mediaCat, p.id, p.name) : p.imageUrl,
    };
  });

  const newPartners: MarketplacePartner[] = [];
  const newVenues: Venue[] = [];
  const newUnits: ServiceUnit[] = [];
  const newProducts: ProductMaster[] = [];
  const newResources: SharedResource[] = [];
  const newTables: RestaurantTable[] = [];
  const newSessions: WorkshopSessionRecord[] = [];

  const pushCoffee = (spec: CoffeeSeedSpec) => {
    if (existingVenueIds.has(spec.id)) return;
    const partnerId = `pt-${spec.id}`;
    const cover = getCategoryMediaUrl('COFFEE', spec.id, spec.name);
    if (!existingPartnerIds.has(partnerId)) {
      newPartners.push(makePartner(partnerId, spec.slug, spec.name, spec.city, spec.address, 'COFFEE', 'P13_COFFEE', cover, nowIso));
    }
    const unitId = `su-${spec.id}-coffee`;
    newVenues.push({
      id: spec.id, organizationId: orgId, companyId, brandId: `brand-${spec.slug}`, branchId, partnerId,
      slug: spec.slug, name: spec.name, localizedName: loc(spec.name, spec.name),
      description: spec.descVi, localizedDescription: loc(spec.descVi, spec.descEn),
      destinationId: cityToDest(spec.city), city: spec.city, address: spec.address,
      latitude: 11.94, longitude: 108.43, phone: '0900 131 100', email: `hello@${spec.slug}.demo`,
      coverImage: cover, gallery: [cover, getCategoryMediaUrl('COFFEE_DRINK', `${spec.id}-g2`, 'Espresso Bar'), getCategoryMediaUrl('COFFEE_ROAST', `${spec.id}-g3`, 'Roast Craft')],
      themeId: spec.themeId, primaryColor: spec.primaryColor, accentColor: spec.accentColor,
      operatingSchedule: sched(spec.open, spec.close), isDemoConcept: true, published: true,
      rating: null, reviewCount: 0, tags: spec.tags,
      industryGroupId: 'IG02_COFFEE', subtypeCode: spec.subtypeCode, isMultiService: false, priceRangeLabel: spec.priceRange,
      amenities: ['Wi-Fi miễn phí', 'Thanh toán QR', 'Mang đi / Hẹn giờ'],
      blocks: createDefaultStorefrontBlocks(), version: 1, updatedAt: nowIso,
    });
    if (!existingUnitIds.has(unitId)) {
      newUnits.push({
        id: unitId, venueId: spec.id, partnerId, code: 'UNIT01', slug: 'coffee', unitType: 'COFFEE', category: 'COFFEE',
        name: spec.name, localizedName: loc(spec.name, spec.name), description: spec.descVi, imageUrl: cover,
        operatorType: 'VENUE_OWNER', bookingMethods: ['BM07_QUANTITY_BASED', 'BM05_TABLE_BASED'],
        operatingSchedule: sched(spec.open, spec.close), revenueCenterId: `rc-${spec.id}`, costCenterId: `cc-${spec.id}`,
        qrCodeToken: `QR-${spec.slug.toUpperCase()}`, active: true, acceptingBookings: true,
        cancellationPolicy: 'Miễn phí hủy trước khi quầy bắt đầu pha chế.', staffIds: [], sharedResourceIds: [],
        targetMonthlyRevenueVnd: 180000000, allocatedExpenseBudgetVnd: 95000000,
      });
    }
    spec.menuItems.forEach(([name, section, price, desc, note], idx) => {
      const pId = `prod-${spec.id}-${idx + 1}`;
      if (existingProductIds.has(pId)) return;
      const isRetail = section === 'Packaged Coffee' || section === 'Coffee Equipment';
      const isFood = section === 'Breakfast' || section === 'Desserts';
      const mediaCat: MediaCategory = isRetail ? 'COFFEE_ROAST' : isFood ? 'BAKERY' : 'COFFEE_DRINK';
      newProducts.push({
        id: pId, sku: `${spec.subtypeCode}-${String(idx + 1).padStart(2, '0')}`, slug: slugifyItem(name),
        venueId: spec.id, serviceUnitId: unitId, menuSection: section, category: 'COFFEE',
        name, localizedName: loc(name, name), description: desc,
        productType: isRetail ? 'RETAIL' : isFood ? 'FOOD' : 'DRINK',
        unit: isRetail ? 'gói' : isFood ? 'phần' : 'ly',
        imageUrl: getCategoryMediaUrl(mediaCat, pId, name),
        costPriceVnd: Math.round(price * 0.36), retailPriceVnd: price, taxPercent: 8,
        trackInventory: isRetail, stockQty: isRetail ? 25 : undefined,
        prepMinutes: isRetail ? 3 : 6, minOrder: 1, maxOrder: 20,
        kitchenStation: isFood ? 'BAKERY' : 'COFFEE_BAR',
        bookingMethods: ['BM07_QUANTITY_BASED'],
        optionGroupIds: isRetail || isFood ? [] : ['og-coffee-size', 'og-coffee-temp', 'og-coffee-sweet', 'og-coffee-ice', 'og-coffee-milk'],
        availableChannels: ['STOREFRONT', 'MARKETPLACE', 'TABLE_QR'],
        isFeatured: idx < 3, soldOut: false, active: true, savedFavoriteCount: 0,
        attributes: note ? { originOrNote: note, subtype: spec.subtypeCode } : { subtype: spec.subtypeCode },
      });
    });
  };

  const pushRestaurant = (spec: RestaurantSeedSpec) => {
    if (existingVenueIds.has(spec.id)) return;
    const partnerId = `pt-${spec.id}`;
    const cover = getCategoryMediaUrl('RESTAURANT', spec.id, spec.name);
    if (!existingPartnerIds.has(partnerId)) {
      newPartners.push(makePartner(partnerId, spec.slug, spec.name, spec.city, spec.address, 'RESTAURANT', 'P12_RESTAURANT', cover, nowIso));
    }
    const unitId = `su-${spec.id}-dining`;
    newVenues.push({
      id: spec.id, organizationId: orgId, companyId, brandId: `brand-${spec.slug}`, branchId, partnerId,
      slug: spec.slug, name: spec.name, localizedName: loc(spec.name, spec.name),
      description: spec.descVi, localizedDescription: loc(spec.descVi, spec.descEn),
      destinationId: cityToDest(spec.city), city: spec.city, address: spec.address,
      latitude: 11.95, longitude: 108.44, phone: '0900 131 200', email: `booking@${spec.slug}.demo`,
      coverImage: cover, gallery: [cover, getCategoryMediaUrl('FOOD_DISH', `${spec.id}-g2`, spec.cuisine)],
      themeId: spec.themeId, primaryColor: spec.primaryColor, accentColor: spec.accentColor,
      operatingSchedule: sched('10:00', '22:30'), isDemoConcept: true, published: true,
      rating: null, reviewCount: 0, tags: [spec.cuisine, 'Table booking', 'Pre-order', 'Family friendly'],
      industryGroupId: 'IG03_RESTAURANT', subtypeCode: spec.subtypeCode, isMultiService: false, priceRangeLabel: spec.priceRange,
      amenities: ['Phòng riêng', 'Gọi món trước', 'Chỗ đậu xe'],
      blocks: createDefaultStorefrontBlocks(), version: 1, updatedAt: nowIso,
    });
    if (!existingUnitIds.has(unitId)) {
      newUnits.push({
        id: unitId, venueId: spec.id, partnerId, code: 'UNIT01', slug: 'restaurant', unitType: 'RESTAURANT', category: 'RESTAURANT',
        name: spec.name, localizedName: loc(spec.name, spec.name), description: spec.descVi, imageUrl: cover,
        operatorType: 'VENUE_OWNER', bookingMethods: ['BM05_TABLE_BASED', 'BM07_QUANTITY_BASED'],
        operatingSchedule: sched('10:00', '22:30'), revenueCenterId: `rc-${spec.id}`, costCenterId: `cc-${spec.id}`,
        qrCodeToken: `QR-${spec.slug.toUpperCase()}`, active: true, acceptingBookings: true,
        cancellationPolicy: 'Giữ bàn tối đa 15 phút sau giờ hẹn.', staffIds: [], sharedResourceIds: [],
        targetMonthlyRevenueVnd: 450000000, allocatedExpenseBudgetVnd: 260000000,
      });
    }
    const dishes = buildRestaurantDishes(spec.dishes, spec.name);
    dishes.forEach(([name, section, price], idx) => {
      const pId = `prod-${spec.id}-${idx + 1}`;
      if (existingProductIds.has(pId)) return;
      const mediaCat = mapProductTypeToMediaCategory('FOOD', name);
      newProducts.push({
        id: pId, sku: `${spec.subtypeCode}-${String(idx + 1).padStart(2, '0')}`, slug: slugifyItem(name),
        venueId: spec.id, serviceUnitId: unitId, menuSection: section, category: 'RESTAURANT',
        name, localizedName: loc(name, name), description: `${section} — ${spec.cuisine}.`,
        productType: 'FOOD', unit: 'phần', imageUrl: getCategoryMediaUrl(mediaCat, pId, name),
        costPriceVnd: Math.round(price * 0.42), retailPriceVnd: price > 0 ? price : 15000, taxPercent: 8,
        trackInventory: false, prepMinutes: 15, minOrder: 1, maxOrder: 30,
        kitchenStation: 'HOT_KITCHEN', bookingMethods: ['BM05_TABLE_BASED', 'BM07_QUANTITY_BASED'],
        optionGroupIds: [], availableChannels: ['STOREFRONT', 'MARKETPLACE', 'TABLE_QR'],
        isFeatured: idx < 4, soldOut: false, active: true, savedFavoriteCount: 0,
        attributes: { cuisine: spec.cuisine, spiceLevel: idx % 3 === 0 ? 'Vừa' : 'Không cay' },
      });
    });
    (['T01', 'T02', 'T03', 'T04', 'T05', 'V01'] as const).forEach((num, idx) => {
      const tbId = `tb-${spec.id}-${num}`;
      if (existingTableIds.has(tbId)) return;
      newTables.push({
        id: tbId, venueId: spec.id, serviceUnitId: unitId, tableNumber: num,
        area: idx === 5 ? 'PRIVATE_ROOM' : idx % 2 === 0 ? 'WINDOW' : idx === 3 ? 'OUTDOOR' : 'INDOOR',
        floor: 'Tầng 1', minGuests: 1, maxGuests: idx === 5 ? 10 : idx >= 3 ? 6 : 4,
        status: idx === 2 ? 'RESERVED' : 'AVAILABLE',
        joinableWithIds: [], bookingDepositVnd: idx === 5 ? 300000 : 0,
        minimumSpendVnd: idx === 5 ? 1500000 : 0, turnaroundMinutes: 15,
      });
    });
  };

  const pushSpa = (spec: SpaSeedSpec) => {
    if (existingVenueIds.has(spec.id)) return;
    const partnerId = `pt-${spec.id}`;
    const cover = getCategoryMediaUrl('SPA', spec.id, spec.name);
    if (!existingPartnerIds.has(partnerId)) {
      newPartners.push(makePartner(partnerId, spec.slug, spec.name, spec.city, spec.address, 'SPA', 'P15_SPA_WELLNESS', cover, nowIso));
    }
    const unitId = `su-${spec.id}-spa`;
    const staffIds: string[] = [];
    const roomResId = `res-${spec.id}-room-1`;
    if (!existingResourceIds.has(roomResId)) {
      newResources.push({
        id: roomResId, venueId: spec.id, name: `Phòng trị liệu 01 (${spec.name})`, type: 'TREATMENT_ROOM',
        exclusive: true, capacity: 2, serviceUnitIds: [unitId], skills: ['SPA'], cleanupMinutes: 15, prepMinutes: 10,
        status: 'AVAILABLE', operatingSchedule: sched('09:00', '21:30'), active: true,
      });
    }
    spec.therapists.forEach((th, idx) => {
      const rId = `res-${spec.id}-staff-${idx + 1}`;
      staffIds.push(rId);
      if (existingResourceIds.has(rId)) return;
      newResources.push({
        id: rId, venueId: spec.id, name: th.name, type: 'STAFF',
        exclusive: true, capacity: 1, serviceUnitIds: [unitId], skills: th.skills,
        cleanupMinutes: 15, prepMinutes: 10, status: 'AVAILABLE',
        operatingSchedule: sched('09:00', '21:30'), active: true,
      });
    });
    newVenues.push({
      id: spec.id, organizationId: orgId, companyId, brandId: `brand-${spec.slug}`, branchId, partnerId,
      slug: spec.slug, name: spec.name, localizedName: loc(spec.name, spec.name),
      description: spec.descVi, localizedDescription: loc(spec.descVi, spec.descVi),
      destinationId: cityToDest(spec.city), city: spec.city, address: spec.address,
      latitude: 11.94, longitude: 108.45, phone: '0900 131 300', email: `spa@${spec.slug}.demo`,
      coverImage: cover, gallery: [cover, getCategoryMediaUrl('YOGA', `${spec.id}-g2`, 'Wellness Room')],
      themeId: spec.themeId, primaryColor: spec.primaryColor, accentColor: spec.accentColor,
      operatingSchedule: sched('09:00', '21:30'), isDemoConcept: true, published: true,
      rating: null, reviewCount: 0, tags: ['Spa', 'Wellness', 'Appointment', 'Qualified staff'],
      industryGroupId: 'IG05_SPA', subtypeCode: spec.subtypeCode, isMultiService: false,
      priceRangeLabel: '220.000₫ – 2.650.000₫', amenities: ['Phòng riêng', 'Trà thảo mộc', 'Giữ lịch tạm 10p'],
      blocks: createDefaultStorefrontBlocks(), version: 1, updatedAt: nowIso,
    });
    if (!existingUnitIds.has(unitId)) {
      newUnits.push({
        id: unitId, venueId: spec.id, partnerId, code: 'UNIT01', slug: 'spa', unitType: 'SPA', category: 'SPA',
        name: spec.name, localizedName: loc(spec.name, spec.name), description: spec.descVi, imageUrl: cover,
        operatorType: 'VENUE_OWNER', bookingMethods: ['BM09_APPOINTMENT_BASED'],
        operatingSchedule: sched('09:00', '21:30'), revenueCenterId: `rc-${spec.id}`, costCenterId: `cc-${spec.id}`,
        qrCodeToken: `QR-${spec.slug.toUpperCase()}`, active: true, acceptingBookings: true,
        cancellationPolicy: 'Miễn phí đổi/hủy trước giờ hẹn 2 tiếng.', staffIds, sharedResourceIds: [roomResId, ...staffIds],
        targetMonthlyRevenueVnd: 220000000, allocatedExpenseBudgetVnd: 115000000,
      });
    }
    spec.services.forEach(([name, price, duration, desc], idx) => {
      const pId = `prod-${spec.id}-${idx + 1}`;
      if (existingProductIds.has(pId)) return;
      newProducts.push({
        id: pId, sku: `${spec.subtypeCode}-${String(idx + 1).padStart(2, '0')}`, slug: slugifyItem(name),
        venueId: spec.id, serviceUnitId: unitId, menuSection: duration >= 90 ? 'Signature Rituals' : 'Liệu trình tiêu chuẩn',
        category: 'SPA', name, localizedName: loc(name, name), description: desc,
        productType: 'SPA_SERVICE', unit: 'suất', imageUrl: getCategoryMediaUrl('SPA', pId, name),
        costPriceVnd: Math.round(price * 0.35), retailPriceVnd: price, taxPercent: 8,
        trackInventory: false, prepMinutes: 10, cleanupMinutes: 15, durationMinutes: duration,
        minOrder: 1, maxOrder: 4, bookingMethods: ['BM09_APPOINTMENT_BASED'], optionGroupIds: [],
        requiredResourceType: 'STAFF', requiresCoupleResources: name.toLowerCase().includes('đôi') || name.toLowerCase().includes('couple'),
        availableChannels: ['STOREFRONT', 'MARKETPLACE'], isFeatured: idx < 3, soldOut: false, active: true, savedFavoriteCount: 0,
        attributes: { durationMinutes: duration, includedTea: true },
      });
    });
  };

  const pushWorkshop = (spec: WorkshopSeedSpec) => {
    if (existingVenueIds.has(spec.id)) return;
    const partnerId = `pt-${spec.id}`;
    const cover = getCategoryMediaUrl(spec.mediaCat, spec.id, spec.name);
    if (!existingPartnerIds.has(partnerId)) {
      newPartners.push(makePartner(partnerId, spec.slug, spec.name, spec.city, spec.address, 'EXPERIENCE', 'P14_EXPERIENCE', cover, nowIso));
    }
    const unitId = `su-${spec.id}-ws`;
    const clsResId = `res-${spec.id}-room`;
    if (!existingResourceIds.has(clsResId)) {
      newResources.push({
        id: clsResId, venueId: spec.id, name: `Phòng Workshop (${spec.name})`, type: 'CLASSROOM',
        exclusive: true, capacity: 14, serviceUnitIds: [unitId], skills: ['WORKSHOP'], cleanupMinutes: 15, prepMinutes: 10,
        status: 'AVAILABLE', operatingSchedule: sched('08:30', '20:30'), active: true,
      });
    }
    newVenues.push({
      id: spec.id, organizationId: orgId, companyId, brandId: `brand-${spec.slug}`, branchId, partnerId,
      slug: spec.slug, name: spec.name, localizedName: loc(spec.name, spec.name),
      description: spec.descVi, localizedDescription: loc(spec.descVi, spec.descVi),
      destinationId: cityToDest(spec.city), city: spec.city, address: spec.address,
      latitude: 15.88, longitude: 108.33, phone: '0900 131 400', email: `class@${spec.slug}.demo`,
      coverImage: cover, gallery: [cover, getCategoryMediaUrl('WORKSHOP', `${spec.id}-g2`, spec.artisan)],
      themeId: spec.themeId, primaryColor: spec.primaryColor, accentColor: spec.accentColor,
      operatingSchedule: sched('08:30', '20:30'), isDemoConcept: true, published: true,
      rating: null, reviewCount: 0, tags: ['Workshop', 'Artisan', 'Take home', 'Materials included'],
      industryGroupId: 'IG12_WORKSHOPS', subtypeCode: spec.subtypeCode, isMultiService: false,
      priceRangeLabel: '220.000₫ – 1.650.000₫', amenities: ['Đủ nguyên liệu', 'Mang thành phẩm về', 'Tiếng Việt / Anh'],
      blocks: createDefaultStorefrontBlocks(), version: 1, updatedAt: nowIso,
    });
    if (!existingUnitIds.has(unitId)) {
      newUnits.push({
        id: unitId, venueId: spec.id, partnerId, code: 'UNIT01', slug: 'workshop', unitType: 'WORKSHOP', category: 'EXPERIENCE',
        name: spec.name, localizedName: loc(spec.name, spec.name), description: spec.descVi, imageUrl: cover,
        operatorType: 'VENUE_OWNER', bookingMethods: ['BM04_SEAT_BASED'],
        operatingSchedule: sched('08:30', '20:30'), revenueCenterId: `rc-${spec.id}`, costCenterId: `cc-${spec.id}`,
        qrCodeToken: `QR-${spec.slug.toUpperCase()}`, active: true, acceptingBookings: true,
        cancellationPolicy: 'Hỗ trợ đổi buổi miễn phí trước 24 giờ.', staffIds: [], sharedResourceIds: [clsResId],
        targetMonthlyRevenueVnd: 110000000, allocatedExpenseBudgetVnd: 58000000,
      });
    }
    spec.classes.forEach(([title, price, cap, materials], idx) => {
      const pId = `prod-${spec.id}-${idx + 1}`;
      if (!existingProductIds.has(pId)) {
        newProducts.push({
          id: pId, sku: `${spec.subtypeCode}-${String(idx + 1).padStart(2, '0')}`, slug: slugifyItem(title),
          venueId: spec.id, serviceUnitId: unitId, menuSection: 'Lớp trải nghiệm', category: 'EXPERIENCE',
          name: title, localizedName: loc(title, title), description: `Bao gồm: ${materials}.`,
          productType: 'WORKSHOP', unit: 'chỗ', imageUrl: getCategoryMediaUrl(spec.mediaCat, pId, title),
          costPriceVnd: Math.round(price * 0.4), retailPriceVnd: price, taxPercent: 8,
          trackInventory: false, prepMinutes: 15, durationMinutes: 120, minOrder: 1, maxOrder: cap,
          bookingMethods: ['BM04_SEAT_BASED'], optionGroupIds: [], availableChannels: ['STOREFRONT', 'MARKETPLACE'],
          isFeatured: idx === 0, soldOut: false, active: true, savedFavoriteCount: 0,
          attributes: { artisan: spec.artisan, materials, ageSuitability: 'Từ 6 tuổi' },
        });
      }
      const sId = `ws-${spec.id}-${idx + 1}`;
      if (!existingSessionIds.has(sId)) {
        newSessions.push({
          id: sId, venueId: spec.id, serviceUnitId: unitId, productId: pId,
          title, artisanName: spec.artisan, instructorResourceId: clsResId, classroomResourceId: clsResId,
          date: addDaysIso(today, idx + 1), startTime: idx % 2 === 0 ? '09:00' : '14:30', endTime: idx % 2 === 0 ? '11:00' : '16:30',
          capacity: cap, bookedCount: idx === 0 ? 2 : 0, priceVnd: price, sessionsCount: 1,
          languages: ['VI', 'EN'], materialsIncluded: materials.split(',').map((s) => s.trim()),
          skillLevel: 'BEGINNER', status: 'OPEN',
        });
      }
    });
  };

  const pushSports = (spec: SportsSeedSpec) => {
    if (existingVenueIds.has(spec.id)) return;
    const partnerId = `pt-${spec.id}`;
    const cover = getCategoryMediaUrl(spec.mediaCat, spec.id, spec.name);
    if (!existingPartnerIds.has(partnerId)) {
      newPartners.push(makePartner(partnerId, spec.slug, spec.name, spec.city, spec.address, 'TICKET', 'P11_ATTRACTION', cover, nowIso));
    }
    const unitId = `su-${spec.id}-sports`;
    const courtIds: string[] = [];
    spec.courts.forEach(([cName, offPeak, peak], idx) => {
      const rId = `res-${spec.id}-court-${idx + 1}`;
      courtIds.push(rId);
      if (existingResourceIds.has(rId)) return;
      newResources.push({
        id: rId, venueId: spec.id, name: cName, type: 'COURT', exclusive: true, capacity: 4,
        serviceUnitIds: [unitId], skills: [spec.subtypeCode], cleanupMinutes: 0, prepMinutes: 0,
        hourlyRateVnd: offPeak, peakHourlyRateVnd: peak, status: 'AVAILABLE',
        operatingSchedule: sched('06:00', '22:00'), active: true,
      });
    });
    newVenues.push({
      id: spec.id, organizationId: orgId, companyId, brandId: `brand-${spec.slug}`, branchId, partnerId,
      slug: spec.slug, name: spec.name, localizedName: loc(spec.name, spec.name),
      description: spec.descVi, localizedDescription: loc(spec.descVi, spec.descVi),
      destinationId: cityToDest(spec.city), city: spec.city, address: spec.address,
      latitude: 16.05, longitude: 108.22, phone: '0900 131 500', email: `court@${spec.slug}.demo`,
      coverImage: cover, gallery: [cover], themeId: spec.themeId, primaryColor: spec.primaryColor, accentColor: spec.accentColor,
      operatingSchedule: sched('06:00', '22:00'), isDemoConcept: true, published: true,
      rating: null, reviewCount: 0, tags: ['Sports', 'Hourly booking', 'Equipment rental', 'Lighting'],
      industryGroupId: 'IG07_SPORTS', subtypeCode: spec.subtypeCode, isMultiService: false,
      priceRangeLabel: '110.000₫ – 680.000₫/giờ', amenities: ['Bãi giữ xe', 'Đèn ban đêm', 'Thuê dụng cụ', 'Phòng tắm'],
      blocks: createDefaultStorefrontBlocks(), version: 1, updatedAt: nowIso,
    });
    if (!existingUnitIds.has(unitId)) {
      newUnits.push({
        id: unitId, venueId: spec.id, partnerId, code: 'UNIT01', slug: 'sports', unitType: 'SPORTS', category: 'TICKET',
        name: spec.name, localizedName: loc(spec.name, spec.name), description: spec.descVi, imageUrl: cover,
        operatorType: 'VENUE_OWNER', bookingMethods: ['BM08_RESOURCE_BASED', 'BM03_TIME_SLOT'],
        operatingSchedule: sched('06:00', '22:00'), revenueCenterId: `rc-${spec.id}`, costCenterId: `cc-${spec.id}`,
        qrCodeToken: `QR-${spec.slug.toUpperCase()}`, active: true, acceptingBookings: true,
        cancellationPolicy: 'Hủy trước giờ chơi 3 tiếng để hoàn 100%.', staffIds: [], sharedResourceIds: courtIds,
        targetMonthlyRevenueVnd: 160000000, allocatedExpenseBudgetVnd: 72000000,
      });
    }
    const passId = `prod-${spec.id}-rental`;
    if (!existingProductIds.has(passId)) {
      newProducts.push({
        id: passId, sku: `${spec.subtypeCode}-EQ`, slug: 'thue-dung-cu-va-ve-choi',
        venueId: spec.id, serviceUnitId: unitId, menuSection: 'Thuê dụng cụ & Phụ kiện', category: 'TICKET',
        name: `Bộ dụng cụ & bóng (${spec.name})`, localizedName: loc(`Bộ dụng cụ (${spec.name})`, `Equipment Kit (${spec.name})`),
        description: 'Cho thuê vợt/bóng/phụ kiện tiêu chuẩn theo giờ chơi.',
        productType: 'SPORTS_PASS', unit: 'bộ', imageUrl: cover,
        costPriceVnd: 15000, retailPriceVnd: 50000, taxPercent: 8, trackInventory: false,
        prepMinutes: 5, minOrder: 1, maxOrder: 10, bookingMethods: ['BM07_QUANTITY_BASED'],
        optionGroupIds: [], availableChannels: ['STOREFRONT', 'MARKETPLACE'], soldOut: false, active: true, savedFavoriteCount: 0,
      });
    }
  };

  COFFEE_VENUES.forEach(pushCoffee);
  RESTAURANT_SPECS.forEach(pushRestaurant);
  SPA_SPECS.forEach(pushSpa);
  WORKSHOP_SPECS.forEach(pushWorkshop);
  SPORTS_SPECS.forEach(pushSports);

  // Additional industry showcase venues (Salon, Nail, Karaoke, Farm, Retail)
  const EXTRA_SINGLE: { id: string; slug: string; name: string; city: string; groupId: string; subtype: string; theme: StorefrontThemeId; unitType: ServiceUnit['unitType']; cat: MarketplacePartner['categories'][0]; media: MediaCategory; price: number; items: [string, number][] }[] = [
    { id: 'venue-salon-velvet', slug: 'velvet-hair-studio', name: 'Velvet Hair Studio', city: 'TP.HCM', groupId: 'IG06_BEAUTY', subtype: 'BEA_01', theme: 'T24_CONTEMPORARY_FASHION', unitType: 'SALON', cat: 'SPA', media: 'SALON', price: 250000, items: [['Cắt & Tạo Kiểu Nữ', 290000], ['Nhuộm Balayage Cao Cấp', 1850000], ['Uốn Sóng Lơi Hàn Quốc', 1250000], ['Phục Hồi Tóc Chuyên Sâu', 590000]] },
    { id: 'venue-nail-petal', slug: 'petal-nail-studio', name: 'Petal Nail Art Studio', city: 'Đà Nẵng', groupId: 'IG06_BEAUTY', subtype: 'BEA_03', theme: 'T06_KOREAN_PASTEL', unitType: 'SALON', cat: 'SPA', media: 'NAIL', price: 180000, items: [['Sơn Gel Màu Pastel', 180000], ['Nail Art Thiết Kế 2 Ngón', 290000], ['Đắp Gel Form Ngắn', 420000], ['Chăm Sóc Da Tay & Sơn Dưỡng', 150000]] },
    { id: 'venue-karaoke-nova', slug: 'nova-karaoke-vip', name: 'Nova Karaoke & Lounge', city: 'Hà Nội', groupId: 'IG08_ENTERTAINMENT', subtype: 'ENT_03', theme: 'T02_PREMIUM_BLACK', unitType: 'ENTERTAINMENT', cat: 'TICKET', media: 'KARAOKE', price: 320000, items: [['Phòng Karaoke Nhỏ (4–6 khách/giờ)', 320000], ['Phòng Karaoke VIP (12 khách/giờ)', 590000], ['Combo Đồ Uống & Trái Cây', 450000], ['Mì Xào Hải Sản Phòng Hát', 145000]] },
    { id: 'venue-farm-greenvalley', slug: 'green-valley-eco-farm', name: 'Green Valley Eco Farm', city: 'Đà Lạt', groupId: 'IG13_FARM', subtype: 'FRM_04', theme: 'T15_ORGANIC_FARM', unitType: 'FARM', cat: 'EXPERIENCE', media: 'FARM', price: 120000, items: [['Vé Tham Quan Nông Trại Hữu Cơ', 120000], ['Trải Nghiệm Hái Dâu Tây (500g)', 240000], ['Cho Thú Ăn & Cưỡi Ngựa Nhỏ', 160000], ['Combo Nông Trại + Bữa Trưa Sạch', 390000]] },
    { id: 'venue-shop-craft-vn', slug: 'moc-ban-craft-shop', name: 'Mộc Bản Local Craft Shop', city: 'Hội An', groupId: 'IG15_RETAIL', subtype: 'RET_04', theme: 'T23_ARTISAN_CRAFT', unitType: 'RETAIL', cat: 'SHOPPING', media: 'RETAIL', price: 195000, items: [['Khăn Lụa Dệt Thủ Công', 360000], ['Hộp Trà Ô Long Cầu Đất 150g', 280000], ['Cốc Gốm Men Tro Thủ Công', 195000], ['Set Quà Đặc Sản Việt Nam', 490000]] },
  ];

  EXTRA_SINGLE.forEach((ex) => {
    if (existingVenueIds.has(ex.id)) return;
    const partnerId = `pt-${ex.id}`;
    const cover = getCategoryMediaUrl(ex.media, ex.id, ex.name);
    if (!existingPartnerIds.has(partnerId)) {
      newPartners.push(makePartner(partnerId, ex.slug, ex.name, ex.city, `Trung tâm ${ex.city}`, ex.cat, ex.cat === 'SHOPPING' ? 'P16_SHOPPING' : 'P14_EXPERIENCE', cover, nowIso));
    }
    const unitId = `su-${ex.id}-main`;
    newVenues.push({
      id: ex.id, organizationId: orgId, companyId, brandId: `brand-${ex.slug}`, branchId, partnerId,
      slug: ex.slug, name: ex.name, localizedName: loc(ex.name, ex.name),
      description: `${ex.name} tại ${ex.city} — mô hình trải nghiệm chuyên biệt trên NTrip Pro.`,
      localizedDescription: loc(`${ex.name} tại ${ex.city}`, `${ex.name} in ${ex.city}`),
      destinationId: cityToDest(ex.city), city: ex.city, address: `Trung tâm ${ex.city}`,
      latitude: 11.94, longitude: 108.43, phone: '0900 131 600', email: `info@${ex.slug}.demo`,
      coverImage: cover, gallery: [cover], themeId: ex.theme, primaryColor: '#18181B', accentColor: '#B45309',
      operatingSchedule: sched('08:30', '22:00'), isDemoConcept: true, published: true,
      rating: null, reviewCount: 0, tags: [ex.subtype, ex.city],
      industryGroupId: ex.groupId, subtypeCode: ex.subtype, isMultiService: false,
      blocks: createDefaultStorefrontBlocks(), version: 1, updatedAt: nowIso,
    });
    if (!existingUnitIds.has(unitId)) {
      newUnits.push({
        id: unitId, venueId: ex.id, partnerId, code: 'UNIT01', slug: ex.unitType.toLowerCase(), unitType: ex.unitType, category: ex.cat,
        name: ex.name, localizedName: loc(ex.name, ex.name), description: ex.name, imageUrl: cover,
        operatorType: 'VENUE_OWNER', bookingMethods: ex.unitType === 'SALON' ? ['BM09_APPOINTMENT_BASED'] : ['BM07_QUANTITY_BASED'],
        operatingSchedule: sched('08:30', '22:00'), revenueCenterId: `rc-${ex.id}`, costCenterId: `cc-${ex.id}`,
        qrCodeToken: `QR-${ex.slug.toUpperCase()}`, active: true, acceptingBookings: true,
        cancellationPolicy: 'Miễn phí hủy trước 2 giờ.', staffIds: [], sharedResourceIds: [],
        targetMonthlyRevenueVnd: 120000000, allocatedExpenseBudgetVnd: 60000000,
      });
    }
    ex.items.forEach(([nm, pr], idx) => {
      const pId = `prod-${ex.id}-${idx + 1}`;
      if (existingProductIds.has(pId)) return;
      newProducts.push({
        id: pId, sku: `${ex.subtype}-${idx + 1}`, slug: slugifyItem(nm),
        venueId: ex.id, serviceUnitId: unitId, menuSection: 'Nổi bật', category: ex.cat,
        name: nm, localizedName: loc(nm, nm), description: `${nm} tại ${ex.name}.`,
        productType: ex.unitType === 'SALON' ? 'SPA_SERVICE' : ex.unitType === 'RETAIL' ? 'RETAIL' : 'TICKET',
        unit: ex.unitType === 'RETAIL' ? 'món' : 'suất',
        imageUrl: getCategoryMediaUrl(ex.media, pId, nm),
        costPriceVnd: Math.round(pr * 0.4), retailPriceVnd: pr, taxPercent: 8,
        trackInventory: ex.unitType === 'RETAIL', stockQty: ex.unitType === 'RETAIL' ? 18 : undefined,
        prepMinutes: 10, durationMinutes: ex.unitType === 'SALON' ? 60 : undefined,
        minOrder: 1, maxOrder: 10, bookingMethods: ['BM07_QUANTITY_BASED'], optionGroupIds: [],
        availableChannels: ['STOREFRONT', 'MARKETPLACE'], isFeatured: idx === 0, soldOut: false, active: true, savedFavoriteCount: 0,
      });
    });
  });

  // Explicit FULL mode stress expansion adds extra venues for large-scale testing without slowing LIGHT/STANDARD
  if (targetMode === 'FULL') {
    for (let i = 1; i <= 12; i++) {
      const exId = `venue-full-cafe-${i}`;
      if (existingVenueIds.has(exId)) continue;
      const city = ['Đà Lạt', 'Đà Nẵng', 'Hà Nội', 'TP.HCM', 'Hội An', 'Nha Trang'][i % 6];
      pushCoffee({
        id: exId, slug: `highland-craft-coffee-${i}`, name: `Highland Craft Coffee #${i}`, city,
        address: `${10 + i * 3} Đường Trung Tâm`, subtypeCode: `COF_${String((i % 20) + 1).padStart(2, '0')}`,
        themeId: i % 2 === 0 ? 'T10_VINTAGE_COFFEE' : 'T04_SCANDINAVIAN',
        primaryColor: i % 2 === 0 ? '#6F3B1F' : '#2F4858', accentColor: '#C26D27',
        priceRange: '35.000₫ – 85.000₫', descVi: `Quán cà phê mở rộng FULL dataset #${i}.`, descEn: `Extended coffee venue #${i}.`,
        open: '07:00', close: '22:00', tags: ['Open now', 'Takeaway'],
        menuItems: COFFEE_VENUES[0].menuItems.slice(0, 15),
      });
    }
  }

  // Upgrade existing MarketplaceListings in lifestyle categories with explicit venueId/serviceUnitId (never to unrelated categories!)
  const allVenues = [...patchedVenues, ...newVenues];
  const allUnits = [...patchedUnits, ...newUnits];
  const patchedListings = mkt.listings.map((l) => {
    if (l.venueId) return l;
    if (l.category === 'COFFEE') {
      const match = allVenues.find((v) => v.industryGroupId === 'IG02_COFFEE' && v.city === l.city) ?? allVenues.find((v) => v.id === 'venue-roar-farm');
      if (match) {
        const u = allUnits.find((un) => un.venueId === match.id && un.unitType === 'COFFEE');
        return { ...l, venueId: match.id, serviceUnitId: u?.id, industryGroupId: 'IG02_COFFEE', imageUrl: getCategoryMediaUrl('COFFEE', l.id, l.title) };
      }
    }
    if (l.category === 'RESTAURANT') {
      const match = allVenues.find((v) => v.industryGroupId === 'IG03_RESTAURANT' && v.city === l.city) ?? allVenues.find((v) => v.industryGroupId === 'IG03_RESTAURANT');
      if (match) {
        const u = allUnits.find((un) => un.venueId === match.id && un.unitType === 'RESTAURANT');
        return { ...l, venueId: match.id, serviceUnitId: u?.id, industryGroupId: 'IG03_RESTAURANT', imageUrl: getCategoryMediaUrl('RESTAURANT', l.id, l.title) };
      }
    }
    if (l.category === 'SPA') {
      const match = allVenues.find((v) => v.industryGroupId === 'IG05_SPA' && v.city === l.city) ?? allVenues.find((v) => v.industryGroupId === 'IG05_SPA');
      if (match) {
        const u = allUnits.find((un) => un.venueId === match.id && un.unitType === 'SPA');
        return { ...l, venueId: match.id, serviceUnitId: u?.id, industryGroupId: 'IG05_SPA', imageUrl: getCategoryMediaUrl('SPA', l.id, l.title) };
      }
    }
    return l;
  });

  const nextV13: MarketplaceV13Database = {
    ...currentV13,
    venues: allVenues,
    serviceUnits: allUnits,
    products: [...patchedProducts, ...newProducts],
    sharedResources: [...currentV13.sharedResources, ...newResources],
    restaurantTables: [...currentV13.restaurantTables, ...newTables],
    workshopSessions: [...currentV13.workshopSessions, ...newSessions],
    datasetMode: targetMode,
    migrationVersion: V131_MIGRATION_VERSION,
  };

  return {
    ...db,
    marketplace: {
      ...mkt,
      partners: [...mkt.partners, ...newPartners],
      listings: patchedListings,
      v13: nextV13,
    } as MarketplaceDatabase,
  };
}

function cityToDest(city: string): string {
  if (city.includes('Đà Lạt')) return 'dest-2';
  if (city.includes('Nha Trang')) return 'dest-5';
  if (city.includes('Hội An')) return 'dest-4';
  if (city.includes('Phú Quốc')) return 'dest-1';
  if (city.includes('Đà Nẵng')) return 'dest-3';
  return 'dest-3';
}
