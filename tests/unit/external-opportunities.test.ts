import {describe, expect, it} from 'vitest';
import {apiBase, fetchJooble, guessType, guessWorkMode, joobleSettings, mapJob, parseUpdated, plainText, DEFAULT_KEYWORDS} from '../../src/lib/external/jooble.js';
import {syncExternalOpportunities} from '../../scripts/worker-core.mjs';
import {beforeExternalCursorFilter, decodeExternalCursor, encodeExternalCursor, externalQuery, listedAgo, readFilters, sourceName} from '../../src/lib/opportunities';

const job = {id: 123, title: 'Engineering <b>Intern</b>', location: 'Lagos', snippet: 'Join our&nbsp;team &amp; learn&#39;s <br/>fast.', salary: '150,000 NGN', source: 'jooble', type: 'Full-time', link: 'https://ng.jooble.org/jdp/123', company: 'Acme &amp; Co', updated: '2026-12-20T09:15:00.3870000'};
const quiet = {log: () => {}, error: () => {}};

describe('Jooble adapter', () => {
  it('maps a job to a plain-text listing with a guessed type', () => {
    expect(mapJob(job)).toEqual({external_id: '123', title: 'Engineering Intern', company: 'Acme & Co', location: 'Lagos', snippet: "Join our team & learn's fast.", salary: '150,000 NGN', type: 'Internship', work_mode: '', url: 'https://ng.jooble.org/jdp/123', posted_at: '2026-12-20T09:15:00.000Z'});
  });
  it('drops jobs without an id, a title or a safe https link', () => {
    expect(mapJob({...job, link: 'javascript:alert(1)'})).toBeNull();
    expect(mapJob({...job, link: 'http://jooble.org/jdp/1'})).toBeNull();
    expect(mapJob({...job, id: undefined})).toBeNull();
    expect(mapJob({...job, title: '<b></b>'})).toBeNull();
    expect(mapJob(null)).toBeNull();
  });
  it('guesses types and work modes from wording, or leaves them blank', () => {
    expect(guessType('SIWES student placement')).toBe('SIWES');
    expect(guessType('Industrial attachment for engineering students')).toBe('Industrial training');
    expect(guessType('Summer interns wanted')).toBe('Internship');
    expect(guessType('Graduate Trainee Programme 2027')).toBe('Graduate trainee');
    expect(guessType('Junior accountant')).toBe('Entry-level employment');
    expect(guessType('Internal auditor')).toBe('');
    expect(guessWorkMode('Remote, Nigeria')).toBe('Remote');
    expect(guessWorkMode('Hybrid - Abuja')).toBe('Hybrid');
    expect(guessWorkMode('Lagos')).toBe('');
  });
  it('reads dates and text defensively', () => {
    expect(parseUpdated('not a date')).toBeNull();
    expect(parseUpdated(undefined)).toBeNull();
    expect(plainText('a'.repeat(700)).length).toBe(600);
    expect(plainText('&bogus; &#0; ok')).toBe('&bogus; &#0; ok');
  });
  it('uses safe defaults and caps the searches per sync', () => {
    expect(joobleSettings({})).toEqual({url: 'https://jooble.org/api/', keywords: DEFAULT_KEYWORDS, location: 'Nigeria'});
    const s = joobleSettings({JOOBLE_API_URL: 'http://insecure/api/', JOOBLE_KEYWORDS: 'a, b, , c, d, e, f, g', JOOBLE_LOCATION: 'Lagos'});
    expect(s.url).toBeNull();
    expect(apiBase('https://ng.jooble.org/api')).toBe('https://ng.jooble.org/api/');
    expect(apiBase(' https://ng.jooble.org/api/ ')).toBe('https://ng.jooble.org/api/');
    expect(apiBase('')).toBe('https://jooble.org/api/');
    expect(apiBase('https://ng.jooble.org/api?x=1')).toBeNull();
    expect(apiBase('not a url')).toBeNull();
    expect(s.keywords).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(s.location).toBe('Lagos');
  });
  it('posts each search with the key in the path and merges duplicate jobs', async () => {
    const calls: [string, RequestInit][] = [];
    const result = await fetchJooble({JOOBLE_API_KEY: 'k/1', JOOBLE_KEYWORDS: 'intern, trainee'}, async (url: string, init: RequestInit) => (calls.push([url, init]), Response.json({totalCount: 2, jobs: [job, {...job, id: 124, link: 'https://ng.jooble.org/jdp/124'}]})));
    expect(calls.map(([url]) => url)).toEqual(['https://jooble.org/api/k%2F1', 'https://jooble.org/api/k%2F1']);
    expect(JSON.parse(String(calls[0][1].body))).toEqual({keywords: 'intern', location: 'Nigeria', page: 1, ResultOnPage: 50});
    expect(result.items.map((i) => i.external_id)).toEqual(['123', '124']);
    expect(result).toMatchObject({complete: true, error: null, host: 'jooble.org', searches: [{keywords: 'intern', status: 200, jobs: 2}, {keywords: 'trainee', status: 200, jobs: 2}]});
  });
  it('sends the key to the configured country address, with or without its trailing slash', async () => {
    const urls: string[] = [];
    const r = await fetchJooble({JOOBLE_API_KEY: ' k ', JOOBLE_API_URL: 'https://ng.jooble.org/api', JOOBLE_KEYWORDS: 'intern'}, async (url: string) => (urls.push(url), Response.json({jobs: []})));
    expect(urls).toEqual(['https://ng.jooble.org/api/k']);
    expect(r).toMatchObject({host: 'ng.jooble.org', complete: true, searches: [{keywords: 'intern', status: 200, jobs: 0}]});
  });
  it('reports an unusable address instead of falling back to another country', async () => {
    const r = await fetchJooble({JOOBLE_API_KEY: 'k', JOOBLE_API_URL: 'ng.jooble.org/api'}, async () => { throw new Error('must not fetch'); });
    expect(r).toMatchObject({complete: false, error: 'JOOBLE_API_URL is not a valid https address', items: []});
  });
  it('stops at a rejected key or the daily limit, and marks other failures incomplete', async () => {
    let n = 0;
    const limited = await fetchJooble({JOOBLE_API_KEY: 'k'}, async () => (n++, new Response('', {status: 429})));
    expect(n).toBe(1);
    expect(limited).toMatchObject({complete: false, error: 'Jooble daily request limit reached (429)'});
    expect((await fetchJooble({JOOBLE_API_KEY: 'k'}, async () => new Response('', {status: 403}))).error).toBe('Jooble rejected the API key (403)');
    let call = 0;
    const partial = await fetchJooble({JOOBLE_API_KEY: 'k', JOOBLE_KEYWORDS: 'a, b'}, async () => (call++ === 0 ? new Response('', {status: 500}) : Response.json({jobs: [job]})));
    expect(partial).toMatchObject({complete: false, error: 'Jooble returned 500'});
    expect(partial.items).toHaveLength(1);
  });
});

