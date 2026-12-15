import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { LOTTERIES, defaultPublishingDate, millisecondsUntilPublishingClockChange, validateDrawResult } from '../src/lib/draw-results.mjs';
import { parseDlbHistory, parseDlbLatest, parseNlbLatest } from '../src/lib/official-result-parsers.mjs';
import { ZODIAC_SIGNS, getZodiacSign } from '../src/lib/zodiac-signs.mjs';

function nlbListing(name, slug, number, lists) {
  return `<ul class="res"><li class="lbox"><h4>
    <span>${name}</span><span>${number}</span><span>Thursday January 2, 2025</span>
    </h4><div class="BB">${lists}</div>
    <a href="results/${slug}/${Number(number)}">Draw details</a></li></ul>`;
}

function balls(values) {
  return `<ol class="B">${values.map(([label, value]) => `<li title="${label}">${value}</li>`).join('')}</ol>`;
}

test('NLB uses the Super Number label and cross-checks the draw link', () => {
  const html = nlbListing('Mega Power', 'mega-power', '0028', balls([
    ['Letter', 'E'], ['Super Number', '08'], ['Number-1', '04'], ['Number-2', '13'],
    ['Number-3', '30'], ['Number-4', '66'],
  ]));
  const [{ suggestion }] = parseNlbLatest(html);
  assert.equal(suggestion.draw_date, '2025-01-02');
  assert.equal(suggestion.draw_number, 28);
  assert.equal(suggestion.details.super_number, '08');
  assert.deepEqual(suggestion.details.winning_numbers, ['04', '13', '30', '66']);
  assert.equal(parseNlbLatest(html.replace('mega-power/28', 'mega-power/29'))[0].suggestion, null);
});

test('NLB preserves Ada Sampatha groups and separately labelled Suba Dawasak promotions', () => {
  const ada = nlbListing('Ada Sampatha', 'ada-sampatha', '0011',
    balls([['Number-1', '0'], ['Number-2', '5']]) +
    balls([['Number-1', '0'], ['Number-2', '0'], ['Number-3', '5']]) +
    balls([['Number-1', '0'], ['Number-2', '0'], ['Number-3', '0'], ['Number-4', '5'], ['Letter', 'T']]));
  const suba = nlbListing('Suba-dawasak', 'suba-dawasak', '0012',
    balls([['Zodiac', 'LEO'], ['Number-1', '01'], ['Number-2', '02'], ['Number-3', '03']]) +
    '<span>Promotional No. 1</span>' + balls([['Number-1', '0'], ['Number-2', '5']]));
  assert.deepEqual(parseNlbLatest(ada)[0].suggestion.details.number_groups, ['05', '005', '0005']);
  assert.deepEqual(parseNlbLatest(suba)[0].suggestion.details.promotional_draws, [
    { name: 'Promotional No. 1', numbers: ['0', '5'] },
  ]);
});

test('DLB keeps the second-chance image separate and rejects invalid dates', () => {
  const html = `<div class="lot_main_result">
    <h2 class="lot_m_re_heading">Shanida</h2><h3 class="lot_m_re_date">Draw Number - 41 | 2025-Jan-02 Thursday</h3>
    <ul class="result_detail_result">
      <li><h6 class="eng_letter">X</h6></li>
      ${['01', '23', '40', '55'].map((value) => `<li><h6 class="number_circle">${value}</h6></li>`).join('')}
      <li><img src="/front_img/symbol_special.png"><div class="modal-body"><img src="/front_img/second.jpg"></div></li>
    </ul>
    </div>`;
  const [{ suggestion }] = parseDlbLatest(html);
  assert.equal(suggestion.details.special_draw.image_url, 'https://dlb.lk/front_img/second.jpg');
  assert.deepEqual(suggestion.details.winning_numbers, ['01', '23', '40', '55']);
  assert.equal(parseDlbLatest(html.replace('Jan-02', 'Feb-31'))[0].suggestion, null);
});

test('the publishing date switches at 6 p.m. in Sri Lanka', () => {
  assert.equal(defaultPublishingDate(new Date('2025-01-02T18:31:00Z')), '2025-01-02');
  const before = new Date('2025-01-03T12:29:59.500Z');
  const evening = new Date('2025-01-03T12:30:00Z');
  assert.equal(defaultPublishingDate(before), '2025-01-02');
  assert.equal(millisecondsUntilPublishingClockChange(before), 500);
  assert.equal(defaultPublishingDate(evening), '2025-01-03');
  assert.equal(millisecondsUntilPublishingClockChange(evening), 6 * 3600 * 1000);
});

test('DLB archives recognize official zodiac filenames and skip unused number slots', () => {
  const history = (values) => `<tr><td>74 | 2025-Jan-02 Thursday</td><td><ul class="res_allnumber">${values}</ul></td></tr>`;
  const numbers = (values) => values.map((value) => `<li class="res_number">${value}</li>`).join('');
  const lagna = LOTTERIES.find((lottery) => lottery.key === 'dlb-lagna-wasana');
  const waasi = LOTTERIES.find((lottery) => lottery.key === 'dlb-waasi');
  const sign = parseDlbHistory(history('<li><img src="/front_img/1vushchika.png"></li>' +
    numbers(['11', '15', '58', '61'])), lagna)[0];
  const superNumber = parseDlbHistory(history('<li class="res_eng_letter">Z</li>' +
    numbers(['34', '48', '', '02'])), waasi)[0];
  assert.equal(sign.suggestion.details.zodiac_sign, 'Scorpio');
  assert.equal(superNumber.suggestion.details.super_number, '02');
});

test('each zodiac name resolves to its supplied WebP and keeps the stored name canonical', async () => {
  assert.equal(ZODIAC_SIGNS.length, 12);
  for (const sign of ZODIAC_SIGNS) {
    const asset = new URL(`../public/results-assets/zodiac/${encodeURIComponent(sign.sinhala)}.webp`, import.meta.url);
    const bytes = await readFile(asset);
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(getZodiacSign(sign.name.toUpperCase()), sign);
    const { result } = validateDrawResult({
      lottery_key: 'nlb-handahana', draw_date: '2025-01-02', draw_number: 41,
      zodiac_sign: sign.sinhala, winning_numbers: ['01', '02', '03', '04'],
    });
    assert.equal(result.details.zodiac_sign, sign.name);
  }
});

test('NLB can map a zodiac suggestion from a localized image label', () => {
  const html = nlbListing('Handahana', 'handahana', '0041',
    balls([['Zodiac', '<img alt="සිංහ">'], ['Number-1', '01'], ['Number-2', '02'], ['Number-3', '03'], ['Number-4', '04']]));
  const [{ suggestion }] = parseNlbLatest(html);
  assert.equal(suggestion.details.zodiac_sign, 'Leo');
  assert.equal(getZodiacSign(suggestion.details.zodiac_sign).sinhala, 'සිංහ');
});
