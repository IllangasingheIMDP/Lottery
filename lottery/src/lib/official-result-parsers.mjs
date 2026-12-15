import { load } from 'cheerio';
import { LOTTERIES, isDrawDate, parseDrawNumber, validateDrawResult } from './draw-results.mjs';
import { getZodiacSign } from './zodiac-signs.mjs';

export const NLB_RESULTS = 'https://www.nlb.lk/results';
export const DLB_RESULTS = 'https://dlb.lk/result/en';
const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const dlbSigns = {
  mesha: 'Aries', wushaba: 'Taurus', vrushabha: 'Taurus', mithuna: 'Gemini', kataka: 'Cancer',
  sinha: 'Leo', singha: 'Leo', kanya: 'Virgo', thula: 'Libra', vushchika: 'Scorpio', vruschika: 'Scorpio',
  danu: 'Sagittarius', dhanu: 'Sagittarius', makara: 'Capricorn', kumba: 'Aquarius', kumbha: 'Aquarius', meena: 'Pisces',
};
const catalog = new Map(LOTTERIES.map((lottery) => [lottery.key, lottery]));
const slug = (value) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const textOf = (node) => node.text().replace(/\s+/g, ' ').trim();

function namedDate(year, month, day) {
  const index = months.indexOf(month.slice(0, 3).toLowerCase());
  const date = `${year}-${String(index + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
  return isDrawDate(date) ? date : null;
}

function dlbIdentity(text) {
  const match = text.match(/^(?:Draw Number\s*[-:]\s*)?(\d+)\s*\|\s*(\d{4})-([a-z]{3})-(\d{1,2})(?:\s|$)/i);
  return match && { draw_number: parseDrawNumber(match[1]), draw_date: namedDate(match[2], match[3], match[4]) };
}

function nlbDate(value) {
  const match = value.match(/\b([a-z]{3,9})\s+(\d{1,2}),\s*(\d{4})\b/i);
  return match && namedDate(match[3], match[1], match[2]);
}

function record(lottery, identity, fields, sourceUrl) {
  const { result } = validateDrawResult({ lottery_key: lottery.key, ...identity, ...fields });
  return { lottery, date: identity?.draw_date, suggestion: result ? { ...result, sourceUrl } : null };
}

function officialUrl(value, base, hosts) {
  if (!value) return null;
  try {
    const url = new URL(value, base);
    if (url.protocol === 'https:' && !url.username && !url.password && hosts.includes(url.host)) return url;
  } catch {
    // Ignore malformed source links.
  }
  return null;
}

function dlbZodiac(images, $) {
  for (const image of images.toArray()) {
    const filename = ($(image).attr('src') ?? '').match(/\/(?:\d+)?([a-z]+)\.(?:png|jpe?g)(?:\?|$)/i)?.[1]?.toLowerCase();
    if (Object.hasOwn(dlbSigns, filename)) return dlbSigns[filename];
    const sign = getZodiacSign($(image).attr('alt'));
    if (sign) return sign.name;
  }
}

function dlbFields(lottery, { numbers, letter, images, source, $ }) {
  const separateSuper = lottery.superNumber && numbers.length === lottery.numbers + 1;
  const image = source.find('.modal-body img[src]').first().attr('src');
  const specialImage = officialUrl(image, DLB_RESULTS, ['dlb.lk', 'www.dlb.lk']);
  const hasSpecialMarker = source.find('img[src*="symbol_special"]').length > 0;
  if (lottery.specialDraw && hasSpecialMarker && !specialImage) return {};
  return {
    letter,
    winning_numbers: separateSuper ? numbers.slice(0, -1) : numbers,
    super_number: separateSuper ? numbers.at(-1) : undefined,
    zodiac_sign: lottery.zodiac ? dlbZodiac(images, $) : undefined,
    special_draw: lottery.specialDraw && specialImage ? { image_url: specialImage.href } : undefined,
  };
}

export function parseDlbLatest(html) {
  const $ = load(html);
  return $('.lot_main_result').toArray().flatMap((node) => {
    const item = $(node);
    const lottery = catalog.get(`dlb-${slug(textOf(item.find('.lot_m_re_heading').first()))}`);
    if (!lottery) return [];
    const list = item.find('.result_detail_result').first();
    const fields = dlbFields(lottery, {
      numbers: list.find('h6.number_circle').toArray().map((ball) => textOf($(ball))),
      letter: textOf(list.find('.eng_letter').first()),
      images: list.find('img'),
      source: item,
      $,
    });
    const suggestion = record(lottery, dlbIdentity(textOf(item.find('.lot_m_re_date').first())), fields, DLB_RESULTS);
    const hidden = item.find('input[id^="resultID"]').first();
    const lotteryId = hidden.attr('id')?.match(/^resultID(\d+)$/)?.[1];
    const resultId = hidden.attr('value')?.match(/^\d+$/)?.[0];
    return [{ ...suggestion, lotteryId, resultId }];
  });
}

export function parseDlbHistory(html, lottery) {
  const $ = load(`<table><tbody>${html}</tbody></table>`);
  return $('tr').toArray().flatMap((node) => {
    const item = $(node);
    const identity = dlbIdentity(textOf(item.children('td').first()));
    if (!identity) return [];
    const fields = dlbFields(lottery, {
      numbers: item.find('.res_allnumber li.res_number').toArray().map((ball) => textOf($(ball))).filter(Boolean),
      letter: textOf(item.find('.res_allnumber li.res_eng_letter').first()),
      images: item.find('.res_allnumber img'),
      source: item,
      $,
    });
    return [record(lottery, identity, fields, DLB_RESULTS)];
  });
}

export function nlbSlug(lottery) {
  return lottery.key === 'nlb-jaya' ? lottery.key : lottery.key.slice(4);
}

function nlbFields(lists, lottery, $) {
  const groups = lists.toArray().map((list) => {
    const fields = { numbers: [], name: textOf($(list).prev('span')) };
    for (const ball of $(list).children('li').toArray()) {
      const item = $(ball);
      const label = (item.attr('title') || '').trim().toLowerCase().replace(/[-\s]+/g, ' ');
      const value = textOf(item);
      if (/^number(?:[- ]?\d+)?$/.test(label)) fields.numbers.push(value);
      else if (label === 'letter') fields.letter = value;
      else if (label === 'super number') fields.super_number = value;
      else if (label === 'zodiac') fields.zodiac_sign = value || item.find('img').first().attr('alt');
      else if (label === 'special letter') fields.special_letter = value;
      else if (value) fields.unrecognized = true;
    }
    return fields;
  });
  if (!groups.length || groups.some((group) => group.unrecognized)) return {};
  if (lottery.numberGroups) {
    if (groups.length !== lottery.numberGroups.length ||
        groups.some((group, index) => group.numbers.length !== lottery.numberGroups[index])) return {};
    return { number_groups: groups.map((group) => group.numbers.join('')), letter: groups.at(-1).letter };
  }
  const main = groups[0];
  const extraSpecial = groups.length === 2 && groups[1].special_letter && !groups[1].numbers.length;
  if (!lottery.promotions && groups.length !== 1 && !(lottery.specialLetter && extraSpecial)) return {};
  return {
    ...main,
    winning_numbers: main.numbers,
    special_letter: main.special_letter ?? (extraSpecial ? groups[1].special_letter : undefined),
    promotional_draws: lottery.promotions ? groups.slice(1).map(({ name, numbers }) => ({ name, numbers })) : undefined,
  };
}

function nlbRecord(lottery, item, drawNumber, dateText, $) {
  const identity = { draw_number: parseDrawNumber(drawNumber), draw_date: nlbDate(dateText) };
  const expectedPath = `/results/${nlbSlug(lottery)}/${identity.draw_number}`;
  const drawUrl = item.find('a[href]').toArray()
    .map((link) => officialUrl($(link).attr('href'), 'https://www.nlb.lk/', ['www.nlb.lk', 'nlb.lk']))
    .find((url) => url?.pathname === expectedPath);
  const fields = drawUrl ? nlbFields(item.find('.BB > ol.B'), lottery, $) : {};
  return record(lottery, identity, fields, drawUrl?.href);
}

export function parseNlbLatest(html) {
  const $ = load(html);
  return $('ul.res > li.lbox').toArray().flatMap((node) => {
    const item = $(node);
    const heading = item.find('h4').first().children('span');
    const name = slug(textOf(heading.eq(0)));
    const lottery = catalog.get(name === 'nlb-jaya' ? name : `nlb-${name}`);
    if (!lottery) return [];
    return [nlbRecord(lottery, item, textOf(heading.eq(1)), textOf(heading.eq(2)), $)];
  });
}

export function parseNlbHistory(html, lottery) {
  const $ = load(html);
  return $('tr:has(.BB)').toArray().map((node) => {
    const item = $(node);
    const heading = item.children('td').first();
    return nlbRecord(lottery, item, textOf(heading.children('b').first()), textOf(heading), $);
  });
}
