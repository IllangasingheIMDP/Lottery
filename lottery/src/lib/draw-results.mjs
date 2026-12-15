import { getZodiacSign } from './zodiac-signs.mjs';

export const BOARDS = {
  DLB: 'Development Lotteries Board',
  NLB: 'National Lotteries Board',
};

export const LOTTERIES = [
  { key: 'dlb-ada-kotipathi', board: 'DLB', name: 'Ada Kotipathi', letter: true, numbers: 4 },
  { key: 'dlb-shanida', board: 'DLB', name: 'Shanida', letter: true, numbers: 4, specialDraw: true },
  { key: 'dlb-lagna-wasana', board: 'DLB', name: 'Lagna Wasana', zodiac: true, numbers: 4 },
  { key: 'dlb-supiri-dhana-sampatha', board: 'DLB', name: 'Supiri Dhana Sampatha', letter: true, numbers: 6, digits: true },
  { key: 'dlb-super-ball', board: 'DLB', name: 'Super Ball', letter: true, numbers: 4, specialDraw: true },
  { key: 'dlb-kapruka', board: 'DLB', name: 'Kapruka', letter: true, numbers: 4, superNumber: true },
  { key: 'dlb-waasi', board: 'DLB', name: 'Waasi', letter: true, numbers: 2, superNumber: true },
  { key: 'dlb-sasiri', board: 'DLB', name: 'Sasiri', numbers: 3 },
  { key: 'dlb-jaya-sampatha', board: 'DLB', name: 'Jaya Sampatha', letter: true, numbers: 4, digits: true },
  { key: 'nlb-govisetha', board: 'NLB', name: 'Govisetha', letter: true, numbers: 4 },
  { key: 'nlb-handahana', board: 'NLB', name: 'Handahana', zodiac: true, numbers: 4 },
  { key: 'nlb-mega-power', board: 'NLB', name: 'Mega Power', letter: true, numbers: 4, superNumber: true },
  { key: 'nlb-dhana-nidhanaya', board: 'NLB', name: 'Dhana Nidhanaya', letter: true, numbers: 4, specialLetter: true },
  { key: 'nlb-jaya', board: 'NLB', name: 'NLB Jaya', letter: true, numbers: 4, digits: true },
  { key: 'nlb-ada-sampatha', board: 'NLB', name: 'Ada Sampatha', letter: true, numberGroups: [2, 3, 4] },
  { key: 'nlb-suba-dawasak', board: 'NLB', name: 'Suba Dawasak', zodiac: true, numbers: 3, promotions: true },
  { key: 'nlb-ayubo', board: 'NLB', name: 'Ayubo', letter: true, numbers: 4, digits: true },
  { key: 'nlb-mahajana-sampatha', board: 'NLB', name: 'Mahajana Sampatha', letter: true, numbers: 6, digits: true },
];

export const MAX_PROMOTIONS = 10;

const colomboDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo', dateStyle: 'short' });
const colomboClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Colombo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const PUBLISHING_SWITCH_HOUR = 18;
const displayDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', dateStyle: 'full' });
const sinhalaDate = new Intl.DateTimeFormat('si-LK', { timeZone: 'UTC', dateStyle: 'full' });
const sinhalaMonths = [
  'ජනවාරි', 'පෙබරවාරි', 'මාර්තු', 'අප්‍රේල්', 'මැයි', 'ජූනි',
  'ජූලි', 'අගෝස්තු', 'සැප්තැම්බර්', 'ඔක්තෝබර්', 'නොවැම්බර්', 'දෙසැම්බර්',
];

export function todayInColombo(now = new Date()) {
  return colomboDate.format(now);
}

export function defaultPublishingDate(now = new Date()) {
  const hour = Number(colomboClock.format(now).slice(0, 2));
  return todayInColombo(hour < PUBLISHING_SWITCH_HOUR ? new Date(now.getTime() - 86_400_000) : now);
}

export function millisecondsUntilPublishingClockChange(now = new Date()) {
  const [hour, minute, second] = colomboClock.format(now).split(':').map(Number);
  const nextHour = hour < PUBLISHING_SWITCH_HOUR ? PUBLISHING_SWITCH_HOUR : 24;
  return ((nextHour - hour) * 3600 - minute * 60 - second) * 1000 - now.getMilliseconds();
}

export function formatDrawDate(date, locale) {
  const drawDate = new Date(`${date}T00:00:00Z`);
  if (locale !== 'si-LK') return displayDate.format(drawDate);
  return sinhalaDate.formatToParts(drawDate)
    .map(({ type, value }) => type === 'month' ? sinhalaMonths[drawDate.getUTCMonth()] : value)
    .join('');
}

