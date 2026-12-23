/* Service worker do Davii: funciona offline depois da primeira visita.
   Ao publicar mudanças, aumente a versão abaixo para renovar o cache.
   O Davii Voice (pasta voice/) tem service worker e cache próprios ("davii-voice-…"):
   este arquivo não toca nas páginas dele nem apaga o cache dele. */
const CACHE = 'davii-v8';
const ASSETS = ['./', './index.html', './sync.js', './manifest.json', './icons/icon.svg', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];
const VOICE_PATH = new URL('./voice/', self.location).pathname;
const isOwnCache = k => /^davii-v\d+$/.test(k);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => isOwnCache(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // api.github.com (sincronização) nunca passa por aqui
  if (url.pathname.startsWith(VOICE_PATH)) return; // Davii Voice: outro app
  if (req.mode === 'navigate') {
    // rede primeiro (pega atualizações), cache se estiver offline
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put('./index.html', c)); return r; })
      .catch(() => caches.match('./index.html').then(r => r || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
    return r;
  })));
});
