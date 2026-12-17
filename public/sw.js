/*
 * PROVEN service worker: makes the installed app open instantly and keep working on a poor or lost connection.
 *
 * - Build assets (/_next/static, icons) are content-hashed or versioned, so they are served from cache first.
 * - Pages are fetched from the network first; the last copy of each page is kept so it can still be opened offline.
 * - API calls, sign-in callbacks and React Server Component requests always go to the network: they carry live,
 *   personal data and Next.js handles their failures itself.
 * - Signing out sends "clear-user-data", which drops every cached page.
 *
 * Bump VERSION to discard all caches from earlier releases.
 */
const VERSION = 'v1';
const STATIC_CACHE = `proven-static-${VERSION}`;
const PAGE_CACHE = `proven-pages-${VERSION}`;
const OFFLINE_URL = '/offline';
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/icon.svg'];
const MAX_PAGES = 40;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })));
    // The offline page must work without ever having been visited, so also keep the scripts, styles and fonts it uses.
    const html = await (await cache.match(OFFLINE_URL)).text();
    const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])];
    await Promise.all(assets.map((url) => cache.add(url).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
    await Promise.all((await caches.keys()).filter((key) => key.startsWith('proven-') && !keep.has(key)).map((key) => caches.delete(key)));
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'clear-user-data') event.waitUntil(caches.delete(PAGE_CACHE));
  if (event.data?.type === 'skip-waiting') self.skipWaiting();
});

const isStaticAsset = (url) => url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname === '/icon.svg';
const bypass = (request, url) =>
  url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/') || url.pathname === '/sw.js' ||
  request.headers.has('RSC') || request.headers.has('Next-Router-Prefetch') || url.searchParams.has('_rsc');

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || bypass(request, url)) return;
  if (request.mode === 'navigate') event.respondWith(page(event));
  else if (isStaticAsset(url)) event.respondWith(cacheFirst(request));
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') {
    const copy = response.clone();
    caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
  }
  return response;
}

async function page(event) {
  const { request } = event;
  try {
    const response = (await event.preloadResponse) || (await fetch(request));
    // Keep only complete, same-origin pages that were not redirects (e.g. to /login).
    if (response.ok && response.type === 'basic' && !response.redirected) {
      const copy = response.clone();
      event.waitUntil(remember(request, copy));
    }
    return response;
  } catch {
    const url = new URL(request.url);
    const offline = (await caches.match(OFFLINE_URL)) || new Response('You are offline.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (url.pathname === OFFLINE_URL) return offline;
    const cache = await caches.open(PAGE_CACHE);
    const kept = (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true }));
    if (kept) return kept;
    // Redirect rather than answer in place: Next.js only hydrates a page at its own URL. ?from= lets "Try again" return here.
    return Response.redirect(`${OFFLINE_URL}?from=${encodeURIComponent(url.pathname + url.search)}`, 302);
  }
}

async function remember(request, response) {
  const cache = await caches.open(PAGE_CACHE);
  await cache.put(request, response);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_PAGES)).map((key) => cache.delete(key)));
}
