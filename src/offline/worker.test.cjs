const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
test('offline opt-in, network-failure fallback, API exclusion and clear', async () => {
  const handlers = {}, stores = new Map(), origin='https://blinker.example';
  const key = x => new URL(typeof x === 'string' ? x : x.href || x.url,origin).href;
  const caches = {
    async open(name) { if (!stores.has(name)) stores.set(name,new Map()); let m=stores.get(name);
      return {async match(k){return m.get(key(k))?.clone()},async put(k,v){m.set(key(k),v.clone())},async keys(){return [...m.keys()]}}; },
    async keys(){return [...stores.keys()]},async delete(n){return stores.delete(n)}
  };
  let online=true;
  const fetch = async req => { if (!online) throw Error('offline'); const url=key(req); const response=new Response(url===origin+'/'?'<input id="rq-q">':'data',{headers:{'Content-Type':url===origin+'/'?'text/html':'application/javascript'}}); Object.defineProperty(response,'url',{value:url}); return response; };
  const self={location:{origin},clients:{claim(){}},skipWaiting(){},addEventListener(name,fn){handlers[name]=fn}};
  vm.runInNewContext('const CORE=["/","/tema/main.js"];\n'+fs.readFileSync(__dirname+'/worker.js','utf8'),{self,caches,fetch,URL,Response,Date,JSON});
  async function message(data){let promise,result;handlers.message({data,ports:[{postMessage(x){result=x}}],waitUntil(p){promise=p}});await promise;return result;}
  function request(path,mode='cors'){let promise;handlers.fetch({request:{url:origin+path,method:'GET',mode},respondWith(p){promise=p}});return promise;}
  assert.equal((await message('status')).state,null);
  assert.equal((await message('save')).ok,true);
  online=false;
  assert.equal(await (await request('/','navigate')).text(),'<input id="rq-q">');
  assert.equal(await (await request('/tema/main.js')).text(),'data');
  assert.equal(request('/api/private-catalogue-pdf?document=price'),undefined);
  await assert.rejects(request('/assets/missing.webp'));
  assert.equal((await message('clear')).ok,true);
  await assert.rejects(request('/','navigate'));
});
