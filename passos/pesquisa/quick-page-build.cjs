// Puts the new product search (src/pesquisa/) into the main page, in place of the older interface.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..', '..');
const references = path.join(root, 'dados', 'referencias');
const source = path.join(root, 'src', 'pesquisa');
const output = path.join(root, 'public');
const index = path.join(output, 'index.html');
const html = fs.readFileSync(index, 'utf8');
const read = file => fs.readFileSync(file, 'utf8');
const hash = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 12);

// The page script relies on these parts of the main page.
for (const needed of ['<main', 'id="prod"', 'id="product-filters"', 'id="family"', 'id="catalog"', 'id="sort"',
  'id="clear-filters"', 'const searchPhotos=']) {
  assert(html.includes(needed), 'Elemento em falta na página principal: ' + needed);
}
assert(!html.includes('pesquisa/page.js'), 'A nova pesquisa já está na página');

const hourtecPages = JSON.parse(read(path.join(references, 'hourtec-pages.json')));
const wahlen = JSON.parse(read(path.join(references, 'wahlen-references.json')));
const brands = {
  referenceFamilyNames: JSON.parse(read(path.join(references, 'nomes-familias.json'))),
  hourtec: [...new Set(Object.values(hourtecPages).flatMap(pages => pages.flatMap(page => page[1])).map(String))],
  wahlen: [...wahlen.tariff, ...wahlen.catalog],
  wahlenMachines: wahlen.machines,
};
// Promotion prices come from the protected deployment's environment.
const promotion = process.env.BLINKER_TOOLS_PROMOTION_2026_12_PRICES;
if (process.env.VERCEL_ENV === 'production') {
  assert(promotion, 'Preços da promoção de ferramentas em falta');
}
const promotionRows = promotion ? JSON.parse(promotion) : [];
if (promotion) {
  assert.equal(new Set(promotionRows.map(([ref]) => ref)).size, promotionRows.length, 'Referência promocional repetida');
  assert.deepEqual([...new Set(promotionRows.map(([, , page]) => page))], Array.from({ length: 14 }, (_, i) => i + 1),
    'Páginas em falta na promoção de ferramentas');
  for (const [ref, cents] of promotionRows) {
    assert(/^\d{5,}$/.test(ref) && Number.isSafeInteger(cents) && cents > 0, 'Preço promocional inválido: ' + ref);
  }
  brands.promotions = Object.fromEntries(promotionRows.map(([ref, cents]) => [ref, cents / 100]));
  brands.toolsPromotionPages = Object.fromEntries(promotionRows.map(([ref, , page]) => [ref, page]));
}

const monthlyRows = JSON.parse(process.env.BLINKER_MONTHLY_PROMOTION_2026_12 || '[]');
const monthlyProducts = [];
// Quantities and unit/pack labels checked against O-021126-A-VI NOVEMBRO.
// The published amounts and original condition text remain in the campaign data.
const monthlyQuantities = JSON.parse(read(path.join(references, 'promocao-dezembro-quantidades.json')));
const monthlyTerms = new Map(monthlyQuantities.flatMap(([page, refs, quantities, units]) =>
  refs.split(' ').map(ref => [ref, { page, quantities, units }])));
brands.monthlyPromotions = {};
if (monthlyRows.length) {
  assert.deepEqual([...new Set(monthlyRows.map(([, page]) => page))],
    Array.from({ length: 26 }, (_, i) => i + 1), 'Páginas em falta na promoção mensal');
}
for (const [ref, page, prices, name, contents] of monthlyRows) {
  assert(/^\d{5,}$/.test(ref) && !Object.hasOwn(brands.monthlyPromotions, ref),
    'Referência mensal inválida ou repetida: ' + ref);
  assert(prices.length && prices.every(([cents, condition]) => Number.isSafeInteger(cents)
    && (cents > 0 || (cents === 0 && condition && prices.length === 1)) && typeof condition === 'string'),
  'Condição promocional inválida: ' + ref);
  const printed = monthlyTerms.get(ref);
  const tiers = printed?.page === page && printed.quantities.length === prices.length
    ? prices.map(([cents, condition], index) => {
      const quantity = printed.quantities[index];
      const unit = printed.units?.[index] ?? 'unit';
      const size = quantity + (quantity === 1 ? ' unidade' : ' unidades');
      return [cents, condition || (unit === 'pack' ? 'Pack de ' + size : 'Compra de ' + size), unit, quantity];
    })
    : prices;
  const pack = /^pack\b/i.test(name || '') || (page === 14 && ref === '7001250');
  brands.monthlyPromotions[ref] = { prices: tiers, contents, pack, page };
  if (name) monthlyProducts.push([ref, name, null, '', 'Pack']);
}

const volume = process.env.BLINKER_VOLUME_PROMOTION_PRICES;
if (process.env.VERCEL_ENV === 'production') {
  assert(volume, 'Preços da promoção de volume em falta');
}
brands.volumePromotions = volume ? JSON.parse(volume) : {};
for (const [ref, { prices, contents }] of Object.entries(brands.volumePromotions)) {
  assert(/^\d{5,}$/.test(ref) && prices.length && prices.every(([cents, condition]) =>
    Number.isSafeInteger(cents) && cents > 0 && typeof condition === 'string' && condition)
    && (contents == null || typeof contents === 'string'), 'Condição de volume inválida: ' + ref);
}

