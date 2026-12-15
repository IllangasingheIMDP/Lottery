import { existsSync } from 'node:fs';
import {
  DLB_RESULTS, NLB_RESULTS, nlbSlug, parseDlbHistory, parseDlbLatest, parseNlbHistory, parseNlbLatest,
} from './official-result-parsers.mjs';

const DLB_HISTORY = 'https://dlb.lk/result/pagination_re';
const timeout = 7500;
const inFlight = new Map();
let recent;

async function dlbPage(url, body) {
  const response = await fetch(url, {
    body,
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw new Error(`DLB HTTP ${response.status}`);
  return response.text();
}

async function launchBrowser() {
  const { chromium } = await import('playwright-core');
  const installed = process.env.LOTTERY_CHROME_PATH || [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find((path) => existsSync(path));
  if (installed) return chromium.launch({ executablePath: installed, headless: true, timeout });

  const { default: packaged } = await import('@sparticuz/chromium');
  return chromium.launch({ executablePath: await packaged.executablePath(), args: packaged.args, headless: true, timeout });
}

async function recentDraws(latest, date, history) {
  if (!latest.some((entry) => entry.date)) throw new Error('No recognized draw listings');
  const matching = latest.filter((entry) => entry.date === date || !entry.date);
  const newer = latest.filter((entry) => entry.date > date);
  const missing = new Set();

  // The first archive page is enough for recent catch-up runs. Limit simultaneous requests to each board.
  for (let start = 0; start < newer.length; start += 3) {
    const batch = newer.slice(start, start + 3);
    const archived = await Promise.allSettled(batch.map(history));
    archived.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        matching.push(...result.value.filter((entry) => entry.date === date));
      } else {
        missing.add(batch[index].lottery.name);
      }
    });
  }

  const suggestions = new Map();
  for (const { lottery, suggestion } of matching) {
    if (suggestion) suggestions.set(`${lottery.key}:${suggestion.draw_number}`, suggestion);
    else missing.add(lottery.name);
  }
  return { suggestions: [...suggestions.values()], needsReview: [...missing] };
}

async function dlbDraws(date) {
  const latest = parseDlbLatest(await dlbPage(DLB_RESULTS));
  return recentDraws(latest, date, async ({ lottery, lotteryId, resultId }) => {
    if (!lotteryId || !resultId) throw new Error('DLB archive link missing');
    const body = new URLSearchParams({ pageId: '0', lotteryID: lotteryId, resultID: resultId, lastsegment: 'en' });
    const archive = parseDlbHistory(await dlbPage(DLB_HISTORY, body), lottery);
    if (!archive.length) throw new Error('DLB archive results missing');
    return archive;
  });
}

async function nlbDraws(date) {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      const official = url.protocol === 'https:' && ['www.nlb.lk', 'nlb.lk'].includes(url.host);
      return official && ['document', 'script'].includes(route.request().resourceType()) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    await page.goto(NLB_RESULTS, { waitUntil: 'commit', timeout });
    await page.locator('ul.res > li.lbox .BB').first().waitFor({ state: 'attached', timeout: 10000 });
    const latest = parseNlbLatest(await page.content());
    return await recentDraws(latest, date, async ({ lottery }) => {
      const url = `${NLB_RESULTS}/${nlbSlug(lottery)}`;
      const reply = await context.request.get(url, { timeout, maxRedirects: 0 });
      if (!reply.ok()) throw new Error(`NLB archive HTTP ${reply.status()}`);
      const archive = parseNlbHistory(await reply.text(), lottery);
      if (!archive.length) throw new Error('NLB archive results missing');
      return archive;
    });
  } finally {
    await browser.close();
  }
}

export function getOfficialSuggestions(date) {
  if (recent?.date === date && Date.now() < recent.until) return Promise.resolve(recent.data);
  if (inFlight.has(date)) return inFlight.get(date);

  const boards = [['DLB', dlbDraws], ['NLB', nlbDraws]];
  const pending = Promise.allSettled(boards.map(([, fetchDraws]) => fetchDraws(date))).then((results) => {
    const data = { boards: {}, suggestions: [] };
    results.forEach((outcome, index) => {
      const [board] = boards[index];
      if (outcome.status === 'fulfilled') {
        const { suggestions, needsReview } = outcome.value;
        data.suggestions.push(...suggestions);
        data.boards[board] = { count: suggestions.length, needsReview };
      } else {
        console.error(`Official ${board} results unavailable`, outcome.reason?.message);
        data.boards[board] = { error: 'Unable to read the official results. Try again or enter them manually.' };
      }
    });
    if (results.every((result) => result.status === 'fulfilled' && result.value.suggestions.length)) {
      recent = { date, data, until: Date.now() + 20_000 };
    }
    return data;
  }).finally(() => inFlight.delete(date));

  inFlight.set(date, pending);
  return pending;
}
