const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lighting = require('../../dados/referencias/manutencao-iluminacao.json');

function lightingArticles() {
  const articles = {};
  for (const [ref, variants] of Object.entries(lighting.articles)) {
    const models = variants.map(([group, kelvin, lumens, length]) => {
      const { base, watts, angle, dimmable, installation, protection } = lighting.groups[group];
      return {
        title: base + ' · ' + watts + ' W · ' + kelvin + ' K',
        sections: [
          ['Casquilho', base],
          ['Potência', watts + ' W'],
          ['Temperatura de cor', kelvin + ' K'],
          ['Fluxo luminoso', lumens + ' lm'],
          ['Diâmetro × comprimento', '50 × ' + length + ' mm'],
          ['Ângulo de abertura', angle],
          ['Instalação', installation],
          ['Regulação', dimmable],
          ...(protection ? [['Proteção', protection]] : []),
          ['Vida útil indicada', '30 000 h'],
          ['Índice de reprodução cromática', '> 80'],
          ['Classe energética apresentada para 2024', 'F'],
        ],
      };
    });
    articles[ref] = {
      title: 'Lâmpada LED dicróica 50 mm ' + (models.length === 1 ? models[0].title : 'GU10 · 6 W / 7 W'),
      note: models.length > 1
        ? 'O catálogo imprime a mesma referência em duas variantes. Confirma a potência e a temperatura de cor na embalagem antes de encomendar.'
        : '',
      models,
      slug: lighting.slug,
      page: lighting.page,
    };
  }
  return articles;
}

function restoreReferences(output) {
  const folder = path.join(output, 'catalogs', lighting.slug);
  const read = file => JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
  const { page_files: files } = read('index.json');
  let verifiedSheet = false;
  let restored = 0;
  for (const file of files) {
    const pages = read(file);
    let changed = false;
    for (const page of pages) {
      if (page.reference_method === 'rejected_misattribution' || page.text_source === 'ocr') continue;
      const lines = String(page.text || '').split(/\r?\n/).map(line => line.trim());
      const table = lines.findIndex(line => /^REF(?:ERÊNCIAS?)?\.?$/iu.test(line));
      if (table < 0) continue;
      // Use full codes as printed in the PDF text. Never reconstruct a family or use OCR candidates.
      const printed = lines.slice(table + 1).filter(line => /^0\d{5,9}$/.test(line));
      if (page.page === lighting.page && lines[0] === lighting.sheet) {
        assert(Object.keys(lighting.articles).every(ref => printed.includes(ref)),
          'As referências LED já não correspondem à página de Manutenção Geral');
        page.title = 'Lâmpadas LED 50 mm · GU10 6 W e 7 W · GU5.3 6 W';
        verifiedSheet = true;
        changed = true;
      }
      const previous = page.references || [];
      const references = [...new Set([...previous, ...printed])];
      if (references.length === previous.length) continue;
      page.references = references;
      changed = true;
      restored += references.length - previous.length;
    }
    if (changed) fs.writeFileSync(path.join(folder, file), JSON.stringify(pages));
  }
  assert(verifiedSheet, 'Página LED de Manutenção Geral em falta');
  console.log('Manutenção Geral: ' + restored + ' ocorrências de referências impressas recuperadas.');
}

module.exports = { restoreReferences, lightingArticles };
