export interface LocationCity {
  name: string;
  timeZone: string;
  region?: string;
}

export interface CountryLocation {
  code: string;
  name: string;
  flag: string;
  defaultTimeZone: string;
  defaultCity: string;
  hasMultipleTimeZones?: boolean;
  cities?: LocationCity[];
}

export const COUNTRIES_DATABASE: CountryLocation[] = [
  {
    code: 'AE',
    name: 'United Arab Emirates',
    flag: '🇦🇪',
    defaultTimeZone: 'Asia/Dubai',
    defaultCity: 'Dubai',
    cities: [
      { name: 'Dubai', timeZone: 'Asia/Dubai' },
      { name: 'Abu Dhabi', timeZone: 'Asia/Dubai' },
      { name: 'Sharjah', timeZone: 'Asia/Dubai' },
      { name: 'Ajman', timeZone: 'Asia/Dubai' },
      { name: 'Ras Al Khaimah', timeZone: 'Asia/Dubai' },
      { name: 'Fujairah', timeZone: 'Asia/Dubai' },
      { name: 'Al Ain', timeZone: 'Asia/Dubai' },
    ],
  },
  {
    code: 'PH',
    name: 'Philippines',
    flag: '🇵🇭',
    defaultTimeZone: 'Asia/Manila',
    defaultCity: 'Manila',
    cities: [
      { name: 'Metro Manila (NCR)', timeZone: 'Asia/Manila' },
      { name: 'Cebu City', timeZone: 'Asia/Manila' },
      { name: 'Davao City', timeZone: 'Asia/Manila' },
      { name: 'Quezon City', timeZone: 'Asia/Manila' },
      { name: 'Baguio', timeZone: 'Asia/Manila' },
      { name: 'Iloilo City', timeZone: 'Asia/Manila' },
      { name: 'Cagayan de Oro', timeZone: 'Asia/Manila' },
    ],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    flag: '🇬🇧',
    defaultTimeZone: 'Europe/London',
    defaultCity: 'London',
    cities: [
      { name: 'London', timeZone: 'Europe/London' },
      { name: 'Manchester', timeZone: 'Europe/London' },
      { name: 'Birmingham', timeZone: 'Europe/London' },
      { name: 'Edinburgh', timeZone: 'Europe/London' },
      { name: 'Glasgow', timeZone: 'Europe/London' },
      { name: 'Cardiff', timeZone: 'Europe/London' },
      { name: 'Belfast', timeZone: 'Europe/London' },
      { name: 'Leeds', timeZone: 'Europe/London' },
      { name: 'Liverpool', timeZone: 'Europe/London' },
    ],
  },
  {
    code: 'US',
    name: 'United States',
    flag: '🇺🇸',
    defaultTimeZone: 'America/New_York',
    defaultCity: 'New York',
    hasMultipleTimeZones: true,
    cities: [
      { name: 'New York (Eastern Time - ET)', timeZone: 'America/New_York', region: 'Eastern' },
      { name: 'Boston (Eastern Time - ET)', timeZone: 'America/New_York', region: 'Eastern' },
      { name: 'Miami / Florida (Eastern Time - ET)', timeZone: 'America/New_York', region: 'Eastern' },
      { name: 'Atlanta / Georgia (Eastern Time - ET)', timeZone: 'America/New_York', region: 'Eastern' },
      { name: 'Washington, D.C. (Eastern Time - ET)', timeZone: 'America/New_York', region: 'Eastern' },
      { name: 'Chicago / Illinois (Central Time - CT)', timeZone: 'America/Chicago', region: 'Central' },
      { name: 'Houston / Texas (Central Time - CT)', timeZone: 'America/Chicago', region: 'Central' },
      { name: 'Dallas / Texas (Central Time - CT)', timeZone: 'America/Chicago', region: 'Central' },
      { name: 'Austin / Texas (Central Time - CT)', timeZone: 'America/Chicago', region: 'Central' },
      { name: 'Minneapolis / Minnesota (Central Time - CT)', timeZone: 'America/Chicago', region: 'Central' },
      { name: 'Denver / Colorado (Mountain Time - MT)', timeZone: 'America/Denver', region: 'Mountain' },
      { name: 'Salt Lake City / Utah (Mountain Time - MT)', timeZone: 'America/Denver', region: 'Mountain' },
      { name: 'Phoenix / Arizona (MST - No DST)', timeZone: 'America/Phoenix', region: 'Arizona' },
      { name: 'Los Angeles / California (Pacific Time - PT)', timeZone: 'America/Los_Angeles', region: 'Pacific' },
      { name: 'San Francisco / Bay Area (Pacific Time - PT)', timeZone: 'America/Los_Angeles', region: 'Pacific' },
      { name: 'Seattle / Washington (Pacific Time - PT)', timeZone: 'America/Los_Angeles', region: 'Pacific' },
      { name: 'Las Vegas / Nevada (Pacific Time - PT)', timeZone: 'America/Los_Angeles', region: 'Pacific' },
      { name: 'San Diego / California (Pacific Time - PT)', timeZone: 'America/Los_Angeles', region: 'Pacific' },
      { name: 'Anchorage (Alaska Time - AKST)', timeZone: 'America/Anchorage', region: 'Alaska' },
      { name: 'Honolulu (Hawaii Time - HST)', timeZone: 'Pacific/Honolulu', region: 'Hawaii' },
    ],
  },
  {
    code: 'CA',
    name: 'Canada',
    flag: '🇨🇦',
    defaultTimeZone: 'America/Toronto',
    defaultCity: 'Toronto',
    hasMultipleTimeZones: true,
    cities: [
      { name: 'Toronto / Ontario (Eastern Time)', timeZone: 'America/Toronto', region: 'Eastern' },
      { name: 'Ottawa / Ontario (Eastern Time)', timeZone: 'America/Toronto', region: 'Eastern' },
      { name: 'Montreal / Quebec (Eastern Time)', timeZone: 'America/Toronto', region: 'Eastern' },
      { name: 'Vancouver / British Columbia (Pacific Time)', timeZone: 'America/Vancouver', region: 'Pacific' },
      { name: 'Victoria / British Columbia (Pacific Time)', timeZone: 'America/Vancouver', region: 'Pacific' },
      { name: 'Calgary / Alberta (Mountain Time)', timeZone: 'America/Edmonton', region: 'Mountain' },
      { name: 'Edmonton / Alberta (Mountain Time)', timeZone: 'America/Edmonton', region: 'Mountain' },
      { name: 'Winnipeg / Manitoba (Central Time)', timeZone: 'America/Winnipeg', region: 'Central' },
      { name: 'Halifax / Nova Scotia (Atlantic Time)', timeZone: 'America/Halifax', region: 'Atlantic' },
    ],
  },
  {
    code: 'AU',
    name: 'Australia',
    flag: '🇦🇺',
    defaultTimeZone: 'Australia/Sydney',
    defaultCity: 'Sydney',
    hasMultipleTimeZones: true,
    cities: [
      { name: 'Sydney (NSW - AEST / AEDT)', timeZone: 'Australia/Sydney', region: 'Eastern' },
      { name: 'Melbourne (Victoria - AEST / AEDT)', timeZone: 'Australia/Melbourne', region: 'Eastern' },
      { name: 'Brisbane (Queensland - AEST)', timeZone: 'Australia/Brisbane', region: 'Queensland' },
      { name: 'Adelaide (South Australia - ACST / ACDT)', timeZone: 'Australia/Adelaide', region: 'Central' },
      { name: 'Perth (Western Australia - AWST)', timeZone: 'Australia/Perth', region: 'Western' },
      { name: 'Canberra (ACT - AEST / AEDT)', timeZone: 'Australia/Sydney', region: 'Eastern' },
      { name: 'Hobart (Tasmania - AEST / AEDT)', timeZone: 'Australia/Hobart', region: 'Tasmania' },
    ],
  },
  {
    code: 'SG',
    name: 'Singapore',
    flag: '🇸🇬',
    defaultTimeZone: 'Asia/Singapore',
    defaultCity: 'Singapore',
    cities: [{ name: 'Singapore', timeZone: 'Asia/Singapore' }],
  },
  {
    code: 'HK',
    name: 'Hong Kong',
    flag: '🇭🇰',
    defaultTimeZone: 'Asia/Hong_Kong',
    defaultCity: 'Hong Kong',
    cities: [{ name: 'Hong Kong', timeZone: 'Asia/Hong_Kong' }],
  },
  {
    code: 'SA',
    name: 'Saudi Arabia',
    flag: '🇸🇦',
    defaultTimeZone: 'Asia/Riyadh',
    defaultCity: 'Riyadh',
    cities: [
      { name: 'Riyadh', timeZone: 'Asia/Riyadh' },
      { name: 'Jeddah', timeZone: 'Asia/Riyadh' },
      { name: 'Dammam', timeZone: 'Asia/Riyadh' },
      { name: 'Mecca', timeZone: 'Asia/Riyadh' },
      { name: 'Medina', timeZone: 'Asia/Riyadh' },
      { name: 'Khobar', timeZone: 'Asia/Riyadh' },
    ],
  },
  {
    code: 'QA',
    name: 'Qatar',
    flag: '🇶🇦',
    defaultTimeZone: 'Asia/Qatar',
    defaultCity: 'Doha',
    cities: [
      { name: 'Doha', timeZone: 'Asia/Qatar' },
      { name: 'Al Rayyan', timeZone: 'Asia/Qatar' },
      { name: 'Al Wakrah', timeZone: 'Asia/Qatar' },
    ],
  },
  {
    code: 'KW',
    name: 'Kuwait',
    flag: '🇰🇼',
    defaultTimeZone: 'Asia/Kuwait',
    defaultCity: 'Kuwait City',
    cities: [
      { name: 'Kuwait City', timeZone: 'Asia/Kuwait' },
      { name: 'Salmiya', timeZone: 'Asia/Kuwait' },
      { name: 'Hawalli', timeZone: 'Asia/Kuwait' },
    ],
  },
  {
    code: 'BH',
    name: 'Bahrain',
    flag: '🇧🇭',
    defaultTimeZone: 'Asia/Bahrain',
    defaultCity: 'Manama',
    cities: [
      { name: 'Manama', timeZone: 'Asia/Bahrain' },
      { name: 'Riffa', timeZone: 'Asia/Bahrain' },
      { name: 'Muharraq', timeZone: 'Asia/Bahrain' },
    ],
  },
  {
    code: 'OM',
    name: 'Oman',
    flag: '🇴🇲',
    defaultTimeZone: 'Asia/Muscat',
    defaultCity: 'Muscat',
    cities: [
      { name: 'Muscat', timeZone: 'Asia/Muscat' },
      { name: 'Salalah', timeZone: 'Asia/Muscat' },
      { name: 'Sohar', timeZone: 'Asia/Muscat' },
    ],
  },
  {
    code: 'JP',
    name: 'Japan',
    flag: '🇯🇵',
    defaultTimeZone: 'Asia/Tokyo',
    defaultCity: 'Tokyo',
    cities: [
      { name: 'Tokyo', timeZone: 'Asia/Tokyo' },
      { name: 'Osaka', timeZone: 'Asia/Tokyo' },
      { name: 'Kyoto', timeZone: 'Asia/Tokyo' },
      { name: 'Yokohama', timeZone: 'Asia/Tokyo' },
      { name: 'Nagoya', timeZone: 'Asia/Tokyo' },
      { name: 'Fukuoka', timeZone: 'Asia/Tokyo' },
    ],
  },
  {
    code: 'KR',
    name: 'South Korea',
    flag: '🇰🇷',
    defaultTimeZone: 'Asia/Seoul',
    defaultCity: 'Seoul',
    cities: [
      { name: 'Seoul', timeZone: 'Asia/Seoul' },
      { name: 'Busan', timeZone: 'Asia/Seoul' },
      { name: 'Incheon', timeZone: 'Asia/Seoul' },
      { name: 'Daegu', timeZone: 'Asia/Seoul' },
    ],
  },
  {
    code: 'DE',
    name: 'Germany',
    flag: '🇩🇪',
    defaultTimeZone: 'Europe/Berlin',
    defaultCity: 'Berlin',
    cities: [
      { name: 'Berlin', timeZone: 'Europe/Berlin' },
      { name: 'Munich', timeZone: 'Europe/Berlin' },
      { name: 'Frankfurt', timeZone: 'Europe/Berlin' },
      { name: 'Hamburg', timeZone: 'Europe/Berlin' },
      { name: 'Cologne', timeZone: 'Europe/Berlin' },
    ],
  },
  {
    code: 'FR',
    name: 'France',
    flag: '🇫🇷',
    defaultTimeZone: 'Europe/Paris',
    defaultCity: 'Paris',
    cities: [
      { name: 'Paris', timeZone: 'Europe/Paris' },
      { name: 'Lyon', timeZone: 'Europe/Paris' },
      { name: 'Marseille', timeZone: 'Europe/Paris' },
      { name: 'Toulouse', timeZone: 'Europe/Paris' },
      { name: 'Nice', timeZone: 'Europe/Paris' },
    ],
  },
  {
    code: 'ES',
    name: 'Spain',
    flag: '🇪🇸',
    defaultTimeZone: 'Europe/Madrid',
    defaultCity: 'Madrid',
    cities: [
      { name: 'Madrid', timeZone: 'Europe/Madrid' },
      { name: 'Barcelona', timeZone: 'Europe/Madrid' },
      { name: 'Valencia', timeZone: 'Europe/Madrid' },
      { name: 'Seville', timeZone: 'Europe/Madrid' },
    ],
  },
  {
    code: 'IT',
    name: 'Italy',
    flag: '🇮🇹',
    defaultTimeZone: 'Europe/Rome',
    defaultCity: 'Rome',
    cities: [
      { name: 'Rome', timeZone: 'Europe/Rome' },
      { name: 'Milan', timeZone: 'Europe/Rome' },
      { name: 'Naples', timeZone: 'Europe/Rome' },
      { name: 'Turin', timeZone: 'Europe/Rome' },
      { name: 'Florence', timeZone: 'Europe/Rome' },
    ],
  },
  {
    code: 'NL',
    name: 'Netherlands',
    flag: '🇳🇱',
    defaultTimeZone: 'Europe/Amsterdam',
    defaultCity: 'Amsterdam',
    cities: [
      { name: 'Amsterdam', timeZone: 'Europe/Amsterdam' },
      { name: 'Rotterdam', timeZone: 'Europe/Amsterdam' },
      { name: 'The Hague', timeZone: 'Europe/Amsterdam' },
      { name: 'Utrecht', timeZone: 'Europe/Amsterdam' },
    ],
  },
  {
    code: 'CH',
    name: 'Switzerland',
    flag: '🇨🇭',
    defaultTimeZone: 'Europe/Zurich',
    defaultCity: 'Zurich',
    cities: [
      { name: 'Zurich', timeZone: 'Europe/Zurich' },
      { name: 'Geneva', timeZone: 'Europe/Zurich' },
      { name: 'Basel', timeZone: 'Europe/Zurich' },
      { name: 'Bern', timeZone: 'Europe/Zurich' },
    ],
  },
  {
    code: 'IE',
    name: 'Ireland',
    flag: '🇮🇪',
    defaultTimeZone: 'Europe/Dublin',
    defaultCity: 'Dublin',
    cities: [
      { name: 'Dublin', timeZone: 'Europe/Dublin' },
      { name: 'Cork', timeZone: 'Europe/Dublin' },
      { name: 'Galway', timeZone: 'Europe/Dublin' },
    ],
  },
  {
    code: 'NZ',
    name: 'New Zealand',
    flag: '🇳🇿',
    defaultTimeZone: 'Pacific/Auckland',
    defaultCity: 'Auckland',
    cities: [
      { name: 'Auckland', timeZone: 'Pacific/Auckland' },
      { name: 'Wellington', timeZone: 'Pacific/Auckland' },
      { name: 'Christchurch', timeZone: 'Pacific/Auckland' },
    ],
  },
  {
    code: 'IN',
    name: 'India',
    flag: '🇮🇳',
    defaultTimeZone: 'Asia/Kolkata',
    defaultCity: 'New Delhi',
    cities: [
      { name: 'New Delhi', timeZone: 'Asia/Kolkata' },
      { name: 'Mumbai', timeZone: 'Asia/Kolkata' },
      { name: 'Bangalore', timeZone: 'Asia/Kolkata' },
      { name: 'Hyderabad', timeZone: 'Asia/Kolkata' },
      { name: 'Chennai', timeZone: 'Asia/Kolkata' },
      { name: 'Kolkata', timeZone: 'Asia/Kolkata' },
      { name: 'Pune', timeZone: 'Asia/Kolkata' },
    ],
  },
  {
    code: 'CN',
    name: 'China',
    flag: '🇨🇳',
    defaultTimeZone: 'Asia/Shanghai',
    defaultCity: 'Shanghai',
    cities: [
      { name: 'Shanghai', timeZone: 'Asia/Shanghai' },
      { name: 'Beijing', timeZone: 'Asia/Shanghai' },
      { name: 'Guangzhou', timeZone: 'Asia/Shanghai' },
      { name: 'Shenzhen', timeZone: 'Asia/Shanghai' },
      { name: 'Chengdu', timeZone: 'Asia/Shanghai' },
    ],
  },
  {
    code: 'MY',
    name: 'Malaysia',
    flag: '🇲🇾',
    defaultTimeZone: 'Asia/Kuala_Lumpur',
    defaultCity: 'Kuala Lumpur',
    cities: [
      { name: 'Kuala Lumpur', timeZone: 'Asia/Kuala_Lumpur' },
      { name: 'Penang', timeZone: 'Asia/Kuala_Lumpur' },
      { name: 'Johor Bahru', timeZone: 'Asia/Kuala_Lumpur' },
      { name: 'Kota Kinabalu', timeZone: 'Asia/Kuala_Lumpur' },
    ],
  },
  {
    code: 'TH',
    name: 'Thailand',
    flag: '🇹🇭',
    defaultTimeZone: 'Asia/Bangkok',
    defaultCity: 'Bangkok',
    cities: [
      { name: 'Bangkok', timeZone: 'Asia/Bangkok' },
      { name: 'Chiang Mai', timeZone: 'Asia/Bangkok' },
      { name: 'Phuket', timeZone: 'Asia/Bangkok' },
    ],
  },
  {
    code: 'VN',
    name: 'Vietnam',
    flag: '🇻🇳',
    defaultTimeZone: 'Asia/Ho_Chi_Minh',
    defaultCity: 'Ho Chi Minh City',
    cities: [
      { name: 'Ho Chi Minh City', timeZone: 'Asia/Ho_Chi_Minh' },
      { name: 'Hanoi', timeZone: 'Asia/Ho_Chi_Minh' },
      { name: 'Da Nang', timeZone: 'Asia/Ho_Chi_Minh' },
    ],
  },
  {
    code: 'ID',
    name: 'Indonesia',
    flag: '🇮🇩',
    defaultTimeZone: 'Asia/Jakarta',
    defaultCity: 'Jakarta',
    hasMultipleTimeZones: true,
    cities: [
      { name: 'Jakarta (WIB - Western)', timeZone: 'Asia/Jakarta', region: 'Western' },
      { name: 'Surabaya (WIB - Western)', timeZone: 'Asia/Jakarta', region: 'Western' },
      { name: 'Bandung (WIB - Western)', timeZone: 'Asia/Jakarta', region: 'Western' },
      { name: 'Bali / Denpasar (WITA - Central)', timeZone: 'Asia/Makassar', region: 'Central' },
      { name: 'Makassar (WITA - Central)', timeZone: 'Asia/Makassar', region: 'Central' },
    ],
  },
  {
    code: 'TW',
    name: 'Taiwan',
    flag: '🇹🇼',
    defaultTimeZone: 'Asia/Taipei',
    defaultCity: 'Taipei',
    cities: [
      { name: 'Taipei', timeZone: 'Asia/Taipei' },
      { name: 'Kaohsiung', timeZone: 'Asia/Taipei' },
      { name: 'Taichung', timeZone: 'Asia/Taipei' },
    ],
  },
  {
    code: 'SE',
    name: 'Sweden',
    flag: '🇸🇪',
    defaultTimeZone: 'Europe/Stockholm',
    defaultCity: 'Stockholm',
    cities: [
      { name: 'Stockholm', timeZone: 'Europe/Stockholm' },
      { name: 'Gothenburg', timeZone: 'Europe/Stockholm' },
    ],
  },
  {
    code: 'NO',
    name: 'Norway',
    flag: '🇳🇴',
    defaultTimeZone: 'Europe/Oslo',
    defaultCity: 'Oslo',
    cities: [
      { name: 'Oslo', timeZone: 'Europe/Oslo' },
      { name: 'Bergen', timeZone: 'Europe/Oslo' },
    ],
  },
  {
    code: 'DK',
    name: 'Denmark',
    flag: '🇩🇰',
    defaultTimeZone: 'Europe/Copenhagen',
    defaultCity: 'Copenhagen',
    cities: [
      { name: 'Copenhagen', timeZone: 'Europe/Copenhagen' },
      { name: 'Aarhus', timeZone: 'Europe/Copenhagen' },
    ],
  },
  {
    code: 'TR',
    name: 'Turkey',
    flag: '🇹🇷',
    defaultTimeZone: 'Europe/Istanbul',
    defaultCity: 'Istanbul',
    cities: [
      { name: 'Istanbul', timeZone: 'Europe/Istanbul' },
      { name: 'Ankara', timeZone: 'Europe/Istanbul' },
      { name: 'Izmir', timeZone: 'Europe/Istanbul' },
    ],
  },
  {
    code: 'EG',
    name: 'Egypt',
    flag: '🇪🇬',
    defaultTimeZone: 'Africa/Cairo',
    defaultCity: 'Cairo',
    cities: [
      { name: 'Cairo', timeZone: 'Africa/Cairo' },
      { name: 'Alexandria', timeZone: 'Africa/Cairo' },
      { name: 'Giza', timeZone: 'Africa/Cairo' },
    ],
  },
  {
    code: 'ZA',
    name: 'South Africa',
    flag: '🇿🇦',
    defaultTimeZone: 'Africa/Johannesburg',
    defaultCity: 'Johannesburg',
    cities: [
      { name: 'Johannesburg', timeZone: 'Africa/Johannesburg' },
      { name: 'Cape Town', timeZone: 'Africa/Johannesburg' },
      { name: 'Durban', timeZone: 'Africa/Johannesburg' },
      { name: 'Pretoria', timeZone: 'Africa/Johannesburg' },
    ],
  },
  {
    code: 'BR',
    name: 'Brazil',
    flag: '🇧🇷',
    defaultTimeZone: 'America/Sao_Paulo',
    defaultCity: 'São Paulo',
    hasMultipleTimeZones: true,
    cities: [
      { name: 'São Paulo (Brasília Time)', timeZone: 'America/Sao_Paulo' },
      { name: 'Rio de Janeiro (Brasília Time)', timeZone: 'America/Sao_Paulo' },
      { name: 'Brasília (Brasília Time)', timeZone: 'America/Sao_Paulo' },
      { name: 'Manaus (Amazon Time)', timeZone: 'America/Manaus' },
    ],
  },
  {
    code: 'MX',
    name: 'Mexico',
    flag: '🇲🇽',
    defaultTimeZone: 'America/Mexico_City',
    defaultCity: 'Mexico City',
    hasMultipleTimeZones: true,
    cities: [
      { name: 'Mexico City (Central)', timeZone: 'America/Mexico_City' },
      { name: 'Guadalajara (Central)', timeZone: 'America/Mexico_City' },
      { name: 'Monterrey (Central)', timeZone: 'America/Monterrey' },
      { name: 'Cancún (Eastern)', timeZone: 'America/Cancun' },
      { name: 'Tijuana (Pacific)', timeZone: 'America/Tijuana' },
    ],
  },
];

