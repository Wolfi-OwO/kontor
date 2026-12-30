// Keeps the app shell usable offline. Network first for pages, so a new release is picked up on the next load and an
// old build cannot get stuck. Nothing under /api/ or /p/ is ever stored: that is signed-in or customer data.
const CACHE = 'kontor-shell-v1';

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then(async (cache) => {
        const shell = await fetch('/', { cache: 'no-store' });
        const html = await shell.clone().text();
        await cache.put('/', shell);
        const first = [...html.matchAll(/(?:src|href)="(\/(?:assets\/[^"]+|theme-init\.js))"/g)].map((m) => m[1]);
        // Screens are loaded on demand, so the entry file is the only list of them: store all, or a screen
        // never opened before would fail offline.
        const code = await Promise.all(first.filter((f) => f.endsWith('.js')).map((f) => fetch(f).then((r) => r.text())));
        // The bundle names them as "./Name-hash.js" (imports) and "assets/Name-hash.css" (preload list).
        const rest = code.flatMap((c) => [...c.matchAll(/["'`](?:\.\/|\/?assets\/)([\w.-]+\.(?:js|css))["'`]/g)].map((m) => `/assets/${m[1]}`));
        await cache.addAll([...new Set([...first, ...rest])].filter((f) => !f.includes('demo-fixture')));
    }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== location.origin || /^\/(api|p)\//.test(url.pathname)) return;
    const keep = (key, response) => {
        if (response.ok) { const copy = response.clone(); event.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy))); }
        return response;
    };
    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).then((r) => keep('/', r), () => caches.match('/')));
    } else if (url.pathname.startsWith('/assets/')) {
        // Built files carry a content hash in their name, so a stored one is never out of date.
        event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((r) => keep(request, r))));
    }
});
