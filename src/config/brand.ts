export interface BrandConfig {
  name: string;
  shortName: string;
  identifier: string;
  assistantName: string;
  customLogoUrl?: string | null;
  taglines: {
    vi: string;
    en: string;
    zh: string;
    ja: string;
  };
  colors: {
    primaryBlue: string;
    midnightNavy: string;
    oceanTeal: string;
    adventureOrange: string;
    cloudWhite: string;
    surfaceWhite: string;
    primaryText: string;
    secondaryText: string;
    border: string;
  };
}

export const BRAND_CONFIG: BrandConfig = {
  name: 'NTrip Pro',
  shortName: 'NTrip',
  identifier: 'PRO',
  assistantName: 'Navi Pro',
  customLogoUrl: null, // Replace with approved NTrip logo asset URL when available
  taglines: {
    vi: 'Khám phá Việt Nam. Vận hành thông minh.',
    en: 'Discover Smarter. Operate Better.',
    zh: '智慧探索，高效运营。',
    ja: 'スマートな旅と、効率的な運営。',
  },
  colors: {
    primaryBlue: '#0066FF',
    midnightNavy: '#10233F',
    oceanTeal: '#00B8A9',
    adventureOrange: '#FF681F',
    cloudWhite: '#F6F8FC',
    surfaceWhite: '#FFFFFF',
    primaryText: '#172B4D',
    secondaryText: '#64748B',
    border: '#E2E8F0',
  },
};

export const HERO_ASSETS = {
  loginHero: '/src/assets/images/ntrip_login_hero_1797819154629.jpg',
  centralHotel: '/src/assets/images/ntrip_hotel_central_1797819155171.jpg',
  oceanResort: '/src/assets/images/ntrip_resort_ocean_1797819154542.jpg',
  marketplaceHero: '/src/assets/images/ntrip_marketplace_hero_1797821113579.jpg',
  tourHoiAn: '/src/assets/images/ntrip_tour_hoian_1797821114175.jpg',
  rideDaLat: '/src/assets/images/ntrip_ride_dalat_1797821114777.jpg',
  coffeeInterior: '/src/assets/images/ntrip_coffee_interior_1797842167842.jpg',
  coffeeDrinks: '/src/assets/images/ntrip_coffee_drinks_1797842167681.jpg',
  restaurantDining: '/src/assets/images/ntrip_restaurant_dining_1797842168789.jpg',
  vietnameseFeast: '/src/assets/images/ntrip_vietnamese_feast_1797842167418.jpg',
  spaWellness: '/src/assets/images/ntrip_spa_wellness_1797842169336.jpg',
  workshopStudio: '/src/assets/images/ntrip_workshop_studio_1797842169696.jpg',
} as const;
