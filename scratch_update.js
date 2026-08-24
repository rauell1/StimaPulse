const fs = require('fs');

const countries = [
  { code: 'DZ', name: 'Algeria', tz: 'Africa/Algiers', cur: 'DZD', exp: 2, rate: 135 },
  { code: 'AO', name: 'Angola', tz: 'Africa/Luanda', cur: 'AOA', exp: 2, rate: 830 },
  { code: 'BJ', name: 'Benin', tz: 'Africa/Porto-Novo', cur: 'XOF', exp: 0, rate: 600 },
  { code: 'BW', name: 'Botswana', tz: 'Africa/Gaborone', cur: 'BWP', exp: 2, rate: 13.5 },
  { code: 'BF', name: 'Burkina Faso', tz: 'Africa/Ouagadougou', cur: 'XOF', exp: 0, rate: 600 },
  { code: 'BI', name: 'Burundi', tz: 'Africa/Bujumbura', cur: 'BIF', exp: 0, rate: 2850 },
  { code: 'CV', name: 'Cabo Verde', tz: 'Atlantic/Cape_Verde', cur: 'CVE', exp: 2, rate: 100 },
  { code: 'CM', name: 'Cameroon', tz: 'Africa/Douala', cur: 'XAF', exp: 0, rate: 600 },
  { code: 'CF', name: 'Central African Republic', tz: 'Africa/Bangui', cur: 'XAF', exp: 0, rate: 600 },
  { code: 'TD', name: 'Chad', tz: 'Africa/Ndjamena', cur: 'XAF', exp: 0, rate: 600 },
  { code: 'KM', name: 'Comoros', tz: 'Indian/Comoro', cur: 'KMF', exp: 0, rate: 450 },
  { code: 'CD', name: 'Congo, Dem. Rep.', tz: 'Africa/Kinshasa', cur: 'CDF', exp: 2, rate: 2750 },
  { code: 'CG', name: 'Congo, Rep.', tz: 'Africa/Brazzaville', cur: 'XAF', exp: 0, rate: 600 },
  { code: 'CI', name: 'Côte dIvoire', tz: 'Africa/Abidjan', cur: 'XOF', exp: 0, rate: 600 },
  { code: 'DJ', name: 'Djibouti', tz: 'Africa/Djibouti', cur: 'DJF', exp: 0, rate: 177 },
  { code: 'EG', name: 'Egypt', tz: 'Africa/Cairo', cur: 'EGP', exp: 2, rate: 47 },
  { code: 'GQ', name: 'Equatorial Guinea', tz: 'Africa/Malabo', cur: 'XAF', exp: 0, rate: 600 },
  { code: 'ER', name: 'Eritrea', tz: 'Africa/Asmara', cur: 'ERN', exp: 2, rate: 15 },
  { code: 'SZ', name: 'Eswatini', tz: 'Africa/Mbabane', cur: 'SZL', exp: 2, rate: 19 },
  { code: 'ET', name: 'Ethiopia', tz: 'Africa/Addis_Ababa', cur: 'ETB', exp: 2, rate: 57 },
  { code: 'GA', name: 'Gabon', tz: 'Africa/Libreville', cur: 'XAF', exp: 0, rate: 600 },
  { code: 'GM', name: 'Gambia', tz: 'Africa/Banjul', cur: 'GMD', exp: 2, rate: 68 },
  { code: 'GH', name: 'Ghana', tz: 'Africa/Accra', cur: 'GHS', exp: 2, rate: 14 },
  { code: 'GN', name: 'Guinea', tz: 'Africa/Conakry', cur: 'GNF', exp: 0, rate: 8600 },
  { code: 'GW', name: 'Guinea-Bissau', tz: 'Africa/Bissau', cur: 'XOF', exp: 0, rate: 600 },
  { code: 'KE', name: 'Kenya', tz: 'Africa/Nairobi', cur: 'KES', exp: 2, rate: 130 },
  { code: 'LS', name: 'Lesotho', tz: 'Africa/Maseru', cur: 'LSL', exp: 2, rate: 19 },
  { code: 'LR', name: 'Liberia', tz: 'Africa/Monrovia', cur: 'LRD', exp: 2, rate: 190 },
  { code: 'LY', name: 'Libya', tz: 'Africa/Tripoli', cur: 'LYD', exp: 3, rate: 4.8 },
  { code: 'MG', name: 'Madagascar', tz: 'Indian/Antananarivo', cur: 'MGA', exp: 2, rate: 4500 },
  { code: 'MW', name: 'Malawi', tz: 'Africa/Blantyre', cur: 'MWK', exp: 2, rate: 1750 },
  { code: 'ML', name: 'Mali', tz: 'Africa/Bamako', cur: 'XOF', exp: 0, rate: 600 },
  { code: 'MR', name: 'Mauritania', tz: 'Africa/Nouakchott', cur: 'MRU', exp: 2, rate: 40 },
  { code: 'MU', name: 'Mauritius', tz: 'Indian/Mauritius', cur: 'MUR', exp: 2, rate: 46 },
  { code: 'MA', name: 'Morocco', tz: 'Africa/Casablanca', cur: 'MAD', exp: 2, rate: 10 },
  { code: 'MZ', name: 'Mozambique', tz: 'Africa/Maputo', cur: 'MZN', exp: 2, rate: 64 },
  { code: 'NA', name: 'Namibia', tz: 'Africa/Windhoek', cur: 'NAD', exp: 2, rate: 19 },
  { code: 'NE', name: 'Niger', tz: 'Africa/Niamey', cur: 'XOF', exp: 0, rate: 600 },
  { code: 'NG', name: 'Nigeria', tz: 'Africa/Lagos', cur: 'NGN', exp: 2, rate: 1500 },
  { code: 'RW', name: 'Rwanda', tz: 'Africa/Kigali', cur: 'RWF', exp: 0, rate: 1300 },
  { code: 'ST', name: 'Sao Tome and Principe', tz: 'Africa/Sao_Tome', cur: 'STN', exp: 2, rate: 22 },
  { code: 'SN', name: 'Senegal', tz: 'Africa/Dakar', cur: 'XOF', exp: 0, rate: 600 },
  { code: 'SC', name: 'Seychelles', tz: 'Indian/Mahe', cur: 'SCR', exp: 2, rate: 14 },
  { code: 'SL', name: 'Sierra Leone', tz: 'Africa/Freetown', cur: 'SLE', exp: 2, rate: 22 },
  { code: 'SO', name: 'Somalia', tz: 'Africa/Mogadishu', cur: 'SOS', exp: 2, rate: 570 },
  { code: 'ZA', name: 'South Africa', tz: 'Africa/Johannesburg', cur: 'ZAR', exp: 2, rate: 19 },
  { code: 'SS', name: 'South Sudan', tz: 'Africa/Juba', cur: 'SSP', exp: 2, rate: 1500 },
  { code: 'SD', name: 'Sudan', tz: 'Africa/Khartoum', cur: 'SDG', exp: 2, rate: 600 },
  { code: 'TZ', name: 'Tanzania', tz: 'Africa/Dar_es_Salaam', cur: 'TZS', exp: 2, rate: 2600 },
  { code: 'TG', name: 'Togo', tz: 'Africa/Lome', cur: 'XOF', exp: 0, rate: 600 },
  { code: 'TN', name: 'Tunisia', tz: 'Africa/Tunis', cur: 'TND', exp: 3, rate: 3.1 },
  { code: 'UG', name: 'Uganda', tz: 'Africa/Kampala', cur: 'UGX', exp: 0, rate: 3750 },
  { code: 'ZM', name: 'Zambia', tz: 'Africa/Lusaka', cur: 'ZMW', exp: 2, rate: 26 },
  { code: 'ZW', name: 'Zimbabwe', tz: 'Africa/Harare', cur: 'ZWG', exp: 2, rate: 14 }
];

