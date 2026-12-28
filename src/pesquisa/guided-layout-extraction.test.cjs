const test=require('node:test');
const assert=require('node:assert/strict');
const {readRecipe,scanLayout,format,tokens,digest}=require('./guided-layout-extraction.js');
const {createGuide}=require('./guided-characteristics.js');
test('position recipes read the printed cells, not guessed SKU patterns',()=>{
  const words=tokens('Brilho Acetinado Mate 9000012 9000011 9000013 RAL 3020 Vermelho 400 ML');
  const meta={fields:['finish','ral','colour','capacity'],units:[''],transforms:['','capacity']};
  const recipe=[
    [3,[[0,0,0,0],[1,[6,7],0,0],[2,8,0,0],[3,[9,10],0,1]]],
    [4,[[0,1,0,0],[1,[6,7],0,0]]],
    [5,[[0,2,0,0],[1,[6,7],0,0]]],
  ];
  const res=readRecipe(words,recipe,new Set(['9000012','9000011']),new Map(),meta);
  assert.deepEqual(res.get('9000012'),[['finish','Brilho'],['ral','RAL 3020'],['colour','Vermelho'],['capacity','400 ml']]);
  assert.deepEqual(res.get('9000011')[0],['finish','Acetinado']);
  assert.equal(res.has('9000013'),false);
});
test('page fingerprint is whitespace-tolerant but not value-tolerant',()=>{
  assert.equal(digest(tokens('a \t b\n c')),digest(tokens('a b c')));
  assert.notEqual(digest(tokens('a b c')),digest(tokens('a b d')));
  assert.equal(scanLayout({page:153,text:'updated page'},'auto-geral',new Set(),new Map()),null);
  assert.equal(scanLayout({page:153,text:'updated page',text_source:'ocr'},'auto-geral',new Set(),new Map()),null);
});
test('unit and variant format normalization preserves identifiers',()=>{
  assert.equal(format('keySize','TX10','',''),'TX10');
  assert.equal(format('current','10A','A',''),'10 A');
  assert.equal(format('speed','13.300','rpm',''),'13300 rpm');
  assert.equal(format('voltage','FUSÍVEL MICRO 2 32 V','','fuseVoltage'),'32 V');
  assert.equal(format('fuseType','FUSÍVEL MICRO 2 32V','','fuseType'),'Micro 2');
  assert.equal(format('measure','1325 x 13 x 0,65','mm',''),'1325 × 13 × 0,65 mm');
  assert.equal(format('capacity','750 ML','','capacity'),'750 ml');
});
test('layout evidence works through the existing offline-compatible guide and respects catalogue scope',()=>{
  const index={'9000012':[['ral','RAL 3020','auto-geral',1],['finish','Mate','auto-geral',1]],'9000011':[['ral','RAL 3020','auto-geral',1],['finish','Brilho','auto-geral',1]]};
  const g=createGuide(index),products=[['9000012'],['9000011'],['9000013']];
  const choices=new Map([['ral','ral 3020'],['finish','mate']]);
  assert.deepEqual(g.apply(products,choices).map(p=>p[0]),['9000012']);
  assert.deepEqual(g.apply(products,choices,'manutencao-geral'),[]);
  assert.equal(g.evidence('9000012',choices,'auto-geral')[0].sources[0].page,1);
});