describe('outside listing sync', () => {
  function db(claimed: boolean) {
    const rpc: [string, Record<string, unknown>][] = [];
    return {rpc, client: {rpc: async (name: string, args: Record<string, unknown>) => (rpc.push([name, args]), {data: name === 'claim_external_sync' ? claimed : 1, error: null})}};
  }
  it('does nothing without a Jooble key or when a sync is not due', async () => {
    const a = db(true);
    expect(await syncExternalOpportunities({db: a.client, env: {}, log: quiet})).toBeNull();
    expect(a.rpc).toEqual([]);
    const b = db(false);
    expect(await syncExternalOpportunities({db: b.client, env: {JOOBLE_API_KEY: 'k'}, log: quiet, fetch: async () => { throw new Error('must not fetch'); }})).toBeNull();
    expect(b.rpc.map(([n]) => n)).toEqual(['claim_external_sync']);
  });
  it('stores what it fetched, and records a failure without discarding listings', async () => {
    const ok = db(true);
    await syncExternalOpportunities({db: ok.client, env: {JOOBLE_API_KEY: 'k', JOOBLE_KEYWORDS: 'intern'}, log: quiet, fetch: async () => Response.json({jobs: [job]})});
    expect(ok.rpc.map(([n]) => n)).toEqual(['claim_external_sync', 'store_external_opportunities']);
    expect(ok.rpc[1][1]).toMatchObject({src: 'jooble', complete: true});
    const failed = db(true);
    await syncExternalOpportunities({db: failed.client, env: {JOOBLE_API_KEY: 'k'}, log: quiet, fetch: async () => new Response('', {status: 403})});
    expect(failed.rpc.map(([n]) => n)).toEqual(['claim_external_sync', 'record_external_sync_failure']);
  });
});

describe('outside listing page helpers', () => {
  it('builds the external view query without filters that do not apply', () => {
    const f = readFilters({q: 'data', type: 'Internship', discipline: 'Eng', level: 'HND', saved: '1', location: 'Lagos'});
    expect(externalQuery(f)).toBe('?source=external&q=data&type=Internship&location=Lagos');
    expect(externalQuery(readFilters({}), 'c')).toBe('?source=external&after=c');
  });
  it('pages newest first with an exact cursor', () => {
    const row = {listed_at: '2026-12-20T09:15:00.123Z', id: '0b5e8d2c-1f3a-4b6c-9d7e-8f9a0b1c2d3e'};
    const c = decodeExternalCursor(encodeExternalCursor(row));
    expect(c).toEqual(row);
    expect(beforeExternalCursorFilter(c!)).toBe(`listed_at.lt."${row.listed_at}",and(listed_at.eq."${row.listed_at}",id.lt.${row.id})`);
    expect(decodeExternalCursor('garbage')).toBeNull();
  });
  it('labels listings', () => {
    const now = new Date('2026-12-21T12:00:00Z');
    expect(listedAgo('2026-12-21T08:00:00Z', now)).toBe('Listed today');
    expect(listedAgo('2026-12-20T08:00:00Z', now)).toBe('Listed yesterday');
    expect(listedAgo('2026-12-16T08:00:00Z', now)).toBe('Listed 5 days ago');
    expect(sourceName('jooble')).toBe('Jooble');
  });
});