brands.sortidosPromotions = JSON.parse(process.env.BLINKER_SORTIDOS_PROMOTION_PRICES || '{}');
for (const [ref, offer] of Object.entries(brands.sortidosPromotions)) {
  assert(/^\d{5,}$/.test(ref) && offer.prices.length === 1 && Number.isSafeInteger(offer.prices[0][0]) && offer.prices[0][0] > 0, 'Preço de sortido inválido: ' + ref);
}
const catalogRoot = path.join(output, 'catalogs');
const catalogues = fs.readdirSync(catalogRoot).flatMap(slug => {
  const dir = path.join(catalogRoot, slug);
  const file = path.join(dir, 'index.json');
  if (!fs.existsSync(file)) return [];
  const meta = JSON.parse(read(file));
  const pages = meta.pages || meta.page_files.flatMap(name => JSON.parse(read(path.join(dir, name))));
  return [{ slug, meta, pages }];
});

const sparco = catalogues.find(({ slug }) => slug === 'calcado-sparco');
const sparcoLayout = JSON.parse(read(path.join(references, 'sparco-modelos.json')));
brands.sparcoPrices = require('../catalogos/sparco-prices.cjs')(
  sparcoLayout,
  sparco.meta,
  JSON.parse(read(path.join(output, 'data', 'prices-2026-11-11.json'))),
);
const sparcoSheetsFile = path.join(output, 'sparco-model-sheets.json');
if (fs.existsSync(sparcoSheetsFile)) {
  const sheets = JSON.parse(read(sparcoSheetsFile));
  const models = new Map(sheets.map(model => [model.reference, model]));
  assert.equal(models.size, sheets.length, 'Ficha Sparco repetida');
  const expected = Object.entries(sparcoLayout.pages).flatMap(([page, entries]) =>
    entries.map(([reference]) => [reference, Number(page)]));
  assert.equal(models.size, expected.length, 'Cobertura das fichas Sparco incompleta');
  brands.sparcoSheets = Object.fromEntries(expected.map(([reference, page]) => {
    const model = models.get(reference);
    assert(model?.pdf_sha256 === sparcoLayout.pdfSha256 && model.page === page,
      'Ficha Sparco divergente do catálogo: ' + reference);
    const { title, summary, sections } = model.sheet;
    assert(title?.trim() && summary?.trim() && Array.isArray(sections) && sections.length
      && sections.every(row => row.length === 2 && row.every(value => typeof value === 'string' && value.trim())),
      'Ficha Sparco incompleta: ' + reference);
    return [reference, { title, summary, sections, page }];
  }));
  fs.unlinkSync(sparcoSheetsFile);
}
assert(process.env.VERCEL_ENV !== 'production' || brands.sparcoSheets, 'Fichas Sparco indisponíveis');

// Keep the first documented page for each reference in each catalogue.
const { documentedSmallMaterialReferences } = require('../../src/catalogos/screw-catalogue.js');
const catalogueTariff = new Map(JSON.parse(read(path.join(output, 'data', 'prices-2026-11-11.json')))
  .rows.map(row => [String(row[0]), row]));
const catalogueNames = [];
const cataloguePagesByRef = Object.create(null);
for (const { slug, meta, pages } of catalogues) {
  const catalogueId = catalogueNames.push([slug, meta.title]) - 1;
  const smallMaterial = /^(auto|manutencao)-pequeno-material$/.test(slug);
  for (const page of pages) {
    if (page.reference_method === 'rejected_misattribution') continue;
    const references = smallMaterial ? documentedSmallMaterialReferences(page, catalogueTariff).known
      : new Set(page.references);
    for (const ref of references) {
      const entries = cataloguePagesByRef[ref] ??= [];
      if (entries.at(-1)?.[0] !== catalogueId) entries.push([catalogueId, page.page]);
    }
  }
}
brands.catalogueSources = { names: catalogueNames, refs: cataloguePagesByRef };

// Regression: every accepted catalogue/reference pair must remain discoverable.
for (const [catalogueId, [slug]] of catalogueNames.entries()) {
  const catalogue = catalogues.find(entry => entry.slug === slug);
  for (const { page, references = [], reference_method: method } of catalogue.pages) {
    if (method === 'rejected_misattribution') continue;
    for (const ref of new Set(references)) {
      const entries = cataloguePagesByRef[ref] || [];
      assert.equal(entries.filter(([id]) => id === catalogueId).length, 1,
        'Associação de catálogo ausente ou duplicada: ' + ref + ' / ' + slug + ' p. ' + page);
    }
  }
}


