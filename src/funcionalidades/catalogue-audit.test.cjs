const test=require('node:test');
const assert=require('node:assert/strict');
const {audit}=require('./catalogue-audit.cjs');
const fixture=()=>({
 products:[['016851301','Cruz sistema ABC',4.25,'A','1/5']],
 tariff:{date:'2026-11-11',rows:[['016851301','Cruz sistema ABC','4,25','A','5/1']]},
 quick:{referenceFamilyNames:{'016':['Pneumática']},catalogueSources:{names:[['industrial','Industrial']],refs:{'016851301':[[0,5]]}}},
 catalogues:{industrial:{page_count:20}},coverage:[['016851301','Cruz sistema ABC','page']],date:'2026-12-27'
});
test('referência válida e embalagens em ordem diferente',()=>{const r=audit(fixture());assert.equal(r.totals.issues,0);assert.equal(r.totals.products,1);assert.equal(r.totals.mediaChecked,1)});
test('discrepâncias de preço, embalagem e página fora do catálogo',()=>{const f=fixture();f.products[0][2]=5;f.products[0][4]='2';f.quick.catalogueSources.refs['016851301']=[[0,21]];const r=audit(f);assert.equal(r.counts.priceMismatch,1);assert.equal(r.counts.packaging,1);assert.equal(r.counts.invalidSource,1);assert.equal(r.totals.errors,1);assert.equal(r.totals.affected,1)});
test('ausência de catálogo local e PVP são revisão, não erro',()=>{const f=fixture();f.catalogues={};f.products[0][2]=null;f.coverage[0][2]='missing';const r=audit(f);assert.equal(r.counts.unknownSource,1);assert.equal(r.counts.noPrice,1);assert.equal(r.counts.missingMedia,1);assert.equal(r.totals.errors,0)});
test('referência ausente e duplicação na tarifa/índice',()=>{const f=fixture();f.products.push(f.products[0]);f.tariff.rows.push(f.tariff.rows[0],['016999','Outro','2','A','1']);const r=audit(f);assert.equal(r.counts.duplicate,1);assert.equal(r.counts.tariffDuplicate,1);assert.equal(r.counts.missingIndex,1);assert.equal(r.totals.errors,3)});
test('artigo sem tarifa, título, família ou fonte é revisão',()=>{const f=fixture();f.products.push(['000999','000999',null]);const r=audit(f);for(const key of ['description','noTariff','noPrice','family','noSource'])assert.equal(r.counts[key],1);assert.equal(r.totals.errors,0)});
test('dados vazios não geram um relatório verde falso',()=>{const f=fixture();f.products=[];assert.throws(()=>audit(f),/indisponíveis/)});
