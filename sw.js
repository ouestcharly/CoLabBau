// CoLabBau : copie locale de l'interface pour l'appli installée (réseau d'abord, copie en secours).
const C = 'colabbau-v38';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && !/\.(ifc|glb|gltf)$/i.test(u.pathname)) { const c = r.clone(); caches.open(C).then(x => x.put(e.request, c)); }
    return r;
  }).catch(async () => {
    // hors ligne ou réseau instable : copie gardée (même sans les paramètres du lien), sinon la page d'accueil gardée, sinon nouvel essai réseau
    const c = await caches.match(e.request, { ignoreSearch: true });
    if (c) return c;
    if (e.request.mode === 'navigate') {
      const h = (await caches.match('./', { ignoreSearch: true })) || (await caches.match('index.html', { ignoreSearch: true }));
      if (h) return h;
    }
    return fetch(e.request);
  }));
});
