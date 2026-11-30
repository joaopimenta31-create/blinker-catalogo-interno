import catalogues from '../dados/referencias/catalogos-originais.json' with { type: 'json' };
const origin = 'https://blinkergroup.com/pt-pt/catalog-repository/';
const maxBytes = 2 * 1024 * 1024;

export async function GET(request) {
  const query = new URL(request.url).searchParams;
  const slug = query.get('catalogue');
  const start = Number(query.get('start'));
  const end = Number(query.get('end'));
  const catalogue = Object.hasOwn(catalogues, slug) && catalogues[slug];
  if (!catalogue || query.get('version') !== String(catalogue.bytes) ||
      !query.has('start') || !query.has('end') || !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) || start < 0 || end <= start ||
      end > catalogue.bytes || end - start > maxBytes) {
    return new Response(null, { status: 400 });
  }

  const range = `bytes=${start}-${end - 1}`;
  try {
    const upstream = await fetch(origin + encodeURIComponent(catalogue.file), {
      headers: { Range: range, 'Accept-Encoding': 'identity' },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (upstream.status !== 206 ||
        upstream.headers.get('content-range') !== `bytes ${start}-${end - 1}/${catalogue.bytes}`) {
      console.warn('Intervalo inesperado do catálogo:', slug, upstream.status, upstream.headers.get('content-range'));
      await upstream.body?.cancel();
      return new Response(null, { status: 502 });
    }
    return new Response(upstream.body, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(end - start),
        'Cache-Control': 'public, max-age=86400',
        'Vercel-CDN-Cache-Control': 'public, s-maxage=604800',
      },
    });
  } catch (error) {
    console.warn('Catálogo original indisponível:', slug, error.cause?.code || error.name);
    return new Response(null, { status: 502 });
  }
}