const industrial = catalogues.find(({ slug }) => slug === 'veiculos-industriais');
const industrialHeadings = new Map();
for (const { title, references = [] } of industrial?.pages || []) {
  for (const ref of references) {
    if (!industrialHeadings.has(ref)) industrialHeadings.set(ref, new Set());
    if (title) industrialHeadings.get(ref).add(title);
  }
}
if (industrial) {
  const catalogueTerms = industrial.meta.title + ' veículos pesados camião camiões camión camiones';
  brands.catalogueKeywords = Object.fromEntries([...industrialHeadings].map(([ref, headings]) =>
    [ref, [catalogueTerms, ...headings].join(' ')]));
}

// Catalogue sections of each reference, from every catalogue's table of contents below its top level.
function catalogueSections() {
  const titles = [], refs = {};
  for (const { slug, meta, pages } of catalogues) {
    if (slug === '1hourtec') continue;
    const toc = meta.toc || [];
    toc.forEach((entry, i) => {
      if (entry.level < 2) return;
      // "02. PORCAS E ANILHAS" and "12. P-014: ANILHAS-PORCAS" lose their numbering.
      const text = entry.title.replace(/^(?:\s*(?:\d+\.|P-\d+\s*:))+\s*/i, '').trim().toLocaleLowerCase('pt');
      if (!text) return;
      const title = text.charAt(0).toLocaleUpperCase('pt') + text.slice(1);
      let id = titles.indexOf(title);
      if (id < 0) id = titles.push(title) - 1;
      const next = toc.slice(i + 1).find(other => other.level <= entry.level);
      const end = Math.max(next ? next.page : entry.page + 1, entry.page + 1);
      for (const page of pages) {
        if (page.page < entry.page || page.page >= end) continue;
        for (const ref of page.references || []) {
          const own = refs[ref] ??= [];
          if (!own.includes(id)) own.push(id);
        }
      }
    });
  }
  return { titles, refs };
}
const sections = catalogueSections();
const washers = sections.titles.indexOf('Porcas e anilhas');
assert(washers >= 0 && Object.values(sections.refs).some(ids => ids.includes(washers)),
  'Secções dos catálogos em falta');
brands.sections = sections;
brands.catalogueReadingHeadings = Object.fromEntries(catalogues.map(({ slug, meta }) =>
  [slug, (meta.toc || []).map(({title, page}, index) => [title, page, index])]));

// Keep the hierarchy and page boundaries of each catalogue's own index.
brands.catalogueFamilies = {};
brands.catalogueSubfamilies = {};
for (const { slug, meta, pages } of catalogues) {
  const toc = meta.toc || [];
  const families = brands.catalogueFamilies[slug] = [];
  const subfamilies = brands.catalogueSubfamilies[slug] = [];
  const byPage = new Map(pages.filter(page => page.reference_method !== 'rejected_misattribution')
    .map(page => [page.page, page.references || []]));
  let rootIndex;
  for (const [index, entry] of toc.entries()) {
    if (entry.level === 1) rootIndex = index;
    if (rootIndex == null || !entry.title?.trim()) continue;
    const previous = toc.slice(0, index).findLast(other => other.level <= entry.level);
    const next = toc.slice(index + 1).find(other => other.level <= entry.level);
    // A boundary page shared by sibling headings cannot identify either one's references.
    const start = entry.page + Number(previous?.level === entry.level && previous.page === entry.page);
    const end = next?.page ?? meta.page_count + 1;
    const refs = new Set();
    for (let page = start; page < end; page++) {
      for (const ref of byPage.get(page) || []) refs.add(ref);
    }
    if (entry.level === 1) families.push([entry.title, entry.page, index, [...refs]]);
    else {
      const parent = toc.slice(0, index).findLast(other => other.level < entry.level);
      if (parent) subfamilies.push([parent.title, entry.title, [...refs], index, entry.page, rootIndex]);
    }
  }
}

// Values transcribed from catalogue tables, by reference.
function catalogueTables() {
  const file = JSON.parse(read(path.join(references, 'tabelas-anilhas.json')));
  const tables = [], refs = {};
  for (const table of file.tabelas) {
    for (const [references, values] of table.linhas) {
      assert.equal(values.length, table.colunas.length, 'Colunas erradas: ' + table.tabela + ' ' + references);
      references.forEach((ref, i) => {
        if (!ref) return;
        assert(!refs[ref], 'Referência repetida nas tabelas: ' + ref);
        refs[ref] = [tables.length, table.acabamentos?.[i] || '', values];
      });
    }
    tables.push({
      table: table.tabela, norm: table.norma || table.tabela.match(/DIN \d+/)?.[0] || '',
      columns: table.colunas, page: table.pagina, slug: file.slug,
    });
  }
  return { tables, refs };
}
brands.catalogue = catalogueTables();
const Guided = require('../../src/pesquisa/guided-characteristics.js');
brands.guidedCharacteristics = Guided.buildIndex(catalogues, brands,
  require('../base/maintenance-references.cjs').lightingArticles(), catalogueTariff);
const guideRows = Object.values(brands.guidedCharacteristics).reduce((sum, rows)=>sum+rows.length,0);
assert(guideRows > 0, 'Características documentadas em falta');
const guidedClampCount=Object.values(brands.guidedCharacteristics).filter(rows=>rows.some(row=>row[0]==='clampType')).length;
console.log('Pesquisa guiada: '+Object.keys(brands.guidedCharacteristics).length+
  ' referências com '+guideRows+' características e fontes documentadas; '+guidedClampCount+' abraçadeiras de tabelas confirmadas.');


