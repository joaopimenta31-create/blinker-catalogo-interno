const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const searchBar = `<div class="rq-bar">
  <form role="search">
    <div class="rq-pill">
      <input id="rq-q" type="search" placeholder="Produto, referência ou pergunta"
        aria-label="Pesquisar produtos ou colocar uma pergunta" enterkeyhint="search" autocomplete="off" spellcheck="false">
      <button class="rq-clear" type="button" aria-label="Limpar pesquisa" hidden>✕</button>
      <button class="rq-microphone" type="button" aria-label="Pesquisa por voz" aria-pressed="false" title="Pesquisa por voz"></button>
      <button class="rq-submit" type="submit" aria-label="Pesquisar"></button>
    </div>
    <button class="rq-filters-button" type="button" aria-expanded="false">Filtros</button>
  </form>
</div>`;

const startupStyles = `<style>
  html[data-sx-starting] { background: #fff; overflow: hidden; }
  html[data-sx-starting] body { visibility: hidden; }
  #sx-startup-error { display: none; }
  html[data-sx-starting] #sx-startup-error {
    display: block; visibility: visible; position: fixed; inset: 0;
    margin: 0; padding: 2rem 1rem; background: #fff; color: #17212b;
  }
</style>`;

const escapeHtml = text => text.replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function buildCatalogCards(html, shell, industrialCatalogueUrl) {
  const legacyGrid = /const names=\[([^\]]+)\];\$\('catalogs'\)\.innerHTML=names\.map\(.*?\)\.join\(''\);/;
  const legacyBrand = /const brandCard=document\.createElement\('div'\);\s*brandCard\.className='panel';\s*brandCard\.innerHTML='[^\n]+?src="([^"]+)"[^\n]+?';\s*brandCard\.firstChild\.onclick=[^\n]+;\s*document\.getElementById\('catalogs'\)\.appendChild\(brandCard\);/;
  const names = html.match(legacyGrid);
  const brand = html.match(legacyBrand);
  assert(names && brand, 'Cartões originais dos catálogos em falta');
  const catalogueNames = [...names[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
  const banners = new Map([...shell.matchAll(/^    '([^']+)': '([a-z0-9-]+)',\r?$/gm)]
    .map(([, name, slug]) => [name, slug]));
  const covers = catalogueNames.map((name, i) => [name, 'assets/catalogo_' + String(i).padStart(2, '0') + '.webp']);
  covers.push(['1HOURTEC', brand[1]]);
  assert.equal(covers.length, banners.size, 'Número de catálogos e banners diferente');
  const cards = covers.map(([name, cover]) => {
    const slug = banners.get(name);
    assert(slug, 'Banner do catálogo em falta: ' + name);
    return `<div class="panel"><button class="catalog-card-button" type="button">
      <img src="assets/banners-catalogos/${slug}.webp" data-cover="${escapeHtml(cover)}"
        loading="lazy" decoding="async" width="1200" height="500" alt=""><b class="sx-sr">${escapeHtml(name)}</b>
    </button></div>`;
  });
  if (industrialCatalogueUrl) {
    assert(/^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/view$/.test(industrialCatalogueUrl),
      'Ligação inválida para o catálogo de Veículos Industriais');
    assert(fs.existsSync(path.join(__dirname, '../../recursos/assets/banners-catalogos/veiculos-industriais.webp')),
      'Banner de Veículos Industriais em falta');
    const card = `<a class="catalog-card-button" href="${industrialCatalogueUrl}" target="_blank" rel="noopener noreferrer"
      aria-label="Abrir o catálogo de Veículos Industriais no Google Drive">
      <img src="assets/banners-catalogos/veiculos-industriais.webp"
        loading="lazy" decoding="async" width="1200" height="500" alt="Veículos Industriais">
    </a>`;
    const auto = covers.findIndex(([name]) => banners.get(name) === 'auto-pequeno-material');
    assert(auto >= 0, 'Catálogo Auto Pequeno Material em falta');
    cards.splice(auto + 1, 0, card);
  }
  const fullGrid = /(<div\b[^>]*\bid="catalogs"[^>]*>)<\/div>/;
  assert(fullGrid.test(html), 'Grelha de catálogos em falta');
  return html.replace(legacyGrid, '').replace(legacyBrand, '').replace(fullGrid, (_, open) => open + cards.join('\n') + '</div>');
}

function patchScript(html, output, hash, name, marker, replacement) {
  const file = path.join(output, name + '.js');
  const original = fs.readFileSync(file, 'utf8');
  assert(marker.test(original), 'Inicialização original em falta: ' + name);
  const script = original.replace(marker, replacement);
  fs.writeFileSync(file, script);
  const tag = new RegExp('<script src="' + name + '\\.js\\?v=[^"]+"><\\/script>');
  assert(tag.test(html), 'Script em falta: ' + name);
  return html.replace(tag, '<script src="' + name + '.js?v=' + hash(script) + '"></script>');
}

function deferRuntime(html, output, hash) {
  const scripts = /<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g;
  const matched = [...html.matchAll(scripts)];
  assert(matched.length && matched.some(([, src]) => src?.startsWith('pesquisa/page.js')), 'Scripts da aplicação em falta');
  let inlineIndex = 0;
  let previousWasData = false;
  const parts = [];
  const data = [];
  function emit(name, content, priority = '') {
    fs.writeFileSync(path.join(output, 'tema', name + '.js'), content);
    return '<script defer' + priority + ' src="tema/' + name + '.js?v=' + hash(content) + '"></script>';
  }
  for (const [, src, inline] of matched) {
    const file = src?.split('?')[0];
    if (file && /^data\/(products|families|media)-[\w-]+\.js$/.test(file)) {
      if (!previousWasData) parts.push(null);
      previousWasData = true;
      data.push(fs.readFileSync(path.join(output, file), 'utf8'));
      continue;
    }
    previousWasData = false;
    parts.push(src ? '<script defer src="' + src + '"></script>' : emit('runtime-' + ++inlineIndex, inline));
  }
  assert.equal(parts.filter(part => part === null).length, 1, 'Os dados do catálogo devem formar um bloco contínuo');
  data.push('window.BlinkerCatalogueDataReady = true;');
  const bundle = emit('catalogue-data', data.join('\n;\n'), ' fetchpriority="low"');
  return {
    html: html.replace(scripts, ''),
    tags: parts.map(part => part ?? bundle).join('\n'),
  };
}

module.exports = function prepareStartup(html, output, files, shell, hash) {
  html = buildCatalogCards(html, shell, process.env.BLINKER_INDUSTRIAL_CATALOGUE_URL);
  // The reader waits for a catalogue to be opened. The old comparison page
  // still handles its deep links, after selecting the current home view.
  const eagerReader = /\$\('catalog-select'\)\.onchange=loadCatalog;loadCatalog\(\);\s*for\(const \[card,slug\] of [^\n]+\n/;
  html = patchScript(html, output, hash, 'catalog', eagerReader, "$('catalog-select').onchange=loadCatalog;\n");
  html = patchScript(html, output, hash, 'equivalences', /show\('prod'\);\s*openComparisonLink\(\);/,
    "show('cats');\nopenComparisonLink();");
  const { html: markup, tags } = deferRuntime(html, output, hash);
  const rootTag = /<html\b[^>]*>/i;
  const titleEnd = /<\/title\s*>/i;
  assert(rootTag.test(markup) && titleEnd.test(markup), 'Cabeçalho HTML em falta');
  const stylesheet = /<style\b[^>]*>[\s\S]*?<\/style>|<link rel="stylesheet"[^>]*>/gi;
  const styles = [...markup.matchAll(stylesheet)].map(([style]) => style).join('\n');
  assert(styles.includes('pesquisa/page.css'), 'A folha de estilos da pesquisa está em falta');
  const home = markup.replace(stylesheet, '')
    .replace(rootTag, tag => tag.replace(/>$/, ' data-sx-starting>'))
    .replace(titleEnd, tag => tag + '\n' + startupStyles + '\n' + styles + '\n'
      + '<link rel="stylesheet" href="' + files.theme + '">\n'
      + '<link rel="preload" as="script" href="' + files.shell + '">\n')
    .replace('</header>', '</header>\n' + searchBar)
    .replace('<main>', '<main><p id="sx-startup-status" class="rq-status" role="status" hidden>A carregar os dados do catálogo…</p>')
    .replace('<section id="prod">', '<section id="prod" class="hide">')
    .replace('<section id="cats" class="hide">', '<section id="cats">');
  assert(home.includes('<section id="cats">') && home.includes('<section id="prod" class="hide">'),
    'Vista inicial dos catálogos em falta');

  return home.replace(/<\/html\s*>\s*$/i, '') + `
<script src="${files.shell}"></script>
<p id="sx-startup-error" role="alert">Não foi possível abrir o catálogo. <a href="">Tentar novamente</a></p>
${tags}
</html>
`;
};
