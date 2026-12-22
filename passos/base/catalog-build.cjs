const fs=require('fs'),path=require('path'),zlib=require('zlib');
const output=path.resolve('public');fs.mkdirSync(output,{recursive:true});
function unpack(archive, directory=output){
 const bytes=zlib.gunzipSync(archive);
 for(let offset=0;offset+512<=bytes.length;){
  const header=bytes.subarray(offset,offset+512);if(header.every(v=>v===0))break;
  const name=header.subarray(0,100).toString('utf8').split('\0')[0],prefix=header.subarray(345,500).toString('utf8').split('\0')[0];
  const size=parseInt(header.subarray(124,136).toString('ascii').replace(/\0/g,'').trim()||'0',8),type=String.fromCharCode(header[156]);
  if(!Number.isFinite(size)||size<0||offset+512+size>bytes.length)throw Error('Invalid archive');
  if(type==='0'||type==='\0'||type==='5'){
   const destination=path.resolve(directory,prefix?prefix+'/'+name:name);
   if(!destination.startsWith(directory+path.sep))throw Error('Invalid archive path');
   if(type==='5')fs.mkdirSync(destination,{recursive:true});else{fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,bytes.subarray(offset+512,offset+512+size))}
  }
  offset+=512+Math.ceil(size/512)*512;
 }
}
const production = process.env.VERCEL_ENV === 'production';
const input = production ? path.resolve('.blinker-catalogue-inputs') : process.cwd();
if (production) {
  require('node:child_process').execFileSync(process.execPath, [
    'passos/base/supabase-catalogue-base.cjs', input,
  ], {stdio: 'inherit', timeout: 240000});
  for (const {file} of require('../../dados/referencias/catalogue-base-v1.json')) {
    unpack(fs.readFileSync(path.join(input, file)), input);
  }
}
const archives = path.join(input, 'dados', 'arquivos');
for (const archive of fs.readdirSync(archives).filter(n => /^package-\d+\.tgz$/.test(n)).sort()) {
  unpack(fs.readFileSync(path.join(archives, archive)));
}
if (process.env.VERCEL_ENV === 'production') {
 require('node:child_process').execFileSync(process.execPath, [
  'passos/base/supabase-tariff.cjs',
  path.join(output, 'data/prices-2026-11-11.json'),
 ], {stdio: 'inherit'});
}
if (process.env.VERCEL_ENV === 'production') {
 require('node:child_process').execFileSync(process.execPath, [
  'passos/base/supabase-products.cjs', output,
 ], {stdio: 'inherit'});
}
require('./food-industry-references.cjs')(output);
const privatePdfPages = process.env.BLINKER_PDF_SIGNER_URL && process.env.BLINKER_PDF_SIGNER_KEY
 ? require('../../dados/referencias/pdfs-privados.json') : {};
if (production && !privatePdfPages['veiculos-industriais']) {
  throw Error('PDF privado de Veículos Industriais em falta');
}
const industrialUrl = production
  ? '/api/private-catalogue-pdf?document=veiculos-industriais'
  : process.env.BLINKER_INDUSTRIAL_CATALOGUE_URL;
