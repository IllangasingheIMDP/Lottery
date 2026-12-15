export const ZODIAC_SIGNS = [
  { name: 'Aries', sinhala: 'මේෂ' },
  { name: 'Taurus', sinhala: 'වෘෂභ' },
  { name: 'Gemini', sinhala: 'මිථුන' },
  { name: 'Cancer', sinhala: 'කටක' },
  { name: 'Leo', sinhala: 'සිංහ' },
  { name: 'Virgo', sinhala: 'කන්‍යා' },
  { name: 'Libra', sinhala: 'තුලා' },
  { name: 'Scorpio', sinhala: 'වෘශ්චික' },
  { name: 'Sagittarius', sinhala: 'ධනු' },
  { name: 'Capricorn', sinhala: 'මකර' },
  { name: 'Aquarius', sinhala: 'කුම්භ' },
  { name: 'Pisces', sinhala: 'මීන' },
];

export function getZodiacSign(value) {
  if (typeof value !== 'string') return undefined;
  const name = value.trim().normalize('NFC').toLowerCase();
  return ZODIAC_SIGNS.find((sign) => name === sign.name.toLowerCase() || name === sign.sinhala);
}
