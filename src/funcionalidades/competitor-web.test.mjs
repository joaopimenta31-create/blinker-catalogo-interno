import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POST,parseOnline,searchPerformed} from '../../api/competitor-web.mjs';
const result={brand:'Würth',code:'0890 108 7',name:'Limpa travões',url:'https://www.wurth.es/ficha',description:'500 ml',queries:['limpa travões']};
test('pesquisa externa rejeita outros domínios, outras marcas e referências inexatas',()=>{
 const raw=JSON.stringify({results:[result,{...result,url:'https://wurth.es.exemplo.com/ficha'},{...result,code:'12345'},{...result,brand:'Berner'},{...result,url:'http://wurth.es/ficha'}]});
 assert.deepEqual(parseOnline(raw,'Würth','08901087').results,[result]);
 assert.equal(parseOnline('invalid'),null);
});
test('metadados têm de indicar consulta efetiva',()=>{assert.equal(searchPerformed({gateway:{gatewayToolCalls:{perplexity_search:1}}}),true);assert.equal(searchPerformed({gateway:{gatewayToolCalls:{perplexity_search:0}}}),false);assert.equal(searchPerformed({}),false)});
test('endpoint exige ferramenta, limita domínios, recusa ausência de pesquisa',async()=>{
 const base='https://test.example',req=(body,origin=base)=>new Request(base+'/api/competitor-web',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
 const body={query:'08901087',exactReference:'08901087',brand:'Würth',direction:'reverse'};
 assert.equal((await POST(req(body,'https://evil.example'))).status,403);
 assert.equal((await POST(req({...body,brand:'unknown'}))).status,400);
 const saved=globalThis.fetch,token=process.env.AI_GATEWAY_API_KEY;process.env.AI_GATEWAY_API_KEY='test';let verified=true;
 globalThis.fetch=async(_,opt)=>{const b=JSON.parse(opt.body);assert.equal(b.tool_choice,'required');assert.equal(b.tools[0].type,'vercel:perplexity_search');assert.ok(b.tools[0].config.search_domain_filter.includes('wurth.es'));assert.ok(!b.tools[0].config.search_domain_filter.includes('shop.berner.eu'));return Response.json({choices:[{message:{content:JSON.stringify({results:[result]}),provider_metadata:verified?{gateway:{gatewayToolCalls:{perplexity_search:1}}}:{}}}]})};
 try{const r=await POST(req(body));assert.equal(r.status,200);assert.equal((await r.json()).results.length,1);verified=false;assert.equal((await POST(req(body))).status,502)}finally{globalThis.fetch=saved;if(token===undefined)delete process.env.AI_GATEWAY_API_KEY;else process.env.AI_GATEWAY_API_KEY=token}
});
