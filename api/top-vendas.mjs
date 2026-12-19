const endpoint = 'https://tbryvocgbkgqriouwyqe.supabase.co/functions/v1/blinker-top-vendas';
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(request) {
  const pdf = new URL(request.url).searchParams.get('format') === 'pdf';
  const key = process.env.BLINKER_SEARCH_KEY;
  if (!key) return new Response(null, { status: 503, headers });

  try {
    const upstream = await fetch(pdf ? endpoint + '?format=pdf' : endpoint, {
      method: 'POST',
      headers: { 'x-blinker-search-key': key },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if (!upstream.ok) throw new Error('Ranking indisponível: HTTP ' + upstream.status);
    if (pdf) {
      if (upstream.headers.get('content-type') !== 'application/pdf') throw new Error('PDF inválido');
      return new Response(upstream.body, { headers: {
        ...headers,
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="Top_Vendas_Blinker.pdf"',
      } });
    }
    const { rows, pages } = await upstream.json();
    if (!Array.isArray(rows) || !Number.isSafeInteger(pages)) throw new Error('Ranking inválido');
    return Response.json({ rows, pages }, { headers });
  } catch (error) {
    console.warn('Top Vendas Blinker:', error.message);
    return new Response(null, { status: 502, headers });
  }
}
