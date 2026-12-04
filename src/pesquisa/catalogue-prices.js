(() => {
  'use strict';
  const assets = CATALOGUE_PRICE_ASSETS;
  const requests = new Map();
  const body = document.getElementById('catalog-prices');
  const table = document.getElementById('catalog-price-table');
  const note = document.getElementById('catalog-price-note');
  const label = 'PVP sem IVA';
  let currentPage;

  function sameImage(path, image) {
    return new URL(path, location.href).pathname === new URL(image, location.href).pathname;
  }

  function tableFor(path) {
    if (!currentPage || table.hidden || !sameImage(path, currentPage.image)) return null;
    return table.querySelector('table').cloneNode(true);
  }

  function imagePosition(path) {
    const match = new URL(path, location.href).pathname.match(/\/catalogs\/([a-z0-9-]+)\/page-(\d+)\.webp$/);
    if (!match) return null;
    if (currentPage && sameImage(path, currentPage.image)) return currentPage;
    return { slug: match[1], number: Number(match[2]) };
  }

  async function labels(path, width, height) {
    const page = imagePosition(path);
    if (!page || !width || !height || !Object.hasOwn(assets, page.slug)) return null;
    if (!requests.has(page.slug)) {
      requests.set(page.slug, fetch(assets[page.slug]).then(response => {
        if (!response.ok) throw new Error('Posições de PVP indisponíveis');
        return response.json();
      }).catch(() => {
        requests.delete(page.slug);
        return {};
      }));
    }
    const positions = (await requests.get(page.slug))[page.number];
    if (!positions?.length) return null;

    const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const pageHeight = 10000 * height / width;
    overlay.setAttribute('class', 'rq-catalogue-labels');
    overlay.setAttribute('viewBox', `0 0 10000 ${pageHeight}`);
    overlay.setAttribute('aria-label', label);
    for (const [ref, price, x, y, size] of positions) {
      const text = document.createElementNS(overlay.namespaceURI, 'text');
      const tip = document.createElementNS(overlay.namespaceURI, 'title');
      tip.textContent = ref + ' · ' + price + ' €';
      text.append(tip, document.createTextNode(price + ' €'));
      text.setAttribute('x', x);
      text.setAttribute('y', y * pageHeight / 10000);
      text.setAttribute('font-size', size);
      text.setAttribute('dominant-baseline', 'central');
      overlay.append(text);
    }
    return overlay;
  }

  function paintTable(page) {
    const rows = page.rows.map(([ref, description, price, , pack]) =>
      [ref, price ? price + ' €' : 'Sob consulta', description || '—', pack || '—']);
    const models = page.slug === 'calcado-sparco' ? window.QUICK_DATA.sparcoPrices.pages[page.number] : undefined;
    for (const [code, , , prices] of models || []) rows.push([code, prices.join(' / '), '—', '—']);
    const rendered = rows.map(([ref, price, description, pack]) => {
      const row = document.createElement('tr');
      for (const value of [ref, price, description, pack]) {
        const cell = row.insertCell();
        cell.textContent = value;
      }
      row.cells[1].className = 'rq-catalogue-pvp';
      return row;
    });
    body.replaceChildren(...rendered);
    table.hidden = rows.length === 0;
    note.textContent = rows.length && page.ocr ? 'Confirma as referências na imagem do catálogo.' : '';
  }

  const image = document.getElementById('catalog-image');
  const sheet = document.createElement('span');
  sheet.className = 'rq-catalogue-sheet';
  let overlay;
  image.addEventListener('load', paintLabels);
  async function paintLabels() {
    const page = currentPage;
    if (!page || !image.complete || !image.naturalWidth || !sameImage(image.src, page.image)) return;
    const rendered = await labels(page.image, image.naturalWidth, image.naturalHeight);
    if (!rendered || page !== currentPage) return;
    overlay?.remove();
    if (!sheet.isConnected) {
      image.before(sheet);
      sheet.append(image);
    }
    sheet.append(rendered);
    overlay = rendered;
  }
  document.addEventListener('blinker-catalogue-prices', event => {
    currentPage = event.detail;
    paintTable(currentPage);
    if (sheet.isConnected) sheet.replaceWith(image);
    overlay?.remove();
    overlay = undefined;
    paintLabels();
  });

  window.BlinkerCataloguePrices = { labels, tableFor, label };
})();
