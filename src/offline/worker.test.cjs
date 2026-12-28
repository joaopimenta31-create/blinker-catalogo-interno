const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {createHash,webcrypto}=require('node:crypto');
const origin='https://blinker.example';
const ids=['base','auto-geral','auto-pequeno-material','manutencao-geral','manutencao-pequeno-material','veiculos-industriais','promocoes','outros'];
const hash=s=>createHash('sha256').update(s).digest('hex');
function setup(){
  const handlers={},stores=new Map(),network=new Map(),hits=new Map();
  const key=x=>new URL(typeof x==='string'?x:x.href||x.url,origin).href;
  const caches={async open(name){if(!stores.has(name))stores.set(name,new Map());const m=stores.get(name);
    return {async match(k){return m.get(key(k))?.clone()},async put(k,v){m.set(key(k),v.clone())},async delete(k){return m.delete(key(k))},async keys(){return [...m.keys()]}};},
    async keys(){return [...stores.keys()]},async delete(n){return stores.delete(n)}};
  let online=true, version=1, blocked=null;
  const navigator={onLine:true,connection:{type:'wifi'}};
  const home='<input id="rq-q">';
  const files={'/':home,'/tema/main.js':'data','/data/prices.json':'[1]','/catalogs/auto-geral/page-0001.webp':'page1','/catalogos-hd/auto-geral/page-0001.webp':'hd1','/catalogs/auto-pequeno-material/page-0001.webp':'small','/assets/photo.png':'photo'};
  function publish(){
    Object.keys(files).forEach(path=>network.set(key(path),{body:files[path],type:path==='/'?'text/html':path.endsWith('.json')?'application/json':'application/octet-stream'}));
    const r=p=>({path:p,bytes:Buffer.byteLength(files[p]),sha:hash(files[p])});
    const groups=ids.map(id=>({id,label:id,resources:[]}));
    groups[0].resources=['/','/tema/main.js','/data/prices.json','/assets/photo.png'].map(r);
    groups[1].resources=['/catalogs/auto-geral/page-0001.webp','/catalogos-hd/auto-geral/page-0001.webp'].map(r);
    groups[2].resources=['/catalogs/auto-pequeno-material/page-0001.webp'].map(r);
    groups[6].resources=[{path:'/__blinker_offline_pdf__/monthly.pdf',kind:'promotion',doc:'monthly',bytes:0}];
    groups[7].resources=[{path:'/api/top-vendas',kind:'ranking',bytes:0},{path:'/api/top-vendas?format=pdf',kind:'ranking',bytes:0}];
    for(const g of groups)g.bytes=g.resources.reduce((s,x)=>s+x.bytes,0);
    network.set(key('/offline-manifest.json'),{body:JSON.stringify({version:hash('v'+version),groups}),type:'application/json'});
    network.set(key('/api/private-catalogue-pdf?document=monthly'),{body:'%PDF-1.7 data',type:'application/pdf',url:'https://tbryvocgbkgqriouwyqe.supabase.co/storage/v1/object/sign/catalogs/monthly.pdf?token=private'});
    network.set(key('/api/top-vendas'),{body:'{"rows":[],"pages":1}',type:'application/json'});
    network.set(key('/api/top-vendas?format=pdf'),{body:'%PDF-1.7 ranking',type:'application/pdf'});
  }
  publish();
  const fetch=async req=>{
    const url=key(req);hits.set(url,(hits.get(url)||0)+1);
    if(!online||url===key(blocked??'/__nope__'))throw Error('offline');
    const data=network.get(url);
    const response=new Response(data?.body||'missing',{status:data?200:404,headers:{'Content-Type':data?.type||'text/plain'}});
    Object.defineProperty(response,'url',{value:data?.url||url});return response;
  };
  const self={location:{origin},clients:{claim(){}},skipWaiting(){},addEventListener(n,f){handlers[n]=f}};
  vm.runInNewContext(fs.readFileSync(__dirname+'/worker.js','utf8'),{self,caches,fetch,URL,Response,Date,JSON,crypto:webcrypto,TextDecoder,Uint8Array,navigator});
  async function message(data){let promise,result;handlers.message({data,ports:[{postMessage(x){result=x}}],waitUntil(p){promise=p}});await promise;return result;}
  function request(path,mode='cors'){let promise;handlers.fetch({request:{url:key(path),method:'GET',mode},respondWith(p){promise=p}});return promise;}
  async function finish(result){while(result.stage&&result.ok)result=await message('step');return result;}
  return {message,request,finish,stores,hits,navigator,key,files,publish,
    goOnline(v){online=v;navigator.onLine=v;},block(p){blocked=p;},newVersion(){version++;publish();}};
}
test('explicit opt-in, selected groups, versioned resources and API exclusion',async()=>{
  const t=setup(); assert.equal((await t.message('status')).state,null);
  let r=await t.finish(await t.message({type:'prepare',selected:['auto-geral','promocoes','outros'],wifi:true}));
  assert.equal(r.ok,true);assert.equal(r.state.selected.join(','),'base,auto-geral,promocoes,outros');
  t.goOnline(false);
  assert.match(await (await t.request('/','navigate')).text(),/rq-q/);
  assert.equal(await (await t.request('/tema/main.js?v=abcd12345678')).text(),'data');
  assert.equal(await (await t.request('/catalogos-hd/auto-geral/page-0001.webp')).text(),'hd1');
  await assert.rejects(t.request('/catalogs/auto-pequeno-material/page-0001.webp'));
  assert.equal(await (await t.request('/__blinker_offline_pdf__/monthly.pdf')).text(),'%PDF-1.7 data');
  assert.equal(await (await t.request('/api/top-vendas?format=pdf')).text(),'%PDF-1.7 ranking');
  assert.equal(t.request('/api/private-catalogue-pdf?document=monthly'),undefined);
  assert.equal(t.request('/api/photo-search'),undefined);
  assert.equal(t.request('/assets/photo.png?token=secret'),undefined);
  for(const cache of t.stores.values())for(const k of cache.keys())assert.doesNotMatch(k,/token=private/);
  assert.equal((await t.message('clear')).ok,true);await assert.rejects(t.request('/','navigate'));
});
test('failed update preserves previous snapshot, resumes, and reuses unchanged resources',async()=>{
  const t=setup();
  let r=await t.finish(await t.message({type:'prepare',selected:[],wifi:true}));
  assert.equal(r.ok,true);const old=r.state.name;
  t.files['/data/prices.json']='[2]';t.newVersion();
  t.block('/data/prices.json');
  r=await t.finish(await t.message({type:'prepare',selected:['auto-geral'],wifi:true}));
  assert.equal(r.ok,false);assert.equal((await t.message('status')).state.name,old);
  t.goOnline(false);assert.equal(await (await t.request('/data/prices.json')).text(),'[1]');
  t.goOnline(true);t.block(null);
  r=await t.finish(await t.message({type:'prepare',selected:['auto-geral'],wifi:true}));
  assert.equal(r.ok,true);assert.notEqual(r.state.name,old);
  assert.equal(t.hits.get(t.key('/tema/main.js')),1);
  t.goOnline(false);assert.equal(await (await t.request('/data/prices.json')).text(),'[2]');
});
test('automatic updates require confirmed Wi-Fi and pause without deleting saved data',async()=>{
  const t=setup();t.navigator.connection.type='cellular';
  assert.equal((await t.message({type:'prepare',selected:ids,wifi:true,automatic:true})).ok,false);
  t.navigator.connection.type='wifi';
  const r=await t.message({type:'prepare',selected:ids,wifi:true,automatic:true});assert.equal(r.ok,true);
  t.navigator.connection.type='unknown';assert.equal((await t.message('step')).ok,false);
  assert.equal((await t.message('status')).stage.done,0);
  assert.equal((await t.message('cancel')).ok,true);assert.equal((await t.message('status')).stage,null);
});
