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

function patchThumbnails(reader) {
  function replace(before, after) {
    assert.equal(reader.split(before).length, 2, 'Controlos das miniaturas em falta');
    reader = reader.replace(before, () => after);
  }

  const sourceSelection = "const nextBase='catalogs/'+selected+'/';";
  replace(sourceSelection, sourceSelection + "$('catalog-original').removeAttribute('href');");

  replace("if(section)end=data.toc.find(t=>t.level===1&&t.page>section)?.page||end;",
    `if (section) {
  const chapters = data.toc.filter(entry => entry.level === 1);
  const chapter = chapters.find(entry => entry.page === section);
  end = chapter?.lastPage != null ? chapter.lastPage + 1
    : chapters.find(entry => entry.page > section)?.page ?? end;
}`);
  replace('function filter(){', `let hasCatalogueQuery = false;
function filter(){
  hasCatalogueQuery = Boolean($('catalog-search').value.trim());
`);
  replace('function paint(){', `const thumbnailPageSize = 12;
function thumbnailPages() {
  return hasCatalogueQuery || $('catalog-section').value || $('catalog-subsection').value
    ? results : data.pages;
}
function selectedThumbnailGroup() {
  const index = thumbnailPages().indexOf(results[position]);
  return Math.floor(Math.max(0, index) / thumbnailPageSize);
}
function selectThumbnail(page) {
  const index = results.indexOf(page);
  if (index < 0) return;
  position = index;
  paint();
  $('catalog-reader').scrollIntoView({behavior: 'smooth', block: 'start'});
}
function paint(){
  const pages = thumbnailPages();
  const firstThumbnail = group * thumbnailPageSize;
  const nextThumbnail = firstThumbnail + thumbnailPageSize;
`);
  replace("const total=results.length,selected=results[position];", `const total=results.length,selected=results[position];
  if (data.source_url?.startsWith('/api/private-catalogue-pdf?')) {
    const page = selected?.page ?? 1;
    $('catalog-original').href = data.source_url + (page > 1 ? '&page=' + page : '');
  }
`);
  replace('position=0;group=0;paint()', 'position=0;group=selectedThumbnailGroup();paint()');
  replace('results.slice(group*12,(group+1)*12)', 'pages.slice(firstThumbnail, nextThumbnail)');
  replace("position=results.indexOf(p);paint();$('catalog-reader').scrollIntoView({behavior:'smooth',block:'start'})",
    'selectThumbnail(p)');
  replace("(group+1)*12>=total", 'nextThumbnail >= pages.length');
  replace("total?'Miniaturas '+(group*12+1)+'–'+Math.min((group+1)*12,total)+' de '+total",
    "pages.length?'Miniaturas '+(firstThumbnail+1)+'–'+Math.min(nextThumbnail,pages.length)+' de '+pages.length");
  replace('async function loadCatalog(){', 'async function loadCatalog(tocIndex){');
  replace("fillSubsections();$('catalog-loading').hidden=true;", `if (Number.isInteger(tocIndex) && data.toc[tocIndex]) {
  const section = data.toc.slice(0, tocIndex + 1).findLast(entry => entry.level === 1);
  if (section) $('catalog-section').value = String(section.page);
}
fillSubsections();
if (Number.isInteger(tocIndex) && data.toc[tocIndex]?.level > 1) {
  $('catalog-subsection').value = String(tocIndex);
}
$('catalog-loading').hidden=true;`);
  replace('filter()}catch(e)', 'filter();return request}catch(e)');
  replace('window.openCatalogPage=async(slug,page)=>', 'window.openCatalogPage=async(slug,page,tocIndex)=>');
  replace("await loadCatalog();if(!data||base!==", "const request=await loadCatalog(tocIndex);if(request!==requestId||!data||base!==");

  assert.equal(reader.split('Math.floor(position/12)').length, 4);
  return reader.replaceAll('Math.floor(position/12)', 'selectedThumbnailGroup()');
}

function patchReader() {
  let reader = patchThumbnails(fs.readFileSync(readerFile, 'utf8'));
  const start = "const matched=selected.references.map(ref=>prices.get(ref)).filter(Boolean);";
  const end = "$('catalog-price-table').hidden=!matched.length";
  assert.equal(reader.split(start).length, 2, 'Tabela de PVP do leitor em falta');
  assert.equal(reader.split(end).length, 2, 'Fim da tabela de PVP do leitor em falta');
  const pagePrices = `const detail = {
    slug: base.split('/')[1], number: selected.page, image,
    ocr: selected.text_source === 'ocr',
    title: selected.title,
    text: selected.reference_method === 'rejected_misattribution' ? '' : selected.text,
    rows: selected.reference_method === 'rejected_misattribution' ? [] :
      [...new Set(selected.references)].map(ref => prices.get(ref) || [ref]),
  };
  if (/^(auto|manutencao)-pequeno-material$/.test(detail.slug) && selected.reference_method !== 'rejected_misattribution') {
    Object.assign(detail, window.BlinkerCataloguePrices.smallMaterialPrices(selected, prices));
  }
  if (detail.slug === 'parafusos') {
    detail.screwSectionStart = Number($('catalog-section').value);
    if (selected.reference_method !== 'rejected_misattribution') {
      const screws = window.BlinkerScrewCatalogue.indexTariff(prices);
      detail.screwArticles = screws.filter(article => article.matches.some(page => page.number === detail.number));
    }
  }
  document.dispatchEvent(new CustomEvent('blinker-catalogue-prices', {detail}));`;
  reader = reader.slice(0, reader.indexOf(start)) + pagePrices
    + reader.slice(reader.indexOf(end) + end.length);
  fs.writeFileSync(readerFile, reader);

  const originalLink = /<a\b(?=[^>]*\bid=(["'])catalog-original\1)[^>]*>/i;
  const html = fs.readFileSync(indexFile, 'utf8');
  assert(originalLink.test(html), 'Ligação para a fonte do catálogo em falta');
  const index = html.replace(originalLink, tag => tag.replace(/\s+href\s*=\s*(?:"[^"]*"|'[^']*')/i, ''));
  const original = '<th scope="col">Referência</th><th scope="col">Descrição</th><th scope="col">Preço</th><th scope="col">Embalagem</th></tr></thead><tbody id="catalog-prices">';
  const columns = '<th scope="col">Referência</th><th scope="col">PVP sem IVA</th><th scope="col">Descrição</th></tr></thead><tbody id="catalog-prices">';
  assert(index.includes(original), 'Colunas da tabela de PVP em falta');
  const brand = '<label>Marca<select aria-label="Marca do catálogo"><option>Blinker</option></select></label>';
  assert.equal(index.split(brand).length, 2, 'Seletor de marca do catálogo em falta');
  fs.writeFileSync(indexFile, index.replace(brand, '').replace(original, columns)
    .replace('id="catalog-price-table" hidden><table>', 'id="catalog-price-table" hidden><table><caption class="catalog-page-products-title">Produtos desta página</caption>')
    .replace(/catalog\.js\?v=[a-f0-9]+/, 'catalog.js?v=' + digest(reader)));
}

module.exports = function buildCataloguePrices() {
  patchReader();
  return catalogueLayouts();
};
