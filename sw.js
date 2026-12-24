/* Action Project PRO service worker (v1.09, v1.18 walk.html): lets the app open with no signal.
   - The app files (index.html, js/, css/, Firebase SDK) are saved on the device.
     Pages always try the network first (4 s), so a signal always gets you the newest version; no signal uses the saved copy.
   - js/ and css/ files carry ?v=<version>, so each one is saved once per version and read from the device first (fast, and never stale).
   - Job data is NOT handled here: Firestore keeps its own copy on the device, so jobs and material lists open offline.
   - Files opened from Firebase Storage (quote letters, prints, PDFs) are saved as you open them, newest 60 kept, so opened files still open offline.
   Registered as sw.js?v=<app version>: a new version installs a new worker and drops the old version's saved files.
   v1.15: the big tools that rarely change (Firebase SDK, PDF tools, letter fonts, icons: the LIBS list) are kept in their own
   store, ap-libs-<LIBS_REV>, which a new app version does NOT drop. So an update downloads the app's own js/ and css/ files
   (about 0.6 MB) and not those tools again (about 2 MB more). A replaced file under sdk/ or icons/ still reaches every
   device: each one is checked against the site in the background when it is used. Bump LIBS_REV only to force a clean start. */
const V = new URL(self.location.href).searchParams.get('v') || 'dev';
const LIBS_REV = '1';
const SHELL = 'ap-shell-' + V, LIBS = 'ap-libs-' + LIBS_REV, RUNTIME = 'ap-runtime', FILES = 'ap-files', MAX_FILES = 60, MAX_FILE_BYTES = 40 * 1024 * 1024;
const OPTIONAL = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon.png', 'icons/billing-logo.jpg',
  'sdk/firebase-app-compat.js', 'sdk/firebase-auth-compat.js', 'sdk/firebase-firestore-compat.js', 'sdk/firebase-storage-compat.js',
  'sdk/pdf-lib.min.js', 'sdk/fontkit.umd.min.js', 'sdk/pdfjs/pdf.min.js', 'sdk/pdfjs/pdf.worker.min.js',
  'sdk/fonts/LiberationSans-Regular.ttf', 'sdk/fonts/LiberationSans-Bold.ttf', 'sdk/fonts/LiberationSerif-Regular.ttf', 'sdk/fonts/LiberationSerif-Bold.ttf'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    const res = await fetch('index.html', { cache: 'reload' });
    if (!res.ok) throw new Error('index.html ' + res.status);
    const html = await res.clone().text();
    await c.put('index.html', res);
    const need = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m => m[1]);
    await Promise.all(need.map(u => c.add(new Request(u, { cache: 'reload' }))));       // any miss fails the install; the old worker stays
    await c.add(new Request('walk.html', { cache: 'reload' })).catch(() => {});         // v1.18 the crew's walkthrough page; the files it loads are in the list above
    const libs = await caches.open(LIBS);                                               // only what this device doesn't have yet
    await Promise.all(OPTIONAL.map(async u => { if (!(await libs.match(u))) await libs.add(new Request(u, { cache: 'reload' })).catch(() => {}); }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if ((k.startsWith('ap-shell-') && k !== SHELL) || (k.startsWith('ap-libs-') && k !== LIBS)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), ms))]);

async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1. the page itself: network first, saved copy when there is no signal
  //    v1.18: the crew's walkthrough page (walk.html) is saved under its own name. Before this every page was saved as
  //    index.html, so opening a walkthrough link replaced the saved app, and the link could not open with no signal.
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    const page = /\/walk\.html$/.test(url.pathname) ? 'walk.html' : 'index.html';
    e.respondWith((async () => {
      try {
        const res = await withTimeout(fetch(req), 4000);
        if (res.ok && !/oobCode/.test(url.search)) { const c = await caches.open(SHELL); c.put(page, res.clone()); }
        return res;
      } catch (_) {
        const hit = await caches.match(page);
        return hit || new Response('Offline, and the app is not saved on this device yet. Open it once with a signal.', { status: 503, headers: { 'content-type': 'text/plain' } });
      }
    })());
    return;
  }

  // 2. our own files
  if (url.origin === self.location.origin) {
    if (url.searchParams.has('chk')) return;                        // the update banner's version check must hit the network
    const versioned = url.searchParams.has('v');
    e.respondWith((async () => {
      const libs = versioned ? null : await caches.open(LIBS), lib = libs && await libs.match(req, { ignoreSearch: true });
      const hit = lib || await caches.match(req, { ignoreSearch: !versioned });
      if (versioned && hit) return hit;                             // js/css of this version: saved copy first
      const net = fetch(req).then(async res => {
        if (res.ok) { const c = versioned ? await caches.open(SHELL) : lib ? libs : await caches.open(RUNTIME); c.put(req, res.clone()); }   // a tool from the LIBS store is refreshed in place
        return res;
      });
      if (hit) { net.catch(() => {}); return hit; }                 // sdk, icons: saved copy now, refresh in the background
      return net;
    })());
    return;
  }

  // 3. fonts: saved copy first, refreshed in the background
  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open(RUNTIME), hit = await c.match(req);
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; });
      if (hit) { net.catch(() => {}); return hit; }
      return net;
    })());
    return;
  }

  // 4. files opened from Firebase Storage: network first, saved copy when there is no signal
  if (url.hostname === 'firebasestorage.googleapis.com') {
    e.respondWith((async () => {
      const c = await caches.open(FILES);
      try {
        const res = await fetch(req);
        const len = +res.headers.get('content-length') || 0;
        if (res.status === 200 && res.type !== 'opaque' && len < MAX_FILE_BYTES) { await c.delete(req); await c.put(req, res.clone()); trim(c, MAX_FILES); }
        return res;
      } catch (err) {
        const hit = await c.match(req);
        if (hit) return hit;
        throw err;
      }
    })());
  }
});

self.addEventListener('message', e => {
  if (e.data === 'ping' && e.source) e.source.postMessage({ type: 'sw', version: V });
});
