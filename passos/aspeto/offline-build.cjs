const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, '../..');
const output = path.join(root, 'public');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const choices = [
  ['base', 'Base de produtos e preços'], ['auto-geral', 'Catálogo Auto Geral'],
  ['auto-pequeno-material', 'Catálogo Auto Pequeno Material'],
  ['manutencao-geral', 'Catálogo Manutenção Geral'],
  ['manutencao-pequeno-material', 'Catálogo Manutenção Pequeno Material'],
  ['veiculos-industriais', 'Veículos Industriais'], ['promocoes', 'Promoções'],
  ['outros', 'Restantes catálogos'],
];
const promo = /^(?:monthly|tools|volume|sortidos|promoc(?:ao|oes)(?:-|$)|ofertas(?:-|$)|novos-gadgets)/;
const allowed = /\.(?:js|mjs|css|json|webp|png|jpe?g|woff2?|ttf|svg|webmanifest|wasm|bcmap|pfb|icc|otf|gif)$/i;
function groupFor(slug) {
  return choices.slice(1, 6).some(([id]) => id === slug) ? slug : promo.test(slug) ? 'promocoes' : 'outros';
}
function manifest(dir) {
  const groups = choices.map(([id, label]) => ({id, label, resources: []}));
  const byId = new Map(groups.map(g => [g.id, g]));
  const add = (file, id) => {
    if (file !== 'index.html' && !allowed.test(file)) return;
    if (/^(?:offline-manifest\.json|blinker-offline-worker\.js|gio-config\.json)$/i.test(file)) return;
    if (!/^[\w.\/-]+$/.test(file) || file.split('/').includes('..')) return;
    const bytes = fs.readFileSync(path.join(dir, file));
    byId.get(id).resources.push({path: file === 'index.html' ? '/' : '/' + file, bytes: bytes.length, sha: hash(bytes)});
  };
  function walk(rel, id) {
    const full = path.join(dir, rel);
    if (!fs.existsSync(full)) return;
    for (const entry of fs.readdirSync(full, {withFileTypes: true}).sort((a,b) => a.name.localeCompare(b.name))) {
      const file = path.posix.join(rel, entry.name);
      if (entry.isDirectory()) walk(file, id);
      else if (entry.isFile()) add(file, id);
    }
  }
  for (const entry of fs.readdirSync(dir, {withFileTypes:true}).sort((a,b) => a.name.localeCompare(b.name))) {
    if (entry.isFile()) add(entry.name, 'base');
  }
  // Shared price list, source records, search indexes, runtime, fonts and product photography.
  for (const folder of ['assets','data','pesquisa','tema','pwa']) walk(folder, 'base');
  // The actual published page images and their indexes, including locally available HD pages.
  for (const folder of ['catalogs', 'catalogos-hd']) {
    const full = path.join(dir, folder);
    if (!fs.existsSync(full)) continue;
    for (const entry of fs.readdirSync(full, {withFileTypes:true})) {
      if (entry.isDirectory()) walk(folder + '/' + entry.name, groupFor(entry.name));
      else if (entry.isFile()) add(folder + '/' + entry.name, 'base');
    }
  }
  walk('pdfjs', 'base');
  // Promotions whose reader uses a private PDF: fetch only after explicit device opt-in.
  // Never publish the PDF, signed URL or credentials in the repository or manifest.
  if (process.env.BLINKER_PDF_SIGNER_URL && process.env.BLINKER_PDF_SIGNER_KEY) {
    for (const doc of ['monthly','tools','volume','sortidos']) {
      byId.get('promocoes').resources.push({path:'/__blinker_offline_pdf__/'+doc+'.pdf', kind:'promotion', doc, bytes:0});
    }
  }
  if (process.env.BLINKER_SEARCH_KEY) {
    byId.get('outros').resources.push({path:'/api/top-vendas', kind:'ranking', bytes:0},
      {path:'/api/top-vendas?format=pdf', kind:'ranking', bytes:0});
  }
  for (const group of groups) {
    group.resources.sort((a,b) => a.path.localeCompare(b.path));
    group.bytes = group.resources.reduce((sum,r) => sum + r.bytes, 0);
  }
  const version = hash(JSON.stringify(groups));
  return {version, groups};
}
function build() {
  const index = path.join(output, 'index.html');
  let html = fs.readFileSync(index,'utf8');
  for (const [source,dest] of [['src/offline/client.js','offline-client.js'],['src/pesquisa/photo-search.js','photo-search.js']]) {
    const content = fs.readFileSync(path.join(root,source));
    fs.writeFileSync(path.join(output,dest),content);
    html = html.replace('</html>', '<script defer src="/'+dest+'?v='+hash(content).slice(0,12)+'"></script>\n</html>');
  }
  const css = fs.readFileSync(path.join(root,'src/offline/client.css'));
  fs.writeFileSync(path.join(output,'offline-client.css'),css);
  html = html.replace('</head>', '<link rel="stylesheet" href="/offline-client.css?v='+hash(css).slice(0,12)+'">\n</head>');
  fs.writeFileSync(index,html);
  const data = manifest(output);
  fs.writeFileSync(path.join(output,'offline-manifest.json'),JSON.stringify(data));
  fs.copyFileSync(path.join(root,'src/offline/worker.js'),path.join(output,'blinker-offline-worker.js'));
  console.log('Modo offline: '+data.groups.map(g => g.label+': '+g.resources.length+' recursos').join(' · '));
}
module.exports = {manifest, groupFor};
if (!process.env.BLINKER_OFFLINE_MANIFEST_TEST) build();