let marketsStr = 'export const SUPPORTED_MARKETS = [\n';
countries.forEach(c => {
  let tier = 'unlocked';
  if (['KE', 'NG', 'ZA', 'GH', 'RW', 'UG', 'TZ', 'EG'].includes(c.code)) tier = 'beta';
  if (c.code === 'KE') tier = 'verified';
  marketsStr += `  { countryCode: "${c.code}", label: "${c.name}", timezone: "${c.tz}", currency: "${c.cur}", minorUnitExponent: ${c.exp}, tariffIsPartial: true, tier: "${tier}" as MarketTier },\n`;
});
marketsStr += '  { countryCode: "DE", label: "Germany", timezone: "Europe/Berlin", currency: "EUR", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },\n';
marketsStr += '  { countryCode: "GB", label: "United Kingdom", timezone: "Europe/London", currency: "GBP", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },\n';
marketsStr += '  { countryCode: "ES", label: "Spain", timezone: "Europe/Madrid", currency: "EUR", minorUnitExponent: 2, tariffIsPartial: true, tier: "unlocked" as MarketTier },\n';
marketsStr += '  { countryCode: "JP", label: "Japan", timezone: "Asia/Tokyo", currency: "JPY", minorUnitExponent: 0, tariffIsPartial: true, tier: "unlocked" as MarketTier },\n';
marketsStr += '] as const;';

const schemaPath = 'src/features/workspace/schemas.ts';
let schemaContent = fs.readFileSync(schemaPath, 'utf-8');
schemaContent = schemaContent.replace(/export const SUPPORTED_MARKETS = \[[\s\S]*?\] as const;/, marketsStr);
schemaContent = schemaContent.replace(/"KE".*?tariffIsPartial: true/, match => match.replace('true', 'false'));
fs.writeFileSync(schemaPath, schemaContent);

let ratesStr = 'const FX_RATES_TO_USD: Record<string, number> = {\n  USD: 1,\n';
const uniqueCur = [...new Set(countries.map(c => c.cur))];
uniqueCur.forEach(cur => {
  const c = countries.find(x => x.cur === cur);
  ratesStr += `  ${cur}: ${c.rate},\n`;
});
ratesStr += '  EUR: 0.9,\n  GBP: 0.8,\n  JPY: 150,\n};';

const currencyPath = 'src/domain/currency.ts';
let currencyContent = fs.readFileSync(currencyPath, 'utf-8');
currencyContent = currencyContent.replace(/const FX_RATES_TO_USD: Record<string, number> = \{[\s\S]*?\};/, ratesStr);
fs.writeFileSync(currencyPath, currencyContent);
