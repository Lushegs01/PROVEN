// Jooble REST API adapter: turns Jooble search results into PROVEN external listings.
// Plain JavaScript so the worker (Node and the Supabase Edge Function) and the unit tests share it.
// API: POST {JOOBLE_API_URL}{key} with {keywords, location, page, ResultOnPage}; responds {totalCount, jobs: [...]}.
// A key only covers the country of the Jooble site it was issued on.

export const DEFAULT_API_URL = 'https://jooble.org/api/';
export const DEFAULT_KEYWORDS = ['internship', 'SIWES', 'industrial training', 'graduate trainee', 'entry level'];
export const DEFAULT_LOCATION = 'Nigeria';
/** Searches per sync are capped so four syncs a day stay far below the free plan's 100 requests a day. */
export const MAX_SEARCHES = 5;
export const RESULTS_PER_SEARCH = 50;
/** Minutes between successful syncs (four a day). */
export const SYNC_EVERY_MINUTES = 360;

const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'"};

/** Plain text from a snippet that may contain HTML tags and entities. */
export function plainText(value, max = 600) {
  const text = String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (whole, name) => {
      const key = name.toLowerCase();
      if (key in ENTITIES) return ENTITIES[key];
      const code = key.startsWith('#x') ? parseInt(key.slice(2), 16) : key.startsWith('#') ? parseInt(key.slice(1), 10) : NaN;
      return Number.isFinite(code) && code > 31 && code < 0x110000 ? String.fromCodePoint(code) : whole;
    })
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** The PROVEN opportunity type a listing most likely is, or '' when it is not clear. */
export function guessType(text) {
  const t = String(text ?? '');
  if (/\bsiwes\b/i.test(t)) return 'SIWES';
  if (/industrial (training|attachment)/i.test(t)) return 'Industrial training';
  if (/\bintern(s|ship|ships)?\b/i.test(t)) return 'Internship';
  if (/\bapprentice(ship)?s?\b/i.test(t)) return 'Apprenticeship';
  if (/graduate trainee|\btrainee\b/i.test(t)) return 'Graduate trainee';
  if (/\bfellowship\b/i.test(t)) return 'Fellowship';
  if (/entry[- ]level|\bjunior\b/i.test(t)) return 'Entry-level employment';
  return '';
}

export function guessWorkMode(text) {
  const t = String(text ?? '');
  if (/\bhybrid\b/i.test(t)) return 'Hybrid';
  if (/\bremote\b|work from home/i.test(t)) return 'Remote';
  return '';
}

/** Jooble's `updated` ("2023-09-15T12:55:35.3870000", no zone) as an ISO time, or null. */
export function parseUpdated(value) {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/.exec(String(value ?? ''));
  if (!match) return null;
  const date = new Date(`${match[1]}Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function safeUrl(value) {
  try {
    const url = new URL(String(value ?? ''));
    return url.protocol === 'https:' && url.href.length <= 2000 ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * @typedef {{external_id: string, title: string, company: string, location: string, snippet: string, salary: string,
 *   type: string, work_mode: string, url: string, posted_at: string | null}} ExternalItem
 */

/**
 * One Jooble job as an external listing, or null when it lacks an id, title or safe https link.
 * @param {any} job
 * @returns {ExternalItem | null}
 */
export function mapJob(job) {
  const id = job?.id == null ? '' : String(job.id).trim();
  const title = plainText(job?.title, 300);
  const url = safeUrl(job?.link);
  if (!id || id.length > 200 || !title || !url) return null;
  const snippet = plainText(job?.snippet, 600);
  const location = plainText(job?.location, 200);
  return {
    external_id: id,
    title,
    company: plainText(job?.company, 200),
    location,
    snippet,
    salary: plainText(job?.salary, 120),
    type: guessType(`${title} ${snippet}`),
    work_mode: guessWorkMode(`${title} ${location}`),
    url,
    posted_at: parseUpdated(job?.updated),
  };
}

/**
 * The API address the key is sent to, always ending in "/", or null when JOOBLE_API_URL is not a plain https address.
 * Accepts the address with or without its trailing slash (https://ng.jooble.org/api or https://ng.jooble.org/api/).
 */
export function apiBase(value) {
  const text = String(value ?? '').trim();
  if (!text) return DEFAULT_API_URL;
  try {
    const url = new URL(text);
    if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password) return null;
    return `${url.origin}${url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`}`;
  } catch {
    return null;
  }
}

/** Search settings from the environment, with safe defaults. `url` is null when JOOBLE_API_URL is unusable. */
export function joobleSettings(env) {
  const keywords = String(env.JOOBLE_KEYWORDS ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter((k) => k && k.length <= 80);
  return {
    url: apiBase(env.JOOBLE_API_URL),
    keywords: (keywords.length ? keywords : DEFAULT_KEYWORDS).slice(0, MAX_SEARCHES),
    location: String(env.JOOBLE_LOCATION || DEFAULT_LOCATION).trim().slice(0, 120) || DEFAULT_LOCATION,
  };
}

/**
 * Fetches every configured search. Stops early when Jooble reports the daily limit or a bad key.
 * `host` and `searches` (status and job count per search, never the key) make an empty refresh diagnosable.
 * @param {Record<string, string | undefined>} env
 * @param {(url: string, init: RequestInit) => Promise<Response>} fetchImpl
 * @returns {Promise<{items: ExternalItem[], complete: boolean, error: string | null, host: string | null, searches: {keywords: string, status: number | null, jobs: number}[]}>}
 */
export async function fetchJooble(env, fetchImpl) {
  const settings = joobleSettings(env);
  /** @type {{keywords: string, status: number | null, jobs: number}[]} */
  const searches = [];
  if (!settings.url) return {items: [], complete: false, error: 'JOOBLE_API_URL is not a valid https address', host: null, searches};
  const host = new URL(settings.url).host;
  const endpoint = `${settings.url}${encodeURIComponent(String(env.JOOBLE_API_KEY ?? '').trim())}`;
  const found = new Map();
  let error = null;
  const done = (extra) => ({items: [...found.values()], host, searches, ...extra});
  for (const keywords of settings.keywords) {
    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({keywords, location: settings.location, page: 1, ResultOnPage: RESULTS_PER_SEARCH}),
        signal: AbortSignal.timeout(20000),
      });
    } catch (e) {
      searches.push({keywords, status: null, jobs: 0});
      error = `Jooble request failed: ${e instanceof Error ? e.message : 'network error'}`.slice(0, 200);
      continue;
    }
    searches.push({keywords, status: response.status, jobs: 0});
    if (response.status === 403) return done({complete: false, error: 'Jooble rejected the API key (403)'});
    if (response.status === 429) return done({complete: false, error: 'Jooble daily request limit reached (429)'});
    if (!response.ok) {
      error = `Jooble returned ${response.status}`;
      continue;
    }
    let body;
    try {
      body = await response.json();
    } catch {
      error = 'Jooble returned an unreadable response';
      continue;
    }
    const jobs = Array.isArray(body?.jobs) ? body.jobs : [];
    searches[searches.length - 1].jobs = jobs.length;
    for (const job of jobs) {
      const item = mapJob(job);
      if (item && !found.has(item.external_id)) found.set(item.external_id, item);
    }
  }
  return done({complete: error === null, error});
}
