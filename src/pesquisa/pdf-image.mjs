import { getDocument, GlobalWorkerOptions, PDFDataRangeTransport, Util } from '../pdfjs/pdf.min.mjs';

const resources = new URL('../pdfjs/', import.meta.url);
GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', resources).href;
const maxPart = 2 * 1024 * 1024;
const rangeSize = 256 * 1024;

async function pdfRange(slug, length, start, end, signal) {
  const parts = [];
  for (let from = start; from < end; from += maxPart) {
    const to = Math.min(end, from + maxPart);
    const query = new URLSearchParams({ catalogue: slug, version: length, start: from, end: to });
    parts.push(fetch('/api/catalogue-pdf?' + query, { signal }).then(async response => {
      if (!response.ok) throw new Error('Pedido do PDF falhou.');
      const part = new Uint8Array(await response.arrayBuffer());
      if (part.length !== to - from) throw new Error('Resposta incompleta do catálogo.');
      return part;
    }));
  }
  const bytes = new Uint8Array(end - start);
  (await Promise.all(parts)).forEach((part, index) => bytes.set(part, index * maxPart));
  return bytes;
}

async function referenceBoxes(page, viewport, ref) {
  if (!/^[A-Za-z0-9_-]+$/.test(ref)) return [];
  const boxes = [];
  const { items, styles } = await page.getTextContent();
  // Catalogue references can include spaces between the family and the suffix.
  const pattern = new RegExp('(?<![A-Za-z0-9])' + [...ref].join('\\s*') + '(?![A-Za-z0-9])', 'gi');
  for (const item of items) {
    if (!item.str || !item.width) continue;
    const matches = [...item.str.matchAll(pattern)];
    if (!matches.length) continue;
    const [a, b, c, d, x, y] = Util.transform(viewport.transform, item.transform);
    if (a <= 0 || Math.abs(b) > 0.01) continue;
    const height = Math.hypot(c, d);
    const ascent = styles[item.fontName]?.ascent ?? 0.8;
    const padding = Math.max(2, height * 0.09);
    for (const match of matches) {
      const widthPerCharacter = item.width * viewport.scale / item.str.length;
      const left = x + match.index * widthPerCharacter - padding;
      const top = y - height * ascent - padding;
      const width = match[0].length * widthPerCharacter + padding * 2;
      const boxHeight = height + padding * 2;
      boxes.push([left, top, width, boxHeight]);
    }
  }
  return boxes;
}

export async function renderPage(slug, source, number, signal, ref, {positionsOnly = false} = {}) {
  const loading = new AbortController();
  let task, render, rangeError;
  const stop = () => {
    loading.abort();
    render?.cancel();
  };
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    let rejectLoad;
    const failed = new Promise((_, reject) => { rejectLoad = reject; });
    let transport;
    let pageNumber = number;
    let expectedPages = source.pages;
    if (source.url) {
      let url = source.url;
      if (source.partEnds) {
        const part = source.partEnds.findIndex(end => number <= end);
        if (!Number.isSafeInteger(number) || number < 1 || part < 0) throw new RangeError('Página fora do catálogo.');
        const preceding = source.partEnds[part - 1] ?? 0;
        pageNumber -= preceding;
        expectedPages = source.partEnds[part] - preceding;
        url += '&page=' + (preceding + 1);
      }
      // In an explicitly downloaded offline copy, campaign PDFs are addressed by a
      // private local key. The signed Supabase URL is never cached or persisted.
      const documentId = new URL(url, location.origin).searchParams.get('document');
      if (!navigator.onLine && ['monthly','tools','volume','sortidos'].includes(documentId)) {
        const local = await fetch('/__blinker_offline_pdf__/' + documentId + '.pdf', {signal: loading.signal});
        if (!local.ok) throw new Error('Folheto não guardado offline.');
        transport = { data: new Uint8Array(await local.arrayBuffer()) };
      } else {
        transport = { url };
      }
    } else {
      const initialData = await pdfRange(slug, source.bytes, 0, Math.min(rangeSize, source.bytes), loading.signal);
      const range = new PDFDataRangeTransport(source.bytes, initialData);
      range.abort = () => loading.abort();
      range.requestDataRange = (start, end) => {
        pdfRange(slug, source.bytes, start, end, loading.signal)
          .then(bytes => range.onDataRange(start, bytes))
          .catch(error => { rangeError = error; rejectLoad(error); });
      };
      transport = { range, rangeChunkSize: rangeSize };
    }
    signal.throwIfAborted();
    task = getDocument({
      ...transport, disableStream: true, disableAutoFetch: true,
      cMapUrl: new URL('cmaps/', resources).href, cMapPacked: true,
      standardFontDataUrl: new URL('standard_fonts/', resources).href,
      wasmUrl: new URL('wasm/', resources).href,
      iccUrl: new URL('iccs/', resources).href,
    });
    const abortTask = () => rejectLoad(signal.reason);
    signal.addEventListener('abort', abortTask, { once: true });
    try {
      return await Promise.race([failed, (async () => {
        const pdf = await task.promise;
        if (expectedPages && pdf.numPages !== expectedPages) throw new Error('A edição do catálogo mudou.');
        const page = await pdf.getPage(pageNumber);
        if (rangeError) throw rangeError;
        signal.throwIfAborted();
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 2600 / Math.max(size.width, size.height) });
        if (positionsOnly) {
          return (await referenceBoxes(page, viewport, ref)).map(([x, y, width, height]) =>
            [1000 * x / viewport.width, 1000 * y / viewport.height,
              1000 * width / viewport.width, 1000 * height / viewport.height]);
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        render = page.render({ canvas, viewport });
        await render.promise;
        if (ref) {
          const boxes = await referenceBoxes(page, viewport, ref).catch(() => []);
          signal.throwIfAborted();
          const context = canvas.getContext('2d');
          context.fillStyle = 'rgba(255, 133, 0, 0.20)';
          context.strokeStyle = '#b64100';
          context.lineWidth = 2;
          for (const box of boxes) {
            context.fillRect(...box);
            context.strokeRect(...box);
          }
        }
        return await new Promise((resolve, reject) => canvas.toBlob(
          blob => blob ? resolve(blob) : reject(new Error('Imagem indisponível.')),
        ));
      })()]);
    } finally {
      signal.removeEventListener('abort', abortTask);
    }
  } finally {
    signal.removeEventListener('abort', stop);
    stop();
    await task?.destroy();
  }
}

