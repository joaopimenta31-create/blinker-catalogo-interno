const assert = require('node:assert/strict');
const endpoint = 'https://tbryvocgbkgqriouwyqe.supabase.co/functions/v1/blinker-products';
const pageSize = 500;
async function read(page, key) {
  const response = await fetch(endpoint + '?page=' + page, {
    method:'POST', headers:{'x-blinker-search-key':key}, redirect:'error', signal:AbortSignal.timeout(15000),
  });
  assert(response.ok,'Supabase indisponível: HTTP ' + response.status);
  return response.json();
}
async function load(key) {
  assert(/^[a-f0-9]{64}$/.test(key ?? ''),'Chave de pesquisa em falta');
  const first = await read(0,key);
  const {count} = first;
  assert(Number.isSafeInteger(count) && count>0 && count<=50000,'Total de produtos inválido');
  const rows = first.rows;
  const pages = Math.ceil(count/pageSize);
  for (let start=1;start<pages;start+=5) {
    const responses = await Promise.all(Array.from({length:Math.min(5,pages-start)},(_,i)=>read(start+i,key)));
    for (const batch of responses) {
      assert.equal(batch.count,count,'A base de produtos mudou durante a leitura');
      rows.push(...batch.rows);
    }
  }
  assert.equal(rows.length,count,'Leitura de produtos incompleta');
  const products = new Map(rows.map(([reference,name,family])=>{
    assert(/^[0-9A-Z]+$/.test(reference) && typeof name==='string' && name.trim() && typeof family==='string'
      && family===reference.slice(0,3),'Referência ou família inválida no Supabase');
    return [reference,{name,family}];
  }));
  assert.equal(products.size,count,'Referências duplicadas na leitura dos produtos');
  return products;
}
module.exports = load;

async function build(output) {
  const fs = require('node:fs/promises');
  const path = require('node:path');
  const key = process.env.BLINKER_SEARCH_KEY;
  const [products, sparco] = await Promise.all([
    load(key),
    fetch(endpoint + '?action=sparco-models', {
      method: 'POST', headers: {'x-blinker-search-key': key},
      redirect: 'error', signal: AbortSignal.timeout(15000),
    }).then(response => {
      assert(response.ok, 'Fichas Sparco indisponíveis: HTTP ' + response.status);
      return response.json();
    }),
  ]);
  assert(Array.isArray(sparco.models) && sparco.models.length, 'Fichas Sparco em falta');
  await fs.writeFile(path.join(output, 'sparco-model-sheets.json'), JSON.stringify(sparco.models));
  const html = await fs.readFile(path.join(output,'index.html'),'utf8');
  const files = [...html.matchAll(/<script src="(data\/products-\d+\.js)(?:\?[^"]*)?"/g)].map(match=>match[1]);
  assert(files.length && new Set(files).size===files.length,'Ficheiros do índice de produtos inválidos');
  const references = new Set();
  const updates = [];
  for (const relative of files) {
    const file = path.join(output,relative);
    const script = await fs.readFile(file,'utf8');
    const data = /^PRODUCTS\.push\(\.\.\.(\[.*\])\);?\s*$/s.exec(script);
    assert(data,'Formato de índice de produtos inválido');
    const entries = JSON.parse(data[1]);
    const replacement = entries.map(([reference,name,...details])=>{
      const product = products.get(reference);
      assert(product && product.name===name,'Referência ou nome divergente no índice: '+reference);
      assert(!references.has(reference),'Referência repetida no índice: '+reference);
      references.add(reference);
      return [reference,product.name,...details];
    });
    updates.push([file, replacement]);
  }
  // Index products documented in Ofertas de Roupa even when the commercial tariff has no row for them.
  const workwear = path.join(output, 'catalogs', 'ofertas-roupa');
  const readJson = async file => JSON.parse(await fs.readFile(path.join(workwear, file), 'utf8'));
  const { page_files } = await readJson('index.json');
  const pages = (await Promise.all(page_files.map(readJson))).flat();
  const workwearReferences = new Set(pages.flatMap(page =>
    page.reference_method === 'rejected_misattribution' ? [] : page.references));
  const additions = [];
  for (const reference of workwearReferences) {
    const product = products.get(reference);
    if (!product || references.has(reference)) continue;
    additions.push([reference, product.name, null, '', '']);
    references.add(reference);
  }
  updates.at(-1)[1].push(...additions);
  await Promise.all(updates.map(([file, entries]) =>
    fs.writeFile(file, 'PRODUCTS.push(...' + JSON.stringify(entries) + ');\n')));
  console.log('Pesquisa Supabase: '+references.size+' referências no índice; '+additions.length+' acrescentadas de Ofertas de Roupa.');
}
if (require.main === module) build(process.argv[2]).catch(error=>{
  console.error(error.message);
  process.exitCode=1;
});
