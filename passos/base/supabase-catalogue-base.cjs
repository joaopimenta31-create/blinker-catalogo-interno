const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const bundles = require('../../dados/referencias/catalogue-base-v1.json');

const origin = 'https://tbryvocgbkgqriouwyqe.supabase.co';
const signer = origin + '/functions/v1/blinker-product-sheets';
const token = process.env.VERCEL_OIDC_TOKEN;
const folder = process.argv[2];

async function download(bundle) {
  const {file, bytes, sha256} = bundle;
  assert(/^bundle-\d{2}\.tgz$/.test(file), 'Nome inválido de arquivo do catálogo');
  const query = new URLSearchParams({action: 'catalogue-base', file});
  const signature = await fetch(signer + '?' + query, {
    method: 'POST',
    headers: {'x-vercel-oidc-token': token},
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  assert(signature.ok, 'Assinatura indisponível: ' + file + ' (HTTP ' + signature.status + ')');
  const target = new URL((await signature.json()).url);
  assert(target.origin === origin &&
    target.pathname === '/storage/v1/object/sign/product-images/catalogue-base-v1/' + file,
  'Caminho inesperado no Supabase: ' + file);
  const response = await fetch(target, {redirect: 'error', signal: AbortSignal.timeout(90000)});
  assert(response.ok, 'Arquivo indisponível no Supabase: ' + file + ' (HTTP ' + response.status + ')');
  const archive = Buffer.from(await response.arrayBuffer());
  assert(archive.length === bytes && createHash('sha256').update(archive).digest('hex') === sha256,
    'Arquivo inválido ou incompleto: ' + file);
  await fs.writeFile(path.join(folder, file), archive);
}

async function main() {
  assert(folder && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token ?? ''), 'Credencial de produção dos arquivos em falta');
  assert(bundles.length && new Set(bundles.map(bundle => bundle.file)).size === bundles.length,
    'Manifesto dos arquivos inválido');
  await fs.mkdir(folder, {recursive: true});
  for (let first = 0; first < bundles.length; first += 3) {
    await Promise.all(bundles.slice(first, first + 3).map(download));
  }
  console.log('Arquivos visuais Supabase verificados: ' + bundles.length + '.');
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
