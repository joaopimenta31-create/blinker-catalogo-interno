const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');

const documents = new Map([
  ['volume', 'promocoes-volume.pdf'],
  ['sortidos', 'sortidos-em-promocao.pdf'],
]);
async function transfer(document, filename) {
  const endpoint = new URL(process.env.BLINKER_PDF_SIGNER_URL);
  assert.equal(endpoint.protocol, 'https:');
  endpoint.pathname = '/functions/v1/blinker-import-catalogues';
  endpoint.searchParams.set('document', document);
  const object = '/catalogs/catalogos-2026-12/' + filename;

  async function signed(action) {
    endpoint.searchParams.set('action', action);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'x-blinker-pdf-key': process.env.BLINKER_PDF_SIGNER_KEY },
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Storage signer returned ' + response.status);
    const url = new URL((await response.json()).url);
    assert(url.origin === endpoint.origin, 'Unexpected storage origin');
    assert(url.pathname === '/storage/v1/object/' + (action === 'upload' ? 'upload/sign' : 'sign') + object,
      'Unexpected storage path');
    return url;
  }

  const bytes = await readFile('public/assets/promocoes/' + filename);
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  const upload = await fetch(await signed('upload'), {
    method: 'PUT', body: bytes,
    headers: { 'Content-Type': 'application/pdf', 'x-upsert': 'false' },
    redirect: 'error', signal: AbortSignal.timeout(60000),
  });
  if (!upload.ok && upload.status !== 409) throw new Error('Storage upload returned ' + upload.status);
  const read = await fetch(await signed('read'), {
    redirect: 'error', signal: AbortSignal.timeout(60000),
  });
  if (!read.ok) throw new Error('Storage verification returned ' + read.status);
  assert(bytes.equals(Buffer.from(await read.arrayBuffer())), 'Storage content mismatch');
  console.log('Folheto verificado no Supabase: ' + document);
}

Promise.all([...documents].map(([document, filename]) => transfer(document, filename))).catch(error => {
  console.error('Falha ao migrar os folhetos:', error.message);
  process.exitCode = 1;
});
