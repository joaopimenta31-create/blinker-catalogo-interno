const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
process.env.BLINKER_OFFLINE_MANIFEST_TEST='1';
const {manifest}=require('../../passos/aspeto/offline-build.cjs');
test('manifest groups catalogue pages and HD, includes dynamic shared assets but not private PDF or GIO limits',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'blinker-offline-'));
  try{
    const files=['index.html','tema/runtime-1.js','data/prices.json','data/catalogue-document-sources/01.json','assets/photo.webp',
      'pdfjs/pdf.min.mjs','catalogs/auto-geral/index.json','catalogos-hd/auto-geral/page-0001.webp',
      'catalogs/auto-pequeno-material/page-0001.webp','catalogs/manutencao-geral/page-0001.webp',
      'catalogs/manutencao-pequeno-material/page-0001.webp','catalogs/veiculos-industriais/page-0001.webp',
      'catalogs/monthly/page-0001.webp','catalogs/calcado-sparco/page-0001.webp','gio-config.json','assets/private.pdf'];
    for(const f of files){const dest=path.join(root,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,f);}
    const m=manifest(root);
    assert.equal(m.groups.length,8);
    const byId=Object.fromEntries(m.groups.map(g=>[g.id,g.resources.map(r=>r.path)]));
    for(const p of ['/','/tema/runtime-1.js','/data/prices.json','/data/catalogue-document-sources/01.json','/assets/photo.webp','/pdfjs/pdf.min.mjs'])assert(byId.base.includes(p));
    assert(byId['auto-geral'].includes('/catalogos-hd/auto-geral/page-0001.webp'));
    assert(byId['veiculos-industriais'].includes('/catalogs/veiculos-industriais/page-0001.webp'));
    assert(byId.promocoes.includes('/catalogs/monthly/page-0001.webp'));
    assert(byId.outros.includes('/catalogs/calcado-sparco/page-0001.webp'));
    assert(!Object.values(byId).flat().includes('/gio-config.json'));
    assert(!Object.values(byId).flat().includes('/assets/private.pdf'));
    fs.writeFileSync(path.join(root,'data/prices.json'),'new');
    assert.notEqual(manifest(root).version,m.version);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});
