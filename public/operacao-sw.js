// The operations panel's own service worker (scope /operacao): what makes it installable as an app, apart from
// the site's (sw.js). It keeps only the panel's shell — the page (always fetched first; its last copy only without
// a network), its versioned script and style (?v=…) and icons. Everything under /api always goes to the server:
// players, bets and money are never shown from a stale copy.
const CACHE = 'bet62-ops-v1';
const SHELL = ['/operacao', '/ops/manifest.json', '/ops/icon-192.png?v=1', '/ops/icon-512.png?v=1'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('bet62-ops-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const OFFLINE = `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Bet62 Operação</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0e1116;color:#fff;font-family:system-ui,sans-serif;text-align:center">
<div><p style="font-size:26px;font-weight:800;margin:0">B62 · Operação</p><p>Sem ligação à internet.</p><p style="opacity:.7">O painel precisa de rede: volte a tentar quando estiver ligado.</p></div></body></html>`;

// A versioned file replaces its older versions (same path, another ?v=), so the cache stays small.
async function keep(req, res) {
  const c = await caches.open(CACHE);
  const url = new URL(req.url);
  for (const old of await c.keys()) { const o = new URL(old.url); if (o.pathname === url.pathname && o.search !== url.search) await c.delete(old); }
  await c.put(req, res);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put('/operacao', copy))); }
      return res;
    }).catch(async () => (await caches.match('/operacao')) || new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
    return;
  }
  if (url.pathname.startsWith('/ops/') && url.searchParams.has('v')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(keep(req, copy)); }
      return res;
    })));
  }
});