const Wipers = require('../../src/pesquisa/wiper-fitment.js');
brands.wiperFitments = Wipers.buildIndex(catalogues, catalogueTariff);
const wiperIndex = brands.wiperFitments;
console.log('Escovas por veículo: '+wiperIndex.rows.length+' aplicações, '+wiperIndex.options.length+
  ' referências de escovas, '+wiperIndex.verifiedPages+' páginas verificadas do catálogo.');

const target = path.join(output, 'pesquisa');
fs.mkdirSync(target, { recursive: true });
function emit(name, content) {
  fs.writeFileSync(path.join(target, name), content);
  return 'pesquisa/' + name + '?v=' + hash(content);
}
const privatePdfPages = require('../../dados/referencias/pdfs-privados.json');
const privatePdfs = process.env.BLINKER_PDF_SIGNER_URL && process.env.BLINKER_PDF_SIGNER_KEY;
const privatePdfUrl = document => '/api/private-catalogue-pdf?document=' + encodeURIComponent(document);
const leafletPages = Object.fromEntries(['tools', 'monthly', 'volume', 'sortidos']
  .map(campaign => [campaign, privatePdfPages[campaign]]));
brands.promotionLeaflets = {};
if (privatePdfs) {
  brands.promotionLeaflets = Object.fromEntries(Object.entries(leafletPages)
    .map(([campaign, pages]) => [campaign, { url: privatePdfUrl(campaign), pages }]));
  brands.privateMonthlyPackPages = { '97501701': 1, '97501702': 2, '97501703': 3 };
}

const campaignPreview = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'preview-volume-supabase';
if (campaignPreview || process.env.VERCEL_ENV === 'production') {
  const { execFileSync } = require('node:child_process');
  const { collect } = require('./supabase-campaigns.cjs');
  const { isDeepStrictEqual } = require('node:util');
  const monthly = brands.monthlyPromotions;
  const sortidos = brands.sortidosPromotions;
  const tools = Object.fromEntries(promotionRows.map(([reference,cents,page]) => [reference,{prices:[[cents,'']],page}]));
  const result = JSON.parse(execFileSync(process.execPath, [
    path.join(__dirname,'supabase-campaigns.cjs'),
  ], {encoding:'utf8',stdio:['ignore','pipe','inherit']}));
  const fromMonthly = collect(result.monthly);
  const fromTools = collect(result.tools).offers;
  const fromSortidos = collect(result.sortidos).offers;
  const fromVolume = collect(result.volume,true).offers;
  if (!campaignPreview) {
    const clean = object => JSON.parse(JSON.stringify(object));
    assert(isDeepStrictEqual(fromMonthly.offers,clean(monthly)),'Ofertas do mês divergentes');
    assert(isDeepStrictEqual(fromMonthly.monthlyProducts,monthlyProducts),'Produtos especiais do mês divergentes');
    assert(isDeepStrictEqual(fromTools,tools),'Ferramentas divergentes');
    const withoutPages = offers => Object.fromEntries(Object.entries(offers)
      .map(([ref, {pages, ...offer}]) => [ref, offer]));
    assert(isDeepStrictEqual(withoutPages(fromSortidos),clean(withoutPages(sortidos))),'Sortidos divergentes');
    const comparableVolume = offers => Object.fromEntries(Object.entries(offers).map(([ref, offer]) => [ref,{
      contents: offer.contents ?? null, prices: offer.prices.map(tier=>tier.slice(0,2)),
    }]));
    assert(isDeepStrictEqual(comparableVolume(fromVolume),comparableVolume(brands.volumePromotions)),'Volume divergente');
  }
  const offersByCampaign = {monthly: fromMonthly.offers, tools: fromTools, sortidos: fromSortidos, volume: fromVolume};
  for (const [campaign, offers] of Object.entries(offersByCampaign)) {
    assert(Object.keys(offers).length > 0, 'Ofertas em falta: ' + campaign);
    for (const [ref, offer] of Object.entries(offers)) {
      const pages = offer.pages ?? [offer.page];
      assert(pages.length && pages.every(page => Number.isSafeInteger(page) && page > 0 && page <= leafletPages[campaign]),
        'Página promocional inválida: ' + campaign + ' / ' + ref);
    }
  }
  brands.monthlyPromotions = fromMonthly.offers;
  brands.sortidosPromotions = fromSortidos;
  brands.volumePromotions = fromVolume;
  brands.promotions = Object.fromEntries(Object.entries(fromTools).map(([ref,offer])=>[ref,offer.prices[0][0]/100]));
  brands.toolsPromotionPages = Object.fromEntries(Object.entries(fromTools).map(([ref,offer])=>[ref,offer.page]));
  monthlyProducts.splice(0,monthlyProducts.length,...fromMonthly.monthlyProducts);
  const counts = Object.entries(result).map(([slug,rows]) => slug + '=' + rows.length);
  const appearances = new Map();
  for (const offers of [fromMonthly.offers,fromTools,fromSortidos,fromVolume]) {
    for (const ref of Object.keys(offers)) appearances.set(ref,(appearances.get(ref) ?? 0)+1);
  }
  console.log('Campanhas verificadas no Supabase: ' + counts.join(', ') +
    ' · Referências em várias campanhas: ' + [...appearances.values()].filter(count=>count>1).length);
}

