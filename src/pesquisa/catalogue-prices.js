(() => {
  'use strict';
  const assets = CATALOGUE_PRICE_ASSETS;
  const requests = new Map();
  const body = document.getElementById('catalog-prices');
  const table = document.getElementById('catalog-price-table');
  const note = document.getElementById('catalog-price-note');
  const label = 'PVP sem IVA';
  let currentPage, selectedRef;
  const entries = new Map();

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
      const tariffRow = page.rows?.find(row => String(row[0]) === String(ref));
      const pack = tariffRow ? String(tariffRow[4] ?? '').trim().replace(/\s*\/\s*/g, '/') || '1' : null;
      const amounts = pack === null ? null : packagingPrices(tariffRow[2], pack);
      const formatted = amounts && typeof amounts !== 'string'
        ? [...amounts.children].map(option => option.textContent).join(' / ')
        : null;
      tip.textContent = ref + ' · ' + (formatted || price + ' € · PVP unitário');
      text.append(tip, document.createTextNode(formatted || price + ' € / un.'));
      text.setAttribute('x', x);
      text.setAttribute('y', y * pageHeight / 10000);
      text.setAttribute('font-size', size);
      text.setAttribute('dominant-baseline', 'central');
      overlay.append(text);
    }
    return overlay;
  }

  // The drawings on sheets 042-01 to 042-03 share the listed sizes across four families.
  const hexagonSizes = {
    '042-01 R1': '410 416 420 425 430 510 512 516 520 525 530 540 550 610 616 620 625 630 635 640 645 650 660 670 680 6100',
    '042-02 R1': '816 820 825 830 835 840 850 860 870 880 1016 1020 1025 1030 1040 1045 1050 1060 1070 1080 1090 10100 10110 10120 1225',
    '042-03 R1': '1220 1225 1230 1240 1250 1260 1270 1280 1290 12100 12120 1420 1430 1440 1450 1460 1470 1480 14100 14120 14140 1620 1630 1640 1650 1660 1670 1680 16100 16120 16140 16150',
  };
  function smallMaterialPrices(page, tariff) {
    const families = [...new Set([...page.text.matchAll(/\bfam(?:[íi]lia|iglia|\.)\s*(\d{3})(?!\d)/gi)]
      .map(([, family]) => family))].sort();
    const known = new Set(page.references);
    const sheetCode = page.text.match(/^042-0[123] R1(?=\s|$)/)?.[0];
    const hexagonFamilies = '056 065 165 365';
    if (sheetCode && families.join(' ') === hexagonFamilies && hexagonSizes[sheetCode]) {
      for (const family of families) {
        for (const size of hexagonSizes[sheetCode].split(' ')) {
          const ref = family + size;
          if (tariff.has(ref)) known.add(ref);
        }
      }
    }
    // These Italian sheets print the complete code followed by the screw dimensions.
    if (page.title === 'AGGRAPPAGGIO UNIVERSALE MOLAS UNIVERSAIS') {
      for (const [, ref] of page.text.matchAll(/^[ \t]*(\d{7,9})[ \t]+\d+(?:[,.]\d+)?[ \t]*[xX×]/gm)) {
        known.add(ref);
      }
    }

    const rows = [...known].map(ref => tariff.get(ref) || [ref]);
    const candidates = [...new Set(page.reference_candidates || [])]
      .filter(ref => !known.has(ref)).map(ref => tariff.get(ref)).filter(row => row?.[2]);
    const familyRows = [];
    if (!rows.some(row => row[2]) && !candidates.length) {
      for (const row of tariff.values()) {
        if (row[2] && families.includes(row[0].slice(0, 3))) familyRows.push(row);
      }
    }
    return { rows, candidates, familyRows, families, smallMaterial: true };
  }

  const jump = document.createElement('a');
  jump.href = '#catalog-price-table';
  jump.className = 'rq-catalogue-price-jump';
  jump.textContent = 'Ver PVP desta página';
  jump.hidden = true;
  document.getElementById('catalog-zoom').before(jump);
  table.tabIndex = -1;
  jump.addEventListener('click', event => {
    event.preventDefault();
    table.focus({ preventScroll: true });
    table.scrollIntoView({ block: 'start' });
  });

  const currency = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
  const units = new Intl.NumberFormat('pt-PT');
  function packagingAmounts(price, pack) {
    price = String(price ?? '').trim();
    pack = String(pack ?? '').trim().replace(/\s*\/\s*/g, '/');
    if (!/^\d+(?:,\d+)?$/.test(price || '')) return 'Sob consulta';
    if (!/^[1-9]\d*(?:\/[1-9]\d*)*$/.test(pack || '')) return 'Embalagem sob consulta';

    const [whole, fraction = ''] = price.split(',');
    const scale = 10n ** BigInt(fraction.length);
    const unitPrice = BigInt(whole + fraction);
    const quantities = [...new Set(pack.split('/').map(Number))].sort((a, b) => a - b);
    if (!quantities.every(Number.isSafeInteger)) return 'Embalagem sob consulta';
    return quantities.map(quantity => ({
      quantity,
      totalCents: Number((unitPrice * BigInt(quantity) * 100n + scale / 2n) / scale),
      unitPrice: Number(price.replace(',', '.')),
      fractionDigits: fraction.length,
    }));
  }

  function packagingPrices(price, pack, showUnitPrice = false) {
    const amounts = packagingAmounts(price, pack);
    if (typeof amounts === 'string') return amounts;
    const list = document.createElement('ul');
    list.className = 'rq-catalogue-pack-prices';
    amounts.forEach(({ quantity, totalCents, unitPrice, fractionDigits }, index) => {
      const option = document.createElement('li');
      const count = document.createElement('span');
      count.textContent = units.format(quantity) + ' un.' + (index === 0 && amounts.length > 1 ? ' (mín.)' : '');
      const amount = document.createElement('strong');
      amount.textContent = currency.format(totalCents / 100);
      if (showUnitPrice) {
        const unit = new Intl.NumberFormat('pt-PT', {
          style: 'currency', currency: 'EUR', maximumFractionDigits: Math.max(2, Math.min(20, fractionDigits)),
        });
        count.textContent += ' · ' + unit.format(unitPrice) + '/un.';
        option.append(amount, count);
      } else {
        option.append(count, amount);
      }
      list.append(option);
    });
    return list;
  }

  const pageText = document.createElement('details');
  pageText.className = 'rq-catalogue-page-text';
  pageText.hidden = true;
  const pageTextHeading = document.createElement('summary');
  pageTextHeading.textContent = 'Características e texto do catálogo';
  const pageTextContent = document.createElement('div');
  pageTextContent.className = 'document-page-text';
  pageText.append(pageTextHeading, pageTextContent);
  table.after(pageText);
  const screwBatchSize = 25;
  let screwRowsShown = screwBatchSize;
  const moreScrewRows = document.createElement('button');
  moreScrewRows.type = 'button';
  moreScrewRows.className = 'secondary rq-screw-page-more';
  moreScrewRows.hidden = true;
  moreScrewRows.addEventListener('click', () => {
    screwRowsShown += screwBatchSize;
    paintTable(currentPage);
    paintSelection();
  });
  table.after(moreScrewRows);


  function paintPageText(page) {
    const references = (page.rows || []).map(([ref]) => String(ref));
    pageText.open = false;
    pageTextContent.innerHTML = window.BlinkerReadableCatalogueText?.(page.text, references) || '';
    pageText.hidden = !pageTextContent.innerHTML;
  }

  function verifiedPageTitle(title, ref) {
    const match = String(title || '').match(/^(.*?)[\s·:–-]+(\d[\d\s.-]*)$/u);
    if (!match || !/\p{L}/u.test(match[1]) || match[2].replace(/\D/g, '') !== String(ref)) return '';
    return match[1].trim();
  }

  function paintTable(page) {
    const missingDescription = pageText.hidden ? 'Descrição indisponível' : 'Consultar o texto do catálogo abaixo';
    const models = page.slug === 'calcado-sparco' ? window.QUICK_DATA.sparcoPrices.pages[page.number] : undefined;
    function formatRows(rows, usePageTitle = false) {
      return (rows || []).map(([ref, description, price, , pack]) => {
        const title = usePageTitle ? verifiedPageTitle(page.title, ref) : '';
        const lighting = maintenanceLightingArticle(String(ref));
        const name = lighting?.slug === page.slug && lighting.page === page.number ? lighting.title : description;
        return [ref, packagingPrices(price, pack), name?.trim() || title || missingDescription];
      });
    }
    function appendGroup(rendered, title, rows) {
      if (!rows.length) return;
      if (title) {
        const heading = document.createElement('tr');
        heading.className = 'rq-catalogue-price-group';
        const cell = document.createElement('td');
        cell.colSpan = 3;
        cell.textContent = title;
        heading.append(cell);
        rendered.push(heading);
      }
      for (const values of rows) {
        const row = document.createElement('tr');
        const [ref, amount, description] = values;
        const code = String(ref);
        const link = document.createElement('a');
        link.className = 'rq-catalogue-product-link';
        link.href = '#ficha/' + encodeURIComponent(code);
        link.dataset.catalogueReference = code;
        link.textContent = code;
        const imageLink = models?.some(([modelCode]) => modelCode === code);
        link.setAttribute('aria-label', imageLink ? 'Abrir imagem Sparco · Ref. ' + code : 'Abrir ficha ' + code + ' · ' + description);
        entries.set(code, [code, description]);
        const actions = document.createElement('span');
        actions.className = 'product-ai-reference';
        const explanation = window.BlinkerProductExplanation.button(code);
        explanation.dataset.catalogueExplanation = code;
        actions.append(link, explanation);
        row.insertCell().append(actions);
        row.insertCell().append(amount);
        const descriptionCell = row.insertCell();
        const article = imageLink && sparcoArticle(code);
        if (article) {
          const ficha = document.createElement('a');
          ficha.href = link.href;
          ficha.className = 'rq-sparco-description';
          ficha.dataset.sparcoProduct = code;
          const name = document.createElement('span');
          name.className = 'rq-catalogue-product-link';
          name.textContent = description;
          const summary = document.createElement('span');
          summary.className = 'rq-sparco-description-summary';
          summary.textContent = article.summary;
          ficha.append(name, summary);
          descriptionCell.append(ficha);
        } else descriptionCell.append(description);
        row.cells[1].className = 'rq-catalogue-pvp';
        rendered.push(row);
      }
    }
    const rows = formatRows(page.rows, page.rows?.length === 1);
    const existing = new Set(rows.map(([ref]) => String(ref)));
    const derived = (page.screwArticles || []).filter(article => !existing.has(article.ref));
    const visible = derived.slice(0, screwRowsShown);
    const selected = derived.find(article => article.ref === selectedRef);
    if (selected && !visible.includes(selected)) visible.unshift(selected);
    for (const [code, , , prices] of models || []) {
      const article = sparcoArticle(code);
      const description = article?.title || (models.length === 1 && page.title ? page.title : missingDescription);
      rows.push([code, prices.join(' / '), description]);
    }
    const rendered = [];
    appendGroup(rendered, '', rows);
    appendGroup(rendered, 'Variantes da tarifa associadas à página', formatRows(visible.map(article => article.row)));
    moreScrewRows.hidden = derived.length <= screwRowsShown;
    moreScrewRows.textContent = 'Mostrar mais variantes da página (' + Math.min(screwRowsShown, derived.length) +
      ' de ' + derived.length + ')';
    appendGroup(rendered, 'Família + sufixo · confirma a variante na página', formatRows(page.candidates));
    if (page.familyRows?.length) {
      appendGroup(rendered, 'PVP da tarifa por família · ' + page.families.join(', ') +
        ' · confirma a medida e o acabamento', formatRows(page.familyRows));
    }
    body.replaceChildren(...rendered);
    table.hidden = rendered.length === 0;
    jump.hidden = table.hidden || !(page.smallMaterial || page.screwArticles?.length);
    jump.textContent = page.familyRows?.length ? 'Ver PVP por família' : 'Ver PVP desta página';
    note.textContent = rendered.length && page.ocr ? 'Confirma as referências na imagem do catálogo.' : '';
  }

  const image = document.getElementById('catalog-image');
  const sheet = document.createElement('span');
  sheet.className = 'rq-catalogue-sheet';
  let overlay, selectionOverlay;

  function paintSelection() {
    for (const link of body.querySelectorAll('[data-catalogue-reference]')) {
      const current = link.dataset.catalogueReference === selectedRef;
      link.closest('tr').classList.toggle('rq-catalogue-selected', current);
      if (current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

  function showReferenceBoxes(page, ref, boxes) {
    if (page !== currentPage || ref !== selectedRef) return;
    selectionOverlay?.remove();
    if (!boxes.length) return;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 1000 1000');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'rq-catalogue-reference-boxes');
    for (const [x, y, width, height] of boxes) {
      const rect = document.createElementNS(ns, 'rect');
      for (const [key, value] of Object.entries({x, y, width, height})) rect.setAttribute(key, value);
      svg.append(rect);
    }
    if (!sheet.isConnected) {
      image.before(sheet);
      sheet.append(image);
    }
    sheet.append(svg);
    selectionOverlay = svg;
  }

  function selectReference(ref, slug = currentPage?.slug, number = currentPage?.number) {
    if (!ref || !currentPage || slug !== currentPage.slug || number !== currentPage.number) return;
    selectedRef = ref;
    if (currentPage.screwArticles?.some(article => article.ref === ref) && !entries.has(ref)) paintTable(currentPage);
    paintSelection();
    selectionOverlay?.remove();
    document.dispatchEvent(new CustomEvent('blinker-catalogue-reference', {detail: {page: currentPage, ref}}));
  }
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
    const next = event.detail;
    if (next.slug !== currentPage?.slug || next.number !== currentPage?.number) {
      selectedRef = undefined;
      screwRowsShown = screwBatchSize;
    }
    currentPage = next;
    entries.clear();
    paintPageText(currentPage);
    paintTable(currentPage);
    if (sheet.isConnected) sheet.replaceWith(image);
    overlay?.remove();
    overlay = undefined;
    selectionOverlay?.remove();
    selectionOverlay = undefined;
    if (selectedRef) selectReference(selectedRef);
    else document.dispatchEvent(new Event('blinker-catalogue-reference'));
    paintLabels();
  });

  window.BlinkerCataloguePrices = { labels, tableFor, label, smallMaterialPrices, packagingPrices, packagingAmounts,
    entryFor: ref => entries.get(ref), selectReference, showReferenceBoxes,
    currentSource: ref => currentPage && { slug: currentPage.slug, page: currentPage.number,
      screw: ref == null ? undefined : currentPage.screwArticles?.find(article => article.ref === ref) },
    referenceFor: imagePath => currentPage && sameImage(imagePath, currentPage.image) ? selectedRef : undefined };
})();
