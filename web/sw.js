// Public shell only. Never cache a personal URL, campaign ZIP or progress.
const version = '12';
const prefix = 'openfodder-' + self.registration.scope + '-';
const root = self.registration.scope;
const files = {
  'index.html': '64UTO5+KMxPeczC+6sK0rqPdPtu2M4g3cVCtpUXvUZg=',
  'manifest.webmanifest': 'MXI7uv57yonElK4R7VyNr8WjFSpiZxPoGlR+3ic5R+Q=',
  'icon-192.png': 'EDK+k89y0GA3nQ05FLKT47ay6XGPeMcCcB9taGHglQ0=',
  'icon-512.png': 'd4zXEm33moA1LND81sp0p7WGe9O8F0TtYWiDKGl2/GA=',
  'style.css?v=12': 'e5YBZZVlGbsFy4OlHWt62mLTPN6WEmPotZvmkDdqODw=',
  'panel.woff': 'f00fppOrmSVkgRI331Y3I9Mgab8RoaxQEGWsnKcaIJg=',
  'title.png': 'IUZo+BB+sQcuxhxtO6GUPunweRaxkpEGwUAChqIGXCE=',
  'briefing-frame.png': 'EZDH2CdH/8MtONrWDOCow+5nNCMxk/6ENZWLsx8FksI=',
  'localization.js?v=6': 'MWqFrno/R6GnkN0QU3ZcQxt7YDl4kN5rDAgq9IyCCp0=',
  'phone.js?v=12': 'oyMRJxTYL8IN8ggEsd6TVq2q5rcNPx64QmWmf3MtJCI=',
  'career.js?v=12': 'cE2v+0PxLULMsRreiXUceiJYC2a86LYlYvUQojFqLQw=',
  'campaign-ui.js?v=12': 'wG4MVzBDiWiZqZqjss9IKuc7h+jetpwOySAesW81w34=',
  'packages.js': 'Qd8Elj+CA2xDB52OcX7wMXSEXovUpHPIfKHVCuwwFWk=',
  'input.js?v=12': 'yKXRw1sgAAmH4FOUrNMVlIGFUCX8PqrUwPbsAn9f7jg=',
  'update.js?v=12': '0muvRuOJ8eYR1Py38y3k2knFrI0byYDvLzjMtikIME8=',
  'app.js?v=12': 'KJm20vY6bNhvjQF9SluoIIuuycgLmupBOPrRYVcaBE0=',
  'engine/OpenFodder.js?v=12': 'hbmaRcrFPzFkL3cPVnVq+IqMPZUEjF6k8Y9MSRPbrno=',
  'engine/OpenFodder.wasm?v=12': 'z/58sw9X7StivQNDpwRPBgJl7vwo30MRgBopnLGKRAk=',
  'engine/OpenFodder.data?v=12': 'H0+jzX41iw/1x4KbjSV9Yd6B9hlnaxFTid+r6vf5KrU='
};
const cacheName = prefix + 'mobile-' + version + '-15363cca33a1';
const assets = new Map(Object.keys(files).map(name => [new URL(name,root).href, files[name]]));
function request(url) {
  return new Request(url, {cache:'reload', integrity:'sha256-'+assets.get(url)});
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  // addAll commits the entire response set only after every fetch succeeds.
  await cache.addAll(Array.from(assets.keys(),request));
})()));
async function verify() {
  const cache=await caches.open(cacheName);
  const repair=[];
  for (const [url,hash] of assets) {
    const entry=await cache.match(url);
    if (entry) {
      const digest=await crypto.subtle.digest('SHA-256',await entry.arrayBuffer());
      if (btoa(String.fromCharCode(...new Uint8Array(digest)))===hash) continue;
    }
    repair.push(request(url));
  }
  if (repair.length) await cache.addAll(repair);
  return {version,repaired:repair.length};
}
self.addEventListener('message',event=>{
  if (event.data==='apply') event.waitUntil(self.skipWaiting());
  if (event.data==='verify' && event.ports[0])
    event.waitUntil(verify().then(status=>event.ports[0].postMessage(status),
      ()=>event.ports[0].postMessage(null)));
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name!==cacheName) await caches.delete(name);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  if (event.request.method!=='GET') return;
  const url=new URL(event.request.url);
  if (event.request.mode==='navigate') {
    url.search=url.hash='';
    if (url.href===root) url.pathname+='index.html';
  }
  if (!assets.has(url.href)) return;
  event.respondWith(caches.open(cacheName).then(async cache=>
    await cache.match(url.href) || fetch(request(url.href))));
});
