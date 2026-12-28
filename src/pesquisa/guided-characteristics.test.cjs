const test=require('node:test');
const assert=require('node:assert/strict');
const {buildIndex,createGuide,rowFacts}=require('./guided-characteristics.js');
const page=(page,references,text,extra={})=>({page,references,text,...extra});
const catalogue=(slug,pages)=>({slug,pages});
const products=refs=>refs.map(r=>[r,'Nome sem especificações',1]);
const values=(index,ref,field)=>index[ref]?.filter(r=>r[0]===field).map(r=>r[1])||[];
test('only an exact documented reference line contributes explicitly printed features',()=>{
  const idx=buildIndex([
    catalogue('auto-geral',[
      page(1,['9000001','9000002','9000003'],'9000001 Lâmpada H7 12 V 55 W\n9000002 Lâmpada H4 24 V 70 W\nMaterial: aço\n9000003\n9000004 Lâmpada H1 12 V'),
      page(2,['9000001','9000002'],'9000001 9000002 20 V'),
      page(3,['9000001'],'9000001 18 V',{reference_method:'rejected_misattribution'}),
      page(4,['9000001'],'9000001 48 V',{text_source:'ocr'}),
    ]),
    catalogue('promocoes-mes',[page(1,['9000001'],'9000001 36 V')])
  ]);
  assert.deepEqual(values(idx,'9000001','voltage'),['12 V']);
  assert.deepEqual(values(idx,'9000002','power'),['70 W']);
  assert.deepEqual(values(idx,'9000001','lamp'),['H7']);
  assert.equal(idx['9000003'],undefined);
  assert.equal(idx['9000004'],undefined);
  assert.equal(idx['9000001'].some(r=>r[0]==='material'),false);
});
test('table labels determine dimensions; missing or ambiguous cells do not migrate to neighbouring references',()=>{
  const idx=buildIndex([catalogue('manutencao-geral',[page(4,['9000001','9000002','9000003'],
    'REF.\nDIÂMETRO INTERIOR\n(mm)\nDIÂMETRO EXTERIOR\n(mm)\n9000001\n4,5\n10,5\n9000002\n3\n7\n9000003\n8\nNota')])]);
  assert.deepEqual(values(idx,'9000001','inner'),['4,5 mm']);
  assert.deepEqual(values(idx,'9000002','outer'),['7 mm']);
  assert.equal(idx['9000003'],undefined);
});
test('verified clamp layout reads range and merged width from the published table, not a reference prefix',()=>{
  const raw='ABRAÇADEIRAS NR W2\nANEL 7,5 mm W2\nANEL 9 mm W2\nANEL 12 mm W2\nREF.\nMEDIDA\n(mm)\nLARGURA\nDO ANEL\n(mm)\n9000001\n8 - 12\n7,5\n9000002\n10 - 16\n9\n9000003\n12 - 22\n9000004\n16 - 25\n12\nNota';
  const idx=buildIndex([catalogue('auto-geral',[page(7,['9000001','9000002','9000003','9000004'],raw)])]);
  assert.deepEqual(values(idx,'9000001','width'),['7,5 mm']);
  assert.deepEqual(values(idx,'9000003','width'),['9 mm']);
  assert.deepEqual(values(idx,'9000003','range'),['12–22 mm']);
  assert.deepEqual(values(idx,'9000004','width'),['12 mm']);
  assert.deepEqual(values(idx,'9000002','clampClass'),['W2']);
});
test('guided options are contextual, filters combine, sources are visible and unknown values are never matches',()=>{
  const idx=buildIndex([catalogue('auto-geral',[page(8,['9000001','9000002','9000003','9000004'],
    '9000001 Lâmpada H7 12 V 55 W\n9000002 Lâmpada H7 24 V 70 W\n9000003 Lâmpada H4 12 V 60 W\n9000004')])]);
  const guide=createGuide(idx), list=products(['9000001','9000002','9000003','9000004']);
  const initial=guide.facets(list,new Map());
  assert.equal(initial.covered,3);
  assert(initial.groups.some(g=>g.field==='voltage'&&g.values.length===2));
  assert(!initial.groups.some(g=>g.field==='thread'));
  const selected=new Map([['voltage','12v'],['lamp','h7']]);
  assert.deepEqual(guide.apply(list,selected).map(p=>p[0]),['9000001']);
  const refined=guide.facets(list,new Map([['voltage','12v']]));
  assert.equal(refined.total,2);
  assert.equal(refined.groups.find(g=>g.field==='lamp').values.length,2);
  assert.equal(guide.evidence('9000001',selected)[0].sources[0].page,8);
  assert.equal(guide.apply(list,selected,'manutencao-geral').length,0);
});
test('conflicting scalar values are suppressed; duplicated lamp variants contribute only shared facts',()=>{
  const ls={ '9000004':{slug:'manutencao-geral',page:12,models:[
    {sections:[['Casquilho','GU10'],['Potência','6 W'],['Temperatura de cor','4200 K']]},
    {sections:[['Casquilho','GU10'],['Potência','7 W'],['Temperatura de cor','4000 K']]}]}};
  const idx=buildIndex([
    catalogue('auto-geral',[page(1,['9000001'],'9000001 12 V')]),
    catalogue('manutencao-geral',[page(2,['9000001'],'9000001 24 V'),page(12,['9000004'],'9000004 6 W 4200 K')]),
  ],{},ls);
  const guide=createGuide(idx), list=products(['9000001','9000004']);
  assert.equal(guide.apply(list,new Map([['voltage','12v']])).length,0);
  assert.equal(guide.apply(list,new Map([['voltage','12v']]),'auto-geral').length,1);
  assert.equal(guide.evidence('9000004',new Map([['base','gu10']])).length,1);
  assert.equal(guide.evidence('9000004',new Map([['power','6w']])).length,0);
  assert.equal(guide.evidence('9000004',new Map([['colourTemp','4000k']])).length,0);
});
test('reviewed washer columns keep their printed label and blank cells stay unknown',()=>{
  const brands={catalogue:{tables:[{slug:'auto-geral',page:5,columns:['Ø (mm)','h (mm)'],norm:'DIN 125'}],
    refs:{'9000001':[0,'A2',['8','']],'9000002':[0,'Zincada',['10','2']]}}};
  const idx=buildIndex([catalogue('auto-geral',[page(5,['9000001','9000002'],'')])],brands);
  assert.deepEqual(values(idx,'9000001','column:Ø (mm)'),['8']);
  assert.deepEqual(values(idx,'9000001','column:h (mm)'),[]);
});
test('printed ranges and norms preserve their meaning, without inventing diameter from a bare code',()=>{
  const f=rowFacts('Parafuso M8 x 20 mm; Norma: DIN 933; Material: aço inox');
  assert(f.some(([k,v])=>k==='thread'&&v==='M8'));
  assert(f.some(([k,v])=>k==='norm'&&v==='DIN 933'));
  assert(!f.some(([k])=>k==='diameter'));
  assert(!rowFacts('Aplicável para aço').some(([k])=>k==='material'));
});
test('a known SKU can be restored only when its complete code is actually printed',()=>{
  const idx=buildIndex([catalogue('auto-geral',[page(3,[],'9000011 Lâmpada H7 12 V\n9000012 Lâmpada H4 24 V')])],{}, {}, new Map([['9000011',true]]));
  assert.deepEqual(values(idx,'9000011','voltage'),['12 V']);
  assert.equal(idx['9000012'],undefined);
});
test('a partially extracted clamp table cannot carry a merged band width across missing blocks',()=>{
  const raw='ABRAÇADEIRAS SGT W2\nANEL 9 mm W2\nANEL 12 mm W2\nREF.\nMEDIDA\n(mm)\nLARGURA\nDO ANEL\n(mm)\n9000001\n8 - 12\n9\n9000002\n10 - 16\nNota';
  const idx=buildIndex([catalogue('auto-geral',[page(5,['9000001','9000002'],raw)])]);
  assert.equal(idx['9000001'],undefined);
});
