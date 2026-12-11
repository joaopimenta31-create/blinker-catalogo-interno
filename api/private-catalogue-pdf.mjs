import pagesByDocument from '../dados/referencias/pdfs-privados.json' with { type: 'json' };
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const document = params.get('document');
  const rawPage = params.get('page') ?? '1';
  const page = Number(rawPage);
  if (!Object.hasOwn(pagesByDocument, document) || !/^[1-9]\d*$/.test(rawPage) || page > pagesByDocument[document]) {
    return new Response('PDF ou página inválida.', { status: 400, headers });
  }
  const volumePreview = document === 'volume' && process.env.VERCEL_ENV === 'preview'
    && process.env.VERCEL_GIT_COMMIT_REF === 'preview-volume-supabase';
  const key = volumePreview ? process.env.BLINKER_VOLUME_PREVIEW_KEY : process.env.BLINKER_PDF_SIGNER_KEY;
  const signerUrl = volumePreview
    ? 'https://tbryvocgbkgqriouwyqe.supabase.co/functions/v1/blinker-volume-offers'
    : process.env.BLINKER_PDF_SIGNER_URL;
  if (!key || !signerUrl) return new Response('PDF indisponível.', { status: 503, headers });
  try {
    const endpoint = new URL(signerUrl);
    if (endpoint.protocol !== 'https:') throw new Error('Invalid signer URL');
    endpoint.searchParams.set('document', document);
    endpoint.searchParams.set('page', rawPage);
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'x-blinker-pdf-key': key }, redirect: 'error',
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error('Signer unavailable');
    const { url, page: pdfPage = page } = await response.json();
    if (!Number.isSafeInteger(pdfPage) || pdfPage < 1 || pdfPage > page) {
      throw new Error('Invalid PDF page');
    }
    const target = new URL(url);
    if (target.origin !== endpoint.origin || !target.pathname.startsWith('/storage/v1/object/sign/catalogs/')) {
      throw new Error('Invalid signed URL');
    }
    target.hash = 'page=' + pdfPage;
    return new Response(null, { status: 302, headers: { ...headers, Location: target.href } });
  } catch {
    return new Response('PDF temporariamente indisponível.', { status: 502, headers });
  }
}
