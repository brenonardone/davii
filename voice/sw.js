/* Service worker do Davii Voice (pasta voice/). Cache próprio "davii-voice-vN":
   ao ativar, apaga só versões antigas deste app; nunca o cache do Davii (teclado).
   Ao publicar mudanças, aumente a versão. */
const CACHE = 'davii-voice-v2';
const SYNC_PATH = new URL('../sync.js', self.location).pathname;
const ASSETS = ['./', './index.html', '../sync.js', './manifest.json', './icons/icon.svg', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('davii-voice-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // só as páginas do Voice e o módulo de sincronização compartilhado; api.github.com nunca passa por aqui
  if (!url.pathname.startsWith(new URL('./', self.location).pathname) && url.pathname !== SYNC_PATH) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put('./index.html', c)); return r; })
      .catch(() => caches.match('./index.html').then(r => r || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
    return r;
  })));
});