export function isDrawDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseDrawNumber(value) {
  const number = typeof value === 'string' && /^\d{1,10}$/.test(value.trim())
    ? Number(value) : value;
  return Number.isInteger(number) && number >= 1 && number <= 2147483647 ? number : null;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function cleanText(value, maxLength) {
  if (typeof value !== 'string' || value.includes('\u0000') || value.trim().length > maxLength) return null;
  return value.trim();
}

function cleanLetter(value) {
  const letter = cleanText(value, 1);
  return letter && /^[a-z]$/i.test(letter) ? letter.toUpperCase() : null;
}

function cleanNumber(value, pattern) {
  const number = typeof value === 'string' ? value.trim() : null;
  return number && pattern.test(number) ? number : null;
}

function cleanNumbers(values, pattern, { min, max }) {
  if (!Array.isArray(values) || values.length < min || values.length > max) return null;
  const numbers = Array.from(values, (value) => cleanNumber(value, pattern));
  return numbers.every(Boolean) ? numbers : null;
}

function cleanImageUrl(value) {
  const url = cleanText(value, 2048);
  if (!url) return url;
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : null;
  } catch {
    return null;
  }
}

export function validateDrawResult(input, today = todayInColombo()) {
  if (!isObject(input)) return { error: 'Enter a draw result.' };

  const lottery = LOTTERIES.find(({ key }) => key === input.lottery_key);
  if (!lottery) return { error: 'Choose a lottery.' };

  const drawNumber = parseDrawNumber(input.draw_number);
  if (!drawNumber) {
    return { error: 'Enter a valid positive draw number.' };
  }
  if (!isDrawDate(input.draw_date) || input.draw_date > today) {
    return { error: 'Enter a valid draw date on or before today in Sri Lanka.' };
  }

  const details = {};
  const twoDigits = /^\d{1,2}$/;
  const additionalNumber = /^\d{1,12}$/;

  if (lottery.letter) {
    details.letter = cleanLetter(input.letter);
    if (!details.letter) return { error: 'Enter one English letter.' };
  }
  if (lottery.zodiac) {
    details.zodiac_sign = getZodiacSign(cleanText(input.zodiac_sign, 16))?.name;
    if (!details.zodiac_sign) return { error: 'Choose a zodiac sign.' };
  }
  if (lottery.numbers) {
    const pattern = lottery.digits ? /^\d$/ : twoDigits;
    const numbers = cleanNumbers(input.winning_numbers, pattern, { min: lottery.numbers, max: lottery.numbers });
    if (!numbers) {
      return { error: `Enter all ${lottery.numbers} winning ${lottery.digits ? 'digits' : 'numbers (one or two digits each)'}.` };
    }
    details.winning_numbers = lottery.digits ? numbers : numbers.map((number) => number.padStart(2, '0'));
  }
  if (lottery.numberGroups) {
    const groups = input.number_groups;
    if (!Array.isArray(groups) || groups.length !== lottery.numberGroups.length ||
        !lottery.numberGroups.every((length, index) => cleanNumber(groups[index], new RegExp(`^\\d{${length}}$`)))) {
      return { error: 'Enter the 2-, 3- and 4-digit groups, including any leading zeros.' };
    }
    details.number_groups = groups.map((group) => group.trim());
  }
  if (lottery.superNumber) {
    const number = cleanNumber(input.super_number, twoDigits);
    if (!number) return { error: 'Enter a Super Number with one or two digits.' };
    details.super_number = number.padStart(2, '0');
  }
  if (lottery.specialLetter && input.special_letter != null && input.special_letter !== '') {
    details.special_letter = cleanLetter(input.special_letter);
    if (!details.special_letter) return { error: 'Enter one English letter for the special letter.' };
  }
  if (lottery.promotions && input.promotional_draws != null) {
    if (!Array.isArray(input.promotional_draws) || input.promotional_draws.length > MAX_PROMOTIONS) {
      return { error: `Enter up to ${MAX_PROMOTIONS} promotional results.` };
    }
    const promotions = [];
    for (const [index, draw] of input.promotional_draws.entries()) {
      const name = isObject(draw) ? cleanText(draw.name ?? '', 80) : null;
      const numbers = isObject(draw) ? cleanNumbers(draw.numbers, additionalNumber, { min: 1, max: 24 }) : null;
      if (name === null || !numbers) return { error: `Enter valid numbers for promotional result ${index + 1}.` };
      promotions.push({ name: name || `Promotional No. ${index + 1}`, numbers });
    }
    if (promotions.length) details.promotional_draws = promotions;
  }
  if (lottery.specialDraw && input.special_draw != null) {
    const draw = input.special_draw;
    if (!isObject(draw)) return { error: 'Enter valid second-chance results.' };
    const letter = draw.letter == null || draw.letter === '' ? '' : cleanLetter(draw.letter);
    const numbers = cleanNumbers(draw.numbers ?? [], additionalNumber, { min: 0, max: 24 });
    const note = cleanText(draw.note ?? '', 500);
    const imageUrl = cleanImageUrl(draw.image_url ?? '');
    if (letter === null || !numbers || note === null || imageUrl === null) {
      return { error: 'Check the second-chance fields. Use an English letter, numeric values and a web image URL.' };
    }
    if (letter || numbers.length || note || imageUrl) {
      details.special_draw = { letter, numbers, note, image_url: imageUrl };
    }
  }
  const note = cleanText(input.note ?? '', 500);
  if (note === null) return { error: 'Keep the result notes to 500 characters.' };
  if (note) details.note = note;

  return { result: { board: lottery.board, lottery_key: lottery.key, draw_number: drawNumber, draw_date: input.draw_date, details } };
}
