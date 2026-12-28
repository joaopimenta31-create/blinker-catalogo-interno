/* Explicit, local-only offline snapshots. Staging survives interruption; the previous copy
   remains active until the new selection is fully downloaded and verified. */
const CONFIG = 'blinker-offline-config-v1';
const PREFIX = 'blinker-offline-data-';
const STATE = '/__blinker_offline_state__';
const STAGE = '/__blinker_offline_stage__';
const MANIFEST = '/offline-manifest.json';
const PROMOS = new Set(['monthly','tools','volume','sortidos']);
const IDS = ['base','auto-geral','auto-pequeno-material','manutencao-geral','manutencao-pequeno-material','veiculos-industriais','promocoes','outros'];
const pathOf = p => new URL(p, self.location.origin);
let changing = false;
async function get(key) {
  const response = await (await caches.open(CONFIG)).match(key);
  return response ? response.json() : null;
}
async function set(key,value) {
  await (await caches.open(CONFIG)).put(key,new Response(JSON.stringify(value)));
}
async function remove(key) { await (await caches.open(CONFIG)).delete(key); }
async function discardStage() {
  const s = await get(STAGE);
  if (s && s.name !== (await get(STATE))?.name) await caches.delete(s.name);
  await remove(STAGE);
}
async function clearData() {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) || name === CONFIG) await caches.delete(name);
}
function staticAsset(url) {
  return url.origin === self.location.origin && (!url.search || /^\?v=[a-f0-9]{6,64}$/i.test(url.search)) &&
    /^(?:\/(?:assets|catalogs|catalogos-hd|data|pesquisa|tema|pwa|pdfjs)\/|\/[^/]+$)/.test(url.pathname) &&
    /\.(?:js|mjs|css|json|webp|png|jpe?g|woff2?|ttf|svg|webmanifest|wasm|bcmap|pfb|icc|otf|gif)$/i.test(url.pathname) &&
    !['/gio-config.json','/offline-manifest.json','/blinker-offline-worker.js'].includes(url.pathname);
}
function ranking(url) {
  return url.origin === self.location.origin && url.pathname === '/api/top-vendas' &&
    (!url.search || url.search === '?format=pdf');
}
function promoPath(url) {
  return url.origin === self.location.origin && !url.search && /^\/__blinker_offline_pdf__\/(monthly|tools|volume|sortidos)\.pdf$/.test(url.pathname);
}
function safe(response,url) {
  return response.ok && !response.redirected && new URL(response.url).origin === self.location.origin &&
    (url.pathname === '/' ? /text\/html/i.test(response.headers.get('content-type')||'') :
       !/text\/html/i.test(response.headers.get('content-type')||''));
}
async function manifest() {
  const response = await fetch(pathOf(MANIFEST),{cache:'no-store',credentials:'same-origin',redirect:'error'});
  if (!safe(response,pathOf(MANIFEST))) throw Error('Liga-te ao site com a sessão autorizada.');
  const m = await response.json();
  if (!/^[a-f0-9]{64}$/.test(m.version) || !Array.isArray(m.groups) ||
      m.groups.map(g=>g.id).join() !== IDS.join()) throw Error('Manifesto offline inválido.');
  for (const g of m.groups) {
    if (!Array.isArray(g.resources)) throw Error('Grupo offline inválido.');
    for (const r of g.resources) {
      const url = pathOf(r.path);
      if (!Number.isSafeInteger(r.bytes) || r.bytes < 0 ||
          !(r.kind === 'promotion' ? PROMOS.has(r.doc) && promoPath(url) && r.path.endsWith('/'+r.doc+'.pdf') :
            r.kind === 'ranking' ? ranking(url) : (url.pathname === '/' || staticAsset(url)) &&
            url.origin === self.location.origin && !url.search && /^[a-f0-9]{64}$/.test(r.sha))) throw Error('Recurso offline inválido.');
    }
  }
  return m;
}
const summaries = m => m.groups.map(({id,label,bytes,resources})=>({id,label,bytes,count:resources.length,extra:resources.some(r=>r.kind)}));
const progress = s => s && ({version:s.version,selected:s.selected,wifi:s.wifi,done:s.next,total:s.resources.length,bytes:s.bytes});
const isWifi = () => typeof navigator !== 'undefined' && navigator.connection?.type === 'wifi' && navigator.onLine !== false;
async function download(r) {
  if (r.kind === 'promotion') {
    // The existing authorized endpoint issues a short-lived URL. Store only PDF bytes under
    // a synthetic local key, not any redirect, signed URL, token or response metadata.
    const response = await fetch(pathOf('/api/private-catalogue-pdf?document='+r.doc),{credentials:'same-origin',cache:'no-store'});
    const target = new URL(response.url);
    if (!response.ok || target.protocol !== 'https:' || target.origin !== 'https://tbryvocgbkgqriouwyqe.supabase.co' ||
        !target.pathname.startsWith('/storage/v1/object/sign/catalogs/')) throw Error('Folheto indisponível: '+r.doc);
    const bytes = await response.arrayBuffer();
    if (new TextDecoder().decode(bytes.slice(0,5)) !== '%PDF-') throw Error('Folheto inválido: '+r.doc);
    return new Response(bytes,{headers:{'Content-Type':'application/pdf'}});
  }
  const url = pathOf(r.path);
  const response = await fetch(url,{cache:'no-store',credentials:'same-origin',redirect:'error'});
  if (!safe(response,url)) throw Error('Não foi possível descarregar '+url.pathname);
  if (r.kind === 'ranking') {
    const bytes = await response.arrayBuffer();
    if (url.search) {
      if (new TextDecoder().decode(bytes.slice(0,5)) !== '%PDF-') throw Error('Top Vendas PDF inválido.');
    } else {
      const data = JSON.parse(new TextDecoder().decode(bytes));
      if (!Array.isArray(data.rows) || !Number.isSafeInteger(data.pages)) throw Error('Top Vendas inválido.');
    }
    return new Response(bytes,{headers:{'Content-Type':url.search?'application/pdf':'application/json'}});
  }
  const bytes = await response.clone().arrayBuffer();
  const actual = [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if (actual !== r.sha) throw Error('O site mudou durante o descarregamento. Atualiza novamente.');
  if (url.pathname === '/' && !new TextDecoder().decode(bytes).includes('id="rq-q"')) throw Error('Sessão não autorizada.');
  return response;
}
async function prepare(command) {
  if (command.automatic && !isWifi()) throw Error('À espera de Wi-Fi.');
  const m = await manifest(), previous = await get(STATE);
  const selected = IDS.filter(id => id === 'base' || command.selected?.includes(id));
  const wifi = Boolean(command.wifi);
  const now = Date.now();
  let s = await get(STAGE);
  if (s?.name === previous?.name && s) { await remove(STAGE); s=null; }
  if (s && s.version === m.version && s.selected.join() === selected.join()) {
    s.wifi=wifi; s.automatic=Boolean(command.automatic); await set(STAGE,s); return {stage:progress(s)};
  }
  if (s) await discardStage();
  if (command.automatic && previous?.version === m.version && previous.selected?.join() === selected.join() &&
      now - Date.parse(previous.savedAt) < 86400000) return {state:previous};
  const groups = m.groups.filter(g=>selected.includes(g.id));
  const resources = [...new Map(groups.flatMap(g=>g.resources).map(r=>[r.path,r])).values()];
  s = {name:PREFIX+now+'-'+Math.random().toString(36).slice(2), version:m.version, selected,wifi,
    automatic:Boolean(command.automatic), resources, next:0, bytes:0, groups:summaries(m)};
  await caches.open(s.name);
  await set(STAGE,s);
  return {stage:progress(s)};
}
async function step() {
  const s = await get(STAGE);
  if (!s) throw Error('Não existe um descarregamento em curso.');
  if (s.automatic && !isWifi()) throw Error('Descarregamento em pausa até voltar o Wi-Fi.');
  const cache = await caches.open(s.name);
  const previous = await get(STATE);
  const old = previous && await caches.open(previous.name);
  const oldHashes = new Map((previous?.resources||[]).map(r=>[r.path,r.sha]));
  const batch = s.resources.slice(s.next,s.next+8);
  // Individual successes stay staged, allowing retry after a transient failure.
  for (let first=0; first<batch.length; first+=4) {
    const results=await Promise.allSettled(batch.slice(first,first+4).map(async r=>{
      if (s.automatic && !isWifi()) throw Error('Descarregamento em pausa até voltar o Wi-Fi.');
      if (await cache.match(r.path)) return;
      const reused = r.sha && oldHashes.get(r.path) === r.sha && await old?.match(r.path);
      await cache.put(r.path,reused || await download(r));
    }));
    const failed=results.find(r=>r.status==='rejected');
    if(failed) throw failed.reason;
  }
  s.next += batch.length;
  s.bytes += batch.reduce((sum,r)=>sum+r.bytes,0);
  if (s.next < s.resources.length) {
    await set(STAGE,s); return {stage:progress(s)};
  }
  // Publication is atomic at the pointer; no partial pack is ever presented as ready.
  const current = await manifest();
  if (current.version !== s.version) throw Error('Existe uma nova versão do site. Volta a atualizar.');
  const next = {name:s.name,version:s.version,selected:s.selected,wifi:s.wifi,savedAt:new Date().toISOString(),
    resources:s.resources.map(({path,sha})=>({path,sha})),groups:s.groups};
  await set(STATE,next);
  await remove(STAGE);
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== next.name) await caches.delete(name);
  return {state:next};
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{
  const port=event.ports[0];
  if (!port) return;
  event.waitUntil((async()=>{
    let acquired=false;
    try {
      const cmd=typeof event.data==='string'?{type:event.data}:event.data;
      if (cmd.type==='status') {
        const s=await get(STATE);
        port.postMessage({ok:true,state:s&&{...s,resources:undefined},stage:progress(await get(STAGE))}); return;
      }
      if (cmd.type==='info') { const m=await manifest(); port.postMessage({ok:true,groups:summaries(m)}); return; }
      if (changing) throw Error('A operação anterior ainda está a decorrer.');
      changing=acquired=true;
      let result;
      if (cmd.type==='clear') {await clearData(); result={};}
      else if (cmd.type==='cancel') {await discardStage(); result={};}
      else if (cmd.type==='prepare') result=await prepare(cmd);
      else if (cmd.type==='step') result=await step();
      else throw Error('Comando desconhecido.');
      if (result.state) result.state={...result.state,resources:undefined};
      port.postMessage({ok:true,...result});
    } catch(error) { port.postMessage({ok:false,error:String(error.message||error)}); }
    finally {if(acquired) changing=false;}
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request, url=new URL(req.url);
  const home=req.mode==='navigate' && url.origin===self.location.origin && url.pathname==='/';
  const synthetic=promoPath(url);
  if(req.method!=='GET'||(!home&&!staticAsset(url)&&!ranking(url)&&!synthetic)) return;
  event.respondWith((async()=>{
    const metadata=await get(STATE);
    const local=async()=>{
      if(!metadata) return;
      const cache=await caches.open(metadata.name);
      // The active snapshot always contains a coherent version of all requested resources.
      return await cache.match(home?'/':req) || (!url.search || /^\?v=[a-f0-9]{6,64}$/i.test(url.search)?
        await cache.match(url.pathname):undefined);
    };
    if(synthetic) return await local() || new Response(null,{status:404});
    try { return await fetch(req); }
    catch(error) {
      const hit=await local();
      if(hit) return hit;
      throw error;
    }
  })());
});