const maintenanceProducts = Object.entries(require('../base/maintenance-references.cjs').lightingArticles())
  .map(([ref, { title }]) => [ref, title, null, '', '']);
const dataUrl = emit('data.js', 'window.QUICK_DATA=' + JSON.stringify(brands) + ';\n'
  + 'for (const row of ' + JSON.stringify([...monthlyProducts, ...maintenanceProducts]) + ') {\n'
  + '  if (!PRODUCTS.some(p => p[0] === row[0])) PRODUCTS.push(row);\n}\n');
const coreUrl = emit('search-core.js', read(path.join(source, 'search-core.js')));
const guidedUrl = emit('guided-characteristics.js', read(path.join(source, 'guided-characteristics.js')));
const wiperUrl = emit('wiper-fitment.js', read(path.join(source, 'wiper-fitment.js')));
const wiperUiUrl = emit('wiper-ui.js', read(path.join(source, 'wiper-ui.js')));
const objectiveUrl = emit('objective-search.js', read(path.join(source, 'objective-search.js')));
const chatUrl = emit('catalogue-chat.js', read(path.join(source, 'catalogue-chat.js')));
const { terms, catalogueMatches } = require('../../src/pesquisa/objective-search.js');
const objectiveContext = vm.createContext({});
vm.runInContext(read(path.join(output, 'search-engine.js')), objectiveContext);
const normalize = objectiveContext.BlinkSearch.normalize;
const objectivePages = catalogues.map(({ slug, meta, pages }) => [slug, meta.title, pages.flatMap(page => {
  if (!page.title && !page.text) return [];
  if (page.reference_method === 'rejected_misattribution') return [];
  const title = page.title || 'Página ' + page.page;
  // Some OCR pages also contain embedded TSV geometry, which is not readable content.
  const text = (page.text || '').replace(/^\d+\t[^\r\n]*/gm, '');
  return [[page.page, title, terms(normalize, title).join(' '), terms(normalize, title + ' ' + text).join(' '),
    (page.references || []).map(String)]];
})]);
const objectivePagesUrl = emit('objective-pages.json', JSON.stringify(objectivePages));
const pdfPackage = path.dirname(require.resolve('pdfjs-dist/package.json'));
const pdfBuild = path.join(pdfPackage, 'legacy', 'build');
const pdfTarget = path.join(output, 'pdfjs');
fs.mkdirSync(pdfTarget, { recursive: true });
for (const name of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
  fs.copyFileSync(path.join(pdfBuild, name), path.join(pdfTarget, name));
}
for (const name of ['cmaps', 'iccs', 'standard_fonts', 'wasm']) {
  fs.cpSync(path.join(pdfPackage, name), path.join(pdfTarget, name), { recursive: true });
}
fs.copyFileSync(path.join(pdfPackage, 'LICENSE'), path.join(pdfTarget, 'LICENSE'));
const catalogueInput = process.env.VERCEL_ENV === 'production' ? path.join(root, '.blinker-catalogue-inputs') : root;
fs.cpSync(path.join(catalogueInput, 'recursos', 'catalogos-hd'), path.join(output, 'catalogos-hd'), { recursive: true });
const pdfImageUrl = emit('pdf-image.mjs', read(path.join(source, 'pdf-image.mjs')));
const imageSources = JSON.parse(read(path.join(references, 'catalogos-originais.json')));
if (privatePdfs) {
  const partEndsByCatalogue = {
    'auto-geral': [285, 570, 855, 1140, 1425, 1705],
    'auto-pequeno-material': [120, 240],
    'manutencao-geral': [275, 550, 825, 1100, 1375, 1650],
  };
  for (const {slug, meta} of catalogues) {
    const url = privatePdfUrl(slug);
    if (meta.source_url !== url) continue;
    const pages = privatePdfPages[slug];
    const partEnds = partEndsByCatalogue[slug];
    assert.equal(pages, meta.page_count, 'Páginas do catálogo privado divergentes: ' + slug);
    if (partEnds) assert.equal(partEnds.at(-1), pages, 'Última parte do catálogo em falta: ' + slug);
    imageSources[slug] = { url, pages, partEnds };
  }
}
const imageSourcesUrl = emit('image-sources.json', JSON.stringify(imageSources));
const cataloguePrices = require('../catalogos/catalogue-price-build.cjs')();
const productExplanationUrl = emit('product-explanation.js', read('src/catalogos/product-explanation.js'));
const screwCatalogueUrl = emit('screw-catalogue.js', read('src/catalogos/screw-catalogue.js'));
const cataloguePricesUrl = emit('catalogue-prices.js', read(path.join(source, 'catalogue-prices.js'))
  .replace('CATALOGUE_PRICE_ASSETS', JSON.stringify(cataloguePrices)));
