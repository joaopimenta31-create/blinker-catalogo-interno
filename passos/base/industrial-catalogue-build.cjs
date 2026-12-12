const assert = require('node:assert/strict');
const { createDecipheriv } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

module.exports = function buildIndustrialCatalogue(output, unpack, sourceUrl, key, input) {
  assert(sourceUrl === '/api/private-catalogue-pdf?document=veiculos-industriais' || /^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/view$/.test(sourceUrl || ''),
    'Ligação do PDF de Veículos Industriais em falta ou inválida');
  assert(/^[a-f0-9]{64}$/i.test(key || ''), 'Chave de Veículos Industriais em falta ou inválida');

  // Keep the catalogue archive confidential in the public Git repository.
  const source = path.join(input, 'dados', 'veiculos-industriais');
  const files = fs.readdirSync(source).filter(name => /^part-\d{2}\.enc$/.test(name)).sort();
  assert(files.length, 'Arquivo de Veículos Industriais em falta');
  const encrypted = Buffer.concat(files.map(name => fs.readFileSync(path.join(source, name))));
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), encrypted.subarray(0, 12));
  decipher.setAuthTag(encrypted.subarray(12, 28));
  unpack(Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]));

  const file = path.join(output, 'catalogs/veiculos-industriais/index.json');
  const catalogue = JSON.parse(fs.readFileSync(file, 'utf8'));
  catalogue.source_url = sourceUrl;
  fs.writeFileSync(file, JSON.stringify(catalogue));
};
