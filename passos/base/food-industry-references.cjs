const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const references = require('../../dados/referencias/industria-alimentar-referencias.json');

module.exports = function applyFoodIndustryReferences(output) {
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const directory = path.join(output, 'catalogs', 'industria-alimentar');
  const catalogue = read(path.join(directory, 'index.json'));
  assert.equal(catalogue.pdf_sha256, references.pdfSha256, 'O PDF de Indústria Alimentar foi alterado');
  const tariff = read(path.join(output, 'data', 'prices-2026-11-11.json'));
  const priced = new Set(tariff.rows.filter(([, , price]) => /^\d+(?:,\d+)?$/.test(price)).map(([ref]) => ref));
  const pending = new Set(Object.keys(references.pages));
  for (const filename of catalogue.page_files) {
    const file = path.join(directory, filename);
    const pages = read(file);
    for (const page of pages) {
      const verified = references.pages[page.page] ?? [];
      assert(verified.every(ref => priced.has(ref)), 'Referência industrial alimentar sem PVP na tarifa: pág. ' + page.page);
      page.references = verified;
      pending.delete(String(page.page));
    }
    fs.writeFileSync(file, JSON.stringify(pages));
  }
  assert.equal(pending.size, 0, 'Páginas de Indústria Alimentar em falta');
};