const industrialKey = process.env.BLINKER_INDUSTRIAL_CATALOGUE_KEY;
if (industrialUrl || industrialKey) {
  require('./industrial-catalogue-build.cjs')(output, unpack, industrialUrl, industrialKey, input);
}
const assets = path.join(input, 'recursos', 'assets');
if (fs.existsSync(assets)) fs.cpSync(assets, path.join(output, 'assets'), {recursive: true});
if (process.env.VERCEL_ENV === 'production' || (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'preview-fichas-supabase')) {
 require('node:child_process').execFileSync(process.execPath, [
  'passos/base/supabase-sheets-preview.cjs', output,
 ], {stdio: 'inherit'});
}
const maintenance = require('./maintenance-references.cjs');
maintenance.restoreReferences(output);
const screwCatalogue = require('../../src/catalogos/screw-catalogue.js');
let totalPages=0;
const documentPageFiles = {};
const documentSourceBuckets = new Map();
const catalogTitles = [];
const documentBucketFor = ref => ref.slice(0, 2).toUpperCase().replace(/[^A-Z0-9]/g, '_');
for(const slug of fs.readdirSync(path.join(output,'catalogs'))){
 const folder=path.join(output,'catalogs',slug);if(!fs.statSync(folder).isDirectory())continue;
 const meta=JSON.parse(fs.readFileSync(path.join(folder,'index.json'),'utf8'));
 const privatePdf = Object.hasOwn(privatePdfPages, slug) && meta.page_count === privatePdfPages[slug];
 if (privatePdf) meta.source_url = '/api/private-catalogue-pdf?document=' + encodeURIComponent(slug);
 if (slug === screwCatalogue.slug) {
  meta.toc = screwCatalogue.sections.map(([title, page, lastPage]) => ({title, page, lastPage, level: 1}));
  meta.toc_source = 'printed_index';
 }
 if (privatePdf || slug === screwCatalogue.slug) {
  fs.writeFileSync(path.join(folder, 'index.json'), JSON.stringify(meta));
 }
 const documentFiles = documentPageFiles[slug] = {};
 const pages=meta.page_files.flatMap(file=>{
  const records = JSON.parse(fs.readFileSync(path.join(folder,file),'utf8'));
  for (const page of records) documentFiles[page.page] = 'catalogs/' + slug + '/' + file;
  return records;
 });
 if(pages.length!==meta.page_count)throw Error('Incomplete page index: '+slug);
 const catalogueId = catalogTitles.push([slug, meta.title]) - 1;
 const references = new Map();
 for (const page of pages) {
  const image = page.image || 'catalogs/'+slug+'/page-'+String(page.page).padStart(4,'0')+'.webp';
  if (!fs.existsSync(path.join(output,image))) throw Error('Missing catalog image: '+image);
  if (page.reference_method === 'rejected_misattribution') continue;
  const hasText = Boolean(page.text?.replace(/^\d+\t[^\r\n]*/gm, '').trim());
  for (const ref of new Set((page.references || []).map(String))) {
   const previous = references.get(ref);
   if (!previous || (!previous.hasText && hasText)) references.set(ref, { page: page.page, hasText });
  }
 }
 for (const [ref, entry] of references) {
  const key = documentBucketFor(ref);
  if (!documentSourceBuckets.has(key)) documentSourceBuckets.set(key, Object.create(null));
  const bucket = documentSourceBuckets.get(key);
  (bucket[ref] ??= []).push([catalogueId, entry.page, entry.hasText]);
 }
 totalPages+=pages.length;
}
if(!fs.existsSync(path.join(output,'index.html'))||!fs.existsSync(path.join(output,'data/prices-2026-11-11.json')))throw Error('Missing application data');
// Index each reference across all catalogues, favouring a page with readable text.
const documentSourceFiles = {};
const sourceFolder = 'data/catalogue-document-sources';
fs.mkdirSync(path.join(output, sourceFolder), { recursive: true });
for (const [key, refs] of documentSourceBuckets) {
 const content = JSON.stringify(refs);
 const version = require('node:crypto').createHash('sha256').update(content).digest('hex').slice(0, 12);
 const file = sourceFolder + '/' + key + '-' + version + '.json';
 fs.writeFileSync(path.join(output, file), content);
 documentSourceFiles[key] = file;
}
console.log('Catálogos nas fichas: ' + catalogTitles.length + ' · referências: '
 + [...documentSourceBuckets.values()].reduce((total, bucket) => total + Object.keys(bucket).length, 0));

// Present the existing documentary sources inside the product sheet.
const documentsPath = path.join(output, 'product-documents.js');
let documents = fs.readFileSync(documentsPath, 'utf8');
const source = fs.readFileSync(path.join('src', 'catalogos', 'product-document-content.js'), 'utf8')
  .replace('DOCUMENT_PAGE_FILES', () => JSON.stringify(documentPageFiles))
  .replace('DOCUMENT_SOURCE_FILES', () => JSON.stringify(documentSourceFiles))
  .replace('DOCUMENT_CATALOG_TITLES', () => JSON.stringify(catalogTitles))
  .replace('MAINTENANCE_LIGHTING_ARTICLES', () => JSON.stringify(maintenance.lightingArticles()));
const legacyStart = documents.indexOf(' Promise.all([productDocumentRecord(ref),documentRegistry()])');
const legacyCatch = documents.indexOf(' }).catch(', legacyStart);
const legacyEnd = documents.indexOf('\n};', legacyCatch);
if (legacyStart < 0 || legacyCatch < 0 || legacyEnd < 0 || !documents.includes('const documentOriginalDetail=detail;')) {
 throw Error('Product document renderer missing');
}
documents = documents.slice(0, legacyStart)
 + ` renderProductDocument(panel, ref, Boolean(PRODUCT_TECH_SHEETS[ref])).catch(() => {
  if (panel.isConnected) panel.textContent = 'Não foi possível carregar as fontes do catálogo.';
 });` + documents.slice(legacyEnd);
documents = documents.replace(" if(PRODUCT_TECH_SHEETS[ref])return;\n", '');
documents = documents.replace('const documentOriginalDetail=detail;', () => source + '\nconst documentOriginalDetail=detail;');
documents = documents.replace(".map(s=>'<details><summary>'", ".map(s=>'<details open><summary>'");
documents = documents.replace("<pre>'+esc(s.text)+'</pre>", "<div class=\"document-page-text\">'+readableCatalogueText(s.text)+'</div>");
new (require('node:vm').Script)(documents);
fs.writeFileSync(documentsPath, documents);

// Content fingerprints make installed browsers fetch each changed script anew.
const entry=path.join(output,'index.html');let html=fs.readFileSync(entry,'utf8');
html=html.replace(/<script src="([^"?]+\.js)(?:\?[^"]*)?"/g,(tag,file)=>{const content=fs.readFileSync(path.join(output,file));const version=require('crypto').createHash('sha256').update(content).digest('hex').slice(0,12);return '<script src="'+file+'?v='+version+'"'});
fs.writeFileSync(entry,html);
console.log('Static catalog built: 28,322 current prices and '+totalPages+' catalog pages.');
