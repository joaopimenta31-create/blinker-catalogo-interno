const assert = require('node:assert/strict');
const fs = require('node:fs/promises');

const endpoint = 'https://tbryvocgbkgqriouwyqe.supabase.co/functions/v1/blinker-prices-preview';
const pageSize = 500;

function decimalTicks(value) {
  const match = /^(\d+)(?:[,.](\d{1,4}))?$/.exec(String(value));
  assert(match, 'Preço inválido na tarifa');
  return BigInt(match[1]) * 10000n + BigInt((match[2] ?? '').padEnd(4, '0'));
}

async function downloadPage(page, key) {
  const response = await fetch(endpoint + '?page=' + page, {
    method: 'POST',
    headers: { 'x-blinker-price-preview-key': key },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  assert(response.ok, 'Supabase indisponível: HTTP ' + response.status);
  const rows = await response.json();
  assert(Array.isArray(rows) && rows.length <= pageSize, 'Página da tarifa inválida');
  return rows;
}

async function importTariff(file, key) {
  assert(/^[a-f0-9]{64}$/.test(key ?? ''), 'Chave de pré-visualização em falta');
  const current = JSON.parse(await fs.readFile(file, 'utf8'));
  const expected = new Map(current.rows.map(row => {
    const [reference, , price, letter, pack, , sourcePage] = row;
    const quantities = new Set(String(pack).replace(/\s/g, '').split('/').map(Number));
    assert(!quantities.has(0) && !quantities.has(NaN), 'Embalagem inválida na tarifa');
    return [reference, { price, letter, sourcePage, quantities, fetched: new Map() }];
  }));
  const total = [...expected.values()].reduce((sum, row) => sum + row.quantities.size, 0);
  let count = 0;
  // Include one extra page when the expected row count is a multiple of the page size.
  const pages = Math.floor(total / pageSize) + 1;
  for (let first = 0; first < pages; first += 5) {
    const batch = await Promise.all(Array.from({ length: Math.min(5, pages - first) }, (_, n) =>
      downloadPage(first + n, key)));
    for (const [reference, price, quantity, letter, page] of batch.flat()) {
      const match = expected.get(reference);
      assert(match && match.quantities.delete(quantity), 'Referência ou embalagem divergente: ' + reference);
      assert(decimalTicks(price) === decimalTicks(match.price) && letter === match.letter && page === match.sourcePage,
        'Preço, letra ou página divergente: ' + reference);
      match.fetched.set(quantity, { price, letter, page });
      count++;
    }
  }
  assert.equal(count, total, 'A tarifa do Supabase está incompleta ou tem registos adicionais');
  current.rows = current.rows.map(([reference, description, price, , pack, bp]) => {
    const { fetched } = expected.get(reference);
    const quantities = String(pack).replace(/\s/g, '').split('/').map(Number);
    const { price: unit, letter, page } = fetched.get(quantities[0]);
    const decimals = String(price).split(',')[1]?.length ?? 0;
    const unitLabel = unit.toFixed(decimals).replace('.', ',');
    return [reference, description, unitLabel, letter, quantities.join('/'), bp, page];
  });
  await fs.writeFile(file, JSON.stringify(current));
  console.log(`Tarifa Supabase validada: ${count} embalagens em ${expected.size} referências.`);
}

importTariff(process.argv[2], process.env.BLINKER_PRICE_PREVIEW_KEY).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
