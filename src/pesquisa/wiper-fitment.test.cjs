const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const W=require('./wiper-fitment.js');
// Fictional application and references exercise the rules without shipping catalogue data.
const example={brand:'MARCA TESTE',model:'Modelo A',from:'03.05',to:'09.08',driver:60,passenger:48,rear:35,origin:1,page:3};
const source='MARCA_TESTE Modelo_A 03.05 09.08 60 48 35';
const layout={pages:{3:crypto.createHash('sha256').update(source).digest('hex')},rows:[[3,[3,0],[1,2,3,4,5,6],1]]};
function page(text,refs,page){return {text,references:refs,page};}
const auto={slug:'auto-geral',pages:[
  page('ESCOVAS LIMPA PARA BRISAS FLEX\nREF.\nCOMPRIMENTO (CM)\n1111111\n60\n1111112\n48\n1111113\n61',['1111111','1111112','1111113'],10),
  page('ESCOVA LIMPA PARA-BRISAS FLEXIVEL AEROTECH\nREF.\nCOMPRIMENTO\n(CM)\n2222221\n60\n2222222\n48',['2222221','2222222'],11),
  page('ESCOVAS LIMPA PARA-BRISAS TRASEIRAS\nREF.\nCOMPRIMENTO (CM)\n3333331\n35',['3333331'],12)
]};
const tariff=new Set(['1111111','1111112','2222221','2222222','3333331']);
test('vehicle geometry is applied only on the matching page fingerprint',()=>{
  const build=text=>W.buildIndex([{slug:'limpa-para-brisas',pages:[page(text,[],3)]},auto],tariff,layout);
  assert.equal(build(source).rows.length,1);
  assert.equal(build(source+' extra').rows.length,0);
  assert.equal(build(source).options.length,5,'undocumented tariff option excluded');
});
test('closed date bounds and month selection are inclusive',()=>{
  assert.equal(W.covers(example,2005,2),false);
  assert.equal(W.covers(example,2005,3),true);
  assert.equal(W.covers(example,2008,9),true);
  assert.equal(W.covers(example,2008,10),false);
  assert.equal(W.covers(example,2012),false);
  assert.equal(W.covers(example,2026),false);
  assert.equal(W.covers(example,'all'),true);
});
test('an absent end year or open interval marker stays valid from its start',()=>{
  for(const to of ['','-','+',undefined,null]){
    const row={...example,to};
    assert.equal(W.covers(row,2004),false);
    assert.equal(W.covers(row,2005,2),false);
    assert.equal(W.covers(row,2005,3),true);
    assert.equal(W.covers(row,2006),true);
    assert.equal(W.covers(row,2012),true);
    assert.equal(W.covers(row,2026,12),true);
  }
  assert.equal(W.covers({...example,to:'malformed'},2026),false);
});
test('a missing start is not inferred',()=>{
  assert.equal(W.covers({...example,from:'-'},2007),false);
  assert.equal(W.covers({...example,from:'-'},2008),true);
  assert.equal(W.covers({...example,from:'-',to:'+'},2008),false);
});
test('position and exact length determine options; never substitute a nearby measure',()=>{
  const index=W.buildIndex([{slug:'limpa-para-brisas',pages:[page(source,[],3)]},auto],tariff,layout);
  const f=W.createFinder(index);
  assert.equal(f.options('driver',60).length,2);
  assert.equal(f.options('passenger',48).length,2);
  assert.equal(f.options('rear',35).length,1);
  assert.equal(f.options('rear',60).length,0);
  assert.equal(f.options('driver',59).length,0);
  assert.equal(f.options('driver',35).length,0);
  assert.deepEqual(f.lengths('rear'),[35]);
});
test('preserves multiple generations and date periods without merging dimensions',()=>{
  const f=W.createFinder({rows:[example,{...example,from:'06.08',to:'+',driver:65},{...example,model:'Modelo B'}],options:[]});
  assert.deepEqual(f.brands,['MARCA TESTE']);
  assert.deepEqual(f.models(example.brand),['Modelo A','Modelo B']);
  assert.equal(f.matches(example.brand,example.model,2008).length,2);
  assert.equal(f.matches(example.brand,example.model,2008,10).length,1);
  assert.equal(f.matches(example.brand,example.model,2026).length,1);
  assert.equal(f.matches(example.brand,example.model,2026)[0].driver,65);
  assert.equal(f.matches(example.brand,example.model,'all').length,2);
});
test('printed dates preserve month and open end explicitly',()=>{
  for(const to of ['','-','+',null]) assert.equal(W.period({...example,to}),'03/2005 – em vigor (sem data de fim)');
  assert.equal(W.period(example),'03/2005 – 09/2008');
  assert.equal(W.date('45'),null);
});
