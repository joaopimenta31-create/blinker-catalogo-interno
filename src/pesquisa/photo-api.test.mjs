import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POST,parsePhotoAnalysis} from '../../api/photo-search.mjs';

test('photo analysis keeps separate possible and related catalogue queries',()=>{
  const result = parsePhotoAnalysis(JSON.stringify({identification:'Bloco de distribuição pneumática com possível componente elétrico',evidence:'Rosca, tubos, ficha',uncertainty:'Modelo e função do elemento superior por confirmar',question:'Qual a referência gravada?',queries:[
    {term:'sensor pressão pneumático',kind:'possible'},{term:'conector 4 vias',kind:'related'},{term:'conector 4 vias',kind:'related'},{term:'inválido',kind:'other'}
  ]}));
  assert.equal(result.queries.length,2);
  assert.equal(result.queries[1].kind,'related');
  assert.equal(parsePhotoAnalysis('INDETERMINADO'),null);
});
test('photo endpoint checks origin and JPEG; uses full vision model with high detail and JSON schema',async()=>{
  const origin='https://blinker.example';
  const create=(value,source=origin)=>new Request(origin+'/api/photo-search',{method:'POST',headers:{origin:source,'content-type':'application/json'},body:JSON.stringify(value)});
  assert.equal((await POST(create({},'https://other.example'))).status,403);
  assert.equal((await POST(create({image:'bad'}))).status,400);
  const old=globalThis.fetch,token=process.env.AI_GATEWAY_API_KEY;
  process.env.AI_GATEWAY_API_KEY='test-only';
  globalThis.fetch=async (url,options)=>{
    const payload=JSON.parse(options.body);
    assert.equal(payload.model,'openai/gpt-4.1');
    assert.equal(payload.messages[1].content[1].image_url.detail,'high');
    assert.equal(payload.response_format.type,'json_schema');
    assert.match(payload.messages[1].content[0].text,/camião/);
    return Response.json({choices:[{message:{content:JSON.stringify({identification:'Teste',evidence:'',uncertainty:'',question:'',queries:[{term:'conector 4 vias',kind:'related'}]})}}]});
  };
  try {
    const response=await POST(create({image:'data:image/jpeg;base64,'+Buffer.from([255,216,255,217]).toString('base64'),context:'camião'}));
    assert.equal(response.status,200);
    assert.equal((await response.json()).queries[0].term,'conector 4 vias');
  } finally {globalThis.fetch=old;if(token===undefined)delete process.env.AI_GATEWAY_API_KEY;else process.env.AI_GATEWAY_API_KEY=token;}
});
