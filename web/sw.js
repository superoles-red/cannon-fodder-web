// A complete, versioned shell per site. Retail files and personal play
// links never enter Cache Storage. A new worker waits for open games to exit.
const prefix = 'openfodder-' + self.registration.scope + '-';
const cacheName = prefix + 'camp-7';
const root = new URL('./', self.registration.scope).href;
const assets = [
  './', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'style.css?v=7', 'panel.woff', 'title.png', 'briefing-frame.png', 'localization.js?v=6',
  'phone.js?v=7', 'career.js?v=6', 'campaign-ui.js?v=7', 'packages.js', 'input.js?v=7', 'app.js?v=7',
  'engine/OpenFodder.js?v=7', 'engine/OpenFodder.wasm?v=7', 'engine/OpenFodder.data?v=7'
].map(path => new URL(path, root).href);
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  await cache.addAll(assets.map(url => new Request(url, {cache: 'reload'})));
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (event.request.mode === 'navigate') url.search = url.hash = '';
  if (!assets.includes(url.href)) return;
  event.respondWith(caches.open(cacheName).then(async cache =>
    await cache.match(url.href) || fetch(event.request)));
});
