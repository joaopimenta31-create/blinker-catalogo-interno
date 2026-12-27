/* CORE is populated at build time. Offline is explicitly enabled on this device. */
const CONFIG = 'blinker-offline-config-v1';
const PREFIX = 'blinker-offline-data-';
const MARKER = '/__blinker_offline_state__';
let changing = false;
async function state() {
  const cache = await caches.open(CONFIG);
  const response = await cache.match(MARKER);
  return response ? response.json() : null;
}
async function clearData() {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) || name === CONFIG) await caches.delete(name);
}
function safe(response, url) {
  if (!response.ok || response.redirected || new URL(response.url).origin !== self.location.origin) return false;
  const type = response.headers.get('content-type') || '';
  if (url.pathname === '/') return type.includes('text/html');
  return !type.includes('text/html');
}
function staticAsset(url) {
  return url.origin === self.location.origin &&
    /^(?:\/(?:assets|catalogs|data|pesquisa|tema|pwa)\/|\/[^/]+\.(?:js|css)$)/.test(url.pathname) &&
    /\.(?:js|css|json|webp|png|jpe?g|woff2?|ttf|svg|webmanifest)$/i.test(url.pathname);
}
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  const port = event.ports[0];
  if (!port) return;
  event.waitUntil((async () => {
    let acquired = false;
    try {
      if (event.data === 'status') { port.postMessage({ok:true,state:await state()}); return; }
      if (changing) throw Error('A operação anterior ainda está a decorrer.');
      changing = acquired = true;
      if (event.data === 'clear') {
        await clearData(); port.postMessage({ok:true}); return;
      }
      if (event.data !== 'save') throw Error('Comando desconhecido.');
      const name = PREFIX + Date.now();
      const cache = await caches.open(name);
      try {
        for (const path of CORE) {
          const url = new URL(path, self.location.origin);
          const response = await fetch(url, {cache:'reload',credentials:'same-origin',redirect:'follow'});
          if (!safe(response,url)) throw Error('Não foi possível descarregar ' + url.pathname);
          if (url.pathname === '/' && !(await response.clone().text()).includes('id="rq-q"')) throw Error('Sessão não autorizada.');
          await cache.put(url, response);
        }
        const metadata = {name, savedAt:new Date().toISOString(), core:CORE.length};
        const config = await caches.open(CONFIG);
        await config.put(MARKER, new Response(JSON.stringify(metadata)));
        for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== name) await caches.delete(key);
        port.postMessage({ok:true,state:metadata});
      } catch (error) { await caches.delete(name); throw error; }
    } catch (error) { port.postMessage({ok:false,error:String(error.message || error)}); }
    finally { if (acquired) changing = false; }
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  const home = req.mode === 'navigate' && url.origin === self.location.origin && url.pathname === '/';
  if (req.method !== 'GET' || (!home && !staticAsset(url))) return;
  event.respondWith((async () => {
    const metadata = await state();
    try {
      const response = await fetch(req);
      // Only remember visited images and catalogue indexes. Never cache API responses,
      // signed URLs, private PDFs or an authentication redirect.
      try {
      if (metadata && !home && /^\/(?:assets|catalogs)\//.test(url.pathname) && !url.search && safe(response,url)) {
        const cache = await caches.open(metadata.name);
        if (!(await cache.match(req)) && (await cache.keys()).length < metadata.core + 150) {
          await cache.put(req,response.clone());
        }
      }
      } catch { /* Storage quota or cache failures must not break online use. */ }
      return response;
    } catch (error) {
      if (metadata) {
        const cache = await caches.open(metadata.name);
        const hit = await cache.match(home ? '/' : req);
        if (hit) return hit;
      }
      throw error;
    }
  })());
});