const pageUrl = emit('page.js', read(path.join(source, 'page.js'))
  .replaceAll('import(PDF_IMAGE_URL)', 'import(' + JSON.stringify('./' + pdfImageUrl.split('/').pop()) + ')')
  .replace('IMAGE_SOURCES_URL', JSON.stringify(imageSourcesUrl))
  .replace('OBJECTIVE_PAGES_URL', JSON.stringify(objectivePagesUrl)));
const cssUrl = emit('page.css', read(path.join(source, 'page.css')));

const tag = url => '<script src="' + url + '"></script>';
const addition = '<link rel="stylesheet" href="' + cssUrl + '">' + [dataUrl, coreUrl, guidedUrl, wiperUrl, wiperUiUrl, objectiveUrl, chatUrl, productExplanationUrl, screwCatalogueUrl, cataloguePricesUrl, pageUrl].map(tag).join('');
fs.appendFileSync(index, '\n' + addition + '\n');

// Exercise the search against the data the main page loads.
const context = vm.createContext({ window: {} });
const dataScripts = [...html.matchAll(
  /<script src="((?:products|families|data\/(?:products|families)-[\w-]+|search-engine)\.js)(?:\?[^"]*)?"/g,
)].map(m => m[1]);
const memberships = catalogues
  .filter(({ slug }) => ['veiculos-industriais', 'industria-alimentar', 'ofertas-roupa', 'novos-gadgets', 'manutencao-geral'].includes(slug))
  .map(({ meta, pages }) => [meta.title, [...new Set(pages.flatMap(page =>
    page.reference_method === 'rejected_misattribution' ? [] : page.references || []))]]);
