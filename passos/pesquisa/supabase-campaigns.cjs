const assert = require('node:assert/strict');

function rowsFor(offers, productNames = []) {
  const names = new Map(productNames.map(([reference, name], index) => [reference, {productName:name,productIndex:index}]));
  return Object.entries(offers).flatMap(([reference, offer]) => {
    const {prices, page, pages, contents, ...extra} = offer;
    const sourcePages = pages ?? (page ? [page] : []);
    assert(sourcePages.length && sourcePages.every(Number.isSafeInteger), 'Página promocional em falta: ' + reference);
    return prices.flatMap(([cents, condition, ...tierTail], tier_order) => sourcePages.map(sourcePage => ({
      reference, cents, page: sourcePage, tier_order, condition_text: condition, contents: contents ?? null,
      quantity: tierTail[1] ?? null,
      offer_metadata: { extra, tierTail, pagesArray: pages != null, pageAlias: pages != null ? page : undefined, hasContents: contents !== undefined, ...names.get(reference) },
    })));
  });
}

function collect(rows, volume = false) {
  const offers = {};
  const productNames = new Map();
  for (const row of rows) {
    const { reference, page, price, condition_text, contents, quantity, tier_order, offer_metadata } = row;
    assert(/^[0-9]{5,}$/.test(reference) && page > 0 && tier_order >= 0);
    const meta = offer_metadata;
    if (volume) assert(Number.isSafeInteger(quantity) && quantity > 0);
    else assert(meta && Array.isArray(meta.tierTail), 'Metadados de campanha em falta');
    const offer = offers[reference] ??= { ...meta?.extra, prices: [] };
    const tier = [Math.round(price * 100), condition_text, ...(volume ? ['unit', quantity] : meta.tierTail)];
    if (offer.prices[tier_order]) assert.deepEqual(offer.prices[tier_order], tier);
    else offer.prices[tier_order] = tier;
    if (volume ? contents != null : meta.hasContents) offer.contents = contents;
    if (volume || meta.pagesArray) {
      if (meta?.pageAlias != null) offer.page = meta.pageAlias;
      offer.pages ??= [];
      if (!offer.pages.includes(page)) offer.pages.push(page);
    } else {
      offer.page = page;
    }
    if (meta?.productName) productNames.set(reference,[meta.productIndex,reference,meta.productName]);
  }
  for (const offer of Object.values(offers)) offer.pages?.sort((a,b)=>a-b);
  const monthlyProducts = [...productNames.values()].sort((a,b)=>a[0]-b[0]).map(([,ref,name])=>[ref,name,null,'','Pack']);
  return {offers,monthlyProducts};
}

async function download() {
  const action = process.argv[2];
  const preview = process.env.VERCEL_ENV === 'preview';
  const key = preview ? process.env.BLINKER_VOLUME_PREVIEW_KEY : process.env.BLINKER_PRICE_KEY;
  assert(/^[a-f0-9]{64}$/.test(key ?? ''), 'Chave das campanhas em falta');
  const chunks = [];
  if (action === 'import') for await (const chunk of process.stdin) chunks.push(chunk);
  const response = await fetch('https://tbryvocgbkgqriouwyqe.supabase.co/functions/v1/blinker-campaign-offers?action=' + action, {
    method: 'POST',
    headers: {[preview ? 'x-blinker-pdf-key' : 'x-blinker-price-key']:key,'content-type':'application/json'},
    body: action === 'import' ? Buffer.concat(chunks) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(25000),
  });
  const result = await response.json().catch(() => null);
  const code = /^[A-Z0-9]{5}$/.test(result?.code ?? '') ? ' / ' + result.code : '';
  const slug = ['monthly','tools','sortidos'].includes(result?.campaign) ? ' (' + result.campaign + ')' : '';
  assert(response.ok && result, 'Campanhas indisponíveis: HTTP ' + response.status + slug + code);
  process.stdout.write(JSON.stringify(result));
}

if (require.main === module) download().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
module.exports = {rowsFor,collect};
