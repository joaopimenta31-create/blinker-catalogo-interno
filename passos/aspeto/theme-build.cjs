// Applies the visual system of DESIGN.md (src/tema/) over the whole main page.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const output = path.join(root, 'public');
const index = path.join(output, 'index.html');
const html = fs.readFileSync(index, 'utf8');
// It has to come after every other stylesheet, including the new search.
assert(html.includes('pesquisa/page.css'), 'A pesquisa nova tem de ser integrada antes do tema');
assert(!html.includes('tema/tema.css'), 'O tema já está na página');

const css = fs.readFileSync(path.join(root, 'src', 'tema', 'tema.css'), 'utf8');
fs.mkdirSync(path.join(output, 'tema'), { recursive: true });
fs.writeFileSync(path.join(output, 'tema', 'tema.css'), css);
const script = fs.readFileSync(path.join(root, 'src', 'tema', 'shell.js'), 'utf8');
fs.writeFileSync(path.join(output, 'tema', 'shell.js'), script);
const hash = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 12);
// Every banner the frame names was copied with the assets.
const banners = [...script.matchAll(/^    '[^']+': '([a-z0-9-]+)',\r?$/gm)].map(m => m[1]);
assert.equal(banners.length, 15, 'Lista de banners incompleta');
for (const name of banners) {
  assert(fs.existsSync(path.join(output, 'assets', 'banners-catalogos', name + '.webp')), 'Banner em falta: ' + name);
}
// The frame rearranges these parts of the page.
for (const needed of ['<header', 'id="cats"', 'id="catalogs"', 'id="catalog-library"', 'pesquisa/page.js']) {
  assert(html.includes(needed), 'Elemento em falta na página principal: ' + needed);
}
const wordmark = /(<button\b[^>]*\bclass="brand-home"[^>]*>)<b>BLINKER®<\/b>(<\/button>)/;
assert(wordmark.test(html), 'Logótipo do cabeçalho em falta');
// Red intensity controls transparency. Red minus blue separates the orange lettering
// from the white K and tagline, which become black on the light header.
const logo = `<span class="brand-logo">
  <svg class="brand-logo-filter" width="0" height="0" aria-hidden="true" focusable="false">
    <filter id="blinker-logo-colors" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="8 0 -8 0 -.65  0 0 0 0 0  0 0 0 0 0  4 0 0 0 -1.35"/>
      <feColorMatrix type="matrix" values="1 0 0 0 0  .411765 0 0 0 0  0 0 0 0 0  0 0 0 1 0"/>
    </filter>
  </svg>
  <img src="assets/blinker-header-logo.jpg" width="915" height="346" alt="">
</span>`;
let themed = html.replace(wordmark, '$1' + logo + '$2');
const grid = /<div\b[^>]*\bid="catalogs"[^>]*>/;
assert(grid.test(themed), 'Grelha de catálogos em falta');
const promotionDir = path.join(output, 'assets', 'promocoes');
function promotionLeaflet(url) {
  if (!url) return '';
  assert(/^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/view$/.test(url),
    'Ligação inválida para o folheto de promoção');
  return ` data-leaflet="${url}"`;
}

const toolsLeaflet = promotionLeaflet(process.env.BLINKER_TOOLS_PROMOTION_2026_12_LEAFLET);
if (process.env.VERCEL_ENV === 'production') {
  assert(toolsLeaflet, 'Ligação para o folheto de ferramentas em falta');
}
if (toolsLeaflet) {
  const file = 'ferramentas-dezembro-2026';
  assert(fs.existsSync(path.join(promotionDir, file + '.webp')), 'Banner da promoção em falta');
  themed = themed.replace(grid, `<template id="sx-tools-promotion"${toolsLeaflet}>
  <button class="catalog-card-button" type="button">
    <img src="/assets/promocoes/${file}.webp" width="1200" height="500" alt="Ver os produtos em promoção de ferramentas de dezembro de 2026">
  </button>
</template>$&`);
}
if (process.env.BLINKER_MONTHLY_PROMOTION_2026_12) {
  const file = 'promocoes-dezembro-2026.webp';
  assert(fs.existsSync(path.join(promotionDir, file)), 'Banner da promoção mensal em falta');
  const monthlyLeaflet = promotionLeaflet(process.env.BLINKER_MONTHLY_PROMOTION_2026_12_LEAFLET);
  themed = themed.replace(grid, `<template id="sx-monthly-promotion"${monthlyLeaflet}>
  <button class="catalog-card-button" type="button">
    <img src="/assets/promocoes/${file}" width="1500" height="500" alt="Ver os produtos em promoção de dezembro de 2026">
  </button>
</template>$&`);
}
const volumeLeaflet = promotionLeaflet(process.env.BLINKER_VOLUME_PROMOTION_LEAFLET);
if (volumeLeaflet) {
  const file = 'promocoes-volume.webp';
  assert(fs.existsSync(path.join(promotionDir, file)), 'Banner das promoções volume em falta');
  themed = themed.replace(grid, match => `<template id="sx-volume-promotion"${volumeLeaflet}>
  <button class="catalog-card-button" type="button">
    <img src="/assets/promocoes/${file}" width="1200" height="500" alt="Ver os produtos das Promoções de Volume">
  </button>
</template>${match}`);
}
const themeUrl = 'tema/tema.css?v=' + hash(css);
const shellUrl = 'tema/shell.js?v=' + hash(script);
const rootTag = /<html\b[^>]*>/i;
const titleEnd = /<\/title\s*>/i;
assert(rootTag.test(themed) && titleEnd.test(themed), 'Cabeçalho HTML em falta');
// The base page can paint while the scripts are still downloading. Keep it
// hidden until the shell has assembled and synchronized the catalogue view.
themed = themed.replace(rootTag, tag => tag.replace(/>$/, ' data-sx-starting>'));
themed = themed.replace(titleEnd, tag => tag + `
<style>
  html[data-sx-starting] { background: #fff; overflow: hidden; }
  html[data-sx-starting] body { visibility: hidden; }
  #sx-startup-error { display: none; }
  html[data-sx-starting] #sx-startup-error {
    display: block; visibility: visible; position: fixed; inset: 0;
    margin: 0; padding: 2rem 1rem; background: #fff; color: #17212b;
  }
</style>
<link rel="preload" as="style" href="${themeUrl}">
<link rel="preload" as="script" href="${shellUrl}">
`);
fs.writeFileSync(index, themed + `
<link rel="stylesheet" href="${themeUrl}">
<script src="${shellUrl}"></script>
<p id="sx-startup-error" role="alert">Não foi possível abrir o catálogo. <a href="">Tentar novamente</a></p>
`);
console.log('Tema aplicado.');