if (memberships.length) {
  const familiesFile = dataScripts.findLast(file => /(?:^|\/)families(?:-[\w-]+)?\.js$/.test(file));
  assert(familiesFile && memberships.every(([, refs]) => refs.length), 'Associações de catálogo em falta');
  // Use the same catalogue memberships for the reader scope and product filters.
  fs.appendFileSync(path.join(output, familiesFile), `
;for (const [name, refs] of ${JSON.stringify(memberships)}) {
  const existing = FAMILY_DATA.catalogs.indexOf(name);
  const item = String(existing < 0 ? FAMILY_DATA.catalogs.push(name) - 1 : existing);
  for (const ref of refs) {
    const entry = FAMILY_DATA.products[ref] ??= { f: [], c: [] };
    if (!entry.c.includes(item)) entry.c.push(item);
  }
}
`);
}
for (const file of [...dataScripts, 'pesquisa/data.js', 'pesquisa/search-core.js', 'pesquisa/objective-search.js', 'pesquisa/catalogue-chat.js']) {
  vm.runInContext(read(path.join(output, file)), context);
}
const extras = [...html.matchAll(/for\(const p of (\[\[.*?\]\])\)\{if\(!PRODUCTS\.some/g)]
  .flatMap(m => JSON.parse(m[1]));
context.extras = extras;
vm.runInContext(`
  for (const row of extras) if (!PRODUCTS.some(p => p[0] === row[0])) PRODUCTS.push(row);
  const objectiveSearch = ObjectiveSearch.createSearch(BlinkSearch.normalize, PRODUCTS);
  const quickSearch = QuickSearch.createSearch(BlinkSearch, PRODUCTS, window.QUICK_DATA);
  const chatReply = CatalogueChat.createReply(BlinkSearch, PRODUCTS, quickSearch, ObjectiveSearch);
`, context);
function search(text) {
  context.input = text;
  return vm.runInContext('quickSearch(input)', context);
}
for (const text of ['parafuso inox m8 20', 'limpa travões spray', 'silicome', 'whalen', '1hourtec']) {
  assert(search(text).results.length, 'Pesquisa sem resultados: ' + text);
}
assert.equal(search('04519').results[0][0], '04519');
assert.equal(search('016412').results.filter(([ref]) => ref === '016412').length, 1);
const unionPages = new Map(cataloguePagesByRef['016412'].map(([id, page]) => [catalogueNames[id][0], page]));
assert.equal(unionPages.get('auto-geral'), 1673, 'Página da referência 016412 em Auto Geral em falta');
if (industrial) {
  assert.equal(unionPages.get('veiculos-industriais'), 17, 'Página da referência 016412 em Veículos Industriais em falta');
  const refs = new Set(search('veículos industriais').results.map(([ref]) => ref));
  assert([...industrialHeadings.keys()].every(ref => refs.has(ref)), 'Referências industriais em falta na pesquisa geral');
  assert(search('ligação entre trator e semirreboque').results.some(([ref]) => ref === '016590'),
    'Pesquisa pela secção de ligação entre trator e semirreboque sem a referência esperada');
}
const paste = search('copper paste');
assert(paste.results.some(p => p[0] === '04519') && !paste.ignored.length, 'copper paste não encontra 04519');
const family = vm.runInContext(`
  const first = Object.entries(FAMILY_DATA.products).find(([, entry]) => entry.f.length);
  quickSearch('', p => QuickSearch.matchesFilters(FAMILY_DATA.products[p[0]], { family: first[1].f[0], catalog: '' }))
`, context);
assert(family.results.length, 'Filtro por família sem resultados');
// Subfamilies: only products that say "esmagamento" belong to it.
const crush = vm.runInContext(`
  const washerList = quickSearch('anilha').results;
  const type = QuickSearch.facets(washerList).find(step => step.group === 'type');
  const choice = type.values.find(option => option.value.split(' ').includes('esmagamento'));
  QuickSearch.applyFacets(washerList, [{ group: 'type', value: choice.value }])
`, context);
assert(crush.length && crush.every(p => /esmagamento/i.test(p[1])), 'Subfamília esmagamento incorreta');
// Catalogue tables: every page cited exists and the transcribed references are real products.
const known = new Set(vm.runInContext('PRODUCTS.map(p => p[0])', context));
const volumeRefs = Object.keys(brands.volumePromotions);
if (volume || campaignPreview) {
  const found = new Set(search('promoções de volume').results.map(product => product[0]));
  assert.equal(found.size, volumeRefs.length, 'Pesquisa da promoção de volume incompleta');
  for (const ref of volumeRefs) {
    assert(known.has(ref) && found.has(ref), 'Referência da promoção de volume em falta: ' + ref);
  }
}
if (promotion) {
  const promoted = search('promoções de ferramentas').results.map(product => product[0]);
  assert.equal(promoted.length, promotionRows.length, 'Pesquisa de promoções incompleta');
  const matches = new Set(promoted);
  const allPromotions = new Set([...promoted, ...Object.keys(brands.monthlyPromotions), ...volumeRefs, ...Object.keys(brands.sortidosPromotions)]);
  assert.equal(search('em promoção').results.length, allPromotions.size, 'Pesquisa de promoção no singular incompleta');
  const tapes = search('fita métrica em promoção').results.map(product => product[0]);
  assert(tapes.includes('012023') && tapes.every(ref => allPromotions.has(ref)), 'Filtro de promoção por produto incorreto');
  for (const [ref] of promotionRows) {
    assert(known.has(ref) && matches.has(ref) && search(ref).results.some(product => product[0] === ref),
      'Referência promocional em falta: ' + ref);
  }
  console.log('Promoção de ferramentas: ' + promoted.length + ' referências pesquisáveis.');
}
if (monthlyRows.length) {
  const monthlyMatches = new Set(search('promoções de dezembro').results.map(product => product[0]));
  assert.equal(monthlyMatches.size, monthlyRows.length, 'Pesquisa da promoção mensal incompleta');
  for (const [ref] of monthlyRows) {
    assert(known.has(ref) && monthlyMatches.has(ref) && search(ref).results.some(product => product[0] === ref),
      'Referência da promoção mensal em falta: ' + ref);
  }
  console.log('Promoção mensal: ' + monthlyMatches.size + ' referências pesquisáveis.');
}
const transcribed = Object.keys(brands.catalogue.refs);
const unknown = transcribed.filter(ref => !known.has(ref));
// Printed in the catalogue but absent from the price list.
assert.deepEqual(unknown.sort(), ['0883339', '17610', '1766', '1768'],'Referências desconhecidas nas tabelas');
// Application rules must point to a real product and a page listing its reference.
const evidencePages = new Map(catalogues.map(({ slug, pages }) =>
  [slug, new Map(pages.map(page => [page.page, page]))]));
const evidenceEntries = vm.runInContext('ObjectiveSearch.listEntries', context);
for (const [ref, page, slug, reviewedOcr] of evidenceEntries) {
  const sourcePage = evidencePages.get(slug)?.get(page);
  const printed = sourcePage?.references?.includes(ref)
    || (reviewedOcr && new RegExp('(?:^|[^0-9])' + ref + '(?![0-9])').test(sourcePage?.text || ''));
  assert(known.has(ref) && printed, 'Fonte em falta para ' + ref + ', ' + slug + ' p. ' + page);
}
assert.equal(objectivePages.length, catalogues.length);
assert.equal(objectivePages.filter(([, , pages]) => pages.length).length, catalogues.length);
console.log('Pesquisa por objetivo: ' + known.size + ' referências e ' + objectivePages.length + ' catálogos indexados.');
function objectiveRefs(input) {
  context.input = input;
  return Array.from(vm.runInContext('objectiveSearch(input).results.map(row => row[0])', context));
}
assert.deepEqual(objectiveRefs('Quero pintar de vermelho um painel metálico'), ['0456091', '045606']);
assert.deepEqual(objectiveRefs('Pintar de rojo un panel metálico RAL3020'), ['045606']);
assert.deepEqual(objectiveRefs('Pintar metal preto mate'), ['04562']);
assert.deepEqual(objectiveRefs('Pintar de vermelho um painel metálico RAL 9010'), []);
assert.deepEqual(objectiveRefs('Pintar metal de vermelho com tinta alimentar'), []);
assert.deepEqual(objectiveRefs('Pintar plástico de vermelho'), []);
assert.deepEqual(objectiveRefs('Limpar discos de travão 750 ml'), ['045143']);
assert.deepEqual(objectiveRefs('Soltar parafusos enferrujados'), ['04521', '04522', '04523']);
assert.deepEqual(objectiveRefs('Vedar fuga na união dos tubos de escape'), ['045471']);
assert.deepEqual(objectiveRefs('Quero lavar um carro'),
  ['0451865', '045187', '0451747', '04518845', '04518855', '045188', '0451883', '0451764', '04517645']);
assert.deepEqual(objectiveRefs('Lavar a carroçaria à mão'), ['0451865', '045187']);
assert.deepEqual(objectiveRefs('Lavar um carro sem água'), ['0451764', '04517645']);
assert.deepEqual(objectiveRefs('Lavar um carro com espuma à mão'), ['04518845', '04518855', '0451883']);
assert.deepEqual(objectiveRefs('Quero lavar um carro na máquina automática'), ['045188', '0451883']);
assert(objectiveRefs('Quero restaurar faróis').includes('4455909'));
assert(catalogueMatches(objectivePages, terms(normalize, 'restaurar faróis'), 'car-wash').some(page => page.page === 42));
console.log('Tabelas do catálogo: ' + (transcribed.length - unknown.length) + ' referências.');
const chatManual = vm.runInContext("chatReply('Que produto uso para lavar a carroçaria à mão?')", context);
assert.deepEqual(Array.from(chatManual.entries, row => row[0]), ['0451865', '045187']);
assert.equal(chatManual.evidence.get('0451865').slug, 'car-wash');
const floorRefs = ['04517325', '0451732', '0451743', '045309'];
for (const question of ['Lavar o chão de uma oficina', 'Qual é o melhor produto para tirar óleo do pavimento da oficina?']) {
  context.input = question;
  const floor = vm.runInContext('chatReply(input)', context);
  assert.deepEqual(Array.from(floor.entries, row => row[0]), floorRefs);
  assert.match(floor.usage, /25 a 33 ml/);
  assert.equal(floor.evidence.get('0451743').page, 62);
}
assert.deepEqual(objectiveRefs('Limpar chão da oficina 5 L'), ['04517325']);
assert.deepEqual(objectiveRefs('Limpar chão da oficina revestido a epóxi'), []);
const floorFollowUp = vm.runInContext(`
  chatReply('E como se usa?', chatReply('Lavar o chão de uma oficina'))
`, context);
assert.match(floorFollowUp.usage, /25 a 33 ml/);
assert.deepEqual(Array.from(floorFollowUp.entries, row => row[0]), floorRefs);
const chatPaint = vm.runInContext("chatReply('Quero pintar de vermelho um painel metálico RAL 9010')", context);
assert.equal(chatPaint.entries.length, 0);
const chatOffTopic = vm.runInContext("chatReply('Qual é a capital de Portugal?')", context);
assert.equal(chatOffTopic.entries.length, 0);
const wheelReply = vm.runInContext("chatReply('O que posso usar para limpar as jantes?')", context);
const wheelRefs = Array.from(wheelReply.entries, product => product[0]);
for (const ref of ['0451762', '045176205', '595111']) assert(wheelRefs.includes(ref), 'Limpeza de jantes: falta ' + ref);
assert(!wheelReply.entries.some(product => /^etiqueta\b/i.test(product[1])));
const { productsFromPages } = require('../../src/pesquisa/catalogue-chat.js');
const wheelPages = catalogueMatches(objectivePages, terms(normalize, 'limpeza de jantes'), 'auto-geral');
const relatedWheels = productsFromPages(wheelPages, vm.runInContext('PRODUCTS', context), name => terms(normalize, name));
assert(relatedWheels.entries.some(product => product[0] === '0451762'));
assert(!relatedWheels.entries.some(product => product[0] === '0451761'), 'A página partilhada inclui um eliminador de mosquitos');
const lacqueredPages = catalogueMatches(objectivePages, terms(normalize, 'limpar jantes lacadas'), 'auto-geral');
const lacquered = productsFromPages(lacqueredPages, vm.runInContext('PRODUCTS', context), name => terms(normalize, name));
assert(lacquered.entries.length && lacquered.entries.every(product => /jantes/i.test(product[1])));
const { isQuestion } = require('../../src/pesquisa/catalogue-chat.js');
for (const query of ['Lavar o chão de uma oficina', 'Quero pintar um painel metálico',
  'Qual é o preço da referência 04517325?', 'Como tiro ferrugem?', 'O 045309 serve para quê?']) {
  assert(isQuestion(normalize, query), 'Pergunta encaminhada para produtos: ' + query);
}
for (const query of ['045 17325', 'spray massa de cobre', 'limpa travões 750 ml',
  'tinta vermelha RAL 3020', 'detergente para lavar carro', 'rebites 4.8?']) {
  assert(!isQuestion(normalize, query), 'Produto encaminhado para respostas: ' + query);
}
assert(isQuestion(normalize, 'E a diluição?', floorFollowUp));
assert(!isQuestion(normalize, 'manual', floorFollowUp));
assert(isQuestion(normalize, 'E para lavagem automática?', chatManual));
console.log('Nova pesquisa e assistente integrados e verificados.');

