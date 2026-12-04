const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const output = 'public';
const readerFile = path.join(output, 'catalog.js');
const indexFile = path.join(output, 'index.html');
const digest = value => createHash('sha256').update(value).digest('hex').slice(0, 12);
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));

const directory = path.join('dados', 'referencias', 'posicoes-pvp');
function catalogueLayouts() {
  const tariffs = new Map(readJson(path.join(output, 'data/prices-2026-11-11.json')).rows
    .map(([ref, , price]) => [ref, price]));
  const urls = {};
  const layouts = new Map();
  for (const file of fs.readdirSync(directory).filter(name => name.endsWith('.json')).sort()) {
    const slug = path.basename(file, '.json').replace(/-\d{2}$/, '');
    const pages = layouts.get(slug) || {};
    Object.assign(pages, readJson(path.join(directory, file)));
    layouts.set(slug, pages);
  }
  for (const [slug, positionsByPage] of layouts) {
    const folder = path.join(output, 'catalogs', slug);
    const meta = readJson(path.join(folder, 'index.json'));
    const result = {};
    for (const pagesFile of meta.page_files) {
      for (const record of readJson(path.join(folder, pagesFile))) {
        const [fingerprint, positions] = positionsByPage[record.page] || [];
        if (!positions || record.reference_method === 'rejected_misattribution') continue;
        const image = record.image || `catalogs/${slug}/page-${String(record.page).padStart(4, '0')}.webp`;
        if (digest(fs.readFileSync(path.join(output, image))) !== fingerprint) continue;
        const refs = new Set(record.references);
        const labels = positions.flatMap(([ref, x, y, size, capacity]) => {
          const price = tariffs.get(ref);
          return refs.has(ref) && price && price.length <= capacity ? [[ref, price, x, y, size]] : [];
        });
        if (labels.length) result[record.page] = labels;
      }
    }
    const content = JSON.stringify(result);
    const asset = `pesquisa/pvp-${slug}-${digest(content)}.json`;
    fs.writeFileSync(path.join(output, asset), content);
    urls[slug] = asset;
  }
  return urls;
}

function patchReader() {
  let reader = fs.readFileSync(readerFile, 'utf8');
  const start = "const matched=selected.references.map(ref=>prices.get(ref)).filter(Boolean);";
  const end = "$('catalog-price-table').hidden=!matched.length";
  assert.equal(reader.split(start).length, 2, 'Tabela de PVP do leitor em falta');
  assert.equal(reader.split(end).length, 2, 'Fim da tabela de PVP do leitor em falta');
  const pagePrices = `const detail = {
    slug: base.split('/')[1], number: selected.page, image,
    ocr: selected.text_source === 'ocr',
    rows: selected.reference_method === 'rejected_misattribution' ? [] :
      [...new Set(selected.references)].map(ref => prices.get(ref) || [ref]),
  };
  if (/^(auto|manutencao)-pequeno-material$/.test(detail.slug) && selected.reference_method !== 'rejected_misattribution') {
    Object.assign(detail, window.BlinkerCataloguePrices.smallMaterialPrices(selected, prices));
  }
  document.dispatchEvent(new CustomEvent('blinker-catalogue-prices', {detail}));`;
  reader = reader.slice(0, reader.indexOf(start)) + pagePrices
    + reader.slice(reader.indexOf(end) + end.length);
  fs.writeFileSync(readerFile, reader);

  const index = fs.readFileSync(indexFile, 'utf8');
  const original = '<th scope="col">Referência</th><th scope="col">Descrição</th><th scope="col">Preço</th><th scope="col">Embalagem</th></tr></thead><tbody id="catalog-prices">';
  const columns = '<th scope="col">Referência</th><th scope="col">PVP sem IVA</th><th scope="col">Descrição</th><th scope="col">Embalagem</th></tr></thead><tbody id="catalog-prices">';
  assert(index.includes(original), 'Colunas da tabela de PVP em falta');
  fs.writeFileSync(indexFile, index.replace(original, columns)
    .replace(/catalog\.js\?v=[a-f0-9]+/, 'catalog.js?v=' + digest(reader)));
}

module.exports = function buildCataloguePrices() {
  patchReader();
  return catalogueLayouts();
};
