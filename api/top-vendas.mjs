const endpoint = 'https://tbryvocgbkgqriouwyqe.supabase.co/functions/v1/blinker-top-vendas';
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET() {
  const key = process.env.BLINKER_SEARCH_KEY;
  if (!key) return new Response(null, { status: 503, headers });

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'x-blinker-search-key': key },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if (!upstream.ok) throw new Error('Ranking indisponível: HTTP ' + upstream.status);
    const { rows } = await upstream.json();
    if (!Array.isArray(rows)) throw new Error('Ranking inválido');
    return Response.json({ rows }, { headers });
  } catch (error) {
    console.warn('Top Vendas Blinker:', error.message);
    return new Response(null, { status: 502, headers });
  }
}