/**
 * Finds country metadata by Country name or ISO code.
 */
export function findCountry(countryQuery?: string): CountryLocation | undefined {
  if (!countryQuery) return undefined;
  const q = countryQuery.trim().toLowerCase();
  return COUNTRIES_DATABASE.find(
    (c) => c.code.toLowerCase() === q || c.name.toLowerCase() === q
  );
}

/**
 * Determines the IANA timezone identifier automatically from a country and optional city selection.
 */
export function resolveLocationTimeZone(countryInput: string, cityInput?: string): string {
  const country = findCountry(countryInput);
  if (!country) {
    // If not found in database, check if cityInput or countryInput is already a valid IANA timezone
    try {
      Intl.DateTimeFormat(undefined, { timeZone: countryInput });
      return countryInput;
    } catch {}
    return 'Asia/Manila';
  }

  if (cityInput && country.cities && country.cities.length > 0) {
    const cityClean = cityInput.trim().toLowerCase();
    const matchedCity = country.cities.find((c) =>
      c.name.toLowerCase().includes(cityClean) || cityClean.includes(c.name.toLowerCase())
    );
    if (matchedCity) {
      return matchedCity.timeZone;
    }
  }

  return country.defaultTimeZone;
}

/**
 * Formats a clean student location string, e.g. "Dubai, United Arab Emirates 🇦🇪"
 */
export function formatStudentLocation(country?: string, city?: string): string {
  if (!country && !city) return 'Location not specified';
  const c = findCountry(country);
  const flag = c ? c.flag : '🌐';
  const countryName = c ? c.name : country || '';

  if (city && countryName) {
    // Avoid redundant "Singapore, Singapore"
    if (city.toLowerCase() === countryName.toLowerCase()) {
      return `${countryName} ${flag}`.trim();
    }
    return `${city}, ${countryName} ${flag}`.trim();
  }

  return `${countryName || city} ${flag}`.trim();
}
