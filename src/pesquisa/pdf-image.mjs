import { getDocument, GlobalWorkerOptions, PDFDataRangeTransport } from '../pdfjs/pdf.min.mjs';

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

export async function renderPage(slug, source, number, signal) {
  const loading = new AbortController();
  let task, render, rangeError;
  const stop = () => {
    loading.abort();
    render?.cancel();
  };
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    const initialData = await pdfRange(slug, source.bytes, 0, Math.min(rangeSize, source.bytes), loading.signal);
    const range = new PDFDataRangeTransport(source.bytes, initialData);
    let rejectRange;
    const failed = new Promise((_, reject) => { rejectRange = reject; });
    range.abort = () => loading.abort();
    range.requestDataRange = (start, end) => {
      pdfRange(slug, source.bytes, start, end, loading.signal)
        .then(bytes => range.onDataRange(start, bytes))
        .catch(error => { rangeError = error; rejectRange(error); });
    };
    task = getDocument({
      range, rangeChunkSize: rangeSize, disableStream: true, disableAutoFetch: true,
      cMapUrl: new URL('cmaps/', resources).href, cMapPacked: true,
      standardFontDataUrl: new URL('standard_fonts/', resources).href,
      wasmUrl: new URL('wasm/', resources).href,
      iccUrl: new URL('iccs/', resources).href,
    });
    const abortTask = () => rejectRange(signal.reason);
    signal.addEventListener('abort', abortTask, { once: true });
    try {
      return await Promise.race([failed, (async () => {
        const pdf = await task.promise;
        if (pdf.numPages !== source.pages) throw new Error('A edição do catálogo mudou.');
        const page = await pdf.getPage(number);
        if (rangeError) throw rangeError;
        signal.throwIfAborted();
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 2600 / Math.max(size.width, size.height) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        render = page.render({ canvas, viewport });
        await render.promise;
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
