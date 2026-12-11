const assert = require('node:assert/strict');

async function transfer() {
  const action = process.argv[2];
  assert(action === 'read' || action === 'import');
  const importing = action === 'import';
  const key = importing ? process.env.BLINKER_PRICE_KEY : process.env.BLINKER_VOLUME_PREVIEW_KEY;
  assert(/^[a-f0-9]{64}$/.test(key ?? ''), 'Chave de acesso às Promoções de Volume em falta');
  const chunks = [];
  if (importing) for await (const chunk of process.stdin) chunks.push(chunk);
  const response = await fetch('https://tbryvocgbkgqriouwyqe.supabase.co/functions/v1/blinker-volume-offers?action=' + action, {
    method: 'POST',
    headers: {
      [importing ? 'x-blinker-price-key' : 'x-blinker-pdf-key']: key,
      'content-type': 'application/json',
    },
    body: importing ? Buffer.concat(chunks) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);
  assert(response.ok && result, 'Promoções de Volume indisponíveis: HTTP ' + response.status +
    (/^[A-Z0-9]{5}$/.test(result?.code ?? '') ? ' / ' + result.code : ''));
  process.stdout.write(JSON.stringify(result));
}
transfer().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
